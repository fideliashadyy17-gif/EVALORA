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

/** A GitHub annotation carrying the tail of an output (newlines encoded). */
export function annotate(title, text, lines = 25) {
  const tail = String(text ?? "")
    .split("\n")
    .filter((l) => l.trim())
    .slice(-lines)
    .join("\n");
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
  const t1 = Date.now();
  const explain = (e) => `line ${e.line}: ${describeRefusal(e)}\n${e.context}\nSTATEMENT: ${e.statement.slice(0, 300)}`;
  for (const [i, f] of files.entries()) {
    const file = path.join(MIGRATIONS, f);
    const own = managesOwnTransaction(readFileSync(file, "utf8"));
    const tx = own ? [] : ["--single-transaction"];
    const res = run("psql", [...psqlBase, "-v", "ON_ERROR_STOP=1", ...tx, "-f", file], { capture: true, env: pgEnv });
    if (res.status === 0) continue;
    const first = parsePsqlErrors(res.stderr);
    if (!first.length || !first.every(isDataPreconditionError)) {
      process.stderr.write((res.stderr || res.stdout || "").slice(-6000));
      annotate(`migration ${i + 1}/${files.length} ${f} failed`, first.length ? first.map(explain).join("\n") : res.stderr || res.stdout, 20);
      throw new Error(`migration ${f} failed`);
    }
    // The file rolled back as a whole (its single transaction). Re-apply it in
    // ONE transaction where each command runs under its own savepoint
    // (ON_ERROR_ROLLBACK): every schema command applies, data commands that
    // the empty database refuses are rolled back alone, and transaction-scoped
    // state (SET LOCAL, ON COMMIT DROP temp tables) behaves as written.
    const retry = run("psql", [...psqlBase, "-v", "ON_ERROR_ROLLBACK=on", ...tx, "-f", file], { capture: true, env: pgEnv });
    const errors = parsePsqlErrors(retry.stderr);
    const hard = errors.filter((e) => !isDataPreconditionError(e));
    if (retry.status !== 0 || hard.length) {
      process.stderr.write((retry.stderr || retry.stdout || "").slice(-6000));
      annotate(`migration ${i + 1}/${files.length} ${f} failed on retry`, hard.length ? hard.map(explain).join("\n") : retry.stderr, 20);
      throw new Error(`migration ${f} failed on retry`);
    }
    retried.push(f);
    for (const e of errors) tolerated.push({ migration: f, line: e.line, kind: statementKind(e.statement), refusal: describeRefusal(e).slice(0, 400) });
    console.log(`  ${f}: re-applied with per-command savepoints; ${errors.length} data command(s) refused (no such records on an empty database)`);
  }
  console.log(`${files.length} migrations applied in ${Math.round((Date.now() - t1) / 1000)} s; ${retried.length} re-applied with ${tolerated.length} data command(s) refused`);
  // Disclosed in the evidence: exactly which data commands did not apply, and why.
  mkdirSync(path.join(root, "admin-demo"), { recursive: true });
  writeFileSync(
    path.join(root, "admin-demo", "stack.json"),
    JSON.stringify(
      { migrations: files.length, skippedNonMigrations: skipped, reappliedWithSavepoints: retried, dataCommandsRefused: tolerated },
      null,
      2,
    ),
  );
  if (tolerated.length) {
    const list = retried.slice(0, 12).join(", ") + (retried.length > 12 ? `, … ${retried.length - 12} more` : "");
    console.log(`::notice title=Fresh database::${tolerated.length} data command(s) in ${retried.length} migration(s) refused for missing production records (all schema applied): ${list}`);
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
