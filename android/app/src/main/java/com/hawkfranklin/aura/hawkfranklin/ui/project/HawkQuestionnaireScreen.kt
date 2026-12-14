package com.hawkfranklin.aura.hawkfranklin.ui.project

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTransformGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.outlined.CheckCircle
import androidx.compose.material.icons.outlined.FormatListNumbered
import androidx.compose.material.icons.outlined.Search
import androidx.compose.material.icons.outlined.ZoomOutMap
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import coil.compose.AsyncImage
import com.hawkfranklin.aura.hawkfranklin.HawkFranklinConfig
import com.hawkfranklin.aura.hawkfranklin.model.QuestionType
import com.hawkfranklin.aura.hawkfranklin.model.StudyCase
import com.hawkfranklin.aura.hawkfranklin.model.StudyResponseRecord
import com.hawkfranklin.aura.hawkfranklin.model.StudySessionData

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HawkQuestionnaireScreen(
  session: StudySessionData,
  sandboxMode: Boolean,
  submitting: Boolean,
  syncMessage: String?,
  onBack: () -> Unit,
  onSaveCaseResponse: (
    studyCase: StudyCase,
    caseIndex: Int,
    answer: Map<String, Any>,
    previous: StudyResponseRecord?,
    onSaved: (StudyResponseRecord, Boolean) -> Unit,
  ) -> Unit,
) {
  val cases = session.cases
  val responses = remember(session.project.id) {
    mutableStateMapOf<String, StudyResponseRecord>().apply { putAll(session.responsesByQuestionId) }
  }
  val initialIndex = remember(session.project.id, cases.size) {
    val firstPending = cases.indexOfFirst { !responses.containsKey(it.id) }
    if (firstPending >= 0) firstPending else 0
  }
  var currentIndex by remember(session.project.id) { mutableIntStateOf(initialIndex) }
  var showCasePicker by remember { mutableStateOf(false) }
  var feedbackBanner by remember { mutableStateOf<String?>(null) }

  if (cases.isEmpty()) {
    Column(
      modifier = Modifier.fillMaxSize().statusBarsPadding().navigationBarsPadding().padding(24.dp),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      IconButton(onClick = onBack) {
        Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
      }
      Text(session.project.name, style = MaterialTheme.typography.headlineSmall.copy(fontWeight = FontWeight.Black))
      Text("No cases are published in this study yet.")
    }
    return
  }

  val activeCase = cases[currentIndex.coerceIn(0, cases.lastIndex)]
  val previousRecord = responses[activeCase.id]

  // Draft answer state for the active case
  val probScores = remember(activeCase.id, previousRecord?.revisionCount) {
    mutableStateMapOf<String, Int>().apply {
      activeCase.options.forEach { option ->
        val existingVal = (previousRecord?.latestAnswer?.get(option) as? Number)?.toInt() ?: 0
        this[option] = existingVal.coerceIn(0, 100)
      }
    }
  }
  var singleAnswer by remember(activeCase.id, previousRecord?.revisionCount) {
    mutableStateOf(previousRecord?.latestAnswer?.get("value")?.toString().orEmpty())
  }
  var searchQuery by remember(activeCase.id) { mutableStateOf("") }

  LaunchedEffect(activeCase.id) {
    feedbackBanner = null
  }

  val probTotal = probScores.values.sum()
  val isValidAnswer =
    when (activeCase.type) {
      QuestionType.ProbabilityGrid ->
        probTotal in HawkFranklinConfig.minStudyProbabilityTotal..HawkFranklinConfig.maxStudyProbabilityTotal
      QuestionType.MultipleChoice, QuestionType.Numeric, QuestionType.Text ->
        singleAnswer.isNotBlank()
    }

  val completedCount = responses.size
  val progress = (completedCount.toFloat() / cases.size.toFloat()).coerceIn(0f, 1f)

  Scaffold(
    modifier = Modifier.fillMaxSize().background(Color(0xFFF8F8FA)),
    containerColor = Color(0xFFF8F8FA),
    topBar = {
      Column(modifier = Modifier.fillMaxWidth().background(Color.White).statusBarsPadding()) {
        Row(
          modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 10.dp),
          horizontalArrangement = Arrangement.SpaceBetween,
          verticalAlignment = Alignment.CenterVertically,
        ) {
          Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.weight(1f)) {
            IconButton(onClick = onBack) {
              Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back")
            }
            Column {
              Text(
                session.project.name,
                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Black),
              )
              Text(
                "Case ${currentIndex + 1} of ${cases.size} • $completedCount completed" +
                  if (sandboxMode) " • Sandbox" else "",
                style = MaterialTheme.typography.bodySmall.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
              )
            }
          }
          OutlinedButton(
            onClick = { showCasePicker = true },
            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
            shape = RoundedCornerShape(14.dp),
          ) {
            Icon(Icons.Outlined.FormatListNumbered, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(modifier = Modifier.width(6.dp))
            Text("Cases")
          }
        }
        LinearProgressIndicator(
          progress = { progress },
          modifier = Modifier.fillMaxWidth(),
          trackColor = Color(0xFFE7E7EF),
        )
      }
    },
    bottomBar = {
      Surface(
        tonalElevation = 8.dp,
        shadowElevation = 8.dp,
        color = Color.White,
      ) {
        Column(
          modifier = Modifier.fillMaxWidth().navigationBarsPadding().padding(horizontal = 16.dp, vertical = 12.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          if (activeCase.type == QuestionType.ProbabilityGrid) {
            val totalColor =
              if (isValidAnswer) Color(0xFF067647) else Color(0xFFB42318)
            Row(
              modifier = Modifier.fillMaxWidth(),
              horizontalArrangement = Arrangement.SpaceBetween,
              verticalAlignment = Alignment.CenterVertically,
            ) {
              Text(
                "Total: $probTotal%",
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Black, color = totalColor),
              )
              Text(
                if (isValidAnswer) {
                  "Valid (${HawkFranklinConfig.minStudyProbabilityTotal}%–${HawkFranklinConfig.maxStudyProbabilityTotal}%)"
                } else {
                  "Required: ${HawkFranklinConfig.minStudyProbabilityTotal}%–${HawkFranklinConfig.maxStudyProbabilityTotal}%"
                },
                style = MaterialTheme.typography.bodySmall.copy(color = totalColor),
              )
            }
          }

          Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
            OutlinedButton(
              onClick = { if (currentIndex > 0) currentIndex -= 1 },
              enabled = currentIndex > 0 && !submitting,
              modifier = Modifier.height(50.dp),
            ) {
              Text("Prev")
            }

            Button(
              onClick = {
                val answerPayload: Map<String, Any> =
                  when (activeCase.type) {
                    QuestionType.ProbabilityGrid ->
                      activeCase.options.associateWith { option -> probScores[option] ?: 0 }
                    else -> mapOf("value" to singleAnswer.trim())
                  }
                onSaveCaseResponse(activeCase, currentIndex, answerPayload, previousRecord) { saved, revised ->
                  responses[activeCase.id] = saved
                  feedbackBanner =
                    if (revised) {
                      "Revision #${saved.revisionCount} saved for ${activeCase.title}."
                    } else {
                      "Submitted ${activeCase.title}."
                    }
                  val nextPending =
                    ((currentIndex + 1) until cases.size).firstOrNull { !responses.containsKey(cases[it].id) }
                  if (!revised && nextPending != null) {
                    currentIndex = nextPending
                  }
                }
              },
              enabled = isValidAnswer && !submitting,
              modifier = Modifier.weight(1f).height(50.dp),
            ) {
              if (submitting) {
                CircularProgressIndicator(modifier = Modifier.size(20.dp), strokeWidth = 2.dp, color = Color.White)
              } else {
                Text(
                  if (previousRecord != null) {
                    "Save Revision"
                  } else {
                    "Submit Case"
                  }
                )
              }
            }

            OutlinedButton(
              onClick = { if (currentIndex < cases.lastIndex) currentIndex += 1 },
              enabled = currentIndex < cases.lastIndex && !submitting,
              modifier = Modifier.height(50.dp),
            ) {
              Text("Next")
            }
          }
        }
      }
    },
  ) { innerPadding ->
    Column(
      modifier =
        Modifier
          .fillMaxSize()
          .padding(innerPadding)
          .verticalScroll(rememberScrollState())
          .padding(16.dp),
      verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
      if (feedbackBanner != null || syncMessage != null) {
        Card(
          shape = RoundedCornerShape(16.dp),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFECFDF3)),
          border = BorderStroke(1.dp, Color(0xFFA6F4C5)),
        ) {
          Text(
            feedbackBanner ?: syncMessage.orEmpty(),
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFF067647)),
          )
        }
      }

      if (previousRecord != null) {
        Card(
          shape = RoundedCornerShape(16.dp),
          colors = CardDefaults.cardColors(containerColor = Color(0xFFEFF8FF)),
          border = BorderStroke(1.dp, Color(0xFFB2DDFF)),
        ) {
          Row(
            modifier = Modifier.fillMaxWidth().padding(12.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically,
          ) {
            Icon(Icons.Outlined.CheckCircle, contentDescription = null, tint = Color(0xFF175CD3))
            Text(
              if (previousRecord.revisionCount > 0) {
                "Previously submitted (${previousRecord.revisionCount} revision(s)). Changing answers will append a new revision."
              } else {
                "Previously submitted. Changing answers will record an append-only revision."
              },
              style = MaterialTheme.typography.bodySmall.copy(color = Color(0xFF175CD3)),
            )
          }
        }
      }

      // Clinical Image Viewer (remote URLs or local sandbox drawables)
      if (activeCase.imageUrls.isNotEmpty() || activeCase.localImages.isNotEmpty()) {
        ClinicalImageViewerCard(
          imageUrls = activeCase.imageUrls,
          localImages = activeCase.localImages,
        )
      }

      Card(
        shape = RoundedCornerShape(24.dp),
        colors = CardDefaults.cardColors(containerColor = Color.White),
        border = BorderStroke(1.dp, Color(0xFFE4E7EC)),
      ) {
        Column(
          modifier = Modifier.fillMaxWidth().padding(18.dp),
          verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
          Text(activeCase.title, style = MaterialTheme.typography.titleLarge.copy(fontWeight = FontWeight.Black))
          Text(activeCase.prompt, style = MaterialTheme.typography.bodyLarge.copy(fontWeight = FontWeight.SemiBold))
          if (activeCase.helper.isNotBlank()) {
            Text(
              activeCase.helper,
              style = MaterialTheme.typography.bodyMedium.copy(color = MaterialTheme.colorScheme.onSurfaceVariant),
            )
          }

          when (activeCase.type) {
            QuestionType.ProbabilityGrid -> {
              val compact = activeCase.options.size > 12
              val scored = activeCase.options.filter { (probScores[it] ?: 0) > 0 }
              if (scored.isNotEmpty()) {
                FlowRow(
                  horizontalArrangement = Arrangement.spacedBy(8.dp),
                  verticalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                  scored.forEach { opt ->
                    AssistChip(
                      onClick = {},
                      label = { Text("$opt ${probScores[opt]}%") },
                    )
                  }
                }
              }

              if (compact) {
                OutlinedTextField(
                  value = searchQuery,
                  onValueChange = { searchQuery = it },
                  leadingIcon = { Icon(Icons.Outlined.Search, contentDescription = null) },
                  placeholder = { Text("Search diagnoses") },
                  modifier = Modifier.fillMaxWidth(),
                  singleLine = true,
                  shape = RoundedCornerShape(16.dp),
                )
              }

              val visibleOptions =
                activeCase.options.filter {
                  searchQuery.isBlank() || it.contains(searchQuery.trim(), ignoreCase = true)
                }

              visibleOptions.forEach { option ->
                val currentVal = probScores[option] ?: 0
                Column(
                  modifier =
                    Modifier
                      .fillMaxWidth()
                      .clip(RoundedCornerShape(16.dp))
                      .background(if (currentVal > 0) Color(0xFFFFF8EB) else Color(0xFFF9FAFB))
                      .padding(horizontal = 12.dp, vertical = 8.dp),
                ) {
                  Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                  ) {
                    Text(
                      option,
                      modifier = Modifier.weight(1f),
                      style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    )
                    OutlinedTextField(
                      value = currentVal.toString(),
                      onValueChange = { raw ->
                        val parsed = raw.filter { it.isDigit() }.toIntOrNull() ?: 0
                        probScores[option] = parsed.coerceIn(0, 100)
                      },
                      suffix = { Text("%") },
                      singleLine = true,
                      keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                      modifier = Modifier.width(88.dp),
                    )
                  }
                  Slider(
                    value = currentVal.toFloat(),
                    onValueChange = { probScores[option] = it.toInt().coerceIn(0, 100) },
                    valueRange = 0f..100f,
                  )
                }
              }
            }

            QuestionType.MultipleChoice ->
              Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                activeCase.options.forEach { option ->
                  Button(
                    onClick = { singleAnswer = option },
                    modifier = Modifier.fillMaxWidth().height(54.dp),
                    shape = RoundedCornerShape(16.dp),
                    colors =
                      ButtonDefaults.buttonColors(
                        containerColor = if (singleAnswer == option) Color(0xFF111827) else Color(0xFFF4F6F8),
                        contentColor = if (singleAnswer == option) Color.White else Color(0xFF111827),
                      ),
                  ) {
                    Text(option, textAlign = TextAlign.Center)
                  }
                }
              }

            QuestionType.Numeric ->
              OutlinedTextField(
                value = singleAnswer,
                onValueChange = { singleAnswer = it },
                label = { Text("Numeric answer") },
                placeholder = { Text(activeCase.placeholder) },
                modifier = Modifier.fillMaxWidth(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
              )

            QuestionType.Text ->
              OutlinedTextField(
                value = singleAnswer,
                onValueChange = { singleAnswer = it },
                label = { Text("Written answer") },
                placeholder = { Text(activeCase.placeholder) },
                modifier = Modifier.fillMaxWidth().height(160.dp),
              )
          }
        }
      }
    }
  }

  if (showCasePicker) {
    AlertDialog(
      onDismissRequest = { showCasePicker = false },
      title = { Text("Select Case (${responses.size}/${cases.size} done)", fontWeight = FontWeight.Bold) },
      text = {
        LazyColumn(
          modifier = Modifier.fillMaxWidth().height(340.dp),
          verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
          itemsIndexed(cases) { idx, item ->
            val rec = responses[item.id]
            Card(
              modifier =
                Modifier.fillMaxWidth().clickable {
                  currentIndex = idx
                  showCasePicker = false
                },
              colors =
                CardDefaults.cardColors(
                  containerColor = if (idx == currentIndex) Color(0xFF111827) else Color(0xFFF4F6F8)
                ),
            ) {
              Row(
                modifier = Modifier.fillMaxWidth().padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically,
              ) {
                Text(
                  "${idx + 1}. ${item.title}",
                  color = if (idx == currentIndex) Color.White else Color(0xFF111827),
                  style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                  modifier = Modifier.weight(1f),
                )
                Text(
                  when {
                    rec == null -> "Pending"
                    rec.revisionCount > 0 -> "Revised (${rec.revisionCount})"
                    else -> "Done"
                  },
                  color =
                    if (idx == currentIndex) {
                      Color.White
                    } else if (rec != null) {
                      Color(0xFF067647)
                    } else {
                      Color(0xFF667085)
                    },
                  style = MaterialTheme.typography.labelMedium,
                )
              }
            }
          }
        }
      },
      confirmButton = {
        TextButton(onClick = { showCasePicker = false }) { Text("Close") }
      },
    )
  }
}

