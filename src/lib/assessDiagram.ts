/**
 * Native Assess Prep diagrams, stored as data inside a question document
 * (`assessDiagramBlock`) and drawn as clean, labelled SVG — never images.
 *
 * Kinds cover the three formative papers:
 *   tape               ratio bar / tape diagram (labelled segments)
 *   double_number_line two aligned number lines
 *   venn2              two-set Venn diagram with region counts/labels
 *   stem_leaf          stem-and-leaf, optionally back-to-back
 *   box_plot           box-and-whisker from a five-number summary
 *   cumulative_curve   cumulative frequency curve (points joined smoothly)
 *   histogram          bars over class intervals (frequency or frequency density)
 *   shape_pattern      matchstick/dot shape patterns, one figure per pattern
 *   grid_pattern       rectangular grids of tiles/pipes, optionally with a border ring
 *   term_graph         term-number graph (points, optionally joined)
 *   table              a plain data table
 *   number_line        a single number line with ticks, points and an optional
 *                      shaded interval (open or closed bounds)
 *   shape_choices      large, uniformly styled geometric shapes labelled A–D
 *                      for "which shape…" questions (no colour/size answer cue)
 */

export const ASSESS_DIAGRAM_KINDS = [
  "tape", "double_number_line", "venn2", "stem_leaf", "box_plot",
  "cumulative_curve", "histogram", "shape_pattern", "grid_pattern",
  "term_graph", "table", "number_line", "shape_choices", "function_graph",
] as const;
export type AssessDiagramKind = (typeof ASSESS_DIAGRAM_KINDS)[number];

export interface FunctionGraphCurve {
  label?: string;
  /** Explicit vertices (piecewise-linear / polyline curves). */
  points?: [number, number][];
  /** Safe expression of x, sampled numerically (no CAS, no eval). */
  expression?: string;
  from?: number;
  to?: number;
  dashed?: boolean;
}
export interface FunctionGraphPoint {
  x: number;
  y: number;
  label?: string;
  /** Hollow marker for a point excluded from the graph (limit / hole). */
  open?: boolean;
}
export interface FunctionGraphAsymptote {
  axis: "x" | "y";
  at: number;
  label?: string;
}

export interface AssessDiagramSpec {
  version: 1;
  kind: AssessDiagramKind;
  title: string;
  // tape
  tapeRows?: { label: string; segments: { label: string; span: number; shade?: boolean }[] }[];
  // double_number_line
  lines?: { label: string; unit: string; ticks: { at: number; label: string }[]; max: number }[];
  // venn2 — `shaded` names the one region the paper shades.
  venn?: { leftLabel: string; rightLabel: string; leftOnly: string; both: string; rightOnly: string; outside: string; universalLabel?: string; shaded?: VennRegion };
  // stem_leaf (back-to-back when rows carry `left`)
  stemRows?: { stem: string; leaves: string[]; left?: string[] }[];
  stemKey?: string;
  leftTitle?: string;
  rightTitle?: string;
  // box_plot / cumulative / histogram / term_graph share axis fields
  xMin?: number; xMax?: number; yMin?: number; yMax?: number;
  xLabel?: string; yLabel?: string;
  fiveNumber?: { min: number; q1: number; median: number; q3: number; max: number };
  /** Several box plots on shared axes, for comparing data sets. */
  boxPlots?: { label: string; min: number; q1: number; median: number; q3: number; max: number }[];
  points?: [number, number][];
  joinPoints?: boolean;
  bars?: { from: number; to: number; height: number }[];
  // shape_pattern — either squares/dots counts, or explicit dot columns.
  patterns?: { label: string; squares: number; dots?: number; columns?: { count: number; shade?: boolean }[] }[];
  // grid_pattern
  gridPatterns?: { label: string; cols: number; rows: number; style: "core_border" | "top_bottom_border" | "solid" }[];
  // table
  columns?: string[];
  rows?: string[][];
  // number_line
  numberLine?: {
    min: number;
    max: number;
    unit?: string;
    ticks?: { at: number; label?: string }[];
    interval?: { from: number; to: number; fromClosed?: boolean; toClosed?: boolean; fromLabel?: string; toLabel?: string };
    points?: { at: number; label?: string; open?: boolean }[];
  };
  // shape_choices — four large, identical-style shapes with option letters.
  shapeChoices?: { label: string; shape: "square" | "rectangle" | "triangle" | "circle" }[];
  // function_graph — labelled Cartesian axes, exact ticks, curves, asymptotes,
  // and open/closed points (AP Calculus graphs).
  xticks?: number[];
  yticks?: number[];
  curves?: FunctionGraphCurve[];
  functionPoints?: FunctionGraphPoint[];
  asymptotes?: FunctionGraphAsymptote[];
}

