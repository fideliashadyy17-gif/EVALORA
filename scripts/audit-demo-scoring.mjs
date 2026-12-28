import "./_harness-modules.mjs";
// Recomputes the demo attempt's objective marks from the stored answers and
// question keys WITHOUT modifying any database row. Used for the old/new score
// table in the correction report.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

function compile(src, name, stubs = {}) {
  const file = path.resolve(name);
  const m = new Module(file);
  const old = Module._load;
  m.filename = file;
  m.paths = Module._nodeModulePaths(path.dirname(file));
  Module._load = function (id, parent) {
    if (parent?.filename === file && id in stubs) return stubs[id];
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

const assessParts = compile("src/lib/assessParts.ts", "scripts/__audit_assess_parts.cjs");
const dragDrop = compile("src/lib/dragDrop.ts", "scripts/__audit_drag_drop.cjs");
const ibInteractive = compile("src/lib/ibInteractive.ts", "scripts/__audit_ib.cjs");
const { scoreAnswer } = compile("src/lib/scoring.ts", "scripts/__audit_scoring.cjs", {
  "./assessParts": assessParts,
  "./dragDrop": dragDrop,
  "./ibInteractive": ibInteractive,
});

const input = JSON.parse(readFileSync(process.argv[2] || "/tmp/demo_scoring_input.json", "utf8"));
let oldAuto = 0;
let newAuto = 0;
const table = [];
for (const row of input.rows) {
  let newPts = null;
  if (row.answer) {
    try {
      newPts = scoreAnswer(
        { type: row.type, points: Number(row.points), config: row.config },
        row.options ?? [],
        row.answer,
      ).points;
    } catch (error) {
      newPts = `ERROR: ${error.message}`;
    }
  }
  if (typeof row.points_awarded === "number") oldAuto += row.points_awarded;
  if (typeof newPts === "number") newAuto += newPts;
  table.push(`Q${row.position + 1}\t${row.type}\t/${row.points}\told=${row.points_awarded ?? "—"}\tnew=${newPts ?? "—"}`);
}
console.log(table.join("\n"));
console.log(`OLD_AUTO=${oldAuto} NEW_AUTO=${newAuto} DELTA=${Math.round((newAuto - oldAuto) * 100) / 100}`);
assert.equal(newAuto, oldAuto, "recomputed objective marks must match stored marks for this audit snapshot");
