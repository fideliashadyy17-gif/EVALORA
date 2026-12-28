/**
 * End-to-end proof-chain verification for the Android Secure Exam Browser
 * attestation (no DB required): web page -> native bridge -> server challenge
 * -> native Ed25519 signature -> server verification/consumption, plus exact
 * step diagnostics and negative security cases.
 *
 *   node scripts/test-android-attestation-flow.mjs
 */
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign, verify } from "node:crypto";
import { readFileSync } from "node:fs";
import { installTypeScriptLoader } from "./_harness-modules.mjs";

await installTypeScriptLoader();
const client = await import("../src/lib/lockdownClient.ts");
const att = await import("../src/lib/lockdownAttestation.ts");
const policy = (await import("../src/lib/lockdownPolicy.ts")).LOCKDOWN_POLICY;

let checks = 0;
function ok(name, condition, detail = "") {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? `\n  ${detail}` : ""}`);
  checks += 1;
  console.log(`  ✓ ${name}`);
}

const APP_VERSION = policy.platforms.android.current_version;
const EXAM_CODE = "IB-MYP-PREMIUM-DEMO";
const CANDIDATE = {
  first_name: "Sumoni",
  last_name: "Biao",
  class_id: "11111111-1111-4111-8111-111111111111",
  guest_key: "e2e-android-proof-chain",
  identity: { student_code: "E2E-42" },
};
const SESSION_ID = CANDIDATE.guest_key;
const BINDING = att.lockdownCandidateBinding(CANDIDATE);
const KEYS = generateKeyPairSync("ed25519");
const PUBLIC_PEM = KEYS.publicKey.export({ type: "spki", format: "pem" }).toString();
const NONCE = "Zx9Qn_4candidate-one-time-nonce-value-0123456789abcdef";
const EXPIRES_AT = new Date(Date.now() + 90_000).toISOString();
const CHALLENGE_ID = "6a2b8e9c-1111-4222-8333-444455556666";

function serverChallengeRow(overrides = {}) {
  return {
    id: CHALLENGE_ID,
    exam_id: "a1000000-0000-4000-8000-00000000e001",
    exam_code: EXAM_CODE,
    candidate_binding: BINDING,
    session_id_hash: createHash("sha256").update(SESSION_ID).digest("hex"),
    nonce: NONCE,
    public_key_pem: PUBLIC_PEM,
    platform: "android",
    app_version: APP_VERSION,
    expires_at: EXPIRES_AT,
    consumed_at: null,
    ...overrides,
  };
}
const ISSUED_CHALLENGE = {
  challenge_id: CHALLENGE_ID,
  nonce: NONCE,
  expires_at: EXPIRES_AT,
  exam_code: EXAM_CODE,
  candidate_binding: BINDING,
  session_id: SESSION_ID,
  platform: "android",
  app_version: APP_VERSION,
};
function signChallenge(challenge) {
  return sign(null, Buffer.from(att.lockdownChallengeMessage(challenge), "utf8"), KEYS.privateKey).toString("base64url");
}

function adminStub(row = serverChallengeRow()) {
  let current = { ...row };
  return {
    get row() { return current; },
    from(table) {
      assert.equal(table, "exam_lockdown_challenges");
      return {
        select() { return { eq() { return { eq() { return { maybeSingle: async () => ({ data: { ...current }, error: null }) }; } }; } }; },
        update(values) {
          const selectAfterUpdate = async () => {
            if (current.consumed_at) return { data: null, error: null };
            current = { ...current, ...values };
            return { data: { id: current.id }, error: null };
          };
          return {
            eq: () => ({
              is: () => ({
                gt: () => ({ select: () => ({ maybeSingle: selectAfterUpdate }) }),
              }),
            }),
          };
        },
      };
    },
  };
}

const EXPECTED = {
  examId: "a1000000-0000-4000-8000-00000000e001",
  examCode: EXAM_CODE,
  candidateContext: CANDIDATE,
  minVersion: "1.0.0",
};

function installBridge(behavior) {
  globalThis.window = {
    __EVALORA_SECURE_LOCKDOWN__: {
      appVersion: APP_VERSION,
      platform: "android",
      getIdentity: behavior.getIdentity ?? (async () => ({
        platform: "android", app_version: APP_VERSION, public_key_pem: PUBLIC_PEM,
      })),
      getAttestation: behavior.getAttestation,
    },
  };
  globalThis.fetch = behavior.fetch ?? (async () => { throw new Error("unexpected fetch"); });
}

// 1. Contract parity between the Android WebView injection script and web code.
{
  const bridge = readFileSync("android/app/src/main/java/ai/evalora/lockdown/android/NativeBridge.kt", "utf8");
  ok("Android bridge exposes appVersion and platform",
    /appVersion: \$\{JSONObject\.quote\(policy\.currentVersion\)\}/.test(bridge) && /platform: 'android'/.test(bridge));
  ok("Android bridge exposes getIdentity (public key only, no private material)",
    /getIdentity: function\(\) \{ return invoke\('getIdentity', \[\]\); \}/.test(bridge) &&
    !/private_key|privatePem/.test(bridge));
  ok("Android getAttestation accepts optional WebView-supplied challenge",
    /getAttestation: function\(code, ctx, challenge\) \{ return invoke\('getAttestation', challenge \? \[code, ctx, challenge\] : \[code, ctx\]\); \}/.test(bridge));
  ok("Android native dispatch handles getIdentity and both getAttestation arities",
    /"getIdentity" ->/.test(bridge) && /args\.length\(\) > 2 && !args\.isNull\(2\)/.test(bridge));
  const wf = readFileSync(".github/workflows/android-lockdown.yml", "utf8");
  ok(`Android workflow and policy agree on ${APP_VERSION}`,
    wf.includes(`POLICY_VERSION: "${APP_VERSION}"`) && policy.platforms.android.current_version === APP_VERSION);
  const clientSrc = readFileSync("src/lib/lockdownClient.ts", "utf8");
  ok("Web client awaits the native promise before posting the proof",
    /await (withBridgeTimeout\()?api\.getAttestation\(/.test(clientSrc) && /isProofShape\(proof\)/.test(clientSrc));
}

// 2. Native HTTP path (as on the Android emulator): no WebView fetch needed.
{
  let nativeCalls = 0;
  installBridge({
    getAttestation: async (code, ctx) => {
      nativeCalls += 1;
      assert.equal(code, EXAM_CODE);
      assert.equal(ctx.candidate_binding, BINDING);
      return { ...ISSUED_CHALLENGE, signature: signChallenge(ISSUED_CHALLENGE) };
    },
  });
  const collected = await client.collectLockdownAttestation(EXAM_CODE, CANDIDATE);
  ok("native-HTTP flow returns a complete signed proof", client.isSecureBrowserEnvironment() && !!collected.proof.signature);
  ok("native-HTTP flow does not need a WebView challenge fetch", nativeCalls === 1);
  ok("native-HTTP proof verifies against the public key",
    verify(null, Buffer.from(att.lockdownChallengeMessage(collected.proof), "utf8"), KEYS.publicKey, Buffer.from(collected.proof.signature, "base64url")));
  const result = await att.verifyAndConsumeLockdownChallenge(adminStub(), collected.proof, EXPECTED);
  ok("server verifies and consumes the Android proof", result.verified === true && result.platform === "android" && result.app_version === APP_VERSION);
}

// 3. Real-phone transport failure: native HttpURLConnection fails (e.g. TLS /
//    private DNS / VPN), WebView fetches the same server challenge and native
//    signs it. No trust anchor is added and the server still verifies.
{
  let webviewFetches = 0;
  let nativeSignCalls = 0;
  installBridge({
    getAttestation: async (code, ctx, challenge) => {
      assert.equal(code, EXAM_CODE);
      assert.equal(ctx.candidate_binding, BINDING);
      if (!challenge) {
        throw new Error('[step 2/3 challenge] network request failed (SSLHandshakeException): [redacted]');
      }
      nativeSignCalls += 1;
      assert.equal(challenge.nonce, NONCE);
      assert.equal(challenge.platform, "android");
      assert.equal(challenge.app_version, APP_VERSION);
      assert.equal(challenge.candidate_binding, BINDING);
      return { ...challenge, signature: signChallenge(challenge) };
    },
    fetch: async (url, init) => {
      webviewFetches += 1;
      assert.equal(url, "/api/exam/lockdown/challenge");
      const body = JSON.parse(init.body);
      assert.equal(body.platform, "android");
      assert.equal(body.app_version, APP_VERSION);
      assert.equal(body.public_key_pem, PUBLIC_PEM);
      assert.equal(body.candidate_binding, BINDING);
      return { ok: true, status: 200, json: async () => ({ ...ISSUED_CHALLENGE }) };
    },
  });
  const collected = await client.collectLockdownAttestation(EXAM_CODE, CANDIDATE);
  ok("WebView-challenge fallback produces a signed proof", webviewFetches === 1 && nativeSignCalls === 1 && Boolean(collected.proof.signature));
  ok("fallback step names the native signature stage and app version",
    collected.step.includes("step 4/4") && collected.appVersion === APP_VERSION);
  const verified = await att.verifyAndConsumeLockdownChallenge(adminStub(), collected.proof, EXPECTED);
  ok("server accepts the fallback proof with unchanged verification", verified.verified === true);
}

// 4. Exact step diagnostics without secrets.
{
  installBridge({ getAttestation: undefined, getIdentity: undefined });
  await assert.rejects(
    () => client.collectLockdownAttestation(EXAM_CODE, CANDIDATE),
    (error) => error.step === "step 1/4 native bridge" && error.message.includes(`app v${APP_VERSION}`),
  );
  ok("missing bridge reports step 1/4 and app version", true);

  installBridge({
    getIdentity: async () => { throw new Error("Stored Ed25519 identity could not be unwrapped."); },
    getAttestation: async () => ({ ...ISSUED_CHALLENGE, signature: signChallenge(ISSUED_CHALLENGE) }),
  });
  await assert.rejects(
    () => client.collectLockdownAttestation(EXAM_CODE, CANDIDATE),
    (error) => error.step === "step 2/4 native identity" && error.message.includes("app v" + APP_VERSION),
  );
  ok("identity failure reports step 2/4 without retrying via WebView", true);

  installBridge({
    getIdentity: async () => ({ platform: "android", app_version: APP_VERSION, public_key_pem: PUBLIC_PEM }),
    getAttestation: async () => { throw new Error("[step 3/3 native signature] could not sign challenge: [redacted]"); },
  });
  await assert.rejects(
    () => client.collectLockdownAttestation(EXAM_CODE, CANDIDATE),
    (error) => error.step === "step 4/4 native signature" && error.message.includes(`app v${APP_VERSION}`),
  );
  ok("signature failure reports step 4/4 and app version", true);

  const collector = client.sanitizeAttestationDetail(`-----BEGIN PUBLIC KEY-----\n${PUBLIC_PEM}\nnonce=${NONCE} sig=${"A".repeat(90)}`);
  ok("diagnostics never contain PEM, nonce or signature material",
    !collector.includes("BEGIN PUBLIC KEY") && !collector.includes(NONCE) && !collector.includes("A".repeat(40)) && collector.includes("[redacted]"));
}

// 5. Server security is unchanged: tampered, wrong-platform, stale or reused
//    proofs are rejected even when the native bridge produced them.
{
  const proof = { ...ISSUED_CHALLENGE, signature: signChallenge(ISSUED_CHALLENGE) };
  const cases = [
    ["tampered candidate binding", { ...proof, candidate_binding: "f".repeat(64) }],
    ["tampered session", { ...proof, session_id: "another-session" }],
    ["wrong platform", { ...proof, platform: "win32" }, serverChallengeRow({ platform: "win32" })],
    ["outdated app version", { ...proof, app_version: "0.9.9" }, serverChallengeRow({ app_version: "0.9.9" })],
    ["tampered signature", { ...proof, signature: "B".repeat(86) }],
    ["missing proof", null],
  ];
  for (const [name, input, row] of cases) {
    const result = await att.verifyAndConsumeLockdownChallenge(adminStub(row), input, EXPECTED);
    ok(`server rejects ${name}`, result.verified === false);
  }
  const admin = adminStub();
  const first = await att.verifyAndConsumeLockdownChallenge(admin, proof, EXPECTED);
  const replay = await att.verifyAndConsumeLockdownChallenge(admin, proof, EXPECTED);
  ok("one-time challenge cannot be consumed twice", first.verified === true && replay.verified === false);
}

console.log(`\n${checks} Android attestation chain checks passed.`);
