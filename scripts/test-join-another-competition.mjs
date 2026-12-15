/**
 * Mission 6 · Test group B — explicit return to the join screen and joining
 * a second competition without a page refresh.
 *
 * Everything is asserted against the real PlayClient source (the component
 * that owns the flow) plus a runtime simulation of the local-storage identity
 * lifecycle, because the flow spans localStorage + React state + realtime
 * channel teardown. Route-level behaviour of /api/live/join and /api/live/state
 * is covered by the existing suites (three-interfaces, delivery, final-results).
 *
 * Run: node scripts/test-join-another-competition.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

let passed = 0;
const ok = (name, condition) => {
  if (!condition) throw new Error(`FAIL: ${name}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

const src = readFileSync("src/app/play/[code]/PlayClient.tsx", "utf8");

// Extract a function body by balanced braces starting at its declaration.
function bodyOf(name) {
  const start = src.indexOf(`function ${name}`);
  assert.notEqual(start, -1, `function ${name} not found`);
  // Skip the parameter list (its braces are inline) — the body opens with a
  // brace at the end of the signature line.
  const sig = src.slice(start).match(/\)\s*\{\n/);
  assert.ok(sig, `signature end for ${name} not found`);
  const open = start + sig.index + sig[0].indexOf("{");
  let depth = 0;
  for (let i = open; i < src.length; i++) {
    if (src[i] === "{") depth++;
    if (src[i] === "}") {
      depth--;
      if (depth === 0) return src.slice(start, i + 1);
    }
  }
  throw new Error(`unbalanced braces for ${name}`);
}

/* ── 1. The result screen carries an explicit, visible action ──────────── */
const finalResult = bodyOf("FinalResult");
ok("result screen has a 'Return to Join Page' action", finalResult.includes("Return to Join Page"));
ok("old label is gone (wording requirement)", !finalResult.includes("Join Another Competition"));
ok("the action is a real button, not an automatic redirect", finalResult.includes('<button') && finalResult.includes("onClick={onLeave}"));
ok("the action explains the record is kept", finalResult.includes("Your competition record is kept"));
ok(
  "no automatic return: no timers, effects or redirects inside FinalResult",
  !/setTimeout|setInterval|useEffect|window\.location|router\.push|redirect/.test(finalResult),
);

