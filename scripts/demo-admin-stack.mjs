#!/usr/bin/env node
/**
 * The EPHEMERAL Supabase stack behind the Super Admin live demo (CI only).
 *
 *   SUPABASE_BIN=/path/to/supabase node scripts/demo-admin-stack.mjs start
 *   SUPABASE_BIN=/path/to/supabase node scripts/demo-admin-stack.mjs stop
 *
 * start
 *   1. `supabase init` in a scratch directory OUTSIDE the repository. The
 *      repository's supabase/ folder is only read: no config.toml is added,
 *      so nothing changes for Supabase branching or for any hosted project.
 *   2. Config: TOTP MFA on (the platform requires it of every super admin);
 *      Studio, the mail catcher, edge functions and analytics off; no seed.
 *   3. `supabase start` on that empty project (the CLI runs its own auth,
 *      storage and realtime schema jobs), then every numbered migration of
 *      supabase/migrations in version order through psql: each file in one
 *      transaction unless it manages its own BEGIN/COMMIT, as the CLI does.
 *      ROLLBACK_* files are not migrations and are skipped. The first failure
 *      stops everything and names the file.
 *   4. PostgREST reloads its schema; waits until the API serves the tables.
 *   5. Hands the LOCAL stack's URL and keys to the next workflow steps through
 *      $GITHUB_ENV, masked in the log. The CLI generates these keys for this
 *      throwaway database; no repository secret is involved.
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const BIN = process.env.SUPABASE_BIN || "supabase";
const DIR = process.env.DEMO_STACK_DIR || path.join(process.env.RUNNER_TEMP || os.tmpdir(), "evalora-admin-stack");
const MIGRATIONS = path.join(root, "supabase", "migrations");

/**
 * Objects the migration chain USES but never CREATES — they exist only in the
 * production database, created by migrations that are in production's history
 * but not in the repository (pre-existing drift, found by this demo). A
 * database built from the repository alone cannot apply the chain without
 * them. Each definition below was copied VERBATIM from production's catalog by
 * a read-only query (pg_get_functiondef / information_schema / pg_constraint;
 * nothing was written). The stack creates each one right before the first
 * migration that needs it, only if absent, and discloses it. CI-only on
 * purpose: production already has these objects, and shipping them as a
 * migration would replay them against production on merge.
 */
