package com.yarnew.app.data.worker

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.yarnew.app.YarNewApplication
import com.yarnew.app.data.remote.SupabaseApiClient
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

class OfflineSyncWorker(
    appContext: Context,
    workerParams: WorkerParameters
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result = withContext(Dispatchers.IO) {
        try {
            val db = YarNewApplication.instance.database
            val unsyncedSessions = db.studySessionDao().getUnsyncedSessions()

            if (unsyncedSessions.isEmpty()) {
                return@withContext Result.success()
            }

            val prefs = applicationContext.getSharedPreferences("yarnew_prefs", Context.MODE_PRIVATE)
            val token = prefs.getString("supabase_token", null)
            val url = prefs.getString("supabase_url", "https://fsyfdwgtteeyxtoumltz.supabase.co") ?: ""
            val key = prefs.getString("supabase_key", "sb_publishable_OAtQRxO5sP6unCn_5BnxMA_Wm0Z7LEN") ?: ""

            if (token.isNullOrBlank()) {
                // Cannot sync without active session token
                return@withContext Result.retry()
            }

            val client = SupabaseApiClient(url, key, token)

            val payload = unsyncedSessions.map { s ->
                mapOf(
                    "id" to s.id,
                    "subject" to s.subject,
                    "topic" to s.topic,
                    "minutes" to s.minutes,
                    "test_count" to s.testCount,
                    "day" to s.day,
                    "start_time" to s.startTimestamp,
                    "end_time" to s.endTimestamp
                )
            }

            val syncRes = client.syncStudySessions(payload)
            if (syncRes.isSuccess) {
                // Mark all as synced
                val updated = unsyncedSessions.map { it.copy(syncedWithCloud = true) }
                db.studySessionDao().insertSessions(updated)
                Result.success()
            } else {
                Result.retry()
            }
        } catch (e: Exception) {
            Result.retry()
        }
    }
}
