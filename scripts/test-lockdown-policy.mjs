import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const root = process.cwd();
const read = (p) => fs.readFileSync(path.join(root, p), "utf8");
const policy = JSON.parse(read("lockdown/policy.json"));

test("single lockdown policy defines all platforms and shared rules", () => {
  assert.equal(policy.schema_version, 1);
  assert.deepEqual(policy.attestation.platforms, ["win32", "darwin", "linux", "android"]);
  assert.equal(policy.platforms.android.application_id, "ai.evalora.lockdown.android");
  assert.equal(policy.platforms.android.distribution, "evalora_only_not_play_store");
  assert.equal(policy.platforms.ipad.supported, false);
  assert.equal(policy.interruption.restore_to_exam_on_exit, true);
  assert.equal(policy.interruption.auto_submit_on_exit_gesture, false);
  assert.equal(policy.interruption.new_sanctions, false);
  assert.deepEqual(policy.interruption.harmless_reasons, ["WINDOW_FOCUS_LOST", "FULLSCREEN_EXIT"]);
  assert.deepEqual(policy.interruption.auto_submit_reasons, [
    "WINDOW_MINIMIZED", "WINDOW_HIDDEN", "EXAM_WINDOW_INTERRUPTED",
  ]);
  assert.equal(new Set(policy.interruption.all_reasons).size,
    new Set([...policy.interruption.harmless_reasons, ...policy.interruption.auto_submit_reasons]).size);
});

test("web, Windows and Android read policy.json instead of duplicating rules", () => {
  const web = read("src/lib/lockdownPolicy.ts");
  const main = read("desktop/src/main.js");
  const monitor = read("desktop/src/securityMonitor.js");
  const androidPolicy = read("android/app/src/main/java/ai/evalora/lockdown/android/LockdownPolicy.kt");
  const androidGradle = read("android/app/build.gradle.kts");
  const windowsBuilder = read("desktop/package.json");
  assert.match(web, /lockdown\/policy\.json/);
  assert.match(main, /require\("\.\/policy"\)/);
  assert.match(monitor, /require\("\.\/policy"\)/);
  assert.match(androidPolicy, /lockdown_policy\.json/);
  assert.match(androidGradle, /lockdown\/policy\.json/);
  assert.match(windowsBuilder, /extraResources/);
  // No duplicated hardcoded reason lists in the clients.
  assert.doesNotMatch(monitor, /const AUTO_SUBMIT_REASONS = new Set\(\[/);
  assert.doesNotMatch(androidPolicy, /val harmlessReasons = setOf\(/);
});

test("attestation and interruption routes use the policy allow-lists", () => {
  const att = read("src/lib/lockdownAttestation.ts");
  const challenge = read("src/app/api/exam/lockdown/challenge/route.ts");
  const server = read("src/lib/examSecurityServer.ts");
  const examSec = read("src/lib/examSecurity.ts");
  assert.match(att, /LOCKDOWN_POLICY\.attestation\.platforms/);
  assert.match(challenge, /z\.enum\(LOCKDOWN_POLICY\.attestation\.platforms/);
  assert.match(server, /LOCKDOWN_POLICY\.interruption\.harmless_reasons/);
  assert.match(server, /LOCKDOWN_POLICY\.interruption\.auto_submit_reasons/);
  assert.match(examSec, /LOCKDOWN_POLICY\.interruption\.all_reasons/);
});

test("adaptive download endpoints and iPad unsupported message exist", () => {
  assert.ok(fs.existsSync(path.join(root, "src/app/api/lockdown/android/download/route.ts")));
  assert.ok(fs.existsSync(path.join(root, "src/app/api/lockdown/android/version/route.ts")));
  assert.ok(fs.existsSync(path.join(root, "src/app/api/lockdown/version/route.ts")));
  assert.ok(fs.existsSync(path.join(root, "src/app/guide-installation-android/page.tsx")));
  const client = read("src/app/download/secure-browser/DownloadClient.tsx");
  assert.match(client, /detectLockdownPlatform/);
  assert.match(client, /LOCKDOWN_POLICY\.platforms\.ipad\.message/);
  assert.match(client, /LOCKDOWN_POLICY\.platforms\.android\.apk_download_path/);
});

test("signing keystore is referenced only through GitHub secrets", () => {
  const workflow = read(".github/workflows/android-lockdown.yml");
  assert.match(workflow, /secrets\.ANDROID_KEYSTORE_BASE64/);
  assert.match(workflow, /secrets\.ANDROID_KEYSTORE_PASSWORD/);
  assert.match(workflow, /secrets\.ANDROID_KEY_ALIAS/);
  assert.match(workflow, /secrets\.ANDROID_KEY_PASSWORD/);
  assert.match(workflow, /\$APKSIGNER.*verify/);
  assert.match(workflow, /sha256sum/);
  for (const dir of ["android", "desktop", "src"]) {
    const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]);
    for (const file of walk(path.join(root, dir))) {
      if (/\.(jks|keystore|p12|pem|key)$/i.test(file)) {
        assert.fail(`Unexpected signing key material in source: ${file}`);
      }
    }
  }
});
