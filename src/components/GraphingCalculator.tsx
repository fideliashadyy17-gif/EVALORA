"use client";

/**
 * M9 — EVALORA graphing calculator (numerical only, no CAS).
 *
 * A compact, self-contained function plotter and numerical calculus workspace
 * designed for examinations: multiple functions of x, adjustable window,
 * point coordinates on the curve, zeros, intersections, extrema, table of
 * values, numerical derivative at a point and numerical definite integral.
 * Uses the safe `mathExpr` compiler — never `eval` or `new Function`.
 */
import { useCallback, useMemo, useRef, useState } from "react";
import {
  MAX_FUNCTIONS,
  GRAPHING_COLORS,
  evalAt,
  expressionError,
  findExtrema,
  findIntersections,
  findZeros,
  numericalDerivative,
  numericalIntegral,
  roundForDisplay,
  sampleFunction,
  valueTable,
  type CalcWindow,
  type GraphingFunction,
} from "@/lib/graphingCalc";
import type { AngleMode } from "./Calculator";

type ToolTab = "graph" | "zeros" | "intersections" | "extrema" | "table" | "derivative" | "integral";

const TABS: { id: ToolTab; label: string }[] = [
  { id: "graph", label: "Graph" },
  { id: "zeros", label: "Zeros" },
  { id: "intersections", label: "Intersections" },
  { id: "extrema", label: "Max / Min" },
  { id: "table", label: "Table" },
  { id: "derivative", label: "Derivative" },
  { id: "integral", label: "Integral" },
];

const VIEW = { width: 600, height: 320, left: 44, right: 14, top: 14, bottom: 34 } as const;
const PLOT_W = VIEW.width - VIEW.left - VIEW.right;
const PLOT_H = VIEW.height - VIEW.top - VIEW.bottom;

function fmt(value: number | null | undefined, digits = 6): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return "undefined";
  const rounded = roundForDisplay(value, digits);
  if (Math.abs(rounded) >= 1e9 || (rounded !== 0 && Math.abs(rounded) < 1e-6)) return rounded.toExponential(4);
  return String(rounded);
}

function axisStep(span: number): number {
  const rough = span / 8;
  const power = 10 ** Math.floor(Math.log10(Math.max(rough, 1e-9)));
  const norm = rough / power;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * power;
}

function ticks(min: number, max: number): number[] {
  const step = axisStep(max - min);
  const values: number[] = [];
  const first = Math.ceil(min / step) * step;
  for (let v = first; v <= max + step * 1e-9 && values.length < 40; v += step) {
    values.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  }
  return values;
}

function toSvgPath(points: { x: number; y: number }[], win: CalcWindow): string {
  return points.map((p, i) => {
    const px = VIEW.left + ((p.x - win.xMin) / (win.xMax - win.xMin)) * PLOT_W;
    const py = VIEW.top + (1 - (p.y - win.yMin) / (win.yMax - win.yMin)) * PLOT_H;
    return `${i === 0 ? "M" : "L"} ${px.toFixed(2)} ${py.toFixed(2)}`;
  }).join(" ");
}

function newFunction(index: number): GraphingFunction {
  return {
    id: `f${Date.now().toString(36)}${index}`,
    expression: "",
    color: GRAPHING_COLORS[index % GRAPHING_COLORS.length],
    visible: true,
  };
}

