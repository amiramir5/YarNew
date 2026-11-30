package com.yarnew.app.data.repository

import android.content.Context
import android.content.SharedPreferences
import com.yarnew.app.YarNewApplication
import com.yarnew.app.data.local.entity.*
import com.yarnew.app.data.remote.GeminiApiClient
import com.yarnew.app.data.remote.SupabaseApiClient
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow

class AuthRepository(private val context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("yarnew_prefs", Context.MODE_PRIVATE)

    private val _currentUserEmail = MutableStateFlow(prefs.getString("user_email", "user@yarnew.local") ?: "user@yarnew.local")
    val currentUserEmail = _currentUserEmail.asStateFlow()

    fun isLoggedIn(): Boolean = prefs.getString("supabase_token", null) != null

    fun setLoggedInUser(email: String, token: String) {
        prefs.edit()
            .putString("user_email", email)
            .putString("supabase_token", token)
            .apply()
        _currentUserEmail.value = email
    }

    fun logout() {
        prefs.edit().remove("supabase_token").apply()
    }
}

class StudySessionRepository {
    private val dao = YarNewApplication.instance.database.studySessionDao()

    fun getSessions(email: String): Flow<List<StudySessionEntity>> = dao.getAllSessions(email)

    suspend fun saveSession(session: StudySessionEntity) {
        dao.insertSession(session)
    }

    suspend fun deleteSession(id: String) {
        dao.softDeleteSession(id)
    }
}

class ExamRepository {
    private val dao = YarNewApplication.instance.database.examDao()

    fun getExams(email: String): Flow<List<ExamEntity>> = dao.getAllExams(email)

    suspend fun saveExam(exam: ExamEntity) {
        dao.insertExam(exam)
    }

    suspend fun deleteExam(id: String) {
        dao.softDeleteExam(id)
    }
}

class LeitnerRepository {
    private val dao = YarNewApplication.instance.database.mistakeCardDao()

    fun getAllCards(email: String): Flow<List<MistakeCardEntity>> = dao.getAllCards(email)

    suspend fun getDueCards(email: String, today: String): List<MistakeCardEntity> = dao.getDueCards(email, today)

    suspend fun saveCard(card: MistakeCardEntity) {
        dao.insertCard(card)
    }

    suspend fun reviewCard(card: MistakeCardEntity, remembered: Boolean) {
        val nextBox = if (remembered) {
            (card.leitnerBox + 1).coerceAtMost(5)
        } else {
            1 // Safe return to Box 1
        }
        val updated = card.copy(
            leitnerBox = nextBox,
            reviewCount = card.reviewCount + 1
        )
        dao.updateCard(updated)
    }

    suspend fun deleteCard(id: String) {
        dao.softDeleteCard(id)
    }

    suspend fun restoreCard(id: String) {
        dao.restoreCard(id)
    }
}

class DailyPlanRepository {
    private val dao = YarNewApplication.instance.database.dailyPlanDao()

    fun getPlans(email: String, day: String): Flow<List<DailyPlanEntity>> = dao.getPlansForDay(email, day)

    suspend fun addPlan(plan: DailyPlanEntity) {
        dao.insertPlan(plan)
    }

    suspend fun toggleCompleted(id: String, completed: Boolean) {
        dao.toggleCompleted(id, completed)
    }
}

class SharedStudyRepository {
    private val dao = YarNewApplication.instance.database.partnerStateDao()

    fun getPartnerState(roomCode: String): Flow<PartnerStateEntity?> = dao.getPartnerState(roomCode)

    suspend fun updatePartnerState(state: PartnerStateEntity) {
        dao.updatePartnerState(state)
    }
}

class AiAdvisorRepository(private val context: Context) {
    private val prefs = context.getSharedPreferences("yarnew_prefs", Context.MODE_PRIVATE)

    suspend fun askCounselor(question: String): Result<String> {
        val apiKey = prefs.getString("gemini_api_key", "") ?: ""
        val model = prefs.getString("gemini_model", "gemini-4-hydrogen") ?: "gemini-4-hydrogen"

        if (apiKey.isBlank()) {
            return Result.failure(IllegalStateException("کلید هوش مصنوعی در تنظیمات وارد نشده است."))
        }

        val client = GeminiApiClient(apiKey, model)
        val systemInstruction = "تو «مشاور کنکوریار»، مشاور تخصصی مطالعه کنکور سراسری تجربی ایران هستی. پاسخ کوتاه، بدون تعارف، مستند و در حداکثر ۸ خط بنویس."
        return client.generateContent(question, systemInstruction)
    }
}

class SettingsRepository(private val context: Context) {
    private val prefs = context.getSharedPreferences("yarnew_prefs", Context.MODE_PRIVATE)

    private val _theme = MutableStateFlow(prefs.getString("theme", "system") ?: "system")
    val theme = _theme.asStateFlow()

    fun setTheme(newTheme: String) {
        prefs.edit().putString("theme", newTheme).apply()
        _theme.value = newTheme
    }

    fun getDailyGoalMinutes(): Int = prefs.getInt("goal_minutes", 600)
    fun setDailyGoalMinutes(m: Int) = prefs.edit().putInt("goal_minutes", m).apply()

    fun getDailyGoalTests(): Int = prefs.getInt("goal_tests", 100)
    fun setDailyGoalTests(t: Int) = prefs.edit().putInt("goal_tests", t).apply()

    fun isScreenAwakeEnabled(): Boolean = prefs.getBoolean("screen_awake", true)
    fun setScreenAwakeEnabled(enabled: Boolean) = prefs.edit().putBoolean("screen_awake", enabled).apply()
}
