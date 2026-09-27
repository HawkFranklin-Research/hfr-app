import React, { useState, useEffect } from 'react'
import TopBar from './components/TopBar'
import Dashboard from './components/Dashboard'
import AuthPanel from './components/AuthPanel'
import ConsentModal from './components/ConsentModal'
import FlashcardEngine from './components/flashcards/FlashcardEngine'
import AdminDashboard from './components/admin/AdminDashboard'
import { auth, db } from './config/firebase'
import { onAuthStateChanged } from 'firebase/auth'
import { doc, onSnapshot } from 'firebase/firestore'
import { isAdminEmail, isApprovedClinician, normalizeVerificationStatus, VERIFICATION_STATUS } from './lib/clinicianApplications'

function App() {
  const [view, setView] = useState('dashboard') // 'dashboard' | 'flashcards'
  const [activeProject, setActiveProject] = useState(null)

  const [isAuthOpen, setIsAuthOpen] = useState(false)
  const [authPanelView, setAuthPanelView] = useState('menu')
  const [isConsentOpen, setIsConsentOpen] = useState(false)
  const [pendingProject, setPendingProject] = useState(null)

  const [user, setUser] = useState(null)
  const [userProfile, setUserProfile] = useState(null)

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
      setUser(currentUser)
      if (!currentUser) setUserProfile(null)
    })
    return () => unsubscribe()
  }, [])

  useEffect(() => {
    if (!user?.uid) return undefined

    const unsubscribe = onSnapshot(
      doc(db, 'users', user.uid),
      (snapshot) => {
        setUserProfile(snapshot.exists() ? snapshot.data() : null)
      },
      (err) => {
        console.warn('Unable to load user profile:', err)
        setUserProfile(null)
      }
    )

    return () => unsubscribe()
  }, [user?.uid])

  const isAuthenticated = !!user
  const isAdmin = !!user && (isAdminEmail(user.email) || userProfile?.role === 'admin' || userProfile?.isAdmin === true)
  const verificationStatus = normalizeVerificationStatus(userProfile)
  const canValidate = isApprovedClinician(userProfile)

  const handleProjectClick = (project) => {
    setPendingProject(project)
    setIsConsentOpen(true)
  }

  const handleConsentAgreed = () => {
    setIsConsentOpen(false)
    if (!isAuthenticated) {
      setAuthPanelView('auth') // Direct to Login/Register
      setIsAuthOpen(true)
    } else if (!canValidate) {
      const message = verificationStatus === VERIFICATION_STATUS.REJECTED
        ? `Your clinician application was not approved. ${userProfile?.rejectionReason ? `Reason: ${userProfile.rejectionReason}` : 'Please update your details and resubmit.'}`
        : 'Your clinician verification is pending. An admin must approve your credentials before you can submit case evaluations.'
      alert(message)
      setAuthPanelView('menu')
      setIsAuthOpen(true)
    } else {
      setActiveProject(pendingProject)
      setPendingProject(null)
      setView('flashcards')
    }
  }

  useEffect(() => {
    if (pendingProject && isAuthenticated && canValidate && !isConsentOpen && view === 'dashboard') {
      setActiveProject(pendingProject)
      setPendingProject(null)
      setIsAuthOpen(false)
      setView('flashcards')
    }
  }, [pendingProject, isAuthenticated, canValidate, isConsentOpen, view])

  const openSidebar = (mode = 'menu') => {
    setAuthPanelView(mode)
    setIsAuthOpen(true)
  }

  return (
    <>
      {view === 'dashboard' && (
        <div className="home-screen-shell">
          <div className="home-shell glass-panel">
          <TopBar onProfileClick={() => openSidebar('menu')} isAuthenticated={isAuthenticated} isAdmin={isAdmin} />
          <Dashboard onProjectSelect={handleProjectClick} />
          </div>
        </div>
      )}

      {view === 'flashcards' && (
        <FlashcardEngine
          project={activeProject}
          user={user}
          userProfile={userProfile}
          isVerified={canValidate}
          onExit={() => setView('dashboard')}
        />
      )}

      {view === 'admin-dashboard' && isAdmin && (
        <AdminDashboard
          onExit={() => setView('dashboard')}
        />
      )}

      {isConsentOpen && (
        <ConsentModal
          project={pendingProject}
          onAgree={handleConsentAgreed}
          onCancel={() => setIsConsentOpen(false)}
        />
      )}

      <AuthPanel
        isOpen={isAuthOpen}
        onClose={() => setIsAuthOpen(false)}
        isAuthenticated={isAuthenticated}
        initialView={authPanelView}
        onAdminClick={() => setView('admin-dashboard')}
        onLogin={() => {
          // Pending project launch is handled after the verified profile snapshot loads.
        }}
        onLogout={() => {
          setView('dashboard')
        }}
      />
    </>
  )
}

export default App
