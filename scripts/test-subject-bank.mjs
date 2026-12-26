// Local unit checks for the subject-first Question Bank (M8).
// Compiles only the new browse helper into a temp directory and exercises its
// pure logic plus its query construction with a recording Supabase stub.
import { spawnSync } from "node:child_process";
const child = spawnSync(process.execPath, ["--experimental-strip-types", "scripts/test-subject-bank-core.mts"], { stdio: "inherit" });
process.exit(child.status ?? 1);

let passed = 0;
let failed = 0;
function check(name, ok) {
  if (ok) { passed += 1; console.log(`  ✓ ${name}`); }
  else { failed += 1; console.log(`  ✗ ${name}`); }
}

const dir = mkdtempSync(join(tmpdir(), "m8-bank-"));
try {
  execFileSync("node_modules/.bin/tsc", [
    "--module", "es2022", "--moduleResolution", "node",
    "--target", "es2022", "--skipLibCheck", "--types", "node",
    "--outDir", dir, "src/lib/questionBankBrowse.ts",
  ], { stdio: "pipe" });
  const lib = await import(pathToFileURL(join(dir, "questionBankBrowse.js")).href);
  const subjects = [
    { id: "math", name: "Mathematics", count: 3582 },
    { id: "hist", name: "History", count: 0 },
    { id: "calc", name: "Calculus", count: 50 },
    { id: "zero", name: "00000000-0000-0000-0000-000000000000", count: 73 },
  ];
  check("exact subject name matches preselection", lib.matchSubjectByName(subjects, "Mathematics") === "math");
  check("paper label with grade matches subject word", lib.matchSubjectByName(subjects, "MYP4 Mathematics") === "math");
  check("calculus matches its own subject", lib.matchSubjectByName(subjects, "Calculus") === "calc");
  check("unknown label does not force a wrong subject", lib.matchSubjectByName(subjects, "Physical Education") === null);

  // Recording fake Supabase client: each .from(...).select(...) returns a chainable
  // builder that logs filters and returns a canned page.
  const calls = [];
  const fake = {
    from(table) {
      return {
        select(cols, opts) {
          const call = { table, cols, opts, filters: [], range: null, limit: null };
          calls.push(call);
          const b = {
            eq(k, v) { call.filters.push(["eq", k, v]); return b; },
            is(k, v) { call.filters.push(["is", k, v]); return b; },
            or(v) { call.filters.push(["or", v]); return b; },
            order() { return b; },
            range(a, z) { call.range = [a, z]; return Promise.resolve({ data: [], count: 0, error: null }); },
            limit(n) { call.limit = n; return Promise.resolve({ data: [], error: null }); },
          };
          return b;
        },
      };
    },
    rpc(name, args) {
      calls.push({ rpc: name, args });
      return Promise.resolve({ data: [], error: null });
    },
  };

  const result = await lib.browseQuestionBank(fake, {
    scope: "org",
    organizationId: "org-1",
    subjectId: lib.UNCLASSIFIED_SUBJECT_ID,
    classId: "cls-1",
    chapter: "Algebra",
    type: "single_choice",
    difficulty: "medium",
    language: "en",
    status: "published",
    q: "quadratic",
    page: 3,
    pageSize: 10,
  });
  const pageCall = calls.find((c) => c.opts?.count === "exact");
  check("paged via .range() at 10 rows per page", JSON.stringify(pageCall.range) === "[20,29]");
  check("org scope always pinned to caller org", pageCall.filters.some(([, k, v]) => k === "organization_id" && v === "org-1"));
  check("unclassified maps to subject_id IS NULL", pageCall.filters.some(([op, k, v]) => op === "is" && k === "subject_id" && v === null));
  for (const [k, v] of [["class_id", "cls-1"], ["type", "single_choice"], ["difficulty", "medium"], ["language", "en"], ["status", "published"]]) {
    check(`filter applied: ${k}`, pageCall.filters.some(([op, key, val]) => op === "eq" && key === k && val === v));
  }
  check("chapter filter searches topic and subtopic", pageCall.filters.some(([op, , v]) => op === "or" && v.includes("topic.ilike") && v.includes("subtopic.ilike")));
  check("search filter searches prompt and topic", pageCall.filters.some(([op, , v]) => op === "or" && v.includes("prompt.ilike") && v.includes("quadratic")));
  check("subject counts come from qb_subject_counts RPC", calls.some((c) => c.rpc === "qb_subject_counts" && c.args.p_org_id === "org-1"));
  check("result carries pagination metadata", result.page === 3 && result.pageSize === 10 && result.total === 0);

  // Source-level safety invariants.
  const action = readFileSync("src/app/dashboard/paper-builder/createQuestionAction.ts", "utf8");
  const api = readFileSync("src/app/api/question-bank/browse/route.ts", "utf8");
  const ui = readFileSync("src/components/bank/CreateQuestionInPaper.tsx", "utf8");
  check("no new permission keys introduced", !/["'][a-z_]+\.[a-z_]+["']/.test(action.replace(/questions\.(create|publish)/g, "")));
  check("publish gated by questions.publish", action.includes('canOperate(ctx, org.id, "questions.publish", "question_bank")'));
  check("draft gated by questions.create", action.includes('canOperate(ctx, org.id, "questions.create", "question_bank")'));
  check("idempotency key checked before insert", action.includes("config->>in_paper_request_id"));
  check("org scope derives organization from session", api.includes("activeOrg(ctx)") && api.includes("organizationId = org.id"));
  check("platform scope requires super_admin", api.includes('platform_role !== "super_admin"'));
  check("preview before saving exists", ui.includes("Preview before saving"));
  check("both publish and draft actions exist", ui.includes("Publish and add to paper") && ui.includes("Save as draft"));
  check("no question deletion in M8 code", !/from\("questions"\)\.delete/.test(action + api + ui));
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`Subject bank checks: ${passed} passed, ${failed} failed.`);
if (failed) process.exit(1);
