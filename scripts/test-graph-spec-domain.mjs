// Shared graph renderer — domain handling regression checks.
//
// The graph specification is shared by the question renderer, the printable
// paper, the teacher's graph builder and the marking screen. `normaliseGraphSpec`
// used to clamp every domain value to ±1000, which is smaller than the ±10000 it
// already allowed for plotted points. A specification with `yMax: 1500` was
// silently rewritten to 1000, so the curve and its plotted points were pressed
// onto the top border of the plot box and the figure read as empty.
//
// These checks pin the corrected behaviour: a legitimate domain of any ordinary
// teaching magnitude survives normalisation unchanged, the layout stays a clean
// ratio at every scale, and the values that genuinely cannot be drawn (NaN,
// Infinity, absurd magnitudes) are still rejected rather than propagated.
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const {
  emptyGraphSpec,
  normaliseGraphSpec,
  graphLayout,
  sampleGraphFunction,
  niceGridStep,
  gridValues,
  formatAxisLabel,
  GRAPH_VIEW,
} = await import("../src/lib/graphSpec.ts");

let checks = 0;
const check = (name, fn) => {
  fn();
  checks += 1;
  console.log(`✓ ${name}`);
};

const specWith = (domain, extra = {}) => ({
  version: 1,
  title: "t",
  domain,
  functions: [],
  points: [],
  segments: [],
  annotations: [],
  strokes: [],
  regions: [],
  ...extra,
});

/* ── 1. The regression itself ───────────────────────────────────────────── */

check("a domain above the old ±1000 cap survives normalisation unchanged", () => {
  // The three shapes that were blank in the Grade 10 paper before remediation.
  const cases = [
    { xMin: 0, xMax: 2.6, yMin: 0, yMax: 3600 }, // population doubling
    { xMin: 0, xMax: 2.2, yMin: 0, yMax: 1500 }, // compound growth
    { xMin: 7, xMax: 10, yMin: 0, yMax: 1400 }, // powers of two
  ];
  for (const domain of cases) {
    const spec = normaliseGraphSpec(specWith(domain));
    assert.equal(spec.domain.yMax, domain.yMax, `yMax must not be rewritten for ${JSON.stringify(domain)}`);
    assert.equal(spec.domain.xMax, domain.xMax);
  }
});

check("the previously clamped values are no longer flattened onto the top edge", () => {
  // 1500 used to become 1000, which put every sample on the plot's top border.
  const spec = normaliseGraphSpec(specWith({ xMin: 0, xMax: 2.2, yMin: 0, yMax: 1500 }));
  const layout = graphLayout(spec);
  const yStart = layout.toY(1000); // the curve's starting value
  const yTop = GRAPH_VIEW.top;
  const yBottom = GRAPH_VIEW.top + layout.plotHeight;
  assert.ok(yStart > yTop + 1, `y=1000 must sit below the top border (got ${yStart} vs ${yTop})`);
  assert.ok(yStart < yBottom, "y=1000 must sit inside the plot");
});

check("a large domain still lays out as a clean ratio", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: 0, xMax: 1000, yMin: 0, yMax: 1000 }));
  const layout = graphLayout(spec);
  assert.equal(layout.toX(0), GRAPH_VIEW.left);
  assert.equal(layout.toY(0), GRAPH_VIEW.top + layout.plotHeight);
  assert.equal(layout.toX(1000), GRAPH_VIEW.left + layout.plotWidth);
  assert.equal(layout.toY(1000), GRAPH_VIEW.top);
  // The midpoint lands at the midpoint, so proportions are not distorted.
  assert.ok(Math.abs(layout.toX(500) - (GRAPH_VIEW.left + layout.plotWidth / 2)) < 1e-9);
});

/* ── 2. Guard rails are still in place ──────────────────────────────────── */

check("non-finite domain values fall back instead of propagating", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: NaN, xMax: Infinity, yMin: 0, yMax: 10 }));
  assert.ok(Number.isFinite(spec.domain.xMin));
  assert.ok(Number.isFinite(spec.domain.xMax));
  assert.ok(spec.domain.xMax > spec.domain.xMin);
});

check("absurd magnitudes are still bounded", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: -1e12, xMax: 1e12, yMin: 0, yMax: 1e12 }));
  assert.ok(Math.abs(spec.domain.xMin) <= 1e7, "xMin is bounded");
  assert.ok(Math.abs(spec.domain.xMax) <= 1e7, "xMax is bounded");
  assert.ok(Math.abs(spec.domain.yMax) <= 1e7, "yMax is bounded");
});

check("a degenerate domain still widens to a drawable box", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: 5, xMax: 5, yMin: 2, yMax: 2 }));
  assert.ok(spec.domain.xMax - spec.domain.xMin >= 0.5);
  assert.ok(spec.domain.yMax - spec.domain.yMin >= 0.5);
});

