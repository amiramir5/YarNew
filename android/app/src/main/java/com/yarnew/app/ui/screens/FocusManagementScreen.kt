package com.yarnew.app.ui.screens

import android.app.AppOpsManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Process
import android.provider.Settings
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.yarnew.app.ui.theme.AccentEmerald
import com.yarnew.app.ui.theme.PrimaryBlue

data class DistractionAppItem(
    val name: String,
    val packageName: String,
    var isBlocked: Boolean
)

@Composable
fun FocusManagementScreen() {
    val context = LocalContext.current

    var hasUsagePermission by remember {
        mutableStateOf(checkUsageStatsPermission(context))
    }

    var appsList by remember {
        mutableStateOf(
            listOf(
                DistractionAppItem("اینستاگرام (Instagram)", "com.instagram.android", true),
                DistractionAppItem("تلگرام (Telegram)", "org.telegram.messenger", true),
                DistractionAppItem("یوتیوب (YouTube)", "com.google.android.youtube", false),
                DistractionAppItem("توییتر / X", "com.twitter.android", true),
                DistractionAppItem("بازی‌ها و سرگرمی", "com.supercell.clashofclans", true)
            )
        )
    }

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        item {
            Text(
                text = "مدیریت تمرکز و مهار حواس‌پرتی",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Black
            )
            Text(
                text = "جلوگیری خودکار از ورود به برنامه‌های غیرمجاز در حین پارت فعال مطالعه",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
            )
        }

        // Permission Card
        item {
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(20.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("دسترسی پایش برنامه‌ها (Usage Access)", fontWeight = FontWeight.Bold)
                        Text(
                            text = if (hasUsagePermission) "فعال است ✅" else "غیرفعال",
                            color = if (hasUsagePermission) AccentEmerald else MaterialTheme.colorScheme.error,
                            fontWeight = FontWeight.Bold,
                            fontSize = 12.sp
                        )
                    }

                    Text(
                        text = "برای تشخیص اجرای برنامه‌های حواس‌پرت‌کن در زمان مطالعه، این مجوز استاندارد اندروید مورد نیاز است.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.6f)
                    )

                    if (!hasUsagePermission) {
                        Button(
                            onClick = {
                                val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                                }
                                context.startActivity(intent)
                            },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text("اعطای دسترسی در تنظیمات گوشی")
                        }
                    }
                }
            }
        }

        // Managed Apps List Header
        item {
            Text(
                text = "لیست برنامه‌های مسدود در زمان مطالعه:",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }

        items(appsList) { app ->
            Card(
                modifier = Modifier.fillMaxWidth(),
                shape = RoundedCornerShape(14.dp),
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 12.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(app.name, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                        Text(app.packageName, fontSize = 10.sp, color = MaterialTheme.colorScheme.onSurface.copy(alpha = 0.5f))
                    }

                    Switch(
                        checked = app.isBlocked,
                        onCheckedChange = { checked ->
                            appsList = appsList.map {
                                if (it.packageName == app.packageName) it.copy(isBlocked = checked) else it
                            }
                        }
                    )
                }
            }
        }
    }
}

private fun checkUsageStatsPermission(context: Context): Boolean {
    val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
    val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        appOps.unsafeCheckOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
    } else {
        @Suppress("DEPRECATION")
        appOps.checkOpNoThrow(
            AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName
        )
    }
    return mode == AppOpsManager.MODE_ALLOWED
}
