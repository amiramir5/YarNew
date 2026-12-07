package com.yarnew.app.data.local.dao

import androidx.room.*
import com.yarnew.app.data.local.entity.*
import kotlinx.coroutines.flow.Flow

@Dao
interface StudySessionDao {
    @Query("SELECT * FROM study_sessions WHERE userEmail = :email AND deletedAt IS NULL ORDER BY startTimestamp DESC")
    fun getAllSessions(email: String): Flow<List<StudySessionEntity>>

    @Query("SELECT * FROM study_sessions WHERE userEmail = :email AND day = :day AND deletedAt IS NULL")
    suspend fun getSessionsByDay(email: String, day: String): List<StudySessionEntity>

    @Query("SELECT * FROM study_sessions WHERE syncedWithCloud = 0")
    suspend fun getUnsyncedSessions(): List<StudySessionEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSession(session: StudySessionEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertSessions(sessions: List<StudySessionEntity>)

    @Update
    suspend fun updateSession(session: StudySessionEntity)

    @Query("UPDATE study_sessions SET deletedAt = :timestamp WHERE id = :id")
    suspend fun softDeleteSession(id: String, timestamp: Long = System.currentTimeMillis())
}

@Dao
interface ExamDao {
    @Query("SELECT * FROM exams WHERE userEmail = :email AND deletedAt IS NULL ORDER BY examDate DESC")
    fun getAllExams(email: String): Flow<List<ExamEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertExam(exam: ExamEntity)

    @Query("UPDATE exams SET deletedAt = :timestamp WHERE id = :id")
    suspend fun softDeleteExam(id: String, timestamp: Long = System.currentTimeMillis())
}

@Dao
interface MistakeCardDao {
    @Query("SELECT * FROM mistakes WHERE userEmail = :email AND deletedAt IS NULL ORDER BY nextReviewDate ASC")
    fun getAllCards(email: String): Flow<List<MistakeCardEntity>>

    @Query("SELECT * FROM mistakes WHERE userEmail = :email AND leitnerBox = :box AND deletedAt IS NULL")
    suspend fun getCardsByBox(email: String, box: Int): List<MistakeCardEntity>

    @Query("SELECT * FROM mistakes WHERE userEmail = :email AND nextReviewDate <= :today AND deletedAt IS NULL")
    suspend fun getDueCards(email: String, today: String): List<MistakeCardEntity>

    @Query("SELECT * FROM mistakes WHERE userEmail = :email AND nextReviewDate <= :today AND deletedAt IS NULL ORDER BY nextReviewDate ASC")
    fun getDueCardsFlow(email: String, today: String): Flow<List<MistakeCardEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCard(card: MistakeCardEntity)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertCards(cards: List<MistakeCardEntity>)

    @Update
    suspend fun updateCard(card: MistakeCardEntity)

    @Query("UPDATE mistakes SET deletedAt = :timestamp WHERE id = :id")
    suspend fun softDeleteCard(id: String, timestamp: Long = System.currentTimeMillis())

    @Query("UPDATE mistakes SET deletedAt = NULL WHERE id = :id")
    suspend fun restoreCard(id: String)
}

@Dao
interface DailyPlanDao {
    @Query("SELECT * FROM daily_plans WHERE userEmail = :email AND day = :day AND deletedAt IS NULL ORDER BY createdAt ASC")
    fun getPlansForDay(email: String, day: String): Flow<List<DailyPlanEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPlan(plan: DailyPlanEntity)

    @Update
    suspend fun updatePlan(plan: DailyPlanEntity)

    @Query("UPDATE daily_plans SET isCompleted = :completed WHERE id = :id")
    suspend fun toggleCompleted(id: String, completed: Boolean)

    @Query("UPDATE daily_plans SET deletedAt = :timestamp WHERE id = :id")
    suspend fun softDeletePlan(id: String, timestamp: Long = System.currentTimeMillis())
}

@Dao
interface QuickNoteDao {
    @Query("SELECT * FROM quick_notes WHERE userEmail = :email AND deletedAt IS NULL ORDER BY createdAt DESC")
    fun getAllNotes(email: String): Flow<List<QuickNoteEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertNote(note: QuickNoteEntity)

    @Query("UPDATE quick_notes SET deletedAt = :timestamp WHERE id = :id")
    suspend fun softDeleteNote(id: String, timestamp: Long = System.currentTimeMillis())
}

@Dao
interface PartnerStateDao {
    @Query("SELECT * FROM shared_partner_state WHERE roomCode = :roomCode LIMIT 1")
    fun getPartnerState(roomCode: String): Flow<PartnerStateEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun updatePartnerState(state: PartnerStateEntity)
}

@Dao
interface FocusManagedAppDao {
    @Query("SELECT * FROM focus_managed_apps")
    fun getAllManagedApps(): Flow<List<FocusManagedAppEntity>>

    @Query("SELECT * FROM focus_managed_apps WHERE isBlockedDuringFocus = 1")
    suspend fun getBlockedApps(): List<FocusManagedAppEntity>

    @Query("SELECT * FROM focus_managed_apps")
    suspend fun getAllManagedAppsList(): List<FocusManagedAppEntity>

    @Query("SELECT COUNT(*) FROM focus_managed_apps")
    suspend fun countManagedApps(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertApps(apps: List<FocusManagedAppEntity>)

    @Update
    suspend fun updateApp(app: FocusManagedAppEntity)
}
