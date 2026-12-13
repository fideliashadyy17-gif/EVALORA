// Fixture tests for the Supabase security baseline normaliser + drift gate.
// No network, no production data: every drift scenario is synthetic.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import {
  AUTH_CONFIG_KEYS, extractAuthConfig, unwrapToolJson, normaliseBaseline,
  evaluateBaseline, assertBaselineShape, formatDriftReport,
} from "./monitoring/supabase-baseline.mjs";

let checks = 0;
const failures = [];
function ok(cond, message) { checks += 1; if (!cond) failures.push(message); }
const hex = (ch) => ch.repeat(64);

function authRaw() {
  const a = Object.fromEntries(AUTH_CONFIG_KEYS.map((k) => [k, false]));
  Object.assign(a, {
    password_min_length: 12, password_hibp_enabled: true, password_required_characters: null,
    mfa_totp_enroll_enabled: true, mfa_totp_verify_enabled: true, mfa_allow_low_aal: false, mfa_max_enrolled_factors: 10,
    mailer_secure_email_change_enabled: true, mailer_otp_exp: 3600,
    refresh_token_rotation_enabled: true, security_refresh_token_reuse_interval: 10, jwt_exp: 3600,
    sessions_inactivity_timeout: 1800, sessions_timebox: 86400,
    rate_limit_email_sent: 2, rate_limit_otp: 30, rate_limit_token_refresh: 150, rate_limit_verify: 30,
    security_captcha_provider: "hcaptcha", security_captcha_secret: null,
    smtp_host: null, smtp_user: null, smtp_pass: null,
    site_url: "https://evalora-edu.online", uri_allow_list: "https://evalora-edu.online/**",
  });
  for (const k of AUTH_CONFIG_KEYS.filter((k) => k.startsWith("mailer_notifications_"))) a[k] = true;
  return a;
}

function makeRaw() {
  return {
    schema_version: 1,
    generated_at: "2026-12-13T13:44:08.37882+00:00",
    config: {
      rls_tables: [
        { tbl: "public.exams", rls: true, forced: false },
        { tbl: "public.security_rate_limits", rls: true, forced: true },
        { tbl: "storage.objects", rls: true, forced: false },
      ],
      tables_without_rls: [],
      policies: [
        { tbl: "public.exams", policy_count: 2, sha256: hex("a") },
        { tbl: "storage.objects", policy_count: 1, sha256: hex("b") },
      ],
      storage_objects_policies: [
        { name: "media_read", cmd: "SELECT", roles: "{anon,authenticated}", qual: "(bucket_id = 'question-media'::text)", with_check: null },
      ],
      buckets: [
        { id: "payment-proofs", public: false, file_size_limit: 10485760, allowed_mime_types: ["application/pdf"] },
        { id: "question-media", public: true, file_size_limit: 5242880, allowed_mime_types: ["image/png"] },
      ],
      functions: {
        count: 2, sha256: hex("c"), secdef_missing_search_path: [],
        sensitive: [
          { fn: "is_super_admin", args: "", secdef: true, anon: false, auth: true, body_sha256: hex("d") },
          { fn: "security_mfa_status", args: "p_user uuid, p_aal text", secdef: true, anon: false, auth: false, body_sha256: hex("e") },
        ],
      },
      sensitive_table_grants: [
        { tbl: "public.audit_logs", anon_select: true, anon_write: true, auth_select: true, auth_write: true },
        { tbl: "public.security_rate_limits", anon_select: false, anon_write: false, auth_select: false, auth_write: false },
      ],
      privileged_mfa_policy: { enabled: true, grace_days: 7, enforced_at: "2026-12-13T05:03:35.912721+00:00", grace_ends_at: "2026-12-20T05:03:35.912721+00:00", recovery_code_count: 10 },
    },
    review: {
      privileged_accounts: [{ fingerprint: "fp-owner-1", reasons: ["owner"], verified_totp: 0, in_grace: "true", action: "enroll", enrollment_required: "false", aal2_required: "false", mfa_satisfied: "true", grace_forfeited: false, recovery_codes_total: 0, recovery_codes_used: 0, locked: false }],
      privileged_total: 1,
      audit_24h_total: 0, audit_24h_by_action: [], security_audit_24h: [],
      mfa_recovery_failed_24h: 0, mfa_events_targeting_privileged_7d: 0,
      exam_integrity: { grade_changes_24h: 0, score_adjustments_24h: 0, result_events_24h: 0, proctoring_incidents_24h: 0, security_incidents_24h: 0, security_incidents_unresolved: 0, live_rooms_open: 0, security_actions_24h: 0, impossible_scores: 0, submitted_before_start: 0 },
    },
  };
}

