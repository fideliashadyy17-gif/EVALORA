// test-livekit-revocation.mjs
//
// Offline unit + contract tests for post-submission LiveKit revocation
// (src/lib/security/livekitRevocation.ts) and its wiring into BOTH attempt
// closure paths (normal/deadline closure and security-forced closure).
// The real network effect (candidate disconnected + old JWT refused after an
// early submission) is exercised against production by the live proctoring
// acceptance suite; here we prove the exact server calls and failure safety.

import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { AccessToken } from "livekit-server-sdk";

const { revokeCandidateProctoringAccess, isParticipantAbsentError } = await import(
  "../src/lib/security/livekitRevocation.ts"
);

let checks = 0;
const pass = (m) => { checks += 1; console.log(`  ✓ ${m}`); };

const EXAM = "11111111-1111-4111-8111-111111111111";
const CANDIDATE = "22222222-2222-4222-8222-222222222222";
const ORG = "33333333-3333-4333-8333-333333333333";
const ROOM_ID = "44444444-4444-4444-8444-444444444444";

/** Minimal faithful fake of the two Supabase calls the helper may perform. */
function fakeAdmin({ withRoom = true } = {}) {
  const events = [];
  const roomUpdates = [];
  return {
    events,
    roomUpdates,
    from(table) {
      if (table === "proctoring_rooms") {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({ data: withRoom ? { id: ROOM_ID } : null }),
            }),
          }),
          update: (values) => {
            roomUpdates.push(values);
            return { eq: async () => ({ error: null }) };
          },
        };
      }
      if (table === "proctoring_room_events") {
        return {
          insert: async (rows) => { events.push(...rows); return { error: null }; },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  };
}

function fakeLiveKit(behaviour = {}) {
  const calls = { update: [], remove: [] };
  return {
    calls,
    async updateParticipant(room, identity, options) {
      calls.update.push({ room, identity, options });
      if (behaviour.update) return behaviour.update();
      return { identity };
    },
    async removeParticipant(room, identity, options) {
      calls.remove.push({ room, identity, options });
      if (behaviour.remove) return behaviour.remove();
    },
  };
}

const baseInput = { examId: EXAM, candidateId: CANDIDATE, organizationId: ORG, reason: "candidate", enabled: true };

// ── 1. Non-proctored exams perform zero LiveKit I/O ─────────────────────────
{
  const lk = fakeLiveKit();
  const admin = fakeAdmin();
  const res = await revokeCandidateProctoringAccess(admin, { ...baseInput, enabled: false }, { roomService: lk });
  assert.equal(res.attempted, false);
  assert.equal(lk.calls.update.length + lk.calls.remove.length, 0);
  assert.equal(admin.events.length, 0);
  pass("non-proctored examination: no LiveKit call, no event write");
}

// ── 2. Nominal revocation strips publish rights, disconnects, invalidates JWTs ─
{
  const lk = fakeLiveKit();
  const admin = fakeAdmin();
  const nowMs = 1_800_000_000_500; // mid-second on purpose
  const res = await revokeCandidateProctoringAccess(admin, baseInput, { roomService: lk, nowMs });
  assert.equal(res.attempted, true);
  assert.equal(res.publishRevoked, true);
  assert.equal(res.disconnected, true);
  assert.equal(res.tokensInvalidated, true);
  assert.equal(res.error, null);

  assert.equal(lk.calls.update.length, 1);
  const u = lk.calls.update[0];
  assert.equal(u.room, `exam-${EXAM}`);
  assert.equal(u.identity, `candidate-${CANDIDATE}`);
  assert.deepEqual(
    {
      canPublish: u.options.permission.canPublish,
      canSubscribe: u.options.permission.canSubscribe,
      canPublishData: u.options.permission.canPublishData,
      sources: u.options.permission.canPublishSources,
    },
    { canPublish: false, canSubscribe: false, canPublishData: false, sources: [] },
    "publish, subscribe and data permissions are all stripped server-side",
  );

  assert.equal(lk.calls.remove.length, 1);
  const r = lk.calls.remove[0];
  assert.equal(r.room, `exam-${EXAM}`);
  assert.equal(r.identity, `candidate-${CANDIDATE}`);
  assert.equal(typeof r.options.revokeTokenTs, "bigint");
  assert.equal(r.options.revokeTokenTs, BigInt(Math.floor(nowMs / 1000) + 1));

  assert.equal(admin.events.length, 1);
  const ev = admin.events[0];
  assert.equal(ev.room_id, ROOM_ID);
  assert.equal(ev.event, "participant_revoked");
  assert.equal(ev.candidate_id, CANDIDATE);
  assert.equal(ev.detail.tokens_invalidated, true);
  pass("nominal: publish stripped + disconnected + revokeTokenTs set + participant_revoked event persisted");
}

