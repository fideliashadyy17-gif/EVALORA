import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import Module from "node:module";
import path from "node:path";
import ts from "typescript";

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
  console.log(`PASS: ${name}`);
}

function loadTs(relPath, stubs = {}) {
  const abs = path.resolve(relPath);
  const src = readFileSync(abs, "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const origLoad = Module._load;
  Module._load = function (req, parent, isMain) {
    if (parent?.filename === abs && Object.prototype.hasOwnProperty.call(stubs, req)) {
      return stubs[req];
    }
    return origLoad.call(this, req, parent, isMain);
  };
  const mod = new Module(abs);
  mod.filename = abs;
  mod.paths = Module._nodeModulePaths(path.dirname(abs));
  try {
    mod._compile(js, abs);
  } finally {
    Module._load = origLoad;
  }
  return mod.exports;
}

await test("requestUtils: chunkIds, parsePageParam, relationCount, UUID_RE behave cleanly", () => {
  const { chunkIds, parsePageParam, relationCount, UUID_RE, DEFAULT_IN_CHUNK_SIZE } = loadTs("src/lib/requestUtils.ts");
  assert.equal(DEFAULT_IN_CHUNK_SIZE, 50);
  assert.deepEqual(chunkIds([]), []);
  assert.deepEqual(chunkIds([1, 2, 3, 4, 5], 2), [[1, 2], [3, 4], [5]]);
  assert.equal(chunkIds(Array.from({ length: 125 }, (_, i) => i)).length, 3);
  assert.equal(parsePageParam(undefined), 1);
  assert.equal(parsePageParam("0"), 1);
  assert.equal(parsePageParam("-4"), 1);
  assert.equal(parsePageParam("abc"), 1);
  assert.equal(parsePageParam("3"), 3);
  assert.equal(relationCount(null), 0);
  assert.equal(relationCount([]), 0);
  assert.equal(relationCount([{ count: 42 }]), 42);
  assert.equal(relationCount([{ id: "a" }, { id: "b" }]), 2);
  assert.equal(UUID_RE.test("0a400000-0000-4000-8000-000000000001"), true);
  assert.equal(UUID_RE.test("not-a-uuid"), false);
});

await test("entitlements.ts stays free of React imports for plain Node ESM tests", () => {
  const src = readFileSync("src/lib/entitlements.ts", "utf8");
  assert.equal(/from\s+["']react["']/.test(src), false);
});

await test("rbac.ts deduplicates auth.getUser() & permissions per request, isolates tenants, and fails closed without caching errors", async () => {
  let reqStore = new Map();
  const fakeCache = (fn) => (...args) => {
    const key = fn.toString() + "::" + JSON.stringify(args);
    if (!reqStore.has(key)) reqStore.set(key, fn(...args));
    return reqStore.get(key);
  };

  let getUserCalls = 0;
  let batchCalls = 0;
  let singleCalls = 0;
  let forceError = false;
  let activeUserId = "user-1";
  const lastBatchKeys = [];

  const rbac = loadTs("src/lib/rbac.ts", {
    "server-only": {},
    react: { cache: fakeCache },
    "./auth": { requireSuperAdmin: async () => { throw new Error("unused"); } },
    "@/lib/supabase/server": {
      createAdminClient: () => ({}),
      createClient: async () => ({
        auth: {
          getUser: async () => {
            getUserCalls += 1;
            return { data: { user: { id: activeUserId } } };
          },
        },
        rpc: async (name, params) => {
          if (forceError) return { data: null, error: { message: "db outage" } };
          if (name === "access_check_permissions") {
            batchCalls += 1;
            lastBatchKeys.push([...params.p_permission_keys]);
            const out = {};
            for (const k of params.p_permission_keys) {
              out[k] = params.p_organization_id === "org-a" && k === "exams.view";
            }
            return { data: out, error: null };
          }
          if (name === "access_has_permission") {
            singleCalls += 1;
            return { data: params.p_organization_id === "org-a" && params.p_permission_key === "exams.view", error: null };
          }
          throw new Error(`unexpected rpc ${name}`);
        },
      }),
    },
  });

  const ctx = { profile: { id: "user-1", status: "active", platform_role: "user" } };

  // First batch hits auth.getUser once + access_check_permissions once.
  const r1 = await rbac.checkPermissions(ctx, "org-a", ["exams.view", "exams.edit"]);
  assert.deepEqual(r1, { "exams.view": true, "exams.edit": false });
  assert.equal(getUserCalls, 1);
  assert.equal(batchCalls, 1);

  // Overlapping single & batch checks in the same request hit zero extra RPCs.
  assert.equal(await rbac.hasPermission(ctx, "org-a", "exams.view"), true);
  assert.equal(await rbac.hasPermission(ctx, "org-a", "exams.edit"), false);
  const r2 = await rbac.checkPermissions(ctx, "org-a", ["exams.view", "results.publish"]);
  assert.deepEqual(r2, { "exams.view": true, "results.publish": false });
  assert.equal(getUserCalls, 1, "auth.getUser() must run once per HTTP request");
  assert.equal(singleCalls, 0, "cached keys must not re-call access_has_permission");
  assert.equal(batchCalls, 2);
  assert.deepEqual(lastBatchKeys[1], ["results.publish"], "only uncached keys should be requested");

  // Different organization must NOT inherit org-a permissions.
  const rOtherOrg = await rbac.checkPermissions(ctx, "org-b", ["exams.view"]);
  assert.deepEqual(rOtherOrg, { "exams.view": false });

  // Spoofed/mismatched profile ID must fail closed.
  const rMismatch = await rbac.checkPermissions(
    { profile: { id: "user-2", status: "active", platform_role: "user" } },
    "org-a",
    ["exams.view"],
  );
  assert.deepEqual(rMismatch, { "exams.view": false });

  // New request resets cache completely; transient errors fail closed and are NOT cached.
  reqStore = new Map();
  forceError = true;
  const rErr = await rbac.checkPermissions(ctx, "org-a", ["exams.view"]);
  assert.deepEqual(rErr, { "exams.view": false });
  forceError = false;
  const rRecovered = await rbac.checkPermissions(ctx, "org-a", ["exams.view"]);
  assert.deepEqual(rRecovered, { "exams.view": true });
});

await test("capabilities.ts, platform.ts, and admin/shellData.ts use request-scoped React cache()", () => {
  for (const rel of ["src/lib/capabilities.ts", "src/lib/platform.ts", "src/app/admin/shellData.ts"]) {
    const src = readFileSync(rel, "utf8");
    assert.match(src, /import\s+\{\s*cache\s*\}\s+from\s+["']react["']/, `${rel} should import cache from react`);
    assert.match(src, /\bcache\(/, `${rel} should wrap request lookup with cache()`);
  }
  assert.match(readFileSync("src/app/admin/layout.tsx", "utf8"), /loadAdminShellData/);
  assert.match(readFileSync("src/app/admin/page.tsx", "utf8"), /loadAdminShellData/);
});

await test("Organization Dashboard routes push SQL filters, drop unused JSONB, and use (count) aggregates", () => {
  const tw = readFileSync("src/lib/teacherWorkspaceServer.ts", "utf8");
  assert.match(tw, /questions!inner\(type\)/);
  assert.match(tw, /Promise\.all/);

  const results = readFileSync("src/app/dashboard/results/page.tsx", "utf8");
  assert.match(results, /questions!inner\(type\)/);
  assert.match(results, /\.eq\("questions\.type",\s*"open_ended"\)/);
  assert.match(results, /isSuperAdmin\s*\?\s*await getEntitlement/);

  const pb = readFileSync("src/app/dashboard/paper-builder/page.tsx", "utf8");
  assert.equal(pb.includes("questions(type, config)"), false, "paper-builder must omit unused config JSONB");
  assert.match(pb, /PageNavigation/);
  assert.match(pb, /\.range\(/);

  const report = readFileSync("src/app/dashboard/reports/exam/[id]/page.tsx", "utf8");
  assert.match(report, /UUID_RE\.test\(id\)/);
  assert.equal(report.includes('.from("exam_attempts").select("*'), false);
  assert.equal(report.includes("list.flatMap("), false, "report must aggregate answers in O(N) Map");

  // The examination lists count candidates in SQL rather than fetching every
  // candidate row. The select list now lives in one shared constant so the
  // organisation and Super Admin consoles cannot drift apart, so the guard
  // follows it there — and still requires both pages to use it.
  assert.match(readFileSync("src/lib/examBrowserQuery.ts", "utf8"), /exam_candidates\(count\)/);
  assert.match(readFileSync("src/app/dashboard/exams/page.tsx", "utf8"), /EXAM_LIST_COLUMNS/);
  assert.match(readFileSync("src/app/admin/examinations/page.tsx", "utf8"), /ADMIN_EXAM_LIST_COLUMNS/);
  assert.equal(
    readFileSync("src/app/admin/examinations/page.tsx", "utf8").includes('.select("*, organizations'),
    false,
    "Super Admin list must name its columns instead of selecting *",
  );
  assert.match(readFileSync("src/app/dashboard/quizzes/page.tsx", "utf8"), /quiz_questions\(count\),\s*quiz_sessions\(count\)/);
  assert.match(readFileSync("src/app/dashboard/questions/page.tsx", "utf8"), /question_options\(count\)/);
  assert.match(readFileSync("src/app/dashboard/competitions/page.tsx", "utf8"), /competition_access_codes\(count\)/);
  assert.match(readFileSync("src/app/dashboard/monitoring/page.tsx", "utf8"), /chunkIds/);
  assert.match(readFileSync("src/components/formulas/FormulaLibraryClient.tsx", "utf8"), /INITIAL_VISIBLE_ENTRIES/);
});

await test("Super Admin Console routes paginate heavy tables, filter in SQL, and chunk UUID .in() queries", () => {
  const orgs = readFileSync("src/app/admin/organizations/page.tsx", "utf8");
  assert.match(orgs, /organization_members\(count\),\s*students\(count\),\s*quizzes\(count\),\s*exams\(count\),\s*competitions\(count\)/);

  const marking = readFileSync("src/app/admin/examinations/marking/page.tsx", "utf8");
  assert.match(marking, /\.neq\("exam_attempts\.status",\s*"in_progress"\)/);
  assert.match(marking, /PageNavigation/);

  const mon = readFileSync("src/app/admin/examinations/monitoring/page.tsx", "utf8");
  assert.match(mon, /pageParam="a_page"/);
  assert.match(mon, /pageParam="i_page"/);
  assert.match(mon, /chunkIds/);
  assert.equal(mon.includes('.from("proctoring_incidents")\n    .select("*,'), false);

  const eq = readFileSync("src/app/admin/examinations/questions/page.tsx", "utf8");
  assert.match(eq, /PageNavigation/);
  assert.match(eq, /chunkIds/);

  const cq = readFileSync("src/app/admin/competitions/questions/page.tsx", "utf8");
  assert.match(cq, /PageNavigation/);
  assert.match(cq, /chunkIds/);

  const rep = readFileSync("src/app/admin/examinations/reports/page.tsx", "utf8");
  assert.match(rep, /chunkIds/);
  assert.match(rep, /\.neq\("exam_attempts\.status",\s*"in_progress"\)/);
  assert.match(rep, /\.eq\("questions\.type",\s*"open_ended"\)/);
  assert.equal(/for\s*\(const orgId of orgIds\)\s*\{\s*const cfg = await/.test(rep), false);

  const proc = readFileSync("src/app/admin/proctoring/page.tsx", "utf8");
  assert.match(proc, /\.range\(/);
  assert.equal(proc.includes('.slice((page - 1) * pageSize'), false);

  assert.match(readFileSync("src/app/admin/classes/page.tsx", "utf8"), /chunkIds/);
  assert.match(readFileSync("src/app/admin/competitions/events/page.tsx", "utf8"), /chunkIds/);
});

await test("Route-level loading.tsx skeletons exist for key heavy segments", () => {
  const expected = [
    "src/app/dashboard/reports/exam/[id]/loading.tsx",
    "src/app/dashboard/monitoring/loading.tsx",
    "src/app/dashboard/results/loading.tsx",
    "src/app/exam/result/[token]/loading.tsx",
    "src/app/admin/examinations/monitoring/loading.tsx",
    "src/app/admin/examinations/marking/loading.tsx",
    "src/app/admin/proctoring/loading.tsx",
  ];
  for (const rel of expected) {
    assert.equal(existsSync(rel), true, `missing ${rel}`);
  }
});

console.log(`\nAll ${passed} action performance guard tests passed.`);
