package ai.evalora.lockdown.android

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.webkit.WebView
import android.widget.Button
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import java.io.File
import java.util.concurrent.CountDownLatch
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicReference
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Assert.assertThrows
import org.junit.Test
import org.junit.runner.RunWith
import org.bouncycastle.jce.provider.BouncyCastleProvider
import java.security.KeyFactory
import java.security.Signature
import java.security.spec.X509EncodedKeySpec
import java.util.Base64

/**
 * Emulator acceptance checks: bundled policy, persistent Ed25519 identity,
 * harmless exit classification and deep-link resolution.
 */
@RunWith(AndroidJUnit4::class)
class LockdownEmulatorTest {

    private val context get() = InstrumentationRegistry.getInstrumentation().targetContext

    private fun policy(): LockdownPolicy = LockdownPolicy.loadFromAssets(context.assets)

    @Test
    fun bundledPolicyIsSingleSourceWithNoNewSanctions() {
        val p = policy()
        assertEquals("evalora-lockdown", p.protocol)
        assertEquals("ai.evalora.lockdown.android", p.applicationId)
        assertFalse(p.autoSubmitOnExitGesture)
        assertFalse(p.newSanctions)
        assertTrue(p.restoreToExamOnExit)
        assertTrue(p.flagSecure)
        assertTrue(p.harmlessReasons.contains("WINDOW_FOCUS_LOST"))
        assertTrue(p.harmlessReasons.contains("FULLSCREEN_EXIT"))
        assertTrue(p.autoSubmitReasons.contains("WINDOW_MINIMIZED"))
    }

    @Test
    fun deepLinkResolvesDirectlyToExamWithoutBlocking() {
        val url = policy().resolveDeepLink("evalora-lockdown://join/AbCd1234?code=M10G11EL-AP26")
        assertNotNull(url)
        assertTrue(url!!.startsWith("https://evalora-edu.online/exam/join/AbCd1234?"))
        assertTrue(url.contains("lockdown=1"))
        assertTrue(url.contains("secure_browser=1"))
        assertTrue(url.contains("code=M10G11EL-AP26"))
    }

