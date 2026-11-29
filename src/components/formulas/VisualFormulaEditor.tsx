"use client";

import { useRef, useState } from "react";
import { MathField, type MathFieldHandle } from "@/components/editor/MathField";
import { MATH_CATEGORIES } from "@/components/editor/mathKeyboard";
import { renderLatex, validateLatex } from "@/lib/content";

/** A single equation editor. The saved value stays compatible with v1 sheets. */
export function VisualFormulaEditor({ initial, onApply, onCancel }: {
  initial: string;
  onApply: (latex: string) => void;
  onCancel: () => void;
}) {
  const field = useRef<MathFieldHandle | null>(null);
  const [value, setValue] = useState(initial);
  const [category, setCategory] = useState("fractions-roots");
  const [rows, setRows] = useState(2);
  const [columns, setColumns] = useState(2);
  const [error, setError] = useState("");
  const [source, setSource] = useState(initial);
  const current = MATH_CATEGORIES.find((item) => item.id === category) ?? MATH_CATEGORIES[0];

  function apply() {
    const latex = (field.current?.getValue() ?? value).trim();
    if (!latex) return setError("Enter a formula before applying it.");
    if (/\\placeholder(?:\[[^\]]*\])?\{[^}]*\}|\\placeholder\b/.test(latex)) return setError("Complete all empty slots before applying the formula.");
    if (latex.length > 300) return setError("Formulas must be 300 characters or fewer.");
    const validationError = validateLatex(latex);
    if (validationError) return setError(`Check the formula: ${validationError}`);
    onApply(latex);
  }

  function insertMatrix() {
    // MathLive accepts #? as an editable placeholder in insertion templates.
    const matrix = Array.from({ length: rows }, () => Array(columns).fill("#?").join(" & ")).join(" \\\\ ");
    field.current?.insert(`\\begin{pmatrix}${matrix}\\end{pmatrix}`);
  }

  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/20 bg-white p-3">
      <p className="text-sm font-semibold text-evergreen-950">Visual formula editor</p>
      <MathField initialValue={initial} onInput={(next) => { setValue(next); setError(""); }} onReady={(handle) => { field.current = handle; }} ariaLabel="Formula editor" />
      <p className="text-xs text-ink-soft">Choose a structure, then click or use arrow keys to fill its slots. You can edit existing expressions directly.</p>
      <div className="flex flex-wrap gap-1" role="group" aria-label="Formula symbol categories">
        {MATH_CATEGORIES.map((item) => <button type="button" key={item.id} aria-pressed={category === item.id} onClick={() => setCategory(item.id)} className={`rounded-full border px-2.5 py-1.5 text-xs font-semibold ${category === item.id ? "border-evergreen-700 bg-evergreen-700 text-white" : "border-evergreen-900/20 text-evergreen-900"}`}>{item.label}</button>)}
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={`${current.label} symbols`}>
        {current.keys.map((key) => <button type="button" key={`${key.t}-${key.i}`} title={key.t} aria-label={key.t} className="rce-kbd-btn" onMouseDown={(event) => event.preventDefault()} onClick={() => field.current?.insert(key.i)} dangerouslySetInnerHTML={{ __html: renderLatex(key.d, false) }} />)}
      </div>
      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>Matrix rows <input aria-label="Matrix rows" type="number" min={1} max={6} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className="ml-1 w-16 rounded border border-evergreen-900/20 p-1" /></label>
        <label>Columns <input aria-label="Matrix columns" type="number" min={1} max={6} value={columns} onChange={(e) => setColumns(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className="ml-1 w-16 rounded border border-evergreen-900/20 p-1" /></label>
        <button type="button" onClick={insertMatrix} className="rounded border border-evergreen-900/20 px-3 py-1.5">Insert matrix</button>
      </div>
      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-evergreen-800" onClick={(event) => { if (!(event.currentTarget.parentElement as HTMLDetailsElement | null)?.open) setSource(field.current?.getValue() ?? value); }}>Advanced: edit LaTeX source</summary>
        <textarea aria-label="Formula LaTeX source" value={source} onChange={(event) => setSource(event.target.value)} rows={3} className="mt-2 w-full rounded border border-evergreen-900/20 p-2 font-mono text-sm" />
        <button type="button" className="mt-1 rounded border border-evergreen-900/20 px-3 py-1.5" onClick={() => {
          const problem = validateLatex(source);
          if (problem || source.length > 300) { setError(problem ?? "Formulas must be 300 characters or fewer."); return; }
          field.current?.setValue(source, false);
          setValue(source);
          setError("");
        }}>Load source into visual editor</button>
        <p className="mt-1 text-xs text-ink-soft">Load the source first, then apply the formula above.</p>
      </details>
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" onClick={apply} className="rounded-lg bg-evergreen-700 px-3 py-2 text-sm font-semibold text-white">Apply formula</button>
        <button type="button" onClick={onCancel} className="rounded-lg border border-evergreen-900/20 px-3 py-2 text-sm">Cancel editing</button>
      </div>
    </div>
  );
}
