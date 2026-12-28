package ai.evalora.lockdown.android

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageInstaller
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.MediaStore
import android.util.Log
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.net.http.SslError
import android.widget.Toast
import org.json.JSONObject
import java.io.ByteArrayInputStream

/**
 * EVALORA Lockdown Browser for Android.
 *
 * Student tablets: screen pinning, immersive full screen, FLAG_SECURE (blocks
 * screenshots / recents thumbnails where Android allows), exit detection and
 * durable review log; on exit the student is brought back to the examination,
 * which is neither blocked nor submitted.
 *
 * School-managed tablets: device owner + Lock Task kiosk (no exit at all),
 * installed with the simple guide in docs/android-lockdown-guide.md.
 *
 * All rules come from the single lockdown/policy.json bundled as an asset.
 */
class MainActivity : Activity() {

    companion object {
        const val ACTION_INSTALL_RESULT = "ai.evalora.lockdown.android.INSTALL_RESULT"
        private const val PREF_LAST_URL = "evalora_lockdown_last_exam_url"
        private const val FILE_CHOOSER_REQUEST = 4101
    }

    private lateinit var policy: LockdownPolicy
    private lateinit var identity: DeviceIdentity
    private lateinit var outbox: SecurityOutbox
    private lateinit var bridge: NativeBridge
    private lateinit var webView: WebView
    private val prefs by lazy { getSharedPreferences("evalora_lockdown", Context.MODE_PRIVATE) }
    private val handler = Handler(Looper.getMainLooper())
    private var flushRunnable: Runnable? = null
    private var fileChooserCallback: ValueCallback<Array<Uri>>? = null
    private var exitingForUpdate = false

    private val devicePolicyManager: DevicePolicyManager
        get() = getSystemService(Context.DEVICE_POLICY_SERVICE) as DevicePolicyManager

    private val adminComponent: ComponentName
        get() = ComponentName(this, LockdownDeviceAdminReceiver::class.java)

    private fun isDeviceOwner(): Boolean =
        devicePolicyManager.isDeviceOwnerApp(packageName)

    private fun currentOrigin(): String {
        // WebView.getUrl() is UI-thread confined; read it safely even when the
        // native bridge calls originProvider() from its own worker thread.
        val latch = java.util.concurrent.CountDownLatch(1)
        var current: String? = null
        val read = Runnable {
            try { current = if (this::webView.isInitialized) webView.url else null } catch (_: Exception) { /* fall back */ }
            latch.countDown()
        }
        if (android.os.Looper.myLooper() == android.os.Looper.getMainLooper()) {
            read.run()
        } else {
            handler.post(read)
            latch.await(500, java.util.concurrent.TimeUnit.MILLISECONDS)
        }
        if (!current.isNullOrBlank()) {
            try {
                val uri = Uri.parse(current)
                val host = uri.host ?: ""
                if (policy.isAllowedHost(host)) {
                    val port = if (uri.port != -1) ":${uri.port}" else ""
                    return "${uri.scheme}://$host$port"
                }
            } catch (_: Exception) { /* fall back to default host */ }
        }
        return policy.defaultHost
    }

    private fun deviceState(): JSONObject = JSONObject().apply {
        put("deviceOwner", isDeviceOwner())
        put("lockTaskActive", isLockTaskModeRunningCompat())
        put("flagSecure", policy.flagSecure)
        put("screenPinning", policy.screenPinning)
        put("immersiveFullscreen", policy.immersiveFullscreen)
        put("blockScreenshots", policy.blockScreenshotsWhenSupported)
        put("allowedHosts", org.json.JSONArray(policy.allowedHosts.toList()))
    }