    @Test
    fun ed25519IdentityPersistsAndSignatureVerifies() {
        val identity = DeviceIdentity(context, policy())
        val pem = identity.publicKeyPem()
        val body = pem
            .replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "")
            .replace(Regex("\\s"), "")
        val der = Base64.getDecoder().decode(body)
        val publicKey = KeyFactory.getInstance("Ed25519", BouncyCastleProvider()).generatePublic(X509EncodedKeySpec(der))
        val message = org.json.JSONArray().apply {
            put("EVALORA-LOCKDOWN-ATTESTATION-V2")
            put("challenge-1")
            put("nonce-1")
            put("2026-12-27T12:00:00.000Z")
            put("M10G11EL-AP26")
            put("a".repeat(64))
            put("candidate-session")
            put("android")
            put(policy().currentVersion)
        }.toString()
        val signature = identity.sign(message)
        val sigBytes = Base64.getUrlDecoder().decode(signature)
        val verifier = Signature.getInstance("Ed25519", BouncyCastleProvider())
        verifier.initVerify(publicKey)
        verifier.update(message.toByteArray(Charsets.UTF_8))
        assertTrue(verifier.verify(sigBytes))
        // Re-reading the same identity must return the exact same key (fail-closed, never rotate).
        assertEquals(pem, DeviceIdentity(context, policy()).publicKeyPem())
    }

    @Test
    fun nativeAttestationReachesProductionChallengeAndSignsForAndroid() {
        val p = policy()
        val identity = DeviceIdentity(context, p)
        val candidate = JSONObject()
            .put("first_name", "EVALORA")
            .put("last_name", "ANDROID-E2E")
            .put("guest_key", "evalora-android-e2e-20261228")
        candidate.put("candidate_binding", identity.candidateBinding(candidate))
        val proof = identity.createAttestation("IB-MYP-PREMIUM-DEMO", candidate, LockdownPolicy.DEFAULT_HOST)
        assertEquals("android", proof.getString("platform"))
        assertEquals(p.currentVersion, proof.getString("app_version"))
        assertTrue(proof.getString("signature").matches(Regex("^[A-Za-z0-9_-]{40,100}$")))
        // The returned proof is verified offline against the same public key the
        // challenge endpoint received — a ready bridge alone is never proof.
        val body = identity.publicKeyPem()
            .replace("-----BEGIN PUBLIC KEY-----", "")
            .replace("-----END PUBLIC KEY-----", "")
            .replace(Regex("\\s"), "")
        val publicKey = KeyFactory.getInstance("Ed25519", BouncyCastleProvider())
            .generatePublic(X509EncodedKeySpec(Base64.getDecoder().decode(body)))
        val verifier = Signature.getInstance("Ed25519", BouncyCastleProvider())
        verifier.initVerify(publicKey)
        verifier.update(identity.challengeMessage(proof).toByteArray(Charsets.UTF_8))
        assertTrue(verifier.verify(Base64.getUrlDecoder().decode(proof.getString("signature"))))
    }

    @Test
    fun nativeSignsWebViewSuppliedChallengeAndRefusesMismatchedContext() {
        val p = policy()
        val identity = DeviceIdentity(context, p)
        val candidate = JSONObject()
            .put("first_name", "EVALORA")
            .put("last_name", "ANDROID-E2E")
            .put("guest_key", "evalora-android-webview-challenge")
        candidate.put("candidate_binding", identity.candidateBinding(candidate))
        val challenge = JSONObject()
            .put("challenge_id", "22222222-2222-4222-8222-222222222222")
            .put("nonce", "offline-webview-challenge-nonce")
            .put("expires_at", "2027-01-01T00:00:00.000Z")
            .put("exam_code", "IB-MYP-PREMIUM-DEMO")
            .put("candidate_binding", candidate.getString("candidate_binding"))
            .put("session_id", "evalora-android-webview-challenge")
            .put("platform", "android")
            .put("app_version", p.currentVersion)
        val proof = identity.createAttestation("IB-MYP-PREMIUM-DEMO", candidate, "https://evalora.invalid", challenge)
        assertEquals("android", proof.getString("platform"))
        assertTrue(proof.getString("signature").matches(Regex("^[A-Za-z0-9_-]{40,100}$")))
        val badPlatform = JSONObject(challenge.toString()).put("platform", "win32")
        assertThrows(DeviceIdentity.AttestationStep::class.java) {
            identity.createAttestation("IB-MYP-PREMIUM-DEMO", candidate, "https://evalora.invalid", badPlatform)
        }
        val badBinding = JSONObject(challenge.toString()).put("candidate_binding", "f".repeat(64))
        assertThrows(DeviceIdentity.AttestationStep::class.java) {
            identity.createAttestation("IB-MYP-PREMIUM-DEMO", candidate, "https://evalora.invalid", badBinding)
        }
    }

    private fun eval(view: WebView, script: String): String {
        val out = AtomicReference("")
        val latch = CountDownLatch(1)
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            view.evaluateJavascript(script) { value ->
                out.set(value ?: "")
                latch.countDown()
            }
        }
        latch.await(15, TimeUnit.SECONDS)
        return out.get()
    }

    private fun waitUntil(label: String, timeoutMs: Long, predicate: () -> Boolean) {
        val deadline = System.currentTimeMillis() + timeoutMs
        while (System.currentTimeMillis() < deadline) {
            if (predicate()) return
            Thread.sleep(750)
        }
        throw AssertionError("Timed out after ${timeoutMs}ms waiting for: $label")
    }

    /**
     * Real admission E2E inside an emulator WebView wired with the exact same
     * NativeBridge, DeviceIdentity and policy as the shipping APK: candidate
     * form -> native challenge signature -> /api/exam/link-access -> first
     * question. A bridge that is merely "ready" never passes this test.
     */
    @Test
    fun realAdmissionThroughNativeBridgeReachesFirstQuestion() {
        val p = policy()
        val identity = DeviceIdentity(context, p)
        val outbox = SecurityOutbox(context, p) { }
        val webViewRef = java.util.concurrent.atomic.AtomicReference<WebView?>(null)
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            val view = WebView(context)
            view.settings.javaScriptEnabled = true
            view.settings.domStorageEnabled = true
            val bridge = NativeBridge({ webViewRef.get() }, p, identity, outbox,
                { LockdownPolicy.DEFAULT_HOST }, { JSONObject() })
            webViewRef.set(view)
            view.addJavascriptInterface(bridge, "__EVALORA_NATIVE__")
            view.webViewClient = object : android.webkit.WebViewClient() {
                override fun onPageFinished(v: WebView?, url: String?) {
                    v?.evaluateJavascript(bridge.injectionScript(), null)
                }
            }
            view.loadUrl("${LockdownPolicy.DEFAULT_HOST}/exam/join/" +
                "a1000000-0000-4000-8000-00000000f001?code=IB-MYP-PREMIUM-DEMO&lockdown=1&secure_browser=1")
        }
        val view = webViewRef.get()!!
        waitUntil("bridge injection on join page", 60_000) {
            eval(view, "String(Boolean(window.__EVALORA_SECURE_LOCKDOWN__ && window.__EVALORA_SECURE_LOCKDOWN__.getAttestation))") == "\"true\""
        }

        val admissionScript = """
(async function(){
  var stage = "init";
  var setStage = function(s){ stage = s; window.__E2E_STAGE__ = s; };
  var withTimeout = function(p, ms, label){
    return new Promise(function(resolve, reject){
      var t = setTimeout(function(){ reject(new Error("timeout on " + label + " after " + ms + "ms")); }, ms);
      p.then(function(v){ clearTimeout(t); resolve(v); }, function(e){ clearTimeout(t); reject(e); });
    });
  };
  try {
    setStage("bridge_lookup");
    var api = window.__EVALORA_SECURE_LOCKDOWN__;
    var code = "IB-MYP-PREMIUM-DEMO";
    var norm = function(v){ return typeof v === "string" ? v.normalize("NFKC").trim().replace(/\s+/g," ").toLowerCase() : ""; };
    var ctx = { first_name:"EVALORA", last_name:"ANDROID-E2E",
      class_id:"0a400000-0000-4000-8000-000000000100",
      guest_key:"evalora-emulator-e2e-" + Date.now(), identity:{} };
    var canonical = JSON.stringify(["EVALORA-CANDIDATE-V2", norm(ctx.first_name), norm(ctx.last_name),
      norm(ctx.class_id), "", norm(ctx.guest_key), "", {}]);
    setStage("sha256_binding");
    var digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
    var binding = Array.from(new Uint8Array(digest)).map(function(b){ return b.toString(16).padStart(2,"0"); }).join("");
    setStage("getIdentity");
    var id = await withTimeout(api.getIdentity(), 15000, "getIdentity");
    var proof;
    try {
      setStage("getAttestation_native");
      proof = await withTimeout(api.getAttestation(code, Object.assign({}, ctx, {candidate_binding:binding})), 25000, "getAttestation(native)");
    } catch (nativeErr) {
      setStage("webview_challenge_fetch");
      var r = await fetch("/api/exam/lockdown/challenge", {method:"POST",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({exam_code:code, candidate_binding:binding, session_id:ctx.guest_key,
          public_key_pem:id.public_key_pem, platform:"android", app_version:id.app_version})});
      var challenge = await r.json();
      if (!r.ok || !challenge.challenge_id) throw new Error("challenge HTTP " + r.status + " after nativeErr=" + String(nativeErr));
      setStage("getAttestation_webview_challenge");
      proof = await withTimeout(api.getAttestation(code, Object.assign({}, ctx, {candidate_binding:binding}), challenge), 25000, "getAttestation(challenge)");
    }
    setStage("link_access_post");
    var res = await fetch("/api/exam/link-access", {method:"POST",
      headers:{"Content-Type":"application/json"},
      body:JSON.stringify({access_code:code, first_name:ctx.first_name, last_name:ctx.last_name,
        class_id:ctx.class_id, guest_key:ctx.guest_key,
        identity:{lockdown_attestation:proof}, consent:true})});
    var body = await res.json().catch(function(){return {};});
    setStage("done");
    window.__E2E_RESULT__ = JSON.stringify({stage:stage, status:res.status, platform:proof.platform,
      app_version:proof.app_version, signature_present:!!proof.signature,
      attempt_id:body.attempt_id, access_token:body.access_token, exam_id:body.exam_id,
      lockdown_reason:body.lockdown_reason, error:body.error});
  } catch (e) { window.__E2E_RESULT__ = JSON.stringify({stage:stage, error:String(e)}); }
})();
""".trimIndent()
        InstrumentationRegistry.getInstrumentation().runOnMainSync {
            view.evaluateJavascript(admissionScript, null)
        }
        var admissionRaw = ""
        waitUntil("native signed admission response", 60_000) {
            admissionRaw = eval(view, "window.__E2E_RESULT__ || ''")
                .removePrefix("\"")
                .removeSuffix("\"")
                .replace("\\\"", "\"")
            admissionRaw.startsWith("{")
        }
        val admission = JSONObject(admissionRaw)
        assertTrue("Admission JS error: $admissionRaw", admission.has("status"))
        assertEquals("Admission HTTP error: $admissionRaw", 200, admission.optInt("status"))
        assertEquals("android", admission.optString("platform"))
        assertEquals(p.currentVersion, admission.optString("app_version"))
        assertTrue(admission.optBoolean("signature_present"))
        assertFalse("Admission must not report missing challenge proof: ${admission.optString("lockdown_reason")}",
            admission.optString("lockdown_reason").contains("Missing native application challenge proof"))
        val attemptId = admission.optString("attempt_id")
        val accessToken = admission.optString("access_token")
        assertTrue("Real admission must create an attempt", attemptId.length > 10 && accessToken.length > 10)

        val openPaper = """
(function(){
  localStorage.setItem("evalora-attempt-" + ${JSONObject.quote(attemptId)}, JSON.stringify({
    token:${JSONObject.quote(accessToken)}, exam_id:${JSONObject.quote(admission.optString("exam_id"))},
    entry_href:"/exam/join/a1000000-0000-4000-8000-00000000f001", status:"in_progress"
  }));
  window.location.href = "/take-exam/" + ${JSONObject.quote(attemptId)} + "?lockdown=1";
  return "navigating";
})()
""".trimIndent()
        InstrumentationRegistry.getInstrumentation().runOnMainSync { view.evaluateJavascript(openPaper, null) }
        var paperText = ""
        waitUntil("first question rendered in the examination paper", 90_000) {
            paperText = eval(view, "String(window.location.pathname + '|' + (document.body ? document.body.innerText.slice(0,4000) : ''))")
            paperText.contains("/take-exam/$attemptId") &&
                (paperText.contains("Question 1", ignoreCase = true) || paperText.contains("Q1", ignoreCase = true))
        }
        assertTrue("Paper must show the first question", paperText.contains("Question 1", ignoreCase = true) || paperText.contains("Q1", ignoreCase = true))
    }

    @Test
    fun androidExitsAreReviewOnlyNeverAutoSubmit() {
        val outbox = SecurityOutbox(context, policy()) { }
        val reviewReasons = setOf("WINDOW_FOCUS_LOST", "FULLSCREEN_EXIT")
        for (kind in listOf("focus_lost", "background", "pin_exit", "fullscreen_exit")) {
            val reason = outbox.classifyAndroidExit(kind)
            assertNotNull(reason)
            assertTrue(reviewReasons.contains(reason))
            assertFalse(policy().autoSubmitReasons.contains(reason))
        }
    }

    @Test
    fun crashReportScreenDisplaysAndCopiesReport() {
        val report = "EVALORA Lockdown Android — Rapport d'erreur\nTEST-REPORT-1.0.1\njava.lang.IllegalStateException: test"
        val file = LockdownApplication.crashFile(context)
        file.writeText(report)
        try {
            val intent = Intent(context, CrashReportActivity::class.java).apply {
                putExtra(LockdownApplication.EXTRA_REPORT, report)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            val activity = InstrumentationRegistry.getInstrumentation().startActivitySync(intent)
            val label = activity.findViewById<TextView>(R.id.crash_report_text)
            val copyButton = activity.findViewById<Button>(R.id.crash_copy_button)
            assertNotNull(label)
            assertNotNull(copyButton)
            assertEquals(report, label.text.toString())
            assertEquals("Copier le rapport", copyButton.text.toString())
            InstrumentationRegistry.getInstrumentation().runOnMainSync { copyButton.performClick() }
            val clipboard = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
            assertEquals(report, clipboard.primaryClip?.getItemAt(0)?.text?.toString())
            activity.finish()
        } finally {
            File(context.filesDir, "crash-report.txt").delete()
        }
    }
}
