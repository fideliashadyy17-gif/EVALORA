import "../scripts/_harness-modules.mjs";
// Regression checks for the Android Lockdown admission fix, device-check
// visibility, and the invariant that ordinary browsers stay refused.
import assert from "node:assert/strict";
import fs from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";
import test from "node:test";

const read = (p) => fs.readFileSync(path.join(process.cwd(), p), "utf8");
const policy = JSON.parse(read("lockdown/policy.json"));

function compile(src, name, stubs = {}) {
  const file = path.resolve(name);
  const m = new Module(file);
  const old = Module._load;
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  Module._load = function (id, parent) {
    if (parent?.filename === file && id in stubs) return stubs[id];
    return old.apply(this, arguments);
  };
  try {
    m._compile(ts.transpileModule(read(src), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, resolveJsonModule: true, esModuleInterop: true },
    }).outputText, file);
    return m.exports;
  } finally {
    Module._load = old;
  }
}

const proctoring = compile("src/lib/proctoringConfig.ts", "scripts/__lockdown_proctoring.cjs", {
  "server-only": {},
  "@/lib/config/service": { getProctoringConfig: async () => ({}) },
  "@/lib/integrity": { DEFAULT_INTEGRITY_POLICY: { warnAfter: 3, reviewAfter: 5 } },
  "@/lib/modules": { moduleEnabled: () => true },
  "@/lib/entitlements": { getEntitlement: async () => null },
  "@/lib/supabase/server": { createAdminClient: () => ({}) },
});
const lockdownPolicy = compile("src/lib/lockdownPolicy.ts", "scripts/__lockdown_policy_module.cjs", {
  "../../lockdown/policy.json": policy,
});

test("single policy declares the Android platform and signed APK version", () => {
  assert.equal(policy.schema_version, 1);
  assert.ok(policy.attestation.platforms.includes("android"));
  assert.equal(policy.platforms.android.current_version, "1.0.3");  // released v1.0.3 (production /version)
  assert.equal(policy.platforms.android.min_version, "1.0.1");
  assert.equal(policy.platforms.android.application_id, "ai.evalora.lockdown.android");
  assert.equal(lockdownPolicy.compareLockdownVersions("1.0.2", "1.0.1"), 1);
});

test("Android WebView injects the attestation bridge after load, not only at page start", () => {
  const main = read("android/app/src/main/java/ai/evalora/lockdown/android/MainActivity.kt");
  assert.match(main, /override fun onPageFinished/);
  assert.match(main, /injectBridge\(view\)/);
  assert.match(main, /bridge_ready=\$ready/);
  assert.match(main, /addJavascriptInterface\(bridge, "__EVALORA_NATIVE__"\)/);
  const bridge = read("android/app/src/main/java/ai/evalora/lockdown/android/NativeBridge.kt");
  assert.match(bridge, /"getAttestation"/);
  assert.match(bridge, /__EVALORA_SECURE_LOCKDOWN__/);
  assert.equal((bridge.match(/if \(window\.__EVALORA_SECURE_LOCKDOWN__\) return/g) ?? []).length, 1);
  const client = read("src/lib/lockdownClient.ts");
  assert.ok(client.includes("__EVALORA_SECURE_LOCKDOWN__"));
  assert.ok(client.includes("getAttestation"));
  const acceptance = read("scripts/android-emulator-acceptance.sh");
  assert.ok(acceptance.includes("bridge_ready=true"));
});

test("web, desktop and Android share the same attestation tags and candidate binding shape", () => {
  const web = read("src/lib/lockdownAttestation.ts");
  const desktop = read("desktop/src/main.js");
  const android = read("android/app/src/main/java/ai/evalora/lockdown/android/DeviceIdentity.kt");
  assert.ok(web.includes(`LOCKDOWN_POLICY.attestation.candidate_tag`));
  assert.ok(web.includes(`LOCKDOWN_POLICY.attestation.message_tag`));
  assert.ok(desktop.includes(policy.attestation.candidate_tag));
  assert.ok(desktop.includes(policy.attestation.message_tag));
  assert.ok(android.includes("policy.candidateTag"));
  assert.ok(android.includes("policy.messageTag"));
  assert.ok(android.includes('put("platform", "android")'));
});

test("device checks show only controls enabled for the exam", () => {
  const cfg = {
    ...proctoring.PROCTORING_FALLBACKS,
    requireCameraCheck: true,
    requireMicrophoneCheck: false,
    requireBrowserCheck: true,
  };
  // Lockdown-only exam: proctoring off => no Camera control.
  const lockdownOnly = proctoring.deviceChecksForExam(cfg, { proctoring: false, lockdown: { enabled: true, require_app: true } });
  assert.deepEqual(lockdownOnly, { camera: false, microphone: false, browser: true });
  // Exam with explicit camera switch off.
  assert.equal(proctoring.deviceChecksForExam(cfg, { proctoring: { camera: false } }).camera, false);
  // Proctoring-enabled exam keeps the organization's camera check.
  assert.equal(proctoring.deviceChecksForExam(cfg, { proctoring: true }).camera, true);
  assert.deepEqual(proctoring.deviceCheckRequirements(cfg, { proctoring: false }).summary, ["Browser, screen and device details"]);
});

test("admission still requires a server-verified native signature (ordinary browsers refused)", () => {
  const route = read("src/app/api/exam/link-access/route.ts");
  const attestation = read("src/lib/lockdownAttestation.ts");
  assert.match(route, /if \(lockdown\.enabled && lockdown\.require_app\)/);
  assert.match(route, /verifyAndConsumeLockdownChallenge/);
  assert.match(attestation, /cryptoVerify\(null,/);
  assert.match(attestation, /createPublicKey\(challenge\.public_key_pem\)/);
  assert.match(attestation, /consumed_at/);
  // No browser flag or User-Agent can stand in for the attestation body.
  assert.ok(!route.includes("user_agent_lockdown_bypass"));
});