// ── 3. revokeTokenTs genuinely covers a REAL AccessToken minted this second ──
{
  // Mint a genuine LiveKit candidate JWT exactly as /api/livekit/token does.
  const at = new AccessToken("APIkeyTEST1234", "secretsecretsecretsecretsecretsecretsecretsecretsecret", {
    identity: `candidate-${CANDIDATE}`,
    ttl: 6 * 60 * 60,
  });
  at.addGrant({ roomJoin: true, room: `exam-${EXAM}`, canPublish: true, canSubscribe: false });
  const jwt = await at.toJwt();
  const payload = JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString("utf8"));
  assert.equal(typeof payload.nbf, "number", "LiveKit AccessToken must carry an nbf claim");
  const nowMs = Date.now();
  const lk = fakeLiveKit();
  await revokeCandidateProctoringAccess(fakeAdmin(), baseInput, { roomService: lk, nowMs });
  const revokeTokenTs = lk.calls.remove[0].options.revokeTokenTs;
  assert.ok(
    BigInt(payload.nbf) < revokeTokenTs,
    `real token nbf (${payload.nbf}) must be strictly below revokeTokenTs (${revokeTokenTs}) so it is invalidated`,
  );
  // Guard the SDK invariant itself: if a future SDK stops setting nbf, fail loudly.
  const sdkSource = readFileSync(new URL("../node_modules/livekit-server-sdk/dist/AccessToken.js", import.meta.url), "utf8");
  assert.ok(sdkSource.includes("setNotBefore("), "livekit-server-sdk must keep setting nbf on minted tokens");
  pass(`a real AccessToken minted this second (nbf=${payload.nbf}) is strictly covered by revokeTokenTs (${revokeTokenTs})`);
}

// ── 4. Candidate who already left is a success, not an error ────────────────
{
  const notFound = Object.assign(new Error("twirp error not_found: participant not found"), { status: 404 });
  const lk = fakeLiveKit({ update: () => { throw notFound; }, remove: () => { throw notFound; } });
  const res = await revokeCandidateProctoringAccess(fakeAdmin(), baseInput, { roomService: lk });
  assert.equal(res.alreadyGone, true);
  assert.equal(res.disconnected, true);
  assert.equal(res.error, null);
  assert.ok(isParticipantAbsentError(notFound));
  pass("participant already gone (404 not_found) → alreadyGone, no error surfaced");
}

// ── 5. LiveKit outage never throws and never blocks the submission ───────────
{
  const lk = fakeLiveKit({
    update: () => { throw new Error("livekit cloud 500"); },
    remove: () => { throw new Error("connection refused"); },
  });
  const admin = fakeAdmin();
  const res = await revokeCandidateProctoringAccess(admin, baseInput, { roomService: lk });
  assert.equal(res.attempted, true);
  assert.equal(res.publishRevoked, false);
  assert.equal(res.tokensInvalidated, false);
  assert.ok(res.error.includes("500"));
  assert.equal(admin.events.length, 1, "the failed revocation is still journalled for reconciliation");
  assert.ok(admin.events[0].detail.error);
  pass("provider outage: no exception thrown, failure captured and journalled");
}

// ── 6. A stalled provider is bounded by the timeout budget ──────────────────
{
  const lk = fakeLiveKit({ remove: () => new Promise(() => {}) });
  const started = Date.now();
  const res = await revokeCandidateProctoringAccess(fakeAdmin(), baseInput, { roomService: lk, timeoutMs: 40 });
  const elapsed = Date.now() - started;
  assert.ok(elapsed < 1000, `revocation must be bounded, took ${elapsed}ms`);
  assert.equal(res.publishRevoked, true);
  assert.ok(res.error?.includes("timed out"));
  pass(`stalled removeParticipant bounded by timeout (${elapsed}ms), publish still stripped`);
}

// ── 7. No persisted room → no event write, no crash ─────────────────────────
{
  const lk = fakeLiveKit();
  const admin = fakeAdmin({ withRoom: false });
  const res = await revokeCandidateProctoringAccess(admin, baseInput, { roomService: lk });
  assert.equal(res.tokensInvalidated, true);
  assert.equal(admin.events.length, 0);
  pass("no persisted proctoring room: revocation still happens, no dangling event");
}

// ── 8. Wiring: BOTH closure paths revoke, and only for proctored exams ───────
{
  const submission = readFileSync(new URL("../src/lib/examSubmission.ts", import.meta.url), "utf8");
  const security = readFileSync(new URL("../src/lib/examSecurityServer.ts", import.meta.url), "utf8");
  for (const [name, src] of [["examSubmission.ts", submission], ["examSecurityServer.ts", security]]) {
    assert.ok(src.includes("revokeCandidateProctoringAccess"), `${name} calls revokeCandidateProctoringAccess`);
    assert.ok(src.includes('?.proctoring'), `${name} gates revocation on exam.settings.proctoring`);
    assert.ok(src.includes(".catch(() => undefined)"), `${name} never lets a revocation failure fail the closure`);
  }
  // The submission hook must sit AFTER the conditional close (never on a no-op read).
  assert.ok(
    submission.indexOf('if (!closed)') < submission.indexOf("revokeCandidateProctoringAccess"),
    "normal closure revokes only after the attempt is actually closed",
  );
  // Token TTL is unchanged (6h base, capped at the attempt deadline): long
  // examinations keep streaming, and revocation no longer relies on TTL alone.
  const tokenRoute = readFileSync(new URL("../src/app/api/livekit/token/route.ts", import.meta.url), "utf8");
  assert.ok(tokenRoute.includes("let tokenTtl = 6 * 60 * 60"), "candidate base TTL is unchanged (long exams unaffected)");
  assert.ok(tokenRoute.includes("Math.min(tokenTtl, secondsRemaining)"), "token TTL stays capped at the attempt deadline");
  pass("both closure paths (normal/deadline + security-forced) revoke best-effort, gated on proctoring");
}

console.log(`\nlivekit-revocation: ${checks} checks passed`);