    private fun isLockTaskModeRunningCompat(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                devicePolicyManager.isLockTaskPermitted(packageName) &&
                    android.app.ActivityManager::class.java
                        .getMethod("isLockTaskModeRunning")
                        .invoke(getSystemService(Context.ACTIVITY_SERVICE)) as Boolean
            } else {
                false
            }
        } catch (_: Exception) {
            false
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        // If the previous launch crashed, present the copyable report before
        // loading any exam page (survives the process death of the handler).
        val crashFile = LockdownApplication.crashFile(this)
        if (crashFile.isFile) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            startActivity(Intent(this, CrashReportActivity::class.java).apply {
                putExtra(
                    LockdownApplication.EXTRA_REPORT,
                    runCatching { crashFile.readText() }.getOrDefault("Rapport d'erreur indisponible."),
                )
            })
            finish()
            return
        }
        policy = LockdownPolicy.loadFromAssets(assets)
        identity = DeviceIdentity(this, policy)
        outbox = SecurityOutbox(this, policy) { event -> bridge.dispatchSecurityEvent(event) }
        bridge = NativeBridge(
            webViewProvider = { if (this::webView.isInitialized) webView else null },
            policy = policy,
            identity = identity,
            outbox = outbox,
            originProvider = { currentOrigin() },
            deviceStateProvider = { deviceState() },
        )

        applyWindowPolicy()
        setContentView(R.layout.activity_main)
        webView = findViewById<WebView>(R.id.lockdown_webview)
            ?: throw IllegalStateException("Lockdown WebView could not be inflated from activity_main.xml")
        configureWebView()
        startAutosaveFlushLoop()

        if (intent?.action == ACTION_INSTALL_RESULT) {
            val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
            if (status == PackageInstaller.STATUS_PENDING_USER_ACTION) {
                @Suppress("DEPRECATION")
                intent.getParcelableExtra<Intent>(Intent.EXTRA_INTENT)?.let { confirmation ->
                    startActivityForResult(confirmation, 0)
                }
            } else if (status != PackageInstaller.STATUS_SUCCESS) {
                Toast.makeText(this, "La mise à jour n'a pas pu être installée.", Toast.LENGTH_LONG).show()
            }
        }

        val deepLinkTarget = evaluateDeepLink(intent)
        if (deepLinkTarget != null) {
            webView.loadUrl(deepLinkTarget)
        } else if (policy.restoreLastExamUrlOnRestart) {
            val lastUrl = prefs.getString(PREF_LAST_URL, null)
            if (!lastUrl.isNullOrBlank() && policy.isAllowedUrl(lastUrl)) {
                Log.i("EVALORA_LAUNCH", "restore_last_url=$lastUrl")
                webView.loadUrl(lastUrl)
            } else {
                loadEntry()
            }
        } else {
            loadEntry()
        }
        checkForUpdates()
    }

    private fun loadEntry() {
        val entry = "${policy.defaultHost}/exam-access?lockdown=1&secure_browser=1"
        Log.i("EVALORA_LAUNCH", "entry=$entry")
        webView.loadUrl(entry)
    }

    private fun applyWindowPolicy() {
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        if (policy.flagSecure) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        window.decorView.setBackgroundColor(Color.BLACK)
        enterImmersive()
        enforceKiosk()
    }

    private fun enterImmersive() {
        if (!policy.immersiveFullscreen) return
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            )
    }

    /** Device owner => full kiosk; otherwise screen pinning (student tablets). */
    private fun enforceKiosk() {
        if (!policy.screenPinning) return
        try {
            if (isDeviceOwner()) {
                devicePolicyManager.setLockTaskPackages(adminComponent, arrayOf(packageName))
                if (policy.blockScreenshotsWhenSupported) {
                    devicePolicyManager.setScreenCaptureDisabled(adminComponent, true)
                }
                startLockTask()
            } else {
                // Without device ownership Android asks the user to confirm
                // screen pinning; if declined, FLAG_SECURE + review-log exits
                // still apply and the candidate is returned to the exam.
                startLockTask()
            }
        } catch (_: Exception) {
            // Screen pinning unavailable: immersive full screen + FLAG_SECURE remain.
        }
    }

    private fun configureWebView() {
        webView.setBackgroundColor(Color.BLACK)
        webView.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            allowFileAccess = false
            allowContentAccess = true // required for camera/image uploads in the exam
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            mediaPlaybackRequiresUserGesture = false
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            userAgentString = "$userAgentString EVALORA-Lockdown-Android/${policy.currentVersion}"
        }
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        webView.addJavascriptInterface(bridge, "__EVALORA_NATIVE__")

        webView.webViewClient = object : WebViewClient() {
            /**
             * Fail closed on every network request outside EVALORA. A video
             * embed is allowed ONLY as a subframe document on the narrow
             * player allowlist, and its scripts/images/streams only on the
             * media asset allowlist. Top-level navigation is still governed
             * solely by `shouldOverrideUrlLoading` → EVALORA hosts only, so
             * the candidate can never open YouTube or another page.
             */
            override fun shouldInterceptRequest(view: WebView?, request: WebResourceRequest?): WebResourceResponse? {
                val req = request ?: return null
                val url = req.url.toString()
                if (policy.isAllowedUrl(url)) return super.shouldInterceptRequest(view, request)
                val isIframe = !req.isForMainFrame &&
                    req.requestHeaders["Sec-Fetch-Dest"] == "iframe"
                val isPlayerAsset = !req.isForMainFrame &&
                    (policy.isAllowedMediaFrame(url) || policy.isAllowedMediaAsset(url))
                if (isIframe && policy.isAllowedMediaFrame(url)) {
                    return super.shouldInterceptRequest(view, request)
                }
                if (isPlayerAsset) return super.shouldInterceptRequest(view, request)
                Log.w("EVALORA_LAUNCH", "blocked_resource=$url")
                return WebResourceResponse("text/plain", "utf-8", ByteArrayInputStream(ByteArray(0)))
            }

            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val url = request?.url?.toString() ?: return true
                if (policy.isAllowedUrl(url)) {
                    rememberUrl(url)
                    return false
                }
                // All out-of-policy schemes and hosts are blocked.
                return true
            }

            override fun onPageStarted(view: WebView?, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                if (!url.isNullOrBlank()) rememberUrl(url)
                // Early injection: harmless when the WebView keeps the script on
                // document commit, and never sufficient on its own.
                injectBridge(view)
            }

            override fun onPageFinished(view: WebView?, url: String?) {
                super.onPageFinished(view, url)
                // A WebView may discard evaluateJavascript() called from
                // onPageStarted when the new document commits. Re-injecting
                // after load (idempotent: injectionScript() guards itself)
                // guarantees window.__EVALORA_SECURE_LOCKDOWN__ exists before
                // the candidate submits any admission form.
                injectBridge(view)
                Log.i("EVALORA_LAUNCH", "page_loaded=$url")
            }

            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                // Fail closed: never ignore TLS errors on an examination host.
                handler?.cancel()
            }

        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onCreateWindow(view: WebView?, isDialog: Boolean, isUserGesture: Boolean, resultMsg: android.os.Message?): Boolean {
                // Block popups and extra WebViews (policy.window.block_popups / block_webviews).
                return false
            }

            override fun onPermissionRequest(request: PermissionRequest?) {
                val req = request ?: return
                val origin = req.origin?.toString().orEmpty()
                if (!policy.isAllowedUrl(origin)) {
                    // A third-party video player never gets camera or microphone.
                    req.deny()
                    return
                }
                val granted = mutableListOf<String>()
                for (resource in req.resources) {
                    when (resource) {
                        PermissionRequest.RESOURCE_VIDEO_CAPTURE -> if (policy.cameraPermission) granted.add(resource)
                        PermissionRequest.RESOURCE_AUDIO_CAPTURE -> if (policy.microphonePermission) granted.add(resource)
                    }
                }
                if (granted.isEmpty()) req.deny() else req.grant(granted.toTypedArray())
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?,
            ): Boolean {
                fileChooserCallback?.onReceiveValue(null)
                fileChooserCallback = filePathCallback
                val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                    type = "image/*"
                    addCategory(Intent.CATEGORY_OPENABLE)
                }
                return try {
                    @Suppress("DEPRECATION")
                    startActivityForResult(Intent.createChooser(intent, "Choisir une image"), FILE_CHOOSER_REQUEST)
                    true
                } catch (_: Exception) {
                    fileChooserCallback = null
                    false
                }
            }

            override fun onProgressChanged(view: WebView?, newProgress: Int) {
                enterImmersive()
            }
        }
    }

    private fun injectBridge(view: WebView?) {
        val target = view ?: return
        try {
            target.evaluateJavascript(
                bridge.injectionScript() + ";String(Boolean(window.__EVALORA_SECURE_LOCKDOWN__))",
                ValueCallback { result ->
                    val ready = result == "\"true\""
                    Log.i("EVALORA_LAUNCH", "bridge_ready=$ready")
                    if (!ready) Log.w("EVALORA_LAUNCH", "bridge_injection_retry_needed")
                },
            )
        } catch (error: Exception) {
            Log.w("EVALORA_LAUNCH", "bridge_injection_failed=${error.message}")
        }
    }

    private fun rememberUrl(url: String) {
        if (policy.isAllowedUrl(url)) {
            prefs.edit().putString(PREF_LAST_URL, url).apply()
        }
    }

    private fun evaluateDeepLink(intent: Intent?): String? {
        val data = intent?.data?.toString() ?: return null
        val target = policy.resolveDeepLink(data)
        Log.i("EVALORA_LAUNCH", "deep_link=$data -> $target")
        if (target == null) return null
        rememberUrl(target)
        return target
    }

    private fun startAutosaveFlushLoop() {
        if (flushRunnable != null) return
        val interval = policy.nativeSnapshotIntervalMs.coerceAtLeast(2000L)
        flushRunnable = object : Runnable {
            override fun run() {
                if (policy.localMirror && policy.flushOnBackground) {
                    webView.evaluateJavascript("window.dispatchEvent(new Event('evalora:native-flush'));", null)
                }
                if (outbox.pendingCount() > 0) outbox.flushAsync()
                handler.postDelayed(this, interval)
            }
        }
        handler.postDelayed(flushRunnable!!, interval)
    }

    private fun checkForUpdates() {
        if (!policy.promptOnNewerVersion) return
        UpdateManager.check(this, policy, currentOrigin()) { version, url, sha ->
            if (version != null && !isFinishing && !isDestroyed) {
                runOnUiThread { UpdateManager.prompt(this, policy, version, url, sha) }
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        val target = evaluateDeepLink(intent)
        if (target != null) webView.loadUrl(target)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            enterImmersive()
        } else {
            outbox.recordExit("focus_lost")
            if (policy.flushOnBackground) {
                webView.evaluateJavascript("window.dispatchEvent(new Event('evalora:native-flush'));", null)
            }
        }
    }

    override fun onPause() {
        outbox.recordExit("background")
        if (policy.flushOnBackground) {
            webView.evaluateJavascript("window.dispatchEvent(new Event('evalora:native-flush'));", null)
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        enterImmersive()
        // Returning to the app always brings the student back to the examination.
        // No blocking and no submission: only the existing review log is written.
        if (policy.restoreToExamOnExit) {
            window.decorView.post { enterImmersive() }
        }
        if (policy.flushOnNetworkRestore || outbox.pendingCount() > 0) outbox.flushAsync()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else if (policy.restoreToExamOnExit && isLockTaskModeRunningCompat()) {
            // In kiosk mode Android already prevents leaving the exam.
            return
        } else {
            super.onBackPressed()
        }
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != FILE_CHOOSER_REQUEST) return
        val results = if (resultCode == Activity.RESULT_OK && data?.data != null) {
            arrayOf(data.data!!)
        } else {
            emptyArray()
        }
        fileChooserCallback?.onReceiveValue(results)
        fileChooserCallback = null
    }

    override fun onDestroy() {
        flushRunnable?.let { handler.removeCallbacks(it) }
        if (!exitingForUpdate) outbox.flushAsync()
        super.onDestroy()
    }
}
