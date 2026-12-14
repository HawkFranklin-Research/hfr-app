package com.hawkfranklin.aura.hawkfranklin.data

import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.SetOptions
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import com.hawkfranklin.aura.R
import com.hawkfranklin.aura.hawkfranklin.HawkFranklinConfig
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianApplicationDraft
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianProfile
import com.hawkfranklin.aura.hawkfranklin.model.HomeMetrics
import com.hawkfranklin.aura.hawkfranklin.model.ProjectTile
import com.hawkfranklin.aura.hawkfranklin.model.QuestionType
import com.hawkfranklin.aura.hawkfranklin.model.StudyCase
import com.hawkfranklin.aura.hawkfranklin.model.StudyResponseRecord
import com.hawkfranklin.aura.hawkfranklin.model.StudySessionData
import com.hawkfranklin.aura.hawkfranklin.model.VerificationStatus
import java.time.Instant
import java.util.Date

class HawkFranklinRepository {
  private val firestore by lazy { FirebaseFirestore.getInstance() }
  private val storage by lazy { FirebaseStorage.getInstance() }

  private val users by lazy { firestore.collection(HawkFranklinConfig.firestoreUsersCollection) }
  private val applications by lazy { firestore.collection(HawkFranklinConfig.firestoreApplicationsCollection) }
  private val projects by lazy { firestore.collection(HawkFranklinConfig.firestoreProjectsCollection) }
  private val responses by lazy { firestore.collection(HawkFranklinConfig.firestoreResponsesCollection) }
  private val revisions by lazy { firestore.collection(HawkFranklinConfig.firestoreResponseRevisionsCollection) }

  fun clearSandboxSession() {
    sandboxResponses.clear()
  }

  fun observeUserProfile(
    uid: String,
    fallbackEmail: String,
    fallbackName: String,
    onProfile: (ClinicianProfile?) -> Unit,
  ): ListenerRegistration {
    return users.document(uid).addSnapshotListener { snapshot, error ->
      if (error != null) {
        onProfile(null)
        return@addSnapshotListener
      }
      if (snapshot != null && snapshot.exists()) {
        onProfile(snapshot.toProfile(uid, fallbackEmail, fallbackName))
      } else {
        onProfile(null)
      }
    }
  }

  fun createSandboxProfile(): ClinicianProfile {
    return ClinicianProfile(
      uid = "play-review-sandbox",
      fullName = "Play Store Reviewer",
      email = HawkFranklinConfig.playReviewerEmail,
      age = "34",
      phone = "+1-555-0199",
      qualification = "MD (Sandbox Reviewer)",
      isDoctor = "yes",
      affiliation = "Google Play Review Sandbox",
      role = "clinician",
      isAdmin = false,
      verificationStatus = VerificationStatus.Approved,
      isVerified = true,
      activeApplicationId = "sandbox-approved",
    )
  }

