#!/usr/bin/env node
/**
 * The authenticated harness is only worth running if the routes it opens exist.
 *
 * When the finalization protocol added twelve workflows, two of them named pages
 * that were never built (`/dashboard/classes`, `/dashboard/workspace`). The real
 * routes are `/dashboard/academics/classes` and `/dashboard/academic`. A harness
 * pointing at a 404 would still "run" and would report whatever the not-found
 * page rendered — a green check that proves nothing.
 *
 * This test reads the harness, extracts every `path:` it will navigate to, and
 * requires a real `page.tsx` behind each one. It is cheap, and it fails the
 * moment the two drift apart again.
 */
import { readFileSync, existsSync } from "node:fs";

let checks = 0;
let failed = 0;
function ok(name, condition, detail = "") {
  checks += 1;
  if (!condition) {
    failed += 1;
    console.error(`  ✗ ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

const source = readFileSync("scripts/_phase6-authenticated-browser.mjs", "utf8");
const phase6Workflow = readFileSync(".github/workflows/phase6-authenticated.yml", "utf8");

const lifecycleInput = phase6Workflow.match(/^      run_exam_lifecycle:\s*\n((?:        .*\n)+)/m)?.[1] ?? "";
const lifecycleJobStart = phase6Workflow.indexOf("  exam-lifecycle:");
const lifecycleJob = lifecycleJobStart >= 0 ? phase6Workflow.slice(lifecycleJobStart) : "";
const unsafeLifecycleGuard = lifecycleJob.indexOf("Refuse unsafe lifecycle writes until teardown is verified");
const lifecycleCheckout = lifecycleJob.indexOf("uses: actions/checkout@v4");
const lifecycleHarness = lifecycleJob.indexOf("node scripts/_phase6-exam-lifecycle.mjs");
ok("production lifecycle E2E defaults off as a typed boolean until cleanup is verified", /type:\s*boolean/.test(lifecycleInput) && /default:\s*false/.test(lifecycleInput));
ok("explicit lifecycle requests fail closed before checkout or browser/data writes", unsafeLifecycleGuard >= 0 && /exit 1/.test(lifecycleJob.slice(unsafeLifecycleGuard)) && lifecycleCheckout > unsafeLifecycleGuard && lifecycleHarness > unsafeLifecycleGuard);

const credentialAuditStart = phase6Workflow.indexOf("Audit protected credential availability");
const credentialAuditEnd = phase6Workflow.indexOf("uses: actions/checkout@v4", credentialAuditStart);
const credentialAudit = credentialAuditStart >= 0 ? phase6Workflow.slice(credentialAuditStart, credentialAuditEnd) : "";
ok("missing protected credentials do not stop anonymous or available-role checks", credentialAudit.includes("available passwords will still run") && !/exit 1/.test(credentialAudit));
ok("GoTrue diagnostics run only when the optional anon key is present", /Probe GoTrue directly \(diagnostic\)[\s\S]{0,100}if:\s*\$\{\{ env\.NEXT_PUBLIC_SUPABASE_ANON_KEY != '' \}\}/.test(phase6Workflow));
ok("GoTrue diagnostics skip roles whose protected password is absent", /if \(!password\)[\s\S]{0,120}continue/.test(phase6Workflow));
ok("GoTrue diagnostics do not print credential lengths", !/password length|apikey\.length/.test(phase6Workflow));

// Only the workflow table holds page paths; the health probe is a URL, not a page.
const workflowBlock = source.slice(source.indexOf("const WORKFLOWS ="), source.indexOf("async function main()"));
const paths = [...workflowBlock.matchAll(/path:\s*"([^"]+)"/g)].map((m) => m[1]);
const ids = [...workflowBlock.matchAll(/id:\s*"([^"]+)"/g)].map((m) => m[1]);

ok("the harness declares workflows", paths.length >= 8, `${paths.length} found`);
// Two roles legitimately open the same route (/dashboard is the landing page for
// both a teacher and an institution admin) and each must be checked separately.
// Uniqueness therefore belongs to the workflow id, not the path.
ok("no duplicate workflow ids", new Set(ids).size === ids.length, `${ids.length} ids`);
ok("same route may be opened by more than one role", paths.length >= new Set(paths).size);

for (const path of paths) {
  // A dynamic segment ([classId]) cannot be opened without an id; those are
  // covered by the dev harness suites instead. Flag if one sneaks in.
  ok(`route exists for ${path}`, existsSync(`src/app${path}/page.tsx`), "no page.tsx at that path");
  ok(`${path} is not a dynamic segment`, !path.includes("["), "needs a real id to open");
}

// Each workflow must assert something about what it rendered, otherwise it can
// pass on an empty shell.
const expectCount = (workflowBlock.match(/expect:\s*\[/g) ?? []).length;
ok("every workflow asserts rendered content", expectCount === ids.length, `${expectCount} of ${ids.length}`);

if (failed > 0) {
  console.error(`\n✗ phase6 workflow routes: ${failed}/${checks} checks failed`);
  process.exit(1);
}
console.log(`✓ phase6 workflow routes: ${checks} checks passed (${paths.length} workflow paths verified)`);
