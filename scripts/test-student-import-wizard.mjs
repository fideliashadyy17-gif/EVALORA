// Component-level integration tests for StudentImportWizard with the REAL
// archive/retry module. Only the network (fetch) and the Supabase browser
// client are faked. No browser, no live service: behavioural React tests.
import "./_harness-modules.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

const ORG = "de000000-0000-4000-8000-000000000001";
const CLS = "c1000000-0000-4000-8000-000000000001";
const YEAR = "y1000000-0000-4000-8000-000000000001";

// ── Fake browser storage client ────────────────────────────────────────────
const storageState = {
  objects: new Map(),
  uploadCalls: [],
  plan: [], // queue of "ok" | { error } | { throw, store }
};
const fakeBucket = {
  async upload(p, _file, opts) {
    storageState.uploadCalls.push({ path: p, opts });
    const step = storageState.plan.length ? storageState.plan.shift() : "ok";
    if (typeof step === "object" && step.throw) {
      if (step.store) storageState.objects.set(p, { size: 42 });
      throw step.throw;
    }
    if (typeof step === "object" && step.error) return { data: null, error: step.error };
    if (storageState.objects.has(p) && opts.upsert === false) {
      return { data: null, error: { statusCode: "409", error: "Duplicate", message: "The resource already exists" } };
    }
    storageState.objects.set(p, { size: 42 });
    return { data: { path: p }, error: null };
  },
  async info(p) {
    const found = storageState.objects.get(p);
    return found ? { data: { id: "id", name: p, metadata: found }, error: null } : { data: null, error: { message: "not found" } };
  },
};

// ── Fake fetch: extraction + import endpoints ──────────────────────────────
const network = { importCalls: [], importPlan: [], refreshes: 0 };
const okImport = (batchId) => ({ ok: true, batchId, total: 1, imported: 1, updated: 0, skipped: 0, failed: 0, report: [] });
globalThis.fetch = async (url, init) => {
  if (String(url).includes("/api/students/import/extract")) {
    return new Response(JSON.stringify({ ok: true, rows: [["full_name", "class"], ["Awa Test", "6e A"]], method: "csv", warnings: [] }), { status: 200 });
  }
  if (String(url).endsWith("/api/students/import")) {
    const body = JSON.parse(init.body);
    network.importCalls.push(body);
    const step = network.importPlan.length ? network.importPlan.shift() : { status: 200, body: okImport(body.batch_id) };
    if (step.throw) throw step.throw;
    return new Response(JSON.stringify(step.body), { status: step.status, headers: { "Content-Type": "application/json" } });
  }
  throw new Error(`unexpected fetch ${url}`);
};