@Composable
private fun ClinicalImageViewerCard(
  imageUrls: List<String>,
  localImages: List<Int>,
) {
  val totalImages = if (imageUrls.isNotEmpty()) imageUrls.size else localImages.size
  var selectedImageIndex by remember(imageUrls, localImages) { mutableIntStateOf(0) }
  var scale by remember(selectedImageIndex, imageUrls, localImages) { mutableFloatStateOf(1f) }
  var offset by remember(selectedImageIndex, imageUrls, localImages) { mutableStateOf(Offset.Zero) }

  Card(
    shape = RoundedCornerShape(24.dp),
    colors = CardDefaults.cardColors(containerColor = Color(0xFF101828)),
  ) {
    Column(modifier = Modifier.fillMaxWidth().padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
      Box(
        modifier =
          Modifier
            .fillMaxWidth()
            .aspectRatio(1.1f)
            .clip(RoundedCornerShape(18.dp))
            .background(Color.Black)
            .pointerInput(selectedImageIndex) {
              detectTransformGestures { _, pan, zoom, _ ->
                val newScale = (scale * zoom).coerceIn(1f, 4f)
                scale = newScale
                offset = if (newScale > 1f) offset + pan else Offset.Zero
              }
            },
        contentAlignment = Alignment.Center,
      ) {
        val imageModifier =
          Modifier
            .fillMaxSize()
            .graphicsLayer(
              scaleX = scale,
              scaleY = scale,
              translationX = offset.x,
              translationY = offset.y,
            )

        if (imageUrls.isNotEmpty()) {
          AsyncImage(
            model = imageUrls[selectedImageIndex.coerceIn(0, imageUrls.lastIndex)],
            contentDescription = "Clinical case image",
            modifier = imageModifier,
            contentScale = ContentScale.Fit,
          )
        } else if (localImages.isNotEmpty()) {
          Image(
            painter = painterResource(localImages[selectedImageIndex.coerceIn(0, localImages.lastIndex)]),
            contentDescription = "Sample clinical image",
            modifier = imageModifier,
            contentScale = ContentScale.Fit,
          )
        }

        if (scale > 1.05f) {
          IconButton(
            onClick = {
              scale = 1f
              offset = Offset.Zero
            },
            modifier =
              Modifier
                .align(Alignment.TopEnd)
                .padding(8.dp)
                .clip(RoundedCornerShape(12.dp))
                .background(Color.Black.copy(alpha = 0.6f)),
          ) {
            Icon(Icons.Outlined.ZoomOutMap, contentDescription = "Reset zoom", tint = Color.White)
          }
        }
      }

      Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically,
      ) {
        Text(
          "Pinch to zoom • Drag to pan",
          style = MaterialTheme.typography.labelSmall.copy(color = Color(0xFFD0D5DD)),
        )
        if (totalImages > 1) {
          Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
            for (i in 0 until totalImages) {
              Button(
                onClick = { selectedImageIndex = i },
                contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                colors =
                  ButtonDefaults.buttonColors(
                    containerColor = if (i == selectedImageIndex) Color.White else Color(0xFF344054),
                    contentColor = if (i == selectedImageIndex) Color(0xFF101828) else Color.White,
                  ),
              ) {
                Text("Img ${i + 1}")
              }
            }
          }
        }
      }
    }
  }
}
