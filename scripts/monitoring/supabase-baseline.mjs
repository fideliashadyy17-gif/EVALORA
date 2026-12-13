#!/usr/bin/env node
// EVALORA Supabase security baseline — snapshot normaliser + drift detector.
//
// Input shapes accepted (all are produced by the SAME read-only SQL file
// scripts/monitoring/sql/security-baseline.sql):
//   • Management API raw body:            [ { "baseline": {…} } ]
//   • Connector envelope:                 { "rows": [ { "baseline": {…} } ] }
//   • Arena tool result JSON:             { "content": [ { "type": "text", "text": "{…}" } ] }
//   • Already-unwrapped baseline object:  { "schema_version": 1, "config": {…}, "review": {…} }
//
// Gate semantics (no silent passes):
//   CRITICAL → a security control was weakened/removed, or a privileged account
//              has no verified TOTP outside its grace window, or an examination
//              score violates its bounds. Exit 1.
//   REVIEW   → any other unreviewed configuration drift (new/changed policy,
//              function, bucket, grant or Auth setting). Exit 1 until a human
//              reviews and re-baselines through a pull request.
//   WARN     → time-bounded operational signals (TOTP not yet enrolled INSIDE
//              the grace window, recovery-attempt spike, known open Dashboard
//              hardening gaps). Reported, never hidden; does not fail the gate.
//   INFO     → metrics (audit volumes, unresolved incident queue, open rooms).
//
// Privacy: the SQL never emits emails or secrets; Auth config is reduced to a
// non-secret allowlist plus PRESENCE BOOLEANS for credentials (never values).
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const DEFAULT_BASELINE_PATH = "security/baseline/supabase-security-baseline.json";

// Security-relevant, NON-SECRET GoTrue configuration keys tracked for drift.
export const AUTH_CONFIG_KEYS = [
  "password_min_length", "password_hibp_enabled", "password_required_characters",
  "mfa_totp_enroll_enabled", "mfa_totp_verify_enabled", "mfa_allow_low_aal", "mfa_max_enrolled_factors",
  "mailer_autoconfirm", "mailer_allow_unverified_email_sign_ins", "mailer_secure_email_change_enabled",
  "mailer_notifications_password_changed_enabled", "mailer_notifications_email_changed_enabled",
  "mailer_notifications_phone_changed_enabled", "mailer_notifications_mfa_factor_enrolled_enabled",
  "mailer_notifications_mfa_factor_unenrolled_enabled", "mailer_notifications_identity_linked_enabled",
  "mailer_notifications_identity_unlinked_enabled",
  "security_captcha_enabled", "security_captcha_provider",
  "security_update_password_require_current_password", "security_update_password_require_reauthentication",
  "refresh_token_rotation_enabled", "security_refresh_token_reuse_interval", "jwt_exp",
  "disable_signup", "external_anonymous_users_enabled", "external_email_enabled",
  "external_phone_enabled", "sms_autoconfirm", "security_manual_linking_enabled",
  "sessions_inactivity_timeout", "sessions_timebox", "sessions_single_per_user",
  "mfa_phone_enroll_enabled", "mfa_phone_verify_enabled", "mfa_web_authn_enroll_enabled", "mfa_web_authn_verify_enabled",
  "passkey_enabled", "saml_enabled", "mailer_otp_exp",
  "hook_custom_access_token_enabled", "hook_mfa_verification_attempt_enabled", "hook_password_verification_attempt_enabled",
  "hook_send_email_enabled", "hook_send_sms_enabled", "hook_before_user_created_enabled", "hook_after_user_created_enabled",
  "rate_limit_email_sent", "rate_limit_otp", "rate_limit_token_refresh", "rate_limit_verify",
  "site_url", "uri_allow_list",
];

const hasOwn = (obj, key) => Object.prototype.hasOwnProperty.call(obj ?? {}, key);

