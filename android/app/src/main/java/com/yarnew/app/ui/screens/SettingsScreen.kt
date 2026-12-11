package com.yarnew.app.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.BuildConfig
import com.yarnew.app.YarNewApplication
import com.yarnew.app.data.remote.SupabaseApiClient
import com.yarnew.app.data.repository.AuthRepository
import com.yarnew.app.data.repository.SettingsRepository
import com.yarnew.app.ui.theme.PrimaryBlue
import kotlinx.coroutines.launch

@Composable
fun SettingsScreen(
    currentTheme: String,
    onThemeChange: (String) -> Unit
) {
    val context = LocalContext.current
    val repository = remember { SettingsRepository(context) }
    val authRepository = remember { AuthRepository(context) }
    val coroutineScope = rememberCoroutineScope()
    val prefs = remember { context.getSharedPreferences("yarnew_prefs", android.content.Context.MODE_PRIVATE) }

    var isLoggedIn by remember { mutableStateOf(authRepository.isLoggedIn()) }
    var loggedInEmail by remember {
        mutableStateOf(prefs.getString("user_email", "") ?: "")
    }
    var loginEmail by remember { mutableStateOf("") }
    var loginPassword by remember { mutableStateOf("") }
    var loginError by remember { mutableStateOf<String?>(null) }
    var isLoggingIn by remember { mutableStateOf(false) }

    var goalMinutes by remember { mutableStateOf(repository.getDailyGoalMinutes()) }
    var goalTests by remember { mutableStateOf(repository.getDailyGoalTests()) }
    var keepScreenAwake by remember { mutableStateOf(repository.isScreenAwakeEnabled()) }
    var apiKey by remember { mutableStateOf(repository.getGeminiApiKey()) }
    var model by remember { mutableStateOf(repository.getGeminiModel()) }
    var showKey by remember { mutableStateOf(false) }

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
                            onClick = { onThemeChange("light") },
                            label = { Text("روشن") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = currentTheme == "dark",
                            onClick = { onThemeChange("dark") },
                            label = { Text("تاریک") },
                            modifier = Modifier.weight(1f)
                        )
                        FilterChip(
                            selected = currentTheme == "system",
                            onClick = { onThemeChange("system") },
                            label = { Text("خودکار") },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        }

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

                    GoalRow(
                        title = "هدف ساعت مطالعه",
                        valueText = "${goalMinutes / 60} ساعت و ${goalMinutes % 60} دقیقه",
                        onMinus = {
                            goalMinutes = (goalMinutes - 30).coerceAtLeast(30)
                            repository.setDailyGoalMinutes(goalMinutes)
                        },
                        onPlus = {
                            goalMinutes = (goalMinutes + 30).coerceAtMost(18 * 60)
                            repository.setDailyGoalMinutes(goalMinutes)
                        }
                    )

                    GoalRow(
                        title = "هدف تست روزانه",
                        valueText = "$goalTests تست",
                        onMinus = {
                            goalTests = (goalTests - 10).coerceAtLeast(0)
                            repository.setDailyGoalTests(goalTests)
                        },
                        onPlus = {
                            goalTests = (goalTests + 10).coerceAtMost(500)
                            repository.setDailyGoalTests(goalTests)
                        }
                    )
                }
            }
        }

        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "حساب ابری (اختیاری)",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "با ورود به حساب، پارت‌های مطالعه به‌صورت خودکار با نسخه وب یارنیو همگام می‌شوند. بدون ورود هم همه‌چیز روی گوشی ذخیره می‌شود.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )

                    if (isLoggedIn) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("وارد شده به عنوان:", fontSize = 11.sp)
                                Text(
                                    loggedInEmail.ifBlank { "کاربر یارنیو" },
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 13.sp
                                )
                            }
                            TextButton(
                                onClick = {
                                    authRepository.logout()
                                    isLoggedIn = false
                                }
                            ) {
                                Text("خروج")
                            }
                        }

                        Button(
                            onClick = {
                                (context.applicationContext as YarNewApplication).enqueueImmediateSync()
                            },
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Icon(Icons.Default.CloudUpload, contentDescription = null)
                            Spacer(Modifier.width(6.dp))
                            Text("همگام‌سازی فوری")
                        }
                    } else {
                        OutlinedTextField(
                            value = loginEmail,
                            onValueChange = { loginEmail = it },
                            label = { Text("ایمیل حساب") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                        )

                        OutlinedTextField(
                            value = loginPassword,
                            onValueChange = { loginPassword = it },
                            label = { Text("رمز عبور") },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password)
                        )

                        loginError?.let { error ->
                            Text(
                                text = error,
                                color = MaterialTheme.colorScheme.error,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }

                        Button(
                            onClick = {
                                coroutineScope.launch {
                                    isLoggingIn = true
                                    loginError = null
                                    val client = SupabaseApiClient(
                                        BuildConfig.DEFAULT_SUPABASE_URL,
                                        BuildConfig.DEFAULT_SUPABASE_ANON_KEY
                                    )
                                    val result = client.signInWithEmail(
                                        loginEmail.trim(),
                                        loginPassword
                                    )
                                    result.onSuccess { token ->
                                        authRepository.setLoggedInUser(loginEmail.trim(), token)
                                        loggedInEmail = loginEmail.trim()
                                        isLoggedIn = true
                                        loginPassword = ""
                                        (context.applicationContext as YarNewApplication)
                                            .enqueueImmediateSync()
                                    }.onFailure { error ->
                                        loginError = error.message ?: "ورود ناموفق بود؛ ایمیل و رمز را بررسی کنید."
                                    }
                                    isLoggingIn = false
                                }
                            },
                            enabled = !isLoggingIn && loginEmail.isNotBlank() && loginPassword.isNotBlank(),
                            modifier = Modifier.fillMaxWidth(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            if (isLoggingIn) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(18.dp),
                                    strokeWidth = 2.dp,
                                    color = MaterialTheme.colorScheme.onPrimary
                                )
                            } else {
                                Text("ورود به حساب")
                            }
                        }
                    }
                }
            }
        }

        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = "مشاور هوش مصنوعی",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = "کلید Gemini را از Google AI Studio بگیرید. کلید فقط روی همین گوشی ذخیره می‌شود.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )

                    OutlinedTextField(
                        value = apiKey,
                        onValueChange = {
                            apiKey = it
                            repository.setGeminiApiKey(it)
                        },
                        label = { Text("Gemini API Key") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true,
                        visualTransformation = if (showKey) {
                            VisualTransformation.None
                        } else {
                            PasswordVisualTransformation()
                        },
                        trailingIcon = {
                            TextButton(onClick = { showKey = !showKey }) {
                                Text(if (showKey) "پنهان" else "نمایش", fontSize = 11.sp)
                            }
                        }
                    )

                    OutlinedTextField(
                        value = model,
                        onValueChange = {
                            model = it
                            repository.setGeminiModel(it)
                        },
                        label = { Text("مدل (مثلاً gemini-4-hydrogen)") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
            }
        }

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
                    Column(modifier = Modifier.weight(1f)) {
                        Text("روشن ماندن صفحه در حین تایمر", fontWeight = FontWeight.Bold)
                        Text(
                            "جلوگیری از قفل شدن گوشی هنگام مطالعه",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                        )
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

        item {
            Text(
                text = "نسخه ۳.۰.۰ • YarNew Android Companion",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.45f),
                modifier = Modifier.fillMaxWidth()
            )
        }
    }
}

@Composable
private fun GoalRow(
    title: String,
    valueText: String,
    onMinus: () -> Unit,
    onPlus: () -> Unit
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(title)
        Row(verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = onMinus) {
                Icon(Icons.Default.Remove, contentDescription = "کاهش")
            }
            Text(valueText, fontWeight = FontWeight.Bold, color = PrimaryBlue)
            IconButton(onClick = onPlus) {
                Icon(Icons.Default.Add, contentDescription = "افزایش")
            }
        }
    }
}
