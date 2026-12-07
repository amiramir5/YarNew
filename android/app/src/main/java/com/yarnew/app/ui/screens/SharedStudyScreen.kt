package com.yarnew.app.ui.screens

import androidx.compose.foundation.layout.*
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
import com.yarnew.app.data.repository.SharedStudyRepository
import com.yarnew.app.data.repository.StudyRepository
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.PrimaryBlue
import java.time.LocalDate

@Composable
fun SharedStudyScreen(
    partnerRepository: SharedStudyRepository,
    studyRepository: StudyRepository
) {
    val pairCode = "YAR-8492"
    val partnerState by partnerRepository.getPartnerState(pairCode).collectAsState(initial = null)
    val sessions by studyRepository.getAllSessions().collectAsState(initial = emptyList())
    val today = remember { LocalDate.now().toString() }
    val myTodayMinutes = remember(sessions, today) {
        sessions.filter { it.day == today }.sumOf { it.minutes }
    }

    val myName = partnerState?.myName ?: "شما"
    val partnerName = partnerState?.partnerName ?: "در انتظار پارتنر درسی"
    val isPartnerStudying = partnerState?.isPartnerStudying ?: false
    val partnerSubject = partnerState?.partnerCurrentSubject.orEmpty()
    val partnerTodayMinutes = partnerState?.partnerTodayMinutes ?: 0
    val isConnected = partnerState != null

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "فضای مطالعه اشتراکی",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Black
                )
                Text(
                    text = "مشاهده وضعیت پارتنر درسی بدون نقض حریم خصوصی",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                )
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = if (isConnected) {
                    AccentEmerald.copy(alpha = 0.15f)
                } else {
                    MaterialTheme.colorScheme.outline.copy(alpha = 0.12f)
                }
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        if (isConnected) Icons.Default.Wifi else Icons.Default.WifiOff,
                        contentDescription = null,
                        tint = if (isConnected) AccentEmerald else Color.Gray,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = if (isConnected) "اتصال فعال" else "بدون پارتنر",
                        color = if (isConnected) AccentEmerald else Color.Gray,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Card(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(myName, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "${myTodayMinutes / 60}h ${myTodayMinutes % 60}m",
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = PrimaryBlue
                    )
                    Text("مطالعه امروز شما", style = MaterialTheme.typography.bodySmall)
                }
            }

            Card(
                modifier = Modifier.weight(1f),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(partnerName, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    Spacer(Modifier.height(8.dp))
                    Text(
                        text = "${partnerTodayMinutes / 60}h ${partnerTodayMinutes % 60}m",
                        fontSize = 24.sp,
                        fontWeight = FontWeight.Black,
                        color = AccentEmerald
                    )
                    Text(
                        text = when {
                            isPartnerStudying && partnerSubject.isNotBlank() -> "در حال مطالعه: $partnerSubject"
                            isPartnerStudying -> "در حال مطالعه"
                            isConnected -> "در حال استراحت"
                            else -> "پارتنری متصل نشده است"
                        },
                        style = MaterialTheme.typography.bodySmall,
                        color = if (isPartnerStudying) AccentEmerald else Color.Gray
                    )
                }
            }
        }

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
                    text = "اطلاعات اتاق مطالعه اشتراکی",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("کد اختصاصی اتاق:")
                    Surface(
                        shape = RoundedCornerShape(8.dp),
                        color = MaterialTheme.colorScheme.outline.copy(alpha = 0.1f)
                    ) {
                        Text(
                            text = pairCode,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                            fontWeight = FontWeight.Black
                        )
                    }
                }

                Text(
                    text = "یادداشت‌ها، آزمون‌ها و خطاهای اختصاصی شما هرگز به پارتنر درسی ارسال نمی‌شوند و فقط زمان کل و درس جاری مبادله می‌گردد.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                )

                if (!isConnected) {
                    Text(
                        text = "برای اتصال، کد اتاق را در نسخه وب YarNew با پارتنر خود به اشتراک بگذارید؛ وضعیت به‌صورت خودکار در همین صفحه نمایش داده می‌شود.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.5f)
                    )
                }
            }
        }
    }
}
