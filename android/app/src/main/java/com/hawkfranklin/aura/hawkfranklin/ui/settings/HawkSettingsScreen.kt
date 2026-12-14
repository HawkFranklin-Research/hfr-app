package com.hawkfranklin.aura.hawkfranklin.ui.settings

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.google.firebase.auth.FirebaseUser
import com.hawkfranklin.aura.hawkfranklin.HawkFranklinConfig
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianProfile

@Composable
fun HawkSettingsScreen(
  firebaseUser: FirebaseUser?,
  sandboxMode: Boolean,
  profile: ClinicianProfile?,
  syncMessage: String?,
  onBack: () -> Unit,
  onLogout: () -> Unit,
) {
  Column(
    modifier =
      Modifier
        .fillMaxSize()
        .statusBarsPadding()
        .navigationBarsPadding()
        .verticalScroll(rememberScrollState())
        .padding(24.dp),
    verticalArrangement = Arrangement.spacedBy(18.dp),
  ) {
    IconButton(onClick = onBack) {
      Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
    }

    Text("Settings", style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black))

    SettingsCard(
      title = "Account",
      body =
        listOf(
          "Mode: ${if (sandboxMode) "Play Review Sandbox (local)" else "Live Firebase"}",
          "Email: ${profile?.email ?: firebaseUser?.email ?: "Guest"}",
          "Name: ${profile?.displayName ?: "Not completed"}",
          "Qualification: ${profile?.qualification?.ifBlank { "Not set" } ?: "Not set"}",
          "Affiliation: ${profile?.affiliation?.ifBlank { "Not set" } ?: "Not set"}",
          "Verification: ${profile?.verificationStatus?.wireValue ?: "Unverified"}",
        ),
    )

    SettingsCard(
      title = "Sync targets",
      body =
        listOf(
          "Firebase project: ${HawkFranklinConfig.firebaseProjectId}",
          "Storage bucket: ${HawkFranklinConfig.firebaseStorageBucket}",
          "Projects collection: ${HawkFranklinConfig.firestoreProjectsCollection}",
          "Responses collection: ${HawkFranklinConfig.firestoreResponsesCollection}",
          "Revisions collection: ${HawkFranklinConfig.firestoreResponseRevisionsCollection}",
          "Client version: ${HawkFranklinConfig.clientVersion}",
        ),
    )

    if (syncMessage != null) {
      SettingsCard(title = "Latest status", body = listOf(syncMessage), accent = Color(0xFFB45309))
    }

    if (firebaseUser != null || sandboxMode) {
      Button(
        onClick = onLogout,
        modifier = Modifier.fillMaxWidth().height(56.dp),
      ) {
        Text(if (sandboxMode) "Exit sandbox" else "Sign out")
      }
    }
  }
}

@Composable
private fun SettingsCard(title: String, body: List<String>, accent: Color = Color.Unspecified) {
  Card(
    shape = RoundedCornerShape(24.dp),
    colors = CardDefaults.cardColors(containerColor = Color.White),
  ) {
    Column(
      modifier = Modifier.fillMaxWidth().padding(18.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Text(
        title,
        style =
          MaterialTheme.typography.titleLarge.copy(
            fontWeight = FontWeight.Bold,
            color = if (accent == Color.Unspecified) MaterialTheme.colorScheme.onSurface else accent,
          ),
      )
      body.forEach { line ->
        Text(
          line,
          style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
        )
      }
    }
  }
}
