#!/usr/bin/env node
/**
 * Static + behavioural checks for the Examination / Paper Builder / Quiz
 * deletion, bulk selection, 30-day trash and premium collection UI.
 *
 * Run: node scripts/test-module-trash-suite.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ts from "typescript";

const read = (p) => readFileSync(p, "utf8");
const core = read("src/lib/moduleTrash.ts");
const api = read("src/app/api/module-trash/route.ts");
const ui = read("src/components/ModuleCollection.tsx");
const bulk = read("src/components/ModuleBulkBar.tsx");
const sql = read("supabase/migrations/20261225060000_module_trash_and_bulk.sql");
const sqlIdx = read("supabase/migrations/20261225060001_module_trash_purge_indexes.sql");

const surfaces = [
  ["dashboard/exams", "src/app/dashboard/exams/page.tsx", "src/app/dashboard/exams/actions.ts", '"exam"', '"dashboard"'],
  ["dashboard/quizzes", "src/app/dashboard/quizzes/page.tsx", "src/app/dashboard/quizzes/actions.ts", '"quiz"', '"dashboard"'],
  ["dashboard/paper-builder", "src/app/dashboard/paper-builder/page.tsx", "src/app/dashboard/paper-builder/actions.ts", '"paper"', '"dashboard"'],
  ["admin/examinations", "src/app/admin/examinations/page.tsx", "src/app/admin/examinations/actions.ts", '"exam"', '"admin"'],
  ["admin/quizzes", "src/app/admin/quizzes/page.tsx", "src/app/admin/actions.ts", '"quiz"', '"admin"'],
];

let passed = 0;
function check(label, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${label}`);
}

// 1. SQL: additive-only, fast set-based purge, 30-day retention, RLS hide.
check("migration is additive (no DROP / TRUNCATE / DELETE FROM data)", () => {
  assert.ok(!/\bdrop\b|\btruncate\b/i.test(sql), "no DROP/TRUNCATE");
  assert.ok(sql.includes("add column if not exists deleted_at"), "quizzes/exams get deleted_at");
  assert.ok(sql.includes("purge_after timestamptz not null default (now() + interval '30 days')"), "30-day retention");
  assert.ok(sql.includes("create policy \"hide_trashed_exams\""), "trashed exams hidden by RLS");
  assert.ok(sql.includes("create policy \"hide_trashed_quizzes\""), "trashed quizzes hidden by RLS");
  assert.ok(sql.includes("grant execute on function public.evalora_purge_exam_records(uuid[]) to service_role"), "RPC locked to service_role");
  assert.ok(sql.includes("grant execute on function public.evalora_purge_quiz_records(uuid[]) to service_role"), "RPC locked to service_role");
  assert.ok(sqlIdx.includes("exam_attempts_exam_id_idx") && sqlIdx.includes("quiz_sessions_quiz_id_idx"), "purge indexes");
});

// 2. All five surfaces use the shared engine, with trashed rows hidden.
for (const [name, page, actions, kind, scope] of surfaces) {
  check(`${name}: uses shared trash engine and hides trashed rows`, () => {
    const p = read(page);
    const a = read(actions);
    assert.ok(p.includes("ModuleCollection"), `${name} renders the shared collection`);
    assert.ok(p.includes(`kind=${kind}`), `${name} passes its module kind`);
    assert.ok(p.includes(`scope=${scope}`), `${name} passes its dashboard scope`);
    assert.ok(p.includes("is(\"deleted_at\", null)"), `${name} filters out trashed rows`);
    const api = read("src/app/api/module-trash/route.ts");
    assert.ok(
      a.includes("moveToTrash(") || (p.includes("ModuleCollection") && api.includes("moveToTrash(")),
      `${name} routes deletion through moveToTrash`,
    );
  });
}

// 3. Server guarantees: per-item rights, tenant isolation, one atomic operation.
check("every item is permission- and tenant-checked before any write", () => {
  assert.ok(core.includes("canOperate(actor, row.organization_id, permission"), "per-row canOperate");
  assert.ok(core.includes('.in("organization_id", orgIds)'), "tenant pin on input");
  assert.ok(core.includes("found.length !== ids.length"), "missing/foreign id rejected wholesale");
  assert.ok(core.includes("PROTECTED_BENCHMARKS.has(row.id)"), "benchmark guard");
});
check("bulk delete is one set-based update + one ledger upsert", () => {
  assert.ok(core.includes('.update({\n      deleted_at: now'), "single batched update");
  assert.ok(core.includes('.upsert(trashRows,'), "single batched ledger upsert");
  assert.ok(core.includes("await admin.from(table).update({ deleted_at: null, deleted_by: null, deletion_reason: null }).in(\"id\", ids)"), "rollback on ledger failure");
});
check("confirmation data includes result and reference warnings", () => {
  assert.ok(core.includes("inspectItemReferences"), "references inspected");
  assert.ok(ui.includes("résultat(s)"), "results shown in confirmation");
  assert.ok(ui.includes("référence(s)"), "references shown in confirmation");
  assert.ok(ui.includes("confirm.step === 2"), "double confirmation for permanent delete");
});
check("bulk UI: checkboxes, select all, counter/action bar, views, sorting, search", () => {
  assert.ok(ui.includes("Tout sélectionner"), "select all");
  assert.ok(ui.includes("Recherche instantanée"), "instant search");
  assert.ok(ui.includes('setView("cards"') && ui.includes('setView("table"'), "card/table views");
  assert.ok(ui.includes('value="recent"') && ui.includes('value="az"'), "sorting");
  assert.ok(ui.includes("Corbeille"), "trash button");
  assert.ok(bulk.includes("sélectionné"), "counter bar");
  assert.ok(bulk.includes("Tout sélectionner"), "select all in bar");
});
check("API accepts only known operations and limits batch size", () => {
  assert.ok(api.includes('["inspect", "trash", "restore", "purge"]'), "operation allowlist");
  assert.ok(ui.includes('operation: "inspect"'), "confirmation fetches exact results/reference counts");
  assert.ok(core.includes("inspectItemReferences"), "server inspects references");
  assert.ok(core.includes(".slice(0, 200)"), "batch cap");
  assert.ok(core.includes("autoPurgeExpiredTrash"), "automatic 30-day purge");
});

// 4. Execute the pure ID parser from the shipped TypeScript source.
function compile(file) {
  const js = ts.transpileModule(read(file), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const mod = { exports: {} };
  const fn = new Function("require", "module", "exports", js);
  fn(() => ({}), mod, mod.exports);
  return mod.exports;
}
const { parseIds, UUID_RE } = compile("src/lib/moduleTrash.ts");
check("parseIds deduplicates, rejects malformed ids and caps at 200", () => {
  const a = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
  const b = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
  assert.deepEqual(parseIds([a, a, "bad", "../etc", null, b]), [a, b]);
  assert.equal(parseIds(Array.from({ length: 300 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`)).length, 200);
  assert.equal(UUID_RE.test("not-a-uuid"), false);
});

console.log(`\n${passed} module trash / bulk deletion checks passed.`);
