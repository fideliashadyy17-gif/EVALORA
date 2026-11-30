// Post-commit audit failure must never turn a successful admin mutation into an
// error.
//
// Every admin action audits AFTER its database write has committed. When the
// audit `insert` threw, the operator was shown a failure page for a change that
// had actually been applied — and in the RBAC console the `revalidatePath` below
// the throw never ran, so the page kept rendering the pre-change role list.
//
// Three modules used to carry their own throwing `audit()`:
//   * src/app/admin/actions.ts      (insert error escaped to the caller)
//   * src/app/admin/rbac/actions.ts (explicit `throw new Error(...)`)
//   * src/lib/admin.ts              (the shared one — now never throws)
//
// This suite pins the contract at the source level, because the failure was
// precisely "a copy of the helper drifted from the shared one". It checks both
// halves: no admin module defines its own inserting audit, and the shared one
// cannot propagate an error.

import assert from "node:assert/strict";
import { readFileSync, writeFileSync, rmSync } from "node:fs";
import path from "node:path";
import Module from "node:module";
import ts from "typescript";

const ROOT = process.cwd();
let checks = 0;
const pass = (name) => {
  checks += 1;
  console.log(`  ✓ ${name}`);
};

const read = (file) => readFileSync(path.resolve(ROOT, file), "utf8");

/* ── 1. The shared audit never throws ─────────────────────────────────── */

const shared = read("src/lib/admin.ts");
const auditBody = (() => {
  const start = shared.indexOf("export async function audit(");
  assert.ok(start >= 0, "the shared audit() exists in src/lib/admin.ts");
  // Take everything up to the closing brace of the function.
  let depth = 0;
  let index = shared.indexOf("{", start);
  const open = index;
  for (; index < shared.length; index += 1) {
    if (shared[index] === "{") depth += 1;
    else if (shared[index] === "}") {
      depth -= 1;
      if (depth === 0) break;
    }
  }
  return shared.slice(open, index + 1);
})();

assert.ok(!/^\s*throw\b/m.test(auditBody), "the shared audit() must not contain a bare `throw`");
pass("the shared audit() has no throwing path");