  fun submitClinicianApplication(
    firebaseUser: FirebaseUser,
    existingProfile: ClinicianProfile?,
    draft: ClinicianApplicationDraft,
    onSuccess: (String) -> Unit,
    onFailure: (String) -> Unit,
  ) {
    val uid = firebaseUser.uid
    val email = firebaseUser.email.orEmpty()
    if (email.isBlank()) {
      onFailure("Signed-in account is missing an email address.")
      return
    }
    if (draft.credentialBytes.isEmpty()) {
      onFailure("Credential document is required.")
      return
    }
    if (draft.credentialBytes.size > HawkFranklinConfig.maxCredentialBytes) {
      onFailure("Credential file must be under 15 MB.")
      return
    }
    val mime = draft.credentialMimeType.lowercase()
    if (!(mime.startsWith("image/") || mime == "application/pdf")) {
      onFailure("Credential must be a PDF or image file.")
      return
    }

    applications.whereEqualTo("uid", uid).get()
      .addOnSuccessListener { existingApps ->
        val nextAttempt =
          existingApps.documents.maxOfOrNull { (it.getLong("attemptNumber") ?: 0L).toInt() }?.plus(1) ?: 1

        val applicationRef = applications.document()
        val documentRef = applicationRef.collection("documents").document()
        val safeName = sanitizeFileName(draft.credentialFileName)
        val storagePath = "clinician-applications/$uid/${applicationRef.id}/${documentRef.id}_$safeName"

        val metadata = StorageMetadata.Builder().setContentType(mime).build()
        storage.reference.child(storagePath).putBytes(draft.credentialBytes, metadata)
          .addOnSuccessListener {
            val uploadedAtIso = Instant.now().toString()
            val documentPayload =
              mapOf(
                "id" to documentRef.id,
                "uid" to uid,
                "applicationId" to applicationRef.id,
                "documentType" to "credential",
                "fileName" to safeName,
                "storagePath" to storagePath,
                "contentType" to mime,
                "size" to draft.credentialBytes.size.toLong(),
                "uploadedAt" to FieldValue.serverTimestamp(),
              )
            val embeddedDocument =
              mapOf(
                "id" to documentRef.id,
                "uid" to uid,
                "applicationId" to applicationRef.id,
                "documentType" to "credential",
                "fileName" to safeName,
                "storagePath" to storagePath,
                "contentType" to mime,
                "size" to draft.credentialBytes.size.toLong(),
                "uploadedAt" to uploadedAtIso,
              )

            val applicationPayload =
              mapOf(
                "id" to applicationRef.id,
                "uid" to uid,
                "email" to email,
                "fullName" to draft.fullName.trim(),
                "age" to (draft.age.trim().toIntOrNull()),
                "phone" to draft.phone.trim(),
                "qualification" to draft.qualification.trim(),
                "isDoctor" to draft.isDoctor,
                "affiliation" to draft.affiliation.trim(),
                "status" to VerificationStatus.Pending.wireValue,
                "attemptNumber" to nextAttempt,
                "documentIds" to listOf(documentRef.id),
                "documents" to listOf(embeddedDocument),
                "submittedAt" to FieldValue.serverTimestamp(),
                "createdAt" to FieldValue.serverTimestamp(),
                "updatedAt" to FieldValue.serverTimestamp(),
                "reviewedAt" to null,
                "reviewedBy" to null,
                "rejectionReason" to null,
                "supersededByApplicationId" to null,
              )

            val isExistingUser = existingProfile != null
            val role =
              if (HawkFranklinConfig.isAdminEmail(email)) "admin" else (existingProfile?.role ?: "clinician")

            val batch = firestore.batch()
            batch.set(applicationRef, applicationPayload)
            batch.set(documentRef, documentPayload)

            if (isExistingUser) {
              // Matches validOwnerResubmissionUpdate() in firestore.rules
              val resubmitUpdate =
                mapOf(
                  "uid" to uid,
                  "email" to email,
                  "fullName" to draft.fullName.trim(),
                  "age" to draft.age.trim(),
                  "phone" to draft.phone.trim(),
                  "qualification" to draft.qualification.trim(),
                  "isDoctor" to draft.isDoctor,
                  "affiliation" to draft.affiliation.trim(),
                  "certificateUrl" to storagePath,
                  "role" to role,
                  "verificationStatus" to VerificationStatus.Pending.wireValue,
                  "isVerified" to false,
                  "activeApplicationId" to applicationRef.id,
                  "rejectionReason" to null,
                  "updatedAt" to FieldValue.serverTimestamp(),
                )
              batch.set(users.document(uid), resubmitUpdate, SetOptions.merge())
            } else {
              // Matches validUserCreate(userId) in firestore.rules
              val newUserPayload =
                mapOf(
                  "uid" to uid,
                  "email" to email,
                  "fullName" to draft.fullName.trim(),
                  "age" to draft.age.trim(),
                  "phone" to draft.phone.trim(),
                  "qualification" to draft.qualification.trim(),
                  "isDoctor" to draft.isDoctor,
                  "affiliation" to draft.affiliation.trim(),
                  "certificateUrl" to storagePath,
                  "role" to role,
                  "verificationStatus" to VerificationStatus.Pending.wireValue,
                  "isVerified" to false,
                  "activeApplicationId" to applicationRef.id,
                  "rejectionReason" to null,
                  "caseCount" to 0,
                  "createdAt" to FieldValue.serverTimestamp(),
                  "updatedAt" to FieldValue.serverTimestamp(),
                )
              batch.set(users.document(uid), newUserPayload)
            }

            batch.commit()
              .addOnSuccessListener {
                onSuccess("Application submitted. Waiting for admin approval before live studies unlock.")
              }
              .addOnFailureListener { error ->
                onFailure(error.localizedMessage ?: "Failed to save clinician application.")
              }
          }
          .addOnFailureListener { error ->
            onFailure(error.localizedMessage ?: "Failed to upload credential document.")
          }
      }
      .addOnFailureListener { error ->
        onFailure(error.localizedMessage ?: "Unable to check prior applications.")
      }
  }

