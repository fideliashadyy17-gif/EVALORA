package ai.evalora.lockdown.android

import android.net.Uri
import org.json.JSONObject
import java.net.URL
import java.util.Locale

/**
 * Reads the single EVALORA assessment lockdown policy bundled from
 * ../../../lockdown/policy.json. Windows, Android and the web server all
 * consume this exact file: no rule is duplicated in Kotlin.
 */
data class LockdownPolicy(
    val protocol: String,
    val bridge: String,
    val attestationVersion: Int,
    val messageTag: String,
    val candidateTag: String,
    val platforms: Set<String>,
    val applicationId: String,
    val currentVersion: String,
    val minVersion: String,
    val defaultHost: String,
    val allowedHosts: Set<String>,
    val allowedHostSuffixes: List<String>,
    val mediaFrameHosts: Set<String>,
    val mediaFramePathPrefixes: List<String>,
    val mediaAssetHosts: Set<String>,
    val mediaAssetHostSuffixes: List<String>,
    val autoSubmitReasons: Set<String>,
    val harmlessReasons: Set<String>,
    val restoreToExamOnExit: Boolean,
    val autoSubmitOnExitGesture: Boolean,
    val newSanctions: Boolean,
    val coalesceMs: Long,
    val outboxMaxItems: Int,
    val outboxMaxAttempts: Int,
    val flushRetryMs: Long,
    val cameraPermission: Boolean,
    val microphonePermission: Boolean,
    val flagSecure: Boolean,
    val immersiveFullscreen: Boolean,
    val screenPinning: Boolean,
    val blockScreenshotsWhenSupported: Boolean,
    val blockPopups: Boolean,
    val blockWebviews: Boolean,
    val localMirror: Boolean,
    val flushOnBackground: Boolean,
    val flushOnNetworkRestore: Boolean,
    val restoreLastExamUrlOnRestart: Boolean,
    val nativeSnapshotIntervalMs: Long,
    val androidVersionPath: String,
    val apkDownloadPath: String,
    val promptOnNewerVersion: Boolean,
    val verifySha256BeforeInstall: Boolean,
) {
    fun isAllowedUrl(raw: String): Boolean {
        return try {
            val parsed = URL(raw)
            if (parsed.protocol != "https" && parsed.protocol != "http") return false
            val host = parsed.host.lowercase(Locale.ROOT)
            if (allowedHosts.contains(host) || allowedHostSuffixes.any { host.endsWith(it) }) return true
            host == "localhost" || host.startsWith("localhost:") ||
                host == "127.0.0.1" || host.startsWith("127.0.0.1:")
        } catch (_: Exception) {
            false
        }
    }

    fun isAllowedHost(rawHost: String): Boolean {
        val host = rawHost.lowercase(Locale.ROOT)
        return allowedHosts.contains(host) || allowedHostSuffixes.any { host.endsWith(it) } ||
            host == "localhost" || host.startsWith("localhost:") ||
            host == "127.0.0.1" || host.startsWith("127.0.0.1:")
    }

    /**
     * Narrow iframe-only allowance for in-exam video players. Never used by
     * [isAllowedUrl] — top-level navigation to YouTube remains blocked.
     */
    fun isAllowedMediaFrame(raw: String): Boolean {
        return try {
            val parsed = URL(raw)
            if (parsed.protocol != "https" || !parsed.userInfo.isNullOrEmpty()) return false
            val host = parsed.host.lowercase(Locale.ROOT)
            if (!mediaFrameHosts.contains(host)) return false
            val videoId = when (host) {
                "www.youtube-nocookie.com" -> {
                    if (!parsed.path.startsWith("/embed/")) return false
                    parsed.path.removePrefix("/embed/").substringBefore('/')
                }
                "player.vimeo.com" -> {
                    if (!parsed.path.startsWith("/video/")) return false
                    parsed.path.removePrefix("/video/").substringBefore('/')
                }
                else -> return mediaFramePathPrefixes.any { parsed.path.startsWith(it) }
            }
            val validId = if (host == "www.youtube-nocookie.com") {
                Regex("^[A-Za-z0-9_-]{11}$").matches(videoId)
            } else {
                Regex("^\\d{6,12}$").matches(videoId)
            }
            if (!validId) return false
            if (host == "www.youtube-nocookie.com") {
                val allowedParams = setOf(
                    "rel", "modestbranding", "playsinline", "iv_load_policy", "disablekb",
                    "start", "end", "origin", "hl", "cc_lang_pref"
                )
                if (!parsed.query.isNullOrEmpty()) {
                    for (pair in parsed.query.split("&")) {
                        val key = pair.substringBefore('=')
                        if (!allowedParams.contains(key)) return false
                    }
                }
            }
            true
        } catch (_: Exception) {
            false
        }
    }

    /** Assets required by an allowlisted video player inside its iframe. */
    fun isAllowedMediaAsset(raw: String): Boolean {
        return try {
            val parsed = URL(raw)
            if (parsed.protocol != "https" || !parsed.userInfo.isNullOrEmpty()) return false
            val host = parsed.host.lowercase(Locale.ROOT)
            mediaAssetHosts.contains(host) || mediaAssetHostSuffixes.any { host.endsWith(it) }
        } catch (_: Exception) {
            false
        }
    }

    /** Resolve evalora-lockdown:// deep links into the exact HTTPS exam URL. */
    fun resolveDeepLink(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val clean = raw.trim().trim('"')
        val normalized = when {
            clean.startsWith("$protocol://", ignoreCase = true) ->
                "https://evalora.local/" + clean.removePrefix("$protocol://").trimStart('/')
            clean.startsWith("$protocol:", ignoreCase = true) ->
                "https://evalora.local/" + clean.removePrefix("$protocol:").trimStart('/')
            else -> clean
        }
        return try {
            val uri = Uri.parse(normalized)
            val token = uri.getQueryParameter("token")
                ?: uri.getQueryParameter("invite")
                ?: Regex("/(?:exam/)?(?:join/)?([A-Za-z0-9_-]{8,})")
                    .find(uri.path ?: "")?.groupValues?.get(1)
                    ?.takeIf { it.length >= 8 && !it.equals("enter", ignoreCase = true) }
            val code = (uri.getQueryParameter("code") ?: uri.getQueryParameter("exam") ?: "").trim().uppercase(Locale.ROOT)
            val candidate = (uri.getQueryParameter("candidate") ?: "").trim().uppercase(Locale.ROOT)
            val pathValue = uri.getQueryParameter("path")
            val query = buildString {
                append("lockdown=1&secure_browser=1")
                if (code.isNotEmpty()) append("&code=").append(Uri.encode(code))
                if (candidate.isNotEmpty()) append("&candidate=").append(Uri.encode(candidate))
            }
            when {
                !token.isNullOrBlank() -> "$defaultHost/exam/join/${Uri.encode(token)}?$query"
                !pathValue.isNullOrBlank() && pathValue.startsWith("/") && !pathValue.startsWith("//") -> {
                    val target = URL(defaultHost + pathValue)
                    if (!isAllowedUrl(target.toString())) null
                    else {
                        val sep = if (target.query != null) "&" else "?"
                        target.toString() + sep + query
                    }
                }
                else -> "$defaultHost/exam-access?$query"
            }
        } catch (_: Exception) {
            null
        }
    }

    companion object {
        const val DEFAULT_HOST = "https://evalora-edu.online"

        fun fromJson(json: String, defaultHost: String = DEFAULT_HOST): LockdownPolicy {
            val root = JSONObject(json)
            require(root.getInt("schema_version") == 1) { "Unsupported lockdown policy schema" }
            val att = root.getJSONObject("attestation")
            val platformsObj = root.getJSONObject("platforms")
            val and = platformsObj.getJSONObject("android")
            val interrupt = root.getJSONObject("interruption")
            val window = root.getJSONObject("window")
            val permissions = root.getJSONObject("permissions")
            val autosave = root.getJSONObject("autosave")
            val updates = root.getJSONObject("updates")
            return LockdownPolicy(
                protocol = root.getString("protocol"),
                bridge = root.getString("bridge"),
                attestationVersion = att.getInt("version"),
                messageTag = att.getString("message_tag"),
                candidateTag = att.getString("candidate_tag"),
                platforms = att.getJSONArray("platforms").toStringSet(),
                applicationId = and.getString("application_id"),
                currentVersion = and.getString("current_version"),
                minVersion = and.getString("min_version"),
                defaultHost = defaultHost,
                allowedHosts = window.getJSONArray("allowed_hosts").toStringSet(),
                allowedHostSuffixes = window.getJSONArray("allowed_host_suffixes").toStringList(),
                mediaFrameHosts = window.optJSONArray("media_frame_hosts")?.toStringSet() ?: emptySet(),
                mediaFramePathPrefixes = window.optJSONArray("media_frame_path_prefixes")?.toStringList() ?: emptyList(),
                mediaAssetHosts = window.optJSONArray("media_asset_hosts")?.toStringSet() ?: emptySet(),
                mediaAssetHostSuffixes = window.optJSONArray("media_asset_host_suffixes")?.toStringList() ?: emptyList(),
                autoSubmitReasons = interrupt.getJSONArray("auto_submit_reasons").toStringSet(),
                harmlessReasons = interrupt.getJSONArray("harmless_reasons").toStringSet(),
                restoreToExamOnExit = interrupt.getBoolean("restore_to_exam_on_exit"),
                autoSubmitOnExitGesture = interrupt.getBoolean("auto_submit_on_exit_gesture"),
                newSanctions = interrupt.getBoolean("new_sanctions"),
                coalesceMs = interrupt.getLong("coalesce_ms"),
                outboxMaxItems = interrupt.getInt("outbox_max_items"),
                outboxMaxAttempts = interrupt.getInt("outbox_max_attempts"),
                flushRetryMs = interrupt.getLong("flush_retry_ms"),
                cameraPermission = permissions.getBoolean("camera"),
                microphonePermission = permissions.getBoolean("microphone"),
                flagSecure = window.getBoolean("flag_secure"),
                immersiveFullscreen = window.getBoolean("immersive_fullscreen"),
                screenPinning = window.getBoolean("screen_pinning"),
                blockScreenshotsWhenSupported = window.getBoolean("block_screenshots_when_supported"),
                blockPopups = window.getBoolean("block_popups"),
                blockWebviews = window.getBoolean("block_webviews"),
                localMirror = autosave.getBoolean("local_mirror"),
                flushOnBackground = autosave.getBoolean("flush_on_background"),
                flushOnNetworkRestore = autosave.getBoolean("flush_on_network_restore"),
                restoreLastExamUrlOnRestart = autosave.getBoolean("restore_last_exam_url_on_restart"),
                nativeSnapshotIntervalMs = autosave.getLong("native_snapshot_interval_ms"),
                androidVersionPath = updates.getString("android_version_path"),
                apkDownloadPath = and.getString("apk_download_path"),
                promptOnNewerVersion = updates.getBoolean("prompt_on_newer_version"),
                verifySha256BeforeInstall = updates.getBoolean("verify_sha256_before_install"),
            )
        }

        fun loadFromAssets(assets: android.content.res.AssetManager): LockdownPolicy =
            fromJson(assets.open("lockdown_policy.json").bufferedReader().use { it.readText() })
    }
}

private fun org.json.JSONArray.toStringList(): List<String> =
    (0 until length()).map { getString(it) }

private fun org.json.JSONArray.toStringSet(): Set<String> =
    toStringList().toSet()