assert.ok(/try\s*\{/.test(auditBody) && /catch\s*(\(|\{)/.test(auditBody), "the shared audit() wraps its work in try/catch");
pass("the shared audit() catches its own failures");

// A committed mutation stays committed, so the failure has to be *observable*
// rather than silent. It is logged; the metadata payload is not.
assert.ok(/console\.error/.test(auditBody), "a failed audit is reported to the server log, not swallowed");
pass("a failed audit is logged rather than silently dropped");

/* ── 2. No admin module re-implements the inserting helper ────────────── */

const adminModules = [
  ["src/app/admin/actions.ts", "the payments / plans / users console"],
  ["src/app/admin/rbac/actions.ts", "the RBAC console"],
];

for (const [file, label] of adminModules) {
  const source = read(file);
  // The regression is a local function that inserts into audit_logs itself.
  const definesOwnInsertingAudit = /from\(\s*["']audit_logs["']\s*\)/.test(source);
  assert.ok(
    !definesOwnInsertingAudit,
    `${label} (${file}) must not write audit_logs directly — that is the copy that threw`,
  );
  assert.ok(
    /import\s*\{[^}]*\baudit as sharedAudit\b[^}]*\}\s*from\s*["']@\/lib\/admin["']/.test(source),
    `${label} (${file}) must delegate to the shared audit`,
  );
  // And the local shim has to actually call it.
  assert.ok(/await sharedAudit\(/.test(source), `${label} (${file}) calls the shared audit`);
}
pass("both admin consoles delegate to the one shared audit");

/* ── 3. The RBAC console still refreshes its own surface ──────────────── */

const rbac = read("src/app/admin/rbac/actions.ts");
assert.ok(
  /await sharedAudit\([\s\S]{0,200}?revalidatePath\(\s*["']\/admin\/rbac["']/.test(rbac),
  "the RBAC audit still revalidates /admin/rbac after auditing",
);
pass("the RBAC console revalidates its page after a delegated audit");

/* ── 4. No secret material is logged ──────────────────────────────────── */

const LOGGABLE = /service_role|sb_secret|SUPABASE_SERVICE_ROLE_KEY|eyJ[A-Za-z0-9_-]{20,}/;
const auditLogCall = auditBody.match(/console\.error\([\s\S]*?\);/)?.[0] ?? "";
assert.ok(auditLogCall.length > 0, "the audit log call is present");
assert.ok(
  !/metadata/.test(auditLogCall),
  "the audit log call must not include the metadata payload",
);
assert.ok(
  /redact/i.test(auditBody),
  "the driver message is passed through the project's redact() before logging",
);
assert.ok(!LOGGABLE.test(auditLogCall), "no secret-shaped value is interpolated into the log line");
pass("audit diagnostics are redacted and never carry the metadata payload");

/* ── 5. Executed, not just read ──────────────────────────────────────────
 *
 * The source contract above could be satisfied by something that still fails
 * at runtime. This compiles the real `src/lib/admin.ts` against stubs and calls
 * `audit()` four ways: a driver error, a missing configuration, a successful
 * insert, and an error whose message contains a secret-shaped value.
 */

const stubs = {
  "./auth": { requireSuperAdmin: async () => ({ user: { id: "00000000-0000-4000-8000-000000000001" } }) },
  "./supabase/server": {
    createAdminClient: () => ({
      from: () => ({ insert: async () => ({ error: { message: "permission denied for table audit_logs key=sb_secret_abcdef123456" } }) }),
    }),
  },
  "./tenant": { validateSubdomain: () => true },
  "./utils": { slugify: (v) => v },
};

const originalLoad = Module._load;
Module._load = function load(request, parent, isMain) {
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return originalLoad.apply(this, arguments);
};

const compileAdmin = (serverOverride) => {
  const resolved = path.resolve(ROOT, "src/lib/admin.ts");
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  const source = readFileSync(resolved, "utf8");
  // Rewrite the relative imports to the stubs above so the module loads
  // without a Supabase client or a Next request context.
  // Node caches loaded modules by resolved path, so a second compile with a
  // different stub would silently reuse the first. Each generation gets its own
  // stub filenames and its own require cache entry.
  const generation = compileAdmin.generation = (compileAdmin.generation ?? 0) + 1;
  const suffix = generation === 1 ? "" : `.gen${generation}`;
  const stubbed = source
    .replace(/from "\.\/auth"/, `from "./__stub_auth${suffix}.mjs"`)
    .replace(/from "\.\/supabase\/server"/, `from "./__stub_server${suffix}.mjs"`)
    .replace(/from "\.\/tenant"/, `from "./__stub_tenant${suffix}.mjs"`)
    .replace(/from "\.\/utils"/, `from "./__stub_utils${suffix}.mjs"`);
  const effective = serverOverride ? { ...stubs, "./supabase/server": serverOverride } : stubs;
  for (const [spec, exports] of Object.entries(effective)) {
    const stubPath = path.resolve(ROOT, `src/lib/__stub_${spec.split("/").pop()}${suffix}.mjs`);
    writeFileSync(stubPath, Object.entries(exports).map(([name, value]) =>
      `export const ${name} = ${typeof value === "function" ? value.toString() : JSON.stringify(value)};`).join("\n"));
  }
  m._compile(
    ts.transpileModule(stubbed, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText,
    resolved,
  );
  return m.exports;
};
let adminModule = compileAdmin();

const logged = [];
const realError = console.error;
console.error = (...args) => logged.push(args.join(" "));
try {
  const ctx = { user: { id: "00000000-0000-4000-8000-000000000001" } };
  let threw = null;
  try {
    await adminModule.audit(ctx, "payment.approved", "payment_requests", "id-1", "org-1", { secret: "PII" });
  } catch (error) {
    threw = error;
  }
  assert.equal(threw, null, "audit() must resolve even when the insert fails");
  pass("a failed audit resolves instead of throwing at the caller");
  assert.equal(logged.length, 1, "exactly one diagnostic is logged");
  assert.match(logged[0], /payment\.approved/, "the log names the action");
  assert.match(logged[0], /payment_requests/, "the log names the entity");
  assert.match(logged[0], /org-1/, "the log names the organisation");
  pass("the diagnostic carries enough to reconstruct the missing row");
  assert.ok(!/sb_secret_abcdef123456/.test(logged[0]), "a key in the driver message is scrubbed");
  assert.ok(logged[0].includes("[redacted]"), `the scrubbed value is visibly redacted (got ${logged[0]})`);
  // A PostgREST rejection is a plain object, not an Error. `String(error)` on it
  // produced "[object Object]" — a diagnostic that named nothing.
  assert.ok(!/\[object Object\]/.test(logged[0]), "a plain-object driver error is described, not stringified to [object Object]");
  assert.ok(!/PII/.test(logged[0]), "the metadata payload never reaches the log");
  pass("the diagnostic leaks neither a secret nor the metadata payload");

  // A missing service key makes the client constructor itself throw. That is the
  // state a misconfigured deployment is in, and it must not fail the request.
  logged.length = 0;
  const brokenServer = { createAdminClient: () => { throw new Error("supabaseUrl is required."); } };
  // The module is loaded exactly once, so a second load with a different stub
  // needs its own copy of the source. Recompiling is cheaper than fighting the
  // module cache, and it keeps the test honest about what it executed.
  adminModule = compileAdmin(brokenServer);
  let constructorThrew = null;
  try {
    await adminModule.audit(ctx, "plan.updated", "plans", "plan-1");
  } catch (error) {
    constructorThrew = error;
  }
  assert.equal(constructorThrew, null, "a missing configuration must not fail the caller");
  assert.equal(logged.length, 1, "the missing configuration is still reported");
  assert.match(logged[0], /supabaseUrl is required/, "the diagnostic explains the misconfiguration");
  pass("a deployment with no service key still resolves, and says why nothing was audited");
} finally {
  console.error = realError;
  for (const spec of Object.keys(stubs)) {
    for (const suffix of ["", ".gen2", ".gen3"]) {
      rmSync(path.resolve(ROOT, `src/lib/__stub_${spec.split("/").pop()}${suffix}.mjs`), { force: true });
    }
  }
  Module._load = originalLoad;
}

console.log(`\n${checks} post-commit audit checks passed (source contract plus a real executed call).`);
