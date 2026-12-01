// ══════════════════════════════════════════════════════════════════════
// Integration status tells the truth about this deployment.
//
// The failure mode: a status page that lists six integrations as available and
// three of them need a key nobody has. An operator then promises a school email
// delivery that does not exist. Every check here pins a claim to the environment
// that must produce it.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { integrationStatus } = await import("../src/lib/integrationStatus.ts");

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};
const byKey = (list) => Object.fromEntries(list.map((i) => [i.key, i]));

// ── 1. AN EMPTY ENVIRONMENT CLAIMS NOTHING EXTERNAL ──────────────────────
{
  const status = byKey(integrationStatus({}));
  for (const key of ["email_delivery", "ai_phrasing", "ai_marking", "live_proctoring", "sso"]) {
    eq(status[key].state, "absent", `${key} must not claim to be available without configuration`);
    check(status[key].detail.length > 30, `${key} says what is missing and what that means`);
  }
  eq(status.in_app_notifications.state, "built_in", "in-app notifications genuinely need no provider");
}

// ── 2. NOTHING IS ABSENT AND SILENT ──────────────────────────────────────
{
  const status = integrationStatus({});
  for (const integration of status) {
    check(integration.detail.trim().length > 0, `${integration.key} always explains itself, present or not`);
  }
  check(
    status.some((i) => /no email provider/i.test(i.detail) && /reports that instead/i.test(i.detail)),
    "and the email absence says the platform reports the shortfall rather than pretending it sent",
  );
}

// ── 3. CONFIGURING A PROVIDER CHANGES EXACTLY ONE ANSWER ─────────────────
{
  const before = byKey(integrationStatus({}));
  const after = byKey(integrationStatus({ AI_MARKING_PROVIDER: "openai", AI_MARKING_API_KEY: "k" }));
  eq(after.ai_phrasing.state, "configured", "a configured model is reported as configured");
  check(after.ai_phrasing.detail.includes("openai"), "and names the provider, so an operator can verify it");
  check(/labelled/i.test(after.ai_phrasing.detail), "and repeats that generated wording is labelled");
  eq(after.live_proctoring.state, before.live_proctoring.state, "which does not turn on live proctoring");
  eq(after.sso.state, before.sso.state, "nor SSO");
}

// ── 4. LIVEKIT NEEDS ALL THREE VALUES, NOT ONE ───────────────────────────
{
  eq(byKey(integrationStatus({ LIVEKIT_API_KEY: "k" })).live_proctoring.state, "absent", "a key alone is not a deployment");
  eq(
    byKey(integrationStatus({ LIVEKIT_API_KEY: "k", LIVEKIT_API_SECRET: "s" })).live_proctoring.state,
    "absent",
    "key and secret without a URL is still not usable",
  );
  eq(
    byKey(integrationStatus({ LIVEKIT_API_KEY: "k", LIVEKIT_API_SECRET: "s", NEXT_PUBLIC_LIVEKIT_URL: "wss://x" }))
      .live_proctoring.state,
    "configured",
    "all three together is a working integration",
  );
}

// ── 5. SSO LISTS ONLY WHAT IS ACTUALLY CONFIGURED ────────────────────────
{
  const none = byKey(integrationStatus({}));
  check(/no sso provider is configured/i.test(none.sso.detail), "with no credentials, no provider is advertised");
  // The real flags, read from src/lib/sso.ts: a provider is offered only when
  // the deployment flag is truthy and its client id is non-blank.
  // The documented rule in src/lib/sso.ts: the client id is an OPTIONAL mirror,
  // and it disables the provider only when it is present-but-blank. An absent
  // mirror is not a misconfiguration.
  eq(
    byKey(integrationStatus({ NEXT_PUBLIC_GOOGLE_SSO_ENABLED: "true" })).sso.state,
    "configured",
    "the flag alone is enough; the client id mirror is optional",
  );
  eq(
    byKey(
      integrationStatus({ NEXT_PUBLIC_GOOGLE_SSO_ENABLED: "true", NEXT_PUBLIC_GOOGLE_SSO_CLIENT_ID: "   " }),
    ).sso.state,
    "absent",
    "but a present-and-blank client id disables it, as documented",
  );
  const google = byKey(
    integrationStatus({ NEXT_PUBLIC_GOOGLE_SSO_ENABLED: "true", NEXT_PUBLIC_GOOGLE_SSO_CLIENT_ID: "id.apps.googleusercontent" }),
  );
  eq(google.sso.state, "configured", "a configured provider is reported");
  check(/google/i.test(google.sso.detail), "and named");
  eq(
    byKey(
      integrationStatus({ NEXT_PUBLIC_GOOGLE_SSO_ENABLED: "false", NEXT_PUBLIC_GOOGLE_SSO_CLIENT_ID: "id" }),
    ).sso.state,
    "absent",
    "and switching the flag off removes it from the list, so a stale id cannot advertise a dead button",
  );
}

// ── 6. NO ENTRY SELLS ANYTHING ───────────────────────────────────────────
{
  const status = integrationStatus({});
  const text = status.map((i) => `${i.label} ${i.detail}`).join(" ").toLowerCase();
  for (const word of ["upgrade", "purchase", "subscribe", "trial", "pricing", "pay"]) {
    check(!text.includes(word), `no integration status entry advertises "${word}"`);
  }
}

console.log(`\n✓ integration status — ${n} checks passed\n`);
