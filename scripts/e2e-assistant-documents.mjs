/**
 * e2e-assistant-documents.mjs — document understanding and agentic execution
 * through the REAL Arena AI integration.
 *
 * What a teacher does in the AI Assistant, end to end, with real files:
 *
 *   P   Preflight (no model): every fixture in scripts/fixtures/documents is
 *       decoded by the production decoder (decodeAttachments +
 *       expandScannedPages, exactly what runAssistant calls), so a parsing
 *       failure is never mistaken for a model failure.
 *   D1–D6  "Analyse ce document…" — text PDF, scanned PDF (image only), DOCX,
 *       XLSX, PPTX, photo. The reply must contain the file's INVENTED facts
 *       (manifest.json), which no model can know without reading the file.
 *       The wire request is captured: text files must be on it as text; the
 *       scan and the photo must travel as pixels and NOT as text.
 *   D7  "Crée un examen … à partir de ce document" (text PDF, execute): the
 *       examination is authored by the real model FROM the file, validated
 *       and saved; the questions in the database use the file's facts.
 *   D8  A quiz from the scanned PDF (execute): authored from the page image.
 *   D9  "Publie l'examen « … »": a SENSITIVE operation. The real planner plans
 *       it, the engine binds the title to the record and records a pending
 *       approval (real ai_approvals DDL + claim function in PGlite); the
 *       shared Approver decision (decideApprovalForAssistant — the same
 *       function behind the Approver page and the chat card) approves it; the
 *       re-run executes with that approval; the examination is open in the
 *       database, the approval is consumed, the journal says succeeded, and a
 *       replay of the same approval is refused.
 *
 * REQUIRES ARENA_API_KEY (the GitHub Actions secret). Without it the preflight
 * still runs and the suite exits 2 — never a green run. The model is never
 * stubbed: no transport is injected, so calls go through the production
 * provider manager (privacy filter, vision body, retries) to the network.
 * The database is PGlite in-process, built from the real migrations; the
 * write services that need a live Supabase (question/paper/examination
 * creation) are replaced at their boundary by inserts into the same PGlite
 * tables, as in the other e2e suites. Nothing touches production data.
 *
 * Writes documents-e2e.md (the CI comment) and documents-e2e.json.
 */
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import Module from "node:module";
import { execFileSync } from "node:child_process";
import { PGlite } from "@electric-sql/pglite";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const FIXTURES = path.join(root, "scripts/fixtures/documents");
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-docs-e2e-"));
const tsconfigPath = path.join(outDir, "tsconfig.json");
writeFileSync(
  tsconfigPath,
  JSON.stringify(
    {
      extends: path.join(root, "tsconfig.json"),
      compilerOptions: {
        noEmit: false,
        outDir: path.join(outDir, "out"),
        rootDir: path.join(root, "src"),
        module: "commonjs",
        moduleResolution: "node",
        target: "es2022",
        esModuleInterop: true,
        skipLibCheck: true,
        declaration: false,
        sourceMap: false,
        allowImportingTsExtensions: false,
        verbatimModuleSyntax: false,
      },
      include: [
        path.join(root, "src/lib/ai/planner.ts"),
        path.join(root, "src/lib/ai/conversationRunner.ts"),
        path.join(root, "src/lib/ai/attachments.ts"),
        path.join(root, "src/lib/ai/approvals.ts"),
        path.join(root, "src/lib/supabase/previewScope.ts"),
      ],
    },
    null,
    2,
  ),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", tsconfigPath], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch {
  // Pre-existing type noise in unrelated service files; JS emits regardless.
}

const ORG = "de000000-0000-4000-8000-0000000d0c01";
const USER = "de000000-0000-4000-8000-0000000d0c02";
const APPROVER = "de000000-0000-4000-8000-0000000d0c03";
const ACTOR = { kind: "human", userId: USER, userEmail: "teacher@example.org" };

/* ── PGlite with the REAL migration DDL ────────────────────────────────── */
const db = new PGlite();
const migration = (name) => readFileSync(path.join(root, "supabase/migrations", name), "utf8");
const extractTable = (sql, startPattern) => {
  const start = sql.search(startPattern);
  if (start < 0) throw new Error(`DDL not found: ${startPattern}`);
  const end = sql.indexOf("\n);", start);
  return sql.slice(start, end + 3);
};
const extractUntil = (sql, startMarker, endMarker) => {
  const start = sql.indexOf(startMarker);
  if (start < 0) throw new Error(`DDL not found: ${startMarker}`);
  const end = sql.indexOf(endMarker, start);
  return sql.slice(start, end + endMarker.length);
};

