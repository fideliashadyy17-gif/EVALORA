package ai.evalora.lockdown.android

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.view.WindowManager
import android.widget.Button
import android.widget.TextView
import android.widget.Toast

/**
 * Error screen shown when the APK hits an uncaught exception.
 * The student or school IT admin can copy the full technical report and send
 * it to EVALORA, then reopen the application without reinstalling.
 */
class CrashReportActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        setContentView(R.layout.activity_crash_report)

        val report = intent.getStringExtra(LockdownApplication.EXTRA_REPORT)
            ?: runCatching { LockdownApplication.crashFile(this).readText() }.getOrNull()
            ?: "Aucun rapport d'erreur disponible."

        findViewById<TextView>(R.id.crash_report_text).text = report
        findViewById<Button>(R.id.crash_copy_button).setOnClickListener {
            val clipboard = getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            clipboard.setPrimaryClip(ClipData.newPlainText("Rapport d'erreur EVALORA", report))
            Toast.makeText(this, R.string.crash_copied, Toast.LENGTH_SHORT).show()
        }
        findViewById<Button>(R.id.crash_reopen_button).setOnClickListener {
            LockdownApplication.crashFile(this).delete()
            startActivity(Intent(this, MainActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK)
            })
            finish()
        }
    }
}
