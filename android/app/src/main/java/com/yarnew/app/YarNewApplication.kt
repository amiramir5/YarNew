package com.yarnew.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.NetworkType
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import com.yarnew.app.data.local.YarNewDatabase
import com.yarnew.app.data.worker.OfflineSyncWorker
import java.util.concurrent.TimeUnit

class YarNewApplication : Application() {

    lateinit var database: YarNewDatabase
        private set

    override fun onCreate() {
        super.onCreate()
        instance = this

        // Initialize local Room database
        database = YarNewDatabase.getInstance(this)

        // Create notification channels
        createNotificationChannels()

        // Schedule periodic offline-first synchronization via WorkManager
        scheduleBackgroundSync()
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

    private fun scheduleBackgroundSync() {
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

    companion object {
        const val TIMER_CHANNEL_ID = "yarnew_study_timer_channel"
        const val SYNC_CHANNEL_ID = "yarnew_sync_channel"

        lateinit var instance: YarNewApplication
            private set
    }
}