await db.exec(`
  create schema if not exists auth;
  create table auth.users (id uuid primary key);
  create table public.organizations (id uuid primary key, name text not null default 'Org', slug text, status text not null default 'active');
  create table public.profiles (id uuid primary key, email text, full_name text, platform_role text not null default 'user');
  create table public.academic_years (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, label text, starts_on date, ends_on date, status text);
  create table public.quiz_sessions (id uuid primary key default gen_random_uuid());
  create table public.question_categories (id uuid primary key default gen_random_uuid(), organization_id uuid, name text);
  create table public.education_levels (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, band text, sort_order int);
  create table public.subjects (id uuid primary key default gen_random_uuid(), organization_id uuid, name text, code text);
  create table public.students (id uuid primary key);
  insert into public.organizations (id, name, slug) values ('${ORG}', 'Collège de Kelvadore', 'kelvadore');
  insert into public.profiles (id, email, full_name) values ('${USER}', 'teacher@example.org', 'Test Teacher'), ('${APPROVER}', 'head@example.org', 'Head of Studies');
  insert into auth.users (id) values ('${USER}'), ('${APPROVER}');
`);
const m0001 = migration("0001_evalora_foundation.sql");
const m0003 = migration("0003_owner_control_center.sql");
const mLifecycle = migration("20261119120000_safe_exam_lifecycle_and_lockdown.sql");
const mAi = migration("20261127180000_ai_core.sql");
await db.exec(
  [
    extractTable(m0003, /create table if not exists public\.classes \(/),
    extractTable(m0001, /create table public\.questions \(/),
    extractTable(m0001, /create table public\.question_options \(/),
    extractTable(m0001, /create table public\.quizzes \(/),
    extractTable(m0001, /create table public\.quiz_questions \(/),
    extractTable(m0001, /create table public\.exams \(/),
    extractUntil(mLifecycle, "ALTER TABLE exams ADD COLUMN IF NOT EXISTS deleted_at", ";"),
    extractTable(mAi, /create table if not exists public\.ai_agents \(/),
    extractTable(mAi, /create table if not exists public\.ai_executions \(/),
    extractTable(mAi, /create table if not exists public\.ai_approvals \(/),
    extractUntil(mAi, "create unique index if not exists uq_ai_approvals_pending", "where status = 'pending';"),
  ].join(";\n"),
);
// Functions and trigger verbatim (grants omitted: PGlite has no service_role).
await db.exec(extractUntil(mAi, "create or replace function public.ai_claim_approval", "end $$;"));
await db.exec(extractUntil(mAi, "create or replace function public.ai_guard_approval_status", "end $$;"));
await db.exec(extractUntil(mAi, "create trigger trg_ai_approvals_guard", ";"));

const CLASSES = ["Grade 5", "Grade 6", "Grade 7", "Grade 8"];
for (const name of CLASSES) await db.query("insert into public.classes (organization_id, name) values ($1, $2)", [ORG, name]);
const SUBJECTS = ["Geography", "Mathematics", "Biology", "French"];
for (const name of SUBJECTS) await db.query("insert into public.subjects (organization_id, name) values ($1, $2)", [ORG, name]);

const PG_TABLES = new Set([
  "organizations", "profiles", "academic_years", "quiz_sessions", "subjects", "question_categories",
  "education_levels", "students", "classes", "questions", "question_options", "quizzes", "quiz_questions",
  "exams", "ai_agents", "ai_executions", "ai_approvals",
]);

/* ── Write services replaced at their boundary by PGlite inserts ───────── */
let previewScope = null; // loaded after compilation; preview runs never write
const inPreview = (table) => {
  if (previewScope?.isInPreviewScope()) {
    previewScope.recordBlockedWrite(table);
    return true;
  }
  return false;
};
async function insertQuestion(q) {
  const id = crypto.randomUUID();
  await db.query(
    "insert into questions (id, organization_id, type, prompt, explanation, points, difficulty, topic, status, config, created_by) values ($1,$2,$3,$4,$5,$6,$7,$8,'draft',$9::jsonb,$10)",
    [
      id,
      ORG,
      String(q.type ?? "single_choice"),
      String(q.prompt ?? ""),
      q.explanation ?? null,
      Number.isFinite(Number(q.points)) ? Number(q.points) : 1,
      ["easy", "medium", "hard"].includes(q.difficulty) ? q.difficulty : "medium",
      q.topic ?? null,
      JSON.stringify(q.config ?? {}),
      USER,
    ],
  );
  let position = 0;
  for (const o of q.options ?? []) {
    await db.query("insert into question_options (question_id, label, is_correct, position) values ($1,$2,$3,$4)", [id, String(o.label ?? ""), Boolean(o.is_correct), position++]);
  }
  return id;
}
async function insertPaper(raw) {
  const id = crypto.randomUUID();
  await db.query("insert into quizzes (id, organization_id, title, description, status, created_by) values ($1,$2,$3,$4,$5,$6)", [
    id,
    ORG,
    String(raw.title ?? "paper"),
    raw.description ?? null,
    raw.status === "published" ? "published" : "draft",
    USER,
  ]);
  let position = 0;
  for (const qid of raw.question_ids ?? []) {
    await db.query("insert into quiz_questions (quiz_id, question_id, position) values ($1,$2,$3)", [id, qid, position++]);
  }
  return id;
}
const questionAuthoringStub = {
  saveQuestionForActor: async (q) => (inPreview("questions") ? { ok: true, id: crypto.randomUUID() } : { ok: true, id: await insertQuestion(q) }),
};
const paperAuthoringStub = {
  savePaperForActor: async (raw) => (inPreview("quizzes") ? { ok: true, id: crypto.randomUUID() } : { ok: true, id: await insertPaper(raw) }),
};
const questionActionStub = {
  saveQuestion: async (q) => (inPreview("questions") ? { ok: true, id: crypto.randomUUID() } : { ok: true, id: await insertQuestion(q) }),
};
const quizActionStub = {
  saveQuiz: async (raw) => (inPreview("quizzes") ? { ok: true, id: crypto.randomUUID() } : { ok: true, id: await insertPaper(raw) }),
};
// The examination row itself. Keeps the real service's two invariants that
// matter here: the paper must be a PUBLISHED paper of this organization and
// must hold questions; the row starts as a draft with a unique access code.
const examinationCreationStub = {
  createExaminationFromForm: async (formData) => {
    if (inPreview("exams")) return { ok: true, examId: crypto.randomUUID(), accessCode: "PREVIEW" };
    const quizId = String(formData.get("quiz_id") ?? "");
    const { rows: paper } = await db.query("select status from quizzes where id = $1 and organization_id = $2", [quizId, ORG]);
    const { rows: count } = await db.query("select count(*)::int as n from quiz_questions where quiz_id = $1", [quizId]);
    if (paper[0]?.status !== "published" || !count[0]?.n) return { ok: false, code: "paper" };
    const id = crypto.randomUUID();
    const accessCode = `E2E-${id.slice(0, 6).toUpperCase()}`;
    await db.query(
      "insert into exams (id, organization_id, quiz_id, title, description, instructions, duration_minutes, status, access_code, created_by) values ($1,$2,$3,$4,$5,$6,$7,'draft',$8,$9)",
      [
        id,
        ORG,
        quizId,
        String(formData.get("title") ?? "").slice(0, 160),
        String(formData.get("description") ?? "") || null,
        String(formData.get("instructions") ?? "") || null,
        Number(formData.get("duration_minutes") ?? 60) || 60,
        accessCode,
        USER,
      ],
    );
    return { ok: true, examId: id, accessCode };
  },
};
const authStub = {
  CREATOR_ROLES: ["owner", "admin", "teacher", "organizer"],
  sessionContextForUser: async (_admin, userId, organizationId) => ({
    userId,
    organizationId,
    user: { id: userId },
    profile: { id: userId, status: "active", role: "teacher", platform_role: "user" },
  }),
  can: (ctx, _orgId, roles) => roles.includes(ctx?.profile?.role),
  requireUser: async () => ({
    user: { id: USER, email: "teacher@example.org" },
    profile: { id: USER, full_name: "Test Teacher", platform_role: "user", status: "active", role: "teacher" },
  }),
  activeOrg: () => ({ id: ORG, name: "Collège de Kelvadore", slug: "kelvadore", status: "active" }),
};
const capabilityStub = {
  getCapabilities: async () => ({ capabilities: { examinations: {}, proctoring: {}, quizzes: {}, questions: {} }, entitlement: null }),
  requireModule: () => {},
};
const entitlementStub = {
  getEntitlementFor: async () => ({ plan: { maxExams: -1, maxQuestions: -1, maxQuizzes: -1 }, limits: { max_exams: -1, max_questions: -1, max_quizzes: -1 }, modules: [] }),
  withinLimit: async () => true,
  isPlanLimitError: () => false,
  planLimitMessage: (key) => `The plan limit for ${key} was reached.`,
};

const repoRequire = createRequire(path.join(root, "package.json"));
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "server-only") return {};
  if (request === "../auth" || request === "@/lib/auth") return authStub;
  if (request === "../capabilities" || request === "@/lib/capabilities") return capabilityStub;
  if (request === "../entitlements" || request === "@/lib/entitlements") return entitlementStub;
  if (request === "../services/questionAuthoring") return questionAuthoringStub;
  if (request === "../services/paperAuthoring") return paperAuthoringStub;
  if (request === "../services/examinationCreation") return examinationCreationStub;
  if (request === "@/app/dashboard/questions/actions") return questionActionStub;
  if (request === "@/app/dashboard/quizzes/actions") return quizActionStub;
  if (request.startsWith("./") || request.startsWith("../")) return originalLoad.call(this, request, parent, isMain);
  if (request.startsWith("@/")) request = path.join(outDir, "out", request.slice(2));
  return originalLoad.call(this, repoRequire.resolve(request), parent, isMain);
};

const requireCompiled = createRequire(import.meta.url);
previewScope = requireCompiled(path.join(outDir, "out/lib/supabase/previewScope.js"));
const { decodeAttachments, expandScannedPages } = requireCompiled(path.join(outDir, "out/lib/ai/attachments.js"));
const { runConversationTurn } = requireCompiled(path.join(outDir, "out/lib/ai/conversationRunner.js"));
const { newConversation } = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));
const { DEFAULT_AI_SETTINGS } = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));
const { decideApprovalForAssistant } = requireCompiled(path.join(outDir, "out/lib/ai/approvals.js"));
const { executeTool } = requireCompiled(path.join(outDir, "out/lib/ai/engine.js"));

/* ── Bookkeeping ───────────────────────────────────────────────────────── */
const results = [];
const record = (id, title, passed, evidence) => {
  results.push({ id, title, passed, evidence });
  console.log(`  ${passed ? "✓" : "✗"} ${id} ${title}`);
  for (const [k, v] of Object.entries(evidence ?? {})) console.log(`      ${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`);
};
const oneLine = (s, n = 240) => String(s ?? "").replace(/\s+/g, " ").trim().slice(0, n);
/** Case/accent-insensitive; spaces/dots/commas inside thousands removed (2 417 → 2417); dashes unified. */
const normalize = (s) =>
  String(s ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2010-\u2015\u2212]/g, "-")
    .replace(/(\d)[\s\u00a0\u202f.,](?=\d{3}\b)/g, "$1");
const factsIn = (text, patterns) => patterns.filter((p) => new RegExp(p, "i").test(normalize(text)));

/* ── P. Preflight: the production decoder on every fixture ─────────────── */
const manifest = JSON.parse(readFileSync(path.join(FIXTURES, "manifest.json"), "utf8")).files;
const decoded = new Map();
console.log("P. preflight — production decoder on the real-format fixtures");
const PREFLIGHT = {
  "fiche-volcans-quorvenna.pdf": (atts) => atts.some((a) => a.kind === "document" && /Tessalin/.test(a.text ?? "") && /2 417/.test(a.text ?? "")),
  "scan-fleuves-zorbia.pdf": (atts) => atts.some((a) => a.kind === "image" && /^data:image\/png;base64,/.test(a.dataUri ?? "")) && !atts.some((a) => /Varnelle/.test(a.text ?? "")),
  "sequence-kelpin-dore.docx": (atts) => /viridomine/.test(atts[0]?.text ?? "") && /viridoscope/.test(atts[0]?.text ?? ""),
  "inventaire-labo-sciences.xlsx": (atts) => /Sulfate de brendium/.test(atts[0]?.text ?? "") && /750/.test(atts[0]?.text ?? "") && /B-12/.test(atts[0]?.text ?? "") && /Commandes|2026-11-03/.test(atts[0]?.text ?? ""),
  "diaporama-fractions-ostrelia.pptx": (atts) => /Bellamy Quorr/.test(atts[0]?.text ?? "") && /3\/4/.test(atts[0]?.text ?? ""),
  "photo-probleme-kestrin.png": (atts) => atts[0]?.kind === "image" && /^data:image\/png;base64,/.test(atts[0]?.dataUri ?? ""),
};
for (const entry of manifest) {
  const bytes = readFileSync(path.join(FIXTURES, entry.file));
  try {
    const atts = expandScannedPages(
      await decodeAttachments([{ name: entry.file, kind: entry.kind, mime: entry.mime, dataBase64: bytes.toString("base64") }]),
    );
    decoded.set(entry.file, atts);
    record(`P-${entry.file}`, `${entry.label} decoded by the production decoder`, Boolean(PREFLIGHT[entry.file]?.(atts)), {
      bytes: bytes.length,
      server_notes: atts.map((a) => `${a.kind}: ${a.note}`).join(" | "),
    });
  } catch (error) {
    record(`P-${entry.file}`, `${entry.label} decoded by the production decoder`, false, { error: oneLine(error?.message) });
  }
}

const writeReport = (live) => {
  const passed = results.filter((r) => r.passed).length;
  const lines = [
    "",
    "### Document understanding & agentic execution — e2e-assistant-documents",
    "",
    live
      ? "Genuine Arena AI: no transport injected — production provider manager → network. Database: PGlite from the real migrations."
      : "**Live part NOT RUN: ARENA_API_KEY absent.** Only the deterministic preflight ran — this is not a pass.",
    "",
    `**${passed}/${results.length} checks passed**${process.env.GITHUB_SHA ? ` at \`${process.env.GITHUB_SHA.slice(0, 12)}\`` : ""}.`,
    "",
    "| # | Check | Result | Evidence |",
    "|---|---|---|---|",
    ...results.map((r) => {
      const ev = Object.entries(r.evidence ?? {})
        .map(([k, v]) => `**${k}**: ${oneLine(typeof v === "string" ? v : JSON.stringify(v), 300).replace(/\|/g, "\\|")}`)
        .join("<br>");
      return `| ${r.id} | ${r.title.replace(/\|/g, "\\|")} | ${r.passed ? "PASS" : "**FAIL**"} | ${ev} |`;
    }),
    "",
  ];
  writeFileSync(path.join(root, "documents-e2e.md"), lines.join("\n"));
  writeFileSync(path.join(root, "documents-e2e.json"), JSON.stringify({ live, sha: process.env.GITHUB_SHA ?? null, results }, null, 2));
  return passed === results.length;
};

if (!process.env.ARENA_API_KEY) {
  writeReport(false);
  console.error(
    "\ne2e-assistant-documents: ARENA_API_KEY is not set — the live part exercises the REAL Arena model and refuses to fake it. Preflight only; run it in CI where the key is configured.",
  );
  process.exit(2);
}

/* ── The wire: every request the provider manager sends ────────────────── */
const wire = [];
const realFetch = globalThis.fetch;
globalThis.fetch = async (input, init = {}) => {
  const url = typeof input === "string" ? input : input?.url ?? String(input);
  const body = typeof init.body === "string" ? init.body : "";
  let model = null;
  try {
    model = JSON.parse(body).model ?? null;
  } catch {
    /* not JSON */
  }
  // Only the host, the model and the body's content flags are kept: never
  // headers (credentials) and never a full URL (some providers put keys there).
  const entry = { host: (() => { try { return new URL(url).host; } catch { return "?"; } })(), model, body, status: null, ms: 0 };
  wire.push(entry);
  const started = Date.now();
  try {
    const response = await realFetch(input, init);
    entry.status = response.status;
    return response;
  } finally {
    entry.ms = Date.now() - started;
  }
};
const wireSince = (mark) => wire.slice(mark);
const isAuthoring = (w) => w.body.includes("You are an experienced examiner");
const wireSummary = (entries) =>
  entries.map((w) => `${w.host} ${w.model ?? "?"} HTTP ${w.status ?? "—"} ${w.ms}ms ${Math.round(w.body.length / 1024)}KB${w.body.includes("data:image/") ? " +image" : ""}${isAuthoring(w) ? " [authoring]" : ""}`);

/* ── A PostgREST-shaped client over PGlite (with rpc and RETURNING) ────── */
function makeClient() {
  const sqlValue = (v, params) => {
    if (v === null || v === undefined) return "null";
    if (typeof v === "object") {
      params.push(JSON.stringify(v));
      return `$${params.length}::jsonb`;
    }
    params.push(v);
    return `$${params.length}`;
  };
  const columns = (cols) => (!cols || String(cols).includes("(") ? "*" : cols);
  const run = async (state) => {
    const params = [];
    const where = [];
    const ops = { eq: "=", neq: "<>", gte: ">=", gt: ">", lt: "<", lte: "<=" };
    for (const f of state.filters) {
      if (ops[f.op]) where.push(`${f.col} ${ops[f.op]} ${sqlValue(f.value, params)}`);
      else if (f.op === "is") where.push(`${f.col} is ${f.value === null ? "null" : sqlValue(f.value, params)}`);
      else if (f.op === "ilike") where.push(`${f.col} ilike ${sqlValue(f.value, params)}`);
      else if (f.op === "in") where.push(f.value.length ? `${f.col} in (${f.value.map((v) => sqlValue(v, params)).join(", ")})` : "false");
    }
    const whereSql = where.length ? ` where ${where.join(" and ")}` : "";
    const shape = (rows) => (state.mode === "single" || state.mode === "maybeSingle" ? rows[0] ?? null : rows);
    if (state.op === "insert" || state.op === "upsert") {
      const rows = Array.isArray(state.payload) ? state.payload : [state.payload];
      const out = [];
      for (const row of rows) {
        const cols = Object.keys(row);
        const p = [];
        const values = cols.map((c) => sqlValue(row[c], p)).join(", ");
        const { rows: inserted } = await db.query(`insert into ${state.table} (${cols.join(", ")}) values (${values}) returning ${columns(state.returning)}`, p);
        out.push(inserted[0]);
      }
      return shape(out);
    }
    if (state.op === "update") {
      const p = [];
      const sets = Object.entries(state.payload).map(([c, v]) => `${c} = ${sqlValue(v, p)}`).join(", ");
      const shift = (sql) => sql.replace(/\$(\d+)/g, (_m, n) => `$${Number(n) + p.length}`);
      const { rows } = await db.query(`update ${state.table} set ${sets}${shift(whereSql)} returning ${columns(state.returning)}`, [...p, ...params]);
      return state.returning ? shape(rows) : null;
    }
    if (state.op === "delete") {
      await db.query(`delete from ${state.table}${whereSql}`, params);
      return null;
    }
    if (state.countMode) {
      const { rows } = await db.query(`select count(*)::int as n from ${state.table}${whereSql}`, params);
      return { __count: rows[0].n, __rows: state.head ? null : undefined };
    }
    let sql = `select ${columns(state.returning)} from ${state.table}${whereSql}`;
    if (state.orderBy) sql += ` order by ${state.orderBy.col} ${state.orderBy.ascending === false ? "desc" : "asc"}`;
    if (state.limit) sql += ` limit ${state.limit}`;
    const { rows } = await db.query(sql, params);
    return shape(rows);
  };
  const from = (table) => {
    const state = { table, op: "select", payload: null, mode: "rows", filters: [], returning: null, orderBy: null, limit: null, countMode: false, head: false };
    const respond = async () => {
      if (!PG_TABLES.has(state.table)) {
        if (state.countMode) return { __count: 0 };
        if (state.op === "insert") return state.mode === "rows" ? [{ id: crypto.randomUUID() }] : { id: crypto.randomUUID(), ...(state.payload ?? {}) };
        return state.mode === "rows" ? [] : null;
      }
      return run(state);
    };
    const b = {
      insert(p) { state.op = "insert"; state.payload = p; return b; },
      upsert(p) { state.op = "upsert"; state.payload = p; return b; },
      update(p) { state.op = "update"; state.payload = p; return b; },
      delete() { state.op = "delete"; return b; },
      select(cols, opts) {
        state.returning = cols ?? "*";
        if (opts?.count) state.countMode = true;
        if (opts?.head) state.head = true;
        return b;
      },
      eq(col, value) { state.filters.push({ op: "eq", col, value }); return b; },
      neq(col, value) { state.filters.push({ op: "neq", col, value }); return b; },
      gt(col, value) { state.filters.push({ op: "gt", col, value }); return b; },
      gte(col, value) { state.filters.push({ op: "gte", col, value }); return b; },
      lt(col, value) { state.filters.push({ op: "lt", col, value }); return b; },
      lte(col, value) { state.filters.push({ op: "lte", col, value }); return b; },
      is(col, value) { state.filters.push({ op: "is", col, value }); return b; },
      ilike(col, value) { state.filters.push({ op: "ilike", col, value }); return b; },
      in(col, value) { state.filters.push({ op: "in", col, value }); return b; },
      order(col, opts) { state.orderBy = { col, ...(opts ?? {}) }; return b; },
      limit(n) { state.limit = n; return b; },
      single() { state.mode = "single"; return b; },
      maybeSingle() { state.mode = "maybeSingle"; return b; },
      then(resolve, reject) {
        return respond().then(
          (value) => {
            if (value && typeof value === "object" && "__count" in value) return resolve({ data: null, error: null, count: value.__count });
            if (state.mode === "single" && value === null) return resolve({ data: null, error: { message: "no rows" }, count: null });
            return resolve({ data: value, error: null, count: null });
          },
          (error) => resolve({ data: null, error: { message: error.message }, count: null }),
        ).catch(reject);
      },
    };
    return b;
  };
  const rpc = async (name, args = {}) => {
    try {
      const keys = Object.keys(args);
      const { rows } = await db.query(`select * from public.${name}(${keys.map((k, i) => `${k} => $${i + 1}`).join(", ")})`, keys.map((k) => args[k]));
      return { data: rows, error: null };
    } catch (error) {
      return { data: null, error: { message: error.message } };
    }
  };
  return { from, rpc, auth: { getUser: async () => ({ data: { user: { id: USER } } }) } };
}

const retrievedContext = [
  `Classes: ${CLASSES.join(", ")}.`,
  `Subjects: ${SUBJECTS.join(", ")}.`,
  "The teacher is on the AI Assistant page of Collège de Kelvadore. This caller may propose writes; sensitive ones still need a human approval.",
].join("\n");
const deps = ({ execute = false, attachments = [], approvalId } = {}) => ({
  admin: makeClient(),
  supabase: makeClient(),
  actor: ACTOR,
  scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
  settings: DEFAULT_AI_SETTINGS,
  hasPermission: async () => true,
  subjectScope: async () => ({ allowed: true, label: "the requested subject" }),
  context: retrievedContext,
  catalog: {
    classes: CLASSES.map((name, i) => ({ id: `class-${i}`, name, levelName: null })),
    subjects: SUBJECTS.map((name, i) => ({ id: `subject-${i}`, name })),
  },
  env: process.env,
  containsStudentData: false,
  execute,
  attachments,
  ...(approvalId ? { approvalId } : {}),
});
const replyOf = (turn) => turn.state.turns[turn.state.turns.length - 1]?.text ?? "";
const timed = async (fn) => {
  const started = Date.now();
  const value = await fn();
  return { value, ms: Date.now() - started };
};
async function paperFromDb(quizId) {
  const { rows } = await db.query(
    `select q.id, q.prompt, coalesce(q.explanation, '') as explanation,
            coalesce(string_agg(o.label || case when o.is_correct then ' (✓)' else '' end, ' | ' order by o.position), '') as options
       from quiz_questions qq join questions q on q.id = qq.question_id
       left join question_options o on o.question_id = q.id
      where qq.quiz_id = $1 group by q.id, q.prompt, q.explanation, qq.position order by qq.position`,
    [quizId],
  );
  return rows;
}

/* ── --serve: this exact pipeline behind the SHIPPING assistant UI ─────────
 * `node scripts/e2e-assistant-documents.mjs --serve` keeps everything above
 * (real migrations in PGlite, the production decoder, the production provider
 * manager → the genuine Arena model, the real planner and engine) and serves
 * it to the gated dev harness (/dev/ai-assistant?live=1 with
 * EVALORA_DEV_HARNESS_LIVE_URL), so a real browser drives the shipping
 * AssistantClient against it (scripts/demo-assistant-ui-live.mjs). Each turn
 * is built exactly as runAssistant builds it after runConversationTurn. Only
 * runAssistant's session, settings and page-context loading are replaced by
 * this suite's fixed organization (Collège de Kelvadore). Binds 127.0.0.1;
 * never starts without ARENA_API_KEY (the preflight above exits first).
 */
if (process.argv.includes("--serve")) {
  const { createServer } = await import("node:http");
  const { TOOLS } = requireCompiled(path.join(outDir, "out/lib/ai/tools.js"));
  const { AttachmentError } = requireCompiled(path.join(outDir, "out/lib/ai/attachments.js"));
  const { serializeConversation, deserialiseConversation } = requireCompiled(path.join(outDir, "out/lib/ai/conversation.js"));
  const { CoreModelError } = requireCompiled(path.join(outDir, "out/lib/ai/provider.js"));
  const { ToolError } = requireCompiled(path.join(outDir, "out/lib/ai/types.js"));
  const port = Number(process.env.DEMO_TURN_PORT ?? 4010);
  const log = [];
  const count = async (sql) => {
    try {
      return (await db.query(sql)).rows[0]?.n ?? 0;
    } catch {
      return 0;
    }
  };
  const grounding = async () => ({
    classes: CLASSES.length,
    subjects: SUBJECTS.length,
    questions: await count("select count(*)::int as n from public.questions"),
    examinations: await count("select count(*)::int as n from public.exams"),
    modules: ["examinations", "questions", "quizzes"],
    notes: [],
  });
  // actions.ts: readIssuedToken / errorKindOf, verbatim in behaviour.
  const readIssuedToken = (outcome) => {
    if (outcome.tool !== "register_ai_agent" || !outcome.ok) return undefined;
    const token = outcome.data?.token;
    return typeof token === "string" && token.startsWith("evalora_") ? token : undefined;
  };
  const errorKindOf = (err) =>
    err instanceof CoreModelError ||
    (err instanceof ToolError && err.code === "unconfigured" && /model|credential|provider/i.test(err.message))
      ? "provider"
      : "operation";

  // actions.ts: runAssistant from deserialiseConversation to its return value.
  const CREATED_PAPERS = Symbol("created quiz papers");
  async function runTurn(input) {
    const instruction = String(input?.instruction ?? "").trim().slice(0, 4000);
    const state = deserialiseConversation(input.conversation);
    const empty = {
      instruction,
      reply: "",
      strategy: "rules",
      executed: [],
      grounding: await grounding(),
      conversation: serializeConversation(state),
    };
    if (!instruction && !input.attachments?.length) return { ...empty, error: "Write an instruction first." };
    let attachments = [];
    if (input.attachments?.length) {
      try {
        attachments = expandScannedPages(await decodeAttachments(input.attachments));
      } catch (err) {
        return {
          ...empty,
          error: err instanceof AttachmentError ? err.message : "The attached file could not be processed.",
          errorKind: err instanceof AttachmentError ? err.kind : "corrupt",
        };
      }
    }
    const turnDeps = deps({ execute: input.mode === "execute", attachments, approvalId: input.approvalId });
    if (typeof input?.requestId === "string" && /^[0-9a-f-]{36}$/i.test(input.requestId)) turnDeps.scope.requestId = input.requestId;
    let executed = [];
    let advanced = null;
    let reply = "";
    let strategy = "rules";
    let note;
    let refusal;
    let createdQuizIds = [];
    try {
      const turn = await runConversationTurn(state, instruction, turnDeps);
      const plan = turn.run;
      createdQuizIds = plan.outcomes
        .filter((o) => o.ok && ["create_examination", "create_quiz"].includes(o.tool))
        .map((o) => o.data?.quiz_id)
        .filter(Boolean);
      advanced = turn.state;
      strategy = plan.plan.strategy;
      note = plan.plan.note;
      refusal = plan.plan.refusal;
      const planned = plan.plan.steps;
      if (!planned.length && refusal) {
        reply = refusal;
      } else {
        executed = plan.outcomes.map((outcome) => ({
          tool: outcome.tool,
          title: TOOLS.find((t) => t.name === outcome.tool)?.title ?? outcome.tool,
          ok: outcome.ok,
          summary: outcome.summary,
          detail: outcome.detail,
          code: outcome.code,
          approvalId: outcome.approvalId,
          links: outcome.links,
          preview: outcome.preview,
          warnings: outcome.warnings,
          issuedToken: readIssuedToken(outcome),
        }));
        const lines = [];
        if (input.mode === "preview") {
          const readOnly = planned.every((step) => !TOOLS.find((t) => t.name === step.tool)?.risk.writes);
          if (!readOnly) {
            lines.push("This instruction would change data, so it was not run in preview. Press “Run for real” to execute it.");
          }
          lines.push(
            ...executed
              .filter((e) => e.code !== "not_executed")
              .map((e) => (e.ok ? e.summary ?? "" : e.detail ?? ""))
              .filter(Boolean),
          );
        } else {
          lines.push(...executed.map((e) => (e.ok ? e.summary ?? "" : e.detail ?? "")).filter(Boolean));
          if (executed.some((e) => e.code === "approval_required")) {
            lines.push("Nothing was changed: the operation is waiting for a human approval.");
          }
        }
        reply = lines.filter(Boolean).join("\n\n") || "Done.";
      }
    } catch (error) {
      const message =
        error instanceof ToolError
          ? [error.message, error.detail].filter(Boolean).join(" ")
          : error instanceof Error
            ? error.message
            : "The assistant could not complete that request.";
      return { ...empty, error: message, errorKind: errorKindOf(error) };
    }
    const finalState = advanced ?? state;
    if (advanced && advanced.turns.length) {
      advanced.turns[advanced.turns.length - 1] = { role: "assistant", text: reply || "The assistant had nothing to add." };
    }
    return {
      instruction,
      reply: reply || "The assistant had nothing to add.",
      strategy,
      note,
      refusal,
      executed,
      grounding: await grounding(),
      conversation: serializeConversation(finalState),
      pageContext: null,
      [CREATED_PAPERS]: createdQuizIds,
    };
  }

  // actions.ts: approveAssistantAction → the same decideApprovalForAssistant.
  async function approve(input) {
    const approvalId = String(input?.approvalId ?? "");
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(approvalId)) {
      return { ok: false, message: "That approval id is not valid." };
    }
    return decideApprovalForAssistant(makeClient(), {
      approvalId,
      organizationId: ORG,
      decidedBy: APPROVER,
      note: "Approved from the assistant chat.",
      audit: async () => {},
    });
  }

  // What the database holds now: the demo's independent verification.
  async function databaseState() {
    const rows = async (sql) => {
      try {
        return (await db.query(sql)).rows;
      } catch (error) {
        return [{ error: error.message }];
      }
    };
    return {
      exams: (await rows("select * from public.exams")).map((r) => ({ id: r.id, title: r.title, status: r.status, error: r.error })),
      quizzes: (await rows("select * from public.quizzes")).map((r) => ({ id: r.id, title: r.title, status: r.status, error: r.error })),
      questions: await count("select count(*)::int as n from public.questions"),
      approvals: (await rows("select * from public.ai_approvals")).map((r) => ({
        id: r.id,
        tool: r.tool_name,
        status: r.status,
        consumed_at: r.consumed_at ?? null,
        consumed_execution_id: r.consumed_execution_id ?? null,
        target_id: r.target_id ?? null,
        error: r.error,
      })),
      executions: (await rows("select * from public.ai_executions order by created_at")).map((r) => ({ id: r.id, tool: r.tool_name, status: r.status, error: r.error })),
    };
  }

  const server = createServer(async (req, res) => {
    const send = (code, body) => {
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    try {
      if (req.method === "GET" && req.url === "/health") return send(200, { ok: true });
      if (req.method === "GET" && req.url === "/state") return send(200, { database: await databaseState(), log });
      if (req.method !== "POST") return send(405, { error: "POST only" });
      const chunks = [];
      for await (const chunk of req) chunks.push(chunk);
      const body = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}");
      const mark = wire.length;
      const started = Date.now();
      if (req.url === "/run") {
        const turn = await runTurn(body);
        log.push({
          kind: "turn",
          at: new Date().toISOString(),
          instruction: turn.instruction,
          mode: body.mode,
          attachments: (body.attachments ?? []).map((a) => a.name),
          approvalId: body.approvalId ?? null,
          ms: Date.now() - started,
          strategy: turn.strategy,
          note: turn.note ?? null,
          reply: turn.reply,
          error: turn.error ?? null,
          executed: turn.executed.map((e) => ({ tool: e.tool, ok: e.ok, code: e.code ?? null, approvalId: e.approvalId ?? null })),
          requests: wireSummary(wireSince(mark)),
          // The questions as SAVED in the database (not as the model said).
          papers: await Promise.all(
            (turn[CREATED_PAPERS] ?? []).map(async (quizId) => ({
              quizId,
              questions: (await paperFromDb(quizId)).map((q) => ({ prompt: q.prompt, options: q.options, explanation: q.explanation })),
            })),
          ),
        });
        return send(200, turn);
      }
      if (req.url === "/approve") {
        const decision = await approve(body);
        log.push({ kind: "approval", at: new Date().toISOString(), approvalId: body.approvalId ?? null, decision, ms: Date.now() - started, requests: wireSummary(wireSince(mark)) });
        return send(200, decision);
      }
      return send(404, { error: "unknown route" });
    } catch (error) {
      return send(500, { error: String(error?.message ?? error) });
    }
  });
  server.listen(port, "127.0.0.1", () => console.log(`DEMO_TURN_SERVER_READY ${port}`));
  await new Promise(() => {});
}

/* ── D1–D6. Analysis of each real file ─────────────────────────────────── */
console.log("\nD1–D6. the assistant reads each file (real model)");
let index = 0;
for (const entry of manifest) {
  index += 1;
  const id = `D${index}`;
  const atts = decoded.get(entry.file);
  if (!atts) {
    record(id, `${entry.label}: analysis`, false, { error: "the preflight could not decode the file" });
    continue;
  }
  const mark = wire.length;
  try {
    const { value: turn, ms } = await timed(() => runConversationTurn(newConversation(), entry.question, deps({ attachments: atts })));
    const reply = replyOf(turn);
    const sent = wireSince(mark);
    const facts = factsIn(reply, entry.expect);
    const visual = entry.kind === "image" || entry.file.startsWith("scan-");
    const distinctive = { "fiche-volcans-quorvenna.pdf": "Tessalin", "scan-fleuves-zorbia.pdf": "Varnelle", "sequence-kelpin-dore.docx": "viridomine", "inventaire-labo-sciences.xlsx": "brendium", "diaporama-fractions-ostrelia.pptx": "Bellamy Quorr", "photo-probleme-kestrin.png": "Kestrin" }[entry.file];
    const carried = visual
      ? sent.some((w) => w.body.includes("data:image/png;base64,")) && !sent.some((w) => w.body.includes(distinctive))
      : sent.some((w) => w.body.includes(distinctive));
    record(id, `${entry.label}: the reply reflects the file's actual content`, carried && facts.length === entry.expect.length, {
      question: entry.question,
      wire: visual ? `pixels sent as vision input, the text "${distinctive}" never sent: ${carried}` : `extracted text on the wire: ${carried}`,
      // Which path produced the reply (model answer, answer-from-file, word
      // router): run 50262344174 failed D1/D5 and only the request count hinted why.
      plan:
        `[${turn.run.plan.strategy ?? "?"}] ` +
        (turn.run.plan.steps.map((s) => `${s.tool}(${Object.keys(s.args).join(",")})`).join(" → ") || "no step") +
        (turn.run.plan.note ? ` — ${oneLine(turn.run.plan.note, 160)}` : "") +
        ((turn.run.outcomes ?? []).length ? `; outcomes: ${turn.run.outcomes.map((o) => `${o.tool}:${o.ok ? "ok" : o.code ?? "failed"}`).join(", ")}` : ""),
      requests: wireSummary(sent),
      facts: `${facts.length}/${entry.expect.length} (${entry.expect.join(", ")})`,
      reply: oneLine(reply, 420),
      ms,
    });
  } catch (error) {
    record(id, `${entry.label}: the reply reflects the file's actual content`, false, { error: oneLine(error?.stack ?? error?.message, 600), requests: wireSummary(wireSince(mark)) });
  }
}