const NOW = new Date("2026-12-14T00:00:00Z");
function drift(mutate = () => {}, { authMutate = null, now = NOW } = {}) {
  const raw = makeRaw();
  const auth = authRaw();
  mutate(raw);
  if (authMutate) authMutate(auth);
  const baseline = normaliseBaseline(makeRaw(), { authConfig: authRaw() });
  const current = normaliseBaseline(raw, { authConfig: auth });
  return evaluateBaseline({ baseline, current, now });
}
const has = (res, severity, needle) => res.findings.some((f) => f.severity === severity && f.message.includes(needle));

// ── Envelope normalisation ──────────────────────────────────────────────────
const raw = makeRaw();
for (const [label, envelope] of [
  ["Management API array", [{ baseline: raw }]],
  ["connector rows", { rows: [{ baseline: raw }] }],
  ["Arena tool text envelope", { content: [{ type: "text", text: JSON.stringify({ rows: [{ baseline: raw }] }) }] }],
  ["bare object", raw],
]) {
  ok(unwrapToolJson(envelope)?.schema_version === 1, `unwraps ${label}`);
  ok(normaliseBaseline(envelope).config.policies.length === 2, `normalises ${label}`);
}

// ── Clean self-diff ─────────────────────────────────────────────────────────
{
  const res = drift();
  ok(!res.failed, "identical snapshot does not fail the gate");
  ok(res.counts.CRITICAL === 0 && res.counts.REVIEW === 0, "identical snapshot has zero CRITICAL/REVIEW");
  ok(res.counts.PASS === 1, "identical snapshot emits an explicit PASS");
  ok(has(res, "WARN", "fp-owner-1"), "unenrolled privileged TOTP inside grace is a WARN, never hidden");
  ok(formatDriftReport({ baseline: normaliseBaseline(raw), current: normaliseBaseline(raw), result: res }).includes("NO UNREVIEWED DRIFT"), "markdown report renders clean verdict");
}

// ── RLS / policy drift ──────────────────────────────────────────────────────
ok(has(drift((r) => { r.config.rls_tables[0].rls = false; r.config.tables_without_rls = ["public.exams"]; }), "CRITICAL", "WITHOUT RLS"), "table without RLS is CRITICAL");
ok(has(drift((r) => { r.config.rls_tables[0].rls = false; r.config.tables_without_rls = ["public.exams"]; }), "CRITICAL", "RLS DISABLED"), "RLS disabled on an existing table is CRITICAL");
ok(has(drift((r) => { r.config.rls_tables[1].forced = false; }), "REVIEW", "FORCE ROW LEVEL SECURITY"), "FORCE RLS change is REVIEW");
ok(has(drift((r) => { r.config.rls_tables.push({ tbl: "public.new_table", rls: false, forced: false }); r.config.tables_without_rls.push("public.new_table"); }), "CRITICAL", "new table"), "new table without RLS is CRITICAL");
ok(has(drift((r) => { r.config.rls_tables.push({ tbl: "public.new_table", rls: true, forced: false }); }), "REVIEW", "new table"), "new table with RLS requires REVIEW");
ok(has(drift((r) => { r.config.policies[0].policy_count = 1; r.config.policies[0].sha256 = hex("f"); }), "CRITICAL", "policy count decreased"), "policy removal + definition change is CRITICAL");
ok(has(drift((r) => { r.config.policies[0].sha256 = hex("f"); }), "REVIEW", "policy definitions changed"), "same-count policy rewrite requires REVIEW");
ok(has(drift((r) => { r.config.policies.shift(); }), "CRITICAL", "ALL policies disappeared"), "losing every policy on a table is CRITICAL");
ok(has(drift((r) => { r.config.policies[1].sha256 = hex("f"); }), "CRITICAL", "storage.objects"), "storage.objects policy change is CRITICAL");

