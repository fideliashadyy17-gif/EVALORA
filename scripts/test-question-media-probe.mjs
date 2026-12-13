// Offline safety + coverage checks for the live question-media HTTPS probe.
// No network: validates the fixture generator, its transactional SQL and the
// probe's enforcement matrix so CI can catch a dangerous edit before any run.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { generateKeyPairSync } from "node:crypto";
import { createRequire } from "node:module";
import {
  DEMO_ORG, buildQuestionMediaSpec, extractSealed, formatQuestionMediaComment,
  openQuestionMediaSpec, questionMediaProvisionSql, questionMediaResidueSql,
  questionMediaTeardownSql, runQuestionMediaRendezvous, sealQuestionMediaSpec, urlKey, validateQuestionMediaSpec,
  verifyQuestionMediaCleanup,
} from "./acceptance/question-media-probe.mjs";

let checks = 0;
const ok = (cond, label) => { assert.ok(cond, label); checks += 1; console.log(`  ✓ ${label}`); };

const FOREIGN = "b5d3df2e-d4fd-42c3-ab9a-d57ce4fde4fd";
const spec = buildQuestionMediaSpec(FOREIGN);
validateQuestionMediaSpec(spec);

ok(spec.org_id === DEMO_ORG && spec.object_path === `${DEMO_ORG}/${spec.run_tag}/probe.png`, "spec is pinned to the DEMO org and a single run-scoped object");
ok(spec.accounts.length === 3 && new Set(spec.accounts.map((a) => a.id)).size === 3, "three distinct synthetic accounts");
ok(spec.accounts.every((a) => a.email.endsWith("@question-media-probe.invalid") && a.password.length >= 16), "non-routable .invalid emails and strong random passwords");
ok(!readFileSync("scripts/acceptance/question-media-probe.mjs", "utf8").includes("service_role"), "probe never references a service_role key");

for (const bad of [
  { ...spec, org_id: FOREIGN },
  { ...spec, object_path: `${DEMO_ORG}/other/probe.png` },
  { ...spec, shadow_object_path: `${DEMO_ORG}/other-shadow.png` },
  { ...spec, shadow_normalised_path: `${FOREIGN}/shadow.png` },
  { ...spec, accounts: spec.accounts.slice(0, 2) },
  { ...spec, accounts: [{ ...spec.accounts[0], email: "real-user@example.com" }, ...spec.accounts.slice(1)] },
  { ...spec, foreign_org_id: DEMO_ORG },
  { ...spec, run_tag: "../evil" },
]) {
  assert.throws(() => validateQuestionMediaSpec(bad));
}
checks += 1; console.log("  ✓ validator rejects non-DEMO orgs, foreign paths, missing accounts, real emails and hostile tags");

const provision = questionMediaProvisionSql(spec);
ok(provision.startsWith("--") && provision.includes("BEGIN;") && provision.includes("COMMIT;"), "provisioning runs in ONE explicit transaction");
ok(provision.includes("is_demo = true") && provision.includes("RAISE EXCEPTION"), "provisioning refuses a non-demo organisation");
ok((provision.match(/'teacher'|'student'/g) ?? []).length === 2 && !provision.includes("'outsider', 'active'"), "only teacher + student receive DEMO memberships; the outsider has none");
for (const forbidden of ["storage.buckets", "CREATE POLICY", "DROP POLICY", "ALTER POLICY", "security_privileged_grants", "security_mfa", "mfa_factors", "session_replication_role", "DISABLE TRIGGER"]) {
  ok(!provision.includes(forbidden), `provisioning never touches ${forbidden}`);
}