/* ── D7. An examination FROM the text PDF ──────────────────────────────── */
console.log("\nD7. examination authored from the attached PDF (real model, execute)");
const PDF_FACTS = ["tessalin", "bravik", "ulmen", "grivaltine", "marwick", "kelvadore", "orsal", "1794", "2417", "1908", "1266", "quorvenna"];
const EXAM_TITLE = "Examen Quorvenna";
let examState = null;
let examId = null;
{
  const mark = wire.length;
  const instruction = `Crée un examen de 4 questions à choix unique intitulé « ${EXAM_TITLE} », en français, pour la classe Grade 6 en Geography, durée 30 minutes, à partir de ce document.`;
  try {
    const { value: turn, ms } = await timed(() => runConversationTurn(newConversation(), instruction, deps({ execute: true, attachments: decoded.get("fiche-volcans-quorvenna.pdf") ?? [] })));
    examState = turn.state;
    const outcome = turn.run.outcomes.find((o) => ["create_examination", "create_quiz"].includes(o.tool));
    const sent = wireSince(mark);
    const authoring = sent.filter(isAuthoring);
    const quizId = outcome?.data?.quiz_id;
    const paper = quizId ? await paperFromDb(quizId) : [];
    const { rows: exams } = await db.query("select id, title, status from exams where organization_id = $1 order by created_at desc", [ORG]);
    examId = outcome?.tool === "create_examination" ? outcome?.data?.examination_id ?? null : null;
    const perQuestion = paper.map((q) => factsIn(`${q.prompt} ${q.options} ${q.explanation}`, PDF_FACTS));
    const distinct = new Set(perQuestion.flat());
    const grounded = perQuestion.filter((f) => f.length).length;
    record(
      "D7",
      "examination created FROM the attached PDF and saved",
      Boolean(outcome?.ok) &&
        outcome.tool === "create_examination" &&
        authoring.length >= 1 &&
        authoring.some((w) => w.body.includes("SOURCE MATERIAL") && w.body.includes("Tessalin")) &&
        paper.length >= 3 &&
        grounded * 2 >= paper.length &&
        distinct.size >= 2 &&
        exams.some((e) => e.id === examId && e.status === "draft" && e.title === EXAM_TITLE),
      {
        instruction,
        plan: `[${turn.run.plan.strategy ?? "?"}] ` + (turn.run.plan.steps.map((s) => `${s.tool}(${Object.keys(s.args).join(",")})`).join(" → ") || `refusal: ${oneLine(turn.run.plan.refusal)}`),
        outcome: oneLine(outcome?.ok ? outcome.summary : outcome?.detail ?? "no creation step", 400),
        authoring_request: authoring.length ? `carried SOURCE MATERIAL + PDF text: ${authoring.some((w) => w.body.includes("SOURCE MATERIAL") && w.body.includes("Tessalin"))}` : "none",
        requests: wireSummary(sent),
        database: `exam ${examId ?? "—"} « ${exams.find((e) => e.id === examId)?.title ?? "—"} » (${exams.find((e) => e.id === examId)?.status ?? "missing"}), ${paper.length} question(s) in the paper`,
        grounding: `${grounded}/${paper.length} question(s) use the file's facts; distinct facts: ${[...distinct].join(", ") || "none"}`,
        sample: paper.slice(0, 3).map((q) => oneLine(q.prompt, 160)),
        ms,
      },
    );
  } catch (error) {
    record("D7", "examination created FROM the attached PDF and saved", false, { error: oneLine(error?.stack ?? error?.message, 600), requests: wireSummary(wireSince(mark)) });
  }
}