const file = path.resolve("scripts/__virtual_student_import_wizard.cjs");
const original = Module._load;
function StubField({ children }) { return React.createElement("div", null, children); }
const passthrough = (tag) => function StubControl({ children, ...props }) {
  const clean = Object.fromEntries(Object.entries(props).filter(([, v]) => typeof v !== "object" || v == null));
  delete clean.variant;
  return React.createElement(tag, clean, children);
};
Module._load = function (request, parent) {
  if (parent?.filename === file) {
    if (request === "next/navigation") return { useRouter: () => ({ refresh: () => { network.refreshes += 1; } }) };
    if (request === "@/lib/supabase/client") return { createClient: () => ({ storage: { from: (b) => { assert.equal(b, "student-imports"); return fakeBucket; } } }) };
    if (request === "@/components/ui") {
      return {
        Button: passthrough("button"), Input: passthrough("input"), Select: passthrough("select"),
        Field: StubField,
      };
    }
  }
  return original.apply(this, arguments);
};
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
mod._compile(ts.transpileModule(readFileSync("src/components/StudentImportWizard.tsx", "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText, file);
Module._load = original;
const { StudentImportWizard } = mod.exports;

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const settle = async () => { for (let i = 0; i < 4; i += 1) await new Promise((r) => setTimeout(r, 0)); };
const textOf = (node) => {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  return textOf(node.children ?? node.props?.children);
};

let renderer;
async function mount() {
  storageState.objects.clear(); storageState.uploadCalls = []; storageState.plan = [];
  network.importCalls = []; network.importPlan = []; network.refreshes = 0;
  await act(async () => {
    renderer = TestRenderer.create(React.createElement(StudentImportWizard, {
      organizationId: ORG,
      classes: [{ id: CLS, name: "6e A", code: "6A", academic_year_id: YEAR, status: "active" }],
      years: [{ id: YEAR, name: "2026/2027", is_current: true }],
      existing: { refs: [], emails: [], nameDob: [] },
    }));
    await settle();
  });
}
function button(label) {
  const found = renderer.root.findAllByType("button").find((b) => textOf(b).includes(label));
  assert.ok(found, `button containing “${label}” not found; page says: ${textOf(renderer.toJSON()).slice(0, 400)}`);
  return found;
}
const alertText = () => renderer.root.findAll((n) => n.props?.role === "alert").map(textOf).join(" ");
async function click(label) { await act(async () => { button(label).props.onClick(); await settle(); }); }
/** Start an action that performs real backoff sleeps, then poll its outcome. */
async function runUntil(label, done, timeoutMs = 8000) {
  await act(async () => { button(label).props.onClick(); });
  const start = Date.now();
  for (;;) {
    await act(async () => { await new Promise((r) => setTimeout(r, 25)); });
    if (done()) { await act(async () => { await settle(); }); return; }
    if (Date.now() - start > timeoutMs) throw new Error(`timed out after “${label}”: ${textOf(renderer.toJSON()).slice(0, 400)}`);
  }
}
async function reachConfirm(fileName = "register.csv") {
  const register = new File(["full_name,class\nAwa Test,6e A\n"], fileName, { type: "text/csv" });
  await act(async () => {
    renderer.root.findByProps({ "aria-label": "Student import file" }).props.onChange({ target: { files: [register] } });
    await settle();
  });
  await click("Continue to preview");
  await click("Review confirmation");
  await act(async () => {
    const boxes = renderer.root.findAll((n) => n.type === "input" && n.props.type === "checkbox");
    boxes[boxes.length - 1].props.onChange({ target: { checked: true } });
    await settle();
  });
  return register;
}

let checks = 0;
async function test(name, fn) { await fn(); checks += 1; console.log(`  ✓ ${name}`); }

await test("a permanent Storage refusal shows an explicit error, never submits the import, and offers Retry", async () => {
  await mount();
  storageState.plan = [{ error: { statusCode: "403", message: "new row violates row-level security policy" } }];
  await reachConfirm();
  await click("Import 1 student(s)");
  assert.equal(network.importCalls.length, 0, "import API must NOT be called when archiving failed");
  assert.equal(storageState.uploadCalls.length, 1);
  assert.match(alertText(), /not allowed to write to this school's import archive/);
  assert.match(alertText(), /No student was imported\./);
  button("Retry import (1 student(s))"); // stays on confirmation, retry offered
  // Fix the underlying permission problem, then retry the SAME batch.
  await click("Retry import");
  assert.equal(storageState.uploadCalls.length, 2);
  assert.equal(storageState.uploadCalls[0].path, storageState.uploadCalls[1].path, "same deterministic key");
  assert.equal(network.importCalls.length, 1);
  assert.equal(network.importCalls[0].file.storage_path, storageState.uploadCalls[1].path);
  assert.ok(network.importCalls[0].file.storage_path, "storage_path is never null");
  assert.match(textOf(renderer.toJSON()), /Import complete/);
  assert.equal(network.refreshes, 1);
});

await test("a transient 503 is retried automatically on the same key and then succeeds", async () => {
  await mount();
  storageState.plan = [{ error: { statusCode: "503", message: "Service Unavailable" } }];
  await reachConfirm();
  await runUntil("Import 1 student(s)", () => textOf(renderer.toJSON()).includes("Import complete"));
  assert.equal(storageState.uploadCalls.length, 2);
  assert.equal(storageState.uploadCalls[0].path, storageState.uploadCalls[1].path);
  assert.equal(storageState.objects.size, 1);
  assert.equal(network.importCalls.length, 1);
  assert.match(textOf(renderer.toJSON()), /Import complete/);
});

await test("when only the server import fails, Retry reuses the archived file and the same batch (zero duplicate upload)", async () => {
  await mount();
  network.importPlan = Array.from({ length: 3 }, () => ({ status: 503, body: { ok: false, error: "temporarily down" } }));
  await reachConfirm();
  // Exhaust the 3 automatic submission attempts (400 ms + 1200 ms backoff).
  await runUntil("Import 1 student(s)", () => alertText().includes("Retry import"));
  assert.equal(network.importCalls.length, 3);
  assert.equal(storageState.uploadCalls.length, 1, "file archived exactly once");
  assert.match(alertText(), /Retry import/);
  assert.match(textOf(renderer.toJSON()), /Original file safely archived/);
  const archivedPath = storageState.uploadCalls[0].path;
  const firstBatch = network.importCalls[0].batch_id;
  await click("Retry import");
  assert.equal(storageState.uploadCalls.length, 1, "manual retry must NOT upload a second copy");
  assert.equal(network.importCalls.length, 4);
  assert.equal(network.importCalls[3].batch_id, firstBatch, "same batch id across retries");
  assert.equal(network.importCalls[3].file.storage_path, archivedPath);
  assert.equal(storageState.objects.size, 1);
  assert.match(textOf(renderer.toJSON()), /Import complete/);
});

await test("a dropped connection AFTER Storage saved the bytes is detected via info() and reused", async () => {
  await mount();
  storageState.plan = [{ throw: new TypeError("Failed to fetch"), store: true }];
  await reachConfirm();
  await click("Import 1 student(s)");
  assert.equal(storageState.uploadCalls.length, 1, "no second upload once info() confirms the object");
  assert.equal(network.importCalls.length, 1);
  assert.equal(network.importCalls[0].file.storage_path, storageState.uploadCalls[0].path);
  assert.match(textOf(renderer.toJSON()), /Import complete/);
});

await test("a genuine duplicate-file 409 from another batch keeps the informational behaviour", async () => {
  await mount();
  network.importPlan = [{ status: 409, body: { ok: false, duplicateFile: true, batchId: "older", error: "This exact file was already imported on 13/12/2026 (1 students). Nothing was imported again." } }];
  await reachConfirm();
  await click("Import 1 student(s)");
  assert.match(textOf(renderer.toJSON()), /already imported on 13\/12\/2026/);
  assert.equal(alertText(), "", "duplicateFile is an informational notice, not a crash");
});

await test("starting over with a new file mints a fresh batch and archive slot", async () => {
  await mount();
  await reachConfirm("first.csv");
  await click("Import 1 student(s)");
  const firstBatch = network.importCalls[0].batch_id;
  await click("Import another file");
  await reachConfirm("second.csv");
  await click("Import 1 student(s)");
  const secondBatch = network.importCalls[1].batch_id;
  assert.notEqual(firstBatch, secondBatch);
  assert.notEqual(network.importCalls[0].file.storage_path, network.importCalls[1].file.storage_path);
  assert.equal(storageState.objects.size, 2);
});

await test("an archive_invalid/missing server verdict discards the cached key so Retry starts a fresh slot", async () => {
  await mount();
  network.importPlan = [{ status: 400, body: { ok: false, code: "archive_missing", error: "The original file is not present in the school archive. Nothing was imported; start the import again to upload a fresh copy." } }];
  await reachConfirm();
  await click("Import 1 student(s)");
  assert.match(alertText(), /not present in the school archive/);
  assert.equal(network.importCalls.length, 1);
  const brokenBatch = network.importCalls[0].batch_id;
  const brokenPath = storageState.uploadCalls[0].path;
  await click("Retry import");
  assert.equal(storageState.uploadCalls.length, 2, "a fresh copy is uploaded instead of trusting the rejected cache");
  assert.notEqual(storageState.uploadCalls[1].path, brokenPath);
  assert.notEqual(network.importCalls[1].batch_id, brokenBatch);
  assert.match(textOf(renderer.toJSON()), /Import complete/);
});

await act(async () => { renderer.unmount(); });
console.log(`\nstudent-import wizard: ${checks} checks passed`);
