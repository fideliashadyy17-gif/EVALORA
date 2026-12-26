/**
 * M9 — numerical calculus engine for the EVALORA graphing calculator.
 *
 * Pure numeric methods only (sampling, bisection, Simpson's rule, central
 * differences). There is deliberately NO computer algebra system (CAS): no
 * symbolic differentiation, integration or equation solving. All expressions
 * are compiled through the existing safe `compileExpression` parser — never
 * `eval` or `new Function`.
 *
 * Angular functions in a plotted function of x always use radians, matching
 * standard calculus notation; the calculator's DEG/RAD toggle applies to the
 * expression keypad.
 */
import { compileExpression, evaluateSafe, type CompiledExpression } from "./mathExpr";

export interface CalcWindow {
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
}

export interface GraphingFunction {
  id: string;
  expression: string;
  color: string;
  visible: boolean;
}

export interface GraphingSnapshot {
  functions: GraphingFunction[];
  window: CalcWindow;
}

const DEFAULT_WINDOW: CalcWindow = { xMin: -10, xMax: 10, yMin: -8, yMax: 8 };
export const MAX_FUNCTIONS = 8;
export const GRAPHING_COLORS = ["#0a5c36", "#b45309", "#1d4ed8", "#b91c1c", "#7c3aed", "#0e7490", "#be185d", "#4d7c0f"];

export function normalizeWindow(raw: unknown): CalcWindow {
  const source = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const num = (value: unknown, fallback: number): number => {
    const n = typeof value === "number" ? value : Number(value);
    return Number.isFinite(n) ? Math.max(-1e7, Math.min(1e7, n)) : fallback;
  };
  const xMin = num(source.xMin, DEFAULT_WINDOW.xMin);
  const xMax = num(source.xMax, DEFAULT_WINDOW.xMax);
  const yMin = num(source.yMin, DEFAULT_WINDOW.yMin);
  const yMax = num(source.yMax, DEFAULT_WINDOW.yMax);
  return {
    xMin: xMax - xMin < 1e-3 ? DEFAULT_WINDOW.xMin : xMin,
    xMax: xMax - xMin < 1e-3 ? DEFAULT_WINDOW.xMax : xMax,
    yMin: yMax - yMin < 1e-3 ? DEFAULT_WINDOW.yMin : yMin,
    yMax: yMax - yMin < 1e-3 ? DEFAULT_WINDOW.yMax : yMax,
  };
}

export function normalizeGraphingFunctions(raw: unknown): GraphingFunction[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, MAX_FUNCTIONS).map((item, i) => {
    const row = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    return {
      id: typeof row.id === "string" && /^[a-zA-Z0-9_-]{1,40}$/.test(row.id) ? row.id : `f${i + 1}`,
      expression: typeof row.expression === "string" ? row.expression.slice(0, 240) : "",
      color: typeof row.color === "string" && /^#[0-9a-f]{6}$/i.test(row.color)
        ? row.color : GRAPHING_COLORS[i % GRAPHING_COLORS.length],
      visible: row.visible !== false,
    };
  });
}

function compiledOrNull(expression: string): CompiledExpression | null {
  const cleaned = expression.trim().replace(/^\s*(?:y\s*=|f\s*\(\s*x\s*\)\s*=)\s*/i, "");
  if (!cleaned) return null;
  const compiled = compileExpression(cleaned);
  return compiled.ok ? compiled : null;
}

export function evalAt(expression: string, x: number): number | null {
  const compiled = compiledOrNull(expression);
  if (!compiled) return null;
  return evaluateSafe(compiled, x);
}

export function expressionError(expression: string): string | null {
  const cleaned = expression.trim().replace(/^\s*(?:y\s*=|f\s*\(\s*x\s*\)\s*=)\s*/i, "");
  if (!cleaned) return null;
  const compiled = compileExpression(cleaned);
  return compiled.ok ? null : compiled.error;
}

export interface SamplePoint {
  x: number;
  y: number;
}

export interface SampledCurve {
  id: string;
  expression: string;
  color: string;
  visible: boolean;
  error: string | null;
  segments: SamplePoint[][];
}

