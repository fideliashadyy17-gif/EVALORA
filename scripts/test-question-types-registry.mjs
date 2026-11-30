/**
 * Registry parity: brand.ts QUESTION_TYPES and config/schema.ts
 * QUESTION_TYPE_OPTIONS must name the same renderer-supported types in the
 * same order — the Control Center offers only types the examination
 * renderer can draw, and both lists are the only places those names live.
 *
 * Run: node scripts/test-question-types-registry.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync, rmSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

const outDir = "/tmp/evalora-test-types";
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

execSync(
  `npx tsc src/lib/brand.ts src/lib/config/schema.ts src/lib/config/types.ts --outDir ${outDir} --module commonjs --target es2022 --esModuleInterop --skipLibCheck --moduleResolution node`,
  { stdio: "inherit" },
);

const require = createRequire(import.meta.url);
const { QUESTION_TYPES } = require(`${outDir}/brand.js`);
const { QUESTION_TYPE_OPTIONS } = require(`${outDir}/config/schema.js`);

let passed = 0;
const ok = (name, cond) => {
  if (!cond) throw new Error(`FAIL: ${name}`);
  passed++;
  console.log(`  ✓ ${name}`);
};

// The renderer-supported set, including the interactive formats. If a new type
// is added to one list and not the other, this snapshot fails loudly.
const expected = [
  "single_choice",
  "multiple_select",
  "true_false",
  "short_answer",
  "numeric",
  "ordering",
  "matching",
  "drag_and_drop",
  "image_labeling",
  "hotspot",
  "table_completion",
  "graph_based",
  "document_based",
  "poll",
  "open_ended",
  "assess_parts",
  "slide",
];

const brandValues = QUESTION_TYPES.map((t) => t.value);
const schemaValues = QUESTION_TYPE_OPTIONS.map((t) => t.value);

ok("brand registry order matches the expected renderer set", JSON.stringify(brandValues) === JSON.stringify(expected));
ok("schema registry order matches the expected renderer set", JSON.stringify(schemaValues) === JSON.stringify(expected));
ok("brand and schema registries are identical", JSON.stringify(brandValues) === JSON.stringify(schemaValues));
ok("every type has a non-empty label", [...QUESTION_TYPES, ...QUESTION_TYPE_OPTIONS].every((t) => typeof t.label === "string" && t.label.trim().length > 0));
ok("brand registry has no duplicate types", new Set(brandValues).size === brandValues.length);
ok(
  "the six interactive formats are present and auto-gradeable or intentionally manual",
  ["drag_and_drop", "image_labeling", "hotspot", "table_completion", "graph_based"].every(
    (v) => QUESTION_TYPES.find((t) => t.value === v)?.auto === true,
  ),
);
ok(
  "document_based stays manual (source comprehension is marked by a human)",
  QUESTION_TYPES.find((t) => t.value === "document_based")?.auto === false,
);

// The paper renderer page switches on these ids directly; make sure none of the
// interactive ids vanished from the source under test.
const printable = readFileSync(path.join(process.cwd(), "src/lib/printablePaper.ts"), "utf8");
for (const id of ["drag_and_drop", "image_labeling", "hotspot", "table_completion", "graph_based", "document_based"]) {
  ok(`printable paper covers ${id}`, printable.includes(`"${id}"`));
}

console.log(`\nQuestion type registry parity: ${passed} checks passed.`);
