// The Grade 5 (CM1) bilingual competition: every authored figure must render.
//
// The 63 figures on this paper are generated, not hand-written: visuals.py emits
// a JSON spec, the migration puts it in the question's prompt_doc, and the app
// draws it with the shared AssessDiagram / GeometryView components. A spec that
// the database accepts but the renderer cannot draw would only be discovered by
// a candidate mid-competition, so this suite draws all of them here.
//
// It reads out/g5_payload.json -- the exact rows that were loaded into the
// database -- and requires each figure to produce real output: an <svg> for the
// geometry and diagram kinds, a table cell layout for the table kind. It also
// asserts the shape of the paper so a regression cannot pass quietly: 63
// figures, no duplicate spec on one question, alternation intact.
import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const source = readFileSync("src/components/RichContent.tsx", "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX,
    esModuleInterop: true,
  },
}).outputText;
const file = path.resolve("scripts/__virtual_rich_content_g5.cjs");
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
// The real renderers for geometry and assess diagrams: these are the code paths
// that must draw the figure, so they are compiled from source, not stubbed.
function compileComponent(relativePath, virtualName) {
  const src = readFileSync(relativePath, "utf8");
  const js = ts.transpileModule(src, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  }).outputText;
  const id = path.resolve("scripts", virtualName);
  const m = new Module(id);
  m.filename = id;
  m.paths = Module._nodeModulePaths(path.dirname(id));
  const load = Module._load;
  Module._load = function (request, parent, isMain) {
    const absolute = request.startsWith("@/")
      ? path.resolve("src", request.slice(2))
      : request.startsWith(".")
        ? path.resolve("src/components", request)
        : null;
    if (absolute) {
      for (const ext of [".tsx", ".ts"]) {
        try {
          return compileComponent(`src/${path.relative("src", absolute)}${ext}`, `${virtualName}.${path.basename(absolute)}${ext}`);
        } catch { /* try the next extension */ }
      }
    }
    return load.call(this, request, parent, isMain);
  };
  try {
    m._compile(js, id);
  } finally {
    Module._load = load;
  }
  return m.exports;
}

const passthrough = ({ children, ...rest }) => React.createElement("span", rest, children);
const geometryModule = compileComponent("src/components/geometry/GeometryView.tsx", "__g5_geometry.cjs");
const assessModule = compileComponent("src/components/AssessDiagram.tsx", "__g5_assess.cjs");

const stubRegistry = {
  [path.resolve("src/components/MathText")]: { MathText: ({ text }) => React.createElement("span", null, text) },
  [path.resolve("src/components/graph/GraphView")]: { GraphView: passthrough },
  [path.resolve("src/components/stats/StatsView")]: { StatsView: passthrough },
  [path.resolve("src/components/stats/DataTableView")]: { DataTableView: passthrough },
  [path.resolve("src/components/VideoEmbedPlayer")]: { VideoEmbedPlayer: passthrough },
  [path.resolve("src/components/editor/mathOpNode")]: { MathOpGrid: passthrough },
};
stubRegistry[path.resolve("src/components/geometry/GeometryView")] = geometryModule;
stubRegistry[path.resolve("src/components/AssessDiagram")] = assessModule;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === file) {
    const absolute = request.startsWith(".")
      ? path.resolve("src/components", request)
      : request.startsWith("@/")
        ? path.resolve("src", request.slice(2))
        : null;
    if (absolute && stubRegistry[absolute]) return stubRegistry[absolute];
  }
  return originalLoad.call(this, request, parent, isMain);
};
try {
  mod._compile(compiled, file);
} finally {
  Module._load = originalLoad;
}
const { RichContent } = mod.exports;

const payload = JSON.parse(readFileSync("g1-authoring/g5_competition/out/g5_payload.json", "utf8"));
const rows = payload.rows;
const FIGURE_TYPES = new Set(["assessDiagramBlock", "geometryBlock"]);
const figures = [];
for (const row of rows) {
  const blocks = row.prompt_doc?.content ?? [];
  const hits = blocks.filter((b) => FIGURE_TYPES.has(b?.type));
  assert.ok(hits.length <= 1, `${row.qid}: ${hits.length} figure blocks on one question`);
  for (const b of hits) figures.push({ qid: row.qid, block: b });
}

