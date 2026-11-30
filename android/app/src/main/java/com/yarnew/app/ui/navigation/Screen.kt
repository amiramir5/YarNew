package com.yarnew.app.ui.navigation

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.ui.graphics.vector.ImageVector

sealed class Screen(val route: String, val title: String, val icon: ImageVector) {
    object Dashboard : Screen("dashboard", "پیشخوان", Icons.Default.Home)
    object Timer : Screen("timer", "تایمر تمرکز", Icons.Default.PlayCircle)
    object Plans : Screen("plans", "برنامه‌ریزی", Icons.Default.DateRange)
    object Leitner : Screen("leitner", "جعبه لایتنر", Icons.Default.Book)
    object Exams : Screen("exams", "آزمون‌ها", Icons.Default.Assignment)
    object SharedStudy : Screen("shared_study", "فضای اشتراکی", Icons.Default.People)
    object AiAdvisor : Screen("ai_advisor", "مشاور هوشمند", Icons.Default.AutoAwesome)
    object Focus : Screen("focus", "قفل تمرکز", Icons.Default.Lock)
    object Settings : Screen("settings", "تنظیمات", Icons.Default.Settings)
}

val BottomNavItems = listOf(
    Screen.Dashboard,
    Screen.Timer,
    Screen.Plans,
    Screen.Leitner,
    Screen.SharedStudy,
    Screen.AiAdvisor,
    Screen.Settings
)