export function extractAuthConfig(authResponse) {
  const raw = unwrapToolJson(authResponse);
  const source = raw?.config ?? raw; // accepts the bare get_auth_config object too
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    throw new Error("unrecognised Auth config payload");
  }
  const picked = {};
  for (const key of AUTH_CONFIG_KEYS) picked[key] = source[key] ?? null;
  // Presence only — the secret VALUE is never copied into any artifact.
  // Idempotent: a previously reduced object keeps its presence booleans instead
  // of silently degrading them to `false` when passed to --auth-config again.
  picked.captcha_secret_present = hasOwn(source, "security_captcha_secret")
    ? Boolean(source.security_captcha_secret)
    : source.captcha_secret_present === true;
  picked.smtp_host_configured = hasOwn(source, "smtp_host")
    ? Boolean(source.smtp_host)
    : source.smtp_host_configured === true;
  picked.smtp_credentials_present = ["smtp_host", "smtp_user", "smtp_pass"].some((k) => hasOwn(source, k))
    ? Boolean(source.smtp_host && source.smtp_user && source.smtp_pass)
    : source.smtp_credentials_present === true;
  return picked;
}

export function unwrapToolJson(input) {
  let value = typeof input === "string" ? JSON.parse(input) : input;
  // Arena connector envelope: { content: [ { type: "text", text: "<json>" } ] }
  if (value && Array.isArray(value.content) && typeof value.content[0]?.text === "string") {
    value = JSON.parse(value.content[0].text);
  }
  if (Array.isArray(value?.rows)) return value.rows[0]?.baseline ?? value.rows[0];
  if (Array.isArray(value)) return value[0]?.baseline ?? value[0];
  return value?.baseline ?? value;
}

const ARRAY_KEYS = ["tbl", "id", "fn", "fingerprint", "name", "action"];
// Locale-independent ordering: drift verdicts must be identical on every runner.
export const compareStrings = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
export function canonicalise(value) {
  if (Array.isArray(value)) {
    const items = value.map(canonicalise);
    const key = ARRAY_KEYS.find((k) => items.every((it) => it && typeof it === "object" && typeof it[k] === "string"));
    if (key) items.sort((a, b) => compareStrings(a[key] + (key === "fn" ? `(${a.args ?? ""})` : ""), b[key] + (key === "fn" ? `(${b.args ?? ""})` : "")));
    else if (items.every((it) => typeof it === "string")) items.sort(compareStrings);
    return items;
  }
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canonicalise(value[k])]));
  }
  return value;
}

const SHA256_RE = /^[0-9a-f]{64}$/;
export function assertBaselineShape(unwrapped) {
  const fail = (reason) => { throw new Error(`incomplete or invalid baseline payload: ${reason}`); };
  if (!unwrapped || unwrapped.schema_version !== 1 || !unwrapped.config || !unwrapped.review) {
    fail("expected schema_version=1 with config and review sections");
  }
  const c = unwrapped.config;
  for (const key of ["rls_tables", "tables_without_rls", "policies", "storage_objects_policies", "buckets", "sensitive_table_grants"]) {
    if (!Array.isArray(c[key])) fail(`config.${key} must be an array`);
  }
  if (c.rls_tables.length === 0 || c.policies.length === 0 || c.buckets.length === 0) fail("empty RLS/policy/bucket catalogue (truncated snapshot?)");
  for (const t of c.rls_tables) {
    if (typeof t?.tbl !== "string" || typeof t.rls !== "boolean" || typeof t.forced !== "boolean") fail("malformed rls_tables entry");
  }
  const withoutRls = c.rls_tables.filter((t) => !t.rls).map((t) => t.tbl).sort(compareStrings);
  if (JSON.stringify(withoutRls) !== JSON.stringify([...c.tables_without_rls].sort(compareStrings))) {
    fail("tables_without_rls contradicts rls_tables");
  }
  for (const p of c.policies) {
    if (typeof p?.tbl !== "string" || !Number.isInteger(p.policy_count) || p.policy_count < 1 || !SHA256_RE.test(p.sha256 ?? "")) fail(`malformed policy fingerprint for ${p?.tbl ?? "?"}`);
  }
  for (const b of c.buckets) {
    if (typeof b?.id !== "string" || typeof b.public !== "boolean" || !(Array.isArray(b.allowed_mime_types) || b.allowed_mime_types === null)) fail(`malformed bucket entry ${b?.id ?? "?"}`);
  }
  const f = c.functions;
  if (!f || !Number.isInteger(f.count) || f.count < 1 || !SHA256_RE.test(f.sha256 ?? "") || !Array.isArray(f.sensitive) || !Array.isArray(f.secdef_missing_search_path)) {
    fail("config.functions must carry count, sha256, sensitive[] and secdef_missing_search_path[]");
  }
  if (f.sensitive.length > f.count) fail("more sensitive functions than total functions");
  for (const fn of f.sensitive) {
    if (typeof fn?.fn !== "string" || typeof fn.args !== "string" || !SHA256_RE.test(fn.body_sha256 ?? "") || typeof fn.secdef !== "boolean") fail(`malformed function fingerprint ${fn?.fn ?? "?"}`);
  }
  if (!c.privileged_mfa_policy || typeof c.privileged_mfa_policy !== "object") fail("missing privileged_mfa_policy");
  if (!Array.isArray(unwrapped.review.privileged_accounts) || !unwrapped.review.exam_integrity || typeof unwrapped.review.exam_integrity !== "object") {
    fail("review must carry privileged_accounts[] and exam_integrity");
  }
  for (const a of unwrapped.review.privileged_accounts) {
    if (typeof a?.fingerprint !== "string" || !Array.isArray(a.reasons)) fail("malformed privileged_accounts entry");
  }
  return unwrapped;
}

