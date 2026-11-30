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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.data.local.entity.MistakeCardEntity
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.ErrorRose
import com.yarnew.app.ui.theme.PrimaryBlue

@Composable
fun LeitnerScreen() {
    var cards by remember {
        mutableStateOf(
            listOf(
                MistakeCardEntity(
                    id = "c1",
                    userEmail = "user@yarnew.local",
                    subject = "زیست‌شناسی",
                    topic = "شارش انرژی",
                    questionText = "در زنجیره انتقال الکترون تیلاکوئید، اولین گیرنده الکترون کدام است؟",
                    myAnswer = "پلاستوکینون",
                    correctAnswer = "فئوفیتین در فتوسیستم ۲",
                    explanation = "دام تستی رایج: گیرنده اولیه الکترون در فتوسیستم ۲ فئوفیتین است نه پلاستوکینون.",
                    dominantCause = "دام مفهومی",
                    leitnerBox = 2,
                    nextReviewDate = "1405-08-30"
                ),
                MistakeCardEntity(
                    id = "c2",
                    userEmail = "user@yarnew.local",
                    subject = "شیمی",
                    topic = "تعادل شیمیایی",
                    questionText = "تغییر حجم ظرف در تعادل گازی با تعداد مول‌های برابر در دو طرف چه اثری دارد؟",
                    myAnswer = "تغییر جهت تعادل",
                    correctAnswer = "هیچ اثری بر جهت تعادل ندارد",
                    explanation = "چون دلتا n گازها صفر است، فشار و حجم تعادل را جابجا نمی‌کنند.",
                    dominantCause = "بی‌دقتی در محاسبه",
                    leitnerBox = 1,
                    nextReviewDate = "1405-08-30"
                )
            )
        )
    }

    var activeCardIndex by remember { mutableStateOf(0) }
    var isAnswerRevealed by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Top 5-box visual tabs
        Text(
            text = "جعبه لایتنر ۵ خانه‌ای کنکور",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Black
        )

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            for (box in 1..5) {
                val countInBox = cards.count { it.leitnerBox == box }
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

        // Active Card Study / Flip
        if (cards.isNotEmpty() && activeCardIndex < cards.size) {
            val currentCard = cards[activeCardIndex]

            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .weight(1f),
                shape = RoundedCornerShape(24.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
                elevation = CardDefaults.cardElevation(defaultElevation = 3.dp)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    // Card Header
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

                    // Question & Answer
                    Column(modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "صورت سوال / نکته اشتباه:",
                            fontSize = 12.sp,
                            color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                        )
                        Spacer(Modifier.height(6.dp))
                        Text(
                            text = currentCard.questionText,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )

                        if (isAnswerRevealed) {
                            Spacer(Modifier.height(16.dp))
                            Divider()
                            Spacer(Modifier.height(12.dp))

                            Text(
                                text = "پاسخ صحیح و تحلیل علت خطا:",
                                fontSize = 12.sp,
                                color = AccentEmerald
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = currentCard.correctAnswer,
                                fontWeight = FontWeight.Bold,
                                color = AccentEmerald
                            )
                            Spacer(Modifier.height(4.dp))
                            Text(
                                text = currentCard.explanation,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }

                    // Action buttons
                    if (!isAnswerRevealed) {
                        Button(
                            onClick = { isAnswerRevealed = true },
                            modifier = Modifier.fillMaxWidth().height(48.dp),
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
                                    // Forget: return to box 1
                                    val updated = currentCard.copy(leitnerBox = 1)
                                    cards = cards.toMutableList().apply { set(activeCardIndex, updated) }
                                    isAnswerRevealed = false
                                    activeCardIndex = (activeCardIndex + 1) % cards.size
                                },
                                modifier = Modifier.weight(1f).height(48.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = ErrorRose)
                            ) {
                                Text("فراموش کرده بودم (خانه ۱)")
                            }

                            Button(
                                onClick = {
                                    // Remember: advance box
                                    val nextBox = (currentCard.leitnerBox + 1).coerceAtMost(5)
                                    val updated = currentCard.copy(leitnerBox = nextBox)
                                    cards = cards.toMutableList().apply { set(activeCardIndex, updated) }
                                    isAnswerRevealed = false
                                    activeCardIndex = (activeCardIndex + 1) % cards.size
                                },
                                modifier = Modifier.weight(1f).height(48.dp),
                                shape = RoundedCornerShape(14.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = AccentEmerald)
                            ) {
                                Text("به خاطر داشتم (ارتقا)")
                            }
                        }
                    }
                }
            }
        } else {
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "هیچ کارتی برای مرور امروز باقی نمانده است! 🎉",
                    fontWeight = FontWeight.Bold
                )
            }
        }
    }
}
