// Regression coverage for the defect that made every newly created examination
// impossible to sit: creation wrote no class link and no allowlist, the
// allowlist could only *filter* an existing link, so the eligible set was empty
// and the join page answered every candidate with "No eligible class is
// configured".
//
// Two layers are checked:
//   1. the pure rule (`resolveEligibleClassIds`) — narrowing, fallback, tenant
//      safety, ordering;
//   2. the surfaces that must use it, so this cannot silently regress to the
//      old filter-only behaviour: the join page, the admission API, and the
//      teacher-facing authoring action that writes the selection.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import ts from "typescript";

const compile = (src) =>
  ts.transpileModule(src, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;

const source = readFileSync("src/lib/exam-access.ts", "utf8");
// `import "server-only"` is not resolvable outside Next's bundler and the module
// itself has no other imports, so the header is stripped for the unit harness.
const dir = mkdtempSync(path.join(tmpdir(), "exam-eligible-"));
const file = path.join(dir, "examAccess.cjs");
writeFileSync(file, compile(source));
// Its sibling import (examLink) is compiled next to it so Node can resolve it.
const linkSrc = readFileSync("src/lib/examLink.ts", "utf8");
writeFileSync(path.join(dir, "examLink.js"), compile(linkSrc), "utf8");
writeFileSync(
  path.join(dir, "examLink.ts"),
  compile(linkSrc),
);
const { resolveEligibleClassIds, mergeEligibleClassIds, parseExamAccessSettings } = await import(file);

let checks = 0;
const check = (name, condition) => {
  checks += 1;
  assert.ok(condition, name);
  console.log(`  ✓ ${name}`);
};

const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CLASS_A1 = "11111111-1111-4111-8111-111111111111";
const CLASS_A2 = "22222222-2222-4222-8222-222222222222";
const CLASS_B1 = "33333333-3333-4333-8333-333333333333";
const NOT_UUID = "not-a-uuid";

// ── 1. The rule ───────────────────────────────────────────────────────────────
check(
  "a paper with no link at all falls back to its organization's classes (the defect)",
  JSON.stringify(resolveEligibleClassIds({ organizationClassIds: [CLASS_A1, CLASS_A2] })) ===
    JSON.stringify([CLASS_A1, CLASS_A2]),
);
check(
  "an explicit allowlist narrows the organization fallback",
  JSON.stringify(
    resolveEligibleClassIds({
      configuredClassIds: [CLASS_A2],
      organizationClassIds: [CLASS_A1, CLASS_A2],
    }),
  ) === JSON.stringify([CLASS_A2]),
);
check(
  "an explicit allowlist narrows a linked class",
  JSON.stringify(
    resolveEligibleClassIds({ linkedClassIds: [CLASS_A1, CLASS_A2], configuredClassIds: [CLASS_A1] }),
  ) === JSON.stringify([CLASS_A1]),
);
check(
  "an allowlist never widens beyond the organization",
  // CLASS_B1 is another tenant's class: the caller must drop it, and the pure
  // rule must not resurrect it from the organization list.
  !resolveEligibleClassIds({
    configuredClassIds: [CLASS_B1],
    organizationClassIds: [CLASS_A1],
  }).includes(CLASS_A1),
);
check(
  "an existing link is used when no allowlist is configured",
  JSON.stringify(resolveEligibleClassIds({ linkedClassIds: [CLASS_A1] })) === JSON.stringify([CLASS_A1]),
);
check(
  "an empty allowlist does not erase an existing link",
  JSON.stringify(resolveEligibleClassIds({ linkedClassIds: [CLASS_A1, CLASS_A2], configuredClassIds: [] })) ===
    JSON.stringify([CLASS_A1, CLASS_A2]),
);
check(
  "invalid uuids are dropped from every source",
  resolveEligibleClassIds({
    linkedClassIds: [NOT_UUID],
    configuredClassIds: [NOT_UUID],
    organizationClassIds: [NOT_UUID, CLASS_A1],
  }).length === 1,
);
check(
  "duplicates collapse",
  resolveEligibleClassIds({ organizationClassIds: [CLASS_A1, CLASS_A1, CLASS_A2] }).length === 2,
);
check("nothing is invented when the organization has no class", resolveEligibleClassIds({}).length === 0);
check(
  "the legacy filter helper is unchanged for existing callers",
  JSON.stringify(mergeEligibleClassIds([CLASS_A1, CLASS_A2], [CLASS_A2])) === JSON.stringify([CLASS_A2]) &&
    JSON.stringify(mergeEligibleClassIds([CLASS_A1, CLASS_A2], [])) === JSON.stringify([CLASS_A1, CLASS_A2]),
);
check(
  "settings still parse the persisted allowlist",
  JSON.stringify(parseExamAccessSettings({ eligible_class_ids: [CLASS_A1] }).eligibleClassIds) ===
    JSON.stringify([CLASS_A1]),
);

// ── 2. The surfaces that must apply it ───────────────────────────────────────
const joinPage = readFileSync("src/app/exam/join/[token]/page.tsx", "utf8");
const linkApi = readFileSync("src/app/api/exam/link-access/route.ts", "utf8");
const examPage = readFileSync("src/app/dashboard/exams/[id]/page.tsx", "utf8");
const examActions = readFileSync("src/app/dashboard/exams/actions.ts", "utf8");

check("the join page resolves eligible classes through the shared rule", joinPage.includes("resolveEligibleClassIds("));
check(
  "the join page falls back to the organization's active classes",
  joinPage.includes('.eq("organization_id", exam.organization_id)') && joinPage.includes('.eq("status", "active")'),
);
check(
  "the join page re-checks every class against the examination's organization",
  joinPage.includes("c.organization_id === exam.organization_id"),
);
check("the admission API resolves eligible classes through the same rule", linkApi.includes("resolveEligibleClassIds("));
check(
  "the admission API refuses a class from another organization",
  linkApi.includes("classRow.organization_id !== exam.organization_id"),
);
check(
  "the examination workspace offers the class control",
  examPage.includes('name="eligible_class_ids"') && examPage.includes("updateExamEligibleClasses"),
);
check(
  "the authoring action validates the selection against the caller's organization",
  examActions.includes('from("classes").select("id").eq("organization_id", org.id).in("id", requested)'),
);
check(
  "the authoring action persists the selection in settings",
  examActions.includes("settings.eligible_class_ids = eligibleClassIds"),
);
check(
  "the authoring action requires exams.edit on the caller's own organization",
  /updateExamEligibleClasses[\s\S]{0,600}canOperate\(ctx, org\.id, "exams\.edit", "examinations"\)/.test(examActions),
);
check(
  "requests and reads are both tenant-scoped",
  /update\(patch\)\s*\.eq\("id", id\)\s*\.eq\("organization_id", org\.id\)/.test(examActions.replace(/\s+/g, " ")),
);

console.log(`exam-eligible-classes: ${checks} checks passed`);
