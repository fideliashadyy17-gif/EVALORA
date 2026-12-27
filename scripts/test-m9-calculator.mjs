/**
 * M9 precision and policy checks for the EVALORA scientific + graphing
 * calculator. Transpiles the real TypeScript modules (no `eval` on candidate
 * input anywhere in the product) and checks known mathematical results.
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import React from "react";
import TestRenderer, { act } from "react-test-renderer";
import ts from "typescript";

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const listeners = new Map();
const windowListeners = new Map();
const store = new Map();
globalThis.window = {
  innerWidth: 1280, innerHeight: 800,
  sessionStorage: {
    getItem: (k) => (store.has(k) ? store.get(k) : null),
    setItem: (k, v) => store.set(k, String(v)),
    removeItem: (k) => store.delete(k),
  },
  addEventListener(type, fn) {
    if (!windowListeners.has(type)) windowListeners.set(type, new Set());
    windowListeners.get(type).add(fn);
  },
  removeEventListener(type, fn) { windowListeners.get(type)?.delete(fn); },
  dispatchEvent(ev) { for (const fn of windowListeners.get(ev.type) ?? []) fn(ev); return true; },
};
globalThis.document = {
  addEventListener(type, fn) {
    if (!listeners.has(type)) listeners.set(type, new Set());
    listeners.get(type).add(fn);
  },
  removeEventListener(type, fn) { listeners.get(type)?.delete(fn); },
};

function loadVirtual(relPath, stubs = {}) {
  const file = path.resolve(`scripts/__virtual_m9_${path.basename(relPath, ".tsx")}.cjs`);
  const root = path.resolve("src");
  const js = ts.transpileModule(readFileSync(path.join(root, relPath), "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText;
  const originalLoad = Module._load;
  Module._load = function (request, parent) {
    if (parent?.filename === file) {
      if (request in stubs) return stubs[request];
      if (request.startsWith("@/")) {
        const target = path.join(root, `${request.slice(2)}.ts`);
        try { return loadVirtual(`${request.slice(2)}.ts`, stubs); } catch { /* fall through */ }
      }
      if (request.startsWith(".")) {
        const base = path.dirname(path.join(root, relPath));
        const candidate = path.resolve(base, `${request}.ts`);
        if (candidate.startsWith(root)) return loadVirtual(path.relative(root, candidate), stubs);
      }
    }
    return originalLoad.apply(this, arguments);
  };
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  try { mod._compile(js, file); } finally { Module._load = originalLoad; }
  return mod.exports;
}

const calc = loadVirtual("components/Calculator.tsx", {
  "@/lib/utils": { cn: (...args) => args.filter(Boolean).join(" ") },
  "./GraphingCalculator": { GraphingCalculator: () => null },
  "@/lib/graphingCalc": {
    normalizeGraphingFunctions: (v) => v ?? [],
    normalizeWindow: (v) => v ?? { xMin: -10, xMax: 10, yMin: -8, yMax: 8 }, GRAPHING_COLORS: ["#0a5c36"],
  },
});
const graph = loadVirtual("lib/graphingCalc.ts");
const policy = loadVirtual("lib/calculatorPolicy.ts");

let passed = 0;
let failed = 0;
function check(name, fn) {
  try { fn(); passed += 1; console.log(`  ✓ ${name}`); }
  catch (e) { failed += 1; console.log(`  ✗ ${name} — ${e.message}`); }
}
const close = (a, b, tol = 1e-6) => Math.abs(a - b) <= tol;
const evalDeg = (s, ans) => calc.evaluateExpression(s, ans, { angleMode: "deg" });
const evalRad = (s, ans) => calc.evaluateExpression(s, ans, { angleMode: "rad" });