/* ── D8. A quiz FROM the scanned PDF (vision authoring) ────────────────── */
console.log("\nD8. quiz authored from the scanned PDF (real model, vision, execute)");
{
  const mark = wire.length;
  const SCAN_FACTS = ["varnelle", "osmira", "celvar", "1284", "zorbia"];
  const instruction = "À partir de ce document scanné, crée un quiz de 3 questions à choix unique intitulé « Quiz Varnelle », en français, pour la classe Grade 6 en Geography.";
  try {
    const { value: turn, ms } = await timed(() => runConversationTurn(newConversation(), instruction, deps({ execute: true, attachments: decoded.get("scan-fleuves-zorbia.pdf") ?? [] })));
    const outcome = turn.run.outcomes.find((o) => ["create_quiz", "create_examination"].includes(o.tool));
    const sent = wireSince(mark);
    const authoring = sent.filter(isAuthoring);
    const quizId = outcome?.data?.quiz_id;
    const paper = quizId ? await paperFromDb(quizId) : [];
    const perQuestion = paper.map((q) => factsIn(`${q.prompt} ${q.options} ${q.explanation}`, SCAN_FACTS));
    const grounded = perQuestion.filter((f) => f.length).length;
    record(
      "D8",
      "quiz created FROM the scanned page (pixels only) and saved",
      Boolean(outcome?.ok) && authoring.some((w) => w.body.includes("data:image/png;base64,")) && paper.length >= 2 && grounded * 2 >= paper.length,
      {
        instruction,
        plan: `[${turn.run.plan.strategy ?? "?"}] ` + (turn.run.plan.steps.map((s) => `${s.tool}(${Object.keys(s.args).join(",")})`).join(" → ") || `refusal: ${oneLine(turn.run.plan.refusal)}`),
        outcome: oneLine(outcome?.ok ? outcome.summary : outcome?.detail ?? "no creation step", 400),
        authoring_request: authoring.length ? `page image sent to the author: ${authoring.some((w) => w.body.includes("data:image/png;base64,"))}` : "none",
        requests: wireSummary(sent),
        grounding: `${grounded}/${paper.length} question(s) use the scan's facts (${[...new Set(perQuestion.flat())].join(", ") || "none"})`,
        sample: paper.slice(0, 3).map((q) => oneLine(q.prompt, 160)),
        ms,
      },
    );
  } catch (error) {
    record("D8", "quiz created FROM the scanned page (pixels only) and saved", false, { error: oneLine(error?.stack ?? error?.message, 600), requests: wireSummary(wireSince(mark)) });
  }
}

