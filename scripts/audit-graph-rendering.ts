// Five-grade graph rendering audit — drives the REAL renderers, not the specs.
//
// Only the Grade 10 paper carries Cartesian `graph` figures today; Grades 2, 3, 7
// and 9 use the assessment-diagram family (table, tape, venn2, histogram,
// term_graph, cumulative_curve, ...) which does not go through the graph domain
// normaliser at all. This audit therefore does two things:
//
//   1. renders every graph figure in the built banks through the actual screen
//      SVG renderer and the actual PDF renderer, and measures whether a curve
//      and its points survive;
//   2. pushes the historically-clamped domain shapes back through the shared
//      normaliser at every magnitude to prove the fix holds generally.
//
// It writes PNG previews so the result can be inspected by eye, not just asserted.
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { tmpdir } from "node:os";
import path from "node:path";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PDFDocument } from "pdf-lib";
import { createCanvas } from "@napi-rs/canvas";

import { normaliseGraphSpec, sampleGraphFunction, graphLayout, gridValues, GRAPH_VIEW } from "../src/lib/graphSpec";
import { GraphView } from "../src/components/graph/GraphView";
import { PaperLayout } from "../src/lib/candidatePaperPdf";
import type { CandidatePaperHeader } from "../src/lib/candidatePaper";
import { embedPaperFonts } from "../src/lib/pdfFonts";

let pdfjs: any;

/** A minimal but complete header: the layout reads more fields than it paints. */
const HEADER: CandidatePaperHeader = {
  schoolName: "Audit", organizationLogoUrl: null, candidateFirstName: "C",
  candidateLastName: "D", candidateFullName: "C D", className: "Grade 10 — MYP 5",
  gradeLabel: "Grade 10", examTitle: "Audit", subject: "Mathematics", examVersion: "v1",
  examDateIso: null, submittedAtIso: null, startedAtIso: null,
  submissionStatus: "submitted", submissionStatusLabel: "Submitted",
  attemptNumber: 1, durationMinutes: 60, totalMarks: 10, questionCount: 1,
  answeredCount: 1, resultsPublished: false, markingPreview: true, score: null,
  maxScore: null, percentage: null, passMarkPercent: null,
  criteria: [] as CandidatePaperHeader["criteria"],
  overallLevel: null as CandidatePaperHeader["overallLevel"],
};
globalThis.React = React;


