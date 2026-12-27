import type { AssessDiagramSpec, FunctionGraphCurve } from "@/lib/assessDiagram";
import { compileExpression, evaluateSafe } from "@/lib/mathExpr";
import { MathText } from "./MathText";

/**
 * Native SVG renderer for Assess Prep diagrams. Pure presentation from the
 * stored spec: labelled, gridlined where values must be read, and fluid-width
 * so it stays readable on a phone.
 */
export function AssessDiagram({ spec }: { spec: AssessDiagramSpec }) {
  return (
    <figure className="my-4 overflow-x-auto rounded-xl border border-evergreen-900/15 bg-white p-3" aria-label={spec.title || spec.kind}>
      {spec.title ? <figcaption className="mb-2 text-sm font-semibold text-evergreen-950">{spec.title}</figcaption> : null}
      {renderKind(spec)}
    </figure>
  );
}

const ink = "#16241c";
const grid = "#d8e2da";
const accent = "#0a5c36";
const gold = "#c9a227";

function renderKind(spec: AssessDiagramSpec) {
  switch (spec.kind) {
    case "tape": return <Tape spec={spec} />;
    case "double_number_line": return <DoubleLine spec={spec} />;
    case "venn2": return <Venn spec={spec} />;
    case "stem_leaf": return <StemLeaf spec={spec} />;
    case "table": return <Table spec={spec} />;
    case "shape_pattern": return <Shapes spec={spec} />;
    case "grid_pattern": return <GridPattern spec={spec} />;
    case "number_line": return <NumberLine spec={spec} />;
    case "shape_choices": return <ShapeChoices spec={spec} />;
    case "function_graph": return <FunctionGraph spec={spec} />;
    default: return <Axes spec={spec} />;
  }
}

/**
 * A single number line. The shaded band marks an interval; a filled marker is
 * an included bound and a hollow marker an excluded one. Points without a
 * band mark isolated values (used for absolute-value distances).
 */
function NumberLine({ spec }: { spec: AssessDiagramSpec }) {
  const nl = spec.numberLine;
  if (!nl) return null;
  const W = 720;
  const H = 190;
  const L = 46;
  const R = 46;
  const y = 118;
  const sx = (x: number) => L + ((x - nl.min) / (nl.max - nl.min || 1)) * (W - L - R);
  const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
  const autoTicks = () => {
    const count = 8;
    const out: { at: number; label: string }[] = [];
    for (let i = 0; i <= count; i += 1) {
      const at = nl.min + ((nl.max - nl.min) * i) / count;
      out.push({ at, label: fmt(at) });
    }
    return out;
  };
  const ticks = nl.ticks?.length ? nl.ticks : autoTicks();
  const band = nl.interval;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[340px]" role="img">
      {band ? (
        <rect
          x={Math.min(sx(band.from), sx(band.to))}
          y={y - 30}
          width={Math.max(2, Math.abs(sx(band.to) - sx(band.from)))}
          height={60}
          rx={6}
          fill={gold}
          fillOpacity={0.22}
          stroke={gold}
          strokeWidth={1.2}
          strokeDasharray="5 4"
        />
      ) : null}
      <line x1={L} y1={y} x2={W - R} y2={y} stroke={ink} strokeWidth={1.8} />
      {ticks.map((t, i) => (
        <g key={`tick-${i}`}>
          <line x1={sx(t.at)} y1={y - 7} x2={sx(t.at)} y2={y + 7} stroke={ink} strokeWidth={1.4} />
          <text x={sx(t.at)} y={y + 28} textAnchor="middle" fontSize={12} fill={ink}>{t.label || fmt(t.at)}</text>
        </g>
      ))}
      {band ? (
        <>
          <circle cx={sx(band.from)} cy={y} r={8} fill={band.fromClosed ? accent : "#ffffff"} stroke={accent} strokeWidth={2.4} />
          <circle cx={sx(band.to)} cy={y} r={8} fill={band.toClosed ? accent : "#ffffff"} stroke={accent} strokeWidth={2.4} />
          <text x={sx(band.from)} y={y - 20} textAnchor="middle" fontSize={13} fontWeight={700} fill={ink}>
            {band.fromLabel || fmt(band.from)}
          </text>
          <text x={sx(band.to)} y={y - 20} textAnchor="middle" fontSize={13} fontWeight={700} fill={ink}>
            {band.toLabel || fmt(band.to)}
          </text>
        </>
      ) : null}
      {(nl.points ?? []).map((p, i) => (
        <g key={`point-${i}`}>
          <circle cx={sx(p.at)} cy={y} r={7} fill={p.open ? "#ffffff" : accent} stroke={accent} strokeWidth={2.4} />
          <text x={sx(p.at)} y={y - 22} textAnchor="middle" fontSize={13} fontWeight={700} fill={ink}>{p.label || fmt(p.at)}</text>
        </g>
      ))}
      {nl.unit ? (
        <text x={W - R} y={y - 22} textAnchor="end" fontSize={12} fill={ink}>{nl.unit}</text>
      ) : null}
    </svg>
  );
}

