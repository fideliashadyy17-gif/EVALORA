package ai.evalora.lockdown.android

import android.app.AlertDialog
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.net.Uri
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest

/**
 * Version check and signed APK installation.
 *
 * EVALORA distributes the APK exclusively through its own server and GitHub
 * Releases, never through the Play Store. Every APK is signed with the release
 * keystore held only in GitHub Actions secrets; SHA-256 is verified before
 * installing an update (policy.updates.verify_sha256_before_install).
 */
object UpdateManager {

    fun compareVersions(a: String, b: String): Int {
        val left = a.split(".").map { it.toIntOrNull() ?: 0 }
        val right = b.split(".").map { it.toIntOrNull() ?: 0 }
        for (i in 0 until maxOf(left.size, right.size)) {
            val diff = (left.getOrNull(i) ?: 0) - (right.getOrNull(i) ?: 0)
            if (diff != 0) return diff
        }
        return 0
    }

    fun check(context: Context, policy: LockdownPolicy, origin: String, onResult: (String?, String?, String?) -> Unit) {
        Thread {
            try {
                val conn = URL(origin.trimEnd('/') + policy.androidVersionPath).openConnection() as HttpURLConnection
                conn.connectTimeout = 10000
                conn.readTimeout = 10000
                val raw = conn.inputStream.bufferedReader().use { it.readText() }
                val body = JSONObject(raw)
                val latest = body.optString("current_version", body.optString("version", body.optString("latest_version", "")))
                val downloadUrl = body.optString("download_url", body.optString("apk_url", ""))
                val sha256 = body.optString("sha256", body.optString("apk_sha256", ""))
                val hasUpdate = latest.isNotBlank() && compareVersions(latest, policy.currentVersion) > 0 &&
                    policy.promptOnNewerVersion
                onResult(if (hasUpdate) latest else null, downloadUrl.ifBlank { null }, sha256.ifBlank { null })
            } catch (_: Exception) {
                // Version checks never block an examination or lose answers.
                onResult(null, null, null)
            }
        }.start()
    }

    fun prompt(context: Context, policy: LockdownPolicy, version: String, url: String?, sha256: String?) {
        AlertDialog.Builder(context)
            .setTitle(R.string.update_title)
            .setMessage(R.string.update_message)
            .setPositiveButton(R.string.update_install) { _, _ ->
                Thread { downloadAndInstall(context, policy, version, url, sha256) }.start()
            }
            .setNegativeButton(R.string.update_later, null)
            .show()
    }

    private fun downloadAndInstall(context: Context, policy: LockdownPolicy, version: String, url: String?, expectedSha256: String?) {
        val targetUrl = url ?: (policy.defaultHost.trimEnd('/') + policy.apkDownloadPath)
        val dir = File(context.filesDir, "updates").apply { mkdirs() }
        val apk = File(dir, "evalora-lockdown-$version.apk")
        val conn = URL(targetUrl).openConnection() as HttpURLConnection
        conn.connectTimeout = 20000
        conn.readTimeout = 60000
        val headerSha = conn.getHeaderField("X-EVALORA-APK-SHA256")?.trim()
        conn.inputStream.use { input ->
            apk.outputStream().use { output -> input.copyTo(output) }
        }
        val expected = expectedSha256 ?: headerSha
        if (policy.verifySha256BeforeInstall && !expected.isNullOrBlank()) {
            val digest = MessageDigest.getInstance("SHA-256").digest(apk.readBytes())
            val actual = digest.joinToString("") { "%02x".format(it) }
            if (!actual.equals(expected, ignoreCase = true)) {
                apk.delete()
                throw SecurityException("Downloaded APK SHA-256 does not match the EVALORA release checksum.")
            }
        }
        installApk(context, apk)
    }

    private fun installApk(context: Context, apk: File) {
        val uri: Uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", apk)
        val installer = context.packageManager.packageInstaller
        val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
        val sessionId = installer.createSession(params)
        installer.openSession(sessionId).use { session ->
            session.openWrite("base.apk", 0, apk.length()).use { out ->
                apk.inputStream().use { it.copyTo(out) }
                session.fsync(out)
            }
            val callbackIntent = Intent(context, MainActivity::class.java).apply {
                action = MainActivity.ACTION_INSTALL_RESULT
            }
            val pending = PendingIntent.getActivity(context, sessionId, callbackIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            session.commit(pending.intentSender)
        }
    }
}
