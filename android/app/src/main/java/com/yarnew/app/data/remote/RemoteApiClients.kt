package com.yarnew.app.data.remote

import com.google.gson.Gson
import com.google.gson.JsonObject
import com.yarnew.app.BuildConfig
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.logging.HttpLoggingInterceptor
import java.io.IOException
import java.util.concurrent.TimeUnit

object NetworkClient {
    val okHttpClient: OkHttpClient by lazy {
        val logging = HttpLoggingInterceptor().apply {
            // Never log URLs/bodies containing API keys in release builds.
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BASIC
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
        }
        OkHttpClient.Builder()
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .addInterceptor(logging)
            .build()
    }

    val gson: Gson by lazy { Gson() }
}

class GeminiApiClient(private val apiKey: String, private val model: String = "gemini-4-hydrogen") {

    suspend fun generateContent(prompt: String, systemInstruction: String? = null): Result<String> {
        return withContext(Dispatchers.IO) {
            try {
                val cleanModel = model.trim().removePrefix("models/").ifBlank { "gemini-4-hydrogen" }
                val url = "https://generativelanguage.googleapis.com/v1beta/models/$cleanModel:generateContent?key=$apiKey"

                val bodyObj = JsonObject().apply {
                    val contentsArr = com.google.gson.JsonArray().apply {
                        val turn = JsonObject().apply {
                            addProperty("role", "user")
                            val partsArr = com.google.gson.JsonArray().apply {
                                val p = JsonObject().apply { addProperty("text", prompt) }
                                add(p)
                            }
                            add("parts", partsArr)
                        }
                        add(turn)
                    }
                    add("contents", contentsArr)

                    if (!systemInstruction.isNullOrBlank()) {
                        val sysObj = JsonObject().apply {
                            val parts = com.google.gson.JsonArray().apply {
                                val sp = JsonObject().apply { addProperty("text", systemInstruction) }
                                add(sp)
                            }
                            add("parts", parts)
                        }
                        add("systemInstruction", sysObj)
                    }

                    val genConfig = JsonObject().apply {
                        addProperty("temperature", 0.3)
                        addProperty("maxOutputTokens", 1200)
                    }
                    add("generationConfig", genConfig)
                }

                val requestBody = bodyObj.toString().toRequestBody("application/json".toMediaType())
                val request = Request.Builder()
                    .url(url)
                    .post(requestBody)
                    .build()

                val response = NetworkClient.okHttpClient.newCall(request).execute()
                if (!response.isSuccessful) {
                    val errBody = response.body?.string() ?: ""
                    return@withContext Result.failure(IOException("Gemini API Error (${response.code}): $errBody"))
                }

                val respStr = response.body?.string() ?: ""
                val respJson = NetworkClient.gson.fromJson(respStr, JsonObject::class.java)
                val candidates = respJson.getAsJsonArray("candidates")
                if (candidates != null && candidates.size() > 0) {
                    val content = candidates[0].asJsonObject.getAsJsonObject("content")
                    val parts = content.getAsJsonArray("parts")
                    val textBuilder = StringBuilder()
                    for (i in 0 until parts.size()) {
                        val part = parts[i].asJsonObject
                        if (part.has("text") && !part.has("thought")) {
                            textBuilder.append(part.get("text").asString)
                        }
                    }
                    return@withContext Result.success(textBuilder.toString())
                }
                Result.failure(IOException("پاسخ دریافتی از مدل خالی بود."))
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}

class SupabaseApiClient(
    private val supabaseUrl: String,
    private val anonKey: String,
    private var accessToken: String? = null
) {
    fun setToken(token: String?) {
        this.accessToken = token
    }

    suspend fun signInWithEmail(email: String, pass: String): Result<String> {
        return withContext(Dispatchers.IO) {
            try {
                val url = "$supabaseUrl/auth/v1/token?grant_type=password"
                val body = JsonObject().apply {
                    addProperty("email", email)
                    addProperty("password", pass)
                }.toString().toRequestBody("application/json".toMediaType())

                val request = Request.Builder()
                    .url(url)
                    .addHeader("apikey", anonKey)
                    .addHeader("Content-Type", "application/json")
                    .post(body)
                    .build()

                val response = NetworkClient.okHttpClient.newCall(request).execute()
                if (response.isSuccessful) {
                    val resJson = NetworkClient.gson.fromJson(response.body?.string(), JsonObject::class.java)
                    val token = resJson.get("access_token")?.asString ?: ""
                    accessToken = token
                    Result.success(token)
                } else {
                    Result.failure(IOException("ورود ناموفق: ${response.code}"))
                }
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }

    suspend fun syncStudySessions(sessions: List<Map<String, Any>>): Result<Boolean> {
        return withContext(Dispatchers.IO) {
            try {
                val token = accessToken ?: return@withContext Result.failure(IllegalStateException("کاربر وارد نشده است"))
                val url = "$supabaseUrl/rest/v1/sessions"
                val bodyStr = NetworkClient.gson.toJson(sessions)
                val body = bodyStr.toRequestBody("application/json".toMediaType())

                val request = Request.Builder()
                    .url(url)
                    .addHeader("apikey", anonKey)
                    .addHeader("Authorization", "Bearer $token")
                    .addHeader("Prefer", "resolution=merge-duplicates")
                    .post(body)
                    .build()

                val response = NetworkClient.okHttpClient.newCall(request).execute()
                Result.success(response.isSuccessful)
            } catch (e: Exception) {
                Result.failure(e)
            }
        }
    }
}