export const PRODUCTION_ONLY_OBJECTS = [
  {
    object: "public.org_has_feature(uuid, text)",
    before: "20261125220000_exam_disk_io_and_rls_hotpath_hardening.sql",
    needed: "public.entitled_org_ids() is LANGUAGE sql: its body, which calls org_has_feature, is validated when it is created",
    definition: "production's function, verbatim (pg_get_functiondef): super admin → true; inactive organisation → false; otherwise the platform feature flags and org_entitlement_limits(); unknown feature → false",
    probe: "select to_regprocedure('public.org_has_feature(uuid,text)') is not null",
    sql: `CREATE OR REPLACE FUNCTION public.org_has_feature(p_org uuid, p_feature text)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_limits jsonb;
  v_flags jsonb := '{}'::jsonb;
  v_status text;
begin
  if p_org is null then return false; end if;
  if auth.uid() is not null and public.is_super_admin() then return true; end if;

  select status into v_status from public.organizations where id = p_org;
  if not found or v_status <> 'active' then return false; end if;

  select coalesce(value, '{}'::jsonb) into v_flags
    from public.platform_settings where key = 'features' limit 1;
  v_flags := coalesce(v_flags, '{}'::jsonb);
  v_limits := public.org_entitlement_limits(p_org);

  case p_feature
    when 'question_bank' then
      return coalesce((v_limits ->> 'max_questions')::integer, -1) <> 0;
    when 'quiz_management' then
      return coalesce((v_limits ->> 'max_quizzes')::integer, -1) <> 0;
    when 'live_competitions' then
      return coalesce((v_flags ->> 'live_quizzes')::boolean, true)
        and coalesce((v_limits ->> 'max_quizzes')::integer, -1) <> 0
        and coalesce((v_limits ->> 'max_participants_per_session')::integer, -1) <> 0;
    when 'examinations' then
      return coalesce((v_flags ->> 'examinations')::boolean, true)
        and coalesce((v_limits ->> 'max_exams')::integer, -1) <> 0;
    when 'proctoring' then
      return coalesce((v_flags ->> 'proctoring')::boolean, true)
        and coalesce((v_limits ->> 'proctoring')::boolean, false);
    when 'reports_analytics' then
      return coalesce((v_limits ->> 'advanced_reports')::boolean, false);
    when 'institutional_administration' then
      return coalesce((v_limits ->> 'institutional')::boolean, false);
    when 'imports_exports' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'advanced_reports')::boolean, false);
    when 'central_asset_management' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'central_asset_management')::boolean, false);
    when 'multi_class_operations' then
      return coalesce((v_limits ->> 'institutional')::boolean, false)
        or coalesce((v_limits ->> 'multi_class_operations')::boolean, false);
    when 'premium_exam_experience' then
      return coalesce((v_limits ->> 'premium_exam_experience')::boolean, false)
        or coalesce((v_limits ->> 'exam_duplicate_protection')::boolean, false)
        or coalesce((v_limits ->> 'exam_language_lock')::boolean, false)
        or coalesce((v_limits ->> 'floating_calculator')::boolean, false)
        or coalesce((v_limits ->> 'interactive_math_tools')::boolean, false)
        or coalesce((v_limits ->> 'premium_math_interface')::boolean, false);
    else
      return false;
  end case;
end $function$
;`,
  },
  {
    object: "public.proctoring_incidents.session_id (column)",
    before: "20261125220000_exam_disk_io_and_rls_hotpath_hardening.sql",
    needed: "its RLS block ALTERs the pi_select policy, whose expression reads proctoring_incidents.session_id",
    definition:
      "production's column (information_schema + pg_constraint): uuid, nullable, FOREIGN KEY → quiz_sessions(id) ON DELETE CASCADE. Production's live-quiz CHECK on the same table is not copied: it needs quiz_id and participant_id, which no migration uses",
    probe:
      "select exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'proctoring_incidents' and column_name = 'session_id')",
    sql: `alter table public.proctoring_incidents
  add column session_id uuid references public.quiz_sessions(id) on delete cascade;`,
  },
  {
    object: "public.regrade_myp_version_c (table)",
    before: "20261201141000_harden_regrade_support_table.sql",
    needed: "that migration REVOKEs privileges on it unconditionally",
    definition: "production's columns, types, nullability and defaults (information_schema); empty; constraints not copied (no migration uses them)",
    probe: "select to_regclass('public.regrade_myp_version_c') is not null",
    sql: `create table public.regrade_myp_version_c (
  id uuid not null default gen_random_uuid(),
  exam_code text not null,
  exam_id uuid not null,
  answer_id uuid not null,
  attempt_id uuid not null,
  question_number text not null,
  part_id text not null,
  part_points numeric not null,
  rule_code text not null,
  rule_note text not null,
  student_text text,
  old_points numeric,
  new_points numeric,
  applied boolean not null default false,
  created_at timestamp with time zone not null default now()
);`,
  },
];

/** Production-only objects the chain mentions that a fresh database never reaches (disclosed, not provided). */
export const PRODUCTION_ONLY_NOT_NEEDED = [
  "public.org_has_storage(uuid) — called only inside public.enforce_org_storage_quota(), whose storage.objects trigger is not in the migrations either",
];

/** A GitHub annotation carrying the tail of an output (newlines encoded). */
export function annotate(title, text, lines = 25, from = "tail") {
  const kept = String(text ?? "")
    .split("\n")
    .filter((l) => l.trim());
  const tail = (from === "head" ? kept.slice(0, lines) : kept.slice(-lines)).join("\n");
  const enc = (v) => v.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
  console.log(`::error title=${enc(title).replace(/[:,]/g, " ")}::${enc(tail || title)}`);
}

