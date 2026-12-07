package com.yarnew.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.data.local.entity.MistakeCardEntity
import com.yarnew.app.data.repository.StudyRepository
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.ErrorRose
import com.yarnew.app.ui.theme.PrimaryBlue
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.util.UUID

@Composable
fun LeitnerScreen(studyRepository: StudyRepository) {
    val coroutineScope = rememberCoroutineScope()
    val today = remember { LocalDate.now().toString() }

    val allCards by studyRepository.getAllCards().collectAsState(initial = emptyList())
    val dueCards = remember(allCards, today) { allCards.filter { it.nextReviewDate <= today } }

    var activeCardId by remember { mutableStateOf<String?>(null) }
    var isAnswerRevealed by remember { mutableStateOf(false) }
    var showAddDialog by remember { mutableStateOf(false) }

    val currentCard = dueCards.firstOrNull { it.id == activeCardId } ?: dueCards.firstOrNull()

    LaunchedEffect(currentCard?.id) {
        isAnswerRevealed = false
    }

    if (showAddDialog) {
        AddMistakeDialog(
            onDismiss = { showAddDialog = false },
            onSave = { subject, topic, question, myAnswer, correctAnswer, explanation ->
                coroutineScope.launch {
                    studyRepository.saveCard(
                        MistakeCardEntity(
                            id = UUID.randomUUID().toString(),
                            userEmail = studyRepository.userEmail,
                            subject = subject,
                            topic = topic,
                            questionText = question,
                            myAnswer = myAnswer,
                            correctAnswer = correctAnswer,
                            explanation = explanation,
                            dominantCause = "مرور دستی",
                            leitnerBox = 1,
                            nextReviewDate = today
                        )
                    )
                }
                showAddDialog = false
            }
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "جعبه لایتنر ۵ خانه‌ای کنکور",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.Black
                    )
                    Text(
                        text = "امروز ${dueCards.size} کارت آماده مرور است",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )
                }
                IconButton(onClick = { showAddDialog = true }) {
                    Icon(Icons.Default.Add, contentDescription = "افزودن کارت")
                }
            }
        }

        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                for (box in 1..5) {
                    val countInBox = allCards.count { it.leitnerBox == box }
                    Card(
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(12.dp),
                        colors = CardDefaults.cardColors(
                            containerColor = if (box == 1) Color(0xFFFEF2F2) else MaterialTheme.colorScheme.surface
                        ),
                        elevation = CardDefaults.cardElevation(defaultElevation = 1.dp)
                    ) {
                        Column(
                            modifier = Modifier.padding(vertical = 8.dp),
                            horizontalAlignment = Alignment.CenterHorizontally
                        ) {
                            Text("خانه $box", fontSize = 11.sp, fontWeight = FontWeight.Bold)
                            Text(
                                text = "$countInBox",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Black,
                                color = PrimaryBlue
                            )
                        }
                    }
                }
            }
        }

        if (currentCard != null) {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(24.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                    elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(20.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = PrimaryBlue.copy(alpha = 0.15f)
                            ) {
                                Text(
                                    text = "${currentCard.subject} - ${currentCard.topic}",
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    color = PrimaryBlue
                                )
                            }

                            Text(
                                text = "خانه ${currentCard.leitnerBox}",
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Black
                            )
                        }

                        Text(
                            text = "صورت سوال / نکته اشتباه:",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                        )
                        Text(
                            text = currentCard.questionText,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )

                        if (isAnswerRevealed) {
                            HorizontalDivider()
                            Text(
                                text = "پاسخ صحیح و تحلیل علت خطا:",
                                fontSize = 12.sp,
                                color = AccentEmerald
                            )
                            Text(
                                text = currentCard.correctAnswer,
                                fontWeight = FontWeight.Bold,
                                color = AccentEmerald
                            )
                            if (currentCard.explanation.isNotBlank()) {
                                Text(
                                    text = currentCard.explanation,
                                    style = MaterialTheme.typography.bodyMedium
                                )
                            }
                        }

                        if (!isAnswerRevealed) {
                            Button(
                                onClick = { isAnswerRevealed = true },
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(48.dp),
                                shape = RoundedCornerShape(14.dp)
                            ) {
                                Icon(Icons.Default.Visibility, contentDescription = null)
                                Spacer(Modifier.width(8.dp))
                                Text("نمایش پاسخ و تحلیل")
                            }
                        } else {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                Button(
                                    onClick = {
                                        coroutineScope.launch {
                                            studyRepository.reviewCard(currentCard, remembered = false)
                                        }
                                        isAnswerRevealed = false
                                    },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(14.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = ErrorRose)
                                ) {
                                    Text("فراموش کردم")
                                }

                                Button(
                                    onClick = {
                                        coroutineScope.launch {
                                            studyRepository.reviewCard(currentCard, remembered = true)
                                        }
                                        isAnswerRevealed = false
                                    },
                                    modifier = Modifier
                                        .weight(1f)
                                        .height(48.dp),
                                    shape = RoundedCornerShape(14.dp),
                                    colors = ButtonDefaults.buttonColors(containerColor = AccentEmerald)
                                ) {
                                    Text("به خاطر داشتم")
                                }
                            }
                        }
                    }
                }
            }
        } else {
            item {
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    shape = RoundedCornerShape(20.dp),
                    colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
                ) {
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = AccentEmerald,
                            modifier = Modifier.size(40.dp)
                        )
                        Text(
                            text = if (allCards.isEmpty()) {
                                "هنوز کارتی ثبت نشده است.\nبا دکمه + اولین اشتباه خود را اضافه کنید."
                            } else {
                                "برای امروز کارت آماده مروری باقی نمانده است! 🎉"
                            },
                            fontWeight = FontWeight.Bold,
                            textAlign = androidx.compose.ui.text.style.TextAlign.Center
                        )
                        Button(
                            onClick = { showAddDialog = true },
                            shape = RoundedCornerShape(14.dp)
                        ) {
                            Icon(Icons.Default.Add, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("افزودن کارت اشتباه")
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AddMistakeDialog(
    onDismiss: () -> Unit,
    onSave: (subject: String, topic: String, question: String, myAnswer: String, correctAnswer: String, explanation: String) -> Unit
) {
    var subject by remember { mutableStateOf("زیست‌شناسی") }
    var topic by remember { mutableStateOf("") }
    var question by remember { mutableStateOf("") }
    var myAnswer by remember { mutableStateOf("") }
    var correctAnswer by remember { mutableStateOf("") }
    var explanation by remember { mutableStateOf("") }

    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("افزودن کارت اشتباه") },
        text = {
            LazyColumn(
                modifier = Modifier.heightIn(max = 420.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                item {
                    OutlinedTextField(
                        value = subject,
                        onValueChange = { subject = it },
                        label = { Text("درس") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
                item {
                    OutlinedTextField(
                        value = topic,
                        onValueChange = { topic = it },
                        label = { Text("مبحث") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
                item {
                    OutlinedTextField(
                        value = question,
                        onValueChange = { question = it },
                        label = { Text("صورت سوال یا نکته") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2
                    )
                }
                item {
                    OutlinedTextField(
                        value = myAnswer,
                        onValueChange = { myAnswer = it },
                        label = { Text("پاسخ من (اشتباه)") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2
                    )
                }
                item {
                    OutlinedTextField(
                        value = correctAnswer,
                        onValueChange = { correctAnswer = it },
                        label = { Text("پاسخ صحیح") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2
                    )
                }
                item {
                    OutlinedTextField(
                        value = explanation,
                        onValueChange = { explanation = it },
                        label = { Text("تحلیل علت خطا (اختیاری)") },
                        modifier = Modifier.fillMaxWidth(),
                        minLines = 2
                    )
                }
            }
        },
        confirmButton = {
            Button(
                onClick = {
                    if (question.isNotBlank() && correctAnswer.isNotBlank()) {
                        onSave(
                            subject.trim().ifBlank { "عمومی" },
                            topic.trim().ifBlank { "مرور" },
                            question.trim(),
                            myAnswer.trim(),
                            correctAnswer.trim(),
                            explanation.trim()
                        )
                    }
                }
            ) {
                Text("ذخیره")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("انصراف") }
        }
    )
}
