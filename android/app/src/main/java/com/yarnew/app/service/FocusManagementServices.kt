package com.yarnew.app.service

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.graphics.PixelFormat
import android.os.Build
import android.provider.Settings
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.view.accessibility.AccessibilityEvent
import android.widget.Button
import android.widget.TextView
import com.yarnew.app.R
import com.yarnew.app.YarNewApplication
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch

class FocusAccessibilityService : AccessibilityService() {

    private val serviceScope = CoroutineScope(Dispatchers.IO)
    private val defaultBlockedPackages = setOf(
        "com.instagram.android",
        "org.telegram.messenger",
        "org.telegram.plus",
        "com.zhiliaoapp.musically",
        "com.twitter.android",
        "com.google.android.youtube"
    )

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            val packageName = event.packageName?.toString() ?: return

            // Never block phone dialer, system emergency, or our own app
            if (packageName == this.packageName ||
                packageName.contains("dialer") ||
                packageName.contains("telecom") ||
                packageName.contains("incallui") ||
                packageName == "com.android.settings"
            ) {
                FocusOverlayBlocker.dismiss()
                return
            }

            // Check if study session is actively running
            val isStudying = StudyTimerForegroundService.timerState.value.isRunning
            if (!isStudying) return

            serviceScope.launch {
                val db = YarNewApplication.instance.database
                val allManagedApps = db.focusManagedAppDao().getAllManagedAppsList()
                val blockedPackages = if (allManagedApps.isEmpty()) {
                    // First run before the Focus screen has seeded the database.
                    defaultBlockedPackages
                } else {
                    allManagedApps
                        .filter { it.isBlockedDuringFocus }
                        .map { it.packageName }
                        .toSet()
                }
                val isTargetBlocked = blockedPackages.contains(packageName)

                if (isTargetBlocked) {
                    launch(Dispatchers.Main) {
                        FocusOverlayBlocker.show(applicationContext, packageName)
                    }
                }
            }
        }
    }

    override fun onInterrupt() {}
}

object FocusOverlayBlocker {
    private var overlayView: View? = null
    private var windowManager: WindowManager? = null

    fun show(context: Context, blockedPackageName: String) {
        if (overlayView != null) return // Already showing

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
            // Cannot show overlay without SYSTEM_ALERT_WINDOW permission; return home safely
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            context.startActivity(homeIntent)
            return
        }

        windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager

        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.MATCH_PARENT,
            WindowManager.LayoutParams.MATCH_PARENT,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL or WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.CENTER
        }

        val view = View.inflate(context, android.R.layout.simple_list_item_1, null)
        // Set styling programmatically to avoid complex xml inflation
        view.setBackgroundColor(0xF00B132B.toInt())

        val timerState = StudyTimerForegroundService.timerState.value
        val titleText = "تمرکز مطالعه کنکور فعال است 🎯\nدرس جاری: ${timerState.subject}\nبرنامه «${blockedPackageName}» در زمان مطالعه موقتاً مسدود شده است."

        val textView = TextView(context).apply {
            text = titleText
            setTextColor(0xFFFFFFFF.toInt())
            textSize = 18f
            gravity = Gravity.CENTER
            setPadding(40, 100, 40, 40)
        }

        val exitButton = Button(context).apply {
            text = "بازگشت به مطالعه (بستن برنامه)"
            setBackgroundColor(0xFF2563EB.toInt())
            setTextColor(0xFFFFFFFF.toInt())
            setOnClickListener {
                dismiss()
                val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_HOME)
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK
                }
                context.startActivity(homeIntent)
            }
        }

        val layout = android.widget.LinearLayout(context).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            addView(textView)
            addView(exitButton)
        }

        overlayView = layout
        try {
            windowManager?.addView(layout, params)
        } catch (e: Exception) {
            // Fallback: send to home
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            }
            context.startActivity(homeIntent)
        }
    }

    fun dismiss() {
        if (overlayView != null) {
            try {
                windowManager?.removeView(overlayView)
            } catch (e: Exception) {}
            overlayView = null
        }
    }
}
