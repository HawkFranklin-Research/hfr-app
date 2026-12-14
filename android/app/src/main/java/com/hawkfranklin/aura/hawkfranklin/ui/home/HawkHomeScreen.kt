package com.hawkfranklin.aura.hawkfranklin.ui.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.Person
import androidx.compose.material.icons.outlined.SyncProblem
import androidx.compose.material.icons.outlined.VerifiedUser
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.hawkfranklin.aura.R
import com.hawkfranklin.aura.hawkfranklin.model.ClinicianProfile
import com.hawkfranklin.aura.hawkfranklin.model.HomeMetrics
import com.hawkfranklin.aura.hawkfranklin.model.ProjectTile
import com.hawkfranklin.aura.hawkfranklin.model.VerificationStatus

@Composable
fun HawkHomeScreen(
  authenticated: Boolean,
  sandboxMode: Boolean,
  profile: ClinicianProfile?,
  metrics: HomeMetrics,
  projects: List<ProjectTile>,
  projectsLoading: Boolean,
  studyLoading: Boolean,
  syncMessage: String?,
  onProfileClick: () -> Unit,
  onOpenVerification: () -> Unit,
  onProjectClick: (ProjectTile) -> Unit,
) {
  LazyVerticalGrid(
    columns = GridCells.Fixed(2),
    modifier =
      Modifier
        .fillMaxSize()
        .background(
          Brush.verticalGradient(
            colors = listOf(Color(0xFFFFFCF6), Color(0xFFF6F0E7), Color(0xFFFFFFFF))
          )
        )
        .statusBarsPadding()
        .navigationBarsPadding(),
    contentPadding = PaddingValues(20.dp),
    horizontalArrangement = Arrangement.spacedBy(14.dp),
    verticalArrangement = Arrangement.spacedBy(14.dp),
  ) {
    item(span = { GridItemSpan(2) }) {
      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Row(
          horizontalArrangement = Arrangement.spacedBy(14.dp),
          verticalAlignment = Alignment.CenterVertically,
          modifier = Modifier.weight(1f),
        ) {
          Image(
            painter = painterResource(R.drawable.hawkfranklin_logo),
            contentDescription = "HawkFranklin logo",
            modifier = Modifier.size(52.dp),
          )
          Column {
            Text(
              "HawkFranklin",
              style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black),
            )
            Text(
              when {
                sandboxMode -> "Play Review Sandbox • Isolated local mode"
                authenticated ->
                  profile?.let { "${it.displayName} • ${it.qualification.ifBlank { "Clinician" }}" }
                    ?: "Signed in • Complete verification"
                else -> "Internal clinical research & survey portal"
              },
              style =
                MaterialTheme.typography.bodyMedium.copy(
                  color = MaterialTheme.colorScheme.onSurfaceVariant
                ),
            )
          }
        }
        IconButton(
          onClick = onProfileClick,
          modifier =
            Modifier
              .clip(CircleShape)
              .background(Color.White.copy(alpha = 0.92f)),
        ) {
          Icon(Icons.Outlined.Person, contentDescription = "Open profile drawer")
        }
      }
    }

    if (sandboxMode) {
      item(span = { GridItemSpan(2) }) {
        Card(
          shape = RoundedCornerShape(22.dp),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFEFF8FF)),
          border = BorderStroke(1.dp, Color(0xFFB2DDFF)),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(Icons.Outlined.VerifiedUser, contentDescription = null, tint = Color(0xFF175CD3))
            Text(
              "Sandbox review mode is active. Sample studies run locally and do not touch production research records.",
              style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFF175CD3)),
            )
          }
        }
      }
    } else if (authenticated && profile?.isApproved != true) {
      val status = profile?.verificationStatus
      item(span = { GridItemSpan(2) }) {
        Card(
          shape = RoundedCornerShape(24.dp),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFFFFAEB)),
          border = BorderStroke(1.dp, Color(0xFFFEDF89)),
        ) {
          Column(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp),
          ) {
            Text(
              when (status) {
                VerificationStatus.Rejected -> "Clinician verification needs updates"
                VerificationStatus.Pending -> "Clinician verification pending approval"
                else -> "Complete clinician verification"
              },
              style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold, color = Color(0xFFB54708)),
            )
            Text(
              when (status) {
                VerificationStatus.Rejected ->
                  profile.rejectionReason?.takeIf { it.isNotBlank() }
                    ?: "Update your details and resubmit your credential document to unlock live studies."
                VerificationStatus.Pending ->
                  "Your credentials have been submitted. An admin must approve your account before live studies unlock."
                else ->
                  "Upload your clinician or staff credential to unlock live dermatology and survey studies."
              },
              style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFF9A3412)),
            )
            Button(onClick = onOpenVerification, modifier = Modifier.fillMaxWidth()) {
              Text(if (status == VerificationStatus.Pending) "View verification status" else "Open verification form")
            }
          }
        }
      }
    }

    item(span = { GridItemSpan(2) }) {
      Card(
        shape = RoundedCornerShape(30.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.94f)),
      ) {
        Column(
          modifier = Modifier.fillMaxWidth().padding(22.dp),
          verticalArrangement = Arrangement.spacedBy(10.dp),
        ) {
          Text(
            if (authenticated) "Active studies" else "Clinical research feed",
            style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
          )
          Text(
            "Structured dermatology evaluations, probability scoring, and internal employee surveys synced with the HawkFranklin web portal.",
            style =
              MaterialTheme.typography.bodyLarge.copy(
                color = MaterialTheme.colorScheme.onSurfaceVariant
              ),
          )
        }
      }
    }

    item {
      MetricCard(title = "Cases submitted", value = metrics.completedCases.toString())
    }
    item {
      MetricCard(title = "Revisions logged", value = metrics.totalRevisions.toString())
    }

    if (syncMessage != null) {
      item(span = { GridItemSpan(2) }) {
        Card(
          shape = RoundedCornerShape(24.dp),
          border = BorderStroke(1.dp, Color(0xFFFFD5C2)),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFFFF7F3)),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(Icons.Outlined.SyncProblem, contentDescription = null, tint = Color(0xFFC2410C))
            Text(
              syncMessage,
              style = MaterialTheme.typography.bodyMedium.copy(color = Color(0xFF9A3412)),
            )
          }
        }
      }
    }

    if (projectsLoading || studyLoading) {
      item(span = { GridItemSpan(2) }) {
        Box(
          modifier = Modifier.fillMaxWidth().padding(vertical = 32.dp),
          contentAlignment = Alignment.Center,
        ) {
          CircularProgressIndicator()
        }
      }
    } else if (projects.isEmpty()) {
      item(span = { GridItemSpan(2) }) {
        Card(
          shape = RoundedCornerShape(24.dp),
          colors = CardDefaults.cardColors(containerColor = Color.White),
        ) {
          Text(
            "No active studies loaded yet. Sign in or check your Firebase connection.",
            modifier = Modifier.fillMaxWidth().padding(20.dp),
            style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
          )
        }
      }
    } else {
      items(projects) { project ->
        ProjectTileCard(project = project, onClick = { onProjectClick(project) })
      }
    }
  }
}

