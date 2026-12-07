# YarNew Android Companion App - ProGuard Rules
-keepattributes *Annotation*
-keepattributes Signature
-keepattributes InnerClasses
-keepattributes EnclosingMethod

# Room
-keep class * extends androidx.room.RoomDatabase
-dontwarn androidx.room.paging.**

# Gson & Entities
-keepclassmembers class * {
    @com.google.gson.annotations.SerializedName <fields>;
}
-keep class com.yarnew.app.data.local.entity.** { *; }
-keep class com.yarnew.app.data.remote.** { *; }

# Room DAOs / generated implementations
-keep class * extends androidx.room.RoomDatabase { *; }
-keep class androidx.room.RoomDatabase { *; }

# App services referenced from the manifest
-keep class com.yarnew.app.service.** { *; }
-keep class com.yarnew.app.MainActivity { *; }
-keep class com.yarnew.app.YarNewApplication { *; }

# Retrofit
-dontwarn retrofit2.**
-keep class retrofit2.** { *; }
-keepattributes RuntimeVisibleAnnotations, RuntimeVisibleParameterAnnotations