// ── Storage buckets ─────────────────────────────────────────────────────────
ok(has(drift((r) => { r.config.buckets[0].public = true; }), "CRITICAL", "PRIVATE bucket"), "private bucket becoming public is CRITICAL");
ok(has(drift((r) => { r.config.buckets[0].file_size_limit = null; }), "CRITICAL", "size ceiling removed"), "removing a size ceiling is CRITICAL");
ok(has(drift((r) => { r.config.buckets[0].allowed_mime_types = null; }), "CRITICAL", "MIME allowlist removed"), "removing a MIME allowlist is CRITICAL");
ok(has(drift((r) => { r.config.buckets[1].allowed_mime_types.push("image/svg+xml"); }), "CRITICAL", "PUBLIC bucket"), "active content MIME on a public bucket is CRITICAL");
ok(has(drift((r) => { r.config.buckets[0].allowed_mime_types.push("text/plain"); }), "REVIEW", "now accepts MIME"), "new MIME on a private bucket is REVIEW");
ok(has(drift((r) => { r.config.buckets.push({ id: "new-public", public: true, file_size_limit: 1024, allowed_mime_types: ["image/png"] }); }), "CRITICAL", "new PUBLIC bucket"), "unreviewed new public bucket is CRITICAL");

// ── Functions / RPC / grants ────────────────────────────────────────────────
ok(has(drift((r) => { r.config.functions.secdef_missing_search_path = ["is_super_admin"]; }), "CRITICAL", "search_path"), "SECURITY DEFINER without search_path is CRITICAL");
ok(has(drift((r) => { r.config.functions.sha256 = hex("0"); }), "REVIEW", "function catalogue changed"), "global function catalogue drift is REVIEW");
ok(has(drift((r) => { r.config.functions.sensitive[0].anon = true; }), "CRITICAL", "EXECUTE granted to anon"), "anon EXECUTE grant is CRITICAL");
ok(has(drift((r) => { r.config.functions.sensitive[1].auth = true; }), "CRITICAL", "EXECUTE granted to authenticated"), "authenticated EXECUTE grant on internal MFA function is CRITICAL");
ok(has(drift((r) => { r.config.functions.sensitive[0].body_sha256 = hex("9"); }), "CRITICAL", "function body changed"), "privilege helper body change is CRITICAL");
ok(has(drift((r) => { r.config.sensitive_table_grants[1].auth_write = true; }), "CRITICAL", "auth_write granted"), "write grant on security_* table is CRITICAL");
ok(has(drift((r) => { r.config.sensitive_table_grants[0].anon_write = false; }), "REVIEW", "revoked"), "tightening a default grant is reported for REVIEW, not hidden");

// ── MFA policy + accounts + exam integrity ──────────────────────────────────
ok(has(drift((r) => { r.config.privileged_mfa_policy.enabled = false; }), "CRITICAL", "DISABLED"), "disabling privileged MFA is CRITICAL");
ok(has(drift((r) => { r.config.privileged_mfa_policy.grace_ends_at = "2026-12-27T05:03:35.912721+00:00"; }), "CRITICAL", "EXTENDED"), "extending the MFA grace window is CRITICAL");
{
  const res = drift(() => {}, { now: new Date("2026-12-21T00:00:00Z") });
  ok(has(res, "CRITICAL", "NO verified TOTP outside its grace window"), "unenrolled privileged account after grace deadline is CRITICAL");
  ok(res.failed, "post-deadline MFA gap fails the gate");
}
ok(has(drift((r) => { r.review.privileged_accounts[0].verified_totp = 1; r.review.privileged_accounts[0].in_grace = "false"; r.review.privileged_accounts[0].action = "none"; }), "INFO", ""), "enrolled TOTP clears the MFA WARN");
ok(!drift((r) => { r.review.privileged_accounts[0].verified_totp = 1; }).findings.some((f) => f.area === "mfa" && f.severity === "WARN"), "no MFA WARN once TOTP is verified");
ok(has(drift((r) => { r.review.privileged_accounts.push({ ...r.review.privileged_accounts[0], fingerprint: "fp-new-admin", reasons: ["super_admin"], verified_totp: 1 }); }), "REVIEW", "NEW privileged account"), "new privileged account requires access REVIEW");
ok(has(drift((r) => { r.review.privileged_accounts = []; }), "INFO", "removed since baseline"), "removed privileged account is informational");
ok(has(drift((r) => { r.review.exam_integrity.impossible_scores = 1; }), "CRITICAL", "score outside"), "impossible exam score is CRITICAL");
ok(has(drift((r) => { r.review.exam_integrity.submitted_before_start = 2; }), "WARN", "submitted before"), "submission before start is a WARN anomaly");
ok(has(drift((r) => { r.review.mfa_events_targeting_privileged_7d = 1; }), "WARN", "targeted a privileged account"), "MFA event targeting a privileged account warns");
ok(has(drift((r) => { r.review.mfa_recovery_failed_24h = 60; }), "WARN", "failed MFA recovery"), "recovery failure spike warns");