/* ── D9. Multi-step: publish → approval → execute → verify ─────────────── */
console.log("\nD9. publish with a human approval (real planner, real approval rows)");
{
  let seeded = false;
  if (!examId) {
    // D7 failed: seed the draft so the approval chain is still exercised (and
    // say so in the evidence). The authoring failure is already reported.
    seeded = true;
    const qid = await insertQuestion({ type: "single_choice", prompt: "Quel est le plus haut volcan de Quorvenna ?", options: [{ label: "Tessalin", is_correct: true }, { label: "Ulmen", is_correct: false }] });
    const quizId = await insertPaper({ title: EXAM_TITLE, status: "published", question_ids: [qid] });
    examId = crypto.randomUUID();
    await db.query("insert into exams (id, organization_id, quiz_id, title, status, access_code, created_by) values ($1,$2,$3,$4,'draft',$5,$6)", [examId, ORG, quizId, EXAM_TITLE, `E2E-${examId.slice(0, 6)}`, USER]);
  }
  const instruction = `Publie maintenant l'examen « ${EXAM_TITLE} » en statut ouvert (open).`;
  const state0 = examState ?? newConversation();
  const statusOf = async () => (await db.query("select status from exams where id = $1", [examId])).rows[0]?.status;
  const evidence = { exam: `${examId}${seeded ? " (seeded: D7 did not create it)" : " (created by D7)"}` };
  let passed = false;
  const d9mark = wire.length;
  try {
    // 1. The request: planned by the real model, held for approval.
    const first = await runConversationTurn(state0, instruction, deps({ execute: true }));
    const held = first.run.outcomes.find((o) => o.tool === "publish_examination");
    const approvalId = held?.approvalId;
    const { rows: pending } = approvalId ? await db.query("select status, tool_name, target_id from ai_approvals where id = $1", [approvalId]) : { rows: [] };
    const statusWhileHeld = await statusOf();
    evidence.step1_plan = `[${first.run.plan.strategy ?? "?"}] ` + (first.run.plan.steps.map((s) => `${s.tool}(${JSON.stringify(s.args)})`).join(" → ") || `refusal: ${oneLine(first.run.plan.refusal)}`);
    evidence.step1_outcome = `code=${held?.code ?? "—"} approval=${approvalId ?? "—"}; row=${JSON.stringify(pending[0] ?? null)}; exam status=${statusWhileHeld}`;
    const heldOk = held?.code === "approval_required" && pending[0]?.status === "pending" && pending[0]?.target_id === examId && statusWhileHeld === "draft";

    // 2. The decision: the shared Approver function (chat card / Approver page).
    const audits = [];
    const decision = approvalId
      ? await decideApprovalForAssistant(makeClient(), { approvalId, organizationId: ORG, decidedBy: APPROVER, note: "Approuvé depuis le chat (e2e)", audit: async (tool) => audits.push(tool) })
      : { ok: false, message: "no approval to decide" };
    evidence.step2_decision = `${JSON.stringify(decision)}; audited=${audits.join(",") || "—"}`;

    // 3. The execution: the same instruction re-run with the approval, as the UI does.
    const second = approvalId ? await runConversationTurn(first.state, instruction, deps({ execute: true, approvalId })) : null;
    const done = second?.run.outcomes.find((o) => o.tool === "publish_examination");
    const { rows: claimed } = approvalId ? await db.query("select status, consumed_at is not null as consumed, consumed_execution_id from ai_approvals where id = $1", [approvalId]) : { rows: [] };
    const { rows: journal } = approvalId
      ? await db.query("select status, approval_id from ai_executions where tool_name = 'publish_examination' and approval_id = $1 order by created_at desc", [approvalId])
      : { rows: [] };
    const statusAfter = await statusOf();
    // Run 50266641426 failed here with no trace of what ran: record the plan.
    evidence.step3_plan = second
      ? `[${second.run.plan.strategy ?? "?"}] ` +
        (second.run.plan.steps.map((s) => `${s.tool}(${JSON.stringify(s.args)})`).join(" → ") || `refusal: ${oneLine(second.run.plan.refusal)}`) +
        (second.run.plan.note ? ` — ${oneLine(second.run.plan.note, 160)}` : "")
      : "—";
    evidence.step3_outcome = `${done?.ok ? "ok" : `code=${done?.code ?? "—"}`}: ${oneLine(done?.ok ? done.summary : done?.detail, 200)}`;
    evidence.step3_database = `exam status=${statusAfter}; approval=${JSON.stringify(claimed[0] ?? null)}; journal=${JSON.stringify(journal.map((j) => j.status))}`;
    const executedOk = Boolean(done?.ok) && statusAfter === "open" && claimed[0]?.consumed === true && journal.some((j) => j.status === "succeeded");

    // 4. The replay: the same approval cannot authorise a second execution.
    // (a) The teacher repeats the request with the same approval through the
    //     real planner. Correct outcomes: the planner sees the exam is already
    //     open and plans nothing, or the engine refuses the consumed approval.
    //     Either way nothing may execute twice.
    // (b) The guarantee itself, independent of what the model plans: the
    //     engine is handed the consumed approval directly and must refuse it
    //     (ai_claim_approval → already_used — the real SQL function).
    let replayRefused = false;
    if (approvalId) {
      const succeeded = async () => (await db.query("select count(*)::int as n from ai_executions where tool_name = 'publish_examination' and status = 'succeeded'")).rows[0].n;
      const before = await succeeded();
      let plannerOk = false;
      try {
        const third = await runConversationTurn(second.state, instruction, deps({ execute: true, approvalId }));
        const again = third.run.outcomes.find((o) => o.tool === "publish_examination");
        plannerOk = again ? !again.ok && /already been used|cannot be used/i.test(`${again.detail ?? ""}`) : true;
        evidence.step4a_repeat = again
          ? `${again.ok ? "EXECUTED AGAIN" : "refused"}: ${oneLine(again.detail, 200)}`
          : `planner planned no second publish [${third.run.plan.strategy ?? "?"}]: ${oneLine(replyOf(third), 200)}`;
      } catch (error) {
        plannerOk = error?.code === "approval_required" && /already been used/i.test(error?.message ?? "");
        evidence.step4a_repeat = `refused (${error?.code ?? "error"}): ${oneLine(error?.message, 200)}`;
      }
      let engineOk = false;
      try {
        const direct = await executeTool(
          {
            tool: "publish_examination",
            args: { examination_id: examId, status: "open", confirm: true },
            actor: ACTOR,
            scope: { surface: "native", organizationId: ORG, requestId: crypto.randomUUID() },
            execute: true,
            approvalId,
          },
          { admin: makeClient(), supabase: makeClient(), env: process.env, hasPermission: async () => true, subjectScope: async () => ({ allowed: true, label: "test" }) },
        );
        evidence.step4b_engine = `NOT refused: ${JSON.stringify({ ok: direct.ok, code: direct.code, detail: oneLine(direct.detail, 160) })}`;
      } catch (error) {
        engineOk = error?.code === "approval_required" && /already been used/i.test(error?.message ?? "");
        evidence.step4b_engine = `refused (${error?.code ?? "error"}): ${oneLine(error?.message, 200)}`;
      }
      const after = await succeeded();
      replayRefused = plannerOk && engineOk && after === before;
      evidence.step4_executions = `succeeded publish executions before/after the replays: ${before}/${after}`;
    }
    passed = heldOk && decision.ok === true && audits.includes("publish_examination") && executedOk && replayRefused;
  } catch (error) {
    evidence.error = oneLine(error?.stack ?? error?.message, 600);
  }
  evidence.requests = wireSummary(wireSince(d9mark));
  record("D9", "publish → pending approval → Approver decision → executed with that approval → verified; replay refused", passed, evidence);
}

globalThis.fetch = realFetch;
const allPassed = writeReport(true);
console.log(readFileSync(path.join(root, "documents-e2e.md"), "utf8"));
process.exit(allPassed ? 0 : 1);
