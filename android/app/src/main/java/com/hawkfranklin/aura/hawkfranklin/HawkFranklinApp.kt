package com.hawkfranklin.aura.hawkfranklin

import androidx.compose.material3.DrawerValue
import androidx.compose.material3.ModalNavigationDrawer
import androidx.compose.material3.Surface
import androidx.compose.material3.rememberDrawerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import com.google.firebase.auth.FirebaseAuth
import com.hawkfranklin.aura.hawkfranklin.data.HawkFranklinRepository
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianProfile
import com.hawkfranklin.aura.hawkfranklin.model.HomeMetrics
import com.hawkfranklin.aura.hawkfranklin.model.ProjectTile
import com.hawkfranklin.aura.hawkfranklin.model.StudySessionData
import com.hawkfranklin.aura.hawkfranklin.ui.auth.HawkAuthScreen
import com.hawkfranklin.aura.hawkfranklin.ui.home.HawkDrawerContent
import com.hawkfranklin.aura.hawkfranklin.ui.home.HawkHomeScreen
import com.hawkfranklin.aura.hawkfranklin.ui.onboarding.HawkOnboardingScreen
import com.hawkfranklin.aura.hawkfranklin.ui.project.HawkConsentDialog
import com.hawkfranklin.aura.hawkfranklin.ui.project.HawkQuestionnaireScreen
import com.hawkfranklin.aura.hawkfranklin.ui.settings.HawkSettingsScreen
import kotlinx.coroutines.launch

private enum class HawkRoute {
  LANDING,
  HOME,
  AUTH,
  ONBOARDING,
  QUESTIONNAIRE,
  SETTINGS,
}

