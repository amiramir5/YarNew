package com.yarnew.app.ui.screens

import androidx.compose.foundation.background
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
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.PrimaryBlue

@Composable
fun SharedStudyScreen() {
    var pairCode by remember { mutableStateOf("YAR-8492") }
    var myName by remember { mutableStateOf("عضو ۱ (شما)") }
    var partnerName by remember { mutableStateOf("عضو ۲ (پارتنر درسی)") }
    var isPartnerStudying by remember { mutableStateOf(true) }
    var partnerSubject by remember { mutableStateOf("زیست‌شناسی - فصل ۳") }
    var partnerTodayMinutes by remember { mutableStateOf(290) }
    var myTodayMinutes by remember { mutableStateOf(345) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        // Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text(
                    text = "فضای مطالعه اشتراکی (پارتنر درسی)",
                    style = MaterialTheme.typography.titleLarge,
                    fontWeight = FontWeight.Black
                )
                Text(
                    text = "مشاهده زنده وضعیت پارتنر بدون نقض حریم خصوصی",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                )
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = AccentEmerald.copy(alpha = 0.15f)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(Icons.Default.Wifi, contentDescription = null, tint = AccentEmerald, modifier = Modifier.size(16.dp))
                    Text("اتصال فعال", color = AccentEmerald, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                }
            }
        }

        // Comparison Cards
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            // My Box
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

            // Partner Box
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
                        text = if (isPartnerStudying) "در حال مطالعه: $partnerSubject" else "در حال استراحت",
                        style = MaterialTheme.typography.bodySmall,
                        color = if (isPartnerStudying) AccentEmerald else Color.Gray
                    )
                }
            }
        }

        // Room & Invite Info Card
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
            }
        }
    }
}
