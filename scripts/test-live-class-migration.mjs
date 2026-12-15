#!/usr/bin/env node
/**
 * LIVE CLASS MIGRATION — static security suite (runs without a database).
 *
 * Asserts that supabase/migrations/20261217090000_live_class_module.sql
 * implements every mandated security correction:
 *   1. access tokens live only in a server-only credential table
 *   2. students cannot SELECT the participant base table (safe view only)
 *   3. recording access requires verified attendance, not invitation status
 *   4. composite foreign keys bind child rows to the same class
 *   5. explicit REVOKE/GRANT reduce privileges to SELECT-only; helpers are
 *      hardened and not executable by anon/PUBLIC
 *   6. structural preconditions for the RLS authorization test harness
 * Plus: the file is additive-only (no existing object modified).
 *
 * The DB-level counterpart (scripts/test-live-class-rls.sql) executes the
 * live authorization attempts once the migration is approved and applied.
 */
import { readFileSync } from "node:fs";

const path = "supabase/migrations/20261217090000_live_class_module.sql";
const sql = readFileSync(path, "utf8");
let passed = 0;
const failures = [];
const ok = (cond, msg) => {
  if (cond) passed += 1;
  else failures.push(msg);
};

const lower = sql.toLowerCase();
const policyBody = (name) => {
  const re = new RegExp(`create policy ${name} on[\\s\\S]*?using \\(([\\s\\S]*?)\\);`, "i");
  const m = sql.match(re);
  return m ? m[1] : null;
};

/* ── Architecture: 8 module tables + server-only credential store ──── */
const MODULE_TABLES = [
  "live_classes",
  "live_class_invitations",
  "live_class_participants",
  "live_class_attendance",
  "live_class_messages",
  "live_class_whiteboard_documents",
  "live_class_recordings",
  "live_class_events",
];
for (const t of MODULE_TABLES) {
  ok(new RegExp(`create table public\\.${t}\\b`).test(sql), `table ${t} must exist`);
}
ok(/create table public\.live_class_participant_credentials\b/.test(sql),
  "server-only credential table must exist (correction 1)");

/* ── Correction 1: tokens never on the participant row ──────────────── */
const participantBlock = sql.slice(sql.indexOf("create table public.live_class_participants"),
  sql.indexOf("create table public.live_class_participant_credentials"));
ok(!participantBlock.includes("access_token"),
  "live_class_participants must NOT contain an access_token column");
const credBlock = sql.slice(sql.indexOf("create table public.live_class_participant_credentials"),
  sql.indexOf("create table public.live_class_attendance"));
ok(credBlock.includes("access_token uuid not null unique"),
  "credential table must own the unique access_token");
ok(/alter table public\.live_class_participant_credentials enable row level security/.test(sql),
  "credential table must enable RLS");
const credPolicies = sql.match(/create policy \w+ on public\.live_class_participant_credentials/g);
ok(!credPolicies, "credential table must have ZERO client policies (deny-by-default)");
const sqlNoComments = sql.replace(/--[^\n]*/g, "");
ok(!/grant select on[\s\S]{0,4000}live_class_participant_credentials/.test(sqlNoComments.replace(/revoke[\s\S]*?;/g, "")),
  "no SELECT grant may mention the credential table");
ok(/revoke all on[\s\S]*?live_class_participant_credentials[\s\S]*?from anon, authenticated/.test(sql),
  "credential table privileges must be revoked for anon and authenticated");

/* ── Correction 2: participant visibility ───────────────────────────── */
const lcp = policyBody("lcp_select");
ok(lcp !== null, "lcp_select policy must exist");
ok(lcp && !lcp.includes("user_id = auth.uid()"),
  "lcp_select must NOT grant students their row — teachers/admins only (correction 2)");
ok(lcp && lcp.includes("can_teach_live_class"),
  "lcp_select must be restricted to the teacher set of the class org");
ok(/create view public\.live_class_participants_safe as/i.test(sql),
  "safe roster view must exist");
const viewBlock = sql.slice(sql.indexOf("create view public.live_class_participants_safe"));
const viewSelectList = viewBlock.slice(viewBlock.indexOf("select") + 6, viewBlock.indexOf("from public.live_class_participants"));
const exposedCols = viewSelectList.split(",").map((item) => {
  const t = item.trim();
  const asMatch = t.match(/\bas\s+(\w+)\s*$/i);
  if (asMatch) return asMatch[1];
  const colMatch = t.match(/p\.(\w+)\s*$/);
  return colMatch ? colMatch[1] : t;
});
for (const forbidden of ["access_token", "identity", "guest_name", "user_id", "created_at", "updated_at"]) {
  ok(!exposedCols.includes(forbidden), `safe view must not expose column ${forbidden}`);
}
ok(!/p\.(access_token|identity|guest_name)/.test(viewSelectList),
  "safe view must not even reference identity/guest_name/token fields");