const teardown = questionMediaTeardownSql(spec);
ok(teardown.includes("BEGIN;") && teardown.includes("COMMIT;"), "teardown is one transaction");
ok(teardown.includes(`name IN ('${spec.object_path}', '${spec.shadow_object_path}')`), "object deletion is scoped to the exact deterministic probe keys (main + shadow)");
ok(teardown.includes("SET LOCAL storage.allow_delete_query = 'true';"), "teardown uses Supabase's transaction-scoped protect_delete escape hatch");
ok(!/session_replication_role|DISABLE TRIGGER|SET storage\.allow_delete_query/i.test(teardown), "teardown never disables triggers nor changes the setting beyond LOCAL");
ok(teardown.includes("%@question-media-probe.invalid") && teardown.includes("RAISE EXCEPTION"), "teardown refuses to delete any non-synthetic account");
ok(teardown.includes("name LIKE '" + `${DEMO_ORG}/${spec.run_tag}%'` + " AND name NOT IN"), "teardown aborts if unexpected extra probe objects exist (including opaque '..' keys)");
ok(!teardown.includes("audit_logs"), "teardown never touches append-only audit evidence");

const residue = questionMediaResidueSql(spec);
ok(residue.includes("total_residue") && residue.includes("probe_objects") && residue.includes("account_residue"), "residue query gates BOTH storage objects and all account rows");
ok(residue.includes("global_probe_users") && residue.includes(`${DEMO_ORG}/${spec.run_tag}%`), "residue also gates every probe account globally and the whole run key prefix");
for (const t of ["public.profiles", "public.organization_members", "auth.users", "auth.identities", "auth.sessions"]) {
  ok(residue.includes(t), `residue query covers ${t}`);
}

const src = readFileSync("scripts/acceptance/question-media-probe.mjs", "utf8");
for (const required of [
  "anonymous callers cannot upload",
  "OUTSIDE the organisation is refused by RLS",
  "STUDENT member (no content-creation role) is refused by RLS",
  "FOREIGN tenant, a non-UUID prefix, or escape via TENANT-POSITION traversal",
  "NO URL-normalised shadow alias (opaque-key hygiene)",
  "blocks SVG, HTML, PDF and plain text",
  "png, jpeg, webp, gif",
  "5 MiB bucket ceiling refuses a 6 MiB image",
  "valid multipart PNG end-to-end",
  "byte-identically",
  "upsert=false is refused",
  "cannot OVERWRITE (upsert=true) or DELETE",
  "verifyQuestionMediaCleanup",
]) {
  ok(src.includes(required), `probe covers: ${required}`);
}
ok(src.includes("multipart") || src.includes("FormData"), "uploads use browser-faithful multipart/form-data (required for metadata.size / quota trigger)");
ok(src.includes("QUESTION-MEDIA FINAL:") && src.includes("QUESTION-MEDIA-TEARDOWN-REQUEST"), "a green rendezvous verdict requires the live HTTPS teardown proof");
ok(src.includes("all 3 synthetic accounts rejected by GoTrue"), "teardown verification proves both unservable keys AND closed accounts");
ok(src.includes('form.append("cacheControl", "0")') && !src.includes('form.append("cacheControl", "3600")'), "public-bucket probe objects are non-cacheable so teardown is observable immediately (run 49088656062 lesson)");
ok(src.includes('"Cache-Control": "no-cache"') && src.includes("QUESTION-MEDIA-TEARDOWN-POLL waiting:"), "teardown polls bypass edge cache and always log the exact blocker");
ok(src.includes("?qm-teardown=") && src.includes("QUESTION-MEDIA-TEARDOWN-ORIGIN") && src.includes("QUESTION-MEDIA-CDN-NOTE"), "teardown proof separates decisive origin evidence (cache-busted) from honest CDN-edge observation");
ok(!/immediately unpublishes/.test(src), "SQL teardown comment no longer overclaims immediate public unpublishing (CDN edge is not purged by SQL)");
assert.equal(urlKey("../a/b.png"), "..%2fa/b.png");
assert.equal(urlKey("./a/b.png"), ".%2fa/b.png");
assert.equal(urlKey("org/tag/../shadow.png"), "org/tag/..%2fshadow.png");
assert.equal(urlKey("org/tag/probe.png"), "org/tag/probe.png");
checks += 1; console.log("  ✓ urlKey transmits hostile dot segments without client-side WHATWG normalisation");
ok(!/FROM storage\.objects\s+WHERE[^;]*is_demo\s*=\s*false/i.test(teardown), "teardown never targets real tenant objects");

