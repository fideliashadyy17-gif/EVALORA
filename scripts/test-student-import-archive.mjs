// Unit tests for the student-import archive + submission state machine.
// Pure in-memory ports: no network, no storage, no credentials.
import "./_harness-modules.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

const file = path.resolve("scripts/__virtual_student_import_archive.cjs");
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(ts.transpileModule(readFileSync("src/lib/studentImportArchive.ts", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, file);
const {
  archiveStudentImportFile, classifyArchiveError, isExpectedImportStoragePath,
  safeImportFileName, studentImportStoragePath, submitStudentImport,
} = mod.exports;

let checks = 0;
async function test(name, fn) { await fn(); checks += 1; console.log(`  ✓ ${name}`); }
const noWait = async () => {};
const ORG = "de000000-0000-4000-8000-000000000001";
const BATCH = "11111111-2222-4333-8444-555555555555";

/** Scriptable fake Storage port. Each step: {error} | {throw} | {ok:true}. */
function fakePort(steps, { storedAfterThrow = false } = {}) {
  const calls = [];
  const stored = new Set();
  let i = 0;
  return {
    calls, stored,
    async upload(p, opts) {
      calls.push({ path: p, opts });
      const step = steps[Math.min(i, steps.length - 1)] ?? { ok: true };
      i += 1;
      if (step.throw) {
        if (storedAfterThrow) stored.add(p);
        throw step.throw;
      }
      if (step.error) return { error: step.error };
      if (stored.has(p) && opts.upsert === false) return { error: { statusCode: "409", error: "Duplicate", message: "The resource already exists" } };
      stored.add(p);
      return { error: null };
    },
    async exists(p) { return stored.has(p); },
  };
}
const base = (port, extra = {}) => ({
  storage: port, organizationId: ORG, batchId: BATCH, fileName: "élèves 6ème A.csv",
  contentType: "text/csv", sleep: noWait, ...extra,
});

await test("archive keys are deterministic, sanitised and traversal-free", () => {
  const p1 = studentImportStoragePath(ORG, BATCH, "élèves 6ème A.csv");
  const p2 = studentImportStoragePath(ORG, BATCH, "élèves 6ème A.csv");
  assert.equal(p1, p2);
  assert.ok(p1.startsWith(`${ORG}/${BATCH}/`));
  assert.ok(!p1.includes(" ") && !p1.includes(".."));
  const hostile = safeImportFileName("../../etc/passwd");
  assert.ok(!hostile.includes("/") && !hostile.includes("..") && hostile.endsWith("etc_passwd"));
  assert.equal(safeImportFileName("..."), "_");
  assert.equal(safeImportFileName(""), "register.csv");
  assert.ok(isExpectedImportStoragePath(p1, ORG, BATCH));
  assert.ok(!isExpectedImportStoragePath(p1, "aaaaaaaa-0000-4000-8000-000000000000", BATCH), "foreign org refused");
  assert.ok(!isExpectedImportStoragePath(p1, ORG, "99999999-2222-4333-8444-555555555555"), "foreign batch refused");
  assert.ok(!isExpectedImportStoragePath(`${ORG}/${BATCH}/nested/x.csv`, ORG, BATCH));
  assert.ok(!isExpectedImportStoragePath(`${ORG}/${BATCH}/..%2f..`, ORG, BATCH));
  assert.ok(!isExpectedImportStoragePath("", ORG, BATCH));
});

await test("first-attempt success uploads exactly once with upsert=false", async () => {
  const port = fakePort([{ ok: true }]);
  const res = await archiveStudentImportFile(base(port));
  assert.deepEqual(res, { ok: true, storagePath: studentImportStoragePath(ORG, BATCH, "élèves 6ème A.csv"), attempts: 1, reused: false });
  assert.equal(port.calls.length, 1);
  assert.equal(port.calls[0].opts.upsert, false);
  assert.equal(port.calls[0].opts.contentType, "text/csv");
});

for (const [label, error, code] of [
  ["RLS refusal", { statusCode: "403", message: "new row violates row-level security policy" }, "permission"],
  ["MIME refusal", { statusCode: "400", message: "mime type text/html is not supported" }, "mime"],
  ["oversize refusal", { statusCode: "413", message: "The object exceeded the maximum allowed size" }, "too_large"],
  ["plan quota refusal", { statusCode: "500", message: "This workspace has reached its plan storage limit (5120 MB)", detail: "PLAN_LIMIT:storage_mb:5120" }, "quota"],
  ["storage entitlement refusal", { statusCode: "500", message: "Storage is unavailable for this workspace or its plan does not include storage.", detail: "FEATURE_DISABLED:storage" }, "entitlement"],
]) {
  await test(`permanent ${label} fails after ONE attempt with an explicit message`, async () => {
    const port = fakePort([{ error }]);
    const res = await archiveStudentImportFile(base(port));
    assert.equal(res.ok, false);
    assert.equal(res.attempts, 1);
    assert.equal(port.calls.length, 1, "permanent errors must never be retried");
    assert.equal(res.error.code, code);
    assert.equal(res.error.retryable, false);
    assert.match(res.error.message, /No student was imported\./);
    assert.ok(res.error.message.length > 60, "message must be actionable, not a bare code");
  });
}

await test("transient 503 then success retries on the IDENTICAL key", async () => {
  const port = fakePort([{ error: { statusCode: "503", message: "Service Unavailable" } }, { ok: true }]);
  const delays = [];
  const res = await archiveStudentImportFile(base(port, { sleep: async (ms) => { delays.push(ms); } }));
  assert.equal(res.ok, true);
  assert.equal(res.attempts, 2);
  assert.equal(port.calls.length, 2);
  assert.equal(port.calls[0].path, port.calls[1].path, "retry must target the same object key");
  assert.equal(port.stored.size, 1, "exactly one object stored");
  assert.deepEqual(delays, [400]);
});

await test("transient exhaustion is bounded, backs off and reports a retryable failure", async () => {
  const port = fakePort([{ error: { statusCode: "429", message: "Too Many Requests" } }]);
  const delays = [];
  const res = await archiveStudentImportFile(base(port, { sleep: async (ms) => { delays.push(ms); } }));
  assert.equal(res.ok, false);
  assert.equal(res.attempts, 3);
  assert.equal(port.calls.length, 3);
  assert.deepEqual(delays, [400, 1200]);
  assert.equal(res.error.code, "transient");
  assert.equal(res.error.retryable, true);
  assert.match(res.error.message, /Retry import/);
});

await test("network drop AFTER the server stored the bytes reuses the object — no second upload", async () => {
  const port = fakePort([{ throw: new TypeError("Failed to fetch") }], { storedAfterThrow: true });
  const res = await archiveStudentImportFile(base(port));
  assert.equal(res.ok, true);
  assert.equal(res.reused, true);
  assert.equal(res.attempts, 1);
  assert.equal(port.calls.length, 1, "confirmed archived object must not be re-uploaded");
  assert.equal(port.stored.size, 1);
});

await test("network drop WITHOUT a stored object retries, then succeeds once", async () => {
  const port = fakePort([{ throw: new TypeError("Failed to fetch") }, { ok: true }]);
  const res = await archiveStudentImportFile(base(port));
  assert.equal(res.ok, true);
  assert.equal(res.reused, false);
  assert.equal(port.calls.length, 2);
  assert.equal(port.calls[0].path, port.calls[1].path);
});

await test("a Duplicate answer on our own batch key is confirmed and reused, never duplicated", async () => {
  const port = fakePort([{ ok: true }]);
  const path = studentImportStoragePath(ORG, BATCH, "élèves 6ème A.csv");
  port.stored.add(path); // previous wizard attempt stored it before its response was lost
  const res = await archiveStudentImportFile(base(port));
  assert.equal(res.ok, true);
  assert.equal(res.reused, true);
  assert.equal(port.stored.size, 1);
});

await test("an unconfirmable Duplicate answer never becomes a silent success", async () => {
  const port = fakePort([{ error: { statusCode: "409", error: "Duplicate", message: "The resource already exists" } }]);
  const res = await archiveStudentImportFile(base(port));
  assert.equal(res.ok, false);
  assert.equal(res.error.code, "conflict");
  assert.match(res.error.message, /No student was imported\./);
});

await test("thrown non-transient errors are classified and reported explicitly", () => {
  const err = classifyArchiveError(new Error("weird storage failure"));
  assert.equal(err.code, "unknown");
  assert.match(err.message, /weird storage failure/);
  assert.match(err.message, /No student was imported\./);
  assert.equal(classifyArchiveError(new DOMException("aborted", "AbortError")).code, "transient");
});

// ── submitStudentImport ────────────────────────────────────────────────────
const jsonResponse = (status, body) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

await test("submission returns 4xx immediately without retrying", async () => {
  let calls = 0;
  const { response, data } = await submitStudentImport({
    payload: { batch_id: BATCH }, sleep: noWait,
    fetchImpl: async () => { calls += 1; return jsonResponse(403, { ok: false, error: "denied" }); },
  });
  assert.equal(calls, 1);
  assert.equal(response.status, 403);
  assert.equal(data.error, "denied");
});

await test("submission retries 502 with the byte-identical body (same batch + path)", async () => {
  const bodies = [];
  const { response, data } = await submitStudentImport({
    payload: { batch_id: BATCH, file: { storage_path: "org/batch/a.csv" } }, sleep: noWait,
    fetchImpl: async (_url, init) => {
      bodies.push(init.body);
      return bodies.length === 1 ? new Response("<html>Bad Gateway</html>", { status: 502 }) : jsonResponse(200, { ok: true, batchId: BATCH });
    },
  });
  assert.equal(bodies.length, 2);
  assert.equal(bodies[0], bodies[1]);
  assert.equal(response.status, 200);
  assert.equal(data.ok, true);
});

await test("submission retries a dropped connection and preserves the payload", async () => {
  let calls = 0;
  const { data } = await submitStudentImport({
    payload: { batch_id: BATCH }, sleep: noWait,
    fetchImpl: async () => { calls += 1; if (calls === 1) throw new TypeError("Failed to fetch"); return jsonResponse(200, { ok: true, resumed: true }); },
  });
  assert.equal(calls, 2);
  assert.equal(data.resumed, true);
});

await test("submission does NOT retry a non-transient thrown error", async () => {
  let calls = 0;
  await assert.rejects(() => submitStudentImport({
    payload: {}, sleep: noWait,
    fetchImpl: async () => { calls += 1; throw new Error("CORS preflight rejected"); },
  }), /CORS preflight/);
  assert.equal(calls, 1);
});

await test("an unreadable CDN error page after the last attempt becomes an explicit retry-safe error", async () => {
  let calls = 0;
  await assert.rejects(() => submitStudentImport({
    payload: {}, sleep: noWait,
    fetchImpl: async () => { calls += 1; return new Response("<html>503</html>", { status: 503 }); },
  }), /already archived.*Retry import/s);
  assert.equal(calls, 3);
});

console.log(`\nstudent-import archive: ${checks} checks passed`);