export function GraphingCalculator({
  functions = [],
  onChange,
  angleMode = "deg",
}: {
  functions?: GraphingFunction[];
  onChange?: (functions: GraphingFunction[]) => void;
  angleMode?: AngleMode;
}) {
  const [win, setWin] = useState<CalcWindow>({ xMin: -10, xMax: 10, yMin: -8, yMax: 8 });
  const [winDraft, setWinDraft] = useState({ xMin: "-10", xMax: "10", yMin: "-8", yMax: "8" });
  const [tab, setTab] = useState<ToolTab>("graph");
  const [pointX, setPointX] = useState("2");
  const [lower, setLower] = useState("0");
  const [upper, setUpper] = useState("3");
  const [rowCount, setRowCount] = useState("9");
  const [selectedFn, setSelectedFn] = useState(0);
  const [cursor, setCursor] = useState<{ x: number; y: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const fns = functions;
  const active = fns[Math.min(selectedFn, Math.max(0, fns.length - 1))] ?? null;
  const update = useCallback((next: GraphingFunction[]) => onChange?.(next), [onChange]);

  const addFunction = () => {
    if (fns.length >= MAX_FUNCTIONS) return;
    update([...fns, newFunction(fns.length)]);
    setSelectedFn(fns.length);
  };
  const removeFunction = (index: number) => {
    update(fns.filter((_, i) => i !== index));
    setSelectedFn((v) => Math.max(0, Math.min(v, fns.length - 2)));
  };
  const patchFunction = (index: number, patch: Partial<GraphingFunction>) => {
    update(fns.map((fn, i) => (i === index ? { ...fn, ...patch } : fn)));
  };

  const curves = useMemo(() => fns.map((fn) => sampleFunction(fn, win)), [fns, win]);
  const expressions = useMemo(() => fns.map((fn) => fn.expression), [fns]);

  const zoom = (factor: number) => {
    const cx = (win.xMin + win.xMax) / 2;
    const cy = (win.yMin + win.yMax) / 2;
    const hw = Math.max(0.05, ((win.xMax - win.xMin) / 2) * factor);
    const hh = Math.max(0.05, ((win.yMax - win.yMin) / 2) * factor);
    const next = { xMin: cx - hw, xMax: cx + hw, yMin: cy - hh, yMax: cy + hh };
    setWin(next);
    setWinDraft({ xMin: String(roundForDisplay(next.xMin, 4)), xMax: String(roundForDisplay(next.xMax, 4)),
      yMin: String(roundForDisplay(next.yMin, 4)), yMax: String(roundForDisplay(next.yMax, 4)) });
    setCursor(null);
  };
  const pan = (dx: number, dy: number) => {
    const sx = (win.xMax - win.xMin) * dx;
    const sy = (win.yMax - win.yMin) * dy;
    const next = { xMin: win.xMin + sx, xMax: win.xMax + sx, yMin: win.yMin - sy, yMax: win.yMax - sy };
    setWin(next);
    setWinDraft({ xMin: String(roundForDisplay(next.xMin, 4)), xMax: String(roundForDisplay(next.xMax, 4)),
      yMin: String(roundForDisplay(next.yMin, 4)), yMax: String(roundForDisplay(next.yMax, 4)) });
    setCursor(null);
  };
  const applyWindow = () => {
    const parsed = {
      xMin: Number(winDraft.xMin), xMax: Number(winDraft.xMax),
      yMin: Number(winDraft.yMin), yMax: Number(winDraft.yMax),
    };
    if (Object.values(parsed).some((n) => !Number.isFinite(n)) || parsed.xMax <= parsed.xMin || parsed.yMax <= parsed.yMin) return;
    setWin(parsed);
    setCursor(null);
  };
  const resetWindow = () => {
    const next = { xMin: -10, xMax: 10, yMin: -8, yMax: 8 };
    setWin(next);
    setWinDraft({ xMin: "-10", xMax: "10", yMin: "-8", yMax: "8" });
    setCursor(null);
  };

  const onGraphPointer = (event: React.PointerEvent<SVGSVGElement>) => {
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * VIEW.width;
    const py = ((event.clientY - rect.top) / rect.height) * VIEW.height;
    if (px < VIEW.left || px > VIEW.width - VIEW.right || py < VIEW.top || py > VIEW.height - VIEW.bottom) {
      setCursor(null);
      return;
    }
    const x = win.xMin + ((px - VIEW.left) / PLOT_W) * (win.xMax - win.xMin);
    const y = win.yMax - ((py - VIEW.top) / PLOT_H) * (win.yMax - win.yMin);
    const nearest = fns.length
      ? fns.reduce((best, fn) => {
          const fy = evalAt(fn.expression, x);
          if (fy === null) return best;
          const dist = Math.abs(fy - y);
          return !best || dist < best.dist ? { fn, y: fy, dist } : best;
        }, null as { fn: GraphingFunction; y: number; dist: number } | null)
      : null;
    // Show the curve's coordinates when the pointer is near a plotted curve,
    // otherwise show the pointer's own coordinates.
    const threshold = (win.yMax - win.yMin) * 0.08;
    setCursor(nearest && nearest.dist <= threshold
      ? { x, y: nearest.y }
      : { x, y });
  };

  const xTicks = ticks(win.xMin, win.xMax);
  const yTicks = ticks(win.yMin, win.yMax);
  const xAxisY = VIEW.top + (1 - (0 - win.yMin) / (win.yMax - win.yMin)) * PLOT_H;
  const yAxisX = VIEW.left + ((0 - win.xMin) / (win.xMax - win.xMin)) * PLOT_W;

  const rows = useMemo(() => valueTable(expressions, win, Math.max(2, Math.min(21, Number(rowCount) || 9))), [expressions, win, rowCount]);
  const xPoint = Number(pointX);
  const a = Number(lower);
  const b = Number(upper);
  const hasPoint = Number.isFinite(xPoint);
  const hasBounds = Number.isFinite(a) && Number.isFinite(b);
  const expr = active?.expression ?? "";
  const exprError = active ? expressionError(active.expression) : null;
  const derivativeVal = hasPoint ? numericalDerivative(expr, xPoint) : null;
  const integralVal = hasBounds ? numericalIntegral(expr, a, b) : null;
  const zeros = active ? findZeros(active.expression, win) : [];
  const extrema = active ? findExtrema(active.expression, win) : [];
  const intersections = useMemo(() => {
    const pairs: { a: GraphingFunction; b: GraphingFunction; points: { x: number; y: number }[] }[] = [];
    for (let i = 0; i < fns.length; i += 1) {
      for (let j = i + 1; j < fns.length; j += 1) {
        const points = findIntersections(fns[i].expression, fns[j].expression, win);
        if (points.length) pairs.push({ a: fns[i], b: fns[j], points });
      }
    }
    return pairs;
  }, [fns, win]);

  const field = "w-full rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-xs font-mono text-evergreen-950 outline-none focus:border-evergreen-600";

  return (
    <section className="px-3 pb-3" aria-label="Graphing calculator" data-testid="graphing-calculator">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-1">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-evergreen-800">
          Functions &amp; calculus <span className="font-normal normal-case text-evergreen-700">(numerical, no CAS)</span>
        </p>
        <span className="text-[10px] text-evergreen-700">Graph x in radians · keypad {angleMode.toUpperCase()}</span>
      </div>

      {/* Function list */}
      <div className="space-y-1.5">
        {fns.map((fn, i) => (
          <div key={fn.id} className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={fn.visible}
              onChange={(e) => patchFunction(i, { visible: e.target.checked })}
              aria-label={`Show function ${i + 1}`}
              className="h-3.5 w-3.5 accent-evergreen-700"
            />
            <span className="h-3 w-3 shrink-0 rounded-full" style={{ background: fn.color }} aria-hidden />
            <input
              value={fn.expression}
              onFocus={() => setSelectedFn(i)}
              onChange={(e) => patchFunction(i, { expression: e.target.value })}
              aria-label={`Function ${i + 1} of x`}
              placeholder={`f${i + 1}(x) = ...  e.g. x^2 - 2`}
              className={field}
            />
            <button type="button" onClick={() => removeFunction(i)} aria-label={`Remove function ${i + 1}`}
              className="rounded px-1.5 py-0.5 text-xs text-evergreen-700 hover:bg-evergreen-50">✕</button>
          </div>
        ))}
        {fns.length === 0 ? (
          <p className="rounded-md border border-dashed border-evergreen-900/15 px-2 py-2 text-[11px] text-evergreen-700">
            Add a function of x to draw it and run calculus tools. Example: <span className="font-mono">x^2 - 4</span>
          </p>
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" onClick={addFunction} disabled={fns.length >= MAX_FUNCTIONS}
            aria-label="Add function" data-testid="graphing-add-function"
            className="rounded-md border border-evergreen-900/15 bg-evergreen-50 px-2 py-1 text-[11px] font-semibold text-evergreen-900 hover:bg-evergreen-100 disabled:opacity-40">
            + Function
          </button>
          {fns.map((fn, i) => (
            <button key={fn.id} type="button" onClick={() => setSelectedFn(i)}
              className={`rounded-md px-2 py-1 text-[11px] font-semibold ${selectedFn === i ? "bg-evergreen-700 text-white" : "border border-evergreen-900/15 bg-white text-evergreen-800"}`}
              aria-pressed={selectedFn === i}>
              f{i + 1}
            </button>
          ))}
        </div>
        {curves.filter((c) => c.error).map((c) => (
          <p key={c.id} role="alert" className="text-[10px] text-red-700">Function error: {c.error}</p>
        ))}
      </div>

      {/* Tool tabs */}
      <div className="mt-2 flex flex-wrap gap-1" role="tablist" aria-label="Graphing calculator tools">
        {TABS.map((t) => (
          <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`rounded-md px-2 py-1 text-[10px] font-semibold ${tab === t.id ? "bg-evergreen-700 text-white" : "border border-evergreen-900/15 bg-cream text-evergreen-800 hover:bg-evergreen-50"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* Window controls */}
      <div className="mt-2 flex flex-wrap items-end gap-1.5 rounded-lg bg-cream/70 p-2">
        {(["xMin", "xMax", "yMin", "yMax"] as const).map((key) => (
          <label key={key} className="text-[10px] font-semibold text-evergreen-800">
            {key}
            <input value={winDraft[key]} onChange={(e) => setWinDraft((d) => ({ ...d, [key]: e.target.value }))}
              aria-label={key} className={`mt-0.5 block w-16 ${field}`} />
          </label>
        ))}
        <button type="button" onClick={applyWindow} aria-label="Apply window"
          className="rounded-md bg-evergreen-700 px-2 py-1 text-[11px] font-semibold text-white hover:bg-evergreen-800">Apply</button>
        <button type="button" onClick={() => zoom(0.7)} aria-label="Zoom in" className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800">+</button>
        <button type="button" onClick={() => zoom(1.4)} aria-label="Zoom out" className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800">−</button>
        <button type="button" onClick={() => pan(-0.15, 0)} aria-label="Pan left" className="rounded-md border border-evergreen-900/15 bg-white px-1.5 py-1 text-[11px] text-evergreen-800">←</button>
        <button type="button" onClick={() => pan(0.15, 0)} aria-label="Pan right" className="rounded-md border border-evergreen-900/15 bg-white px-1.5 py-1 text-[11px] text-evergreen-800">→</button>
        <button type="button" onClick={() => pan(0, 0.15)} aria-label="Pan up" className="rounded-md border border-evergreen-900/15 bg-white px-1.5 py-1 text-[11px] text-evergreen-800">↑</button>
        <button type="button" onClick={() => pan(0, -0.15)} aria-label="Pan down" className="rounded-md border border-evergreen-900/15 bg-white px-1.5 py-1 text-[11px] text-evergreen-800">↓</button>
        <button type="button" onClick={resetWindow} aria-label="Reset window"
          className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800">Reset</button>
      </div>

      {/* Plot */}
      <div className="mt-2 overflow-hidden rounded-lg border border-evergreen-900/15 bg-white">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${VIEW.width} ${VIEW.height}`}
          className="block w-full touch-none select-none"
          role="img"
          aria-label="Graph of the entered functions"
          data-testid="graphing-plot"
          onPointerMove={onGraphPointer}
          onPointerLeave={() => setCursor(null)}
        >
          <rect x={VIEW.left} y={VIEW.top} width={PLOT_W} height={PLOT_H} fill="#fff" />
          {xTicks.map((t) => {
            const px = VIEW.left + ((t - win.xMin) / (win.xMax - win.xMin)) * PLOT_W;
            return <line key={`x-${t}`} x1={px} x2={px} y1={VIEW.top} y2={VIEW.top + PLOT_H} stroke="#e5e7eb" strokeWidth="1" />;
          })}
          {yTicks.map((t) => {
            const py = VIEW.top + (1 - (t - win.yMin) / (win.yMax - win.yMin)) * PLOT_H;
            return <line key={`y-${t}`} x1={VIEW.left} x2={VIEW.left + PLOT_W} y1={py} y2={py} stroke="#e5e7eb" strokeWidth="1" />;
          })}
          {yAxisX >= VIEW.left && yAxisX <= VIEW.left + PLOT_W && (
            <line x1={yAxisX} x2={yAxisX} y1={VIEW.top} y2={VIEW.top + PLOT_H} stroke="#334155" strokeWidth="1.4" />
          )}
          {xAxisY >= VIEW.top && xAxisY <= VIEW.top + PLOT_H && (
            <line x1={VIEW.left} x2={VIEW.left + PLOT_W} y1={xAxisY} y2={xAxisY} stroke="#334155" strokeWidth="1.4" />
          )}
          {xTicks.map((t) => {
            const px = VIEW.left + ((t - win.xMin) / (win.xMax - win.xMin)) * PLOT_W;
            return <text key={`xl-${t}`} x={px} y={VIEW.height - 10} textAnchor="middle" fontSize="9" fill="#475569">{fmt(t, 3)}</text>;
          })}
          {yTicks.map((t) => {
            const py = VIEW.top + (1 - (t - win.yMin) / (win.yMax - win.yMin)) * PLOT_H;
            return <text key={`yl-${t}`} x={VIEW.left - 4} y={py + 3} textAnchor="end" fontSize="9" fill="#475569">{fmt(t, 3)}</text>;
          })}
          {curves.flatMap((curve) => curve.segments.map((segment, s) => (
            <path key={`${curve.id}-${s}`} d={toSvgPath(segment, win)} fill="none" stroke={curve.color}
              strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          )))}
          {cursor ? (() => {
            const px = VIEW.left + ((cursor.x - win.xMin) / (win.xMax - win.xMin)) * PLOT_W;
            const py = VIEW.top + (1 - (cursor.y - win.yMin) / (win.yMax - win.yMin)) * PLOT_H;
            return (
              <>
                <circle cx={px} cy={py} r="4" fill="#0a5c36" stroke="#fff" strokeWidth="1.5" />
                <text x={Math.min(px + 8, VIEW.width - 130)} y={Math.max(py - 8, VIEW.top + 12)}
                  fontSize="10" fontFamily="monospace" fill="#0a5c36">
                  ({fmt(cursor.x, 4)}, {fmt(cursor.y, 4)})
                </text>
              </>
            );
          })() : null}
        </svg>
      </div>
      <p className="mt-1 min-h-[16px] text-[10px] font-mono text-evergreen-800" aria-live="polite" data-testid="graphing-coordinates">
        {cursor ? `Point: (${fmt(cursor.x, 4)}, ${fmt(cursor.y, 4)})` : "Move over the graph to read coordinates."}
      </p>

      {/* Calculus tool panels */}
      <div className="mt-2 rounded-lg border border-evergreen-900/10 bg-cream/50 p-2 text-[11px] text-evergreen-950">
        {tab === "graph" ? (
          <p className="text-evergreen-800">
            Use <span className="font-mono">x</span> as the variable: <span className="font-mono">x^2-4</span>,{" "}
            <span className="font-mono">sin(x)</span>, <span className="font-mono">ln(x)</span>,{" "}
            <span className="font-mono">exp(x)</span>, <span className="font-mono">sqrt(x)</span>.
            Traces and calculus results are numerical approximations.
          </p>
        ) : null}

        {tab === "zeros" ? (
          <div>
            <p className="mb-1 font-semibold">Zeros of {active ? `f${selectedFn + 1}(x) = ${expr}` : "the selected function"} in the window</p>
            {exprError ? <p role="alert" className="text-red-700">{exprError}</p> : zeros.length ? (
              <ul className="space-y-0.5 font-mono" data-testid="graphing-zeros">
                {zeros.map((z, i) => <li key={i}>x = {fmt(z)}</li>)}
              </ul>
            ) : <p className="text-evergreen-700">No zero found in the current window.</p>}
          </div>
        ) : null}

        {tab === "intersections" ? (
          <div>
            <p className="mb-1 font-semibold">Intersections between functions in the window</p>
            {intersections.length ? (
              <ul className="space-y-1 font-mono" data-testid="graphing-intersections">
                {intersections.map((pair, i) => (
                  <li key={i}>
                    <span className="font-sans text-evergreen-700">f{pair.a === fns[0] ? 1 : fns.indexOf(pair.a) + 1} ∩ f{fns.indexOf(pair.b) + 1}:</span>{" "}
                    {pair.points.map((p) => `(${fmt(p.x)}, ${fmt(p.y)})`).join(", ")}
                  </li>
                ))}
              </ul>
            ) : <p className="text-evergreen-700">Add at least two functions to find intersections.</p>}
          </div>
        ) : null}

        {tab === "extrema" ? (
          <div>
            <p className="mb-1 font-semibold">Local maxima and minima of {active ? `f${selectedFn + 1}` : "the selected function"}</p>
            {exprError ? <p role="alert" className="text-red-700">{exprError}</p> : extrema.length ? (
              <ul className="space-y-0.5 font-mono" data-testid="graphing-extrema">
                {extrema.map((e, i) => (
                  <li key={i}>{e.kind === "maximum" ? "Maximum" : "Minimum"}: ({fmt(e.x)}, {fmt(e.y)})</li>
                ))}
              </ul>
            ) : <p className="text-evergreen-700">No local extremum detected in the window (check the window or endpoints).</p>}
          </div>
        ) : null}

        {tab === "table" ? (
          <div>
            <div className="mb-1 flex items-center gap-2">
              <span className="font-semibold">Table of values</span>
              <label className="text-evergreen-700">Rows
                <input value={rowCount} onChange={(e) => setRowCount(e.target.value)} aria-label="Number of table rows"
                  className={`ml-1 w-12 ${field}`} />
              </label>
            </div>
            <div className="max-h-40 overflow-auto rounded border border-evergreen-900/10 bg-white">
              <table className="w-full text-left font-mono text-[10px]" data-testid="graphing-table">
                <thead className="bg-evergreen-50 text-evergreen-900">
                  <tr><th className="px-2 py-1">x</th>{fns.map((fn, i) => <th key={fn.id} className="px-2 py-1">f{i + 1} = {fn.expression || "—"}</th>)}</tr>
                </thead>
                <tbody>
                  {rows.map((row, i) => (
                    <tr key={i} className="border-t border-evergreen-900/10">
                      <td className="px-2 py-0.5">{fmt(row.x, 4)}</td>
                      {row.values.map((v, j) => <td key={j} className="px-2 py-0.5">{fmt(v, 5)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}

        {tab === "derivative" ? (
          <div className="space-y-1">
            <p className="font-semibold">Numerical derivative of {active ? `f${selectedFn}(x)` : "the selected function"} at a point</p>
            <label className="flex items-center gap-2">x =
              <input value={pointX} onChange={(e) => setPointX(e.target.value)} aria-label="Derivative at x" className={`w-24 ${field}`} />
            </label>
            <p className="font-mono" data-testid="graphing-derivative">
              {exprError ? exprError : active ? `f'(${pointX || "?"}) ≈ ${fmt(derivativeVal)}` : "Add a function first."}
            </p>
          </div>
        ) : null}

        {tab === "integral" ? (
          <div className="space-y-1">
            <p className="font-semibold">Numerical definite integral of {active ? `f${selectedFn}(x)` : "the selected function"}</p>
            <div className="flex flex-wrap items-center gap-2">
              <label className="flex items-center gap-1">from <input value={lower} onChange={(e) => setLower(e.target.value)} aria-label="Integral lower bound" className={`w-20 ${field}`} /></label>
              <label className="flex items-center gap-1">to <input value={upper} onChange={(e) => setUpper(e.target.value)} aria-label="Integral upper bound" className={`w-20 ${field}`} /></label>
            </div>
            <p className="font-mono" data-testid="graphing-integral">
              {exprError ? exprError : active ? `∫[${lower || "?"}, ${upper || "?"}] f(x) dx ≈ ${fmt(integralVal)}` : "Add a function first."}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}