// ── Auth configuration ──────────────────────────────────────────────────────
ok(has(drift(() => {}, { authMutate: (a) => { a.password_min_length = 8; } }), "CRITICAL", "password_min_length"), "lowering minimum password length is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.password_min_length = 14; } }), "REVIEW", "password_min_length"), "raising minimum password length is a reviewed config change");
ok(has(drift(() => {}, { authMutate: (a) => { a.password_hibp_enabled = false; } }), "CRITICAL", "password_hibp_enabled"), "disabling HIBP is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.mailer_autoconfirm = true; } }), "CRITICAL", "mailer_autoconfirm"), "enabling email autoconfirm is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.sms_autoconfirm = true; } }), "CRITICAL", "sms_autoconfirm"), "enabling SMS autoconfirm is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.jwt_exp = 86400; } }), "CRITICAL", "jwt_exp"), "extending JWT lifetime is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.sessions_inactivity_timeout = 0; } }), "CRITICAL", "sessions_inactivity_timeout"), "removing session inactivity timeout is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.mailer_notifications_mfa_factor_unenrolled_enabled = false; } }), "CRITICAL", "mfa_factor_unenrolled"), "disabling MFA removal notification is CRITICAL");
ok(has(drift(() => {}, { authMutate: (a) => { a.mfa_max_enrolled_factors = 0; } }), "CRITICAL", "mfa_max_enrolled_factors"), "zero allowed MFA factors is CRITICAL");
{
  const res = drift(() => {}, { authMutate: (a) => { a.security_captcha_enabled = true; a.security_captcha_secret = null; } });
  ok(has(res, "CRITICAL", "CAPTCHA is enabled but no CAPTCHA secret"), "CAPTCHA enabled without secret is CRITICAL even when already in baseline");
}
{
  const withSmtp = authRaw();
  Object.assign(withSmtp, { smtp_host: "smtp.example.test", smtp_user: "u", smtp_pass: "p" });
  const baseline = normaliseBaseline(makeRaw(), { authConfig: withSmtp });
  const current = normaliseBaseline(makeRaw(), { authConfig: authRaw() });
  ok(has(evaluateBaseline({ baseline, current, now: NOW }), "CRITICAL", "smtp_credentials_present"), "losing SMTP credentials is CRITICAL");
}
{
  const secretive = authRaw();
  Object.assign(secretive, { security_captcha_secret: "CAPTCHA-SECRET-VALUE", smtp_host: "smtp.example.test", smtp_user: "user", smtp_pass: "SMTP-PASSWORD-VALUE" });
  const reduced = extractAuthConfig(secretive);
  const serialised = JSON.stringify(reduced);
  ok(!serialised.includes("CAPTCHA-SECRET-VALUE") && !serialised.includes("SMTP-PASSWORD-VALUE") && !("smtp_pass" in reduced), "secret values never enter the reduced Auth artifact");
  ok(reduced.captcha_secret_present && reduced.smtp_host_configured && reduced.smtp_credentials_present, "presence booleans are true when credentials exist");
  ok(JSON.stringify(extractAuthConfig(reduced)) === serialised, "Auth reduction is idempotent (reduced file can be fed back to --auth-config)");
  const roundTrip = normaliseBaseline(makeRaw(), { authConfig: reduced });
  ok(roundTrip.config.auth_config.smtp_credentials_present === true && roundTrip.config.auth_config.captcha_secret_present === true, "normaliseBaseline preserves presence booleans from a reduced file");
  ok(has(evaluateBaseline({ baseline: roundTrip, current: roundTrip, now: NOW }), "WARN", ""), "configured CAPTCHA+SMTP baseline stays green on self-diff");
}

