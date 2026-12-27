package ai.evalora.lockdown.android

import android.app.Application
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Process
import android.util.Log
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * Global crash handler for the Android lockdown APK.
 *
 * Any uncaught exception produces a copyable diagnostic report (app version,
 * signing certificate, device, Android level, stack trace and last exam URL),
 * stores it on disk so it survives the process death, and opens the dedicated
 * error screen with a "Copier le rapport" button.
 */
class LockdownApplication : Application() {

    companion object {
        const val EXTRA_REPORT = "evalora_crash_report"
        private const val CRASH_FILE = "crash-report.txt"
        private const val LAST_URL_PREF = "evalora_lockdown_last_exam_url"

        fun crashFile(context: Context): File = File(context.filesDir, CRASH_FILE)

        fun buildReport(context: Context, thread: Thread, error: Throwable): String = buildString {
            append("EVALORA Lockdown Android — Rapport d'erreur\n")
            append("Date: ")
            append(SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSSZ", Locale.US).format(Date())).append('\n')
            val info = try {
                @Suppress("DEPRECATION")
                context.packageManager.getPackageInfo(context.packageName, 0)
            } catch (_: Exception) { null }
            append("Version: ").append(info?.versionName ?: "inconnue")
                .append(" (code ").append(info?.let {
                    androidx.core.content.pm.PackageInfoCompat.getLongVersionCode(it)
                } ?: "?").append(")\n")
            append("Package: ").append(context.packageName).append('\n')
            append("Signature SHA-256: ").append(signingSha256(context)).append('\n')
            append("Appareil: ").append(Build.MANUFACTURER).append(' ').append(Build.MODEL)
                .append(" (").append(Build.DEVICE).append(")\n")
            append("Android: ").append(Build.VERSION.RELEASE)
                .append(" (API ").append(Build.VERSION.SDK_INT).append(")\n")
            append("Fil: ").append(thread.name).append('\n')
            val lastUrl = try {
                context.getSharedPreferences("evalora_lockdown", Context.MODE_PRIVATE)
                    .getString(LAST_URL_PREF, "") ?: ""
            } catch (_: Exception) { "" }
            if (lastUrl.isNotBlank()) append("Dernière URL: ").append(lastUrl).append('\n')
            append("Exception: ").append(error.javaClass.name).append(": ").append(error.message).append('\n')
            append("Trace:\n")
            append(Log.getStackTraceString(error))
        }

        private fun signingSha256(context: Context): String {
            return try {
                val info = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    context.packageManager.getPackageInfo(
                        context.packageName,
                        PackageManager.GET_SIGNING_CERTIFICATES,
                    )
                } else {
                    @Suppress("DEPRECATION")
                    context.packageManager.getPackageInfo(
                        context.packageName,
                        PackageManager.GET_SIGNATURES,
                    )
                }
                val cert = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    info.signingInfo?.apkContentsSigners?.firstOrNull()
                } else {
                    @Suppress("DEPRECATION")
                    info.signatures?.firstOrNull()
                }
                if (cert == null) {
                    "indisponible"
                } else {
                    java.security.MessageDigest.getInstance("SHA-256")
                        .digest(cert.toByteArray())
                        .joinToString("") { "%02x".format(it) }
                }
            } catch (_: Exception) {
                "indisponible"
            }
        }

        fun showCrashReport(context: Context, report: String) {
            val intent = Intent(context, CrashReportActivity::class.java).apply {
                putExtra(EXTRA_REPORT, report)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            }
            context.startActivity(intent)
        }
    }

    override fun onCreate() {
        super.onCreate()
        Thread.setDefaultUncaughtExceptionHandler { thread, error ->
            val report = try {
                buildReport(this, thread, error).also { text ->
                    crashFile(this).writeText(text)
                    Log.e("EVALORA_CRASH", text)
                }
            } catch (_: Exception) {
                "EVALORA Lockdown Android — Rapport d'erreur\n" + Log.getStackTraceString(error)
            }
            // The crashed thread may be the main thread, so use a fresh thread to
            // give ActivityManager time to start the error screen before exiting.
            Thread {
                try { Thread.sleep(600) } catch (_: InterruptedException) { /* proceed */ }
                try { showCrashReport(this, report) } catch (_: Exception) { /* file fallback on next launch */ }
                Process.killProcess(Process.myPid())
                kotlin.system.exitProcess(10)
            }.start()
        }
    }
}