function Tape({ spec }: { spec: AssessDiagramSpec }) {
  const rows = spec.tapeRows ?? [];
  const width = 640; const rowH = 44;
  return (
    <svg viewBox={`0 0 ${width} ${rows.length * rowH + 8}`} className="w-full min-w-[320px]" role="img">
      {rows.map((row, ri) => {
        const total = row.segments.reduce((a, g) => a + g.span, 0) || 1;
        let x = 120;
        return (
          <g key={ri}>
            <text x={4} y={ri * rowH + 30} fontSize={14} fontWeight={600} fill={ink}>{row.label}</text>
            {row.segments.map((seg, si) => {
              const w = (seg.span / total) * (width - 132);
              const el = (
                <g key={si}>
                  <rect x={x} y={ri * rowH + 6} width={w} height={32} fill={seg.shade ? gold : "#e7efe9"} stroke={accent} strokeWidth={1.4} />
                  <text x={x + w / 2} y={ri * rowH + 27} textAnchor="middle" fontSize={13} fontWeight={600} fill={ink}>{seg.label}</text>
                </g>
              );
              x += w;
              return el;
            })}
          </g>
        );
      })}
    </svg>
  );
}

function DoubleLine({ spec }: { spec: AssessDiagramSpec }) {
  const lines = spec.lines ?? [];
  const width = 640; const left = 130; const right = width - 16;
  return (
    <svg viewBox={`0 0 ${width} ${lines.length * 74 + 10}`} className="w-full min-w-[320px]" role="img">
      {lines.map((line, li) => {
        const y = li * 74 + 38;
        const sx = (at: number) => left + (at / (line.max || 1)) * (right - left);
        return (
          <g key={li}>
            <text x={4} y={y + 4} fontSize={13} fontWeight={600} fill={ink}>{line.label}</text>
            <line x1={left} y1={y} x2={right} y2={y} stroke={accent} strokeWidth={2} />
            {line.ticks.map((t, ti) => (
              <g key={ti}>
                <line x1={sx(t.at)} y1={y - 7} x2={sx(t.at)} y2={y + 7} stroke={accent} strokeWidth={2} />
                <text x={sx(t.at)} y={li === 0 ? y - 14 : y + 26} textAnchor="middle" fontSize={12.5} fill={ink}>{t.label}</text>
              </g>
            ))}
            <text x={right} y={y - 16} textAnchor="end" fontSize={11.5} fill={ink}>{line.unit}</text>
          </g>
        );
      })}
    </svg>
  );
}