export function normaliseBaseline(raw, { authConfig = null } = {}) {
  const unwrapped = assertBaselineShape(unwrapToolJson(raw));
  const config = { ...unwrapped.config };
  if (authConfig) config.auth_config = extractAuthConfig(authConfig);
  return {
    schema_version: 1,
    captured_at: unwrapped.generated_at ?? new Date().toISOString(),
    config: canonicalise(config),
    review: canonicalise(unwrapped.review),
  };
}

const byKey = (list, key, extra = "") => new Map((list ?? []).map((item) => [`${item[key]}${extra ? `(${item[extra] ?? ""})` : ""}`, item]));
const ACTIVE_CONTENT = /svg|html|javascript|xml|text\/|application\/(pdf|msword|vnd|zip|x-sh)/i;
const PRIVILEGE_CRITICAL_FN = /^(security_|is_super_admin$|can_create_content$|can_manage_org$|org_has_storage$|protect_profile_privileges$|handle_new_user$)/;

export function evaluateBaseline({ baseline, current, now = new Date(), authTarget = null }) {
  const findings = [];
  const add = (severity, area, message) => findings.push({ severity, area, message });
  const nowMs = now instanceof Date ? now.getTime() : Date.parse(now);
  const b = baseline.config;
  const c = current.config;

  // ── RLS coverage ────────────────────────────────────────────────────────
  for (const tbl of c.tables_without_rls ?? []) add("CRITICAL", "rls", `table WITHOUT RLS enabled: ${tbl}`);
  const bTables = byKey(b.rls_tables, "tbl");
  const cTables = byKey(c.rls_tables, "tbl");
  for (const [tbl, before] of bTables) {
    const after = cTables.get(tbl);
    if (!after) { add("REVIEW", "rls", `table removed since baseline: ${tbl}`); continue; }
    if (before.rls && !after.rls) add("CRITICAL", "rls", `RLS DISABLED on ${tbl}`);
    if (before.forced !== after.forced) add("REVIEW", "rls", `FORCE ROW LEVEL SECURITY changed on ${tbl}: ${before.forced} → ${after.forced}`);
  }
  for (const [tbl, after] of cTables) {
    if (!bTables.has(tbl)) add(after.rls ? "REVIEW" : "CRITICAL", "rls", `new table ${tbl} (rls=${after.rls}) — review and re-baseline`);
  }

  // ── RLS policy fingerprints ─────────────────────────────────────────────
  const bPol = byKey(b.policies, "tbl");
  const cPol = byKey(c.policies, "tbl");
  for (const [tbl, before] of bPol) {
    const after = cPol.get(tbl);
    if (!after) { add("CRITICAL", "rls", `ALL policies disappeared from ${tbl} (had ${before.policy_count})`); continue; }
    if (before.sha256 === after.sha256) continue;
    if (tbl === "storage.objects") add("CRITICAL", "storage", `storage.objects policy set changed (${before.policy_count} → ${after.policy_count}) — tenant/MIME/immutability boundary`);
    else if (after.policy_count < before.policy_count) add("CRITICAL", "rls", `${tbl}: policy count decreased ${before.policy_count} → ${after.policy_count} and definitions changed`);
    else add("REVIEW", "rls", `${tbl}: policy definitions changed (${before.policy_count} → ${after.policy_count}) — inspect pg_policies and re-baseline`);
  }
  for (const [tbl] of cPol) if (!bPol.has(tbl)) add("REVIEW", "rls", `policies appeared on a new table ${tbl}`);

  // ── Storage buckets ─────────────────────────────────────────────────────
  const bBuckets = byKey(b.buckets, "id");
  const cBuckets = byKey(c.buckets, "id");
  for (const [id, before] of bBuckets) {
    const after = cBuckets.get(id);
    if (!after) { add("REVIEW", "storage", `bucket removed: ${id}`); continue; }
    if (!before.public && after.public) add("CRITICAL", "storage", `PRIVATE bucket ${id} is now PUBLIC`);
    if (before.public && !after.public) add("REVIEW", "storage", `public bucket ${id} became private`);
    if (before.file_size_limit != null && after.file_size_limit == null) add("CRITICAL", "storage", `bucket ${id} size ceiling removed (unlimited uploads)`);
    else if (before.file_size_limit !== after.file_size_limit) add("REVIEW", "storage", `bucket ${id} size limit changed ${before.file_size_limit} → ${after.file_size_limit}`);
    const bMime = new Set(before.allowed_mime_types ?? []);
    const aMime = new Set(after.allowed_mime_types ?? []);
    if (before.allowed_mime_types != null && after.allowed_mime_types == null) add("CRITICAL", "storage", `bucket ${id} MIME allowlist removed (any content type accepted)`);
    for (const mime of aMime) {
      if (!bMime.has(mime)) add(after.public && ACTIVE_CONTENT.test(mime) ? "CRITICAL" : "REVIEW", "storage", `bucket ${id} now accepts MIME ${mime}${after.public ? " on a PUBLIC bucket" : ""}`);
    }
    for (const mime of bMime) if (!aMime.has(mime)) add("REVIEW", "storage", `bucket ${id} no longer accepts MIME ${mime}`);
  }
  for (const [id, after] of cBuckets) if (!bBuckets.has(id)) add(after.public ? "CRITICAL" : "REVIEW", "storage", `new ${after.public ? "PUBLIC" : "private"} bucket ${id} — review`);

  // ── Functions / RPCs ────────────────────────────────────────────────────
  for (const fn of c.functions?.secdef_missing_search_path ?? []) add("CRITICAL", "rpc", `SECURITY DEFINER function without pinned search_path: ${fn}`);
  if ((b.functions?.sha256 ?? null) !== (c.functions?.sha256 ?? null)) {
    add("REVIEW", "rpc", `public function catalogue changed (count ${b.functions?.count} → ${c.functions?.count}) — see per-function diff`);
  }
  const bFns = byKey(b.functions?.sensitive, "fn", "args");
  const cFns = byKey(c.functions?.sensitive, "fn", "args");
  for (const [id, before] of bFns) {
    const after = cFns.get(id);
    if (!after) { add("REVIEW", "rpc", `sensitive function removed: ${id}`); continue; }
    if (!before.anon && after.anon) add("CRITICAL", "rpc", `EXECUTE granted to anon on ${id}`);
    if (!before.auth && after.auth) add("CRITICAL", "rpc", `EXECUTE granted to authenticated on ${id}`);
    if (!before.secdef && after.secdef) add("CRITICAL", "rpc", `${id} became SECURITY DEFINER`);
    if (before.body_sha256 !== after.body_sha256) {
      add(PRIVILEGE_CRITICAL_FN.test(before.fn) ? "CRITICAL" : "REVIEW", "rpc", `function body changed: ${id}`);
    }
  }
  for (const [id, after] of cFns) if (!bFns.has(id)) add(after.anon ? "CRITICAL" : "REVIEW", "rpc", `new sensitive function ${id} (anon=${after.anon}, auth=${after.auth})`);

  // ── Sensitive table grants ──────────────────────────────────────────────
  const bGrants = byKey(b.sensitive_table_grants, "tbl");
  const cGrants = byKey(c.sensitive_table_grants, "tbl");
  for (const [tbl, before] of bGrants) {
    const after = cGrants.get(tbl);
    if (!after) { add("REVIEW", "grants", `grant baseline entry missing for ${tbl}`); continue; }
    for (const privilege of ["anon_select", "anon_write", "auth_select", "auth_write"]) {
      if (!before[privilege] && after[privilege]) {
        const write = privilege.endsWith("write");
        add(write || tbl.startsWith("public.security_") ? "CRITICAL" : "REVIEW", "grants", `${tbl}: ${privilege} granted (was revoked)`);
      }
      if (before[privilege] && !after[privilege]) add("REVIEW", "grants", `${tbl}: ${privilege} revoked`);
    }
  }

  // ── Privileged MFA policy ───────────────────────────────────────────────
  const bPolicy = b.privileged_mfa_policy ?? {};
  const cPolicy = c.privileged_mfa_policy ?? {};
  if (bPolicy.enabled !== false && cPolicy.enabled !== true) add("CRITICAL", "mfa", "mandatory privileged MFA policy is DISABLED or missing");
  if (bPolicy.grace_ends_at && cPolicy.grace_ends_at && Date.parse(cPolicy.grace_ends_at) > Date.parse(bPolicy.grace_ends_at)) {
    add("CRITICAL", "mfa", `privileged MFA grace window was EXTENDED (${bPolicy.grace_ends_at} → ${cPolicy.grace_ends_at})`);
  }

  // ── GoTrue Auth configuration (optional section) ────────────────────────
  if (b.auth_config && c.auth_config) {
    const before = b.auth_config;
    const after = c.auth_config;
    const boolRegressions = [
      "password_hibp_enabled", "mfa_totp_enroll_enabled", "mfa_totp_verify_enabled",
      "mailer_secure_email_change_enabled", "refresh_token_rotation_enabled", "security_captcha_enabled",
      ...AUTH_CONFIG_KEYS.filter((k) => k.startsWith("mailer_notifications_")),
    ];
    for (const key of AUTH_CONFIG_KEYS.concat(["captcha_secret_present", "smtp_host_configured", "smtp_credentials_present"])) {
      if (before[key] === after[key]) continue;
      let severity = "REVIEW";
      if (boolRegressions.includes(key) && before[key] === true && after[key] !== true) severity = "CRITICAL";
      if (["mailer_autoconfirm", "sms_autoconfirm", "mailer_allow_unverified_email_sign_ins", "mfa_allow_low_aal", "external_anonymous_users_enabled"].includes(key) && before[key] === false && after[key] === true) severity = "CRITICAL";
      if (["sessions_inactivity_timeout", "sessions_timebox"].includes(key) && Number(before[key]) > 0 && (!(Number(after[key]) > 0) || Number(after[key]) > Number(before[key]))) severity = "CRITICAL";
      if (key === "mfa_max_enrolled_factors" && !(Number(after[key]) >= 1)) severity = "CRITICAL";
      if (key === "password_min_length" && Number(after[key]) < Number(before[key])) severity = "CRITICAL";
      if (key === "jwt_exp" && Number(after[key]) > Number(before[key])) severity = "CRITICAL";
      if (key === "security_refresh_token_reuse_interval" && Number(after[key]) > Number(before[key])) severity = "CRITICAL";
      if (key === "disable_signup" && before[key] === true && after[key] === false) severity = "CRITICAL";
      if (key === "smtp_credentials_present" && before[key] === true && after[key] === false) severity = "CRITICAL";
      add(severity, "auth", `Auth config ${key}: ${JSON.stringify(before[key])} → ${JSON.stringify(after[key])}`);
    }
    // Invariant, not a drift-only check: enabling CAPTCHA without a secret would
    // break or bypass the challenge even if the baseline already had that state.
    if (after.security_captcha_enabled === true && after.captcha_secret_present !== true) {
      add("CRITICAL", "auth", "CAPTCHA is enabled but no CAPTCHA secret is configured");
    }
    // Known open Dashboard hardening gaps — tracked, not conflated with drift.
    const gaps = authTarget ?? defaultAuthGaps(after);
    for (const gap of gaps) add("WARN", "auth-hardening", gap);
  }

  // ── Time-aware privileged account review ────────────────────────────────
  const graceEnd = cPolicy.grace_ends_at ? Date.parse(cPolicy.grace_ends_at) : null;
  const bAccounts = byKey(baseline.review?.privileged_accounts, "fingerprint");
  const accounts = current.review?.privileged_accounts ?? [];
  for (const account of accounts) {
    const label = `${account.fingerprint} (${(account.reasons ?? []).join("+")})`;
    if (Number(account.verified_totp) === 0) {
      const inGrace = account.in_grace === true || account.in_grace === "true";
      const expired = account.grace_forfeited === true || !inGrace || (graceEnd != null && nowMs > graceEnd);
      if (expired) add("CRITICAL", "mfa", `privileged account ${label} has NO verified TOTP outside its grace window — enrollment is now blocking; verify identity and complete enrollment`);
      else {
        const daysLeft = graceEnd ? Math.max(0, (graceEnd - nowMs) / 86_400_000).toFixed(1) : "?";
        add("WARN", "mfa", `privileged account ${label} has not enrolled TOTP yet — ${daysLeft} days of grace left (ends ${cPolicy.grace_ends_at})`);
      }
    }
    if (!bAccounts.has(account.fingerprint)) add("REVIEW", "access-review", `NEW privileged account ${label} — validate the grant in the monthly access review`);
  }
  for (const [fp, beforeAccount] of bAccounts) {
    if (!accounts.some((a) => a.fingerprint === fp)) add("INFO", "access-review", `privileged account removed since baseline: ${fp} (${(beforeAccount.reasons ?? []).join("+")})`);
  }

  // ── Activity & examination integrity signals ────────────────────────────
  const review = current.review ?? {};
  if (Number(review.mfa_events_targeting_privileged_7d) > 0) {
    add("WARN", "auth-anomaly", `${review.mfa_events_targeting_privileged_7d} MFA security event(s) targeted a privileged account in 7d — investigate recovery abuse`);
  }
  if (Number(review.mfa_recovery_failed_24h) > 25) {
    add("WARN", "auth-anomaly", `${review.mfa_recovery_failed_24h} failed MFA recovery attempts in 24h — confirm whether a scheduled rehearsal explains them`);
  }
  const integrity = review.exam_integrity ?? {};
  if (Number(integrity.impossible_scores) > 0) add("CRITICAL", "exam-integrity", `${integrity.impossible_scores} attempt(s) carry a score outside [0, max_score] — possible result manipulation`);
  if (Number(integrity.submitted_before_start) > 0) add("WARN", "exam-integrity", `${integrity.submitted_before_start} attempt(s) submitted before their start time — clock/integrity anomaly`);
  add("INFO", "metrics", `audit_24h=${review.audit_24h_total} · grade_changes_24h=${integrity.grade_changes_24h} · score_adjustments_24h=${integrity.score_adjustments_24h} · proctoring_incidents_24h=${integrity.proctoring_incidents_24h} · unresolved_security_incidents=${integrity.security_incidents_unresolved} · open_live_rooms=${integrity.live_rooms_open} · exam_security_actions_24h=${integrity.security_actions_24h}`);

  const failed = findings.some((f) => f.severity === "CRITICAL" || f.severity === "REVIEW");
  if (!findings.some((f) => f.severity === "CRITICAL" || f.severity === "REVIEW")) {
    findings.unshift({ severity: "PASS", area: "drift", message: "no unreviewed RLS / RPC / storage / grant / MFA-policy drift against the approved baseline" });
  }
  return {
    failed,
    counts: Object.fromEntries(["CRITICAL", "REVIEW", "WARN", "INFO", "PASS"].map((s) => [s, findings.filter((f) => f.severity === s).length])),
    findings,
  };
}

