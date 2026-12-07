package com.yarnew.app.data.local.entity

import androidx.room.Entity
import androidx.room.PrimaryKey
import java.util.UUID

@Entity(tableName = "study_sessions")
data class StudySessionEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val userEmail: String,
    val subject: String,
    val subjectName: String,
    val topic: String,
    val minutes: Int,
    val testCount: Int = 0,
    val day: String, // Jalali date (e.g. 1405-08-30)
    val startTimestamp: Long,
    val endTimestamp: Long,
    val quality: Int = 3, // 1 to 5
    val syncedWithCloud: Boolean = false,
    val deletedAt: Long? = null
)

@Entity(tableName = "exams")
data class ExamEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val userEmail: String,
    val title: String,
    val examDate: String,
    val overallPercent: Double,
    val subjectsJson: String = "", // JSON mapping of subject -> percent
    val notes: String = "",
    val errorAnalysisJson: String = "",
    val totalQuestions: Int = 0,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val whiteCount: Int = 0,
    val createdAt: Long = System.currentTimeMillis(),
    val syncedWithCloud: Boolean = false,
    val deletedAt: Long? = null
)

@Entity(tableName = "mistakes")
data class MistakeCardEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val userEmail: String,
    val subject: String,
    val topic: String,
    val questionText: String,
    val myAnswer: String,
    val correctAnswer: String,
    val explanation: String,
    val dominantCause: String, // careless, time, concept, calculation
    val leitnerBox: Int = 1, // 1 to 5
    val nextReviewDate: String,
    val reviewCount: Int = 0,
    val imagePath: String? = null,
    val isLocked: Boolean = false,
    val syncedWithCloud: Boolean = false,
    val deletedAt: Long? = null
)

@Entity(tableName = "daily_plans")
data class DailyPlanEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val userEmail: String,
    val day: String,
    val title: String,
    val subject: String,
    val targetMinutes: Int,
    val targetTests: Int = 0,
    val completedMinutes: Int = 0,
    val isCompleted: Boolean = false,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis(),
    val syncedWithCloud: Boolean = false,
    val deletedAt: Long? = null
)

@Entity(tableName = "quick_notes")
data class QuickNoteEntity(
    @PrimaryKey val id: String = UUID.randomUUID().toString(),
    val userEmail: String,
    val title: String,
    val content: String,
    val subject: String,
    val createdAt: Long = System.currentTimeMillis(),
    val syncedWithCloud: Boolean = false,
    val deletedAt: Long? = null
)

@Entity(tableName = "shared_partner_state")
data class PartnerStateEntity(
    @PrimaryKey val roomCode: String,
    val myRole: String, // member1 or member2
    val myName: String,
    val partnerName: String,
    val isPartnerStudying: Boolean = false,
    val partnerCurrentSubject: String = "",
    val partnerTodayMinutes: Int = 0,
    val partnerTodayTests: Int = 0,
    val lastSyncTimestamp: Long = 0
)

@Entity(tableName = "focus_managed_apps")
data class FocusManagedAppEntity(
    @PrimaryKey val packageName: String,
    val appName: String,
    val isBlockedDuringFocus: Boolean = true,
    val usageTimeTodaySeconds: Long = 0,
    val lastInterceptedTimestamp: Long? = null
)

/**
 * UI/domain models used by the Compose screens. They are deliberately separate
 * from the Room entities so the UI never has to know about sync metadata.
 */
data class DailyPlan(
    val id: String,
    val date: String,
    val title: String,
    val subject: String,
    val targetMinutes: Int,
    val completedMinutes: Int = 0,
    val isCompleted: Boolean = false,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis(),
    val updatedAt: Long = System.currentTimeMillis()
)

data class Exam(
    val id: String,
    val title: String,
    val date: String,
    val totalQuestions: Int,
    val correctCount: Int,
    val wrongCount: Int,
    val whiteCount: Int,
    val percentage: Double,
    val notes: String = "",
    val createdAt: Long = System.currentTimeMillis()
)
