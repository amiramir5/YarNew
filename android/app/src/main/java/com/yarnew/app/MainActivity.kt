package com.yarnew.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import com.yarnew.app.ui.navigation.BottomNavItems
import com.yarnew.app.ui.navigation.Screen
import com.yarnew.app.ui.screens.*
import com.yarnew.app.ui.theme.YarNewTheme
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {

    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val app = application as YarNewApplication
        val studyRepository = app.studyRepository
        val partnerRepository = app.partnerRepository
        val aiRepository = app.aiRepository
        val focusRepository = app.focusRepository

        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                YarNewTheme {
                    val navController = rememberNavController()
                    val navBackStackEntry by navController.currentBackStackEntryAsState()
                    val currentRoute = navBackStackEntry?.destination?.route ?: Screen.Dashboard.route
                    val coroutineScope = rememberCoroutineScope()
                    val snackbarHostState = remember { SnackbarHostState() }

                    val currentScreenTitle = remember(currentRoute) {
                        when (currentRoute) {
                            Screen.Dashboard.route -> Screen.Dashboard.title
                            Screen.Timer.route -> Screen.Timer.title
                            Screen.Plans.route -> Screen.Plans.title
                            Screen.Leitner.route -> Screen.Leitner.title
                            Screen.Exams.route -> Screen.Exams.title
                            Screen.SharedStudy.route -> Screen.SharedStudy.title
                            Screen.AiAdvisor.route -> Screen.AiAdvisor.title
                            Screen.Focus.route -> Screen.Focus.title
                            Screen.Settings.route -> Screen.Settings.title
                            else -> "یارنیو"
                        }
                    }

                    Scaffold(
                        snackbarHost = { SnackbarHost(snackbarHostState) },
                        topBar = {
                            TopAppBar(
                                title = { Text(currentScreenTitle) },
                                actions = {
                                    IconButton(
                                        onClick = {
                                            coroutineScope.launch {
                                                app.schedulePeriodicSync()
                                                snackbarHostState.showSnackbar("همگام‌سازی ابری آغاز شد...")
                                            }
                                        }
                                    ) {
                                        Icon(Icons.Default.Sync, contentDescription = "همگام‌سازی")
                                    }
                                },
                                colors = TopAppBarDefaults.topAppBarColors(
                                    containerColor = MaterialTheme.colorScheme.surface,
                                    titleContentColor = MaterialTheme.colorScheme.onSurface
                                )
                            )
                        },
                        bottomBar = {
                            NavigationBar {
                                BottomNavItems.forEach { screen ->
                                    val selected = currentRoute == screen.route
                                    NavigationBarItem(
                                        icon = { Icon(screen.icon, contentDescription = screen.title) },
                                        label = { Text(screen.title) },
                                        selected = selected,
                                        onClick = {
                                            if (currentRoute != screen.route) {
                                                navController.navigate(screen.route) {
                                                    popUpTo(navController.graph.startDestinationId) {
                                                        saveState = true
                                                    }
                                                    launchSingleTop = true
                                                    restoreState = true
                                                }
                                            }
                                        }
                                    )
                                }
                            }
                        }
                    ) { innerPadding ->
                        NavHost(
                            navController = navController,
                            startDestination = Screen.Dashboard.route,
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(innerPadding)
                        ) {
                            composable(Screen.Dashboard.route) {
                                DashboardScreen(
                                    studyRepository = studyRepository,
                                    partnerRepository = partnerRepository,
                                    onNavigateToTimer = { navController.navigate(Screen.Timer.route) },
                                    onNavigateToLeitner = { navController.navigate(Screen.Leitner.route) }
                                )
                            }
                            composable(Screen.Timer.route) {
                                TimerScreen(studyRepository = studyRepository)
                            }
                            composable(Screen.Plans.route) {
                                PlansScreen(studyRepository = studyRepository)
                            }
                            composable(Screen.Leitner.route) {
                                LeitnerScreen(studyRepository = studyRepository)
                            }
                            composable(Screen.Exams.route) {
                                ExamsScreen(studyRepository = studyRepository)
                            }
                            composable(Screen.SharedStudy.route) {
                                SharedStudyScreen(partnerRepository = partnerRepository)
                            }
                            composable(Screen.AiAdvisor.route) {
                                AiAdvisorScreen(
                                    aiRepository = aiRepository,
                                    studyRepository = studyRepository
                                )
                            }
                            composable(Screen.Focus.route) {
                                FocusManagementScreen(focusRepository = focusRepository)
                            }
                            composable(Screen.Settings.route) {
                                SettingsScreen(
                                    studyRepository = studyRepository,
                                    partnerRepository = partnerRepository
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}
