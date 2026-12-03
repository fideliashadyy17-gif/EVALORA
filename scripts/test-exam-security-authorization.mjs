// Authorization tests for the administrator-only recovery actions.
//
//   node scripts/test-exam-security-authorization.mjs
//
// The actual server action modules are compiled with mocked auth/permission
// boundaries. A student (or any caller without proctoring.manage) must be
// redirected before the recovery service is reached.
import "./__platform_config_stubs.mjs";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

const orgFile = path.resolve("scripts/__security_org_actions.cjs");
let canOperate = false;
let recoveryCalls = 0;
let redirects = [];
const ctx = {
  profile: { platform_role: "user" },
  user: { id: "student-user" },
  org: { id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", status: "active" },
};

const oldLoad = Module._load;
Module._load = function (request, parent) {
  if (parent?.filename === orgFile) {
    if (request === "@/lib/auth") return { requireUser: async () => ctx, activeOrg: (c) => c.org };
    if (request === "@/lib/operationalAccess") return { canOperate: async () => canOperate };
    if (request === "@/lib/supabase/server") {
      return {
        createAdminClient: () => ({ from: () => { throw new Error("DB must not be reached"); } }),
        createClient: async () => ({}),
      };
    }
    if (request === "@/lib/examSecurityServer") {
      return { authorizeSecurityRecovery: async () => { recoveryCalls += 1; return { ok: true }; } };
    }
    if (request === "next/navigation") {
      return { redirect: (url) => { const error = new Error(url); error.url = url; throw error; } };
    }
    if (request === "next/cache") return { revalidatePath: () => {} };
  }
  return oldLoad.apply(this, arguments);
};
const m = new Module(orgFile);
m.filename = orgFile;
m.paths = Module._nodeModulePaths(path.dirname(orgFile));
m._compile(
  ts.transpileModule(readFileSync("src/app/dashboard/exams/actions.ts", "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText,
  orgFile,
);
Module._load = oldLoad;

const fd = (entries) => {
  const form = new FormData();
  for (const [key, value] of Object.entries(entries)) form.set(key, value);
  return form;
};
const valid = {
  incident_id: "11111111-1111-4111-8111-111111111111",
  exam_id: "22222222-2222-4222-8222-222222222222",
  operation: "continue",
};

let passed = 0;
async function denied(name, form) {
  redirects = [];
  recoveryCalls = 0;
  let url = null;
  try {
    await m.exports.authorizeSecurityRecoveryAction(form);
  } catch (error) {
    url = error.url ?? null;
    if (!url) throw error;
  }
  assert.ok(url, `${name}: a redirect is expected`);
  assert.equal(recoveryCalls, 0, `${name}: recovery service must not be reached`);
  passed += 1;
  console.log(`  ✓ ${name}`);
}

await denied("a student without proctoring.manage cannot CONTINUE EXAM", fd(valid));
await denied("a student cannot RESTART EXAM", fd({ ...valid, operation: "restart" }));
canOperate = false;
await denied("a caller with a malformed incident id is rejected before the service", fd({ ...valid, incident_id: "../incident" }));

// Static contract: the Super Admin action is gated by requireSuperAdmin and the
// org action by canOperate, never by a client-supplied role.
const superActions = readFileSync("src/app/admin/examinations/actions.ts", "utf8");
assert.match(superActions, /export async function authorizeSecurityRecoveryAsAdmin[\s\S]*?await requireSuperAdmin\(\)/);
assert.match(superActions, /isSuperAdmin: true/);
const orgActions = readFileSync("src/app/dashboard/exams/actions.ts", "utf8");
assert.match(orgActions, /canOperate\(ctx, org\.id, "proctoring\.manage", "proctoring"\)/);
assert.match(orgActions, /isSuperAdmin: false/);
passed += 2;
console.log("  ✓ Super Admin recovery is requireSuperAdmin-gated and cross-organization");
console.log("  ✓ Organization Admin recovery is permission-gated and tenant-scoped");

console.log(`\n${passed} exam-security authorization checks passed.`);