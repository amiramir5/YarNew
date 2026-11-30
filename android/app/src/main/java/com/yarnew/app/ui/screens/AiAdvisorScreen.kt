package com.yarnew.app.ui.screens

import androidx.compose.foundation.background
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.data.repository.AiAdvisorRepository
import com.yarnew.app.ui.theme.PrimaryBlue
import kotlinx.coroutines.launch

data class ChatMessage(val isUser: Boolean, val text: String)

@Composable
fun AiAdvisorScreen() {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()
    val repository = remember { AiAdvisorRepository(context) }

    var inputPrompt by remember { mutableStateOf("") }
    var isLoading by remember { mutableStateOf(false) }
    var messages by remember {
        mutableStateOf(
            listOf(
                ChatMessage(false, "سلام داوطلب پرتلاش! من مشاور هوشمند کنکوریار با مدل Gemini 4 Hydrogen هستم. در تحلیل کارنامه، آزمون‌سنجی، رفع اشکال تستی یا برنامه‌ریزی روزانه چطور کمکت کنم؟")
            )
        )
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.SpaceBetween
    ) {
        // Model Header
        Card(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(16.dp),
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Icon(Icons.Default.AutoAwesome, contentDescription = null, tint = PrimaryBlue)
                    Spacer(Modifier.width(8.dp))
                    Column {
                        Text("مشاور هوشمند کنکور", fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text("مدل فعال: Gemini 4 Hydrogen", fontSize = 11.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f))
                    }
                }

                Surface(
                    shape = RoundedCornerShape(8.dp),
                    color = PrimaryBlue.copy(alpha = 0.1f)
                ) {
                    Text(
                        text = "طرح رایگان فعال",
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                        color = PrimaryBlue,
                        fontWeight = FontWeight.Bold,
                        fontSize = 10.sp
                    )
                }
            }
        }

        Spacer(Modifier.height(8.dp))

        // Message List
        LazyColumn(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(messages) { msg ->
                val bubbleColor = if (msg.isUser) PrimaryBlue else MaterialTheme.colorScheme.surface
                val textColor = if (msg.isUser) Color.White else MaterialTheme.colorScheme.onSurface
                val alignment = if (msg.isUser) Alignment.End else Alignment.Start

                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = alignment
                ) {
                    Surface(
                        shape = RoundedCornerShape(
                            topStart = 16.dp,
                            topEnd = 16.dp,
                            bottomStart = if (msg.isUser) 16.dp else 4.dp,
                            bottomEnd = if (msg.isUser) 4.dp else 16.dp
                        ),
                        color = bubbleColor,
                        shadowElevation = 1.dp
                    ) {
                        Text(
                            text = msg.text,
                            modifier = Modifier.padding(14.dp),
                            color = textColor,
                            fontSize = 13.sp,
                            lineHeight = 20.sp
                        )
                    }
                }
            }

            if (isLoading) {
                item {
                    Text(
                        text = "مشاور در حال تحلیل و پاسخ‌گویی...",
                        fontSize = 11.sp,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )
                }
            }
        }

        Spacer(Modifier.height(8.dp))

        // Input bar
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = inputPrompt,
                onValueChange = { inputPrompt = it },
                placeholder = { Text("سوال یا تحلیل درسی‌ات را بپرس...") },
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(16.dp),
                maxLines = 3
            )

            IconButton(
                onClick = {
                    val prompt = inputPrompt.trim()
                    if (prompt.isNotBlank() && !isLoading) {
                        messages = messages + ChatMessage(true, prompt)
                        inputPrompt = ""
                        isLoading = true
                        coroutineScope.launch {
                            val res = repository.askCounselor(prompt)
                            isLoading = false
                            val reply = res.getOrElse { "خطا در دریافت پاسخ: ${it.message}" }
                            messages = messages + ChatMessage(false, reply)
                        }
                    }
                },
                modifier = Modifier
                    .size(48.dp)
                    .background(PrimaryBlue, RoundedCornerShape(14.dp))
            ) {
                Icon(Icons.Default.Send, contentDescription = "ارسال", tint = Color.White)
            }
        }
    }
}