check("gridStep above the old 1000 cap is accepted for a large domain", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: 0, xMax: 20000, yMin: 0, yMax: 20000, gridStep: 5000 }));
  assert.equal(spec.domain.gridStep, 5000);
});

/* ── 3. Ticks and labels stay readable at every magnitude ───────────────── */

check("niceGridStep is scale-independent", () => {
  // Same relative geometry at 1e0, 1e3 and 1e6.
  for (const decade of [1, 1e3, 1e6]) {
    assert.equal(niceGridStep(10 * decade, 10), 1 * decade);
    assert.equal(niceGridStep(100 * decade, 10), 10 * decade);
  }
});

check("ticks are produced for a large domain and stay bounded in count", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: 0, xMax: 3600, yMin: 0, yMax: 3600 }));
  const layout = graphLayout(spec);
  assert.ok(layout.yTicks.length > 1, "y ticks exist");
  assert.ok(layout.yTicks.length <= 400, "tick count is guarded");
  assert.ok(layout.yTicks.every((t) => t >= 0 && t <= 3600), "ticks stay inside the domain");
});

check("axis labels fall back to exponent form past 10³ rather than long digit runs", () => {
  assert.equal(formatAxisLabel(0), "0");
  assert.equal(formatAxisLabel(20), "20");
  assert.equal(formatAxisLabel(1400), "1.4e3");
  assert.equal(formatAxisLabel(-2500), "-2.5e3");
});

check("gridValues steps from the first multiple inside the window", () => {
  const ticks = gridValues(7, 9.7, 0.5);
  assert.equal(ticks[0], 7);
  assert.equal(ticks[ticks.length - 1], 9.5);
});

/* ── 4. Sampling produces a real curve at the fixed magnitudes ──────────── */

check("an exponential above the old cap samples a full curve", () => {
  const raw = specWith(
    { xMin: 0, xMax: 2.2, yMin: 0, yMax: 1500 },
    { functions: [{ id: "f", expression: "1000*1.1^x", color: "#0a5c36", style: "solid", width: 2.4, label: "", from: null, to: null, visible: true }] },
  );
  const spec = normaliseGraphSpec(raw);
  const sampled = sampleGraphFunction(spec.functions[0], spec);
  assert.equal(sampled.error, null);
  assert.ok(sampled.samples.length > 400, `expected a dense curve, got ${sampled.samples.length}`);
  assert.ok(sampled.path.length > 0, "a drawable path exists");
  // Every sample stays inside the declared box, so nothing is clipped away.
  assert.ok(sampled.samples.every((p) => p.y >= 0 && p.y <= 1500));
});

check("a population curve above the old cap is not clipped to nothing", () => {
  const raw = specWith(
    { xMin: 0, xMax: 2.6, yMin: 0, yMax: 3600 },
    { functions: [{ id: "f", expression: "200*2^x", color: "#0a5c36", style: "solid", width: 2.4, label: "", from: null, to: null, visible: true }] },
  );
  const spec = normaliseGraphSpec(raw);
  const sampled = sampleGraphFunction(spec.functions[0], spec);
  assert.ok(sampled.samples.length > 400);
  assert.ok(Math.max(...sampled.samples.map((p) => p.y)) > 1000, "the curve reaches past the old cap");
});

check("a sampled point at yMax is drawn on the boundary, not discarded", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: 0, xMax: 10, yMin: 0, yMax: 1000 }));
  const layout = graphLayout(spec);
  assert.equal(layout.toY(1000), GRAPH_VIEW.top);
  assert.equal(layout.toY(0), GRAPH_VIEW.top + layout.plotHeight);
});

/* ── 5. Ordinary small graphs are untouched ─────────────────────────────── */

check("an ordinary small domain normalises exactly as before", () => {
  const spec = normaliseGraphSpec(specWith({ xMin: -10, xMax: 10, yMin: -8, yMax: 8 }));
  assert.deepEqual(
    { xMin: spec.domain.xMin, xMax: spec.domain.xMax, yMin: spec.domain.yMin, yMax: spec.domain.yMax },
    { xMin: -10, xMax: 10, yMin: -8, yMax: 8 },
  );
});

check("a missing domain falls back to the empty spec", () => {
  const spec = normaliseGraphSpec({ version: 1, title: "t" });
  assert.deepEqual(spec.domain, emptyGraphSpec().domain);
});

check("points beyond the domain are still accepted by normalisation (clipping is a render concern)", () => {
  const raw = specWith(
    { xMin: 0, xMax: 10, yMin: 0, yMax: 10 },
    { points: [{ id: "p", x: 12, y: 4000, label: "", color: "#0a5c36", showCoordinates: false, open: false, visible: true }] },
  );
  const spec = normaliseGraphSpec(raw);
  assert.equal(spec.points[0].y, 4000, "a large y is preserved for the renderer to clip");
});

console.log(`\n${checks} graph-domain checks passed.`);
