package com.hawkfranklin.aura.hawkfranklin.model

import androidx.annotation.DrawableRes

enum class QuestionType {
  ProbabilityGrid,
  MultipleChoice,
  Numeric,
  Text;

  companion object {
    fun fromFirestore(raw: String?): QuestionType {
      return when (raw?.trim()?.lowercase()) {
        "probability_grid", "probabilitygrid" -> ProbabilityGrid
        "numeric", "number" -> Numeric
        "text", "free_text", "short_text" -> Text
        else -> MultipleChoice
      }
    }
  }
}

enum class VerificationStatus(val wireValue: String) {
  Pending("pending"),
  Approved("approved"),
  Rejected("rejected");

  companion object {
    fun normalize(rawStatus: String?, isVerified: Boolean, activeApplicationId: String?, uid: String?): VerificationStatus? {
      val status = rawStatus?.trim()?.lowercase().orEmpty()
      if (status == Approved.wireValue || isVerified) return Approved
      if (status == Rejected.wireValue) return Rejected
      if (status == Pending.wireValue || !activeApplicationId.isNullOrBlank()) return Pending
      return if (!uid.isNullOrBlank()) Pending else null
    }
  }
}

data class ClinicianProfile(
  val uid: String,
  val fullName: String,
  val email: String,
  val age: String = "",
  val phone: String = "",
  val qualification: String = "",
  val isDoctor: String = "yes",
  val affiliation: String = "",
  val certificateUrl: String = "",
  val role: String = "clinician",
  val isAdmin: Boolean = false,
  val verificationStatus: VerificationStatus? = null,
  val isVerified: Boolean = false,
  val activeApplicationId: String = "",
  val rejectionReason: String? = null,
  val approvedAt: Any? = null,
  val approvedBy: String? = null,
  val caseCount: Int = 0,
) {
  val displayName: String
    get() = fullName.ifBlank { email.ifBlank { "Clinician" } }

  val isApproved: Boolean
    get() = verificationStatus == VerificationStatus.Approved || isVerified

  val hasApplicationSubmitted: Boolean
    get() = fullName.isNotBlank() && qualification.isNotBlank() && (activeApplicationId.isNotBlank() || isApproved)
}

data class ClinicianApplicationDraft(
  val fullName: String,
  val age: String,
  val phone: String,
  val qualification: String,
  val isDoctor: String,
  val affiliation: String,
  val credentialFileName: String,
  val credentialMimeType: String,
  val credentialBytes: ByteArray,
)

data class HomeMetrics(
  val completedCases: Int = 0,
  val totalRevisions: Int = 0,
)

data class ProjectTile(
  val id: String,
  val name: String,
  val shortDescription: String,
  val longDescription: String,
  val consentText: String,
  val accentHex: String,
  val logoKey: String,
  val questionCount: Int,
  val liveStatus: String,
)

data class StudyCase(
  val id: String,
  val title: String,
  val prompt: String,
  val helper: String,
  val type: QuestionType,
  val options: List<String> = emptyList(),
  val imageUrls: List<String> = emptyList(),
  @DrawableRes val localImages: List<Int> = emptyList(),
  val placeholder: String = "",
  val patientCode: String? = null,
)

data class StudyResponseRecord(
  val responseId: String,
  val projectId: String,
  val questionId: String,
  val latestAnswer: Map<String, Any>,
  val latestAtMillis: Long,
  val revisionCount: Int = 0,
)

data class StudySessionData(
  val project: ProjectTile,
  val cases: List<StudyCase>,
  val responsesByQuestionId: Map<String, StudyResponseRecord>,
)