export function defaultAuthGaps(auth) {
  const gaps = [];
  if (Number(auth.password_min_length) < 12) gaps.push(`OPEN Dashboard task: password_min_length=${auth.password_min_length} (target >= 12)`);
  if (auth.password_hibp_enabled !== true) gaps.push("OPEN Dashboard task: HaveIBeenPwned compromised-password protection is off");
  for (const key of AUTH_CONFIG_KEYS.filter((k) => k.startsWith("mailer_notifications_"))) {
    if (auth[key] !== true) gaps.push(`OPEN Dashboard task: security notification ${key} is off`);
  }
  if (auth.security_captcha_enabled !== true) gaps.push("OPEN task: CAPTCHA disabled (requires provider keys — do NOT enable unconfigured)");
  if (auth.smtp_credentials_present !== true) gaps.push("OPEN task: custom SMTP not configured (built-in email rate limit applies)");
  if (/(^|,)\s*http:\/\/(localhost|127\.0\.0\.1)(:|\/|,|$)/.test(auth.uri_allow_list ?? "")) {
    gaps.push("OPEN Dashboard review: Auth redirect allowlist includes loopback http://localhost — prefer a separate local Supabase project and remove it from production if unused");
  }
  if (auth.security_update_password_require_current_password !== true) {
    gaps.push("OPEN Dashboard review: password change does not require the current password (validate recovery/session UX before enabling)");
  }
  return gaps;
}