let checks = 0;
const fail = (qid, why) => {
  throw new Error(`${qid}: ${why}`);
};

// 1. The paper still has the shape the competition was built on.
{
  assert.equal(rows.length, 90, "the competition is 90 questions");
  assert.equal(figures.length, 63, `expected 63 figures, found ${figures.length}`);
  const byPhase = {};
  for (const row of rows) byPhase[row.phase] = (byPhase[row.phase] ?? 0) + 1;
  assert.deepEqual(
    byPhase,
    { elimination: 20, quarter_final: 20, semi_final: 20, final: 20, tie_breaker: 10 },
    "the phase partition changed",
  );
  for (const row of rows) {
    const expected = row.position % 2 === 1 ? "en" : "fr";
    assert.equal(row.language, expected, `${row.qid}: alternation broken at position ${row.position}`);
  }
  checks += 1;
  console.log(`✓ paper shape: 90 questions, 63 figures, EN/FR alternating`);
}

// 2. Every figure draws something. The renderer produces host elements, so the
//    tree is walked for the node types a drawn figure must contain.
const countNodes = (node, type, out = { n: 0 }) => {
  if (!node || typeof node !== "object") return out;
  if (Array.isArray(node)) {
    for (const child of node) countNodes(child, type, out);
    return out;
  }
  if (node.type === type) out.n += 1;
  countNodes(node.children, type, out);
  return out;
};

const kinds = {};
const drawn = { svg: 0, table: 0 };
for (const { qid, block } of figures) {
  const doc = { type: "doc", content: [block] };
  let tree;
  await act(async () => {
    tree = TestRenderer.create(React.createElement(RichContent, { doc, figureCaptions: false }));
  });
  const json = tree.toJSON();
  const kind = String(block.attrs?.spec?.kind ?? "?");
  kinds[kind] = (kinds[kind] ?? 0) + 1;
  const svgs = countNodes(json, "svg").n;
  const tables = countNodes(json, "table").n;
  const cells = countNodes(json, "td").n;
  await act(async () => { tree.unmount(); });
  if (svgs === 0 && !(tables > 0 && cells > 0)) {
    fail(qid, `the ${kind} figure rendered no <svg> and no table cell`);
  }
  if (svgs > 0) drawn.svg += 1;
  else drawn.table += 1;
}
checks += 1;
console.log(`✓ all ${figures.length} figures render (svg ${drawn.svg}, table ${drawn.table}): ` +
  Object.entries(kinds).sort().map(([k, n]) => `${k} ${n}`).join(", "));

// 3. No figure repeats another: a copy-paste slip would look like a figure that
//    belongs to a different question.
{
  const seen = new Map();
  for (const { qid, block } of figures) {
    const key = JSON.stringify(block.attrs?.spec ?? {});
    if (seen.has(key)) fail(qid, `an identical figure already appears on ${seen.get(key)}`);
    seen.set(key, qid);
  }
  checks += 1;
  console.log("✓ no figure is duplicated across questions");
}

// 4. A caption is never the answer: on a live paper the caption is withheld,
//    but the admin preview and the PDF still show it.
{
  const CAPTION_CUES = ["=", " equals ", " is the same as ", " total ", " totals ", " gives ", " hence "];
  for (const { qid, block } of figures) {
    const title = String(block.attrs?.spec?.title ?? "");
    const low = ` ${title.toLowerCase()} `;
    for (const cue of CAPTION_CUES) {
      if (low.includes(cue)) fail(qid, `caption states the calculation: ${JSON.stringify(title)}`);
    }
  }
  checks += 1;
  console.log("✓ no caption states the calculation");
}

console.log(`${checks} Grade 5 figure checks passed`);