  fun loadProjects(
    sandboxMode: Boolean,
    onResult: (List<ProjectTile>, String?) -> Unit,
  ) {
    if (sandboxMode) {
      onResult(sandboxProjects(), null)
      return
    }
    projects.get()
      .addOnSuccessListener { snapshot ->
        if (snapshot.isEmpty) {
          onResult(emptyList(), "No active studies found in Firebase yet.")
        } else {
          val mapped =
            snapshot.documents
              .map { it.toProjectTile() }
              .sortedBy { it.name.lowercase() }
          onResult(mapped, null)
        }
      }
      .addOnFailureListener { error ->
        onResult(
          emptyList(),
          error.localizedMessage ?: "Unable to load projects from Firebase.",
        )
      }
  }

  fun loadMetrics(
    uid: String,
    sandboxMode: Boolean,
    onResult: (HomeMetrics) -> Unit,
  ) {
    if (sandboxMode) {
      val all = sandboxResponses.values.flatMap { it.values }
      onResult(
        HomeMetrics(
          completedCases = all.size,
          totalRevisions = all.sumOf { it.revisionCount },
        )
      )
      return
    }

    responses.whereEqualTo("uid", uid).get()
      .addOnSuccessListener { responseSnap ->
        val uniqueCases =
          responseSnap.documents.map { doc ->
            "${doc.getString("projectId") ?: "unknown"}:${doc.getString("questionId") ?: doc.id}"
          }.toSet()
        revisions.whereEqualTo("uid", uid).get()
          .addOnSuccessListener { revisionSnap ->
            onResult(
              HomeMetrics(
                completedCases = uniqueCases.size,
                totalRevisions = revisionSnap.size(),
              )
            )
          }
          .addOnFailureListener {
            onResult(HomeMetrics(completedCases = uniqueCases.size))
          }
      }
      .addOnFailureListener {
        onResult(HomeMetrics())
      }
  }

  fun loadStudySession(
    uid: String,
    project: ProjectTile,
    sandboxMode: Boolean,
    onSuccess: (StudySessionData) -> Unit,
    onFailure: (String) -> Unit,
  ) {
    if (sandboxMode) {
      val sandboxList = sandboxProjects()
      val resolvedProject = sandboxList.firstOrNull { it.id == project.id } ?: sandboxList.first()
      val cases = orderCasesForUser(sandboxCasesFor(resolvedProject.id), uid, resolvedProject.id)
      val existing = sandboxResponses[resolvedProject.id]?.toMap().orEmpty()
      onSuccess(StudySessionData(project = resolvedProject, cases = cases, responsesByQuestionId = existing))
      return
    }

    projects.document(project.id).collection("questionnaire").get()
      .addOnSuccessListener { casesSnap ->
        val rawCases =
          casesSnap.documents
            .map { it.toStudyCase() }
            .sortedWith(naturalCaseComparator)
        val orderedCases = orderCasesForUser(rawCases, uid, project.id)

        responses.whereEqualTo("uid", uid).get()
          .addOnSuccessListener { respSnap ->
            revisions.whereEqualTo("uid", uid).get()
              .addOnSuccessListener { revSnap ->
                val stateMap = buildResponseState(respSnap.documents, revSnap.documents, project.id)
                onSuccess(
                  StudySessionData(
                    project = project,
                    cases = orderedCases,
                    responsesByQuestionId = stateMap,
                  )
                )
              }
              .addOnFailureListener { error ->
                onFailure(error.localizedMessage ?: "Unable to load study revisions.")
              }
          }
          .addOnFailureListener { error ->
            onFailure(error.localizedMessage ?: "Unable to load prior study responses.")
          }
      }
      .addOnFailureListener { error ->
        onFailure(error.localizedMessage ?: "Unable to load study cases.")
      }
  }

