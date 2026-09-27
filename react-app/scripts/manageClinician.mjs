import { initializeApp, applicationDefault } from 'firebase-admin/app'
import { getAuth } from 'firebase-admin/auth'
import { FieldValue, getFirestore } from 'firebase-admin/firestore'

const DEFAULT_PROJECT_ID = 'hfr-app-6c756'
const projectId = process.env.FIREBASE_PROJECT_ID || process.env.GCLOUD_PROJECT || DEFAULT_PROJECT_ID

initializeApp({
  credential: applicationDefault(),
  projectId
})

const db = getFirestore()
const auth = getAuth()

function parseArgs() {
  const rawArgs = process.argv.slice(2)
  const command = rawArgs[0] || 'list'
  const options = {}

  for (let i = 1; i < rawArgs.length; i++) {
    const arg = rawArgs[i]
    if (arg.startsWith('--')) {
      const eqIdx = arg.indexOf('=')
      if (eqIdx !== -1) {
        const key = arg.slice(2, eqIdx)
        const val = arg.slice(eqIdx + 1)
        options[key] = val
      } else {
        const key = arg.slice(2)
        const next = rawArgs[i + 1]
        if (next && !next.startsWith('--')) {
          options[key] = next
          i++
        } else {
          options[key] = true
        }
      }
    }
  }

  return { command, options }
}

async function listUsers() {
  console.log(`\n=== Users in Project: ${projectId} ===\n`)
  const snapshot = await db.collection('users').get()
  if (snapshot.empty) {
    console.log('No user profiles found in Firestore.')
    return
  }

  const rows = []
  snapshot.forEach(docSnap => {
    const d = docSnap.data()
    rows.push({
      uid: docSnap.id,
      email: d.email || '(no email)',
      name: d.fullName || d.displayName || '(no name)',
      role: d.role || 'clinician',
      status: d.verificationStatus || (d.isVerified ? 'approved' : 'pending'),
      isVerified: Boolean(d.isVerified),
      cases: d.caseCount || 0
    })
  })

  console.table(rows)
}

async function approveUser({ email, uid, name, qualification, affiliation }) {
  if (!email && !uid) {
    console.error('Error: Please provide --email or --uid to approve a user.')
    process.exit(1)
  }

  let targetUid = uid
  let targetEmail = email

  if (!targetUid && email) {
    try {
      const authUser = await auth.getUserByEmail(email)
      targetUid = authUser.uid
      targetEmail = authUser.email
    } catch (err) {
      console.log(`User not found in Firebase Auth by email: ${email}. Checking Firestore directly...`)
      const q = await db.collection('users').where('email', '==', email).limit(1).get()
      if (!q.empty) {
        targetUid = q.docs[0].id
        targetEmail = q.docs[0].data().email
      }
    }
  }

  if (!targetUid) {
    console.error(`Error: User with email "${email}" could not be found in Auth or Firestore.`)
    console.log('Tip: Use "create" command to provision a new user account directly.')
    process.exit(1)
  }

  const userRef = db.collection('users').doc(targetUid)
  const existingDoc = await userRef.get()
  const existingData = existingDoc.exists ? existingDoc.data() : {}

  const payload = {
    uid: targetUid,
    email: targetEmail || existingData.email || null,
    fullName: name || existingData.fullName || existingData.displayName || 'Clinician',
    qualification: qualification || existingData.qualification || 'Medical Professional',
    affiliation: affiliation !== undefined ? affiliation : (existingData.affiliation || ''),
    role: existingData.role || 'clinician',
    isVerified: true,
    verificationStatus: 'approved',
    approvedAt: FieldValue.serverTimestamp(),
    approvedBy: 'antigravity_admin',
    rejectionReason: null,
    updatedAt: FieldValue.serverTimestamp()
  }

  if (!existingDoc.exists) {
    payload.createdAt = FieldValue.serverTimestamp()
    payload.caseCount = 0
  }

  await userRef.set(payload, { merge: true })

  // Log in admin audit logs
  await db.collection('adminAuditLogs').add({
    actorUid: 'antigravity_admin',
    actorEmail: 'antigravity@hawkfranklin.in',
    action: 'approve_application_direct',
    targetUid,
    reason: 'Direct manual onboarding / approval via Antigravity CLI',
    createdAt: FieldValue.serverTimestamp()
  })

  console.log(`\nSUCCESS: Approved clinician ${targetEmail} (${targetUid})!`)
  console.log(`Verification status set to: approved (isVerified: true)`)
}

async function createUser({ email, password, name, qualification, affiliation, role = 'clinician' }) {
  if (!email) {
    console.error('Error: --email is required.')
    process.exit(1)
  }

  let authUser = null
  try {
    authUser = await auth.getUserByEmail(email)
    console.log(`Auth user already exists with UID: ${authUser.uid}`)
  } catch (err) {
    if (!password) {
      console.error(`Error: User does not exist in Firebase Auth. Please provide --password to create their login credentials.`)
      process.exit(1)
    }
    console.log(`Creating Firebase Auth user: ${email}...`)
    authUser = await auth.createUser({
      email,
      password,
      displayName: name || email.split('@')[0],
      emailVerified: true
    })
    console.log(`Created Auth user: ${authUser.uid}`)
  }

  const targetUid = authUser.uid
  const userRef = db.collection('users').doc(targetUid)

  const payload = {
    uid: targetUid,
    email,
    fullName: name || authUser.displayName || 'Clinician',
    qualification: qualification || 'Medical Professional',
    affiliation: affiliation || '',
    role,
    isVerified: true,
    verificationStatus: 'approved',
    activeApplicationId: 'manual_antigravity_onboard',
    approvedAt: FieldValue.serverTimestamp(),
    approvedBy: 'antigravity_admin',
    rejectionReason: null,
    caseCount: 0,
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp()
  }

  await userRef.set(payload, { merge: true })

  if (role === 'admin') {
    await auth.setCustomUserClaims(targetUid, { role: 'admin' })
  }

  await db.collection('adminAuditLogs').add({
    actorUid: 'antigravity_admin',
    actorEmail: 'antigravity@hawkfranklin.in',
    action: 'create_and_approve_user',
    targetUid,
    reason: 'Created and approved via Antigravity CLI',
    createdAt: FieldValue.serverTimestamp()
  })

  console.log(`\nSUCCESS: User ${email} (${targetUid}) is provisioned and approved!`)
  console.log(`Role: ${role}, Status: approved, isVerified: true`)
}

async function cleanDummyCases() {
  const dummyIds = ['derma-1', 'derma-2', 'derma-3']
  console.log(`Cleaning dummy questions (${dummyIds.join(', ')}) from projects/derma_ai/questionnaire...`)

  for (const id of dummyIds) {
    const docRef = db.collection('projects').doc('derma_ai').collection('questionnaire').doc(id)
    const snap = await docRef.get()
    if (snap.exists) {
      await docRef.delete()
      console.log(`Deleted: ${id}`)
    } else {
      console.log(`Skipped (not found): ${id}`)
    }
  }

  console.log('Dummy cleanup completed.')
}

async function main() {
  const { command, options } = parseArgs()

  switch (command) {
    case 'list':
      await listUsers()
      break
    case 'approve':
      await approveUser(options)
      break
    case 'create':
      await createUser(options)
      break
    case 'clean-dummy-cases':
      await cleanDummyCases()
      break
    default:
      console.log(`Unknown command: "${command}". Available commands: list, approve, create, clean-dummy-cases`)
      break
  }
}

main().catch(err => {
  console.error('Fatal error:', err)
  process.exit(1)
})
