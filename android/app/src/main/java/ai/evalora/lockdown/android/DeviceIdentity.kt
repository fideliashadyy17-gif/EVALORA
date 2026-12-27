package ai.evalora.lockdown.android

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.bouncycastle.jce.provider.BouncyCastleProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.KeyPair
import java.security.KeyPairGenerator
import java.security.KeyStore
import java.security.Signature
import java.text.Normalizer
import java.util.Locale
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.spec.GCMParameterSpec

/**
 * Persistent Ed25519 device identity for the Android EVALORA Lockdown APK.
 *
 * The private key is wrapped with an AES-256-GCM key generated inside Android
 * Keystore, never copied into source, never rotated, and fail-closed on any
 * decryption failure (mirroring Windows DPAPI identity behaviour).
 */
class DeviceIdentity(private val context: Context, private val policy: LockdownPolicy) {

    companion object {
        private const val KEYSTORE = "AndroidKeyStore"
        private const val WRAP_ALIAS = "evalora-lockdown-ed25519-wrap-v1"
        private const val KEY_FILE = "device-key.enc"
        private const val GCM_TAG_BITS = 128
        private const val GCM_IV_BYTES = 12
        // Use our bundled BouncyCastle provider directly: Android ships its own
        // stripped-down "BC" provider without Ed25519, so registering by name is
        // unreliable on Android 14 (Samsung One UI 6.1).
        private val BC_PROVIDER = BouncyCastleProvider()

        internal fun normalize(value: Any?): String {
            if (value !is String) return ""
            return Normalizer.normalize(value, Normalizer.Form.NFKC).trim().replace(Regex("\\s+"), " ").lowercase(Locale.ROOT)
        }
    }

