// Regression: audit() (and the server-action wrappers that delegate to it)
// must never fail an already-committed mutation. A missing service-role key
// makes createAdminClient() throw, and a failed insert returns a driver
// error — both previously surfaced as a 500 on a change that had saved.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

function compile(src, name, deps = {}) {
  const file = path.resolve(name);
  const m = new Module(file);
  const old = Module._load;
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  Module._load = function (id, parent) {
    if (parent?.filename === file && id in deps) return deps[id];
    return old.apply(this, arguments);
  };
  try {
    m._compile(ts.transpileModule(readFileSync(src, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText, file);
    return m.exports;
  } finally {
    Module._load = old;
  }
}

// Per-scenario knobs, closed over by the createAdminClient stub.
let createAdminClientImpl = () => { throw new Error("createAdminClient is not configured"); };
const inserted = [];

const auditModule = compile("src/lib/admin.ts", "scripts/__virtual_admin_never_throws.cjs", {
  "./auth": { requireSuperAdmin: async () => ({ user: { id: "actor-1" } }) },
  "./supabase/server": {
    createAdminClient: () => createAdminClientImpl(),
  },
  "./tenant": { validateSubdomain: () => ({ ok: true }) },
  "./utils": { slugify: (value) => String(value).toLowerCase().replace(/\s+/g, "-") },
});

const adminOk = (insertImpl) => () => ({
  from(table) {
    assert.equal(table, "audit_logs");
    return { insert: async (row) => { inserted.push(row); return insertImpl ? insertImpl() : { error: null }; } };
  },
});

const ctx = { user: { id: "actor-1" } };
const SECRET_MARKER = "SUPER-SECRET-MARKER-9f3b";
const METADATA = { ref: SECRET_MARKER, join_code: SECRET_MARKER };

let checks = 0;
async function check(name, fn) {
  await fn();
  checks += 1;
  console.log(`✓ ${name}`);
}

// Capture console.error so we can assert on what operators would see.
const errorLines = [];
const originalError = console.error;
console.error = (...args) => { errorLines.push(args.map(String).join(" ")); };
const resetErrors = () => { errorLines.length = 0; };
const errorsText = () => errorLines.join("\n");

try {
  await check("missing service-role configuration resolves instead of throwing", async () => {
    resetErrors();
    createAdminClientImpl = () => { throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set"); };
    await assert.doesNotReject(() => auditModule.audit(ctx, "exam.saved", "exams", "exam-1", "org-1", METADATA));
    assert.match(errorsText(), /\[audit\] unavailable/);
    assert.match(errorsText(), /exam\.saved/);
    assert.match(errorsText(), /exams/);
    assert.match(errorsText(), /org-1/);
  });

  await check("driver error on insert resolves instead of throwing", async () => {
    resetErrors();
    createAdminClientImpl = adminOk(() => ({ error: { message: "relation \"audit_logs\" does not exist" } }));
    await assert.doesNotReject(() => auditModule.audit(ctx, "question.saved", "questions", "q-7", null, METADATA));
    assert.match(errorsText(), /\[audit\] insert failed/);
    assert.match(errorsText(), /question\.saved/);
    assert.match(errorsText(), /audit_logs/);
  });

  await check("non-Error throw from the driver is also contained", async () => {
    resetErrors();
    createAdminClientImpl = adminOk(() => { throw "string failure"; });
    await assert.doesNotReject(() => auditModule.audit(ctx, "grading.saved", "grading_systems", "g-3", "org-2", {}));
    assert.match(errorsText(), /\[audit\] unavailable/);
    assert.match(errorsText(), /string failure/);
  });

  await check("successful audit writes the expected row without logging", async () => {
    resetErrors();
    inserted.length = 0;
    createAdminClientImpl = adminOk();
    await auditModule.audit(ctx, "formula.created", "formula_library", "f-42", "org-9", { title: "Quadratic" });
    assert.equal(inserted.length, 1);
    assert.deepEqual(inserted[0], {
      actor_id: "actor-1",
      organization_id: "org-9",
      action: "formula.created",
      entity: "formula_library",
      entity_id: "f-42",
      metadata: { title: "Quadratic" },
    });
    assert.equal(errorsText(), "");
  });

  await check("error logs never carry the metadata payload or secrets", async () => {
    // (a) driver message carrying a service-key shape and a JWT: redacted
    resetErrors();
    const jwt = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJVadQss5c";
    createAdminClientImpl = () => { throw new Error(`connect failed with sb_secret_ABCdef123456 and ${jwt}`); };
    await assert.doesNotReject(() => auditModule.audit(ctx, "student.registered", "students", "s-1", "org-1", METADATA));
    let logged = errorsText();
    assert.ok(!logged.includes("sb_secret_ABCdef123456"), "service-key shape must be redacted");
    assert.ok(!logged.includes(jwt), "JWT shape must be redacted");
    assert.match(logged, /\[redacted\]/);
    assert.match(logged, /student\.registered/);

    // (b) driver message carrying a key=value secret: value redacted
    resetErrors();
    createAdminClientImpl = adminOk(() => ({ error: { message: "insert denied: password=hunter2ABCDEF rejected" } }));
    await assert.doesNotReject(() => auditModule.audit(ctx, "exam.saved", "exams", "e-2", "org-1", METADATA));
    logged = errorsText();
    assert.ok(!logged.includes("hunter2ABCDEF"), "key=value secret must be redacted");
    assert.match(logged, /password=\[redacted\]/);

    // (c) metadata-only marker (present solely in METADATA) never appears
    resetErrors();
    createAdminClientImpl = adminOk(() => ({ error: { message: "generic failure" } }));
    await auditModule.audit(ctx, "exam.saved", "exams", "e-1", "org-1", METADATA);
    assert.ok(!errorsText().includes(SECRET_MARKER), "metadata values must never be logged");
    assert.ok(!/"(ref|join_code)"/.test(errorsText()), "metadata keys must never be logged");
  });

  await check("orgId nullish falls back to null in the row and 'none' in logs", async () => {
    resetErrors();
    inserted.length = 0;
    createAdminClientImpl = adminOk();
    await auditModule.audit(ctx, "settings.updated", "platform_settings", "features");
    assert.equal(inserted[0].organization_id, null);
    createAdminClientImpl = () => { throw new Error("boom"); };
    await assert.doesNotReject(() => auditModule.audit(ctx, "settings.updated", "platform_settings", "features"));
    assert.match(errorsText(), /orgId=none/);
  });
} finally {
  console.error = originalError;
}

console.log(`\nAudit never-throws suite: ${checks} checks passed.`);
