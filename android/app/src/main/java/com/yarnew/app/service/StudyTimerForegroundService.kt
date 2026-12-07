package com.yarnew.app.service

import android.app.Notification
import android.app.NotificationManager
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
        // A null intent means the process was recreated by the system. We cannot
        // safely resume an unknown session, so stop instead of showing a stuck FGS.
        if (intent == null) {
            stopSelf()
            return START_NOT_STICKY
        }

        when (intent.action) {
            ACTION_START -> {
                val subject = intent.getStringExtra(EXTRA_SUBJECT) ?: "زیست‌شناسی"
                val topic = intent.getStringExtra(EXTRA_TOPIC) ?: "عمومی"
                startTimer(subject, topic)
            }
            ACTION_PAUSE -> pauseTimer()
            ACTION_RESUME -> resumeTimer()
            ACTION_STOP -> stopTimer()
        }
        return START_NOT_STICKY
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld != true) {
            wakeLock?.acquire(8 * 60 * 60 * 1000L) // Safety cap: 8 hours
        }
    }

    private fun startTimer(subject: String, topic: String) {
        acquireWakeLock()
        _timerState.value = TimerState(
            isRunning = true,
            isPaused = false,
            subject = subject,
            topic = topic,
            elapsedSeconds = 0,
            startedAt = System.currentTimeMillis()
        )

        startForeground(NOTIFICATION_ID, buildNotification(_timerState.value))

        tickerJob?.cancel()
        tickerJob = serviceScope.launch {
            while (isActive) {
                delay(1000)
                val state = _timerState.value
                if (state.isRunning) {
                    _timerState.value = state.copy(elapsedSeconds = state.elapsedSeconds + 1)
                    updateNotification(_timerState.value)
                }
            }
        }
    }

    private fun pauseTimer() {
        val state = _timerState.value
        if (!state.isRunning && state.isPaused) return
        _timerState.value = state.copy(isRunning = false, isPaused = true)
        if (wakeLock?.isHeld == true) wakeLock?.release()
        FocusOverlayBlocker.dismiss()
        updateNotification(_timerState.value)
    }

    private fun resumeTimer() {
        val state = _timerState.value
        if (state.isRunning) return
        acquireWakeLock()
        _timerState.value = state.copy(isRunning = true, isPaused = false)
        updateNotification(_timerState.value)
    }

    private fun stopTimer() {
        tickerJob?.cancel()
        tickerJob = null
        if (wakeLock?.isHeld == true) wakeLock?.release()
        FocusOverlayBlocker.dismiss()
        _timerState.value = TimerState()
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    private fun buildNotification(state: TimerState): Notification {
        val seconds = state.elapsedSeconds
        val hours = seconds / 3600
        val mins = (seconds % 3600) / 60
        val secs = seconds % 60
        val timeFormatted = String.format("%02d:%02d:%02d", hours, mins, secs)

        val contentIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val controlAction = if (state.isPaused) ACTION_RESUME else ACTION_PAUSE
        val controlLabel = if (state.isPaused) "ادامه" else "توقف"
        val controlIcon = if (state.isPaused) {
            android.R.drawable.ic_media_play
        } else {
            android.R.drawable.ic_media_pause
        }

        val controlIntent = PendingIntent.getService(
            this,
            1,
            Intent(this, StudyTimerForegroundService::class.java).setAction(controlAction),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val stopIntent = PendingIntent.getService(
            this,
            2,
            Intent(this, StudyTimerForegroundService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = if (state.isPaused) "توقف موقت مطالعه" else "مطالعه فعال: ${state.subject}"

        return NotificationCompat.Builder(this, YarNewApplication.TIMER_CHANNEL_ID)
            .setContentTitle(title)
            .setContentText("زمان سپری‌شده: $timeFormatted • ${state.topic}")
            .setSmallIcon(R.drawable.ic_stat_timer)
            .setContentIntent(contentIntent)
            .addAction(controlIcon, controlLabel, controlIntent)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "پایان", stopIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_LOW)
            .build()
    }

    private fun updateNotification(state: TimerState) {
        if (state.elapsedSeconds == 0L && !state.isRunning && !state.isPaused) return
        val manager = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        manager.notify(NOTIFICATION_ID, buildNotification(state))
    }

    override fun onDestroy() {
        super.onDestroy()
        serviceScope.cancel()
        if (wakeLock?.isHeld == true) wakeLock?.release()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    data class TimerState(
        val isRunning: Boolean = false,
        val isPaused: Boolean = false,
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
