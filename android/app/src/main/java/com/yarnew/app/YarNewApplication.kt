package com.yarnew.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.yarnew.app.data.local.YarNewDatabase
import com.yarnew.app.data.repository.AiAdvisorRepository
import com.yarnew.app.data.repository.AuthRepository
import com.yarnew.app.data.repository.FocusRepository
import com.yarnew.app.data.repository.SettingsRepository
import com.yarnew.app.data.repository.SharedStudyRepository
import com.yarnew.app.data.repository.StudyRepository
import com.yarnew.app.data.worker.OfflineSyncWorker
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit

class YarNewApplication : Application() {

    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    lateinit var database: YarNewDatabase
        private set

    lateinit var studyRepository: StudyRepository
        private set

    lateinit var partnerRepository: SharedStudyRepository
        private set

    lateinit var aiRepository: AiAdvisorRepository
        private set

    lateinit var focusRepository: FocusRepository
        private set

    lateinit var settingsRepository: SettingsRepository
        private set

    lateinit var authRepository: AuthRepository
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this

        // Initialize local Room database
        database = YarNewDatabase.getInstance(this)

        // Repositories (single instances for the whole process)
        studyRepository = StudyRepository(this)
        partnerRepository = SharedStudyRepository()
        aiRepository = AiAdvisorRepository(this)
        focusRepository = FocusRepository(this)
        settingsRepository = SettingsRepository(this)
        authRepository = AuthRepository(this)

        // Seed the default focus blocklist once so the accessibility service
        // always has a complete source of truth.
        appScope.launch { focusRepository.ensureDefaults() }

        // Create notification channels
        createNotificationChannels()

        // Schedule periodic offline-first synchronization via WorkManager
        schedulePeriodicSync()
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val timerChannel = NotificationChannel(
                TIMER_CHANNEL_ID,
                getString(R.string.timer_notification_channel),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.timer_notification_desc)
                setShowBadge(false)
            }

            val syncChannel = NotificationChannel(
                SYNC_CHANNEL_ID,
                "همگام‌سازی ابری یارنیو",
                NotificationManager.IMPORTANCE_MIN
            )

            val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            manager.createNotificationChannel(timerChannel)
            manager.createNotificationChannel(syncChannel)
        }
    }

    fun schedulePeriodicSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val syncRequest = PeriodicWorkRequestBuilder<OfflineSyncWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(this).enqueueUniquePeriodicWork(
            "YarNewPeriodicSync",
            ExistingPeriodicWorkPolicy.KEEP,
            syncRequest
        )
    }

    fun enqueueImmediateSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val request = OneTimeWorkRequestBuilder<OfflineSyncWorker>()
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(this).enqueue(request)
    }

    companion object {
        const val TIMER_CHANNEL_ID = "yarnew_study_timer_channel"
        const val SYNC_CHANNEL_ID = "yarnew_sync_channel"

        lateinit var instance: YarNewApplication
            private set
    }
}