ok(exposedCols.includes("display_name") && exposedCols.includes("is_self"),
  "safe view must expose minimal roster fields (display_name, is_self, …)");
ok(/grant select on public\.live_class_participants_safe to authenticated/.test(sql),
  "safe view must be granted to authenticated");
const viewRevoke = "revoke all on public.live_class_participants_safe from PUBLIC, anon, authenticated";
ok(sql.includes(viewRevoke),
  "safe view must revoke ALL from PUBLIC, anon AND authenticated (view-owner write path)");
const viewRevokeIdx = sql.indexOf(viewRevoke);
const viewGrantIdx = sql.indexOf("grant select on public.live_class_participants_safe to authenticated");
ok(viewRevokeIdx >= 0 && viewGrantIdx > viewRevokeIdx,
  "view revoke must precede the SELECT grant (grant adds only SELECT back)");
ok(!/grant (insert|update|delete|all)[\s\S]{0,400}live_class_participants_safe/i.test(sqlNoComments),
  "no write grant may ever mention the safe view");
const viewWhere = viewBlock.slice(viewBlock.indexOf("where"), viewBlock.indexOf("$$") > 0 ? viewBlock.indexOf("$$") : viewBlock.length);
ok(viewWhere.includes("is_live_class_participant") && viewWhere.includes("can_teach_live_class"),
  "safe view rows must be filtered to the caller's own classes (participants or teachers)");

/* ── Correction 3: recording access = verified attendance ───────────── */
const lcr = policyBody("lcr_select");
ok(lcr !== null, "lcr_select policy must exist");
ok(lcr && !lcr.includes("has_attended_live_class"),
  "base recordings policy must NOT expose rows to students (final correction 1: students use the safe view)");
ok(lcr && !lcr.includes("is_live_class_participant") && !lcr.includes("can_use_live_class_room"),
  "base recordings policy must not accept any participant status");
ok(lcr && lcr.includes("can_teach_live_class"),
  "teachers/authorized admins must retain base recording access (management fields)");
// Attendance gating (correction 3) now lives on the student-facing view.
const recViewIdx = sql.indexOf("create view public.live_class_recordings_safe");
ok(recViewIdx > 0, "recordings safe view must exist (final correction 1)");
const recViewBlock = sql.slice(recViewIdx, sql.indexOf("EXPLICIT PRIVILEGES"));
ok(recViewBlock.includes("has_attended_live_class"),
  "recordings safe view must require verified attendance (correction 3 preserved)");
const attended = sql.slice(sql.indexOf("function public.has_attended_live_class"));
const attendedBody = attended.slice(0, attended.indexOf("$$;", attended.indexOf("$$") + 2));
ok(attendedBody.includes("a.joins > 0"), "attendance helper must require joins > 0");
ok(attendedBody.includes("first_joined_at"), "attendance helper must require a real join timestamp");
ok(/p\.status in \('admitted', 'left'\)/.test(attendedBody),
  "attendance helper must exclude removed/denied/invited/waiting participants");

/* ── Final correction 1: recordings safe-view surface ─────────────── */
{
  const recView = sql.slice(sql.indexOf("create view public.live_class_recordings_safe"));
  const recSelectList = recView.slice(recView.indexOf("select") + 6, recView.indexOf("from public.live_class_recordings r"));
  const recExposed = recSelectList.split(",").map((item) => {
    const t = item.trim();
    const asMatch = t.match(/\bas\s+(\w+)\s*$/i);
    if (asMatch) return asMatch[1];
    const colMatch = t.match(/r\.(\w+)\s*$/);
    return colMatch ? colMatch[1] : t;
  });
  const EXPECTED_REC_COLS = ["id", "class_id", "status", "duration_seconds", "started_at", "completed_at", "created_at"];
  ok(JSON.stringify([...recExposed].sort()) === JSON.stringify([...EXPECTED_REC_COLS].sort()),
    `recordings safe view must expose exactly the playback metadata columns (got: ${recExposed.join(", ")})`);
  for (const forbidden of ["storage_path", "egress_id", "error", "created_by", "updated_at"]) {
    ok(!recExposed.includes(forbidden), `recordings safe view must not expose ${forbidden}`);
    ok(!recSelectList.includes(`r.${forbidden}`), `recordings safe view must not even reference ${forbidden}`);
  }
  const recRevoke = "revoke all on public.live_class_recordings_safe from PUBLIC, anon, authenticated";
  ok(sql.includes(recRevoke), "recordings safe view must revoke ALL from PUBLIC, anon and authenticated");
  const recRevokeIdx = sql.indexOf(recRevoke);
  const recGrantIdx = sql.indexOf("grant select on public.live_class_recordings_safe to authenticated");
  ok(recRevokeIdx >= 0 && recGrantIdx > recRevokeIdx,
    "recordings view revoke must precede the SELECT grant");
  ok(!/grant (insert|update|delete|all)[\s\S]{0,400}live_class_recordings_safe/i.test(sqlNoComments),
    "no write grant may ever mention the recordings safe view");
}