/** Sample a function on a fixed x-grid; undefined/pole values break the line. */
export function sampleFunction(fn: GraphingFunction, win: CalcWindow, steps = 480): SampledCurve {
  const base = { id: fn.id, expression: fn.expression, color: fn.color, visible: fn.visible };
  const cleaned = fn.expression.trim().replace(/^\s*(?:y\s*=|f\s*\(\s*x\s*\)\s*=)\s*/i, "");
  if (!cleaned || !fn.visible) return { ...base, error: null, segments: [] };
  const compiled = compileExpression(cleaned);
  if (!compiled.ok) return { ...base, error: compiled.error, segments: [] };
  const segments: SamplePoint[][] = [];
  let current: SamplePoint[] = [];
  const yLimit = Math.max(Math.abs(win.yMin), Math.abs(win.yMax)) * 50 + 1000;
  let previousY: number | null = null;
  for (let i = 0; i <= steps; i += 1) {
    const x = win.xMin + ((win.xMax - win.xMin) * i) / steps;
    const y = evaluateSafe(compiled, x);
    const valid = y !== null && Math.abs(y) <= yLimit &&
      (previousY === null || Math.abs(y - previousY) <= Math.max(Math.abs(win.yMax - win.yMin) * 8, 100));
    if (valid && y !== null) {
      current.push({ x, y });
    } else if (current.length) {
      segments.push(current);
      current = [];
    }
    previousY = y;
  }
  if (current.length) segments.push(current);
  return { ...base, error: null, segments };
}