// ── Sealed rendezvous round-trip (real RSA-OAEP-SHA-256 + AES-256-GCM) ──────
{
  const { publicKey, privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
  const runSpec = buildQuestionMediaSpec(FOREIGN, "qm-run-49099999999");
  const sealed = sealQuestionMediaSpec(publicKey, runSpec);
  const comment = formatQuestionMediaComment({ spec: runSpec, sealed, runId: "49099999999", commit: "abc123" });
  ok(!sealed.includes(runSpec.accounts[0].password) && !comment.includes(runSpec.accounts[0].password) && !comment.includes(runSpec.accounts[0].email), "sealed comment publishes neither passwords nor emails");
  const opened = openQuestionMediaSpec(privateKey, extractSealed(comment));
  assert.deepEqual(opened, runSpec);
  checks += 1; console.log("  ✓ RSA/GCM seal → commit comment → extract → open round-trips to the exact validated spec");
  const parts = sealed.split(".");
  const ct = Buffer.from(parts[3], "base64url");
  ct[ct.length - 1] ^= 0x01; // flip a real GCM tag bit
  assert.throws(() => openQuestionMediaSpec(privateKey, `v1.${parts[1]}.${parts[2]}.${ct.toString("base64url")}`));
  await assert.rejects(
    () => runQuestionMediaRendezvous({ sealPublicKey: privateKey, runId: "1", commit: "abc", repository: "o/r", ghToken: "x" }),
    /PUBLIC key/,
  );
  await assert.rejects(
    () => runQuestionMediaRendezvous({ sealPublicKey: "", runId: "1", commit: "abc", repository: "o/r", ghToken: "x" }),
    /PUBLIC key/,
  );
  checks += 1; console.log("  ✓ a tampered GCM tag is rejected and the rendezvous refuses private or missing key material");
}

// ── Workflow wiring ─────────────────────────────────────────────────────────
{
  const require = createRequire(import.meta.url);
  const yaml = require("js-yaml");
  const wfRaw = readFileSync(".github/workflows/question-media-probe.yml", "utf8");
  const wf = yaml.load(wfRaw);
  ok(Boolean(wf.on?.workflow_dispatch) && !wf.on?.push && !wf.on?.pull_request, "live probe is manual-only (never an accidental push/PR run)");
  ok(!/secrets\./.test(wfRaw), "workflow reads ZERO GitHub secrets (sealed rendezvous only)");
  ok(wfRaw.includes("authenticated-validation"), "job runs on the protected validation environment");
  ok(!/privileged-mfa-e2e|live-proctoring\.mjs|SUPABASE_SERVICE_ROLE_KEY/.test(wfRaw), "workflow never invokes the MFA/LiveKit suites or a service-role key");
  ok(wfRaw.includes("/api/health?t=") && wfRaw.includes("TESTED_PROD_COMMIT"), "probe gates on the exact production commit before attributing results");
  ok(wfRaw.includes("QUESTION-MEDIA FINAL: [0-9]+ PASS / 0 FAIL"), "job goes red unless every check AND the live teardown proof pass");
}

// ── Behavioural teardown proof: ORIGIN (decisive) vs CDN EDGE (observation) ──
{
  const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
  const cfg = { url: "https://project.supabase.co", key: "anon" };
  const quiet = () => {};
  const closedSignIn = async () => ({ data: { session: null }, error: { status: 400, message: "Invalid login credentials" } });
  const res = (status, bytes, headers = {}) => ({
    status,
    headers: { get: (k) => headers[k.toLowerCase()] ?? null },
    arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  });
  const empty = Buffer.alloc(0);
  const requested = [];
  const route = (originFn, edgeFn) => async (url) => {
    requested.push(url);
    return url.includes("?qm-teardown=") ? originFn(url) : edgeFn(url);
  };

  // 1. Fully clean: origin refuses every key AND canonical URL is unservable.
  requested.length = 0;
  const clean = await verifyQuestionMediaCleanup(spec, {
    log: quiet, publicConfig: cfg, signInImpl: closedSignIn,
    fetchImpl: route(() => res(400, empty, { "cf-cache-status": "MISS" }), () => res(400, empty)),
  });
  ok(clean.accountsClosed === 3 && clean.objectStatuses.join("/") === "400/400/400"
    && requested.filter((u) => u.includes("?qm-teardown=")).length === 3,
  "clean teardown: 3 cache-busted origin refusals + 3 closed accounts");

  // 2. Real public-bucket case (runs 49088656062 / 49092086386): origin is clean,
  //    but the CDN edge still serves a stale HIT of the 70-byte synthetic pixel.
  //    This must PASS with an explicit CDN note, never silently ignore it.
  const notes = [];
  const stale = await verifyQuestionMediaCleanup(spec, {
    log: (m) => notes.push(m), publicConfig: cfg, signInImpl: closedSignIn,
    fetchImpl: route(
      () => res(400, empty, { "cf-cache-status": "MISS" }),
      () => res(200, PNG, { "cf-cache-status": "HIT", age: "240", "cache-control": "max-age=0" }),
    ),
  });
  ok(stale.edgeObservations[0].includes("CDN edge still serves") && notes.some((n) => n.startsWith("QUESTION-MEDIA-CDN-NOTE")),
    "stale CDN HIT after proven origin deletion is reported honestly as an edge-cache note, not a DB residue");

  // 3. Origin still serves the key on a cache-busted MISS → hard failure.
  await assert.rejects(
    () => verifyQuestionMediaCleanup(spec, {
      log: quiet, publicConfig: cfg, signInImpl: closedSignIn,
      fetchImpl: route(() => res(200, PNG, { "cf-cache-status": "MISS" }), () => res(400, empty)),
    }),
    /ORIGIN still serves deleted key/,
  );
  checks += 1; console.log("  ✓ an origin MISS still serving the probe bytes FAILS the teardown proof");

  // 4. Canonical URL served by ORIGIN (not a cache HIT) after origin proof → failure.
  await assert.rejects(
    () => verifyQuestionMediaCleanup(spec, {
      log: quiet, publicConfig: cfg, signInImpl: closedSignIn,
      fetchImpl: route(() => res(400, empty), () => res(200, PNG, { "cf-cache-status": "MISS", age: "0" })),
    }),
    /ORIGIN serves the canonical URL/,
  );
  checks += 1; console.log("  ✓ a non-cached 200 on the canonical URL can never be excused as CDN cache");

  // 5. Edge cache swallowing even the cache-buster (HIT) → cannot claim origin proof yet.
  await assert.rejects(
    () => verifyQuestionMediaCleanup(spec, {
      log: quiet, publicConfig: cfg, signInImpl: closedSignIn,
      fetchImpl: route(() => res(200, PNG, { "cf-cache-status": "HIT", age: "90" }), () => res(400, empty)),
    }),
    /even on a unique cache-busted URL/,
  );
  checks += 1; console.log("  ✓ a HIT even on the cache-busted URL defers the verdict instead of claiming a false proof");

  // 6. A synthetic account that can still authenticate always fails.
  await assert.rejects(
    () => verifyQuestionMediaCleanup(spec, {
      log: quiet, publicConfig: cfg, signInImpl: async () => ({ data: { session: { access_token: "x" } }, error: null }),
      fetchImpl: route(() => res(400, empty), () => res(400, empty)),
    }),
    /can still authenticate after teardown/,
  );
  checks += 1; console.log("  ✓ any surviving synthetic session fails the teardown proof");
}

console.log(`\nquestion-media probe harness: ${checks} checks passed`);
