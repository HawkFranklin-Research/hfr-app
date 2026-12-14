package com.hawkfranklin.aura.hawkfranklin

object HawkFranklinConfig {
  const val firebaseProjectId = "hfr-app-6c756"
  const val firebaseStorageBucket = "hfr-app-6c756.firebasestorage.app"
  const val firestoreUsersCollection = "users"
  const val firestoreApplicationsCollection = "clinicianApplications"
  const val firestoreProjectsCollection = "projects"
  const val firestoreResponsesCollection = "responses"
  const val firestoreResponseRevisionsCollection = "responseRevisions"
  const val clientVersion = "android-app-1.1.1"

  const val minStudyProbabilityTotal = 90
  const val maxStudyProbabilityTotal = 105
  const val maxCredentialBytes = 15L * 1024L * 1024L

  val adminEmails = setOf(
    "admin@hawkfranklin.in",
    "vatsal@hawkfranklin.in",
    "admin@hawkfranklin.org",
  )

  // Dedicated Google Play reviewer sandbox credentials.
  // Signing in with this account stays completely isolated in local sandbox mode
  // and never reads or writes production Firebase data.
  const val playReviewerEmail = "playreview@hawkfranklin.in"
  const val playReviewerPassword = "HawkReview2026!"

  fun isAdminEmail(email: String?): Boolean {
    return email?.trim()?.lowercase() in adminEmails
  }

  fun isPlayReviewerEmail(email: String?): Boolean {
    return email?.trim()?.lowercase() == playReviewerEmail
  }

  fun isFirebaseConfigured(): Boolean {
    return !firebaseProjectId.startsWith("REPLACE_ME")
  }
}
