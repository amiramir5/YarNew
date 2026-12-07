package com.yarnew.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import com.yarnew.app.data.local.dao.*
import com.yarnew.app.data.local.entity.*

@Database(
    entities = [
        StudySessionEntity::class,
        ExamEntity::class,
        MistakeCardEntity::class,
        DailyPlanEntity::class,
        QuickNoteEntity::class,
        PartnerStateEntity::class,
        FocusManagedAppEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class YarNewDatabase : RoomDatabase() {

    abstract fun studySessionDao(): StudySessionDao
    abstract fun examDao(): ExamDao
    abstract fun mistakeCardDao(): MistakeCardDao
    abstract fun dailyPlanDao(): DailyPlanDao
    abstract fun quickNoteDao(): QuickNoteDao
    abstract fun partnerStateDao(): PartnerStateDao
    abstract fun focusManagedAppDao(): FocusManagedAppDao

    companion object {
        @Volatile
        private var INSTANCE: YarNewDatabase? = null

        fun getInstance(context: Context): YarNewDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    YarNewDatabase::class.java,
                    "yarnew_database"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
