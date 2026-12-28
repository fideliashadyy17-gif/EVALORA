package ai.evalora.lockdown.android

import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import android.webkit.WebView
import org.json.JSONObject

/**
 * Exposes the same __EVALORA_SECURE_LOCKDOWN__ contract as desktop/src/preload.js
 * so src/lib/lockdownClient.ts, ExamAccessClient.tsx and JoinClient.tsx work
 * unmodified inside the Android WebView.
 *
 * The interface is only attached to a WebView whose navigation is strictly
 * limited to the hosts in lockdown/policy.json.
 */
class NativeBridge(
    private val webViewProvider: () -> WebView?,
    private val policy: LockdownPolicy,
    private val identity: DeviceIdentity,
    private val outbox: SecurityOutbox,
    private val originProvider: () -> String,
    private val deviceStateProvider: () -> JSONObject,
) {
    private val mainHandler = Handler(Looper.getMainLooper())

    @JavascriptInterface
    fun call(method: String, argsJson: String, callbackId: String) {
        Thread {
            var ok = true
            var payload: JSONObject
            try {
                val args = org.json.JSONArray(if (argsJson.isBlank()) "[]" else argsJson)
                payload = when (method) {
                    "getIdentity" -> JSONObject()
                        .put("platform", "android")
                        .put("app_version", policy.currentVersion)
                        .put("public_key_pem", identity.publicKeyPem())
                    "getAttestation" -> {
                        val examCode = args.getString(0)
                        val context = args.getJSONObject(1)
                        val supplied = if (args.length() > 2 && !args.isNull(2)) args.getJSONObject(2) else null
                        Log.i("EVALORA_LAUNCH", "attestation_request=$examCode transport=${if (supplied == null) "native_http" else "webview_challenge"}")
                        val proof = identity.createAttestation(examCode, context, originProvider(), supplied)
                        Log.i("EVALORA_LAUNCH", "attestation_signed=true platform=android app_version=${policy.currentVersion}")
                        proof
                    }
                    "armSecurity" -> {
                        outbox.arm(args.getString(0), args.getString(1), originProvider())
                        JSONObject().put("armed", true)
                    }
                    "disarmSecurity" -> {
                        outbox.disarm()
                        JSONObject().put("armed", false)
                    }
                    "checkIntegrity" -> deviceStateProvider()
                        .put("ok", true)
                        .put("appVersion", policy.currentVersion)
                        .put("platform", "android")
                        .put("policySchemaVersion", 1)
                    "flushSaves" -> {
                        mainHandler.post {
                            webViewProvider()?.evaluateJavascript(
                                "window.dispatchEvent(new Event('evalora:native-flush'));", null,
                            )
                        }
                        JSONObject().put("flushed", true)
                    }
                    else -> throw IllegalArgumentException("Unknown lockdown bridge method: $method")
                }
            } catch (error: Throwable) {
                ok = false
                val safeMessage = error.message ?: error.javaClass.simpleName ?: "EVALORA native bridge error"
                Log.w("EVALORA_LAUNCH", "bridge_error method=$method message=$safeMessage")
                if (method == "getAttestation" || method == "getIdentity") {
                    Log.w("EVALORA_LAUNCH", "attestation_failed_step=$safeMessage app_version=${policy.currentVersion}")
                }
                payload = JSONObject().put("message", safeMessage)
            }
            val result = payload.toString()
            mainHandler.post {
                webViewProvider()?.evaluateJavascript(
                    "window.__EVALORA_CB_RESULT__(${JSONObject.quote(callbackId)},$ok,${JSONObject.quote(result)})",
                    null,
                )
            }
        }.start()
    }

    fun dispatchSecurityEvent(event: JSONObject) {
        val payload = JSONObject.quote(event.toString())
        mainHandler.post {
            webViewProvider()?.evaluateJavascript("window.__EVALORA_DISPATCH_SECURITY_EVENT__($payload);", null)
        }
    }

    fun injectionScript(): String = """
(function(){
  if (window.__EVALORA_SECURE_LOCKDOWN__) return;
  var seq = 1, pending = {}, listeners = [];
  window.__EVALORA_CB_RESULT__ = function(id, ok, raw) {
    var p = pending[id]; delete pending[id];
    if (!p) return;
    if (p.timer) clearTimeout(p.timer);
    var value;
    try { value = JSON.parse(raw); } catch (e) { value = raw; }
    if (ok) p.resolve(value);
    else p.reject(new Error((value && value.message) || 'EVALORA native bridge error'));
  };
  function invoke(method, args, timeoutMs) {
    return new Promise(function(resolve, reject) {
      var id = 'evalora_cb_' + (seq++);
      var limit = timeoutMs || (method === 'getAttestation' ? 25000 : method === 'getIdentity' ? 15000 : 10000);
      var timer = setTimeout(function() {
        if (!pending[id]) return;
        delete pending[id];
        reject(new Error('Native bridge timeout on ' + method + ' after ' + limit + 'ms (app v' + ${JSONObject.quote(policy.currentVersion)} + ')'));
      }, limit);
      pending[id] = { resolve: resolve, reject: reject, timer: timer };
      try { window.__EVALORA_NATIVE__.call(method, JSON.stringify(args || []), id); }
      catch (e) { clearTimeout(timer); delete pending[id]; reject(e); }
    });
  }
  window.__EVALORA_DISPATCH_SECURITY_EVENT__ = function(raw) {
    var payload;
    try { payload = JSON.parse(raw); } catch (e) { return; }
    listeners.slice().forEach(function(fn) { try { fn(payload); } catch (e) {} });
  };
  window.__EVALORA_SECURE_LOCKDOWN__ = Object.freeze({
    isSecureEnvironment: true,
    appVersion: ${JSONObject.quote(policy.currentVersion)},
    platform: 'android',
    getIdentity: function() { return invoke('getIdentity', []); },
    getAttestation: function(code, ctx, challenge) { return invoke('getAttestation', challenge ? [code, ctx, challenge] : [code, ctx]); },
    armSecurity: function(attemptId, token) { return invoke('armSecurity', [attemptId, token]); },
    disarmSecurity: function() { return invoke('disarmSecurity', []); },
    onSecurityEvent: function(cb) {
      if (typeof cb !== 'function') return function() {};
      listeners.push(cb);
      return function() { listeners = listeners.filter(function(f) { return f !== cb; }); };
    },
    checkIntegrity: function() { return invoke('checkIntegrity', []); },
    flushSaves: function() { return invoke('flushSaves', []); }
  });
})();
""".trimIndent()
}
