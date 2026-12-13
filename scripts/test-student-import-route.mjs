// Exercises the REAL /api/students/import route with a stateful in-memory
// PostgREST + Storage boundary: authoritative archive gate, tenant binding,
// idempotent retry of the same batch, and duplicate-file protection.
import "./_harness-modules.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

const ORG = "de000000-0000-4000-8000-000000000001";
const CLS = "c1000000-0000-4000-8000-000000000001";
const YEAR = "y1000000-0000-4000-8000-000000000001";
const USER = "u1000000-0000-4000-8000-000000000001";

function makeDb() {
  return {
    tables: {
      import_batches: [],
      classes: [{ id: CLS, name: "6e A", code: "6A", academic_year_id: YEAR, status: "active", organization_id: ORG }],
      students: [],
      student_enrollments: [],
      academic_years: [{ id: YEAR, name: "2026/2027", organization_id: ORG }],
    },
    objects: new Map(), // storage_path -> { size }
    canOperate: true,
    failBatchInsert: null,
    infoCalls: 0,
    audits: [],
    nextStudent: 1,
  };
}

class Query {
  constructor(db, table) { this.db = db; this.table = table; this.op = "select"; this.filters = []; this.single = false; this.returning = false; }
  select() { if (this.op === "insert" || this.op === "update") this.returning = true; return this; }
  insert(rows) { this.op = "insert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  update(patch) { this.op = "update"; this.patch = patch; return this; }
  upsert(rows) { this.op = "upsert"; this.rows = Array.isArray(rows) ? rows : [rows]; return this; }
  delete() { this.op = "delete"; return this; }
  eq(col, val) { this.filters.push((r) => r[col] === val); return this; }
  neq(col, val) { this.filters.push((r) => r[col] !== val); return this; }
  in(col, vals) { this.filters.push((r) => vals.includes(r[col])); return this; }
  limit() { return this; }
  maybeSingle() { this.single = true; return this; }
  matched() { return this.db.tables[this.table].filter((r) => this.filters.every((f) => f(r))); }
  then(resolve, reject) { return Promise.resolve(this.exec()).then(resolve, reject); }
  exec() {
    const db = this.db;
    const rows = db.tables[this.table];
    if (this.op === "select") {
      const found = this.matched();
      return { data: this.single ? (found[0] ?? null) : found.map((r) => ({ ...r })), error: null };
    }
    if (this.op === "insert") {
      if (this.table === "import_batches") {
        if (db.failBatchInsert) return { data: null, error: db.failBatchInsert };
        if (rows.some((r) => r.id === this.rows[0].id)) return { data: null, error: { code: "23505", message: "duplicate key value violates unique constraint" } };
      }
      const inserted = this.rows.map((row) => {
        const record = { ...row };
        if (this.table === "import_batches") record.created_at ??= new Date().toISOString();
        if (this.table === "students") record.id ??= `s${db.nextStudent++}`;
        rows.push(record);
        return { ...record };
      });
      return { data: this.returning ? inserted : null, error: null };
    }
    if (this.op === "update") {
      const found = this.matched();
      for (const r of found) Object.assign(r, this.patch);
      return { data: this.returning ? found : null, error: null };
    }
    if (this.op === "upsert") {
      for (const row of this.rows) {
        const existing = rows.find((r) => r.student_id === row.student_id && r.class_id === row.class_id);
        if (existing) Object.assign(existing, row); else rows.push({ ...row });
      }
      return { data: null, error: null };
    }
    if (this.op === "delete") {
      const doomed = new Set(this.matched());
      db.tables[this.table] = rows.filter((r) => !doomed.has(r));
      return { data: null, error: null };
    }
    throw new Error(`unsupported op ${this.op}`);
  }
}

let ctx;
let db;
const supabaseStub = {
  from: (table) => new Query(db, table),
  storage: {
    from: (bucket) => ({
      info: async (p) => {
        assert.equal(bucket, "student-imports");
        db.infoCalls += 1;
        const obj = db.objects.get(p);
        return obj ? { data: { id: "obj", name: p, metadata: { size: obj.size } }, error: null } : { data: null, error: { message: "Object not found" } };
      },
    }),
  },
};

const file = path.resolve("scripts/__virtual_student_import_route.cjs");
const original = Module._load;
Module._load = function (request, parent) {
  if (parent?.filename === file) {
    if (request === "@/lib/auth") return { getSessionContext: async () => ctx, activeOrg: (c) => c.org ?? null };
    if (request === "@/lib/operationalAccess") return { canOperate: async () => db.canOperate };
    if (request === "@/lib/supabase/server") return { createClient: async () => supabaseStub };
    if (request === "@/lib/admin") return { audit: async (...args) => { db.audits.push(args); } };
    if (request === "@/lib/formattingRequest") return { requestFormatter: async () => ({ dateTime: () => "13/12/2026 07:00" }) };
    if (request === "next/server") return { NextResponse: { json: (body, opts) => ({ status: opts?.status ?? 200, body }) } };
  }
  return original.apply(this, arguments);
};
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(ts.transpileModule(readFileSync("src/app/api/students/import/route.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
Module._load = original;
const { POST } = mod.exports;

function freshSession() {
  ctx = { user: { id: USER }, profile: { platform_role: "user", status: "active" }, org: { id: ORG, role: "teacher" } };
  db = makeDb();
}
function payload(batchId, overrides = {}) {
  const body = {
    organization_id: ORG, batch_id: batchId, duplicate_mode: "skip",
    file: { name: "register.csv", type: "csv", hash: "a".repeat(64), size: 42, storage_path: `${ORG}/${batchId}/register.csv` },
    records: [{
      row: 2, include: true, full_name: "Awa Synthétique", student_ref: `REF-${batchId.slice(0, 8)}`,
      email: "", gender: "female", date_of_birth: "2014-03-02", phone: "", guardian_name: "", guardian_contact: "",
      class_name: "6e A", class_id: CLS, academic_year: "",
    }],
    ...overrides,
  };
  if (!("file" in overrides)) db.objects.set(body.file.storage_path, { size: 42 });
  return body;
}
const post = (body) => POST({ json: async () => body });
let checks = 0;
async function test(name, fn) { freshSession(); await fn(); checks += 1; console.log(`  ✓ ${name}`); }

await test("storage_path=null is refused with archive_missing and ZERO database writes", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch, { file: { name: "register.csv", hash: "a".repeat(64), size: 42, storage_path: null } });
  const res = await post(body);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "archive_missing");
  assert.match(res.body.error, /not saved to the school archive/);
  assert.equal(db.tables.import_batches.length, 0);
  assert.equal(db.tables.students.length, 0);
});

await test("missing storage_path, foreign org, foreign batch and traversal are all refused", async () => {
  for (const [expectedCode, mutate] of [
    ["archive_missing", (b) => { delete b.file.storage_path; }],
    ["archive_invalid", (b) => { b.file.storage_path = `aaaaaaaa-0000-4000-8000-000000000000/${b.batch_id}/register.csv`; }],
    ["archive_invalid", (b) => { b.file.storage_path = `${ORG}/${crypto.randomUUID()}/register.csv`; }],
    ["archive_invalid", (b) => { b.file.storage_path = `${ORG}/${b.batch_id}/../escape.csv`; }],
    ["archive_invalid", (b) => { b.file.storage_path = `${ORG}/${b.batch_id}/nested/register.csv`; }],
  ]) {
    const batch = crypto.randomUUID();
    const body = payload(batch);
    db.objects.delete(body.file.storage_path);
    mutate(body);
    const res = await post(body);
    assert.equal(res.status, 400, JSON.stringify(res.body));
    assert.equal(res.body.code, expectedCode);
  }
  assert.equal(db.tables.import_batches.length, 0);
  assert.equal(db.tables.students.length, 0);
  assert.equal(db.infoCalls, 0, "invalid paths never even reach Storage");
});

await test("an archive object that does not exist is refused (no phantom archive)", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  db.objects.delete(body.file.storage_path);
  const res = await post(body);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "archive_missing");
  assert.equal(db.tables.students.length, 0);
  assert.equal(db.tables.import_batches.length, 0);
});

