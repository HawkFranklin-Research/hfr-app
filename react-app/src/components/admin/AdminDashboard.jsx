import React, { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  Award,
  Check,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  X
} from 'lucide-react'
import { auth } from '../../config/firebase'
import AdminStats from './AdminStats'
import hawkFranklinLogo from '../../assets/hawkfranklin-logo.png'
import {
  fetchCredentialDownloadUrl,
  isAdminEmail,
  listApplications,
  listAuditLogs,
  listResponseRevisions,
  listResponses,
  listUsers,
  normalizeVerificationStatus,
  reviewClinicianApplication,
  VERIFICATION_STATUS
} from '../../lib/clinicianApplications'

const TABS = [
  { key: VERIFICATION_STATUS.PENDING, label: 'Pending' },
  { key: VERIFICATION_STATUS.APPROVED, label: 'Approved' },
  { key: VERIFICATION_STATUS.REJECTED, label: 'Rejected' }
]

function formatDate(value) {
  if (!value) return 'Recently'
  const date = value?.toDate ? value.toDate() : new Date(value)
  if (Number.isNaN(date.getTime())) return 'Recently'
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

function csvCell(value) {
  const text = value == null ? '' : String(value)
  return `"${text.replaceAll('"', '""')}"`
}

function responseAnswerSummary(answer) {
  if (!answer || typeof answer !== 'object') return ''
  return Object.entries(answer)
    .map(([key, value]) => `${key}:${value}`)
    .join('; ')
}

function timestampMillis(value) {
  if (!value) return 0
  if (typeof value.toMillis === 'function') return value.toMillis()
  return new Date(value).getTime() || 0
}

function downloadResponsesCsv(responses, revisions) {
  const headers = [
    'responseId',
    'revisionId',
    'attempt',
    'isLatest',
    'uid',
    'clinicianEmail',
    'clinicianName',
    'projectId',
    'questionId',
    'questionTitle',
    'answer',
    'submittedAt'
  ]
  const revisionsByResponse = new Map()
  for (const revision of revisions) {
    const history = revisionsByResponse.get(revision.responseId) || []
    history.push(revision)
    revisionsByResponse.set(revision.responseId, history)
  }
  const rows = responses.flatMap(response => {
    const history = (revisionsByResponse.get(response.id) || [])
      .sort((a, b) => timestampMillis(a.submittedAt) - timestampMillis(b.submittedAt) || String(a.id).localeCompare(String(b.id)))
    return [
      [response.id, '', 1, history.length === 0, response.uid, response.clinicianEmail, response.clinicianName, response.projectId, response.questionId, response.questionTitle, responseAnswerSummary(response.answer), formatDate(response.submittedAt || response.createdAt)],
      ...history.map((revision, index) => [response.id, revision.id, index + 2, index === history.length - 1, response.uid, response.clinicianEmail, response.clinicianName, response.projectId, response.questionId, response.questionTitle, responseAnswerSummary(revision.answer), formatDate(revision.submittedAt)])
    ]
  })
  const csv = [headers, ...rows].map(row => row.map(csvCell).join(',')).join('\n')
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `hfr-responses-${new Date().toISOString().slice(0, 10)}.csv`
  link.click()
  URL.revokeObjectURL(url)
}

function legacyApplicationFromUser(user, responseCount) {
  const status = normalizeVerificationStatus(user) || VERIFICATION_STATUS.PENDING
  const document = user.certificateUrl ? {
    id: `${user.uid || user.id}-legacy-document`,
    documentType: 'legacy',
    fileName: 'Legacy credential',
    legacyUrl: String(user.certificateUrl),
    storagePath: String(user.certificateUrl).startsWith('clinician-applications/')
      ? String(user.certificateUrl)
      : null,
    uploadedAt: user.createdAt || null
  } : null

  return {
    id: user.activeApplicationId || `${user.uid || user.id}-legacy-application`,
    uid: user.uid || user.id,
    email: user.email,
    fullName: user.fullName,
    age: user.age,
    phone: user.phone,
    qualification: user.qualification,
    isDoctor: user.isDoctor,
    affiliation: user.affiliation,
    status,
    attemptNumber: 1,
    submittedAt: user.createdAt,
    rejectionReason: user.rejectionReason || null,
    documents: document ? [document] : [],
    responseCount,
    synthetic: true
  }
}

function mergeApplicationsWithLegacyUsers(applications, users, responses) {
  const applicationUids = new Set(applications.map(item => item.uid).filter(Boolean))
  const responseCountByUid = responses.reduce((acc, response) => {
    if (!response.uid) return acc
    acc.set(response.uid, (acc.get(response.uid) || 0) + 1)
    return acc
  }, new Map())

  const legacyApplications = users
    .filter(user => !isAdminEmail(user.email) && user.role !== 'admin')
    .filter(user => !applicationUids.has(user.uid || user.id))
    .filter(user => user.certificateUrl || user.activeApplicationId || user.isVerified != null || user.verificationStatus)
    .map(user => legacyApplicationFromUser(user, responseCountByUid.get(user.uid || user.id) || 0))

  return [...applications, ...legacyApplications].map(application => ({
    ...application,
    status: application.status || VERIFICATION_STATUS.PENDING,
    documents: application.documents || []
  }))
}

export default function AdminDashboard({ onExit }) {
  const [applications, setApplications] = useState([])
  const [users, setUsers] = useState([])
  const [responses, setResponses] = useState([])
  const [revisions, setRevisions] = useState([])
  const [auditLogs, setAuditLogs] = useState([])
  const [activeTab, setActiveTab] = useState(VERIFICATION_STATUS.PENDING)
  const [selectedId, setSelectedId] = useState(null)
  const [rejectionReason, setRejectionReason] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [actionUid, setActionUid] = useState(null)
  const [openingDocId, setOpeningDocId] = useState(null)

  const loadDashboard = async () => {
    setLoading(true)
    setError(null)
    try {
      const [applicationData, userData, responseData, revisionData, auditData] = await Promise.all([
        listApplications(),
        listUsers(),
        listResponses(),
        listResponseRevisions(),
        listAuditLogs()
      ])
      const merged = mergeApplicationsWithLegacyUsers(applicationData, userData, responseData)
      setApplications(merged)
      setUsers(userData.filter(user => !isAdminEmail(user.email) && user.role !== 'admin'))
      setResponses(responseData)
      setRevisions(revisionData)
      setAuditLogs(auditData)
      if (!selectedId && merged.length) {
        const firstPending = merged.find(item => item.status === VERIFICATION_STATUS.PENDING)
        setSelectedId((firstPending || merged[0]).id)
      }
    } catch (err) {
      console.error('Unable to load admin dashboard:', err)
      setError(err.message || 'Failed to load admin dashboard.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadDashboard()
  }, [])

  const visibleApplications = useMemo(
    () => applications.filter(application => application.status === activeTab),
    [applications, activeTab]
  )

  const selectedApplication = useMemo(
    () => applications.find(application => application.id === selectedId) || visibleApplications[0] || null,
    [applications, selectedId, visibleApplications]
  )

  const selectedAuditLogs = useMemo(
    () => auditLogs.filter(log => log.applicationId === selectedApplication?.id || log.targetUid === selectedApplication?.uid),
    [auditLogs, selectedApplication]
  )

  const handleReview = async (action) => {
    if (!selectedApplication || selectedApplication.synthetic) {
      setError('Run the migration script before reviewing legacy-only applications.')
      return
    }
    setActionUid(selectedApplication.uid)
    setError(null)
    try {
      await reviewClinicianApplication({
        application: selectedApplication,
        action,
        reason: rejectionReason,
        adminUser: auth.currentUser
      })
      setRejectionReason('')
      await loadDashboard()
    } catch (err) {
      console.error('Review failed:', err)
      setError(err.message || 'Review action failed.')
    } finally {
      setActionUid(null)
    }
  }

  const handleOpenDocument = async (documentMeta) => {
    if (!documentMeta) return
    setOpeningDocId(documentMeta.id)
    setError(null)
    try {
      let url = documentMeta.legacyUrl && !documentMeta.storagePath
        ? documentMeta.legacyUrl
        : await fetchCredentialDownloadUrl(documentMeta)
      if (!url) throw new Error('Document URL is not available.')
      window.open(url, '_blank', 'noopener')
    } catch (err) {
      console.error('Unable to open credential document:', err)
      setError(err.message || 'Unable to open credential document.')
    } finally {
      setOpeningDocId(null)
    }
  }

  return (
    <main style={styles.mainShell}>
      <div style={styles.header}>
        <button style={styles.backBtn} onClick={onExit} title="Back to Dashboard">
          <ArrowLeft color="var(--text-dark)" size={20} />
          <span>Back</span>
        </button>
        <div style={styles.brandGroup}>
          <img src={hawkFranklinLogo} alt="HawkFranklin logo" style={styles.logo} />
          <h1 style={styles.title}>HawkFranklin Admin</h1>
        </div>
        <button style={styles.refreshBtn} onClick={loadDashboard} disabled={loading}>
          <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
          Refresh
        </button>
      </div>

      <div style={styles.container}>
        <AdminStats users={users} applications={applications} totalEvaluations={responses.length} />

        <div style={styles.toolbar}>
          <div style={styles.tabsHeader}>
            {TABS.map(tab => {
              const count = applications.filter(item => item.status === tab.key).length
              const active = activeTab === tab.key
              return (
                <button
                  key={tab.key}
                  style={{
                    ...styles.tabBtn,
                    color: active ? 'var(--text-dark)' : 'var(--text-muted)',
                    borderBottom: active ? '3px solid var(--accent-gold-dark)' : '3px solid transparent'
                  }}
                  onClick={() => {
                    setActiveTab(tab.key)
                    setSelectedId(null)
                    setRejectionReason('')
                  }}
                >
                  <span>{tab.label}</span>
                  <span style={styles.tabBadge}>{count}</span>
                </button>
              )
            })}
          </div>
          <button style={styles.exportBtn} onClick={() => downloadResponsesCsv(responses, revisions)}>
            <Download size={16} />
            Export Responses
          </button>
        </div>

        {error && (
          <div style={styles.errorAlert}>
            <span>{error}</span>
            <button style={styles.errorClose} onClick={() => setError(null)}><X size={14} /></button>
          </div>
        )}

        {loading && !applications.length ? (
          <div style={styles.center}>
            <Loader2 className="animate-spin" size={40} color="var(--accent-cyan-dark)" />
            <p style={{ marginTop: '16px', color: 'var(--text-muted)', fontSize: '14px' }}>Loading applications...</p>
          </div>
        ) : (
          <div style={styles.reviewLayout}>
            <section style={styles.listPanel}>
              {!visibleApplications.length ? (
                <div style={styles.emptyWrap}>
                  <Award size={42} color="var(--text-muted)" style={{ opacity: 0.45 }} />
                  <h3 style={styles.emptyTitle}>No {activeTab} applications</h3>
                </div>
              ) : visibleApplications.map(application => (
                <button
                  key={application.id}
                  style={{
                    ...styles.applicationCard,
                    borderColor: selectedApplication?.id === application.id ? 'var(--accent-gold-dark)' : '#E2E8F0'
                  }}
                  onClick={() => {
                    setSelectedId(application.id)
                    setRejectionReason('')
                  }}
                >
                  <div style={styles.cardTopline}>
                    <span style={styles.applicantName}>{application.fullName || application.email || 'Unnamed applicant'}</span>
                    <span style={{ ...styles.statusBadge, ...statusStyle(application.status) }}>{application.status}</span>
                  </div>
                  <p style={styles.cardEmail}>{application.email}</p>
                  <div style={styles.cardMeta}>
                    <span><Clock size={13} /> {formatDate(application.submittedAt)}</span>
                    <span><FileText size={13} /> {application.documents?.length || 0} docs</span>
                    <span>Attempt {application.attemptNumber || 1}</span>
                  </div>
                </button>
              ))}
            </section>

            <section style={styles.detailPanel}>
              {selectedApplication ? (
                <>
                  <div style={styles.detailHeader}>
                    <div>
                      <span style={styles.eyebrow}>Application Review</span>
                      <h2 style={styles.detailTitle}>{selectedApplication.fullName || 'Unnamed applicant'}</h2>
                      <p style={styles.detailSubtitle}>{selectedApplication.email}</p>
                    </div>
                    <span style={{ ...styles.statusBadgeLarge, ...statusStyle(selectedApplication.status) }}>
                      {selectedApplication.status}
                    </span>
                  </div>

                  <div style={styles.detailGrid}>
                    <Detail label="Qualification" value={selectedApplication.qualification} />
                    <Detail label="Affiliation" value={selectedApplication.affiliation || 'HawkFranklin'} />
                    <Detail label="Phone" value={selectedApplication.phone} />
                    <Detail label="Age" value={selectedApplication.age} />
                    <Detail label="Applicant Type" value={selectedApplication.isDoctor} />
                    <Detail label="Submitted" value={formatDate(selectedApplication.submittedAt)} />
                  </div>

                  <div style={styles.sectionBlock}>
                    <h3 style={styles.sectionHeading}>Credential Documents</h3>
                    {selectedApplication.documents?.length ? selectedApplication.documents.map(documentMeta => (
                      <button
                        key={documentMeta.id}
                        style={styles.documentRow}
                        onClick={() => handleOpenDocument(documentMeta)}
                        disabled={openingDocId === documentMeta.id}
                      >
                        <FileText size={16} color="var(--accent-cyan-dark)" />
                        <span style={styles.documentName}>{documentMeta.fileName || 'Credential document'}</span>
                        {openingDocId === documentMeta.id ? <Loader2 className="animate-spin" size={15} /> : <ExternalLink size={15} />}
                      </button>
                    )) : (
                      <p style={styles.mutedText}>No credential document metadata is attached.</p>
                    )}
                  </div>

                  {selectedApplication.status === VERIFICATION_STATUS.REJECTED && selectedApplication.rejectionReason ? (
                    <div style={styles.rejectedBox}>
                      <strong>Rejection reason:</strong> {selectedApplication.rejectionReason}
                    </div>
                  ) : null}

                  <div style={styles.sectionBlock}>
                    <h3 style={styles.sectionHeading}>Audit Trail</h3>
                    {selectedAuditLogs.length ? selectedAuditLogs.slice(0, 5).map(log => (
                      <div key={log.id} style={styles.auditRow}>
                        <span>{log.action?.replaceAll('_', ' ')}</span>
                        <small>{formatDate(log.createdAt)} · {log.actorEmail || log.actorUid || 'admin'}</small>
                      </div>
                    )) : (
                      <p style={styles.mutedText}>No review actions recorded yet.</p>
                    )}
                  </div>

                  {selectedApplication.status !== VERIFICATION_STATUS.APPROVED ? (
                    <div style={styles.reviewActions}>
                      <textarea
                        style={styles.reasonInput}
                        placeholder="Required when rejecting. This reason is shown to the clinician."
                        value={rejectionReason}
                        onChange={event => setRejectionReason(event.target.value)}
                      />
                      <div style={styles.actionRow}>
                        <button
                          style={styles.rejectBtn}
                          onClick={() => handleReview('reject')}
                          disabled={actionUid === selectedApplication.uid || !rejectionReason.trim()}
                        >
                          <ShieldAlert size={16} />
                          Reject
                        </button>
                        <button
                          style={styles.approveBtn}
                          onClick={() => handleReview('approve')}
                          disabled={actionUid === selectedApplication.uid}
                        >
                          {actionUid === selectedApplication.uid ? <Loader2 className="animate-spin" size={16} /> : <Check size={16} />}
                          Approve
                        </button>
                      </div>
                      {selectedApplication.synthetic ? (
                        <p style={styles.warningText}>This is a legacy profile. Run the migration script before review actions.</p>
                      ) : null}
                    </div>
                  ) : (
                    <div style={styles.approvedNotice}>
                      <ShieldCheck size={18} />
                      Approved clinician
                    </div>
                  )}
                </>
              ) : (
                <div style={styles.emptyWrap}>
                  <Award size={42} color="var(--text-muted)" style={{ opacity: 0.45 }} />
                  <h3 style={styles.emptyTitle}>Select an application</h3>
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </main>
  )
}

function Detail({ label, value }) {
  return (
    <div style={styles.detailItem}>
      <span style={styles.detailLabel}>{label}</span>
      <strong style={styles.detailValue}>{value || '—'}</strong>
    </div>
  )
}

function statusStyle(status) {
  if (status === VERIFICATION_STATUS.APPROVED) return { background: '#D1FAE5', color: '#065F46', borderColor: '#A7F3D0' }
  if (status === VERIFICATION_STATUS.REJECTED) return { background: '#FEE2E2', color: '#991B1B', borderColor: '#FECACA' }
  return { background: '#FEF3C7', color: '#92400E', borderColor: '#FDE68A' }
}

const styles = {
  mainShell: {
    width: '100%',
    minHeight: '100vh',
    display: 'flex',
    flexDirection: 'column',
    overflowY: 'auto',
    background: 'radial-gradient(circle at top right, rgba(217, 164, 65, 0.1), transparent 600px), radial-gradient(circle at bottom left, rgba(34, 211, 238, 0.06), transparent 500px), #F8FAFC',
    animation: 'fadeIn 0.4s ease-out'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: '24px 40px',
    borderBottom: '1px solid rgba(226, 232, 240, 0.6)',
    background: 'rgba(255, 255, 255, 0.88)',
    backdropFilter: 'blur(8px)',
    position: 'sticky',
    top: 0,
    zIndex: 90
  },
  backBtn: {
    background: 'none',
    border: 'none',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    fontSize: '14px',
    fontWeight: 600,
    color: 'var(--text-soft)',
    padding: '8px 12px',
    borderRadius: '12px'
  },
  refreshBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    border: '1px solid #E2E8F0',
    borderRadius: '12px',
    background: '#FFFFFF',
    color: 'var(--text-soft)',
    fontWeight: 700,
    padding: '10px 14px',
    cursor: 'pointer'
  },
  brandGroup: { display: 'flex', alignItems: 'center', gap: '12px' },
  logo: { width: '32px', height: '32px', objectFit: 'contain' },
  title: { fontSize: '20px', fontWeight: 800, color: 'var(--text-dark)' },
  container: { flex: 1, padding: '40px', maxWidth: '1240px', width: '100%', margin: '0 auto' },
  toolbar: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '20px', marginBottom: '24px', borderBottom: '1px solid #E2E8F0' },
  tabsHeader: { display: 'flex', gap: '32px', paddingBottom: '2px' },
  tabBtn: { background: 'none', border: 'none', cursor: 'pointer', fontSize: '15px', fontWeight: 700, padding: '8px 4px 12px', display: 'flex', alignItems: 'center', gap: '8px' },
  tabBadge: { fontSize: '11px', fontWeight: 800, background: '#E2E8F0', color: '#475569', padding: '2px 8px', borderRadius: '10px' },
  exportBtn: { display: 'inline-flex', alignItems: 'center', gap: '8px', border: '1px solid #CBD5E1', borderRadius: '12px', background: '#FFFFFF', padding: '10px 14px', fontWeight: 700, color: '#334155', cursor: 'pointer', marginBottom: '8px' },
  errorAlert: { padding: '14px 16px', background: '#FEE2E2', color: '#991B1B', border: '1px solid #FCA5A5', borderRadius: '14px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', fontSize: '13px', fontWeight: 600 },
  errorClose: { border: 'none', background: 'transparent', cursor: 'pointer', color: '#991B1B' },
  center: { minHeight: '340px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexDirection: 'column' },
  reviewLayout: { display: 'grid', gridTemplateColumns: 'minmax(300px, 390px) minmax(0, 1fr)', gap: '24px', alignItems: 'start' },
  listPanel: { display: 'flex', flexDirection: 'column', gap: '12px' },
  applicationCard: { width: '100%', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '16px', padding: '16px', textAlign: 'left', cursor: 'pointer', boxShadow: '0 8px 20px rgba(15, 23, 42, 0.04)' },
  cardTopline: { display: 'flex', justifyContent: 'space-between', gap: '12px', alignItems: 'center' },
  applicantName: { minWidth: 0, fontSize: '15px', fontWeight: 800, color: '#0F172A', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
  cardEmail: { marginTop: '4px', fontSize: '12px', color: '#64748B' },
  cardMeta: { marginTop: '12px', display: 'flex', flexWrap: 'wrap', gap: '10px', color: '#64748B', fontSize: '11px', fontWeight: 700 },
  statusBadge: { flexShrink: 0, border: '1px solid', padding: '3px 8px', borderRadius: '999px', textTransform: 'uppercase', fontSize: '10px', fontWeight: 900 },
  statusBadgeLarge: { border: '1px solid', padding: '6px 12px', borderRadius: '999px', textTransform: 'uppercase', fontSize: '11px', fontWeight: 900 },
  detailPanel: { minHeight: '560px', background: '#FFFFFF', border: '1px solid #E2E8F0', borderRadius: '22px', padding: '24px', boxShadow: '0 12px 34px rgba(15, 23, 42, 0.05)' },
  detailHeader: { display: 'flex', justifyContent: 'space-between', gap: '20px', borderBottom: '1px solid #F1F5F9', paddingBottom: '18px', marginBottom: '18px' },
  eyebrow: { fontSize: '11px', color: 'var(--accent-gold-dark)', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.12em' },
  detailTitle: { marginTop: '6px', fontSize: '24px', fontWeight: 900, color: '#0F172A' },
  detailSubtitle: { marginTop: '4px', color: '#64748B', fontSize: '13px' },
  detailGrid: { display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: '14px', marginBottom: '22px' },
  detailItem: { background: '#F8FAFC', border: '1px solid #EEF2F7', borderRadius: '14px', padding: '13px' },
  detailLabel: { display: 'block', color: '#64748B', fontSize: '10px', fontWeight: 800, textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: '6px' },
  detailValue: { display: 'block', color: '#0F172A', fontSize: '13px', lineHeight: 1.35, wordBreak: 'break-word' },
  sectionBlock: { borderTop: '1px solid #F1F5F9', paddingTop: '18px', marginTop: '18px' },
  sectionHeading: { fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.08em', color: '#475569', fontWeight: 900, marginBottom: '12px' },
  documentRow: { width: '100%', display: 'flex', alignItems: 'center', gap: '10px', padding: '12px 14px', border: '1px solid #E2E8F0', background: '#FFFFFF', borderRadius: '12px', cursor: 'pointer', marginBottom: '8px', color: '#0F172A' },
  documentName: { flex: 1, minWidth: 0, textAlign: 'left', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 700, fontSize: '13px' },
  mutedText: { color: '#94A3B8', fontSize: '13px' },
  rejectedBox: { border: '1px solid #FECACA', background: '#FEF2F2', color: '#991B1B', borderRadius: '14px', padding: '14px', fontSize: '13px', lineHeight: 1.5 },
  auditRow: { display: 'flex', justifyContent: 'space-between', gap: '12px', borderBottom: '1px solid #F8FAFC', padding: '9px 0', fontSize: '13px', color: '#334155', textTransform: 'capitalize' },
  reviewActions: { borderTop: '1px solid #F1F5F9', marginTop: '20px', paddingTop: '20px' },
  reasonInput: { width: '100%', minHeight: '88px', border: '1px solid #CBD5E1', borderRadius: '14px', padding: '12px', resize: 'vertical', outline: 'none', fontSize: '13px', marginBottom: '12px' },
  actionRow: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' },
  rejectBtn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid #FCA5A5', color: '#B91C1C', background: '#FFFFFF', borderRadius: '12px', padding: '13px', fontWeight: 800, cursor: 'pointer' },
  approveBtn: { display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: 'none', color: '#FFFFFF', background: 'linear-gradient(135deg, #10B981, #059669)', borderRadius: '12px', padding: '13px', fontWeight: 800, cursor: 'pointer' },
  approvedNotice: { display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', border: '1px solid #A7F3D0', background: '#ECFDF5', color: '#065F46', borderRadius: '14px', padding: '14px', fontWeight: 900 },
  warningText: { marginTop: '10px', color: '#92400E', fontSize: '12px', fontWeight: 700 },
  emptyWrap: { minHeight: '220px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', background: '#FFFFFF', border: '2px dashed #E2E8F0', borderRadius: '20px', padding: '28px' },
  emptyTitle: { marginTop: '12px', fontSize: '16px', color: '#64748B' }
}
