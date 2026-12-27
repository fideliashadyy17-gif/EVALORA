/** Verify every stored diagram spec survives normaliseAssessDiagram and every
 *  function_graph expression compiles and evaluates safely with mathExpr. */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import assert from "node:assert/strict";

const root = path.resolve(import.meta.dirname, "../..");
const out = fs.mkdtempSync(path.join(os.tmpdir(), "evalora-m10-"));
execFileSync(path.join(root, "node_modules/.bin/tsc"), [
  path.join(root, "src/lib/assessDiagram.ts"),
  path.join(root, "src/lib/mathExpr.ts"),
  "--module", "commonjs", "--target", "es2020", "--skipLibCheck", "--outDir", out,
], { stdio: "pipe" });
const require = createRequire(import.meta.url);
const { normaliseAssessDiagram, ASSESS_DIAGRAM_KINDS } = require(path.join(out, "assessDiagram.js"));
const { compileExpression, evaluateSafe } = require(path.join(out, "mathExpr.js"));
const qs = JSON.parse(fs.readFileSync(path.join(root, "artifacts/m10/questions.json"), "utf8"));
let visuals = 0;
let expressions = 0;
for (const q of qs) {
  for (const node of q.prompt_doc.content ?? []) {
    if (node.type !== "assessDiagramBlock") continue;
    visuals += 1;
    const spec = normaliseAssessDiagram(node.attrs.spec);
    assert.ok(spec && ASSESS_DIAGRAM_KINDS.includes(spec.kind), `${q.ref}: invalid spec`);
    if (spec.kind !== "function_graph") continue;
    for (const c of spec.curves ?? []) {
      if (!c.expression) continue;
      expressions += 1;
      const compiled = compileExpression(c.expression);
      assert.ok(compiled.ok, `${q.ref}: ${c.expression}: ${compiled.error}`);
      assert.ok([-5, -2, 0, 1, 2, 3, 5].some((x) => evaluateSafe(compiled, x) !== null),
        `${q.ref}: expression has no finite samples`);
    }
  }
}
assert.equal(qs.length, 200);
assert.ok(visuals >= 80);
console.log(`function_graph check: ${visuals} visual specs, ${expressions} curve expressions, 0 errors`);