@Composable
private fun MetricCard(title: String, value: String) {
  Card(
    shape = RoundedCornerShape(24.dp),
    colors = CardDefaults.cardColors(containerColor = Color.White.copy(alpha = 0.96f)),
  ) {
    Column(
      modifier = Modifier.fillMaxWidth().padding(18.dp),
      verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
      Text(
        value,
        style = MaterialTheme.typography.headlineMedium.copy(fontWeight = FontWeight.Black),
      )
      Text(
        title,
        style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
      )
    }
  }
}

@Composable
private fun ProjectTileCard(project: ProjectTile, onClick: () -> Unit) {
  Card(
    modifier =
      Modifier
        .fillMaxWidth()
        .aspectRatio(0.95f)
        .clickable(onClick = onClick),
    shape = RoundedCornerShape(28.dp),
    colors = CardDefaults.cardColors(containerColor = project.accentColor().copy(alpha = 0.14f)),
    border = BorderStroke(1.dp, project.accentColor().copy(alpha = 0.28f)),
  ) {
    Column(
      modifier = Modifier.fillMaxSize().padding(16.dp),
      verticalArrangement = Arrangement.SpaceBetween,
    ) {
      Box(
        modifier =
          Modifier
            .size(48.dp)
            .clip(RoundedCornerShape(16.dp))
            .background(Color.White.copy(alpha = 0.86f)),
        contentAlignment = Alignment.Center,
      ) {
        Icon(
          painter = painterResource(project.logoRes()),
          contentDescription = null,
          tint = project.accentColor(),
        )
      }
      Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
          project.name,
          style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black),
          maxLines = 2,
        )
        Text(
          project.shortDescription,
          style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFF344054)),
          maxLines = 3,
        )
        Spacer(modifier = Modifier.height(2.dp))
        Text(
          if (project.questionCount > 0) "${project.questionCount} cases" else "Open study",
          style = MaterialTheme.typography.labelLarge.copy(fontWeight = FontWeight.Bold),
        )
        Text(
          project.liveStatus,
          style =
            MaterialTheme.typography.labelMedium.copy(
              color = project.accentColor(),
              fontWeight = FontWeight.Bold,
            ),
        )
      }
    }
  }
}

private fun ProjectTile.logoRes(): Int {
  return when (logoKey) {
    "telemedicine" -> R.drawable.ic_project_telemedicine
    else -> R.drawable.ic_project_derma
  }
}

private fun ProjectTile.accentColor(): Color {
  return runCatching {
    Color(android.graphics.Color.parseColor(accentHex))
  }.getOrElse { Color(0xFFC9722B) }
}
