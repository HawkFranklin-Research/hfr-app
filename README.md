# HawkFranklin Research (HFR) Platform

A clinical evaluation and research platform for AI-assisted medical imaging studies. HawkFranklin Research empowers licensed clinicians to evaluate complex patient cases, benchmark differential diagnoses with probability distributions, and contribute verified datasets for clinical validation.

- **Production URL**: [https://app.hawkfranklin.in](https://app.hawkfranklin.in)
- **Firebase Project**: `hfr-app-6c756` (Hosting, Firestore, Storage, Authentication)

---

## 1. Repository Structure

```
hfr-app/
├── react-app/                 # Production React web application
│   ├── src/
│   │   ├── components/
│   │   │   ├── admin/         # Admin dashboard, stats & credential viewer
│   │   │   ├── flashcards/    # Evaluation engine & multi-view image viewer
│   │   │   ├── AuthPanel.jsx  # Sign-in, sign-up & clinician onboarding modal
│   │   │   ├── Dashboard.jsx  # Active clinical study selection
│   │   │   └── TopBar.jsx     # Header navigation and admin indicator
│   │   ├── lib/               # Case loading, shuffling, image preloading, applications
│   │   └── config/firebase.js # Client Firebase SDK initialization
│   ├── scripts/               # Admin CLI & schema migration scripts
│   ├── firestore.rules        # Security rules for Firestore collections
│   └── storage.rules          # Security rules for Cloud Storage buckets
├── backend/                   # Python services and Firestore seeding scripts
│   ├── app/                   # Data store definitions and clinical seed cases
│   └── seed_firestore.py      # Firestore dataset seeder
└── android/                   # Native Android application shell
```

---

## 2. Clinical Evaluation Workflow

The primary study currently live on the platform is **Dermatology AI** (`derma_ai`):

1. **Study Access & Consent**: Clinicians select the active study and review a participant consent modal before proceeding.
2. **Access Gating**: Only clinicians with `isVerified: true` and `verificationStatus: "approved"` are permitted to enter the evaluation engine.
3. **Multi-View Image Inspection**:
   - High-resolution photographic views (e.g. 3 views per lesion).
   - Interactive zoom (up to 4x), multi-touch / mouse pan-drag, rotation (90° left/right), and carousel navigation.
   - Background image preloading and browser cache integration for instant loading.
4. **Probability Grid Scoring**:
   - Clinicians adjust interactive sliders (0–100%) across 10 disease differential classes (e.g., *Folliculitis, Psoriasis, Tinea, Urticaria, Herpes Zoster, Drug Rash, Insect Bite, Irritant Contact Dermatitis, Allergic Contact Dermatitis, Eczema*).
   - Real-time study probability counter ensures accurate differential weighting.
5. **Deterministic Randomization**:
   - Each clinician evaluates cases in a unique, reproducible pseudo-random order determined by a seed of `${uid}:${projectId}`.
6. **Backend Persistence**:
   - Each submitted evaluation is written to Firestore:
     ```
     responses/{uid}_{projectId}_{questionId}
     ```
   - Persists the clinician's UID, email, verification snapshot, raw differential percentages, and timing metadata.

---

## 3. Dataset Schema (Cases & Classes)

Each case within a study is stored as a document in Firestore:

**Collection Path**: `projects/{projectId}/questionnaire/{caseId}`

### Document Fields:
```json
{
  "id": "clin-nov13-1",
  "title": "Case #1",
  "prompt": "Assign probability percentages to the following differentials based on the 3 views provided.",
  "helper": "Total should sum to 100%.",
  "type": "probability_grid",
  "images": [
    "https://firebasestorage.googleapis.com/v0/b/hfr-app-6c756.firebasestorage.app/o/cases%2Fcase_1_folliculitis%2Fview_1.png?alt=media",
    "https://firebasestorage.googleapis.com/v0/b/hfr-app-6c756.firebasestorage.app/o/cases%2Fcase_1_folliculitis%2Fview_2.png?alt=media",
    "https://firebasestorage.googleapis.com/v0/b/hfr-app-6c756.firebasestorage.app/o/cases%2Fcase_1_folliculitis%2Fview_3.png?alt=media"
  ],
  "options": [
    "Folliculitis",
    "Psoriasis",
    "Tinea",
    "Urticaria",
    "Herpes Zoster",
    "Drug Rash",
    "Insect Bite",
    "Irritant Contact Dermatitis",
    "Allergic Contact Dermatitis",
    "Eczema"
  ],
  "patientCode": "-1499518133606453111"
}
```

---

## 4. Clinician Onboarding & Verification

### Option A: Self-Service Flow (UI)
1. Clinicians register with Google Auth or Email/Password.
2. Complete the profile step: Full Name, Age, Phone, Qualification, Doctor status, Affiliation.
3. Upload medical degree or license certificate (PDF or Image, max 15 MB).
4. Files are saved in Storage under `clinician-applications/{uid}/{applicationId}/...`.
5. An admin reviews the application in the **Admin Dashboard**, inspects the credential in the interactive viewer, and clicks **Approve** or **Reject** (with reason).

### Option B: Direct / Manual Onboarding (CLI / Antigravity)
Administrators or the Antigravity agent can manage, approve, or create clinician accounts directly without going through the web upload flow.

Inside `react-app/`:

```bash
# 1. List all users and their verification statuses
npm run clinician -- list

# 2. Approve an existing user by email
npm run clinician -- approve --email doctor@example.com --name "Dr. Jane Doe" --qualification "MD Dermatology"

# 3. Create a brand-new user and approve immediately
npm run clinician -- create --email doctor@example.com --password "SecurePass123!" --name "Dr. Jane Doe" --qualification "MD Dermatology"

# 4. Clean up legacy dummy questions (derma-1, derma-2, derma-3)
npm run clinician -- clean-dummy-cases
```

#### Required Firestore User Document Schema:
**Path**: `users/{uid}`
```json
{
  "uid": "<FIREBASE_AUTH_UID>",
  "email": "doctor@example.com",
  "fullName": "Dr. Jane Doe",
  "qualification": "MD Dermatology",
  "affiliation": "General Hospital",
  "role": "clinician",
  "isVerified": true,
  "verificationStatus": "approved",
  "activeApplicationId": "manual_admin_onboard",
  "caseCount": 0
}
```

---

## 5. Development & Deployment

### Prerequisites
- Node.js 18+ (tested on Node v25 / v20)
- Firebase CLI (`firebase-tools`)
- Google Cloud SDK (`gcloud`) with ADC configured

### Local Development
```bash
cd react-app
npm install
npm run dev
```

### Production Build
```bash
cd react-app
npm run build
```

### Deploy to Production (`app.hawkfranklin.in`)
```bash
# Deploy web app to Firebase Hosting
firebase deploy --only hosting

# Deploy Firestore and Storage security rules
firebase deploy --only firestore:rules,storage
```

---

## 6. Admin Roles & Access Control

Admin privileges are granted via:
1. **Email allowlist**: Defined in `react-app/src/lib/clinicianApplications.js` and `firestore.rules` (`admin@hawkfranklin.in`, `vatsal@hawkfranklin.in`, `admin@hawkfranklin.org`).
2. **Firestore claim/role**: `role: "admin"` or `isAdmin: true` in `users/{uid}`.

Admins have full access to:
- Clinician review queue & credential verification.
- Audit trail (`adminAuditLogs`).
- One-click CSV export of all research evaluation responses.