  fun saveStudyResponse(
    uid: String,
    profile: ClinicianProfile,
    projectId: String,
    studyCase: StudyCase,
    caseIndex: Int,
    caseTotal: Int,
    answer: Map<String, Any>,
    previous: StudyResponseRecord?,
    sandboxMode: Boolean,
    onSuccess: (StudyResponseRecord, Boolean) -> Unit,
    onFailure: (String) -> Unit,
  ) {
    val nowMillis = System.currentTimeMillis()
    val docId = responseDocId(uid, projectId, studyCase.id)

    if (sandboxMode) {
      val projectMap = sandboxResponses.getOrPut(projectId) { mutableMapOf() }
      val updated =
        if (previous != null) {
          previous.copy(
            latestAnswer = answer,
            latestAtMillis = nowMillis,
            revisionCount = previous.revisionCount + 1,
          )
        } else {
          StudyResponseRecord(
            responseId = docId,
            projectId = projectId,
            questionId = studyCase.id,
            latestAnswer = answer,
            latestAtMillis = nowMillis,
            revisionCount = 0,
          )
        }
      projectMap[studyCase.id] = updated
      onSuccess(updated, previous != null)
      return
    }

    if (previous != null) {
      // Append-only revision matching validResponseRevisionCreate() in firestore.rules
      val revisionPayload =
        mapOf(
          "responseId" to previous.responseId,
          "uid" to uid,
          "projectId" to projectId,
          "questionId" to studyCase.id,
          "answer" to answer,
          "submittedAt" to FieldValue.serverTimestamp(),
        )
      revisions.add(revisionPayload)
        .addOnSuccessListener {
          onSuccess(
            previous.copy(
              latestAnswer = answer,
              latestAtMillis = nowMillis,
              revisionCount = previous.revisionCount + 1,
            ),
            true,
          )
        }
        .addOnFailureListener { error ->
          onFailure(error.localizedMessage ?: "Failed to save response revision.")
        }
      return
    }

    // Initial immutable response matching validResponseCreate() in firestore.rules
    val verificationSnapshot =
      mapOf(
        "status" to (profile.verificationStatus?.wireValue ?: VerificationStatus.Approved.wireValue),
        "activeApplicationId" to profile.activeApplicationId.ifBlank { null },
        "approvedAt" to profile.approvedAt,
        "approvedBy" to profile.approvedBy,
      )
    val responsePayload =
      mapOf(
        "uid" to uid,
        "clinicianEmail" to profile.email,
        "clinicianName" to profile.displayName,
        "verificationSnapshot" to verificationSnapshot,
        "projectId" to projectId,
        "questionId" to studyCase.id,
        "questionTitle" to studyCase.prompt,
        "answer" to answer,
        "caseOrderIndex" to caseIndex,
        "caseOrderTotal" to caseTotal,
        "clientVersion" to HawkFranklinConfig.clientVersion,
        "submittedAt" to FieldValue.serverTimestamp(),
        "createdAt" to FieldValue.serverTimestamp(),
      )
    responses.document(docId).set(responsePayload)
      .addOnSuccessListener {
        onSuccess(
          StudyResponseRecord(
            responseId = docId,
            projectId = projectId,
            questionId = studyCase.id,
            latestAnswer = answer,
            latestAtMillis = nowMillis,
            revisionCount = 0,
          ),
          false,
        )
      }
      .addOnFailureListener { error ->
        onFailure(error.localizedMessage ?: "Failed to submit study response.")
      }
  }

