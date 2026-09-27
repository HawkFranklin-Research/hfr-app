import React, { useState } from 'react'
import { X, ZoomIn, ZoomOut, RotateCw, RotateCcw, ExternalLink, ShieldCheck, ShieldAlert, Download } from 'lucide-react'

export default function CertificateViewer({ clinician, onClose, onApprove, onDecline }) {
  const [zoom, setZoom] = useState(1)
  const [rotation, setRotation] = useState(0)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const [isDragging, setIsDragging] = useState(false)
  const [lastPos, setLastPos] = useState({ x: 0, y: 0 })
  
  if (!clinician) return null

  const url = clinician.certificateUrl || ''
  const isPdf = url.toLowerCase().includes('.pdf') || url.includes('/o/verifications%2F') && url.includes('.pdf?')

  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.3, 3))
  const handleZoomOut = () => setZoom(prev => Math.max(prev - 0.3, 0.7))
  const handleRotateRight = () => setRotation(prev => (prev + 90) % 360)
  const handleRotateLeft = () => setRotation(prev => (prev - 90) % 360)

  const handleReset = () => {
    setZoom(1)
    setRotation(0)
    setOffset({ x: 0, y: 0 })
  }

  const handleMouseDown = (e) => {
    if (isPdf) return
    setIsDragging(true)
    setLastPos({ x: e.clientX, y: e.clientY })
  }

  const handleMouseMove = (e) => {
    if (!isDragging || isPdf) return
    const deltaX = e.clientX - lastPos.x
    const deltaY = e.clientY - lastPos.y
    setOffset(prev => ({ x: prev.x + deltaX, y: prev.y + deltaY }))
    setLastPos({ x: e.clientX, y: e.clientY })
  }

  const handleMouseUp = () => setIsDragging(false)

  return (
    <div style={styles.overlay} onMouseUp={handleMouseUp}>
      <div className="glass-panel" style={styles.container}>
        {/* Header */}
        <div style={styles.header}>
          <div>
            <span style={styles.eyebrow}>Document Verification</span>
            <h2 style={styles.title}>{clinician.fullName}</h2>
            <p style={styles.subtext}>
              {clinician.qualification} &bull; {clinician.affiliation || 'HawkFranklin Affiliation'}
            </p>
          </div>
          <button style={styles.closeBtn} onClick={onClose}>
            <X size={22} color="var(--text-main)" />
          </button>
        </div>

        {/* Document Frame */}
        <div style={styles.documentFrame}>
          {isPdf ? (
            <div style={styles.pdfContainer}>
              <iframe 
                src={`${url}#toolbar=0`}
                title="Certificate PDF Viewer" 
                style={styles.pdfIframe}
              />
              <div style={styles.pdfFallback}>
                <p style={{ fontSize: '13px', color: 'var(--text-muted)', marginBottom: '14px' }}>
                  If the PDF preview is not loading, you can open it directly in a secure new tab.
                </p>
                <a 
                  href={url} 
                  target="_blank" 
                  rel="noopener noreferrer" 
                  className="btn-secondary" 
                  style={styles.externalLinkBtn}
                >
                  <ExternalLink size={16} />
                  <span>Open PDF in New Tab</span>
                </a>
              </div>
            </div>
          ) : (
            <div 
              style={styles.imageViewer}
              onMouseDown={handleMouseDown}
              onMouseMove={handleMouseMove}
              onMouseLeave={handleMouseUp}
            >
              <img 
                src={url} 
                alt={`${clinician.fullName} degree certificate`} 
                style={{
                  ...styles.certImage,
                  transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom}) rotate(${rotation}deg)`,
                  cursor: isDragging ? 'grabbing' : 'grab'
                }}
                draggable="false"
              />
            </div>
          )}

          {/* Controls - Only show for images as PDFs have built-in viewer toolbars */}
          {!isPdf && (
            <div style={styles.controlsBar}>
              <button style={styles.controlBtn} onClick={handleZoomOut} title="Zoom Out"><ZoomOut size={16} /></button>
              <span style={styles.zoomLabel}>{Math.round(zoom * 100)}%</span>
              <button style={styles.controlBtn} onClick={handleZoomIn} title="Zoom In"><ZoomIn size={16} /></button>
              <div style={styles.divider} />
              <button style={styles.controlBtn} onClick={handleRotateLeft} title="Rotate Left"><RotateCcw size={16} /></button>
              <button style={styles.controlBtn} onClick={handleRotateRight} title="Rotate Right"><RotateCw size={16} /></button>
              <div style={styles.divider} />
              <button style={{ ...styles.controlBtn, fontSize: '11px', fontWeight: 700, padding: '0 8px' }} onClick={handleReset}>Reset</button>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div style={styles.footer}>
          <a 
            href={url} 
            download 
            target="_blank"
            rel="noopener noreferrer"
            style={styles.downloadLink}
          >
            <Download size={18} />
            <span>Download file</span>
          </a>

          <div style={styles.actionsGroup}>
            <button 
              className="btn-secondary"
              style={styles.declineBtn} 
              onClick={() => onDecline(clinician)}
            >
              <ShieldAlert size={18} />
              <span>Decline / Keep Pending</span>
            </button>
            
            <button 
              className="btn-primary" 
              style={styles.approveBtn} 
              onClick={() => onApprove(clinician)}
            >
              <ShieldCheck size={18} />
              <span>Approve Credentials</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

const styles = {
  overlay: {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    background: 'rgba(15, 23, 42, 0.4)',
    backdropFilter: 'blur(12px)',
    WebkitBackdropFilter: 'blur(12px)',
    zIndex: 1000,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    padding: '24px',
    animation: 'fadeIn 0.25s ease-out'
  },
  container: {
    width: '100%',
    maxWidth: '850px',
    height: '90vh',
    background: 'rgba(255, 255, 255, 0.96)',
    borderRadius: '28px',
    padding: '32px 32px 24px',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.15)',
    animation: 'scaleUp 0.35s cubic-bezier(0.16, 1, 0.3, 1)',
    border: '1px solid rgba(255, 255, 255, 0.6)'
  },
  header: {
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: '20px',
    borderBottom: '1px solid #F1F5F9',
    paddingBottom: '16px'
  },
  eyebrow: {
    fontSize: '11px',
    fontWeight: 700,
    color: 'var(--accent-gold-dark)',
    textTransform: 'uppercase',
    letterSpacing: '0.15em',
    display: 'block',
    marginBottom: '4px'
  },
  title: {
    fontSize: '24px',
    lineHeight: 1.2,
    color: 'var(--text-dark)'
  },
  subtext: {
    fontSize: '14px',
    color: 'var(--text-muted)',
    marginTop: '2px'
  },
  closeBtn: {
    background: 'rgba(241, 245, 249, 0.8)',
    border: 'none',
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'background 0.2s',
    outline: 'none'
  },
  documentFrame: {
    flex: 1,
    background: '#0F172A',
    borderRadius: '20px',
    overflow: 'hidden',
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    boxShadow: 'inset 0 2px 8px rgba(0,0,0,0.3)'
  },
  pdfContainer: {
    width: '100%',
    height: '100%',
    display: 'flex',
    flexDirection: 'column'
  },
  pdfIframe: {
    width: '100%',
    flex: 1,
    border: 'none',
    background: '#FFF'
  },
  pdfFallback: {
    padding: '16px 24px',
    background: '#1E293B',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: '20px',
    borderTop: '1px solid #334155',
    flexWrap: 'wrap'
  },
  externalLinkBtn: {
    display: 'inline-flex',
    alignItems: 'center',
    gap: '8px',
    width: 'auto',
    padding: '10px 18px',
    borderRadius: '10px',
    fontSize: '13px',
    background: '#334155',
    color: '#FFF',
    border: 'none',
    textDecoration: 'none'
  },
  imageViewer: {
    width: '100%',
    flex: 1,
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
    touchAction: 'none'
  },
  certImage: {
    maxWidth: '90%',
    maxHeight: '90%',
    objectFit: 'contain',
    userSelect: 'none',
    transition: 'transform 0.1s ease-out'
  },
  controlsBar: {
    position: 'absolute',
    bottom: '16px',
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'rgba(30, 41, 59, 0.9)',
    backdropFilter: 'blur(8px)',
    padding: '8px 16px',
    borderRadius: '16px',
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    boxShadow: '0 10px 25px rgba(0,0,0,0.3)',
    border: '1px solid rgba(255,255,255,0.08)'
  },
  controlBtn: {
    background: 'none',
    border: 'none',
    color: '#E2E8F0',
    width: '32px',
    height: '32px',
    borderRadius: '8px',
    display: 'inline-flex',
    alignItems: 'center',
    justifyContent: 'center',
    cursor: 'pointer',
    transition: 'background 0.2s',
    outline: 'none'
  },
  zoomLabel: {
    fontSize: '12px',
    fontWeight: 600,
    color: '#94A3B8',
    width: '45px',
    textAlign: 'center'
  },
  divider: {
    width: '1px',
    height: '16px',
    background: '#475569',
    margin: '0 4px'
  },
  footer: {
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: '20px',
    borderTop: '1px solid #F1F5F9',
    paddingTop: '18px',
    gap: '20px',
    flexWrap: 'wrap'
  },
  downloadLink: {
    color: 'var(--text-muted)',
    textDecoration: 'none',
    fontSize: '14px',
    fontWeight: 500,
    display: 'flex',
    alignItems: 'center',
    gap: '6px',
    transition: 'color 0.2s'
  },
  actionsGroup: {
    display: 'flex',
    gap: '12px',
    alignItems: 'center'
  },
  declineBtn: {
    width: 'auto',
    padding: '14px 20px',
    borderRadius: '12px',
    fontSize: '14px',
    fontWeight: 600,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    color: '#EF4444',
    border: '1px solid rgba(239, 68, 68, 0.2)',
    background: 'rgba(239, 68, 68, 0.03)'
  },
  approveBtn: {
    width: 'auto',
    padding: '14px 24px',
    borderRadius: '12px',
    fontSize: '14px',
    fontWeight: 700,
    display: 'flex',
    alignItems: 'center',
    gap: '8px',
    background: 'linear-gradient(135deg, #10B981, #059669)',
    color: '#FFF',
    boxShadow: '0 10px 20px rgba(16, 185, 129, 0.22)',
    border: 'none'
  }
}