console.log("Scientific calculator — known results");
check("operator precedence and brackets", () => {
  assert.equal(evalDeg("2+3*4"), 14);
  assert.equal(evalDeg("(2+3)*4"), 20);
  assert.equal(evalDeg("2^3^2"), 512);
  assert.equal(evalDeg("10-3-2"), 5);
});
check("fractions and signed numbers", () => {
  assert.ok(close(evalDeg("1/3 + 1/6"), 0.5));
  assert.ok(close(evalDeg("-3/4 + 1/8"), -0.625));
  assert.ok(close(evalDeg("(5/2)/(1/4)"), 10));
});
check("powers, roots, logarithms, exponentials", () => {
  assert.equal(evalDeg("2^-3"), 0.125);
  assert.equal(evalDeg("sqrt(81) + 2^3"), 17);
  assert.ok(close(evalDeg("cbrt(27)"), 3));
  assert.equal(evalDeg("log(1000)"), 3);
  assert.ok(close(evalDeg("ln(e)"), 1));
  assert.ok(close(evalDeg("exp(1)"), Math.E));
  assert.ok(close(evalDeg("log(100)"), 2));
});
check("trigonometry in degrees (direct and inverse)", () => {
  assert.ok(close(evalDeg("sin(30)"), 0.5, 1e-12));
  assert.ok(close(evalDeg("cos(60)"), 0.5, 1e-12));
  assert.ok(close(evalDeg("tan(45)"), 1, 1e-12));
  assert.ok(close(evalDeg("sin(90)"), 1, 1e-12));
  assert.ok(close(evalDeg("asin(0.5)"), 30, 1e-10));
  assert.ok(close(evalDeg("acos(0.5)"), 60, 1e-10));
  assert.ok(close(evalDeg("atan(1)"), 45, 1e-10));
});
check("trigonometry in radians (direct and inverse)", () => {
  assert.ok(close(evalRad("sin(pi/6)"), 0.5, 1e-12));
  assert.ok(close(evalRad("cos(pi)"), -1, 1e-12));
  assert.ok(close(evalRad("tan(pi/4)"), 1, 1e-12));
  assert.ok(close(evalRad("asin(0.5)"), Math.PI / 6, 1e-12));
});
check("hyperbolic functions, π, e, modulo", () => {
  assert.equal(evalDeg("sinh(0)"), 0);
  assert.equal(evalDeg("cosh(0)"), 1);
  assert.ok(close(evalDeg("2π"), 2 * Math.PI));
  assert.equal(evalDeg("10 mod 3"), 1);
  assert.equal(evalDeg("17 mod 5"), 2);
});
check("factorial, combinations and permutations", () => {
  assert.equal(evalDeg("factorial(5)"), 120);
  assert.equal(evalDeg("factorial(0)"), 1);
  assert.ok(Number.isNaN(evalDeg("factorial(-1)")));
  assert.ok(Number.isNaN(evalDeg("factorial(3.5)")));
  assert.equal(evalDeg("ncr(5,2)"), 10);
  assert.equal(evalDeg("npr(5,2)"), 20);
  assert.ok(Number.isNaN(evalDeg("ncr(4,5)")));
});
check("Ans and memory via the calculator component", () => {
  assert.equal(evalDeg("Ans + 2", 40), 42);
  const id = "m9-unit-ans-memory";
  let tree;
  act(() => { tree = TestRenderer.create(React.createElement(calc.CalculatorLauncher, { storageKey: id, kind: "scientific" })); });
  const byLabel = (label) => tree.root.findAll((n) => n.type === "button" && n.props["aria-label"] === label)[0];
  act(() => byLabel("Open the calculator").props.onClick());
  const input = tree.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Calculator expression")[0];
  act(() => input.props.onChange({ target: { value: "6*7" } }));
  act(() => byLabel("Equals").props.onClick());
  assert.ok(tree.root.findAll((n) => String(n.children.join("")).includes("42")).length > 0);
  act(() => byLabel("Memory add").props.onClick());
  act(() => byLabel("Clear").props.onClick());
  act(() => byLabel("Memory recall").props.onClick());
  const after = tree.root.findAll((n) => n.type === "input" && n.props["aria-label"] === "Calculator expression")[0];
  assert.equal(after.props.value, "42");
});
check("undefined / invalid inputs are reported, never executed", () => {
  assert.ok(Number.isNaN(evalDeg("sqrt(-1)")));
  assert.ok(Number.isNaN(evalDeg("asin(2)")));
  assert.ok(Number.isNaN(evalDeg("0/0")));
  assert.equal(calc.formatResult(1 / 0), "∞");
  assert.equal(calc.formatResult(NaN), "Error");
  assert.throws(() => evalDeg("alert(1)"));
  assert.throws(() => evalDeg("constructor"));
  assert.throws(() => evalDeg("2+"));
});