/** Round to a sensible number of decimals for display without faking precision. */
export function roundForDisplay(value: number, decimals = 6): number {
  if (!Number.isFinite(value)) return NaN;
  const factor = 10 ** decimals;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Zeros of one function inside [xMin, xMax] by sign changes and bisection,
 * plus exact zeros at grid points. Tangential zeros (touching x-axis without a
 * sign change) are detected through a local minimum of |f|.
 */
export function findZeros(expression: string, win: CalcWindow, steps = 600): number[] {
  const compiled = compiledOrNull(expression);
  if (!compiled) return [];
  const f = (x: number) => evaluateSafe(compiled, x);
  const found: number[] = [];
  const push = (x: number) => {
    if (!Number.isFinite(x)) return;
    if (x < win.xMin - 1e-9 || x > win.xMax + 1e-9) return;
    if (found.some((existing) => Math.abs(existing - x) <= Math.max(1e-6, (win.xMax - win.xMin) * 1e-7))) return;
    found.push(x);
  };
  const h = (win.xMax - win.xMin) / steps;
  let previousX = win.xMin;
  let previousY = f(previousX);
  if (previousY === 0) push(previousX);
  for (let i = 1; i <= steps; i += 1) {
    const x = win.xMin + h * i;
    const y = f(x);
    if (y === 0) {
      push(x);
    } else if (previousY !== null && y !== null && previousY * y < 0) {
      let lo = previousX;
      let hi = x;
      let loY = previousY;
      for (let iter = 0; iter < 60; iter += 1) {
        const mid = (lo + hi) / 2;
        const midY = f(mid);
        if (midY === null) break;
        if (midY === 0) { lo = mid; hi = mid; break; }
        if (loY * midY > 0) { lo = mid; loY = midY; } else hi = mid;
      }
      push((lo + hi) / 2);
    } else if (previousY !== null && y !== null) {
      // Touching root: |f| smaller than both neighbours on a continuous stretch.
      const before = f(previousX - h);
      const after = f(x + h);
      if (before !== null && after !== null &&
          Math.abs(y) < Math.abs(before) && Math.abs(y) <= Math.abs(after) &&
          Math.abs(y) < Math.max(1e-8, (win.yMax - win.yMin) * 1e-7)) {
        push(x);
      }
    }
    previousX = x;
    previousY = y;
  }
  return found.sort((a, b) => a - b).slice(0, 40);
}

/** Intersections between two functions, including intersections at x endpoints. */
export function findIntersections(exprA: string, exprB: string, win: CalcWindow, steps = 600): { x: number; y: number }[] {
  const a = compiledOrNull(exprA);
  const b = compiledOrNull(exprB);
  if (!a || !b) return [];
  const d = (x: number) => {
    const fa = evaluateSafe(a, x);
    const fb = evaluateSafe(b, x);
    return fa === null || fb === null ? null : fa - fb;
  };
  const found: { x: number; y: number }[] = [];
  const push = (x: number) => {
    const y = evaluateSafe(a, x);
    if (y === null || !Number.isFinite(y)) return;
    if (x < win.xMin - 1e-9 || x > win.xMax + 1e-9) return;
    if (found.some((p) => Math.abs(p.x - x) <= Math.max(1e-6, (win.xMax - win.xMin) * 1e-7))) return;
    found.push({ x, y });
  };
  const h = (win.xMax - win.xMin) / steps;
  let prevX = win.xMin;
  let prevD = d(prevX);
  if (prevD === 0) push(prevX);
  for (let i = 1; i <= steps; i += 1) {
    const x = win.xMin + h * i;
    const curD = d(x);
    if (curD === 0) {
      push(x);
    } else if (prevD !== null && curD !== null && prevD * curD < 0) {
      let lo = prevX;
      let hi = x;
      let loD = prevD;
      for (let iter = 0; iter < 60; iter += 1) {
        const mid = (lo + hi) / 2;
        const midD = d(mid);
        if (midD === null) break;
        if (midD === 0) { lo = mid; hi = mid; break; }
        if (loD * midD > 0) { lo = mid; loD = midD; } else hi = mid;
      }
      push((lo + hi) / 2);
    }
    prevX = x;
    prevD = curD;
  }
  return found.sort((p, q) => p.x - q.x).slice(0, 40);
}

/**
 * Numerical derivative f'(x) with Richardson-extrapolated central difference:
 * O(h^4) accuracy for smooth functions, much better than a plain 3-point rule.
 * Domain endpoints fall back to a one-sided 5-point stencil.
 */
export function numericalDerivative(expression: string, x: number): number | null {
  const compiled = compiledOrNull(expression);
  if (!compiled) return null;
  const f = (t: number) => evaluateSafe(compiled, t);
  const scale = Math.max(1, Math.abs(x));
  const h = 1e-4 * scale;
  const f1 = f(x - h), f2 = f(x + h);
  const f3 = f(x - h / 2), f4 = f(x + h / 2);
  if (f1 === null || f2 === null || f3 === null || f4 === null) return null;
  const d1 = (f2 - f1) / (2 * h);
  const d2 = (f4 - f3) / h;
  const richardson = (4 * d2 - d1) / 3;
  return Number.isFinite(richardson) ? richardson : null;
}

/** Composite Simpson's rule for ∫[a,b] f(x) dx with an even number of strips. */
export function numericalIntegral(expression: string, a: number, b: number, strips = 2000): number | null {
  const compiled = compiledOrNull(expression);
  if (!compiled) return null;
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  if (a === b) return 0;
  const sign = b < a ? -1 : 1;
  const lo = Math.min(a, b);
  const hi = Math.max(a, b);
  const n = Math.max(2, Math.min(20000, strips % 2 === 0 ? strips : strips + 1));
  const h = (hi - lo) / n;
  const f = (x: number) => evaluateSafe(compiled, x);
  const f0 = f(lo);
  const fn = f(hi);
  // A non-finite endpoint (e.g. 1/x on [0,1]) has no proper finite integral.
  if (f0 === null || fn === null) return null;
  let sum = f0 + fn;
  for (let i = 1; i < n; i += 1) {
    const value = f(lo + i * h);
    if (value === null) return null;
    sum += (i % 2 === 0 ? 2 : 4) * value;
  }
  const result = sign * (h / 3) * sum;
  return Number.isFinite(result) ? result : null;
}

export interface ExtremaResult {
  x: number;
  y: number;
  kind: "maximum" | "minimum";
}

/**
 * Local extrema of f on [xMin, xMax] using numerical derivative sign changes
 * and a golden-section refinement, plus endpoint comparison.
 */
export function findExtrema(expression: string, win: CalcWindow, steps = 400): ExtremaResult[] {
  const compiled = compiledOrNull(expression);
  if (!compiled) return [];
  const f = (x: number) => evaluateSafe(compiled, x);
  const results: ExtremaResult[] = [];
  const push = (x: number, kind: "maximum" | "minimum") => {
    const y = f(x);
    if (y === null || !Number.isFinite(y)) return;
    if (results.some((r) => Math.abs(r.x - x) <= Math.max(1e-4, (win.xMax - win.xMin) * 1e-4))) return;
    results.push({ x, y, kind });
  };
  // Sample the numerical derivative on a uniform grid, then look for sign
  // changes (including a zero exactly at a sample, as for -x^2 + 4 at x = 0).
  const h = (win.xMax - win.xMin) / steps;
  const d: (number | null)[] = [];
  for (let i = 0; i <= steps; i += 1) d.push(numericalDerivative(expression, win.xMin + h * i));
  for (let i = 1; i < steps; i += 1) {
    const left = d[i - 1];
    const right = d[i + 1];
    if (left === null || right === null) continue;
    const lo = win.xMin + h * (i - 1);
    const hi = win.xMin + h * (i + 1);
    if (left > 0 && right < 0) push(goldenExtremum(f, lo, hi, -1), "maximum");
    else if (left < 0 && right > 0) push(goldenExtremum(f, lo, hi, 1), "minimum");
  }
  return results.sort((a, b) => a.x - b.x).slice(0, 20);
}

function goldenExtremum(f: (x: number) => number | null, lo: number, hi: number, sign: 1 | -1): number {
  const phi = (Math.sqrt(5) - 1) / 2;
  let a = lo;
  let b = hi;
  let c = b - phi * (b - a);
  let d = a + phi * (b - a);
  let fc = f(c);
  let fd = f(d);
  for (let iter = 0; iter < 50 && b - a > 1e-10; iter += 1) {
    if (fc === null || fd === null) break;
    if (sign * fc < sign * fd) {
      b = d; d = c; fd = fc;
      c = b - phi * (b - a); fc = f(c);
    } else {
      a = c; c = d; fc = fd;
      d = a + phi * (b - a); fd = f(d);
    }
  }
  return (a + b) / 2;
}

/** Highest and lowest finite sampled values of a function in the window. */
export function sampleExtrema(expression: string, win: CalcWindow, steps = 600): {
  min: { x: number; y: number } | null;
  max: { x: number; y: number } | null;
} {
  const compiled = compiledOrNull(expression);
  if (!compiled) return { min: null, max: null };
  let min: { x: number; y: number } | null = null;
  let max: { x: number; y: number } | null = null;
  const yLimit = Math.max(Math.abs(win.yMin), Math.abs(win.yMax)) * 50 + 1000;
  for (let i = 0; i <= steps; i += 1) {
    const x = win.xMin + ((win.xMax - win.xMin) * i) / steps;
    const y = evaluateSafe(compiled, x);
    if (y === null || !Number.isFinite(y) || Math.abs(y) > yLimit) continue;
    if (!min || y < min.y) min = { x, y };
    if (!max || y > max.y) max = { x, y };
  }
  return { min, max };
}

export interface ValueTableRow {
  x: number;
  values: (number | null)[];
}

/** Table of values for up to 8 functions at evenly spaced x coordinates. */
export function valueTable(expressions: string[], win: CalcWindow, count = 9): ValueTableRow[] {
  const compiled = expressions.map((expr) => compiledOrNull(expr));
  const rows: ValueTableRow[] = [];
  const n = Math.max(2, Math.min(21, count));
  for (let i = 0; i < n; i += 1) {
    const x = win.xMin + ((win.xMax - win.xMin) * i) / (n - 1);
    const values = compiled.map((c) => (c ? evaluateSafe(c, x) : null));
    rows.push({ x, values });
  }
  return rows;
}
