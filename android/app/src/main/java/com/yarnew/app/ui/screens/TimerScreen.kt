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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.service.StudyTimerForegroundService
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.PrimaryBlue

@Composable
fun TimerScreen() {
    val context = LocalContext.current
    val timerState by StudyTimerForegroundService.timerState.collectAsState()

    var selectedSubject by remember { mutableStateOf("زیست‌شناسی") }
    var selectedTopic by remember { mutableStateOf("گفتار ۲ - ساختار DNA") }
    var testCount by remember { mutableStateOf(0) }
    var keepScreenAwake by remember { mutableStateOf(true) }

    // Manage screen awake flag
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
        // Top subject selector
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = "اتاق تمرکز و مطالعه فعال",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black
            )

            Spacer(Modifier.height(12.dp))

            // Subject pills
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.Center
            ) {
                subjects.forEach { subj ->
                    val isSelected = selectedSubject == subj
                    Surface(
                        modifier = Modifier
                            .padding(horizontal = 4.dp)
                            .clickable { selectedSubject = subj },
                        shape = RoundedCornerShape(12.dp),
                        color = if (isSelected) PrimaryBlue else MaterialTheme.colorScheme.surface,
                        border = androidx.compose.foundation.BorderStroke(
                            1.dp,
                            if (isSelected) PrimaryBlue else MaterialTheme.colorScheme.outline.copy(alpha = 0.3f)
                        )
                    ) {
                        Text(
                            text = subj,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Normal,
                            color = if (isSelected) Color.White else MaterialTheme.colorScheme.onSurface
                        )
                    }
                }
            }
        }

        // Central Big Timer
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
                    text = if (timerState.isRunning) "در حال ثبت پارت مطالعه..." else "متوقف شده",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                )
            }
        }

        // Screen awake switch & Controls
        Column(
            modifier = Modifier.fillMaxWidth(),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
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
                    onCheckedChange = { keepScreenAwake = it }
                )
            }

            // Controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (!timerState.isRunning) {
                    Button(
                        onClick = {
                            val intent = Intent(context, StudyTimerForegroundService::class.java).apply {
                                action = StudyTimerForegroundService.ACTION_START
                                putExtra(StudyTimerForegroundService.EXTRA_SUBJECT, selectedSubject)
                                putExtra(StudyTimerForegroundService.EXTRA_TOPIC, selectedTopic)
                            }
                            context.startService(intent)
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(54.dp),
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = AccentEmerald)
                    ) {
                        Icon(Icons.Default.PlayArrow, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("شروع مطالعه", fontWeight = FontWeight.Bold)
                    }
                } else {
                    Button(
                        onClick = {
                            val intent = Intent(context, StudyTimerForegroundService::class.java).apply {
                                action = StudyTimerForegroundService.ACTION_PAUSE
                            }
                            context.startService(intent)
                        },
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
                            val intent = Intent(context, StudyTimerForegroundService::class.java).apply {
                                action = StudyTimerForegroundService.ACTION_STOP
                            }
                            context.startService(intent)
                        },
                        modifier = Modifier
                            .weight(1f)
                            .height(54.dp),
                        shape = RoundedCornerShape(16.dp),
                        colors = ButtonDefaults.buttonColors(containerColor = PrimaryBlue)
                    ) {
                        Icon(Icons.Default.Check, contentDescription = null)
                        Spacer(Modifier.width(8.dp))
                        Text("ثبت و اتمام پارت", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}