export function formatDriftReport({ baseline, current, result }) {
  const lines = [
    `## Supabase security baseline review — ${new Date().toISOString()}`,
    "",
    `- Baseline captured: \`${baseline.captured_at}\` · Current snapshot: \`${current.captured_at}\``,
    `- Verdict: **${result.failed ? "ACTION REQUIRED" : "NO UNREVIEWED DRIFT"}** — ` +
      Object.entries(result.counts).filter(([, n]) => n > 0).map(([s, n]) => `${s}=${n}`).join(", "),
    "",
    "| Severity | Area | Finding |",
    "|---|---|---|",
    ...result.findings.map((f) => `| ${f.severity} | ${f.area} | ${f.message.replace(/\|/g, "\\|")} |`),
    "",
    "Re-baselining is a deliberate, reviewed action: confirm each REVIEW item is an intended migration/config change, then regenerate `security/baseline/supabase-security-baseline.json` in the same PR.",
    "",
  ];
  return lines.join("\n");
}

function argValue(argv, flag, fallback = null) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : fallback;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const [cmd, ...rest] = process.argv.slice(2);
  try {
    if (cmd === "snapshot") {
      const input = rest.find((a) => !a.startsWith("--") && rest[rest.indexOf(a) - 1] !== "--out" && rest[rest.indexOf(a) - 1] !== "--auth-config");
      if (!input) throw new Error("usage: supabase-baseline.mjs snapshot <raw.json> --out <baseline.json> [--auth-config auth.json]");
      const authPath = argValue(rest, "--auth-config");
      const normalised = normaliseBaseline(JSON.parse(readFileSync(input, "utf8")), {
        authConfig: authPath ? JSON.parse(readFileSync(authPath, "utf8")) : null,
      });
      const out = argValue(rest, "--out", DEFAULT_BASELINE_PATH);
      mkdirSync(dirname(out), { recursive: true });
      writeFileSync(out, `${JSON.stringify(normalised, null, 2)}\n`);
      console.log(`SUPABASE BASELINE SNAPSHOT written to ${out} (captured_at=${normalised.captured_at})`);
    } else if (cmd === "diff") {
      const baselinePath = argValue(rest, "--baseline", DEFAULT_BASELINE_PATH);
      const currentPath = argValue(rest, "--current");
      if (!currentPath) throw new Error("usage: supabase-baseline.mjs diff --current <raw-or-baseline.json> [--baseline path] [--out report.md] [--now ISO]");
      const baseline = assertBaselineShape(JSON.parse(readFileSync(baselinePath, "utf8")));
      const authPath = argValue(rest, "--auth-config");
      const current = normaliseBaseline(JSON.parse(readFileSync(currentPath, "utf8")), {
        authConfig: authPath ? JSON.parse(readFileSync(authPath, "utf8")) : null,
      });
      // If the baseline tracks Auth config, a live diff MUST supply it too —
      // silently skipping the Auth section would be a monitoring blind spot.
      if (baseline.config.auth_config && !current.config.auth_config) {
        throw new Error("baseline includes auth_config but --auth-config was not supplied: refusing to report an incomplete check as green");
      }
      const nowArg = argValue(rest, "--now");
      const result = evaluateBaseline({ baseline, current, now: nowArg ? new Date(nowArg) : new Date() });
      const report = formatDriftReport({ baseline, current, result });
      for (const f of result.findings) console.log(`${f.severity} [${f.area}] ${f.message}`);
      const out = argValue(rest, "--out");
      if (out) { mkdirSync(dirname(out), { recursive: true }); writeFileSync(out, report); }
      if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, report, { flag: "a" });
      console.log(`SUPABASE DRIFT: ${result.failed ? "ACTION REQUIRED" : "CLEAN"} (${JSON.stringify(result.counts)})`);
      if (result.failed) process.exitCode = 1;
    } else if (cmd === "query") {
      process.stdout.write(readFileSync(new URL("./sql/security-baseline.sql", import.meta.url), "utf8"));
    } else {
      throw new Error("commands: snapshot | diff | query");
    }
  } catch (error) {
    console.error(`SUPABASE BASELINE ERROR: ${error?.message ?? error}`);
    process.exitCode = 1;
  }
}
