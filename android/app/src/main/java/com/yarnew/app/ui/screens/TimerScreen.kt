package com.yarnew.app.ui.screens

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.yarnew.app.data.repository.StudyRepository
import com.yarnew.app.service.StudyTimerForegroundService
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.PrimaryBlue
import kotlinx.coroutines.launch
import java.time.LocalDate
import kotlin.math.ceil

@Composable
fun TimerScreen(studyRepository: StudyRepository) {
    val context = LocalContext.current
    val timerState by StudyTimerForegroundService.timerState.collectAsState()
    val coroutineScope = rememberCoroutineScope()

    val prefs = remember {
        context.getSharedPreferences("yarnew_prefs", Context.MODE_PRIVATE)
    }

    var selectedSubject by remember { mutableStateOf("زیست‌شناسی") }
    var selectedTopic by remember { mutableStateOf("مرور فصل جاری") }
    var testCountText by remember { mutableStateOf("0") }
    var keepScreenAwake by remember { mutableStateOf(prefs.getBoolean("screen_awake", true)) }

    fun sendAction(action: String) {
        val intent = Intent(context, StudyTimerForegroundService::class.java).apply {
            this.action = action
            putExtra(StudyTimerForegroundService.EXTRA_SUBJECT, selectedSubject)
            putExtra(StudyTimerForegroundService.EXTRA_TOPIC, selectedTopic)
        }
        ContextCompat.startForegroundService(context, intent)
    }

    DisposableEffect(keepScreenAwake, timerState.isRunning) {
        val window = (context as? Activity)?.window
        if (keepScreenAwake && timerState.isRunning) {
            window?.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        } else {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
        onDispose {
            window?.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        }
    }

    val subjects = listOf("زیست‌شناسی", "شیمی", "فیزیک", "ریاضی", "زمین‌شناسی")

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(20.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "اتاق تمرکز و مطالعه فعال",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black
            )

            Spacer(Modifier.height(12.dp))

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center
            ) {
                subjects.forEach { subj ->
                    val isSelected = selectedSubject == subj
                    Surface(
                        modifier = Modifier
                            .padding(horizontal = 3.dp)
                            .clickable(enabled = !timerState.isRunning) { selectedSubject = subj },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isSelected) PrimaryBlue else MaterialTheme.colorScheme.surface,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (isSelected) PrimaryBlue else MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)
                        )
                    ) {
                        Text(
                            text = subj,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp),
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (isSelected) Color.White else MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            OutlinedTextField(
                value = selectedTopic,
                onValueChange = { selectedTopic = it },
                label = { Text("مبحث / فصل") },
                enabled = !timerState.isRunning,
                singleLine = true,
                modifier = Modifier.fillMaxWidth()
            )
        }

        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier
                .size(260.dp)
                .clip(CircleShape)
                .background(MaterialTheme.colorScheme.surface)
        ) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                val totalSec = timerState.elapsedSeconds
                val hours = totalSec / 3600
                val mins = (totalSec % 3600) / 60
                val secs = totalSec % 60
                val timeString = String.format("%02d:%02d:%02d", hours, mins, secs)

                Text(
                    text = timeString,
                    fontSize = 42.sp,
                    fontFamily = FontFamily.Monospace,
                    fontWeight = FontWeight.Black,
                    color = if (timerState.isRunning) PrimaryBlue else MaterialTheme.colorScheme.onSurface
                )

                Text(
                    text = when {
                        timerState.isRunning -> "در حال ثبت پارت مطالعه..."
                        timerState.isPaused -> "توقف موقت"
                        else -> "آماده شروع"
                    },
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                )
            }
        }

        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = "روشن نگه داشتن صفحه نمایش در حین پارت",
                    style = MaterialTheme.typography.bodySmall
                )
                Switch(
                    checked = keepScreenAwake,
                    onCheckedChange = {
                        keepScreenAwake = it
                        prefs.edit().putBoolean("screen_awake", it).apply()
                    }
                )
            }

            OutlinedTextField(
                value = testCountText,
                onValueChange = { testCountText = it.filter { ch -> ch.isDigit() }.take(4) },
                label = { Text("تعداد تست‌های حل‌شده در این پارت") },
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                singleLine = true,
                enabled = !timerState.isRunning,
                modifier = Modifier.fillMaxWidth()
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                when {
                    timerState.isRunning -> {
                        Button(
                            onClick = { sendAction(StudyTimerForegroundService.ACTION_PAUSE) },
                            modifier = Modifier
                                .weight(1f)
                                .height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF64748B))
                        ) {
                            Icon(Icons.Default.Pause, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("توقف موقت", fontWeight = FontWeight.Bold)
                        }

                        Button(
                            onClick = {
                                val elapsed = timerState.elapsedSeconds
                                val tests = testCountText.toIntOrNull() ?: 0
                                val startedAt = timerState.startedAt.takeIf { it > 0 }
                                    ?: (System.currentTimeMillis() - elapsed * 1000)
                                if (elapsed > 0) {
                                    coroutineScope.launch {
                                        studyRepository.saveStudySession(
                                            subject = timerState.subject.ifBlank { selectedSubject },
                                            topic = timerState.topic.ifBlank { selectedTopic },
                                            minutes = ceil(elapsed / 60.0).toInt().coerceAtLeast(1),
                                            testCount = tests,
                                            day = LocalDate.now().toString(),
                                            startTimestamp = startedAt,
                                            endTimestamp = System.currentTimeMillis()
                                        )
                                    }
                                }
                                sendAction(StudyTimerForegroundService.ACTION_STOP)
                                testCountText = "0"
                            },
                            modifier = Modifier
                                .weight(1f)
                                .height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                        ) {
                            Icon(Icons.Default.Check, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("ثبت و اتمام", fontWeight = FontWeight.Bold)
                        }
                    }

                    timerState.isPaused && timerState.elapsedSeconds > 0 -> {
                        Button(
                            onClick = { sendAction(StudyTimerForegroundService.ACTION_RESUME) },
                            modifier = Modifier
                                .weight(1f)
                                .height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AccentEmerald)
                        ) {
                            Icon(Icons.Default.PlayArrow, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("ادامه مطالعه", fontWeight = FontWeight.Bold)
                        }

                        Button(
                            onClick = {
                                val elapsed = timerState.elapsedSeconds
                                val tests = testCountText.toIntOrNull() ?: 0
                                val startedAt = timerState.startedAt.takeIf { it > 0 }
                                    ?: (System.currentTimeMillis() - elapsed * 1000)
                                if (elapsed > 0) {
                                    coroutineScope.launch {
                                        studyRepository.saveStudySession(
                                            subject = timerState.subject.ifBlank { selectedSubject },
                                            topic = timerState.topic.ifBlank { selectedTopic },
                                            minutes = ceil(elapsed / 60.0).toInt().coerceAtLeast(1),
                                            testCount = tests,
                                            day = LocalDate.now().toString(),
                                            startTimestamp = startedAt,
                                            endTimestamp = System.currentTimeMillis()
                                        )
                                    }
                                }
                                sendAction(StudyTimerForegroundService.ACTION_STOP)
                                testCountText = "0"
                            },
                            modifier = Modifier
                                .weight(1f)
                                .height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                        ) {
                            Icon(Icons.Default.Check, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("ثبت و اتمام", fontWeight = FontWeight.Bold)
                        }
                    }

                    else -> {
                        Button(
                            onClick = { sendAction(StudyTimerForegroundService.ACTION_START) },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(54.dp),
                            shape = RoundedCornerShape(16.dp),
                            colors = ButtonDefaults.buttonColors(containerColor = AccentEmerald)
                        ) {
                            Icon(Icons.Default.PlayArrow, contentDescription = null)
                            Spacer(Modifier.width(8.dp))
                            Text("شروع مطالعه", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}