function run(file, args, { capture = false, env = process.env } = {}) {
  const res = spawnSync(file, args, {
    cwd: DIR,
    env,
    encoding: "utf8",
    stdio: capture ? ["ignore", "pipe", "pipe"] : ["ignore", "inherit", "inherit"],
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) throw res.error;
  return res;
}
function must(label, res) {
  if (res.status !== 0) {
    if (res.stdout) process.stdout.write(res.stdout.slice(-4000));
    if (res.stderr) process.stderr.write(res.stderr.slice(-4000));
    annotate(`${label} failed (exit ${res.status})`, `${res.stdout ?? ""}\n${res.stderr ?? ""}`);
    throw new Error(`${label} failed (exit ${res.status})`);
  }
  return res;
}

/** Set `key = value` inside `[section]`; fail loudly if the template moved. */
export function patchConfig(text, wanted) {
  const lines = text.split("\n");
  const done = new Set();
  let section = "";
  for (let i = 0; i < lines.length; i += 1) {
    const header = /^\s*\[([^\]]+)\]\s*$/.exec(lines[i]);
    if (header) {
      section = header[1].trim();
      continue;
    }
    const kv = /^(\s*)([a-z_]+)(\s*=\s*)(.*)$/.exec(lines[i]);
    if (!kv || !wanted[section] || !(kv[2] in wanted[section])) continue;
    lines[i] = `${kv[1]}${kv[2]}${kv[3]}${wanted[section][kv[2]]}`;
    done.add(`${section}.${kv[2]}`);
  }
  const missing = Object.entries(wanted).flatMap(([s, kvs]) => Object.keys(kvs).map((k) => `${s}.${k}`)).filter((k) => !done.has(k));
  if (missing.length) throw new Error(`config.toml has no ${missing.join(", ")} (CLI template changed?)`);
  return lines.join("\n");
}

const CONFIG = {
  studio: { enabled: "false" },
  local_smtp: { enabled: "false" },
  edge_runtime: { enabled: "false" },
  analytics: { enabled: "false" },
  "db.seed": { enabled: "false" },
  "auth.mfa.totp": { enroll_enabled: "true", verify_enabled: "true" },
};

/** Numbered migrations, in version order (what `supabase db push` applies). */
export function migrationFiles(names) {
  return names
    .filter((f) => /^[0-9]+_.+\.sql$/.test(f))
    .sort((a, b) => {
      const va = a.split("_")[0];
      const vb = b.split("_")[0];
      return va === vb ? (a < b ? -1 : 1) : va < vb ? -1 : 1;
    });
}
/** Files that open their own transaction must not be wrapped in another one. */
export const managesOwnTransaction = (sql) => /^\s*(begin|start transaction)\s*;/im.test(sql) || /^\s*commit\s*;/im.test(sql);

/**
 * psql's errors, as printed with VERBOSITY=verbose and --echo-errors:
 *   psql:<file>:<line>: ERROR:  <SQLSTATE>: <message>
 *   DETAIL / CONTEXT / LOCATION lines
 *   psql:<file>:<line>: STATEMENT:  <the failed command, possibly multi-line>
 */
export function parsePsqlErrors(stderr) {
  const lines = String(stderr ?? "").split("\n");
  const errors = [];
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^psql:.*?:(\d+): ERROR:\s+(?:([0-9A-Z]{5}):\s+)?(.*)$/.exec(lines[i]);
    if (!m) continue;
    const context = [];
    let j = i + 1;
    for (; j < lines.length && !/^psql:/.test(lines[j]); j += 1) context.push(lines[j]);
    let statement = "";
    const st = j < lines.length ? /^psql:.*?:\d+: STATEMENT:\s+(.*)$/.exec(lines[j]) : null;
    if (st) {
      const body = [st[1]];
      for (j += 1; j < lines.length && !/^psql:/.test(lines[j]); j += 1) body.push(lines[j]);
      statement = body.join("\n").trim();
    }
    errors.push({ line: Number(m[1]), sqlstate: m[2] ?? "", message: m[3].trim(), context: context.join("\n"), statement });
    i = j - 1;
  }
  return errors;
}

