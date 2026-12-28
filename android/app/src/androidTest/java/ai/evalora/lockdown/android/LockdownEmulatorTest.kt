package ai.evalora.lockdown.android

import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Button
import android.widget.TextView
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import org.json.JSONObject
import java.io.File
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