  fun responseDocId(uid: String, projectId: String, questionId: String): String {
    return "${uid}_${projectId}_${questionId}"
  }

  private fun buildResponseState(
    responseDocs: List<DocumentSnapshot>,
    revisionDocs: List<DocumentSnapshot>,
    projectId: String,
  ): Map<String, StudyResponseRecord> {
    val byQuestionId = mutableMapOf<String, StudyResponseRecord>()
    for (doc in responseDocs) {
      if (doc.getString("projectId") != projectId) continue
      val questionId = doc.getString("questionId") ?: continue
      val submittedAt = extractMillis(doc.get("submittedAt") ?: doc.get("createdAt"))
      val answerMap = (doc.get("answer") as? Map<*, *>)?.entries
        ?.mapNotNull { (k, v) -> if (k is String && v != null) k to v else null }
        ?.toMap()
        .orEmpty()
      val existing = byQuestionId[questionId]
      if (existing == null || submittedAt > existing.latestAtMillis) {
        byQuestionId[questionId] =
          StudyResponseRecord(
            responseId = doc.id,
            projectId = projectId,
            questionId = questionId,
            latestAnswer = answerMap,
            latestAtMillis = submittedAt,
            revisionCount = 0,
          )
      }
    }

    val sortedRevisions =
      revisionDocs.sortedWith(
        compareBy<DocumentSnapshot> { extractMillis(it.get("submittedAt")) }.thenBy { it.id }
      )
    for (rev in sortedRevisions) {
      if (rev.getString("projectId") != projectId) continue
      val questionId = rev.getString("questionId") ?: continue
      val responseId = rev.getString("responseId") ?: continue
      val current = byQuestionId[questionId] ?: continue
      if (current.responseId != responseId) continue
      val answerMap = (rev.get("answer") as? Map<*, *>)?.entries
        ?.mapNotNull { (k, v) -> if (k is String && v != null) k to v else null }
        ?.toMap()
        .orEmpty()
      byQuestionId[questionId] =
        current.copy(
          latestAnswer = answerMap,
          latestAtMillis = extractMillis(rev.get("submittedAt")),
          revisionCount = current.revisionCount + 1,
        )
    }

    return byQuestionId
  }

  private fun orderCasesForUser(cases: List<StudyCase>, uid: String, projectId: String): List<StudyCase> {
    if (cases.size <= 1) return cases
    val seed = "${uid.ifBlank { "anonymous" }}:$projectId"
    var h = 2166136261u
    for (ch in seed) {
      h = h xor ch.code.toUInt()
      h *= 16777619u
    }
    var state = h
    fun nextFloat(): Double {
      state += 0x6D2B79F5u
      var t = state
      t = (t xor (t shr 15)) * (t or 1u)
      t = t xor (t + ((t xor (t shr 7)) * (t or 61u)))
      return ((t xor (t shr 14)).toDouble()) / 4294967296.0
    }
    val list = cases.toMutableList()
    for (i in list.lastIndex downTo 1) {
      val j = (nextFloat() * (i + 1)).toInt().coerceIn(0, i)
      val tmp = list[i]
      list[i] = list[j]
      list[j] = tmp
    }
    return list
  }