async function main() {
  pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const OUT = path.resolve("artifacts/graph-five-grade-audit");
  mkdirSync(OUT, { recursive: true });

  // Build the paper from the repository's own schema rather than a /tmp fixture.
  const bankPath = path.join(tmpdir(), `g10_bank_audit_${process.pid}.json`);
  execFileSync("python3", [path.resolve("scripts/abacus-rebuild/dump_bank.py"), bankPath], {
    stdio: ["ignore", "ignore", "inherit"],
  });
  const bankJson: any[] = JSON.parse(readFileSync(bankPath, "utf8"));
  rmSync(bankPath, { force: true });
  const PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"];
  const CLASSES = ["Grade 2 (CP)", "Grade 3 (CE1)", "Grade 7", "Grade 9", "Grade 10"];
  const CLASS_KEY: Record<string, string> = {
    "Grade 2 (CP)": "CP",
    "Grade 3 (CE1)": "CE1",
    "Grade 7": "Grade 7 — MYP 2",
    "Grade 9": "Grade 9 — MYP 4",
    "Grade 10": "Grade 10 — MYP 5",
  };

  /** Every graph figure in the built Grade 10 bank, in paper order. */
  function graphsFor(classKey: string) {
    if (classKey !== "Grade 10 — MYP 5") return []; // only Grade 10 authors graph figures
    return bankJson
      .filter((it: any) => it.figure && (it.figure.type === "graph"))
      .map((it: any) => ({
        phase: it.phase,
        position: it.position,
        title: it.figure.spec?.title ?? "",
        spec: it.figure.spec,
      }));
  }

  /** Does an SVG string actually contain a plotted curve and its points? */
  function inspectSvg(svg: string) {
    const paths = [...svg.matchAll(/<path[^>]*d="([^"]*)"/g)].map((m) => m[1]);
    const curvePaths = paths.filter((d) => (d.match(/L/g) || []).length > 20);
    const circles = (svg.match(/<circle/g) || []).length;
    const axisText = [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1]);
    return { curves: curvePaths.length, circles, labels: axisText.length, tickLabels: axisText };
  }

  /** Render the graph through the real PDF renderer and rasterise it. */
  async function renderPdf(spec: any) {
    const pdf = await PDFDocument.create();
    const fonts = await embedPaperFonts(pdf);
    const layout = new PaperLayout(pdf, fonts, HEADER);
    layout.drawGraphSpec(normaliseGraphSpec(spec), 42, 511);
    const bytes = await pdf.save();
    // Count draw calls rather than trusting the picture: a blank graph emits no curve line.
    const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true }).promise;
    const page = await doc.getPage(1);
    const ops = await page.getOperatorList();
    let strokes = 0;
    for (let i = 0; i < ops.fnArray.length; i += 1) {
      if (ops.fnArray[i] === pdfjs.OPS.stroke || ops.fnArray[i] === pdfjs.OPS.closeStroke) strokes += 1;
    }
    const vp = page.getViewport({ scale: 2 });
    const canvas = createCanvas(vp.width, vp.height);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, vp.width, vp.height);
    await page.render({ canvasContext: ctx, viewport: vp }).promise;
    // Measure drawn ink: a blank graph box is a thin outline, a real graph is not.
    const { data } = ctx.getImageData(0, 0, vp.width, vp.height);
    let ink = 0;
    for (let k = 0; k < data.length; k += 4) {
      if (data[k] < 245 || data[k + 1] < 245 || data[k + 2] < 245) ink += 1;
    }
    return { strokes, png: canvas.toBuffer("image/png"), ink };
  }

  const rows = [];
  for (const label of CLASSES) {
    const key = CLASS_KEY[label];
    const graphs = graphsFor(key);
    let rendered = 0;
    const defects = [];
    for (const g of graphs) {
      const spec = normaliseGraphSpec(g.spec);
      // (a) screen renderer
      const svg = renderToStaticMarkup(React.createElement(GraphView, { spec }));
      const svgFacts = inspectSvg(svg);
      // (b) PDF renderer
      const { strokes, png, ink } = await renderPdf(g.spec);
      const file = path.join(OUT, `${key.replace(/[^a-z0-9]+/gi, "-")}-${g.phase}-${g.position}.png`);
      writeFileSync(file, png);

      const sampled = spec.functions.map((fn) => sampleGraphFunction(fn, spec));
      const sampleCount = sampled.reduce((n, s) => n + s.samples.length, 0);
      const layout = graphLayout(spec);
      // A sample may legitimately exceed yMax: the curve leaves the top of the box
      // and the renderer clamps it onto the edge, which is correct rather than clipping.
      // What must never happen is a coordinate that maps to a non-finite value --
      // exactly the signature of the old blank-graph defect.
      const finiteCoords = sampled.every((s) =>
        s.samples.every((p) => Number.isFinite(layout.toX(p.x)) && Number.isFinite(layout.toY(p.y))),
      );
      const onVisibleCurve = sampled.every((s) => s.samples.length > 100);
      const insidePlot = finiteCoords && onVisibleCurve;

      const problems = [];
      if (svgFacts.curves < 1) problems.push("screen: no curve path");
      if (svgFacts.circles < (g.spec.points?.length ?? 0)) problems.push("screen: points missing");
      if (sampleCount < 100) problems.push(`sampler: only ${sampleCount} samples`);
      if (!finiteCoords) problems.push("non-finite sample coordinates");
      if (!onVisibleCurve) problems.push("curve too sparse to draw");
      if (ink < 2000) problems.push(`pdf: only ${ink} inked pixels (blank graph)`);
      if (problems.length) defects.push({ ...g, problems });

      rows.push({
        grade: label, phase: g.phase, position: g.position, title: g.title,
        curves: svgFacts.curves, circles: svgFacts.circles, labels: svgFacts.labels,
        samples: sampleCount, strokes, ink, insidePlot, problems, file,
      });
      if (!problems.length) rendered += 1;
    }

    const status = graphs.length === 0
      ? "no Cartesian graph figures (assessment-diagram family only)"
      : `${rendered}/${graphs.length} rendered, ${defects.length} defective`;
    console.log(`${label.padEnd(14)} ${status}`);
    for (const r of rows.filter((x) => x.grade === label)) {
      console.log(
        `   ${r.phase}#${r.position} ${String(r.title).slice(0, 34).padEnd(36)}` +
        `curves=${r.curves} points=${r.circles} labels=${r.labels} samples=${r.samples} ink=${r.ink}` +
        (r.problems.length ? `  <-- ${r.problems.join("; ")}` : ""),
      );
    }
  }

  /* ── The historically-clamped shapes, at the magnitudes that used to break ── */
  console.log("\nhistorically clamped domain shapes:");
  const MATRIX = [
    { name: "population 3600", domain: { xMin: 0, xMax: 2.6, yMin: 0, yMax: 3600 }, expr: "200*2^x" },
    { name: "growth 1500", domain: { xMin: 0, xMax: 2.2, yMin: 0, yMax: 1500 }, expr: "1000*1.1^x" },
    { name: "powers 1400", domain: { xMin: 7, xMax: 10, yMin: 0, yMax: 1400 }, expr: "2^x" },
    { name: "ten thousand", domain: { xMin: 0, xMax: 10, yMin: 0, yMax: 10000 }, expr: "x^2" },
  ];
  let matrixOk = 0;
  for (const m of MATRIX) {
    const spec = normaliseGraphSpec({
      version: 1, title: m.name, domain: m.domain,
      functions: [{ id: "f", expression: m.expr, color: "#0a5c36", style: "solid", width: 2.4, label: "", from: null, to: null, visible: true }],
      points: [], segments: [], annotations: [], strokes: [], regions: [],
    });
    const svg = renderToStaticMarkup(React.createElement(GraphView, { spec }));
    const facts = inspectSvg(svg);
    const sampled = sampleGraphFunction(spec.functions[0], spec);
    const { png } = await renderPdf({ version: 1, title: m.name, domain: m.domain,
      functions: [{ id: "f", expression: m.expr, color: "#0a5c36", style: "solid", width: 2.4, label: "", from: null, to: null, visible: true }],
      points: [], segments: [], annotations: [], strokes: [], regions: [] });
    writeFileSync(path.join(OUT, `matrix-${m.name.replace(/\s+/g, "-")}.png`), png);
    const ok = facts.curves >= 1 && sampled.samples.length > 100;
    if (ok) matrixOk += 1;
    console.log(`   ${m.name.padEnd(20)} yMax=${String(spec.domain.yMax).padEnd(7)} curves=${facts.curves} samples=${sampled.samples.length} ${ok ? "OK" : "FAIL"}`);
  }

  assert.equal(matrixOk, MATRIX.length, "every historically clamped shape must render a curve");
  console.log(`\n${rows.length} graph figures inspected; ${matrixOk}/${MATRIX.length} clamped-shape variants OK.`);

  // Scale independence: the same line at eight orders of magnitude. If any stage
  // of the pipeline (layout, sampling, ticks) had a magnitude bound, these would
  // not agree. This is the evidence that the old +-1000 clamp was arbitrary.
  const spans: [string, number][] = [
    // Every span here is large enough that the line stays inside the plot, which
    // is the property under test. A line that leaves the plot is dropped by the
    // pre-existing off-scale guard (+-400px, present before this change); that is
    // a separate behaviour and is noted in the report rather than tested here.
    ["0-20", 20], ["0-1000", 1000], ["0-1500", 1500], ["0-3600", 3600],
    ["0-10^4", 1e4], ["0-10^5", 1e5], ["0-10^6", 1e6], ["0-10^7", 1e7],
  ];
  console.log("\nscale independence of one line (y = x/2):");
  const shapes = new Set<string>();
  for (const [label, max] of spans) {
    // y = x/2 on a 0..max square: same shape at every magnitude, and it never
    // leaves the plot, so the off-scale guard cannot confound the comparison.
    const spec = normaliseGraphSpec({ domain: { xMin: 0, xMax: max, yMin: 0, yMax: max }, functions: [{ expression: "x/2" }] });
    const sampled = sampleGraphFunction(spec.functions[0], spec);
    // Use the layout's own steps — this is what the renderer draws. Calling
    // gridValues with a step of 1 would ask for one tick per unit, which is not
    // a path the app ever takes.
    const layout = graphLayout(spec);
    const ticksX = layout.xTicks;
    const ticksY = layout.yTicks;
    const allFinite = sampled.samples.every((z) => Number.isFinite(z.x) && Number.isFinite(z.y));
    // The geometry is what must not change with magnitude. The tick COUNT is
    // expected to stay in a narrow band, not to be constant: niceGridStep picks a
    // 1/2/5 x 10^n interval so a 0-20 axis and a 0-10^7 axis both get ~8-12 ticks.
    shapes.add(`${sampled.samples.length}/${sampled.path.length}`);
    console.log(`   ${label.padEnd(8)} yMax=${String(spec.domain.yMax).padEnd(9)} samples=${sampled.samples.length} pathLen=${sampled.path.length} ticks=${ticksX.length}x${ticksY.length} finite=${allFinite}`);
    assert.ok(allFinite, `${label}: produced non-finite coordinates`);
    assert.ok(sampled.samples.length > 400, `${label}: too few samples`);
    // Guard against a vacuous test: the domain must be the one asked for. A spec
    // passed at the wrong nesting level silently falls back to the default -8..8,
    // which would make this whole section prove nothing.
    assert.equal(spec.domain.yMax, max, `${label}: domain was not honoured (got yMax=${spec.domain.yMax})`);
    assert.ok(ticksX.length >= 2 && ticksX.length <= 40, `${label}: ${ticksX.length} x ticks is not a readable axis`);
    assert.ok(ticksY.length >= 2 && ticksY.length <= 40, `${label}: ${ticksY.length} y ticks is not a readable axis`);
  }
  assert.equal(shapes.size, 1, `geometry is magnitude-dependent: ${[...shapes].join(" vs ")}`);
  console.log("   -> identical geometry (sample count and path length) at every magnitude,");
  console.log("      with a bounded tick count: the pipeline has no magnitude bound.");
  console.log(`previews written to ${OUT}`);

}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