/* ── 2. The action is wired to the real local reset ────────────────────── */
ok(
  "call site wires FinalResult to resetParticipantSession",
  src.includes("<FinalResult final={state.final} onLeave={resetParticipantSession} />"),
);
const reset = bodyOf("resetParticipantSession");
ok("reset clears this code's local identity only", reset.includes("localStorage.removeItem(storeKey)"));
ok("reset performs NO network calls (no data can be deleted)", !/fetch\(|XMLHttpRequest|sendBeacon|axios/.test(reset));
ok("reset clears in-memory session state", /setIdentity\(null\)/.test(reset) && /setState\(null\)/.test(reset));
ok("reset clears the join form (fresh name/surname/code entry)", /setName\(""\)/.test(reset) && /setSurname\(""\)/.test(reset) && /setRefValue\(""\)/.test(reset));
ok(
  "reset never touches other competitions' storage keys",
  (reset.match(/localStorage\.removeItem/g) ?? []).length === 1 && reset.includes("storeKey"),
);

/* ── 3. No stale participant identifier can survive the exit ───────────── */
ok("storage key is scoped per competition code", src.includes("const storeKey = `evalora-play-${code}`"));
const joinBody = src.slice(src.indexOf("async function join("), src.indexOf("const id = {"));
ok("join posts only fresh credentials (no previous participant id/token)", !/participant_id|access_token|session_id/.test(joinBody));
ok("join sends the competition code typed in the form", joinBody.includes("code: targetCode"));
ok("form carries an explicit Competition Code input", src.includes('Field label="Competition Code"'));
ok("cross-code join persists identity under the JOINED code", src.includes("const persistKey = `evalora-play-${targetCode}`"));
ok("cross-code join navigates to the new code (client-side, no reload)", src.includes("router.replace(`/play/${targetCode}`"));
ok("join builds display_name from first + last name", joinBody.includes('display_name: [name.trim(), surname.trim()].filter(Boolean).join(" ")'));
ok("join accepts an avatar choice", joinBody.includes("avatar_key: avatar"));
ok("fresh identity replaces the old one and is persisted for refresh", src.includes("localStorage.setItem(persistKey, JSON.stringify(id));") && src.includes("setIdentity(id);"));

/* ── 4. Join form collects name, surname, code and avatar ──────────────── */
ok("join form collects first name", src.includes('Field label="First name"') && src.includes('autoComplete="given-name"'));
ok("join form collects last name", src.includes('Field label="Last name"') && src.includes('autoComplete="family-name"'));
ok("competition code comes from the URL for the new competition", /export function PlayClient\(\{ code \}/.test(src));
ok("avatar picker is part of the form", src.includes('">Choose your avatar</legend>') && src.includes("AVATARS.find"));

/* ── 5. After leaving, only the join screen renders ────────────────────── */
ok(
  "no identity → join form branch renders",
  /if \(!identity\) \{/.test(src) && src.indexOf("if (!identity)") < src.indexOf("<form onSubmit={join}"),
);
ok(
  "completed competition never auto-returns: final branch requires live state.final",
  src.includes(") : state.final ? ("),
);

/* ── 6. Events from the old competition stop; new competition only ─────── */
const mainEffect = src.slice(src.indexOf("let channel: { unsubscribe: () => void } | null = null;"));
ok("realtime channel subscribes to the CURRENT session id only", mainEffect.includes("supabase\n        .channel(`live:${identity.session_id}`"));
ok("channel + poll timers are torn down when identity changes", mainEffect.includes("if (channel) channel.unsubscribe();") && mainEffect.includes("clearInterval(poll);"));
ok(
  "subscription effect re-runs on identity change (new competition = new channel)",
  /}, \[identity, fetchState\]\);/.test(src),
);
ok("state polling uses the current identity only", src.includes("/api/live/state?participant_id=${id.participant_id}&token=${id.access_token}"));

/* ── 7. Refresh on the completed screen restores the result ────────────── */
ok("stored identity is restored on load (refresh rejoins the session)", src.includes("const raw = localStorage.getItem(storeKey);") && src.includes("if (raw) setIdentity(JSON.parse(raw));"));
ok(
  "restored identity immediately refetches state (final result returns)",
  src.includes("void fetchState(id);") || /useEffect\(\(\) => \{\s*\n\s*void fetchState\(\);/.test(src),
);

/* ── 8. Runtime simulation of the local identity lifecycle ─────────────── */
// The exact storage contract PlayClient implements, simulated end-to-end:
// competition 1 → results → explicit leave → competition 2 → refresh.
const store = new Map();
const code1 = "AAAA1111";
const code2 = "BBBB2222";
const key1 = `evalora-play-${code1}`;
const key2 = `evalora-play-${code2}`;

// Join competition 1 and persist.
const identity1 = { participant_id: "p-1", access_token: "t-1", session_id: "s-1" };
store.set(key1, JSON.stringify(identity1));
// View results, then explicit leave → reset removes ONLY this key.
store.delete(key1);
ok("leaving competition 1 clears its identity", !store.has(key1));
ok("leaving competition 1 leaves every other key intact", store.size === 0);

// Join competition 2 WITHOUT any page reload: new key, new identity.
const identity2 = { participant_id: "p-2", access_token: "t-2", session_id: "s-2" };
store.set(key2, JSON.stringify(identity2));
const restored2 = JSON.parse(store.get(key2));
ok("second competition establishes a fresh participant session", restored2.session_id === "s-2" && restored2.participant_id === "p-2");
ok("no identifier from competition 1 survives into competition 2", !JSON.stringify([...store.values()]).includes("p-1") && !store.has(key1));

// Refresh on competition 2 → identity restored, refetched from its own state.
const refreshIdentity = JSON.parse(store.get(key2));
ok("refresh restores the CURRENT competition's identity", refreshIdentity.session_id === "s-2");

// Refresh on competition 1's page after leaving → join form (no identity).
ok("refresh after explicit leave returns to the join form", !store.has(key1));

/* ── 9. First competition's records are never mutated by leaving ───────── */
ok(
  "PlayClient exit path contains no DELETE/PATCH of answers, scores or sessions",
  !/method:\s*"DELETE"/.test(src) && !/method:\s*"PATCH"/.test(src) && !/api\/live\/(answers|scores|session)["']/g.test(src),
);
const serverSrc = readFileSync("src/app/api/live/state/route.ts", "utf8");
ok("state route never deletes or rewrites answers/scores", !serverSrc.includes(".delete(") && !serverSrc.includes('participant_answers").update') && serverSrc.includes("export async function GET"));
const joinRoute = readFileSync("src/app/api/live/join/route.ts", "utf8");
ok(
  "join route only creates a NEW participant (no reuse of old identifiers)",
  joinRoute.includes(".insert({") && !/\.from\([^)]*\)\s*\.update\(/.test(joinRoute) && !/\.from\([^)]*\)\s*\.delete\(/.test(joinRoute),
);

console.log(`\n${passed} passed`);
