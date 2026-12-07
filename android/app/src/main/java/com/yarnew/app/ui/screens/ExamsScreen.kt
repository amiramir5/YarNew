package com.yarnew.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import com.yarnew.app.data.local.entity.Exam
import com.yarnew.app.data.repository.StudyRepository
import com.yarnew.app.utils.PersianDate
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.*

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExamsScreen(studyRepository: StudyRepository) {
    val coroutineScope = rememberCoroutineScope()
    val exams by studyRepository.getAllExams().collectAsState(initial = emptyList())

    var showAddDialog by remember { mutableStateOf(false) }
    var examTitle by remember { mutableStateOf("") }
    var totalQuestionsText by remember { mutableStateOf("30") }
    var correctCountText by remember { mutableStateOf("20") }
    var wrongCountText by remember { mutableStateOf("5") }

    val avgPercentage = remember(exams) {
        if (exams.isEmpty()) 0.0 else exams.map { it.percentage }.average()
    }

    Scaffold(
        floatingActionButton = {
            FloatingActionButton(
                onClick = { showAddDialog = true },
                containerColor = MaterialTheme.colorScheme.primary,
                contentColor = MaterialTheme.colorScheme.onPrimary
            ) {
                Icon(Icons.Default.Add, contentDescription = "ثبت آزمون جدید")
            }
        }
    ) { paddingValues ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(paddingValues)
                .padding(16.dp)
        ) {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(16.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.primaryContainer)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = "تحلیل عملکرد آزمون‌ها",
                            style = MaterialTheme.typography.titleLarge,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "تعداد آزمون‌ها: ${exams.size}",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                        )
                    }

                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = "میانگین تراز / درصد",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onPrimaryContainer.copy(alpha = 0.8f)
                        )
                        Text(
                            text = "%.1f%%".format(avgPercentage),
                            style = MaterialTheme.typography.headlineMedium,
                            color = MaterialTheme.colorScheme.onPrimaryContainer
                        )
                    }
                }
            }

            Spacer(modifier = Modifier.height(16.dp))

            if (exams.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = "هنوز آزمونی ثبت نشده است.\nبا کلیک روی دکمه + کارنامه آزمون آزمایشی خود را اضافه کنید.",
                        style = MaterialTheme.typography.bodyLarge,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )
                }
            } else {
                LazyColumn(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(exams, key = { it.id }) { exam ->
                        ExamItemCard(
                            exam = exam,
                            onDelete = {
                                coroutineScope.launch {
                                    studyRepository.deleteExam(exam.id)
                                }
                            }
                        )
                    }
                }
            }
        }
    }

    if (showAddDialog) {
        AlertDialog(
            onDismissRequest = { showAddDialog = false },
            title = { Text("ثبت نتیجه آزمون جدید") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = examTitle,
                        onValueChange = { examTitle = it },
                        label = { Text("نام آزمون / مبحث (مثلا قلم‌چی جامع ۱)") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = totalQuestionsText,
                        onValueChange = { totalQuestionsText = it },
                        label = { Text("تعداد کل سوالات") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = correctCountText,
                        onValueChange = { correctCountText = it },
                        label = { Text("تعداد پاسخ صحیح") },
                        modifier = Modifier.fillMaxWidth()
                    )
                    OutlinedTextField(
                        value = wrongCountText,
                        onValueChange = { wrongCountText = it },
                        label = { Text("تعداد پاسخ غلط") },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            },
            confirmButton = {
                Button(
                    onClick = {
                        val total = totalQuestionsText.toIntOrNull() ?: 30
                        val correct = correctCountText.toIntOrNull() ?: 0
                        val wrong = wrongCountText.toIntOrNull() ?: 0
                        val white = (total - correct - wrong).coerceAtLeast(0)

                        // Formula: ((correct * 3 - wrong) / (total * 3)) * 100
                        val percentage = if (total > 0) {
                            (((correct * 3.0) - wrong) / (total * 3.0) * 100.0).coerceIn(-33.3, 100.0)
                        } else 0.0

                        val today = SimpleDateFormat("yyyy-MM-dd", Locale.getDefault()).format(Date())
                        val exam = Exam(
                            id = UUID.randomUUID().toString(),
                            title = examTitle.trim().ifEmpty { "آزمون آزمایشی" },
                            date = today,
                            totalQuestions = total,
                            correctCount = correct,
                            wrongCount = wrong,
                            whiteCount = white,
                            percentage = percentage,
                            notes = "",
                            createdAt = System.currentTimeMillis()
                        )
                        coroutineScope.launch {
                            studyRepository.saveExam(exam)
                        }
                        examTitle = ""
                        showAddDialog = false
                    }
                ) {
                    Text("محاسبه و ذخیره")
                }
            },
            dismissButton = {
                TextButton(onClick = { showAddDialog = false }) {
                    Text("انصراف")
                }
            }
        )
    }
}

@Composable
fun ExamItemCard(
    exam: Exam,
    onDelete: () -> Unit
) {
    Card(
        modifier = Modifier.fillMaxWidth(),
        shape = RoundedCornerShape(12.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        elevation = CardDefaults.cardElevation(defaultElevation = 2.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = exam.title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = "تاریخ: ${PersianDate.formatIso(exam.date)} • صحیح: ${exam.correctCount} | غلط: ${exam.wrongCount} | نزده: ${exam.whiteCount}",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            Column(horizontalAlignment = Alignment.End) {
                Text(
                    text = "%.1f%%".format(exam.percentage),
                    style = MaterialTheme.typography.titleLarge,
                    color = if (exam.percentage >= 50) Color(0xFF10B981) else MaterialTheme.colorScheme.error
                )
                IconButton(onClick = onDelete, modifier = Modifier.size(24.dp)) {
                    Icon(
                        Icons.Default.Delete,
                        contentDescription = "حذف",
                        tint = MaterialTheme.colorScheme.error.copy(alpha = 0.6f)
                    )
                }
            }
        }
    }
}
