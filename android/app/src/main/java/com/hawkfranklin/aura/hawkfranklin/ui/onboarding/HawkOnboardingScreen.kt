package com.hawkfranklin.aura.hawkfranklin.ui.onboarding

import android.net.Uri
import android.provider.OpenableColumns
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.UploadFile
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.google.firebase.auth.FirebaseUser
import com.hawkfranklin.aura.hawkfranklin.HawkFranklinConfig
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianApplicationDraft
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianProfile
import com.hawkfranklin.aura.hawkfranklin.model.VerificationStatus

@Composable
fun HawkOnboardingScreen(
  firebaseUser: FirebaseUser,
  existingProfile: ClinicianProfile?,
  submitting: Boolean,
  statusMessage: String?,
  onBack: () -> Unit,
  onSubmitApplication: (ClinicianApplicationDraft) -> Unit,
) {
  val context = LocalContext.current
  val status = existingProfile?.verificationStatus

  var fullName by remember(existingProfile?.fullName) {
    mutableStateOf(
      existingProfile?.fullName?.ifBlank { firebaseUser.displayName.orEmpty() }
        ?: firebaseUser.displayName.orEmpty()
    )
  }
  var age by remember(existingProfile?.age) { mutableStateOf(existingProfile?.age.orEmpty()) }
  var phone by remember(existingProfile?.phone) { mutableStateOf(existingProfile?.phone.orEmpty()) }
  var qualification by remember(existingProfile?.qualification) {
    mutableStateOf(existingProfile?.qualification.orEmpty())
  }
  var isDoctor by remember(existingProfile?.isDoctor) {
    mutableStateOf(existingProfile?.isDoctor?.ifBlank { "yes" } ?: "yes")
  }
  var affiliation by remember(existingProfile?.affiliation) {
    mutableStateOf(existingProfile?.affiliation.orEmpty())
  }

  var pickedFileName by remember { mutableStateOf<String?>(null) }
  var pickedMimeType by remember { mutableStateOf<String?>(null) }
  var pickedBytes by remember { mutableStateOf<ByteArray?>(null) }
  var fileError by remember { mutableStateOf<String?>(null) }

  val documentPicker =
    rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri: Uri? ->
      if (uri == null) return@rememberLauncherForActivityResult
      fileError = null
      try {
        val resolver = context.contentResolver
        val mime = resolver.getType(uri) ?: "application/octet-stream"
        if (!(mime.startsWith("image/") || mime == "application/pdf")) {
          fileError = "Credential document must be a PDF or image file."
          return@rememberLauncherForActivityResult
        }
        var displayName = "credential"
        resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
          if (cursor.moveToFirst()) {
            val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
            if (idx >= 0) displayName = cursor.getString(idx) ?: displayName
          }
        }
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
        if (bytes == null || bytes.isEmpty()) {
          fileError = "Could not read selected file."
          return@rememberLauncherForActivityResult
        }
        if (bytes.size > HawkFranklinConfig.maxCredentialBytes) {
          fileError = "File exceeds the 15 MB limit."
          return@rememberLauncherForActivityResult
        }
        pickedFileName = displayName
        pickedMimeType = mime
        pickedBytes = bytes
      } catch (e: Exception) {
        fileError = e.localizedMessage ?: "Unable to read selected document."
      }
    }

  Column(
    modifier =
      Modifier
        .fillMaxSize()
        .statusBarsPadding()
        .navigationBarsPadding()
        .verticalScroll(rememberScrollState())
        .padding(24.dp),
    verticalArrangement = Arrangement.spacedBy(16.dp),
  ) {
    IconButton(onClick = onBack) {
      Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
    }

    Text(
      "Clinician Verification",
      style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
    )
    Text(
      "Submit your clinician or employee details and credential document. Once an admin approves your account, live studies unlock across web and Android.",
      style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
    )

    if (status == VerificationStatus.Approved) {
      StatusBanner(
        title = "Approved clinician",
        body = "Your credentials are verified. You can open any active study from the home screen.",
        containerColor = Color(0xFFECFDF3),
        borderColor = Color(0xFFA6F4C5),
        textColor = Color(0xFF067647),
      )
    } else if (status == VerificationStatus.Pending && existingProfile?.hasApplicationSubmitted == true) {
      StatusBanner(
        title = "Verification pending",
        body = "Your application is under admin review. This screen updates automatically as soon as you are approved.",
        containerColor = Color(0xFFFFFAEB),
        borderColor = Color(0xFFFEDF89),
        textColor = Color(0xFFB54708),
      )
    } else if (status == VerificationStatus.Rejected) {
      StatusBanner(
        title = "Application needs updates",
        body = existingProfile.rejectionReason?.takeIf { it.isNotBlank() }
          ?: "Your previous application was not approved. Update your details and upload a clear credential document to resubmit.",
        containerColor = Color(0xFFFEF3F2),
        borderColor = Color(0xFFFECDCA),
        textColor = Color(0xFFB42318),
      )
    }

    OutlinedTextField(
      value = fullName,
      onValueChange = { fullName = it },
      label = { Text("Full name *") },
      modifier = Modifier.fillMaxWidth(),
      singleLine = true,
    )
    OutlinedTextField(
      value = firebaseUser.email.orEmpty(),
      onValueChange = {},
      label = { Text("Signed-in email") },
      modifier = Modifier.fillMaxWidth(),
      enabled = false,
      singleLine = true,
    )
    Row(horizontalArrangement = Arrangement.spacedBy(12.dp), modifier = Modifier.fillMaxWidth()) {
      OutlinedTextField(
        value = age,
        onValueChange = { age = it.filter { ch -> ch.isDigit() }.take(3) },
        label = { Text("Age *") },
        modifier = Modifier.weight(1f),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
        singleLine = true,
      )
      OutlinedTextField(
        value = phone,
        onValueChange = { phone = it },
        label = { Text("Phone *") },
        modifier = Modifier.weight(2f),
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
        singleLine = true,
      )
    }
    OutlinedTextField(
      value = qualification,
      onValueChange = { qualification = it },
      label = { Text("Qualification / Degree *") },
      placeholder = { Text("e.g. MD Dermatology, MBBS, Clinical Researcher") },
      modifier = Modifier.fillMaxWidth(),
      singleLine = true,
    )
    OutlinedTextField(
      value = affiliation,
      onValueChange = { affiliation = it },
      label = { Text("Hospital / Institution / Affiliation") },
      modifier = Modifier.fillMaxWidth(),
      singleLine = true,
    )

    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
      Button(
        onClick = { isDoctor = "yes" },
        modifier = Modifier.weight(1f),
        colors =
          ButtonDefaults.buttonColors(
            containerColor = if (isDoctor == "yes") Color(0xFF111827) else Color(0xFFF3F4F6),
            contentColor = if (isDoctor == "yes") Color.White else Color(0xFF111827),
          ),
      ) {
        Text("Medical Doctor")
      }
      Button(
        onClick = { isDoctor = "no" },
        modifier = Modifier.weight(1f),
        colors =
          ButtonDefaults.buttonColors(
            containerColor = if (isDoctor == "no") Color(0xFF111827) else Color(0xFFF3F4F6),
            contentColor = if (isDoctor == "no") Color.White else Color(0xFF111827),
          ),
      ) {
        Text("Research / Staff")
      }
    }

    OutlinedButton(
      onClick = { documentPicker.launch(arrayOf("application/pdf", "image/*")) },
      modifier = Modifier.fillMaxWidth().height(54.dp),
      shape = RoundedCornerShape(16.dp),
    ) {
      Icon(
        imageVector = if (pickedBytes != null) Icons.Outlined.CheckCircle else Icons.Outlined.UploadFile,
        contentDescription = null,
      )
      Spacer(modifier = Modifier.size(10.dp))
      Text(
        pickedFileName?.let { "Selected: $it" } ?: "Upload credential / ID (PDF or Image) *",
      )
    }

    if (fileError != null) {
      Text(fileError ?: "", style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFFB42318)))
    }
    if (statusMessage != null) {
      Text(statusMessage, style = MaterialTheme.typography.bodyMedium.copy(color = Color(0xFF9A3412)))
    }

    val canSubmit =
      !submitting &&
        fullName.isNotBlank() &&
        age.isNotBlank() &&
        phone.isNotBlank() &&
        qualification.isNotBlank() &&
        pickedBytes != null &&
        status != VerificationStatus.Approved

    Button(
      onClick = {
        val bytes = pickedBytes ?: return@Button
        onSubmitApplication(
          ClinicianApplicationDraft(
            fullName = fullName.trim(),
            age = age.trim(),
            phone = phone.trim(),
            qualification = qualification.trim(),
            isDoctor = isDoctor,
            affiliation = affiliation.trim(),
            credentialFileName = pickedFileName ?: "credential",
            credentialMimeType = pickedMimeType ?: "application/octet-stream",
            credentialBytes = bytes,
          )
        )
      },
      modifier = Modifier.fillMaxWidth().height(56.dp),
      enabled = canSubmit,
    ) {
      Text(
        when {
          submitting -> "Submitting verification..."
          status == VerificationStatus.Rejected -> "Resubmit verification"
          else -> "Submit for approval"
        }
      )
    }
  }
}

@Composable
private fun StatusBanner(
  title: String,
  body: String,
  containerColor: Color,
  borderColor: Color,
  textColor: Color,
) {
  Card(
    shape = RoundedCornerShape(20.dp),
    colors = CardDefaults.cardColors(containerColor = containerColor),
    border = BorderStroke(1.dp, borderColor),
  ) {
    Column(
      modifier = Modifier.fillMaxWidth().padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
      Text(title, style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = textColor))
      Text(body, style = MaterialTheme.typography.bodyMedium.copy(color = textColor))
    }
  }
}