export type VennRegion = "leftOnly" | "both" | "rightOnly" | "outside" | "left" | "right" | "union";
const VENN_REGIONS: VennRegion[] = ["leftOnly", "both", "rightOnly", "outside", "left", "right", "union"];
const SHAPE_CHOICE_SHAPES = ["square", "rectangle", "triangle", "circle"] as const;

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);
const s = (v: unknown, fb = "") => (typeof v === "string" ? v.slice(0, 120) : fb);
const n = (v: unknown): number | null =>
  typeof v === "number" && Number.isFinite(v) ? v : typeof v === "string" && v.trim() && Number.isFinite(Number(v)) ? Number(v) : null;

export function normaliseAssessDiagram(raw: unknown): AssessDiagramSpec | null {
  if (!isRecord(raw)) return null;
  const kind = s(raw.kind) as AssessDiagramKind;
  if (!(ASSESS_DIAGRAM_KINDS as readonly string[]).includes(kind)) return null;
  const spec: AssessDiagramSpec = { version: 1, kind, title: s(raw.title) };

  if (kind === "tape" && Array.isArray(raw.tapeRows)) {
    spec.tapeRows = raw.tapeRows.slice(0, 4).map((r) => {
      const row = isRecord(r) ? r : {};
      return {
        label: s(row.label),
        segments: (Array.isArray(row.segments) ? row.segments : []).slice(0, 16).map((g) => {
          const seg = isRecord(g) ? g : {};
          return { label: s(seg.label), span: Math.max(1, n(seg.span) ?? 1), shade: seg.shade === true };
        }),
      };
    }).filter((r) => r.segments.length);
  }
  if (kind === "double_number_line" && Array.isArray(raw.lines)) {
    spec.lines = raw.lines.slice(0, 2).map((l) => {
      const line = isRecord(l) ? l : {};
      return {
        label: s(line.label), unit: s(line.unit), max: n(line.max) ?? 10,
        ticks: (Array.isArray(line.ticks) ? line.ticks : []).slice(0, 24).map((t) => {
          const tick = isRecord(t) ? t : {};
          return { at: n(tick.at) ?? 0, label: s(tick.label) };
        }),
      };
    });
  }
  if (kind === "venn2" && isRecord(raw.venn)) {
    const v = raw.venn;
    spec.venn = {
      leftLabel: s(v.leftLabel), rightLabel: s(v.rightLabel), leftOnly: s(v.leftOnly),
      both: s(v.both), rightOnly: s(v.rightOnly), outside: s(v.outside),
      ...(s(v.universalLabel) ? { universalLabel: s(v.universalLabel) } : {}),
      ...(VENN_REGIONS.includes(s(v.shaded) as VennRegion)
        ? { shaded: s(v.shaded) as VennRegion }
        : {}),
    };
  }
  if (kind === "stem_leaf" && Array.isArray(raw.stemRows)) {
    spec.stemRows = raw.stemRows.slice(0, 24).map((r) => {
      const row = isRecord(r) ? r : {};
      const strs = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, 40).map((x) => s(x));
      return { stem: s(row.stem), leaves: strs(row.leaves), ...(Array.isArray(row.left) ? { left: strs(row.left) } : {}) };
    });
    spec.stemKey = s(raw.stemKey); spec.leftTitle = s(raw.leftTitle); spec.rightTitle = s(raw.rightTitle);
  }
  for (const key of ["xMin", "xMax", "yMin", "yMax"] as const) {
    const v = n(raw[key]);
    if (v !== null) spec[key] = v;
  }
  spec.xLabel = s(raw.xLabel); spec.yLabel = s(raw.yLabel);
  if (isRecord(raw.fiveNumber)) {
    const f = raw.fiveNumber;
    const vals = [n(f.min), n(f.q1), n(f.median), n(f.q3), n(f.max)];
    if (vals.every((v) => v !== null)) {
      spec.fiveNumber = { min: vals[0]!, q1: vals[1]!, median: vals[2]!, q3: vals[3]!, max: vals[4]! };
    }
  }
  if (Array.isArray(raw.boxPlots)) {
    spec.boxPlots = raw.boxPlots.slice(0, 4).flatMap((b) => {
      if (!isRecord(b)) return [];
      const vals = [n(b.min), n(b.q1), n(b.median), n(b.q3), n(b.max)];
      return vals.every((v) => v !== null)
        ? [{ label: s(b.label), min: vals[0]!, q1: vals[1]!, median: vals[2]!, q3: vals[3]!, max: vals[4]! }]
        : [];
    });
  }
  if (Array.isArray(raw.points)) {
    spec.points = raw.points.slice(0, 120).flatMap((p) => {
      if (!Array.isArray(p)) return [];
      const x = n(p[0]); const y = n(p[1]);
      return x === null || y === null ? [] : [[x, y] as [number, number]];
    });
    spec.joinPoints = raw.joinPoints !== false;
  }
  if (Array.isArray(raw.bars)) {
    spec.bars = raw.bars.slice(0, 30).flatMap((b) => {
      if (!isRecord(b)) return [];
      const from = n(b.from); const to = n(b.to); const height = n(b.height);
      return from === null || to === null || height === null ? [] : [{ from, to, height }];
    });
  }
  if (Array.isArray(raw.patterns)) {
    spec.patterns = raw.patterns.slice(0, 6).map((p) => {
      const pat = isRecord(p) ? p : {};
      const out: NonNullable<AssessDiagramSpec["patterns"]>[number] = {
        label: s(pat.label),
        squares: Math.max(0, Math.floor(n(pat.squares) ?? 0)),
        ...(n(pat.dots) !== null ? { dots: Math.max(0, Math.floor(n(pat.dots)!)) } : {}),
      };
      if (Array.isArray(pat.columns)) {
        out.columns = pat.columns.slice(0, 12).flatMap((c) => {
          if (!isRecord(c)) return [];
          const count = n(c.count);
          return count === null ? [] : [{ count: Math.max(0, Math.floor(count)), shade: c.shade === true }];
        });
      }
      return out;
    });
  }
  if (Array.isArray(raw.gridPatterns)) {
    spec.gridPatterns = raw.gridPatterns.slice(0, 6).flatMap((g) => {
      if (!isRecord(g)) return [];
      const cols = n(g.cols); const rows = n(g.rows);
      if (cols === null || rows === null) return [];
      return [{
        label: s(g.label),
        cols: Math.max(1, Math.min(24, Math.floor(cols))),
        rows: Math.max(1, Math.min(24, Math.floor(rows))),
        style: g.style === "solid" ? "solid" as const
          : g.style === "top_bottom_border" ? "top_bottom_border" as const
            : "core_border" as const,
      }];
    });
  }
  // Wide data tables (a full data set across 10–12 columns) must survive
  // intact: truncating columns silently deletes values a question asks
  // about. The renderer scrolls horizontally on narrow screens instead.
  if (Array.isArray(raw.columns)) spec.columns = raw.columns.slice(0, 24).map((c) => s(c));
  if (Array.isArray(raw.rows)) {
    spec.rows = raw.rows.slice(0, 24).map((r) => (Array.isArray(r) ? r : []).slice(0, 24).map((c) => s(c)));
  }
  if (isRecord(raw.numberLine)) {
    const nl = raw.numberLine;
    const min = n(nl.min);
    const max = n(nl.max);
    if (min !== null && max !== null && max > min) {
      const line: NonNullable<AssessDiagramSpec["numberLine"]> = { min, max };
      if (typeof nl.unit === "string" && nl.unit.trim()) line.unit = s(nl.unit);
      if (Array.isArray(nl.ticks)) {
        line.ticks = nl.ticks.slice(0, 40).flatMap((t) => {
          if (!isRecord(t)) return [];
          const at = n(t.at);
          return at === null ? [] : [{ at, label: s(t.label) }];
        });
      }
      if (isRecord(nl.interval)) {
        const from = n(nl.interval.from); const to = n(nl.interval.to);
        if (from !== null && to !== null) {
          line.interval = {
            from, to,
            fromClosed: nl.interval.fromClosed !== false,
            toClosed: nl.interval.toClosed !== false,
            ...(s(nl.interval.fromLabel) ? { fromLabel: s(nl.interval.fromLabel) } : {}),
            ...(s(nl.interval.toLabel) ? { toLabel: s(nl.interval.toLabel) } : {}),
          };
        }
      }
      if (Array.isArray(nl.points)) {
        line.points = nl.points.slice(0, 24).flatMap((p) => {
          if (!isRecord(p)) return [];
          const at = n(p.at);
          return at === null ? [] : [{ at, label: s(p.label), open: p.open === true }];
        });
      }
      spec.numberLine = line;
    }
  }
  if (kind === "shape_choices" && Array.isArray(raw.shapeChoices)) {
    spec.shapeChoices = raw.shapeChoices.slice(0, 6).flatMap((c) => {
      if (!isRecord(c)) return [];
      const shape = s(c.shape);
      if (!(SHAPE_CHOICE_SHAPES as readonly string[]).includes(shape)) return [];
      return [{ label: s(c.label), shape: shape as "square" | "rectangle" | "triangle" | "circle" }];
    });
  }
  if (kind === "function_graph") {
    const numList = (v: unknown, max: number) => Array.isArray(v)
      ? v.slice(0, max).map(n).filter((x): x is number => x !== null) : [];
    const xt = numList(raw.xticks, 24);
    const yt = numList(raw.yticks, 24);
    if (xt.length) spec.xticks = xt;
    if (yt.length) spec.yticks = yt;
    if (Array.isArray(raw.curves)) {
      spec.curves = raw.curves.slice(0, 6).flatMap((c) => {
        if (!isRecord(c)) return [];
        const curve: FunctionGraphCurve = {};
        if (s(c.label)) curve.label = s(c.label);
        if (typeof c.dashed === "boolean") curve.dashed = c.dashed;
        const from = n(c.from); const to = n(c.to);
        if (from !== null) curve.from = from;
        if (to !== null) curve.to = to;
        if (typeof c.expression === "string" && c.expression.trim()) curve.expression = c.expression.trim().slice(0, 240);
        if (Array.isArray(c.points)) {
          const pts = c.points.slice(0, 120).flatMap((p) => {
            if (!Array.isArray(p)) return [];
            const x = n(p[0]); const y = n(p[1]);
            return x === null || y === null ? [] : [[x, y] as [number, number]];
          });
          if (pts.length) curve.points = pts;
        }
        return curve.points || curve.expression ? [curve] : [];
      });
    }
    if (Array.isArray(raw.functionPoints)) {
      spec.functionPoints = raw.functionPoints.slice(0, 24).flatMap((p) => {
        if (!isRecord(p)) return [];
        const x = n(p.x); const y = n(p.y);
        return x === null || y === null ? [] : [{ x, y, label: s(p.label), open: p.open === true }];
      });
    }
    if (Array.isArray(raw.asymptotes)) {
      spec.asymptotes = raw.asymptotes.slice(0, 8).flatMap((a) => {
        if (!isRecord(a)) return [];
        const axis = s(a.axis) === "x" ? "x" : s(a.axis) === "y" ? "y" : null;
        const at = n(a.at);
        return axis && at !== null ? [{ axis, at, label: s(a.label) }] : [];
      });
    }
  }
  return spec;
}

export function assessDiagramSummary(spec: AssessDiagramSpec): string {
  return `${spec.kind.replace(/_/g, " ")} diagram${spec.title ? `: ${spec.title}` : ""}`;
}
