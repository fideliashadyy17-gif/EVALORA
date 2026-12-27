package ai.evalora.lockdown.android

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.time.Instant
import java.util.UUID

/**
 * Durable, idempotent interruption event queue for the Android APK.
 *
 * Policy alignment (lockdown/policy.json):
 *   - restore_to_exam_on_exit: true
 *   - auto_submit_on_exit_gesture: false
 *   - new_sanctions: false
 *
 * Android exit gestures (Home, Recents, three-finger gesture, notifications
 * shade, screen lock) are reported only with the harmless review reasons from
 * the policy (WINDOW_FOCUS_LOST / FULLSCREEN_EXIT). The student is brought back
 * to the examination and the exam is neither blocked nor submitted. Connectivity
 * loss is never an input to this classifier; the queue simply waits for network.
 */
class SecurityOutbox(
    private val context: Context,
    private val policy: LockdownPolicy,
    private val onEvent: (JSONObject) -> Unit,
) {
    data class Event(
        val id: String,
        val attemptId: String,
        val token: String,
        val origin: String,
        val reason: String,
        val occurredAt: String,
        val detail: JSONObject,
        var attempts: Int = 0,
    ) {
        fun toJson(): JSONObject = JSONObject().apply {
            put("id", id)
            put("attemptId", attemptId)
            put("token", token)
            put("origin", origin)
            put("reason", reason)
            put("occurredAt", occurredAt)
            put("detail", detail)
            put("attempts", attempts)
        }

        companion object {
            fun fromJson(o: JSONObject): Event = Event(
                id = o.getString("id"),
                attemptId = o.getString("attemptId"),
                token = o.getString("token"),
                origin = o.getString("origin"),
                reason = o.getString("reason"),
                occurredAt = o.getString("occurredAt"),
                detail = o.optJSONObject("detail") ?: JSONObject(),
                attempts = o.optInt("attempts", 0),
            )
        }
    }

    private val file = File(context.filesDir, "security-outbox.json")
    private val events = LinkedHashMap<String, Event>()
    private var armed = false
    private var session: Session? = null
    private var lastSignal: Pair<String, Long>? = null

    data class Session(val attemptId: String, val token: String, val origin: String)

    init {
        restore()
    }

    @Synchronized
    fun arm(attemptId: String, token: String, origin: String) {
        session = Session(attemptId, token, origin)
        armed = true
        flushAsync()
    }

    @Synchronized
    fun disarm() {
        armed = false
        session = null
    }

    @Synchronized
    fun pendingCount(): Int = events.size

    /** Only harmless, review-only reasons are emitted from Android UI exits. */
    fun classifyAndroidExit(kind: String): String? = when (kind) {
        "fullscreen_exit" -> if (policy.harmlessReasons.contains("FULLSCREEN_EXIT")) "FULLSCREEN_EXIT" else null
        "focus_lost", "background", "pin_exit" ->
            if (policy.harmlessReasons.contains("WINDOW_FOCUS_LOST")) "WINDOW_FOCUS_LOST" else null
        else -> null
    }

    @Synchronized
    fun recordExit(kind: String, detail: JSONObject = JSONObject()) {
        if (!armed || policy.autoSubmitOnExitGesture || policy.newSanctions) return
        val current = session ?: return
        val reason = classifyAndroidExit(kind) ?: return
        val now = System.currentTimeMillis()
        val last = lastSignal
        if (last != null && last.first == reason && now - last.second < policy.coalesceMs) return
        lastSignal = reason to now
        val event = Event(
            id = UUID.randomUUID().toString(),
            attemptId = current.attemptId,
            token = current.token,
            origin = current.origin,
            reason = reason,
            occurredAt = Instant.now().toString(),
            detail = detail.apply {
                put("native_event", kind)
                put("platform", "android")
                put("app_version", policy.currentVersion)
                put("restore_to_exam", policy.restoreToExamOnExit)
            },
        )
        if (events.size >= policy.outboxMaxItems && !events.containsKey(event.id)) {
            events.remove(events.keys.first())
        }
        events[event.id] = event
        persist()
        onEvent(JSONObject().apply {
            put("event_id", event.id)
            put("attempt_id", event.attemptId)
            put("reason", event.reason)
            put("occurred_at", event.occurredAt)
        })
        flushAsync()
    }

    fun flushAsync() {
        Thread {
            try { flush() } catch (_: Exception) { /* queued for next retry */ }
        }.start()
    }

    @Synchronized
    fun flush() {
        val pending = events.values.toList()
        for (item in pending) {
            if (item.attempts >= policy.outboxMaxAttempts) {
                events.remove(item.id)
                continue
            }
            try {
                val conn = URL(item.origin.trimEnd('/') + "/api/exam/security/interruption").openConnection() as HttpURLConnection
                conn.requestMethod = "POST"
                conn.connectTimeout = 15000
                conn.readTimeout = 15000
                conn.setRequestProperty("Content-Type", "application/json")
                conn.setRequestProperty("Authorization", "Bearer ${item.token}")
                conn.doOutput = true
                val body = JSONObject().apply {
                    put("attempt_id", item.attemptId)
                    put("token", item.token)
                    put("event_id", item.id)
                    put("reason", item.reason)
                    put("source", "lockdown_native")
                    put("occurred_at", item.occurredAt)
                    put("detail", item.detail)
                }
                conn.outputStream.use { it.write(body.toString().toByteArray(StandardCharsets.UTF_8)) }
                val status = conn.responseCode
                conn.inputStream?.close()
                // Definitive HTTP answers (including 200 ignored / harmless_focus_change)
                // ack the event. Only transient failures are retried.
                if (status in 200..299 || (status in 400..499 && status != 408 && status != 429)) {
                    events.remove(item.id)
                } else {
                    item.attempts += 1
                }
            } catch (_: Exception) {
                item.attempts += 1
            }
        }
        persist()
    }

    @Synchronized
    private fun persist() {
        try {
            val arr = JSONArray()
            events.values.forEach { arr.put(it.toJson()) }
            file.writeText(JSONObject().put("events", arr).toString())
        } catch (_: Exception) { /* best effort: in-memory queue remains */ }
    }

    @Synchronized
    private fun restore() {
        try {
            if (!file.isFile) return
            val arr = JSONObject(file.readText()).optJSONArray("events") ?: return
            for (i in 0 until arr.length()) {
                val event = Event.fromJson(arr.getJSONObject(i))
                events[event.id] = event
            }
        } catch (_: Exception) {
            // Keep the unreadable file for inspection instead of overwriting it.
        }
    }
}