  private fun sandboxProjects(): List<ProjectTile> {
    return listOf(
      ProjectTile(
        id = "sandbox_derma_25class",
        name = "Derma AI (Sandbox)",
        shortDescription = "Sample dermatology probability-grid evaluation (90–105% total rule).",
        longDescription =
          "Sandbox review stream mirroring the live SD-198 dermatology study. Responses stay local to this review session and never touch production research data.",
        consentText =
          "Sandbox review mode: sample responses submitted here are kept locally for Google Play verification and are not uploaded to the live research database.",
        accentHex = "#C9722B",
        logoKey = "derma",
        questionCount = 2,
        liveStatus = "Sandbox review study",
      ),
      ProjectTile(
        id = "sandbox_internal_survey",
        name = "Employee Health Q&A (Sandbox)",
        shortDescription = "Sample structured Q&A and triage survey for internal staff.",
        longDescription =
          "Sandbox survey demonstrating multiple-choice, numeric, and free-text internal data collection.",
        consentText =
          "Sandbox review mode: sample survey answers remain local to this device session.",
        accentHex = "#2F6CE5",
        logoKey = "telemedicine",
        questionCount = 3,
        liveStatus = "Sandbox survey",
      ),
    )
  }

  private fun sandboxCasesFor(projectId: String): List<StudyCase> {
    return when (projectId) {
      "sandbox_internal_survey" ->
        listOf(
          StudyCase(
            id = "survey-1",
            title = "Referral urgency",
            prompt = "How urgent is this follow-up case based on symptom onset?",
            helper = "Select the single best operational response window.",
            type = QuestionType.MultipleChoice,
            options =
              listOf(
                "Immediate same-day clinician review",
                "Review within 24 hours",
                "Routine follow-up within 72 hours",
                "Educational guidance only",
              ),
          ),
          StudyCase(
            id = "survey-2",
            title = "Target turnaround (hours)",
            prompt = "Enter the maximum hours before this case should escalate.",
            helper = "Enter an integer value.",
            type = QuestionType.Numeric,
            placeholder = "e.g. 24",
          ),
          StudyCase(
            id = "survey-3",
            title = "Handoff note",
            prompt = "Provide a brief clinical or operational handoff note.",
            helper = "Do not enter any real patient identifiers.",
            type = QuestionType.Text,
            placeholder = "Short summary note",
          ),
        )

      else ->
        listOf(
          StudyCase(
            id = "sample-case-01",
            title = "Sample Lesion Case 01",
            prompt = "Assign diagnostic probabilities across the candidate classes (total 90%–105%).",
            helper = "Use the sliders or number fields to score likely diagnoses.",
            type = QuestionType.ProbabilityGrid,
            options =
              listOf(
                "Eczema / Atopic Dermatitis",
                "Psoriasis",
                "Tinea Corporis",
                "Contact Dermatitis",
                "Seborrheic Dermatitis",
                "Urticaria",
                "Herpes Zoster",
                "Folliculitis",
              ),
            localImages = listOf(R.drawable.eczema_1, R.drawable.eczema_2),
          ),
          StudyCase(
            id = "sample-case-02",
            title = "Sample Lesion Case 02",
            prompt = "Assign diagnostic probabilities for this second sample presentation (total 90%–105%).",
            helper = "You can also revisit a submitted case to test revision tracking.",
            type = QuestionType.ProbabilityGrid,
            options =
              listOf(
                "Eczema / Atopic Dermatitis",
                "Psoriasis",
                "Tinea Corporis",
                "Contact Dermatitis",
                "Seborrheic Dermatitis",
                "Urticaria",
                "Herpes Zoster",
                "Folliculitis",
              ),
            localImages = listOf(R.drawable.eczema_2),
          ),
        )
    }
  }