// ── Fail-closed validation ──────────────────────────────────────────────────
for (const [label, mutate] of [
  ["empty policies", (r) => { r.config.policies = []; }],
  ["missing functions", (r) => { delete r.config.functions; }],
  ["bad policy hash", (r) => { r.config.policies[0].sha256 = "6c4c-not-a-sha"; }],
  ["contradictory RLS list", (r) => { r.config.tables_without_rls = ["public.exams"]; }],
  ["missing review accounts", (r) => { delete r.review.privileged_accounts; }],
  ["wrong schema version", (r) => { r.schema_version = 2; }],
]) {
  let threw = false;
  try { normaliseBaseline((() => { const r = makeRaw(); mutate(r); return r; })()); } catch { threw = true; }
  ok(threw, `rejects incomplete/invalid snapshot: ${label}`);
}

{
  const dir = mkdtempSync(join(tmpdir(), "evalora-baseline-test-"));
  try {
    const baselinePath = join(dir, "baseline.json");
    const currentPath = join(dir, "current.json");
    const authPath = join(dir, "auth.json");
    writeFileSync(baselinePath, JSON.stringify(normaliseBaseline(makeRaw(), { authConfig: authRaw() })));
    writeFileSync(currentPath, JSON.stringify([{ baseline: makeRaw() }]));
    writeFileSync(authPath, JSON.stringify(extractAuthConfig(authRaw())));
    const missing = spawnSync(process.execPath, ["scripts/monitoring/supabase-baseline.mjs", "diff", "--baseline", baselinePath, "--current", currentPath], { encoding: "utf8" });
    ok(missing.status === 1 && /auth-config was not supplied/.test(missing.stderr), "CLI refuses an Auth-blind diff instead of reporting green");
    const complete = spawnSync(process.execPath, ["scripts/monitoring/supabase-baseline.mjs", "diff", "--baseline", baselinePath, "--current", currentPath, "--auth-config", authPath, "--now", NOW.toISOString()], { encoding: "utf8" });
    ok(complete.status === 0 && /SUPABASE DRIFT: CLEAN/.test(complete.stdout), "CLI diff with complete inputs exits 0 on an unchanged snapshot");
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

// ── The SQL probe itself must stay read-only ────────────────────────────────
{
  const sql = readFileSync("scripts/monitoring/sql/security-baseline.sql", "utf8");
  const noComments = sql.split("\n").map((line) => {
    let inString = false;
    for (let i = 0; i < line.length; i += 1) {
      if (line[i] === "'") inString = !inString;
      if (!inString && line[i] === "-" && line[i + 1] === "-") return line.slice(0, i);
    }
    return line;
  }).join("\n");
  const stripped = noComments.replace(/'(?:''|[^'])*'/gs, "''");
  ok(!/\b(insert|update|delete|alter|drop|grant|revoke|truncate|create|set|call|do|execute|copy|vacuum|analyze)\b/i.test(stripped), "baseline SQL contains no mutation/DDL/SET keyword outside strings and comments");
  ok((stripped.match(/;/g) ?? []).length === 1 && /^\s*WITH\b/i.test(stripped), "baseline SQL is a single WITH…SELECT statement");
  ok(/convert_to\([^)]*'UTF8'\)/.test(sql) && !/sha256\(\s*[a-z_.]+::bytea/i.test(sql), "baseline SQL hashes UTF-8 bytes, never text::bytea");
  ok(/CASE WHEN b\.allowed_mime_types IS NULL THEN NULL/.test(sql), "baseline SQL preserves a NULL bucket MIME allowlist instead of coalescing it to []");
}

// ── Committed production baseline: shape + privacy ──────────────────────────
{
  const committed = JSON.parse(readFileSync("security/baseline/supabase-security-baseline.json", "utf8"));
  ok(assertBaselineShape(committed) === committed, "committed Supabase baseline passes strict shape validation");
  const text = JSON.stringify(committed);
  ok(!/"smtp_(pass|user|host)"/.test(text) && !/"security_captcha_secret"/.test(text), "committed baseline stores presence booleans only, never credential fields");
  ok(!/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(text), "committed baseline contains no email address");
  for (const id of ["payment-proofs", "student-imports"]) {
    ok(committed.config.buckets.find((b) => b.id === id)?.public === false, `committed baseline pins ${id} as private`);
  }
  ok(committed.review.privileged_accounts.every((a) => /^[0-9a-f]{16}$/.test(a.fingerprint)), "privileged accounts are pseudonymised 16-hex fingerprints");
}

const label = failures.length === 0 ? "✓" : "✗";
console.log(`\n${label} Monitoring Supabase baseline — ${checks - failures.length}/${checks} checks passed`);
if (failures.length) {
  for (const f of failures) console.log(`  ✗ ${f}`);
  process.exit(1);
}