/* ── Final correction 2: chat/whiteboard admission gating ──────────── */
for (const fn of ["lcm_select", "lcw_select"]) {
  const body = policyBody(fn);
  ok(body !== null, `${fn} must exist`);
  ok(body && body.includes("can_use_live_class_room"),
    `${fn} must require ADMITTED status for live access (final correction 2)`);
  ok(body && body.includes("can_read_live_class_history"),
    `${fn} must provide the explicitly scoped historical read after the class ends`);
  ok(body && !body.includes("is_live_class_participant"),
    `${fn} must NOT use the broad invited/waiting helper`);
}
{
  const live = sql.slice(sql.indexOf("function public.can_use_live_class_room"));
  const liveBody = live.slice(0, live.indexOf("$$;", live.indexOf("$$") + 2));
  ok(/p\.status = 'admitted'/.test(liveBody), "live-room helper must match only status='admitted'");
  ok(/join public\.live_classes c on c\.id = p\.class_id/.test(liveBody),
    "live-room helper must join the class to check its lifecycle");
  ok(/c\.status = 'live'/.test(liveBody),
    "live-room helper must require the class lifecycle status 'live' (final check)");
  // Cross-check: the value the helper demands must exist in the schema CHECK.
  const lifecycle = (sql.match(/status text not null default 'draft'\s*check \(status in \(([^)]+)\)\)/) || [])[1] || "";
  ok(lifecycle.includes("'live'") && lifecycle.includes("'completed'") && lifecycle.includes("'cancelled'"),
    "schema lifecycle CHECK must define the states the helpers rely on");
  const liveOnly = !/c\.status in \(/.test(liveBody) && !/c\.status <>/.test(liveBody);
  ok(liveOnly, "live-room helper must demand the EXACT active state, not a range");
  const hist = sql.slice(sql.indexOf("function public.can_read_live_class_history"));
  const histBody = hist.slice(0, hist.indexOf("$$;", hist.indexOf("$$") + 2));
  ok(/p\.status = 'left'/.test(histBody), "history helper must match only status='left'");
  ok(/c\.status in \('completed', 'cancelled'\)/.test(histBody),
    "history helper must require the class to have ended");
  ok(!/p\.status in \('invited', 'waiting'/.test(histBody),
    "history helper must never include invited/waiting");
}
// The broad helper stays for class visibility only — verify its call sites.
{
  const broadUses = [...sql.matchAll(/is_live_class_participant\(/g)].length;
  // definition + lc_select + participants-safe view + EXECUTE revoke + EXECUTE
  // grant = 5. Any additional use (e.g. in messages/whiteboard policies) would
  // push this over — and those bodies are asserted separately above.
  ok(broadUses === 5,
    `is_live_class_participant must appear only in its definition, class visibility, roster view and EXECUTE statements (found ${broadUses})`);
}

/* ── Correction 4: composite foreign keys (same-class integrity) ────── */
ok(/constraint live_class_participants_id_class_uq unique \(id, class_id\)/.test(sql),
  "participants must expose unique (id, class_id) as composite-FK parent");
const compositeChildren = ["live_class_attendance", "live_class_messages", "live_class_events", "live_class_participant_credentials"];
for (const t of compositeChildren) {
  const block = sql.slice(sql.indexOf(`create table public.${t}`));
  ok(/foreign key \(participant_id, class_id\)\s*references public\.live_class_participants \(id, class_id\)/.test(block),
    `${t} must have a composite FK to participants (id, class_id)`);
}
ok(/unique \(participant_id\)/.test(sql.slice(sql.indexOf("create table public.live_class_attendance"))),
  "attendance must stay one-row-per-participant");

/* ── Correction 5: explicit privileges + hardened helpers ───────────── */
const privSection = sql.slice(sql.indexOf("EXPLICIT PRIVILEGES"));
ok(privSection.length > 0, "explicit privileges section must exist");
for (const t of [...MODULE_TABLES, "live_class_participant_credentials"]) {
  ok(new RegExp(`revoke all on[\\s\\S]*?public\\.${t}[\\s\\S]*?from anon, authenticated`).test(privSection) ||
     /revoke all on public\.live_classes,[\s\S]*?from anon, authenticated/.test(privSection) && privSection.includes(`public.${t}`),
    `revoke must cover ${t}`);
}
ok(!/grant (insert|update|delete|all)/i.test(privSection.replace(/revoke[\s\S]*?;/g, "")),
  "no INSERT/UPDATE/DELETE/ALL grant may exist for clients");
const grantBlock = (privSection.match(/grant select on[\s\S]*?to authenticated;/) || [""])[0];
for (const t of MODULE_TABLES) {
  ok(grantBlock.includes(`public.${t}`), `SELECT must be granted on ${t}`);
}
ok(!grantBlock.includes("participant_credentials"), "SELECT must not be granted on the credential table");
for (const fn of ["is_live_class_participant", "can_teach_live_class", "has_attended_live_class",
                  "can_use_live_class_room", "can_read_live_class_history"]) {
  const def = sql.slice(sql.indexOf(`function public.${fn}`));
  const body = def.slice(0, def.indexOf("$$;", def.indexOf("$$") + 2));
  ok(/security definer/.test(body), `${fn} must be security definer`);
  ok(/set search_path = public/.test(body), `${fn} must pin search_path`);
  ok(/returns boolean/.test(body), `${fn} must return boolean only`);
}
const execRevoke = (sql.match(/revoke execute on function[\s\S]*?from public, anon;/) || [""])[0];
ok(execRevoke.includes("can_use_live_class_room") && execRevoke.includes("can_read_live_class_history")
   && execRevoke.includes("is_live_class_participant"),
  "helper EXECUTE must be revoked from PUBLIC and anon for ALL five helpers");
ok(/grant execute on function public\.is_live_class_participant[\s\S]*?to authenticated, service_role/.test(sql),
  "helper EXECUTE must be granted only to authenticated and service_role");

/* ── Correction 6: harness preconditions + additivity ───────────────── */
for (const fn of ["lc_select", "lci_select", "lcp_select", "lca_select", "lcm_select", "lcw_select", "lcr_select", "lce_select"]) {
  ok(policyBody(fn) !== null, `policy ${fn} must exist for the RLS test harness`);
}
ok(/enable row level security/.test(sql) && (sql.match(/enable row level security/g) || []).length === 9,
  "all 9 tables must enable RLS");
// Additive-only: never touch existing objects
const allowedObjects = [...MODULE_TABLES, "live_class_participant_credentials", "live_class_participants_safe",
  "live_class_recordings_safe", "is_live_class_participant", "can_teach_live_class", "has_attended_live_class",
  "can_use_live_class_room", "can_read_live_class_history"];
const touched = [...sql.matchAll(/(?:create|alter|drop)\s+(?:or replace\s+)?(?:table|policy|view|function)\s+(?:public\.)?([\w_]+)/gi)]
  .map((m) => m[1]);
for (const obj of touched) {
  const isNewPolicy = /^(lc|lci|lcp|lca|lcm|lcw|lcr|lce)_select$/.test(obj);
  ok(allowedObjects.includes(obj) || obj === "supabase_realtime" || isNewPolicy,
    `migration must not touch existing object: ${obj}`);
}
ok(!/drop\s+(table|policy|view|function)/i.test(sql), "migration must contain no DROP statements");
ok(!/alter\s+table\s+public\.(?!live_class)/i.test(sql), "migration must not ALTER any existing table");
// Lifecycle & room-name guards intact
ok(/status in \('draft', 'scheduled', 'waiting', 'live', 'completed', 'cancelled'\)/.test(sql),
  "six-state lifecycle CHECK must be intact");
ok(/room_name like 'class-%'/.test(sql), "room names must stay in the class-* namespace");
// Realtime publication guarded additions
ok(/begin\s+alter publication supabase_realtime add table public\.live_class_messages;\s*exception when duplicate_object then null;\s*end;/i.test(sql),
  "messages realtime publication add must be duplicate-safe");

const total = passed + failures.length;
for (const f of failures) console.error("✗ " + f);
console.log(`\nlive-class-migration security: ${passed}/${total} checks passed${failures.length ? ` (${failures.length} FAILED)` : ""}`);
process.exit(failures.length ? 1 : 0);
