package com.yarnew.app.service

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import com.yarnew.app.MainActivity
import com.yarnew.app.R
import com.yarnew.app.YarNewApplication
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

class StudyTimerForegroundService : Service() {

    private val serviceScope = CoroutineScope(Dispatchers.Default + Job())
    private var wakeLock: PowerManager.WakeLock? = null
    private var tickerJob: Job? = null

    override fun onCreate() {
        super.onCreate()
        val powerManager = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = powerManager.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "YarNew:StudyTimerWakeLock")
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_START -> {
                val subject = intent.getStringExtra(EXTRA_SUBJECT) ?: "زیست‌شناسی"
                val topic = intent.getStringExtra(EXTRA_TOPIC) ?: "عمومی"
                startTimer(subject, topic)
            }
            ACTION_PAUSE -> pauseTimer()
            ACTION_RESUME -> resumeTimer()
            ACTION_STOP -> stopTimer()
        }
        return START_STICKY
    }

    private fun startTimer(subject: String, topic: String) {
        wakeLock?.acquire(8 * 60 * 60 * 1000L) // Safety cap: 8 hours
        _timerState.value = TimerState(
            isRunning = true,
            subject = subject,
            topic = topic,
            elapsedSeconds = 0,
            startedAt = System.currentTimeMillis()
        )

        startForeground(NOTIFICATION_ID, buildNotification(0, subject))

        tickerJob?.cancel()
        tickerJob = serviceScope.launch {
            while (isActive) {
                delay(1000)
                if (_timerState.value.isRunning) {
                    val currentSec = _timerState.value.elapsedSeconds + 1
                    _timerState.value = _timerState.value.copy(elapsedSeconds = currentSec)
                    updateNotification(currentSec, _timerState.value.subject)
                }
            }
        }
    }

    private fun pauseTimer() {
        _timerState.value = _timerState.value.copy(isRunning = false)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        updateNotification(_timerState.value.elapsedSeconds, _timerState.value.subject)
    }

    private fun resumeTimer() {
        wakeLock?.acquire(8 * 60 * 60 * 1000L)
        _timerState.value = _timerState.value.copy(isRunning = true)
        updateNotification(_timerState.value.elapsedSeconds, _timerState.value.subject)
    }

    private fun stopTimer() {
        tickerJob?.cancel()
        if (wakeLock?.isHeld == true) wakeLock?.release()
        _timerState.value = TimerState(isRunning = false, elapsedSeconds = 0)
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun buildNotification(seconds: Long, subject: String): Notification {
        val hours = seconds / 3600
        val mins = (seconds % 3600) / 60
        val secs = seconds % 60
        val timeFormatted = String.format("%02d:%02d:%02d", hours, mins, secs)

        val pendingIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, YarNewApplication.TIMER_CHANNEL_ID)
            .setContentTitle("مطالعه فعال: $subject")
            .setContentText("زمان سپری‌شده: $timeFormatted")
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(pendingIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun updateNotification(seconds: Long, subject: String) {
        val notification = buildNotification(seconds, subject)
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as android.app.NotificationManager
        manager.notify(NOTIFICATION_ID, notification)
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        if (wakeLock?.isHeld == true) wakeLock?.release()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    data class TimerState(
        val isRunning: Boolean = false,
        val subject: String = "",
        val topic: String = "",
        val elapsedSeconds: Long = 0,
        val startedAt: Long = 0
    )

    companion object {
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "com.yarnew.app.action.START_TIMER"
        const val ACTION_PAUSE = "com.yarnew.app.action.PAUSE_TIMER"
        const val ACTION_RESUME = "com.yarnew.app.action.RESUME_TIMER"
        const val ACTION_STOP = "com.yarnew.app.action.STOP_TIMER"
        const val EXTRA_SUBJECT = "extra_subject"
        const val EXTRA_TOPIC = "extra_topic"

        private val _timerState = MutableStateFlow(TimerState())
        val timerState = _timerState.asStateFlow()
    }
}