await test("a size mismatch between the register and the archived bytes is refused", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  db.objects.set(body.file.storage_path, { size: 999 });
  const res = await post(body);
  assert.equal(res.status, 400);
  assert.equal(res.body.code, "archive_mismatch");
  assert.equal(db.tables.students.length, 0);
});

await test("permission denial happens BEFORE any archive lookup", async () => {
  db.canOperate = false;
  const res = await post(payload(crypto.randomUUID()));
  assert.equal(res.status, 403);
  assert.equal(db.infoCalls, 0);
});

await test("happy path stores students, enrollment, completed batch WITH archive path and audit", async () => {
  const batch = crypto.randomUUID();
  const res = await post(payload(batch));
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.ok, true);
  assert.equal(res.body.imported, 1);
  assert.equal(db.tables.students.length, 1);
  assert.equal(db.tables.student_enrollments.length, 1);
  const stored = db.tables.import_batches.find((b) => b.id === batch);
  assert.equal(stored.status, "completed");
  assert.equal(stored.storage_path, `${ORG}/${batch}/register.csv`);
  assert.equal(db.audits.length, 1);
});

await test("retrying a COMPLETED batch returns its stored result without re-importing", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  const first = await post(body);
  assert.equal(first.body.ok, true);
  const second = await post(body); // same batch id: lost-response retry
  assert.equal(second.status, 200);
  assert.equal(second.body.ok, true);
  assert.equal(second.body.resumed, true);
  assert.equal(second.body.imported, 1);
  assert.equal(db.tables.students.length, 1, "no duplicate student on retry");
  assert.equal(db.tables.import_batches.length, 1);
  assert.equal(db.audits.length, 1, "no second audit event for the same batch");
});