function Venn({ spec }: { spec: AssessDiagramSpec }) {
  const v = spec.venn;
  if (!v) return null;
  // A question that asks "which set is shaded?" prints exactly one shaded
  // region. It is drawn as an explicit path beneath the circle outlines so
  // the shading never hides the numbers written in the regions.
  const cx1 = 185; const cx2 = 285; const cy0 = 155; const rad = 105;
  // The circles overlap: their intersection points sit h above/below the centre
  // line, and the region paths below follow the two arcs between them.
  const half = (cx2 - cx1) / 2;
  const h = Math.sqrt(rad * rad - half * half);
  const ix = (cx1 + cx2) / 2;
  const top = `${ix},${+(cy0 - h).toFixed(2)}`;
  const bottom = `${ix},${+(cy0 + h).toFixed(2)}`;
  const disc = (cx: number) => `M${cx - rad},${cy0}a${rad},${rad} 0 1,0 ${rad * 2},0a${rad},${rad} 0 1,0 ${-rad * 2},0`;
  const shadedPath = (() => {
    switch (v.shaded) {
      // Whole discs.
      case "left":
        return disc(cx1);
      case "right":
        return disc(cx2);
      case "union":
        return `${disc(cx1)} ${disc(cx2)}`;
      // B only: the right circle's outer arc, then A's inner arc back.
      case "rightOnly":
        return `M${top} A${rad},${rad} 0 1 1 ${bottom} A${rad},${rad} 0 0 0 ${top} Z`;
      // A only: mirror of the above.
      case "leftOnly":
        return `M${top} A${rad},${rad} 0 1 0 ${bottom} A${rad},${rad} 0 0 1 ${top} Z`;
      // Both: the lens between the two intersection points.
      case "both":
        return `M${top} A${rad},${rad} 0 0 0 ${bottom} A${rad},${rad} 0 0 0 ${top} Z`;
      // Outside both circles: the surround with the discs cut out (even-odd).
      case "outside":
        return `M8,8H452V292H8Z ${disc(cx1)} ${disc(cx2)}`;
      default:
        return null;
    }
  })();
  return (
    <svg viewBox="0 0 460 300" className="mx-auto w-full max-w-[460px]" role="img">
      <rect x={8} y={8} width={444} height={284} fill="none" stroke={ink} strokeWidth={1.6} />
      <text x={20} y={32} fontSize={14} fontWeight={700} fill={ink}>{v.universalLabel ?? "ξ"}</text>
      {shadedPath ? (
        <path
          d={shadedPath}
          fill="#0a5c36"
          fillOpacity={0.22}
          fillRule={v.shaded === "outside" ? "evenodd" : "nonzero"}
          data-testid="venn-shaded-region"
        />
      ) : null}
      <circle cx={cx1} cy={cy0} r={rad} fill="#0a5c36" fillOpacity={v.shaded ? 0 : 0.13} stroke={accent} strokeWidth={2} />
      <circle cx={cx2} cy={cy0} r={rad} fill="#c9a227" fillOpacity={v.shaded ? 0 : 0.18} stroke="#8a6d14" strokeWidth={2} />
      <text x={140} y={78} textAnchor="middle" fontSize={15} fontWeight={700} fill={accent}>{v.leftLabel}</text>
      <text x={330} y={78} textAnchor="middle" fontSize={15} fontWeight={700} fill="#8a6d14">{v.rightLabel}</text>
      <text x={150} y={162} textAnchor="middle" fontSize={17} fontWeight={700} fill={ink}>{v.leftOnly}</text>
      <text x={235} y={162} textAnchor="middle" fontSize={17} fontWeight={700} fill={ink}>{v.both}</text>
      <text x={320} y={162} textAnchor="middle" fontSize={17} fontWeight={700} fill={ink}>{v.rightOnly}</text>
      <text x={428} y={278} textAnchor="end" fontSize={16} fontWeight={700} fill={ink}>{v.outside}</text>
    </svg>
  );
}

function StemLeaf({ spec }: { spec: AssessDiagramSpec }) {
  const rows = spec.stemRows ?? [];
  const backToBack = rows.some((r) => r.left);
  return (
    <div className="overflow-x-auto">
      <table className="mx-auto border-collapse text-center font-mono text-[15px] text-ink">
        <thead>
          <tr className="text-sm">
            {backToBack && <th className="px-3 py-1 text-right font-sans font-semibold">{spec.leftTitle ?? ""}</th>}
            {backToBack && <th className="border-x-2 border-evergreen-800 px-3 py-1 font-sans font-semibold">Stem</th>}
            {!backToBack && <th className="border-r-2 border-evergreen-800 px-3 py-1" aria-label="stem" />}
            <th className="px-3 py-1 text-left font-sans font-semibold">{backToBack ? (spec.rightTitle ?? "") : "Leaves"}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {backToBack && <td className="px-3 py-0.5 text-right tracking-widest">{(r.left ?? []).join(" ")}</td>}
              <td className={`px-3 py-0.5 font-bold ${backToBack ? "border-x-2 border-evergreen-800" : "border-r-2 border-evergreen-800"}`}>{r.stem}</td>
              <td className="px-3 py-0.5 text-left tracking-widest">{r.leaves.join(" ")}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {spec.stemKey ? <p className="mt-2 text-center text-sm text-ink-soft">Key: <MathText text={spec.stemKey} /></p> : null}
    </div>
  );
}