/** What kind of command failed: data (DML), an anonymous DO block, or schema (anything else). */
export function statementKind(statement) {
  const head = String(statement ?? "").replace(/^\s*(?:--[^\n]*\n\s*|\/\*[\s\S]*?\*\/\s*)*/, "");
  if (/^(insert|update|delete|merge|with|select)\b/i.test(head)) return "dml";
  if (/^do\b/i.test(head)) return "do";
  return head ? "schema" : "unknown";
}

/**
 * A refusal caused by production DATA being absent — on an empty database it
 * always is. Only DATA commands qualify, and only for data reasons: an
 * INSERT/UPDATE/DELETE (or a DO block) rejected by an integrity constraint
 * (SQLSTATE class 23: the tenant, class or paper it references does not
 * exist), by a RAISE (a guard, or a trigger on the data), or by a strict
 * SELECT INTO finding no row. Every schema command must apply: a syntax
 * error, a missing relation, column or function, a duplicate object — or any
 * failure whose statement is unknown — still fails the stack.
 */
export function isDataPreconditionError(e) {
  const kind = statementKind(e.statement);
  if (kind !== "dml" && kind !== "do") return false;
  const integrity = /^23/.test(e.sqlstate);
  const raised = e.sqlstate === "P0001" || /\bat RAISE\b/.test(e.context);
  const noRows = e.sqlstate === "P0002" || /query returned no rows/.test(e.message);
  return integrity || raised || noRows;
}

/** SQLSTATEs meaning "the command references an object that does not exist". */
const MISSING_OBJECT_STATES = new Set(["42703", "42883", "42P01", "42704"]);

/**
 * Repository drift: a command (schema or data) that fails only because it
 * references a column, function, relation or type that NO migration creates.
 * Production applied the same migration successfully, so the object exists
 * there — created outside the repository (64 migrations in production's
 * history are not in the repository). The command is skipped and disclosed;
 * syntax errors, duplicates and every other SQLSTATE still fail the stack.
 */
export const isDriftError = (e) => MISSING_OBJECT_STATES.has(e.sqlstate) && statementKind(e.statement) !== "unknown";

/** Why a failed command may be left out on an empty database, or null when it may not. */
export const toleratedCause = (e) => (isDataPreconditionError(e) ? "data" : isDriftError(e) ? "drift" : null);

/** One line for a disclosed refusal: the message and its DETAIL. */
export const describeRefusal = (e) =>
  [e.sqlstate ? `${e.sqlstate}: ${e.message}` : e.message, /^DETAIL:\s+(.*)$/m.exec(e.context)?.[1]].filter(Boolean).join(" — ");

function status() {
  const res = must("supabase status", run(BIN, ["status", "-o", "json"], { capture: true }));
  const text = res.stdout;
  const json = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
  for (const k of ["API_URL", "DB_URL", "ANON_KEY", "SERVICE_ROLE_KEY"]) {
    if (!json[k]) throw new Error(`supabase status has no ${k}`);
  }
  return json;
}