await test("a batch FAILED by a validation error is resumed and completed on retry", async () => {
  const batch = crypto.randomUUID();
  const bad = payload(batch, { default_class_id: "c9999999-0000-4000-8000-000000000009" });
  const first = await post(bad);
  assert.equal(first.status, 400);
  assert.equal(db.tables.import_batches[0].status, "failed");
  assert.equal(db.tables.students.length, 0);
  const retry = payload(batch); // corrected payload, SAME batch id and archive
  const second = await post(retry);
  assert.equal(second.status, 200, JSON.stringify(second.body));
  assert.equal(second.body.imported, 1);
  assert.equal(db.tables.import_batches.length, 1, "resume reuses the batch row");
  assert.equal(db.tables.import_batches[0].status, "completed");
  assert.equal(db.tables.students.length, 1);
});

await test("a fresh in-flight batch returns 409 import_in_progress and writes nothing", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  db.tables.import_batches.push({ id: batch, organization_id: ORG, created_by: USER, kind: "students", status: "processing", file_hash: body.file.hash, created_at: new Date().toISOString(), report: null });
  const res = await post(body);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "import_in_progress");
  assert.equal(db.tables.students.length, 0);
});

await test("a STALE processing batch (dead worker) can be resumed safely", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  db.tables.import_batches.push({ id: batch, organization_id: ORG, created_by: USER, kind: "students", status: "processing", file_hash: body.file.hash, created_at: new Date(Date.now() - 3600_000).toISOString(), report: null });
  const res = await post(body);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  assert.equal(res.body.imported, 1);
  assert.equal(db.tables.import_batches.length, 1);
});

await test("re-importing the same file hash as a NEW batch is still blocked as duplicateFile", async () => {
  const firstBatch = crypto.randomUUID();
  assert.equal((await post(payload(firstBatch))).body.ok, true);
  const secondBatch = crypto.randomUUID();
  const res = await post(payload(secondBatch));
  assert.equal(res.status, 409);
  assert.equal(res.body.duplicateFile, true);
  assert.equal(res.body.batchId, firstBatch);
  assert.equal(db.tables.students.length, 1);
});

await test("a batch id owned by another user cannot be hijacked or resumed", async () => {
  const batch = crypto.randomUUID();
  const body = payload(batch);
  db.tables.import_batches.push({ id: batch, organization_id: ORG, created_by: "someone-else", kind: "students", status: "completed", file_hash: body.file.hash, created_at: new Date().toISOString(), report: { rows: [] } });
  const res = await post(body);
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "batch_conflict");
  assert.equal(db.tables.students.length, 0);
});

await test("a database failure opening the batch aborts BEFORE any student insert", async () => {
  db.failBatchInsert = { code: "53300", message: "too many connections" };
  const res = await post(payload(crypto.randomUUID()));
  assert.equal(res.status, 500);
  assert.equal(db.tables.students.length, 0);
});

await test("a concurrent first insert (23505) is reported as in-progress, never double-run", async () => {
  db.failBatchInsert = { code: "23505", message: "duplicate key" };
  const res = await post(payload(crypto.randomUUID()));
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "import_in_progress");
  assert.equal(db.tables.students.length, 0);
});

console.log(`\nstudent-import route: ${checks} checks passed`);
