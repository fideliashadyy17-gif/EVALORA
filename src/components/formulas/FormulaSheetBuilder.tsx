"use client";

/**
 * The always-visible visual formula keyboard for the exam's Formula Sheet.
 *
 * This is the same structured keypad the mathematics editor uses, presented as
 * the primary authoring surface rather than behind an "add formula" toggle:
 * teachers click structures (fraction, root, integral, matrix, …), watch a
 * live preview, and append the formula to the sheet. No LaTeX is required —
 * the source view stays as an advanced fallback only.
 */

import { useEffect, useRef, useState } from "react";
import { MathField, type MathFieldHandle } from "@/components/editor/MathField";
import { MATH_CATEGORIES } from "@/components/editor/mathKeyboard";
import { renderLatex, validateLatex } from "@/lib/content";
import { cn } from "@/lib/utils";

export function FormulaSheetBuilder({
  initialLatex,
  mode,
  groupOptions,
  targetGroup,
  onTargetGroupChange,
  groupFull,
  onSubmit,
  onCancel,
}: {
  /** Seeded value for edit mode; empty for add mode. */
  initialLatex: string;
  mode: "add" | "edit";
  groupOptions: { id: number; label: string }[];
  targetGroup: number;
  onTargetGroupChange: (next: number) => void;
  /** True when the target group already holds 12 formulas. */
  groupFull: boolean;
  onSubmit: (latex: string) => void;
  onCancel?: () => void;
}) {
  const field = useRef<MathFieldHandle | null>(null);
  const [resetKey, setResetKey] = useState(0);
  /** False until the MathLive field fires onReady — buttons must never lie. */
  const [ready, setReady] = useState(false);
  const [value, setValue] = useState(initialLatex);
  const [category, setCategory] = useState("fractions-roots");
  const [rows, setRows] = useState(2);
  const [columns, setColumns] = useState(2);
  const [error, setError] = useState("");
  const [source, setSource] = useState(initialLatex);
  const current = MATH_CATEGORIES.find((item) => item.id === category) ?? MATH_CATEGORIES[0];

  useEffect(() => {
    setValue(initialLatex);
    setSource(initialLatex);
  }, [initialLatex, resetKey]);

  function apply() {
    const latex = (field.current?.getValue() ?? value).trim();
    if (!latex) return setError("Enter a formula first — click a structure above to begin.");
    if (/\\placeholder(?:\[[^\]]*\])?\{[^}]*\}|\\placeholder\b/.test(latex)) return setError("Complete all empty slots before applying the formula.");
    if (latex.length > 300) return setError("Formulas must be 300 characters or fewer.");
    const validationError = validateLatex(latex);
    if (validationError) return setError(`Check the formula: ${validationError}`);
    onSubmit(latex);
    if (mode === "add") {
      setResetKey((key) => key + 1);
      field.current?.setValue("", false);
      setValue("");
      setSource("");
    }
    setError("");
  }

  function insertMatrix() {
    const matrix = Array.from({ length: rows }, () => Array(columns).fill("#?").join(" & ")).join(" \\\\ ");
    field.current?.insert(`\\begin{pmatrix}${matrix}\\end{pmatrix}`);
  }

  const preview = (field.current?.getValue() ?? value).trim();

  return (
    <section className="space-y-3 rounded-xl border border-evergreen-900/20 bg-white p-4 shadow-sm" aria-label="Visual formula builder" data-testid="formula-sheet-builder">
      <div className="flex flex-wrap items-center gap-2 border-b border-evergreen-900/10 pb-3">
        <h3 className="text-sm font-semibold text-evergreen-950">
          {mode === "edit" ? "Editing a sheet formula" : "Visual formula builder"}
        </h3>
        <span className="text-xs text-ink-soft">Click structures and symbols — slots are filled visually, never typed as LaTeX.</span>
        {mode === "edit" && (
          <span className="ml-auto rounded-full bg-gold-100 px-2.5 py-1 text-[11px] font-semibold text-gold-900">Editing</span>
        )}
      </div>

      <MathField
        key={resetKey}
        initialValue={initialLatex}
        onInput={(next) => { setValue(next); setError(""); }}
        onReady={(handle) => { field.current = handle; setReady(true); }}
        ariaLabel="Formula being built"
      />

      {/* Live preview of whatever is in the field right now. */}
      <div className="rounded-lg border border-evergreen-900/10 bg-cream/50 px-3 py-2" aria-live="polite">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Live preview</p>
        <div
          className="rich-math-block min-h-8 overflow-x-auto text-evergreen-950"
          dangerouslySetInnerHTML={{ __html: preview ? renderLatex(preview, true) : "<span class='text-sm text-ink-soft'>Your formula appears here as you build it…</span>" }}
        />
      </div>

      {/* The permanent clickable keyboard — always visible. */}
      <div role="tablist" aria-label="Formula symbol categories" className="scroll-slim flex flex-wrap gap-1 overflow-x-auto">
        {MATH_CATEGORIES.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={category === item.id}
            onClick={() => setCategory(item.id)}
            className={cn(
              "whitespace-nowrap rounded-full border px-2.5 py-1.5 text-xs font-semibold",
              category === item.id ? "border-evergreen-700 bg-evergreen-700 text-white" : "border-evergreen-900/20 text-evergreen-900 hover:bg-evergreen-50",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap gap-1.5" aria-label={`${current.label} symbols`}>
        {current.keys.map((key) => (
          <button
            key={`${key.t}-${key.i}`}
            type="button"
            aria-label={key.t}
            className="rce-kbd-btn disabled:cursor-not-allowed disabled:opacity-40"
            disabled={!ready}
            title={ready ? key.t : "Loading the mathematics editor…"}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => field.current?.insert(key.i)}
            dangerouslySetInnerHTML={{ __html: renderLatex(key.d, false) }}
          />
        ))}
      </div>

      <div className="flex flex-wrap items-end gap-2 text-sm">
        <label>Matrix rows{" "}
          <input aria-label="Matrix rows" type="number" min={1} max={6} value={rows} onChange={(e) => setRows(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className="ml-1 w-16 rounded border border-evergreen-900/20 p-1" />
        </label>
        <label>Columns{" "}
          <input aria-label="Matrix columns" type="number" min={1} max={6} value={columns} onChange={(e) => setColumns(Math.max(1, Math.min(6, Number(e.target.value) || 1)))} className="ml-1 w-16 rounded border border-evergreen-900/20 p-1" />
        </label>
        <button type="button" onClick={insertMatrix} disabled={!ready} className="rounded border border-evergreen-900/20 px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40">Insert matrix</button>
        <button type="button" className="rounded border border-evergreen-900/20 px-3 py-1.5" onClick={() => { field.current?.setValue("", false); setValue(""); setError(""); }}>Clear</button>
      </div>

      <details className="text-sm">
        <summary className="cursor-pointer font-medium text-evergreen-800" onClick={(event) => { if (!(event.currentTarget.parentElement as HTMLDetailsElement | null)?.open) setSource(field.current?.getValue() ?? value); }}>Advanced: edit LaTeX source</summary>
        <textarea aria-label="Formula LaTeX source" value={source} onChange={(event) => setSource(event.target.value)} rows={3} spellCheck={false} className="mt-2 w-full rounded border border-evergreen-900/20 p-2 font-mono text-sm" />
        <button type="button" className="mt-1 rounded border border-evergreen-900/20 px-3 py-1.5" onClick={() => {
          const problem = validateLatex(source);
          if (problem || source.length > 300) { setError(problem ?? "Formulas must be 300 characters or fewer."); return; }
          field.current?.setValue(source, false);
          setValue(source);
          setError("");
        }}>Load source into visual editor</button>
        <p className="mt-1 text-xs text-ink-soft">Source editing is optional — everything on the sheet can be built with the buttons above.</p>
      </details>

      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}

      <div className="flex flex-wrap items-center gap-2">
        {mode === "add" ? (
          <>
            <label className="flex items-center gap-2 text-sm font-medium text-evergreen-900">
              Add to
              <select
                aria-label="Group to add the formula to"
                value={targetGroup}
                onChange={(e) => onTargetGroupChange(Number(e.target.value))}
                className="h-10 rounded-lg border border-evergreen-900/55 bg-white px-2 text-sm"
              >
                {groupOptions.length === 0 && <option value={0}>Group 1</option>}
                {groupOptions.map((option) => <option key={option.id} value={option.id}>{option.label || `Group ${option.id + 1}`}</option>)}
              </select>
            </label>
            <button type="button" onClick={apply} disabled={groupFull} className="rounded-lg bg-evergreen-700 px-4 py-2 text-sm font-semibold text-white hover:bg-evergreen-800 disabled:cursor-not-allowed disabled:opacity-50">
              Add formula to sheet
            </button>
            {groupFull && <span className="text-xs text-amber-800">That group already holds 12 formulas — remove one or choose another group.</span>}
          </>
        ) : (
          <>
            <button type="button" onClick={apply} className="rounded-lg bg-evergreen-700 px-4 py-2 text-sm font-semibold text-white hover:bg-evergreen-800">Update formula</button>
            <button type="button" onClick={onCancel} className="rounded-lg border border-evergreen-900/20 px-4 py-2 text-sm">Cancel editing</button>
          </>
        )}
      </div>
    </section>
  );
}