  private fun DocumentSnapshot.toProfile(
    uid: String,
    fallbackEmail: String,
    fallbackName: String,
  ): ClinicianProfile {
    val email = getString("email") ?: fallbackEmail
    val isVerifiedFlag = getBoolean("isVerified") ?: false
    val activeAppId = getString("activeApplicationId").orEmpty()
    val rawStatus = getString("verificationStatus")
    val role = getString("role") ?: if (HawkFranklinConfig.isAdminEmail(email)) "admin" else "clinician"
    val isAdmin = (getBoolean("isAdmin") ?: false) || role == "admin" || HawkFranklinConfig.isAdminEmail(email)
    return ClinicianProfile(
      uid = uid,
      fullName = getString("fullName") ?: getString("displayName") ?: fallbackName,
      email = email,
      age = get("age")?.toString().orEmpty(),
      phone = getString("phone").orEmpty(),
      qualification = getString("qualification") ?: getString("specialty").orEmpty(),
      isDoctor = getString("isDoctor") ?: "yes",
      affiliation = getString("affiliation") ?: getString("institution").orEmpty(),
      certificateUrl = getString("certificateUrl").orEmpty(),
      role = role,
      isAdmin = isAdmin,
      verificationStatus = VerificationStatus.normalize(rawStatus, isVerifiedFlag, activeAppId, uid),
      isVerified = isVerifiedFlag,
      activeApplicationId = activeAppId,
      rejectionReason = getString("rejectionReason"),
      approvedAt = get("approvedAt"),
      approvedBy = getString("approvedBy"),
      caseCount = (getLong("caseCount") ?: 0L).toInt(),
    )
  }

  private fun DocumentSnapshot.toProjectTile(): ProjectTile {
    return ProjectTile(
      id = id,
      name = getString("name") ?: id,
      shortDescription = getString("shortDescription") ?: "Clinical evaluation study",
      longDescription = getString("longDescription") ?: getString("shortDescription").orEmpty(),
      consentText =
        getString("consentText")
          ?: "By continuing, you agree that your structured evaluations may be used for internal clinical research. Do not include patient identifiers.",
      accentHex = getString("accentHex") ?: "#C9722B",
      logoKey = getString("logoKey") ?: if (id.contains("tele", ignoreCase = true)) "telemedicine" else "derma",
      questionCount = (getLong("questionCount") ?: 0L).toInt(),
      liveStatus = getString("liveStatus") ?: "Active Study",
    )
  }

  private fun DocumentSnapshot.toStudyCase(): StudyCase {
    val imagesList =
      (get("images") as? List<*>)
        ?.mapNotNull { it as? String }
        ?.filter { it.isNotBlank() }
        .orEmpty()
    val singleImage = getString("imageUrl")?.takeIf { it.isNotBlank() }
    val allImages = if (imagesList.isNotEmpty()) imagesList else listOfNotNull(singleImage)
    val optionsList =
      (get("options") as? List<*>)
        ?.mapNotNull { it as? String }
        .orEmpty()
    return StudyCase(
      id = id,
      title = getString("title") ?: id,
      prompt = getString("prompt") ?: "Evaluate this clinical case",
      helper = getString("helper").orEmpty(),
      type = QuestionType.fromFirestore(getString("type")),
      options = optionsList,
      imageUrls = allImages,
      placeholder = getString("placeholder").orEmpty(),
      patientCode = getString("patientCode"),
    )
  }

  private fun extractMillis(value: Any?): Long {
    return when (value) {
      is Timestamp -> value.toDate().time
      is Date -> value.time
      is Number -> value.toLong()
      else -> 0L
    }
  }

  private fun sanitizeFileName(name: String): String {
    return name
      .replace(Regex("[^A-Za-z0-9._-]+"), "_")
      .trim('_')
      .take(120)
      .ifBlank { "credential" }
  }

  companion object {
    // Process-scoped in-memory store used exclusively when signed in as Google Play reviewer sandbox.
    private val sandboxResponses = mutableMapOf<String, MutableMap<String, StudyResponseRecord>>()

    private val naturalCaseComparator = Comparator<StudyCase> { a, b ->
      val aNum = a.id.filter { it.isDigit() }.toLongOrNull()
      val bNum = b.id.filter { it.isDigit() }.toLongOrNull()
      if (aNum != null && bNum != null && aNum != bNum) {
        aNum.compareTo(bNum)
      } else {
        a.id.compareTo(b.id, ignoreCase = true)
      }
    }
  }
}