    @Synchronized
    fun keyPair(): KeyPair {
        val file = File(context.filesDir, KEY_FILE)
        val wrapped = if (file.isFile) file.readBytes() else null
        val wrapKey = loadOrCreateWrapKey()
        if (wrapped != null) {
            try {
                val iv = wrapped.copyOfRange(0, GCM_IV_BYTES)
                val cipher = Cipher.getInstance("AES/GCM/NoPadding")
                cipher.init(Cipher.DECRYPT_MODE, wrapKey, GCMParameterSpec(GCM_TAG_BITS, iv))
                val payload = JSONObject(String(cipher.doFinal(wrapped.copyOfRange(GCM_IV_BYTES, wrapped.size)), StandardCharsets.UTF_8))
                require(payload.getInt("v") == 1) { "Unsupported identity envelope" }
                return decodeKeyPair(
                    Base64.decode(payload.getString("priv"), Base64.NO_WRAP),
                    Base64.decode(payload.getString("pub"), Base64.NO_WRAP),
                )
            } catch (_: Exception) {
                // Fail closed: never silently rotate device identity.
                throw SecurityException("Stored Ed25519 identity could not be unwrapped. Reinstall EVALORA Lockdown with your school.")
            }
        }
        val generated = KeyPairGenerator.getInstance("Ed25519", BC_PROVIDER).generateKeyPair()
        val payload = JSONObject()
            .put("v", 1)
            .put("priv", Base64.encodeToString(generated.private.encoded, Base64.NO_WRAP))
            .put("pub", Base64.encodeToString(generated.public.encoded, Base64.NO_WRAP))
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, wrapKey)
        val iv = cipher.iv
        require(iv.size == GCM_IV_BYTES) { "Unexpected GCM IV length" }
        val encrypted = cipher.doFinal(payload.toString().toByteArray(StandardCharsets.UTF_8))
        file.writeBytes(iv + encrypted)
        return generated
    }

    private fun loadOrCreateWrapKey(): java.security.Key {
        val ks = KeyStore.getInstance(KEYSTORE).apply { load(null) }
        ks.getKey(WRAP_ALIAS, null)?.let { return it }
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            WRAP_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT,
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        gen.init(spec)
        gen.generateKey()
        return ks.getKey(WRAP_ALIAS, null) ?: throw SecurityException("Android Keystore could not create the identity wrap key.")
    }

    private fun decodeKeyPair(pkcs8: ByteArray, spki: ByteArray): KeyPair {
        val factory = java.security.KeyFactory.getInstance("Ed25519", BC_PROVIDER)
        val privateKey = factory.generatePrivate(java.security.spec.PKCS8EncodedKeySpec(pkcs8))
        val publicKey = factory.generatePublic(java.security.spec.X509EncodedKeySpec(spki))
        require(publicKey.encoded.contentEquals(spki)) { "Stored public key does not match the identity envelope" }
        return KeyPair(publicKey, privateKey)
    }

    fun publicKeyPem(): String {
        val der = Base64.encode(keyPair().public.encoded, Base64.NO_WRAP)
        val body = String(der, StandardCharsets.US_ASCII).chunked(64).joinToString("\n")
        return "-----BEGIN PUBLIC KEY-----\n$body\n-----END PUBLIC KEY-----\n"
    }

    /** Canonical candidate binding: identical to desktop/src/main.js and src/lib/lockdownClient.ts. */
    fun candidateBinding(context: JSONObject): String {
        val identityObj = context.optJSONObject("identity")
        val identity = JSONObject()
        if (identityObj != null) {
            val keys = identityObj.keys().asSequence().filter { it != "lockdown_attestation" }.sorted()
            for (key in keys) identity.put(key, normalize(identityObj.opt(key)))
        }
        val canonical = JSONArray().apply {
            put(policy.candidateTag)
            put(normalize(context.opt("first_name")))
            put(normalize(context.opt("last_name")))
            put(normalize(context.opt("class_id")))
            put(normalize(context.opt("class_name")))
            put(normalize(context.opt("guest_key")))
            put(normalize(context.opt("candidate_code")))
            put(identity)
        }.toString()
        val digest = java.security.MessageDigest.getInstance("SHA-256").digest(canonical.toByteArray(StandardCharsets.UTF_8))
        return digest.joinToString("") { "%02x".format(it) }
    }

    /** Canonical signed challenge message: identical to desktop/src/main.js. */
    fun challengeMessage(challenge: JSONObject): String = JSONArray().apply {
        put(policy.messageTag)
        put(challenge.getString("challenge_id"))
        put(challenge.getString("nonce"))
        put(challenge.getString("expires_at"))
        put(challenge.getString("exam_code").trim().uppercase(Locale.ROOT))
        put(challenge.getString("candidate_binding"))
        put(challenge.getString("session_id"))
        put(challenge.getString("platform"))
        put(challenge.getString("app_version"))
    }.toString()

    fun sign(data: String): String {
        val signer = Signature.getInstance("Ed25519", BC_PROVIDER)
        signer.initSign(keyPair().private)
        signer.update(data.toByteArray(StandardCharsets.UTF_8))
        return Base64.encodeToString(signer.sign(), Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    }

    /**
     * Request a one-time server challenge and return the signed attestation
     * consumed by /api/exam/access and /api/exam/link-access.
     */
    fun createAttestation(examCode: String, context: JSONObject, origin: String): JSONObject {
        require(examCode.isNotBlank() && context.length() > 0) { "Candidate and exam context are required." }
        val sessionId = (context.optString("guest_key", "") + context.optString("candidate_code", "")).trim()
        if (sessionId.length < 4) throw IllegalArgumentException("Secure candidate session is missing. Return to the examination entry form.")
        val binding = candidateBinding(context)
        if (context.has("candidate_binding") && context.optString("candidate_binding") != binding) {
            throw IllegalStateException("Candidate context changed while Secure Browser verification was being prepared.")
        }
        val body = JSONObject().apply {
            put("exam_code", examCode.trim().uppercase(Locale.ROOT))
            put("candidate_binding", binding)
            put("session_id", sessionId)
            put("public_key_pem", publicKeyPem())
            put("platform", "android")
            put("app_version", policy.currentVersion)
        }
        val url = URL("$origin/api/exam/lockdown/challenge")
        val conn = url.openConnection() as HttpURLConnection
        conn.requestMethod = "POST"
        conn.connectTimeout = 15000
        conn.readTimeout = 15000
        conn.setRequestProperty("Content-Type", "application/json")
        conn.doOutput = true
        conn.outputStream.use { it.write(body.toString().toByteArray(StandardCharsets.UTF_8)) }
        val status = conn.responseCode
        val raw = (if (status < 400) conn.inputStream else conn.errorStream)?.bufferedReader()?.use { it.readText() } ?: ""
        if (status !in 200..299) {
            val error = runCatching { JSONObject(raw).optString("error") }.getOrNull()
            throw IllegalStateException(error ?: "Secure Browser challenge could not be obtained ($status).")
        }
        val challenge = JSONObject(raw)
        require(challenge.has("challenge_id")) { "Secure Browser challenge could not be obtained." }
        val signature = sign(challengeMessage(challenge))
        return JSONObject(challenge.toString()).put("signature", signature)
    }
}