console.log("Graphing calculator — numerical precision (no CAS)");
const W = { xMin: -10, xMax: 10, yMin: -8, yMax: 8 };
check("numerical derivative at a point", () => {
  assert.ok(close(graph.numericalDerivative("x^2", 3), 6, 1e-8));
  assert.ok(close(graph.numericalDerivative("sin(x)", 0), 1, 1e-8));
  assert.ok(close(graph.numericalDerivative("exp(x)", 1), Math.E, 1e-7));
  assert.ok(close(graph.numericalDerivative("3x^3 - 2x + 1", 2), 34, 1e-7));
});
check("numerical definite integral", () => {
  assert.ok(close(graph.numericalIntegral("x^2", 0, 3), 9, 1e-8));
  assert.ok(close(graph.numericalIntegral("sin(x)", 0, Math.PI), 2, 1e-8));
  assert.ok(close(graph.numericalIntegral("2x", -1, 1), 0, 1e-8));
  assert.ok(close(graph.numericalIntegral("x^2", 3, 0), -9, 1e-8));
  assert.equal(graph.numericalIntegral("x^2", 2, 2), 0);
});
check("zeros of a function, including tangential zeros", () => {
  const z = graph.findZeros("x^2 - 4", W);
  assert.equal(z.length, 2);
  assert.ok(close(z[0], -2, 1e-6) && close(z[1], 2, 1e-6));
  const t = graph.findZeros("(x-1)^2", W);
  assert.equal(t.length, 1);
  assert.ok(close(t[0], 1, 1e-4));
});
check("intersections between functions", () => {
  const p = graph.findIntersections("x^2", "x + 2", W);
  assert.equal(p.length, 2);
  assert.ok(close(p[0].x, -1, 1e-6) && close(p[1].x, 2, 1e-6));
  const s = graph.findIntersections("sin(x)", "cos(x)", W);
  assert.ok(s.length >= 5);
  assert.ok(s.some((pt) => close(pt.x, Math.PI / 4, 1e-5)));
});
check("local maximum and minimum", () => {
  const max = graph.findExtrema("-x^2 + 4", W);
  assert.ok(max.some((e) => e.kind === "maximum" && close(e.x, 0, 1e-4) && close(e.y, 4, 1e-8)));
  const min = graph.findExtrema("x^2 - 4", W);
  assert.ok(min.some((e) => e.kind === "minimum" && close(e.x, 0, 1e-4) && close(e.y, -4, 1e-8)));
});
check("table of values and point coordinates", () => {
  const rows = graph.valueTable(["x^2", "2x + 1"], { xMin: -1, xMax: 1, yMin: -5, yMax: 5 }, 3);
  assert.equal(rows.length, 3);
  assert.ok(close(rows[0].values[0], 1) && close(rows[1].values[0], 0) && close(rows[2].values[0], 1));
  assert.ok(close(rows[1].values[1], 1) && close(rows[2].values[1], 3));
  assert.ok(close(graph.evalAt("x^2 - 1", 3), 8));
});
check("undefined / non-finite calculus results", () => {
  assert.equal(graph.numericalDerivative("sqrt(x)", -1), null);
  assert.equal(graph.numericalDerivative("ln(x)", -1), null);
  assert.equal(graph.numericalIntegral("1/x", 0, 1), null);
  assert.equal(graph.numericalDerivative("unknown_fn(x)", 1), null);
  assert.equal(graph.numericalIntegral("2^", 0, 1), null);
  assert.equal(graph.evalAt("1/0", 1), null);
  assert.ok(graph.expressionError("1/0") !== null || graph.evalAt("1/0", 1) === null);
});

console.log("Examination calculator policy — additive and backward compatible");
check("legacy examinations keep their exact setting", () => {
  assert.equal(policy.resolveExamCalculator({ calculator: true }).kind, "scientific");
  assert.equal(policy.resolveExamCalculator({ calculator: true, calculator_mode: "basic" }).kind, "basic");
  assert.equal(policy.resolveExamCalculator({ calculator: false }).kind, "none");
  assert.equal(policy.resolveExamCalculator({}).kind, "none");
  assert.equal(policy.resolveExamCalculator({ calculator: true, calculator_angle_mode: "rad" }).angleMode, "rad");
});
check("M9 kind wins and keeps legacy keys in sync", () => {
  assert.equal(policy.resolveExamCalculator({ calculator: false, calculator_kind: "graphing" }).kind, "graphing");
  assert.equal(policy.resolveExamCalculator({ calculator: true, calculator_kind: "none" }).kind, "none");
  const patch = policy.calculatorSettingsPatch("graphing", "rad");
  assert.equal(patch.calculator, true);
  assert.equal(patch.calculator_kind, "graphing");
  assert.equal(patch.calculator_mode, "scientific");
  assert.equal(patch.calculator_angle_mode, "rad");
  assert.equal(policy.parseCalculatorFormValue("graphing", false), "none");
  assert.equal(policy.parseCalculatorFormValue("invalid", true), "none");
  assert.equal(policy.parseCalculatorFormValue("graphing", true), "graphing");
});
check("graphing launcher renders graphing tools without changing existing modes", () => {
  let tree;
  act(() => { tree = TestRenderer.create(React.createElement(calc.CalculatorLauncher, { storageKey: "m9-unit-graph-launcher", kind: "graphing" })); });
  assert.ok(tree.root.findAll((n) => String(n.children.join("")).includes("Graphing calculator")).length > 0);
  act(() => tree.root.findAll((n) => n.type === "button" && n.props["aria-label"] === "Open the calculator")[0].props.onClick());
  assert.equal(tree.root.findAll((n) => n.props["data-testid"] === "graphing-calculator").length, 0); // stub in this suite
  let scientificTree;
  act(() => { scientificTree = TestRenderer.create(React.createElement(calc.CalculatorLauncher, { storageKey: "m9-unit-sci-launcher", kind: "scientific" })); });
  assert.ok(scientificTree.root.findAll((n) => String(n.children.join("")).includes("Graphing calculator")).length === 0);
  act(() => { tree.unmount(); scientificTree.unmount(); });
});

console.log(`\n${passed} M9 precision checks passed${failed ? `, ${failed} failed` : ""}.`);
if (failed) process.exit(1);
