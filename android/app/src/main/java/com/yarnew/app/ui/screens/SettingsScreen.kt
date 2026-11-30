package com.yarnew.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.data.repository.SettingsRepository
import com.yarnew.app.ui.theme.PrimaryBlue

@Composable
fun SettingsScreen(
    currentTheme: String,
    onThemeChange: (String) -> Unit
) {
    val context = LocalContext.current
    val repository = remember { SettingsRepository(context) }

    var goalMinutes by remember { mutableStateOf(repository.getDailyGoalMinutes()) }
    var goalTests by remember { mutableStateOf(repository.getDailyGoalTests()) }
    var keepScreenAwake by remember { mutableStateOf(repository.isScreenAwakeEnabled()) }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text(
                text = "تنظیمات اپلیکیشن YarNew",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black
            )
        }

        // Theme Selection Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "پوسته و تم بصری",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        FilterChip(
                            selected = currentTheme == "light",
                            onClick = { onThemeChange("light"); repository.setTheme("light") },
                            label = { Text("روشن (دیلایت)") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = currentTheme == "dark",
                            onClick = { onThemeChange("dark"); repository.setTheme("dark") },
                            label = { Text("تاریک (شب)") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = currentTheme == "system",
                            onClick = { onThemeChange("system"); repository.setTheme("system") },
                            label = { Text("خودکار سیستم") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

        // Study Goals Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = "اهداف مطالعه روزانه",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("هدف ساعت مطالعه:")
                        Text("${goalMinutes / 60} ساعت در روز", fontWeight = FontWeight.Bold, color = PrimaryBlue)
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("هدف تست روزانه:")
                        Text("$goalTests تست", fontWeight = FontWeight.Bold, color = PrimaryBlue)
                    }
                }
            }
        }

        // Screen Awake Setting
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text("روشن ماندن صفحه در حین تایمر", fontWeight = FontWeight.Bold)
                        Text("جلوگیری از قفل شدن گوشی هنگام مطالعه", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f))
                    }

                    Switch(
                        checked = keepScreenAwake,
                        onCheckedChange = {
                            keepScreenAwake = it
                            repository.setScreenAwakeEnabled(it)
                        }
                    )
                }
            }
        }
    }
}