function Table({ spec }: { spec: AssessDiagramSpec }) {
  const cols = spec.columns?.length ?? 0;
  return (
    <div className="overflow-x-auto">
      {/* Wide tables keep a readable cell width and scroll sideways on a
          phone rather than crushing every column into the screen width. */}
      <table className="w-full border-collapse text-sm text-ink" style={cols > 6 ? { minWidth: `${cols * 76}px` } : undefined}>
        <thead>
          <tr>{(spec.columns ?? []).map((c, i) => <th key={i} className="border border-evergreen-900/25 bg-evergreen-50 px-3 py-2 text-left font-semibold"><MathText text={c} /></th>)}</tr>
        </thead>
        <tbody>
          {(spec.rows ?? []).map((r, i) => (
            <tr key={i}>{r.map((c, j) => <td key={j} className="border border-evergreen-900/20 px-3 py-1.5 tabular-nums"><MathText text={c} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Four large, uniformly styled geometric shapes, each with its option letter.
 * Every figure uses the same fill, stroke and bounding size so neither colour
 * nor size gives away the correct answer; the letters match the choices.
 */
function ShapeChoices({ spec }: { spec: AssessDiagramSpec }) {
  const choices = spec.shapeChoices ?? [];
  return (
    <div className="flex flex-wrap items-start justify-center gap-4 sm:gap-6">
      {choices.map((c, i) => (
        <div key={i} className="text-center">
          <svg
            viewBox="0 0 110 110"
            className="mx-auto"
            style={{ width: 116, height: 116 }}
            role="img"
            aria-label={`${c.label}: ${c.shape}`}
          >
            {c.shape === "square" && (
              <rect x={14} y={14} width={82} height={82} fill="#e7efe9" stroke={accent} strokeWidth={3} />
            )}
            {c.shape === "rectangle" && (
              <rect x={6} y={26} width={98} height={58} fill="#e7efe9" stroke={accent} strokeWidth={3} />
            )}
            {c.shape === "triangle" && (
              <path d="M 55 12 L 99 98 L 11 98 Z" fill="#e7efe9" stroke={accent} strokeWidth={3} strokeLinejoin="round" />
            )}
            {c.shape === "circle" && (
              <circle cx={55} cy={55} r={42} fill="#e7efe9" stroke={accent} strokeWidth={3} />
            )}
          </svg>
          <p className="mt-1 text-lg font-bold text-ink">{c.label}</p>
        </div>
      ))}
    </div>
  );
}

function Shapes({ spec }: { spec: AssessDiagramSpec }) {
  const pats = spec.patterns ?? [];
  const cell = 17;
  return (
    <div className="flex flex-wrap gap-5">
      {pats.map((p, i) => {
        // Explicit dot columns (a pattern built from vertical columns of
        // counters) are drawn exactly as specified: the paper's shading
        // distinguishes the fixed column from the growing ones.
        if (p.columns?.length) {
          const cellC = 17;
          const tallest = Math.max(...p.columns.map((c) => c.count));
          const wC = p.columns.length * cellC + 8;
          const hC = tallest * cellC + 8;
          return (
            <div key={i} className="text-center">
              <svg viewBox={`0 0 ${wC} ${hC}`} className="mx-auto" style={{ width: Math.max(48, wC) }} role="img" aria-label={p.label}>
                {p.columns.map((col, ci) =>
                  Array.from({ length: col.count }, (_, k) => (
                    <circle
                      key={`${ci}-${k}`}
                      cx={8 + ci * cellC}
                      cy={hC - 8 - k * cellC}
                      r={6}
                      fill={col.shade ? accent : "#e7efe9"}
                      stroke={col.shade ? "#06351f" : accent}
                      strokeWidth={1.4}
                    />
                  )),
                )}
              </svg>
              <p className="mt-1 text-sm font-semibold text-ink">{p.label}</p>
            </div>
          );
        }
        // Square counts (4, 9, 16…) are drawn as actual square arrangements;
        // other counts run in rows of at most 10. Dots are stacked below any
        // squares (never drawn over them), and the viewBox is tall enough
        // for every dot row — previously dot patterns were clipped to the
        // height of the squares row, hiding most dots.
        const sq = p.squares;
        const sqrtSq = Math.round(Math.sqrt(sq));
        const cols = sq > 1 && sqrtSq * sqrtSq === sq ? sqrtSq : Math.min(10, Math.max(1, sq));
        const rowsN = sq ? Math.ceil(sq / cols) : 0;
        const dots = p.dots ?? 0;
        const dc = dots ? Math.ceil(Math.sqrt(dots)) : 0;
        const dotRows = dots ? Math.ceil(dots / dc) : 0;
        const squaresH = rowsN * cell;
        const w = Math.max(cols * cell, dc * cell) + 8;
        const h = squaresH + dotRows * cell + 8;
        return (
          <div key={i} className="text-center">
            <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto" style={{ width: Math.max(60, w) }} role="img" aria-label={p.label}>
              {Array.from({ length: sq }, (_, k) => (
                <rect key={k} x={4 + (k % cols) * cell} y={4 + Math.floor(k / cols) * cell} width={cell - 2} height={cell - 2} fill="#e7efe9" stroke={accent} strokeWidth={1.4} />
              ))}
              {Array.from({ length: dots }, (_, k) => (
                <circle key={`d${k}`} cx={8 + (k % dc) * cell} cy={8 + squaresH + Math.floor(k / dc) * cell} r={5} fill={gold} stroke="#8a6d14" />
              ))}
            </svg>
            <p className="mt-1 text-sm font-semibold text-ink">{p.label}</p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * Rectangular grids of tiles or pipes. `core_border` draws a pale outer ring
 * around a green core; `top_bottom_border` draws pale rows only above and below
 * the green core (a courtyard with top/bottom paving); `solid` draws a uniform
 * grid (a stacked crate of pipes).
 */
function GridPattern({ spec }: { spec: AssessDiagramSpec }) {
  const grids = spec.gridPatterns ?? [];
  const cell = 18;
  return (
    <div className="flex flex-wrap items-end gap-6">
      {grids.map((g, i) => {
        const w = g.cols * cell + 8;
        const h = g.rows * cell + 8;
        return (
          <div key={i} className="text-center">
            <svg viewBox={`0 0 ${w} ${h}`} className="mx-auto" style={{ width: Math.max(60, w) }} role="img" aria-label={g.label}>
              {Array.from({ length: g.rows * g.cols }, (_, k) => {
                const c = k % g.cols;
                const r = Math.floor(k / g.cols);
                const onEdge = g.style === "core_border"
                  ? (c === 0 || c === g.cols - 1 || r === 0 || r === g.rows - 1)
                  : g.style === "top_bottom_border" && (r === 0 || r === g.rows - 1);
                return (
                  <rect
                    key={k}
                    x={4 + c * cell}
                    y={4 + r * cell}
                    width={cell - 2}
                    height={cell - 2}
                    rx={2}
                    fill={onEdge ? "#e8e2c8" : "#0a5c36"}
                    fillOpacity={onEdge ? 1 : 0.78}
                    stroke={onEdge ? "#8a6d14" : "#06351f"}
                    strokeWidth={1.1}
                  />
                );
              })}
            </svg>
            <p className="mt-1 text-sm font-semibold text-ink">{g.label}</p>
          </div>
        );
      })}
    </div>
  );
}

/**
 * AP Calculus function graph: labelled Cartesian axes with explicit scales,
 * sampled or piecewise curves, dashed asymptotes and open/closed points.
 * Sample gaps (undefined values or pole jumps) break the curve rather than
 * drawing a false vertical line across an asymptote.
 */
function FunctionGraph({ spec }: { spec: AssessDiagramSpec }) {
  const W = 680; const H = 400; const L = 58; const R = 20; const T = 18; const B = 50;
  const pw = W - L - R; const ph = H - T - B;
  const xMin = spec.xMin ?? -6; const xMax = spec.xMax ?? 6;
  const yMin = spec.yMin ?? -5; const yMax = spec.yMax ?? 5;
  const sx = (x: number) => L + ((x - xMin) / (xMax - xMin || 1)) * pw;
  const sy = (y: number) => T + ph - ((y - yMin) / (yMax - yMin || 1)) * ph;
  const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
  const autoTicks = (min: number, max: number, count: number) => {
    const rough = (max - min) / count;
    const pow = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-6)));
    const step = (rough / pow <= 1 ? 1 : rough / pow <= 2 ? 2 : rough / pow <= 5 ? 5 : 10) * pow;
    const out: number[] = [];
    for (let v = Math.ceil(min / step) * step; v <= max + step * 1e-9 && out.length < 30; v += step) {
      out.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
    }
    return out;
  };
  const xs = spec.xticks?.length ? spec.xticks : autoTicks(xMin, xMax, 6);
  const ys = spec.yticks?.length ? spec.yticks : autoTicks(yMin, yMax, 5);

  const segmentsFor = (curve: FunctionGraphCurve): [number, number][][] => {
    if (curve.points?.length) {
      const out: [number, number][][] = [];
      let current: [number, number][] = [];
      for (const p of curve.points) {
        if (!Number.isFinite(p[0]) || !Number.isFinite(p[1])) {
          if (current.length) out.push(current);
          current = [];
        } else current.push(p);
      }
      if (current.length) out.push(current);
      return out;
    }
    if (!curve.expression) return [];
    const compiled = compileExpression(curve.expression);
    if (!compiled.ok) return [];
    const from = Math.max(xMin, curve.from ?? xMin);
    const to = Math.min(xMax, curve.to ?? xMax);
    if (!(to > from)) return [];
    const steps = 420;
    const out: [number, number][][] = [];
    let current: [number, number][] = [];
    let prevY: number | null = null;
    const yLimit = Math.max(Math.abs(yMin), Math.abs(yMax)) * 40 + 100;
    for (let i = 0; i <= steps; i += 1) {
      const x = from + ((to - from) * i) / steps;
      const y = evaluateSafe(compiled, x);
      const jump = prevY !== null && y !== null && Math.abs(y - prevY) > (yMax - yMin) * 1.8;
      if (y === null || Math.abs(y) > yLimit || jump) {
        if (current.length) out.push(current);
        current = [];
      } else {
        current.push([x, y]);
      }
      prevY = y;
    }
    if (current.length) out.push(current);
    return out;
  };

  const xAxisY = sy(Math.min(Math.max(0, yMin), yMax));
  const yAxisX = sx(Math.min(Math.max(0, xMin), xMax));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[340px]" role="img">
      {ys.map((v) => (
        <g key={`y${v}`}>
          <line x1={L} y1={sy(v)} x2={W - R} y2={sy(v)} stroke={v === 0 ? ink : grid} strokeWidth={v === 0 ? 1.5 : 1} />
          <text x={L - 7} y={sy(v) + 4} textAnchor="end" fontSize={12} fill={ink}>{fmt(v)}</text>
        </g>
      ))}
      {xs.map((v) => (
        <g key={`x${v}`}>
          <line x1={sx(v)} y1={T} x2={sx(v)} y2={T + ph} stroke={v === 0 ? ink : grid} strokeWidth={v === 0 ? 1.5 : 1} />
          <text x={sx(v)} y={T + ph + 19} textAnchor="middle" fontSize={12} fill={ink}>{fmt(v)}</text>
        </g>
      ))}
      <line x1={L} y1={xAxisY} x2={W - R} y2={xAxisY} stroke={ink} strokeWidth={1.8} />
      <line x1={yAxisX} y1={T} x2={yAxisX} y2={T + ph} stroke={ink} strokeWidth={1.8} />
      <text x={L + pw / 2} y={H - 6} textAnchor="middle" fontSize={13} fontWeight={600} fill={ink}>{spec.xLabel || "x"}</text>
      <text x={16} y={T + ph / 2} textAnchor="middle" fontSize={13} fontWeight={600} fill={ink} transform={`rotate(-90 16 ${T + ph / 2})`}>{spec.yLabel || "y"}</text>

      {(spec.asymptotes ?? []).map((a, i) => (
        <g key={`as${i}`}>
          {a.axis === "x"
            ? <line x1={sx(a.at)} y1={T} x2={sx(a.at)} y2={T + ph} stroke="#b45309" strokeWidth={1.8} strokeDasharray="7 5" />
            : <line x1={L} y1={sy(a.at)} x2={W - R} y2={sy(a.at)} stroke="#b45309" strokeWidth={1.8} strokeDasharray="7 5" />}
          {a.label ? (
            <text
              x={a.axis === "x" ? Math.min(sx(a.at) + 5, W - R - 40) : L + 6}
              y={a.axis === "x" ? T + 14 : Math.max(sy(a.at) - 6, T + 12)}
              fontSize={11.5} fontWeight={600} fill="#92400e"
            >{a.label}</text>
          ) : null}
        </g>
      ))}

      {(spec.curves ?? []).map((curve, i) => (
        <g key={`c${i}`}>
          {segmentsFor(curve).map((seg, s) => (
            <path
              key={s}
              d={seg.map((p, k) => `${k === 0 ? "M" : "L"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ")}
              fill="none"
              stroke={i % 2 === 0 ? accent : "#1d4ed8"}
              strokeWidth={2.6}
              strokeDasharray={curve.dashed ? "7 5" : undefined}
              strokeLinecap="round"
            />
          ))}
          {curve.label ? (
            <text x={L + 8 + i * 110} y={T + 16} fontSize={12} fontWeight={600} fill={i % 2 === 0 ? accent : "#1d4ed8"}>{curve.label}</text>
          ) : null}
        </g>
      ))}

      {(spec.functionPoints ?? []).map((p, i) => (
        <g key={`p${i}`}>
          <circle
            cx={sx(p.x)} cy={sy(p.y)} r={5.2}
            fill={p.open ? "#fff" : accent}
            stroke={accent} strokeWidth={2}
          />
          {p.label ? (
            <text x={sx(p.x) + 9} y={sy(p.y) - 8} fontSize={12} fontWeight={600} fill={ink}>{p.label}</text>
          ) : null}
        </g>
      ))}
    </svg>
  );
}

/** Shared axis renderer: box plot, cumulative curve, histogram, term graph. */
function Axes({ spec }: { spec: AssessDiagramSpec }) {
  const W = 660; const H = 380; const L = 58; const R = 14; const T = 12; const B = 46;
  const pw = W - L - R; const ph = H - T - B;
  let xMin = spec.xMin ?? 0; let xMax = spec.xMax ?? 10; const yMin = spec.yMin ?? 0; let yMax = spec.yMax ?? 10;
  if (spec.kind === "histogram" && spec.bars?.length) {
    xMin = spec.xMin ?? Math.min(...spec.bars.map((b) => b.from));
    xMax = spec.xMax ?? Math.max(...spec.bars.map((b) => b.to));
    yMax = spec.yMax ?? Math.ceil(Math.max(...spec.bars.map((b) => b.height)) * 1.15);
  }
  if ((spec.kind === "cumulative_curve" || spec.kind === "term_graph") && spec.points?.length) {
    xMax = spec.xMax ?? Math.max(...spec.points.map((p) => p[0]));
    yMax = spec.yMax ?? Math.max(...spec.points.map((p) => p[1]));
  }
  if (spec.kind === "box_plot" && spec.fiveNumber) {
    xMin = spec.xMin ?? Math.floor(spec.fiveNumber.min - (spec.fiveNumber.max - spec.fiveNumber.min) * 0.08);
    xMax = spec.xMax ?? Math.ceil(spec.fiveNumber.max + (spec.fiveNumber.max - spec.fiveNumber.min) * 0.08);
  }
  if (spec.kind === "box_plot" && spec.boxPlots?.length) {
    const lo = Math.min(...spec.boxPlots.map((b) => b.min)); const hi = Math.max(...spec.boxPlots.map((b) => b.max));
    xMin = spec.xMin ?? Math.floor(lo - (hi - lo) * 0.08);
    xMax = spec.xMax ?? Math.ceil(hi + (hi - lo) * 0.08);
    yMax = spec.boxPlots.length;
  }
  const sx = (x: number) => L + ((x - xMin) / (xMax - xMin || 1)) * pw;
  const sy = (y: number) => T + ph - ((y - yMin) / (yMax - yMin || 1)) * ph;
  const ticks = (min: number, max: number, count = 8) => {
    const step = (max - min) / count;
    const nice = Math.pow(10, Math.floor(Math.log10(step || 1)));
    const st = Math.max(nice, Math.round(step / nice) * nice) || 1;
    const out: number[] = [];
    for (let v = Math.ceil(min / st) * st; v <= max + 1e-9; v = Math.round((v + st) * 1e6) / 1e6) out.push(v);
    return out;
  };
  const fmt = (v: number) => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : String(Math.round(v * 100) / 100));
  const pts = spec.points ?? [];
  const path = pts.map((p, i) => `${i === 0 ? "M" : "L"}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(" ");
  const f = spec.fiveNumber;
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full min-w-[340px]" role="img">
      {/* A box plot's vertical axis carries no scale (the boxes sit in
          lanes), so y gridlines/tick numbers would be meaningless noise. */}
      {spec.kind !== "box_plot" && ticks(yMin, yMax, 6).map((v) => (
        <g key={`y${v}`}>
          <line x1={L} y1={sy(v)} x2={W - R} y2={sy(v)} stroke={grid} />
          <text x={L - 6} y={sy(v) + 4} textAnchor="end" fontSize={11.5} fill={ink}>{fmt(v)}</text>
        </g>
      ))}
      {ticks(xMin, xMax, 8).map((v) => (
        <g key={`x${v}`}>
          <line x1={sx(v)} y1={T} x2={sx(v)} y2={T + ph} stroke={grid} />
          <text x={sx(v)} y={T + ph + 18} textAnchor="middle" fontSize={11.5} fill={ink}>{fmt(v)}</text>
        </g>
      ))}
      <line x1={L} y1={T + ph} x2={W - R} y2={T + ph} stroke={ink} strokeWidth={1.6} />
      <line x1={L} y1={T} x2={L} y2={T + ph} stroke={ink} strokeWidth={1.6} />
      <text x={L + pw / 2} y={H - 4} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={ink}>{spec.xLabel}</text>
      <text x={15} y={T + ph / 2} textAnchor="middle" fontSize={12.5} fontWeight={600} fill={ink} transform={`rotate(-90 15 ${T + ph / 2})`}>{spec.yLabel}</text>

      {spec.kind === "histogram" && (spec.bars ?? []).map((b, i) => (
        <rect key={i} x={sx(b.from)} y={sy(b.height)} width={Math.max(1, sx(b.to) - sx(b.from))} height={sy(0) - sy(b.height)} fill="#0a5c36" fillOpacity={0.75} stroke="#06351f" strokeWidth={1} />
      ))}

      {(spec.kind === "cumulative_curve" || spec.kind === "term_graph") && (
        <g>
          {spec.joinPoints && pts.length > 1 && <path d={path} fill="none" stroke={accent} strokeWidth={2.4} />}
          {pts.map((p, i) => <circle key={i} cx={sx(p[0])} cy={sy(p[1])} r={spec.kind === "term_graph" ? 4.5 : 3.4} fill={gold} stroke="#8a6d14" strokeWidth={1.2} />)}
        </g>
      )}

      {spec.kind === "box_plot" && (spec.boxPlots ?? []).map((b, i) => {
        const cy = spec.boxPlots!.length - i - 0.5;
        return (
          <g key={`bp${i}`}>
            <line x1={sx(b.min)} y1={sy(cy)} x2={sx(b.max)} y2={sy(cy)} stroke={accent} strokeWidth={2.2} />
            <line x1={sx(b.min)} y1={sy(cy - 0.22)} x2={sx(b.min)} y2={sy(cy + 0.22)} stroke={accent} strokeWidth={2.2} />
            <line x1={sx(b.max)} y1={sy(cy - 0.22)} x2={sx(b.max)} y2={sy(cy + 0.22)} stroke={accent} strokeWidth={2.2} />
            <rect x={sx(b.q1)} y={sy(cy + 0.3)} width={Math.max(2, sx(b.q3) - sx(b.q1))} height={sy(cy - 0.3) - sy(cy + 0.3)} fill="#c9a227" fillOpacity={0.35} stroke={accent} strokeWidth={2} />
            <line x1={sx(b.median)} y1={sy(cy + 0.3)} x2={sx(b.median)} y2={sy(cy - 0.3)} stroke={accent} strokeWidth={2.6} />
            <text x={L + 4} y={sy(cy + 0.48)} fontSize={12} fontWeight={700} fill={ink}>{b.label}</text>
          </g>
        );
      })}

      {spec.kind === "box_plot" && f && (
        <g>
          <line x1={sx(f.min)} y1={sy(0.5)} x2={sx(f.max)} y2={sy(0.5)} stroke={accent} strokeWidth={2.2} />
          <line x1={sx(f.min)} y1={sy(0.28)} x2={sx(f.min)} y2={sy(0.72)} stroke={accent} strokeWidth={2.2} />
          <line x1={sx(f.max)} y1={sy(0.28)} x2={sx(f.max)} y2={sy(0.72)} stroke={accent} strokeWidth={2.2} />
          <rect x={sx(f.q1)} y={sy(0.78)} width={Math.max(2, sx(f.q3) - sx(f.q1))} height={sy(0.22) - sy(0.78)} fill="#c9a227" fillOpacity={0.35} stroke={accent} strokeWidth={2} />
          <line x1={sx(f.median)} y1={sy(0.78)} x2={sx(f.median)} y2={sy(0.22)} stroke={accent} strokeWidth={2.6} />
        </g>
      )}
    </svg>
  );
}
