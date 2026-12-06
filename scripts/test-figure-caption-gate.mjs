// Figure captions on a live paper (WS1 correction guard).
//
// The competition figures are accompanied by an authored `title`, which the
// shared renderer shows as a caption. The audit of the 320 Abacus figures found
// that a large share of those captions state or compute the answer — for
// example "Seven hundreds, no tens, four ones" under the question "In the
// number 704, what does the digit 7 stand for?". The correction is a render
// gate, not a data delete: on a LIVE paper the figure renders without its
// caption, and every other surface (admin preview, results, post-submission
// review) keeps it.
//
// The figure itself is never touched, replaced or hidden by this rule.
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
const file = path.resolve("scripts/__virtual_rich_content.cjs");
const mod = new Module(file);
mod.filename = file;
mod.paths = Module._nodeModulePaths(path.dirname(file));
// Presentation children that need a browser (graphs, geometry, maths) are not
// exercised by this suite; the image node is rendered by the real
// `QuestionFigure`, which is the component under test.
const passthrough = ({ children, ...rest }) => React.createElement("span", rest, children);
const stubs = {
  [path.resolve("src/components/MathText")]: { MathText: ({ text }) => React.createElement("span", null, text) },
  [path.resolve("src/components/graph/GraphView")]: { GraphView: passthrough },
  [path.resolve("src/components/geometry/GeometryView")]: { GeometryView: passthrough },
  [path.resolve("src/components/stats/StatsView")]: { StatsView: passthrough },
  [path.resolve("src/components/stats/DataTableView")]: { DataTableView: passthrough },
  [path.resolve("src/components/VideoEmbedPlayer")]: { VideoEmbedPlayer: passthrough },
  [path.resolve("src/components/editor/mathOpNode")]: { MathOpGrid: passthrough },
  [path.resolve("src/components/AssessDiagram")]: { AssessDiagram: passthrough },
};
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (parent?.filename === file) {
    const absolute = request.startsWith(".")
      ? path.resolve("src/components", request)
      : request.startsWith("@/")
        ? path.resolve("src", request.slice(2))
        : null;
    if (absolute && stubs[absolute]) return stubs[absolute];
  }
  return originalLoad.call(this, request, parent, isMain);
};
try {
  mod._compile(compiled, file);
} finally {
  Module._load = originalLoad;
}
const { RichContent } = mod.exports;

const CAPTION = "Seven hundreds, no tens, four ones";
const doc = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "In the number 704, what does the digit 7 stand for?" }] },
    { type: "image", attrs: { alt: "Figure", src: "/abacus-figures/Grade_2_elim_q20.png", title: CAPTION } },
  ],
};

async function render(props) {
  let tree;
  await act(async () => { tree = TestRenderer.create(React.createElement(RichContent, props)); });
  const images = tree.root.findAll((node) => node.type === "img");
  const captions = tree.root.findAll((node) => node.type === "figcaption");
  return { tree, images, captions };
}

let checks = 0;

// 1. The figure itself is rendered in both modes.
{
  const live = await render({ doc, figureCaptions: false });
  assert.equal(live.images.length, 1, "the figure must still be rendered on a live paper");
  assert.equal(live.images[0].props.src, "/abacus-figures/Grade_2_elim_q20.png");
  assert.equal(live.captions.length, 0, "a live paper must not show the figure caption");
  await act(async () => { live.tree.unmount(); });
  checks += 1; console.log("✓ live paper: figure renders, caption withheld");
}

// 2. Review surfaces keep the caption.
{
  const review = await render({ doc });
  assert.equal(review.images.length, 1);
  assert.equal(review.captions.length, 1, "the default keeps the authored caption");
  assert.equal(review.captions[0].props.children, CAPTION);
  await act(async () => { review.tree.unmount(); });
  checks += 1; console.log("✓ review surface: caption kept by default");
}

// 3. The paper wires the gate to the marking state, not to a global switch.
{
  const runner = readFileSync("src/components/QuestionRunner.tsx", "utf8");
  assert.match(runner, /figureCaptions=\{Boolean\(markings\)\}/,
    "QuestionRunner must show captions only once the question is marked/revealed");
  assert.match(runner, /<RichContent\s+doc=\{question\.prompt_doc/, "the prompt still renders through the shared renderer");
  checks += 1; console.log("✓ QuestionRunner: captions gated on the reveal state");
}

console.log(`${checks} figure-caption gate checks passed`);