async function start() {
  mkdirSync(DIR, { recursive: true });
  must("supabase --version", run(BIN, ["--version"]));
  if (!existsSync(path.join(DIR, "supabase", "config.toml"))) must("supabase init", run(BIN, ["init"]));
  const configPath = path.join(DIR, "supabase", "config.toml");
  writeFileSync(configPath, patchConfig(readFileSync(configPath, "utf8"), CONFIG));
  console.log("config: TOTP MFA on; studio, local_smtp, edge_runtime, analytics and seed off");

  const t0 = Date.now();
  const started = run(BIN, ["start"], { capture: true });
  process.stdout.write(started.stdout ?? "");
  process.stderr.write(started.stderr ?? "");
  must("supabase start", started);
  console.log(`stack started in ${Math.round((Date.now() - t0) / 1000)} s`);
  const s = status();
  const loopback = (u) => /^(postgresql|https?):\/\/([^@/]+@)?(127\.0\.0\.1|localhost):\d+/.test(u);
  if (!loopback(s.API_URL) || !loopback(s.DB_URL)) throw new Error("the stack is not on loopback; refusing to continue");

  const files = migrationFiles(readdirSync(MIGRATIONS));
  const skipped = readdirSync(MIGRATIONS).filter((f) => f.endsWith(".sql") && !files.includes(f));
  console.log(`applying ${files.length} migrations (skipped, not migrations: ${skipped.join(", ") || "none"})`);
  const pgEnv = { ...process.env, PGOPTIONS: "-c client_min_messages=warning" };
  // SQLSTATE and the failed command come with every error (see parsePsqlErrors).
  const psqlBase = [s.DB_URL, "-X", "-q", "-b", "-v", "VERBOSITY=verbose"];
  const tolerated = [];
  const retried = [];
  const provided = [];
  for (const o of PRODUCTION_ONLY_OBJECTS) {
    if (!files.includes(o.before)) throw new Error(`${o.object}: its migration ${o.before} is not in supabase/migrations`);
  }
  const t1 = Date.now();
  const explain = (e) => `line ${e.line}: ${describeRefusal(e)}\n${e.context}\nSTATEMENT: ${e.statement.slice(0, 300)}`;
  for (const [i, f] of files.entries()) {
    for (const o of PRODUCTION_ONLY_OBJECTS.filter((x) => x.before === f)) {
      const probe = must(`probe ${o.object}`, run("psql", [s.DB_URL, "-X", "-qtA", "-c", o.probe], { capture: true, env: pgEnv }));
      if (probe.stdout.trim() === "t") continue;
      must(
        `provide ${o.object} before ${f}`,
        run("psql", [...psqlBase, "-v", "ON_ERROR_STOP=1", "--single-transaction", "-c", o.sql], { capture: true, env: pgEnv }),
      );
      provided.push({ object: o.object, before: f, needed: o.needed, definition: o.definition });
      console.log(`  provided ${o.object} before ${f} (production-only; not created by the migrations)`);
    }
    const file = path.join(MIGRATIONS, f);
    const own = managesOwnTransaction(readFileSync(file, "utf8"));
    const tx = own ? [] : ["--single-transaction"];
    const res = run("psql", [...psqlBase, "-v", "ON_ERROR_STOP=1", ...tx, "-f", file], { capture: true, env: pgEnv });
    if (res.status === 0) continue;
    const first = parsePsqlErrors(res.stderr);
    if (!first.length || !first.every((e) => toleratedCause(e))) {
      process.stderr.write((res.stderr || res.stdout || "").slice(-6000));
      annotate(`migration ${i + 1}/${files.length} ${f} failed`, first.length ? first.map(explain).join("\n") : res.stderr || res.stdout, 30, first.length ? "head" : "tail");
      throw new Error(`migration ${f} failed`);
    }
    // The file rolled back as a whole (its single transaction). Re-apply it in
    // ONE transaction where each command runs under its own savepoint
    // (ON_ERROR_ROLLBACK): every schema command applies, data commands that
    // the empty database refuses are rolled back alone, and transaction-scoped
    // state (SET LOCAL, ON COMMIT DROP temp tables) behaves as written.
    const retry = run("psql", [...psqlBase, "-v", "ON_ERROR_ROLLBACK=on", ...tx, "-f", file], { capture: true, env: pgEnv });
    const errors = parsePsqlErrors(retry.stderr);
    const hard = errors.filter((e) => !toleratedCause(e));
    if (retry.status !== 0 || hard.length) {
      process.stderr.write((retry.stderr || retry.stdout || "").slice(-6000));
      annotate(`migration ${i + 1}/${files.length} ${f} failed on retry`, hard.length ? hard.map(explain).join("\n") : retry.stderr, 30, hard.length ? "head" : "tail");
      throw new Error(`migration ${f} failed on retry`);
    }
    retried.push(f);
    for (const e of errors) {
      tolerated.push({
        migration: f,
        line: e.line,
        cause: toleratedCause(e),
        kind: statementKind(e.statement),
        refusal: describeRefusal(e).slice(0, 400),
        statement: e.statement.replace(/\s+/g, " ").slice(0, 160),
      });
    }
    const drift = errors.filter((e) => toleratedCause(e) === "drift").length;
    console.log(`  ${f}: re-applied with per-command savepoints; ${errors.length - drift} data command(s) refused, ${drift} command(s) skipped for production-only objects`);
  }
  console.log(`${files.length} migrations applied in ${Math.round((Date.now() - t1) / 1000)} s; ${retried.length} re-applied with ${tolerated.length} data command(s) refused`);
  // Disclosed in the evidence: exactly which data commands did not apply, and why.
  mkdirSync(path.join(root, "admin-demo"), { recursive: true });
  writeFileSync(
    path.join(root, "admin-demo", "stack.json"),
    JSON.stringify(
      {
        migrations: files.length,
        skippedNonMigrations: skipped,
        productionOnlyObjectsProvided: provided,
        productionOnlyObjectsNotNeeded: PRODUCTION_ONLY_NOT_NEEDED,
        reappliedWithSavepoints: retried,
        dataCommandsRefused: tolerated.filter((t) => t.cause === "data"),
        driftCommandsSkipped: tolerated.filter((t) => t.cause === "drift"),
      },
      null,
      2,
    ),
  );
  const driftCount = tolerated.filter((t) => t.cause === "drift").length;
  if (tolerated.length) {
    const list = retried.slice(0, 12).join(", ") + (retried.length > 12 ? `, … ${retried.length - 12} more` : "");
    console.log(`::notice title=Fresh database::${tolerated.length - driftCount} data command(s) refused for missing production records; ${driftCount} command(s) skipped for production-only objects; in ${retried.length} migration(s): ${list}`);
  }
  for (const t of tolerated.filter((x) => x.cause === "drift").slice(0, 10)) {
    console.log(`::warning title=Repository drift ${t.migration}:${t.line}::${t.refusal.replace(/[\r\n]+/g, " ")} — ${t.statement}`);
  }
  must("schema reload", run("psql", [s.DB_URL, "-X", "-q", "-c", "notify pgrst, 'reload schema'"], { capture: true, env: pgEnv }));

  // Wait until the REST API serves the application's tables.
  let ready = false;
  for (let i = 0; i < 60 && !ready; i += 1) {
    try {
      const r = await fetch(`${s.API_URL}/rest/v1/plans?select=slug&limit=1`, {
        headers: { apikey: s.SERVICE_ROLE_KEY, Authorization: `Bearer ${s.SERVICE_ROLE_KEY}` },
      });
      ready = r.ok;
    } catch {
      ready = false;
    }
    if (!ready) await new Promise((res) => setTimeout(res, 2000));
  }
  if (!ready) throw new Error("the REST API never served public.plans after the migrations");
  console.log("REST API serves the migrated schema");

  const envFile = process.env.GITHUB_ENV;
  if (envFile) {
    // Mask first: these are the local stack's generated keys, but they still
    // never belong in a log.
    console.log(`::add-mask::${s.ANON_KEY}`);
    console.log(`::add-mask::${s.SERVICE_ROLE_KEY}`);
    appendFileSync(
      envFile,
      [
        `NEXT_PUBLIC_SUPABASE_URL=${s.API_URL}`,
        `NEXT_PUBLIC_SUPABASE_ANON_KEY=${s.ANON_KEY}`,
        `SUPABASE_SERVICE_ROLE_KEY=${s.SERVICE_ROLE_KEY}`,
        `DEMO_DB_URL=${s.DB_URL}`,
        "",
      ].join("\n"),
    );
    console.log("exported the local stack's URL and keys to the next steps");
  }
}

function stop() {
  if (!existsSync(path.join(DIR, "supabase", "config.toml"))) {
    console.log("no stack to stop");
    return;
  }
  run(BIN, ["stop", "--no-backup"]);
}

const command = process.argv[2];
if (import.meta.url === `file://${process.argv[1]}`) {
  try {
    if (command === "start") await start();
    else if (command === "stop") stop();
    else {
      console.error("usage: node scripts/demo-admin-stack.mjs start|stop");
      process.exit(2);
    }
  } catch (error) {
    console.error(`::error::${error?.message ?? error}`);
    process.exit(1);
  }
}