@Composable
fun HawkFranklinApp() {
  val repository = remember { HawkFranklinRepository() }
  val auth = remember { runCatching { FirebaseAuth.getInstance() }.getOrNull() }
  val drawerState = rememberDrawerState(initialValue = DrawerValue.Closed)
  val scope = rememberCoroutineScope()

  var route by rememberSaveable { mutableStateOf(HawkRoute.LANDING) }
  var sandboxMode by rememberSaveable { mutableStateOf(false) }
  var firebaseUser by remember { mutableStateOf(auth?.currentUser) }
  var profile by remember { mutableStateOf<ClinicianProfile?>(null) }
  var metrics by remember { mutableStateOf(HomeMetrics()) }
  var projects by remember { mutableStateOf<List<ProjectTile>>(emptyList()) }
  var projectsLoading by remember { mutableStateOf(true) }
  var studyLoading by remember { mutableStateOf(false) }
  var submitting by remember { mutableStateOf(false) }
  var activeStudySession by remember { mutableStateOf<StudySessionData?>(null) }
  var pendingProject by remember { mutableStateOf<ProjectTile?>(null) }
  var consentProject by remember { mutableStateOf<ProjectTile?>(null) }
  var syncMessage by remember { mutableStateOf<String?>(null) }

  val isAuthenticated = sandboxMode || firebaseUser != null
  val activeUid = if (sandboxMode) "play-review-sandbox" else firebaseUser?.uid

  fun launchStudy(project: ProjectTile) {
    val uid = activeUid
    val activeProfile = profile
    if (!isAuthenticated || uid == null) {
      pendingProject = project
      route = HawkRoute.AUTH
      return
    }
    if (!sandboxMode && (activeProfile == null || !activeProfile.isApproved)) {
      pendingProject = project
      syncMessage =
        if (activeProfile?.hasApplicationSubmitted == true) {
          "Your clinician verification is pending admin approval before live studies unlock."
        } else {
          "Complete clinician verification before entering live studies."
        }
      route = HawkRoute.ONBOARDING
      return
    }

    studyLoading = true
    syncMessage = null
    repository.loadStudySession(
      uid = uid,
      project = project,
      sandboxMode = sandboxMode,
      onSuccess = { session ->
        studyLoading = false
        activeStudySession = session
        route = HawkRoute.QUESTIONNAIRE
      },
      onFailure = { err ->
        studyLoading = false
        syncMessage = err
      },
    )
  }

  LaunchedEffect(sandboxMode) {
    projectsLoading = true
    repository.loadProjects(sandboxMode = sandboxMode) { loaded, warning ->
      projects = loaded
      projectsLoading = false
      if (warning != null) syncMessage = warning
    }
  }

  DisposableEffect(auth) {
    if (auth == null) return@DisposableEffect onDispose {}
    val listener = FirebaseAuth.AuthStateListener { firebaseAuth ->
      firebaseUser = firebaseAuth.currentUser
    }
    auth.addAuthStateListener(listener)
    onDispose { auth.removeAuthStateListener(listener) }
  }

  // Real-time Firestore listener on users/{uid}, matching React Web App.jsx
  DisposableEffect(firebaseUser?.uid, sandboxMode) {
    if (sandboxMode) {
      profile = repository.createSandboxProfile()
      repository.loadMetrics("play-review-sandbox", sandboxMode = true) { metrics = it }
      if (route == HawkRoute.AUTH || route == HawkRoute.LANDING) {
        route = HawkRoute.HOME
      }
      return@DisposableEffect onDispose {}
    }

    val activeUser = firebaseUser
    if (activeUser == null) {
      profile = null
      metrics = HomeMetrics()
      if (route != HawkRoute.AUTH) {
        route = HawkRoute.LANDING
      }
      return@DisposableEffect onDispose {}
    }

    repository.loadMetrics(activeUser.uid, sandboxMode = false) { metrics = it }
    val registration =
      repository.observeUserProfile(
        uid = activeUser.uid,
        fallbackEmail = activeUser.email.orEmpty(),
        fallbackName = activeUser.displayName.orEmpty(),
      ) { loadedProfile ->
        profile = loadedProfile
        if (route == HawkRoute.AUTH || route == HawkRoute.LANDING) {
          route =
            if (loadedProfile?.isApproved == true) {
              HawkRoute.HOME
            } else {
              HawkRoute.ONBOARDING
            }
        }
      }
    onDispose { registration.remove() }
  }

  LaunchedEffect(profile?.isApproved, sandboxMode, pendingProject?.id) {
    if ((sandboxMode || profile?.isApproved == true) && pendingProject != null && route != HawkRoute.QUESTIONNAIRE) {
      val project = pendingProject ?: return@LaunchedEffect
      pendingProject = null
      launchStudy(project)
    }
  }

  ModalNavigationDrawer(
    drawerState = drawerState,
    gesturesEnabled = route == HawkRoute.LANDING || route == HawkRoute.HOME,
    drawerContent = {
      HawkDrawerContent(
        firebaseUser = firebaseUser,
        sandboxMode = sandboxMode,
        profile = profile,
        onLogin = {
          route = HawkRoute.AUTH
          scope.launch { drawerState.close() }
        },
        onSettings = {
          route = HawkRoute.SETTINGS
          scope.launch { drawerState.close() }
        },
        onCompleteProfile = {
          route = HawkRoute.ONBOARDING
          scope.launch { drawerState.close() }
        },
        onLogout = {
          sandboxMode = false
          repository.clearSandboxSession()
          auth?.signOut()
          activeStudySession = null
          pendingProject = null
          metrics = HomeMetrics()
          syncMessage = null
          route = HawkRoute.LANDING
          scope.launch { drawerState.close() }
        },
      )
    },
  ) {
    Surface(modifier = Modifier) {
      when (route) {
        HawkRoute.AUTH ->
          HawkAuthScreen(
            onBack = { route = if (!isAuthenticated) HawkRoute.LANDING else HawkRoute.HOME },
            onEnterSandbox = {
              // Discard any live project selected while logged out so Sandbox always opens cleanly on Sandbox Home.
              pendingProject = null
              activeStudySession = null
              sandboxMode = true
              syncMessage = null
              route = HawkRoute.HOME
            },
          )

        HawkRoute.ONBOARDING -> {
          val activeUser = firebaseUser
          if (activeUser != null) {
            HawkOnboardingScreen(
              firebaseUser = activeUser,
              existingProfile = profile,
              submitting = submitting,
              statusMessage = syncMessage,
              onBack = { route = if (!isAuthenticated) HawkRoute.LANDING else HawkRoute.HOME },
              onSubmitApplication = { draft ->
                submitting = true
                syncMessage = null
                repository.submitClinicianApplication(
                  firebaseUser = activeUser,
                  existingProfile = profile,
                  draft = draft,
                  onSuccess = { msg ->
                    submitting = false
                    syncMessage = msg
                  },
                  onFailure = { err ->
                    submitting = false
                    syncMessage = err
                  },
                )
              },
            )
          }
        }

        HawkRoute.QUESTIONNAIRE -> {
          val session = activeStudySession
          val uid = activeUid
          val activeProfile = profile
          if (session != null && uid != null && activeProfile != null) {
            HawkQuestionnaireScreen(
              session = session,
              sandboxMode = sandboxMode,
              submitting = submitting,
              syncMessage = syncMessage,
              onBack = {
                activeStudySession = null
                repository.loadMetrics(uid, sandboxMode = sandboxMode) { metrics = it }
                route = HawkRoute.HOME
              },
              onSaveCaseResponse = { studyCase, caseIndex, answer, previous, onSaved ->
                submitting = true
                syncMessage = null
                repository.saveStudyResponse(
                  uid = uid,
                  profile = activeProfile,
                  projectId = session.project.id,
                  studyCase = studyCase,
                  caseIndex = caseIndex,
                  caseTotal = session.cases.size,
                  answer = answer,
                  previous = previous,
                  sandboxMode = sandboxMode,
                  onSuccess = { saved, revised ->
                    submitting = false
                    onSaved(saved, revised)
                    repository.loadMetrics(uid, sandboxMode = sandboxMode) { metrics = it }
                  },
                  onFailure = { err ->
                    submitting = false
                    syncMessage = err
                  },
                )
              },
            )
          }
        }

        HawkRoute.SETTINGS ->
          HawkSettingsScreen(
            firebaseUser = firebaseUser,
            sandboxMode = sandboxMode,
            profile = profile,
            syncMessage = syncMessage,
            onBack = { route = if (!isAuthenticated) HawkRoute.LANDING else HawkRoute.HOME },
            onLogout = {
              sandboxMode = false
              repository.clearSandboxSession()
              auth?.signOut()
              activeStudySession = null
              pendingProject = null
              metrics = HomeMetrics()
              syncMessage = null
              route = HawkRoute.LANDING
            },
          )

        HawkRoute.LANDING,
        HawkRoute.HOME ->
          HawkHomeScreen(
            authenticated = isAuthenticated,
            sandboxMode = sandboxMode,
            profile = profile,
            metrics = metrics,
            projects = projects,
            projectsLoading = projectsLoading,
            studyLoading = studyLoading,
            syncMessage = syncMessage,
            onProfileClick = { scope.launch { drawerState.open() } },
            onOpenVerification = { route = HawkRoute.ONBOARDING },
            onProjectClick = { consentProject = it },
          )
      }

      consentProject?.let { project ->
        HawkConsentDialog(
          project = project,
          onDismiss = { consentProject = null },
          onAgree = {
            consentProject = null
            launchStudy(project)
          },
        )
      }
    }
  }
}
