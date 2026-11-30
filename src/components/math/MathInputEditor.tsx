"use client";

/**
 * Visual mathematics editor — the shared authoring surface.
 *
 * Design notes (why it looks the way it does):
 *
 *  - The formula is a DOCUMENT of slots, not a string. A fraction is a real
 *    fraction with a numerator box and a denominator box; the caret walk goes
 *    numerator → denominator, then out. Nothing is inserted "at the end of the
 *    text", which was the original complaint: typing after inserting `\frac{}{}`
 *    put the cursor in the wrong place and the author had to repair braces.
 *  - No LaTeX is visible by default. The source view exists for advanced users
 *    and for reading formulas saved before this editor existed, and it is a
 *    panel — not a mode the author has to pass through.
 *  - The keypad is two-level (group → category → keys) and wrapped, never
 *    horizontally scrolled. With 165 keys in 12 categories a single row would
 *    be exactly the "hunt for the button" problem the screenshots show.
 *  - Everything is rendered from `MathNode[]` through KaTeX, so what the author
 *    sees while editing is what a candidate, a printed paper and the PDF get.
 */

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { renderLatex, validateLatex } from "@/lib/content";
import {
  collectSlots,
  emptySlotCount,
  mathInputProblems,
  removeNodeAt,
  setSlotValue,
  toLatex,
  type MathNode,
} from "@/lib/mathInput";
import { latexToNodes } from "@/lib/mathReopen";
import { MATH_PALETTE, MATH_PALETTE_GROUPS, paletteCategory, type PaletteEntry } from "@/lib/mathPalette";

export interface MathInputEditorProps {
  /** Structured document. */
  value: MathNode[];
  onChange: (next: MathNode[]) => void;
  /**
   * Structure ids (see mathPalette) to feature at the top. The question editor
   * shows fraction/power/root; the formula sheet features structures teachers
   * print.
   */
  suggested?: string[];
  /** Character cap for the serialised LaTeX (the library schema uses 300). */
  maxLatex?: number;
  /** Rows of the live preview. Display equations get more room. */
  previewSize?: "sm" | "md";
  /** Compact = smaller key faces and no hint line (inline option editors). */
  density?: "comfortable" | "compact";
  /** Hide the LaTeX source panel entirely (candidate-facing surfaces). */
  allowSourceView?: boolean;
  /** Optional label for accessibility. */
  ariaLabel?: string;
  /** Called with the structured document whenever it changes. */
  onProblemsChange?: (problems: string[]) => void;
}

export function MathInputEditor({
  value,
  onChange,
  suggested = ["frac", "power", "sqrt", "paren", "pi", "int"],
  maxLatex = 300,
  previewSize = "md",
  density = "comfortable",
  allowSourceView = true,
  ariaLabel = "Mathematical formula",
  onProblemsChange,
}: MathInputEditorProps) {
  const [group, setGroup] = useState<string>(MATH_PALETTE_GROUPS[0].id);
  const [category, setCategory] = useState<string>(MATH_PALETTE_GROUPS[0].categories[0]);
  const [showSource, setShowSource] = useState(false);
  const [sourceDraft, setSourceDraft] = useState<string>("");
  const [sourceError, setSourceError] = useState<string | null>(null);
  const [activeSlotId, setActiveSlotId] = useState<string | null>(null);
  const slotRefs = useRef(new Map<string, HTMLInputElement>());
  const uid = useId();

  const latex = useMemo(() => toLatex(value), [value]);
  const problems = useMemo(() => mathInputProblems(value, { maxLatex }), [value, maxLatex]);
  const empty = useMemo(() => emptySlotCount(value), [value]);
  const slots = useMemo(() => collectSlots(value), [value]);

  useEffect(() => {
    onProblemsChange?.(problems);
    // Keyed on the problems themselves, not on `onProblemsChange`: hosts pass a
    // stable setter, and depending on its identity would loop.
  }, [problems]); // eslint-disable-line react-hooks/exhaustive-deps

  // Advanced users can type LaTeX directly. The panel is one-way until saved:
  // a syntactically invalid source never replaces the visual document.
  useEffect(() => {
    if (showSource) setSourceDraft(latex);
  }, [showSource]); // eslint-disable-line react-hooks/exhaustive-deps

  const applySource = useCallback(() => {
    const error = validateLatex(sourceDraft);
    if (error) {
      setSourceError(error);
      return;
    }
    setSourceError(null);
    onChange(latexToNodes(sourceDraft));
  }, [sourceDraft, onChange]);

  const insert = useCallback(
    (entry: PaletteEntry) => {
      const added = entry.build();
      const next = [...value, ...added];
      onChange(next);
      // Put the caret in the first slot the author can actually type in, so a
      // click on "Fraction" leaves the cursor in the numerator, not at the end.
      const freshSlots = added.flatMap((node) =>
        node.kind === "template" ? node.parts.filter((part) => part.kind === "slot") : node.kind === "slot" ? [node] : [],
      );
      const first = freshSlots.find((part) => part.kind === "slot" && !part.value);
      if (first && first.kind === "slot") {
        setActiveSlotId(first.id);
        requestAnimationFrame(() => slotRefs.current.get(first.id)?.focus());
      }
    },
    [value, onChange],
  );

  const updateSlot = useCallback(
    (id: string, nextValue: string) => {
      onChange(setSlotValue(value, id, nextValue));
    },
    [value, onChange],
  );

  /** Tab / Enter walks the slots in reading order. */
  const focusNextSlot = useCallback(
    (currentId: string, direction: 1 | -1 = 1) => {
      const index = slots.findIndex((ref) => ref.id === currentId);
      if (index < 0) return;
      for (let step = index + direction; step >= 0 && step < slots.length; step += direction) {
        const candidate = slotRefs.current.get(slots[step].id);
        if (candidate) {
          candidate.focus();
          candidate.select();
          return;
        }
      }
    },
    [slots],
  );

  const currentGroup = MATH_PALETTE_GROUPS.find((entry) => entry.id === group) ?? MATH_PALETTE_GROUPS[0];
  const currentCategory = paletteCategory(category) ?? MATH_PALETTE[0];
  const suggestedEntries = suggested
    .map((id) => MATH_PALETTE.flatMap((c) => c.entries).find((entry) => entry.id === id))
    .filter((entry): entry is PaletteEntry => Boolean(entry));

  const compact = density === "compact";
  const keyFace = compact ? "h-8 min-w-8 text-[13px]" : "h-10 min-w-10 text-[15px]";

  return (
    <div className="math-input" data-testid="math-input-editor" aria-label={ariaLabel}>
      {/* ── Suggested structures: the six keys a teacher uses most ───────── */}
      {suggestedEntries.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-b border-evergreen-900/10 bg-cream/50 px-3 py-2">
          <span className="mr-1 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Common</span>
          {suggestedEntries.map((entry) => (
            <button
              key={`sug-${entry.id}`}
              type="button"
              className="inline-flex h-9 min-w-9 items-center justify-center rounded-md border border-evergreen-900/20 bg-white px-1.5 text-evergreen-950 hover:border-evergreen-600 hover:bg-evergreen-50"
              title={entry.title}
              aria-label={`Insert ${entry.title}`}
              onClick={() => insert(entry)}
              dangerouslySetInnerHTML={{ __html: renderLatex(entry.face, false) }}
            />
          ))}
          <span className="ml-auto text-[11px] text-ink-soft" aria-live="polite">
            {empty > 0
              ? `${empty} slot${empty === 1 ? "" : "s"} to fill`
              : value.length
                ? "All slots filled"
                : "Nothing yet"}
          </span>
        </div>
      )}

      {/* ── The editable formula ─────────────────────────────────────────── */}
      <div
        className={`math-canvas ${compact ? "px-2.5 py-2" : "px-3 py-3"}`}
        role="group"
        aria-label={`${ariaLabel} — editable structures`}
        data-testid="math-canvas"
      >
        {value.length === 0 && (
          <p className="py-2 text-sm text-ink-soft">
            Click a key below, or a common structure above, to start building the formula.
          </p>
        )}
        <div className="flex flex-wrap items-center gap-y-2">
          {value.map((node, index) => (
            <EditableNode
              key={`${index}-${node.kind === "literal" ? node.text : node.id}`}
              node={node}
              compact={compact}
              activeSlotId={activeSlotId}
              registerSlot={(id, el) => {
                if (el) slotRefs.current.set(id, el);
                else slotRefs.current.delete(id);
              }}
              onSlotFocus={setActiveSlotId}
              onSlotChange={updateSlot}
              onSlotKeyDown={(id, event) => {
                if (event.key === "Tab" || event.key === "Enter") {
                  event.preventDefault();
                  focusNextSlot(id, event.shiftKey ? -1 : 1);
                }
              }}
              onRemove={() => onChange(removeNodeAt(value, index))}
            />
          ))}
        </div>
      </div>

      {/* ── Live rendered preview: exactly what candidates/PDFs get ──────── */}
      <div
        className={`border-t border-evergreen-900/10 bg-white ${compact ? "px-3 py-1.5" : "px-3 py-2.5"}`}
        aria-live="polite"
        data-testid="math-preview"
      >
        <p className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-ink-soft">Preview</p>
        <div
          className={`rich-math-block overflow-x-auto text-evergreen-950 ${previewSize === "sm" ? "min-h-8 text-base" : "min-h-11 text-lg"}`}
          data-latex={latex}
          dangerouslySetInnerHTML={{
            __html: latex
              ? renderLatex(latex, true)
              : "<span class='text-sm text-ink-soft'>Your formula appears here as you build it.</span>",
          }}
        />
      </div>

      {/* ── Problems: stated, never silent ───────────────────────────────── */}
      {problems.length > 0 && value.length > 0 && (
        <p className="border-t border-amber-200 bg-amber-50 px-3 py-1.5 text-[12px] text-amber-900" data-testid="math-problems">
          {problems.join(" ")}
        </p>
      )}

      {/* ── Keypad: group → category → keys, wrapped ─────────────────────── */}
      <div className="border-t border-evergreen-900/10 bg-cream/60 px-3 py-2">
        <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Formula groups">
          {MATH_PALETTE_GROUPS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              role="tab"
              aria-selected={group === entry.id}
              onClick={() => {
                setGroup(entry.id);
                setCategory(entry.categories[0]);
              }}
              className={`rounded-md px-2.5 py-1 text-[12px] font-semibold ${
                group === entry.id
                  ? "bg-evergreen-900 text-white"
                  : "bg-white text-evergreen-900 ring-1 ring-inset ring-evergreen-900/15 hover:bg-evergreen-50"
              }`}
            >
              {entry.label}
            </button>
          ))}
        </div>
        <div className="mt-1.5 flex flex-wrap gap-1" role="tablist" aria-label="Formula categories">
          {currentGroup.categories.map((id) => {
            const cat = paletteCategory(id);
            if (!cat) return null;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={category === id}
                onClick={() => setCategory(id)}
                className={`rounded-full px-2.5 py-1 text-[11.5px] font-semibold ${
                  category === id
                    ? "bg-evergreen-700 text-white"
                    : "bg-white text-evergreen-900 ring-1 ring-inset ring-evergreen-900/15 hover:bg-evergreen-50"
                }`}
              >
                {cat.label}
              </button>
            );
          })}
        </div>
        <div
          className="mt-2 flex flex-wrap gap-1"
          role="group"
          aria-label={`${currentCategory.label} keys`}
          data-testid={`math-keys-${currentCategory.id}`}
        >
          {currentCategory.entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className={`inline-flex ${keyFace} items-center justify-center rounded-md border border-evergreen-900/20 bg-white px-1.5 text-evergreen-950 hover:border-evergreen-600 hover:bg-evergreen-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-evergreen-700`}
              title={entry.title}
              aria-label={entry.title}
              data-math-key={entry.id}
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => insert(entry)}
              dangerouslySetInnerHTML={{ __html: renderLatex(entry.face, false) }}
            />
          ))}
        </div>
        {!compact && <p className="mt-1.5 text-[11px] leading-snug text-ink-soft">{currentCategory.hint}</p>}
      </div>

      {/* ── Source view: advanced users only, never required ─────────────── */}
      {allowSourceView && (
        <div className="border-t border-evergreen-900/10 px-3 py-1.5">
          <button
            type="button"
            className="text-[11px] font-medium text-evergreen-800 underline-offset-2 hover:underline"
            onClick={() => setShowSource((current) => !current)}
            aria-expanded={showSource}
            aria-controls={`${uid}-source`}
          >
            {showSource ? "Hide LaTeX source" : "Show LaTeX source (optional)"}
          </button>
          {showSource && (
            <div className="mt-1.5" id={`${uid}-source`}>
              <textarea
                value={sourceDraft}
                onChange={(event) => {
                  setSourceDraft(event.target.value);
                  setSourceError(null);
                }}
                rows={2}
                spellCheck={false}
                className="w-full rounded-md border border-evergreen-900/25 bg-white px-2 py-1.5 font-mono text-[12px] text-evergreen-950 focus:border-evergreen-600 focus:outline-none"
                aria-label="LaTeX source"
              />
              {sourceError ? (
                <p className="mt-1 text-[12px] font-medium text-red-700">
                  {sourceError} — the visual formula is unchanged.
                </p>
              ) : null}
              <div className="mt-1 flex flex-wrap gap-2">
                <button
                  type="button"
                  className="rounded-md bg-evergreen-700 px-2.5 py-1 text-[12px] font-semibold text-white hover:bg-evergreen-800"
                  onClick={applySource}
                >
                  Load into visual editor
                </button>
                <button
                  type="button"
                  className="rounded-md border border-evergreen-900/20 px-2.5 py-1 text-[12px] font-semibold text-evergreen-900 hover:bg-evergreen-50"
                  onClick={() => setSourceDraft(latex)}
                >
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * One node in the document
 * ------------------------------------------------------------------ */

function EditableNode({
  node,
  compact,
  activeSlotId,
  registerSlot,
  onSlotFocus,
  onSlotChange,
  onSlotKeyDown,
  onRemove,
}: {
  node: MathNode;
  compact: boolean;
  activeSlotId: string | null;
  registerSlot: (id: string, el: HTMLInputElement | null) => void;
  onSlotFocus: (id: string) => void;
  onSlotChange: (id: string, value: string) => void;
  onSlotKeyDown: (id: string, event: React.KeyboardEvent<HTMLInputElement>) => void;
  onRemove: () => void;
}) {
  if (node.kind === "literal" || node.kind === "raw") {
    return (
      <span className="math-literal group relative inline-flex items-center">
        <span
          className="inline-block text-[17px] text-evergreen-950"
          dangerouslySetInnerHTML={{ __html: renderLatex(node.kind === "literal" ? node.text : node.latex, false) }}
        />
        <button
          type="button"
          aria-label={`Remove ${node.kind === "raw" ? node.label : "symbol"}`}
          title={`Remove ${node.kind === "raw" ? node.label : "symbol"}`}
          className="ml-0.5 inline-flex h-5 w-5 items-center justify-center rounded text-[10px] text-evergreen-900/35 hover:bg-red-50 hover:text-red-700 focus-visible:text-red-700"
          onClick={onRemove}
        >
          ✕
        </button>
      </span>
    );
  }

  if (node.kind === "slot") {
    return (
      <Slot
        id={node.id}
        value={node.value}
        active={activeSlotId === node.id}
        compact={compact}
        label="value"
        register={registerSlot}
        onFocus={onSlotFocus}
        onChange={onSlotChange}
        onKeyDown={onSlotKeyDown}
      />
    );
  }

  // A grid: brackets around a real table of cells. Drawn with CSS grid so the
  // tab order is left-to-right, top-to-bottom, which is how a teacher reads a
  // matrix.
  if (node.kind === "grid") {
    const left = node.environment === "vmatrix" ? "|" : "[";
    const right = node.environment === "vmatrix" ? "|" : "]";
    return (
      <span className="math-template group relative inline-flex items-center" data-template={node.environment}>
        <span className="inline-flex items-center px-0.5 py-0.5" data-layout="grid">
          <span className="text-[26px] leading-none text-evergreen-950" aria-hidden="true">{left}</span>
          <span
            className="mx-1 grid gap-x-1.5 gap-y-0.5"
            style={{ gridTemplateColumns: `repeat(${node.rows[0]?.length ?? 1}, minmax(0, auto))` }}
          >
            {node.rows.map((row, rowIndex) =>
              row.map((cell, columnIndex) => (
                <span key={cell.id} className="inline-flex items-center">
                  <Slot
                    id={cell.id}
                    value={cell.value}
                    active={activeSlotId === cell.id}
                    compact={compact}
                    label={`${node.title} row ${rowIndex + 1} column ${columnIndex + 1}`}
                    register={registerSlot}
                    onFocus={onSlotFocus}
                    onChange={onSlotChange}
                    onKeyDown={onSlotKeyDown}
                  />
                  {node.rowSuffix?.[rowIndex] ? (
                    <span
                      className="ml-1 text-[11px] text-evergreen-900/70"
                      dangerouslySetInnerHTML={{ __html: renderLatex(node.rowSuffix[rowIndex], false) }}
                    />
                  ) : null}
                </span>
              )),
            )}
          </span>
          <span className="text-[26px] leading-none text-evergreen-950" aria-hidden="true">{right}</span>
        </span>
        <button
          type="button"
          aria-label={`Remove ${node.title}`}
          title={`Remove ${node.title}`}
          className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded text-[10px] text-evergreen-900/35 hover:bg-red-50 hover:text-red-700 focus-visible:text-red-700"
          onClick={onRemove}
        >
          ✕
        </button>
      </span>
    );
  }

  // A template: the whole structure is ONE unit with a remove affordance.
  //
  // The glyphs come from the structure's own name, never from its LaTeX. That
  // is the point of the redesign: a teacher sees a fraction bar and two boxes,
  // not `\frac{` `}{` `}`.
  return (
    <span className="math-template group relative inline-flex items-center" data-template={node.template}>
      <TemplateLayout node={node} compact={compact} activeSlotId={activeSlotId} register={registerSlot} onFocus={onSlotFocus} onChange={onSlotChange} onKeyDown={onSlotKeyDown} />
      <button
        type="button"
        aria-label={`Remove ${node.title}`}
        title={`Remove ${node.title}`}
        className="ml-1 inline-flex h-5 w-5 items-center justify-center rounded text-[10px] text-evergreen-900/35 hover:bg-red-50 hover:text-red-700 focus-visible:text-red-700"
        onClick={onRemove}
      >
        ✕
      </button>
    </span>
  );
}

/** The visible arrangement of a structure's slots. */
function TemplateLayout({
  node,
  compact,
  activeSlotId,
  register,
  onFocus,
  onChange,
  onKeyDown,
}: {
  node: Extract<MathNode, { kind: "template" }>;
  compact: boolean;
  activeSlotId: string | null;
  register: (id: string, el: HTMLInputElement | null) => void;
  onFocus: (id: string) => void;
  onChange: (id: string, value: string) => void;
  onKeyDown: (id: string, event: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const slots = node.parts.filter((part): part is Extract<MathNode, { kind: "slot" }> => part.kind === "slot");
  const glyphs = node.parts.filter((part): part is Extract<MathNode, { kind: "literal" }> => part.kind === "literal");

  const renderSlot = (index: number, extraClass = "") => {
    const part = slots[index];
    if (!part) return null;
    return (
      <span className={`inline-flex ${extraClass}`} key={part.id}>
        <Slot
          id={part.id}
          value={part.value}
          active={activeSlotId === part.id}
          compact={compact}
          label={`${node.title} slot ${index + 1}`}
          register={register}
          onFocus={onFocus}
          onChange={onChange}
          onKeyDown={onKeyDown}
        />
      </span>
    );
  };

  /** A fixed symbol from the structure definition (∫, Σ, √, brackets). */
  const glyph = (index: number, className = "text-[17px]") => {
    const part = glyphs[index];
    if (!part) return null;
    return (
      <span
        key={`g-${index}`}
        className={`inline-block ${className} text-evergreen-950`}
        dangerouslySetInnerHTML={{ __html: renderLatex(part.text, false) }}
      />
    );
  };

  const tally = (label: string) => (
    <span className="mx-1 inline-flex items-center rounded bg-evergreen-100 px-1.5 py-0.5 text-[11px] font-semibold text-evergreen-900">
      {label}
    </span>
  );

  switch (node.template) {
    case "frac":
    case "recip":
      return (
        <span className="inline-flex flex-col items-center px-1" data-layout="fraction">
          {node.template === "recip" ? <span className="text-[15px] text-evergreen-950">1</span> : renderSlot(0)}
          <span className="my-0.5 h-px w-full min-w-8 bg-evergreen-950" aria-hidden="true" />
          {renderSlot(node.template === "recip" ? 0 : 1)}
        </span>
      );
    case "mixed":
      return (
        <span className="inline-flex items-center gap-0.5 px-1">
          {renderSlot(0)}
          <span className="inline-flex flex-col items-center px-1">
            {renderSlot(1)}
            <span className="my-0.5 h-px w-full min-w-6 bg-evergreen-950" aria-hidden="true" />
            {renderSlot(2)}
          </span>
        </span>
      );
    case "sqrt":
      return (
        <span className="inline-flex items-center px-0.5">
          <span className="mr-0.5 inline-flex flex-col items-start self-start">
            <span className="text-[16px] leading-none text-evergreen-950">√</span>
          </span>
          <span className="border-t border-evergreen-950 px-1 pb-0.5">{renderSlot(0)}</span>
        </span>
      );
    case "nthroot":
      return (
        <span className="inline-flex items-end px-0.5">
          <span className="mb-2 mr-[-4px] text-[10px]">{renderSlot(0)}</span>
          <span className="text-[16px] leading-none text-evergreen-950">√</span>
          <span className="border-t border-evergreen-950 px-1 pb-0.5">{renderSlot(1)}</span>
        </span>
      );
    case "power":
    case "sub":
      return <span className="inline-flex items-start px-0.5">{renderSlot(0, node.template === "power" ? "-mt-2 text-[12px]" : "mt-2 text-[12px]")}</span>;
    case "group":
      return (
        <span className="inline-flex items-center px-0.5">
          {glyph(0, "text-[19px] text-evergreen-900/70")}
          {renderSlot(0)}
          {glyph(1, "text-[19px] text-evergreen-900/70")}
        </span>
      );
    case "log":
      return (
        <span className="inline-flex items-center px-0.5">
          <span className="text-[15px] text-evergreen-950">log</span>
          <span className="mt-2 text-[10px]">{renderSlot(0)}</span>
          {glyph(0, "text-[19px] text-evergreen-900/70")}
          {renderSlot(1)}
          {glyph(1, "text-[19px] text-evergreen-900/70")}
        </span>
      );
    case "binom":
      return (
        <span className="inline-flex items-center px-0.5">
          {glyph(0, "text-[26px] text-evergreen-900/70")}
          <span className="inline-flex flex-col">
            {renderSlot(0)}
            {renderSlot(1)}
          </span>
          {glyph(1, "text-[26px] text-evergreen-900/70")}
        </span>
      );
    case "int":
    case "iint":
    case "iiint":
    case "oint":
      return (
        // `items-center` keeps the integrand on the sign's optical centre. The
        // earlier `items-end` pushed it down to the lower limit, which reads as
        // if the x² were part of the subscript.
        <span className="inline-flex items-center px-0.5" data-layout="integral">
          <span className="mr-0.5 inline-flex flex-col-reverse items-center self-stretch text-[11px]">
            {renderSlot(0)}
            <span className="flex-1 text-[22px] leading-none text-evergreen-950">{node.template === "oint" ? "∮" : node.template === "iiint" ? "∭" : node.template === "iint" ? "∬" : "∫"}</span>
            {renderSlot(1)}
          </span>
          {renderSlot(2)}
          <span className="ml-1 text-[13px] text-evergreen-950">{node.template === "iint" ? "dA" : node.template === "iiint" ? "dV" : node.template === "oint" ? "ds" : "dx"}</span>
        </span>
      );
    case "indefint":
      return (
        <span className="inline-flex items-center px-0.5">
          <span className="mr-0.5 text-[22px] leading-none text-evergreen-950">∫</span>
          {renderSlot(0)}
          <span className="ml-1 text-[13px] text-evergreen-950">dx</span>
        </span>
      );
    case "sum":
    case "prod":
      return (
        <span className="inline-flex items-end px-0.5">
          <span className="mr-0.5 inline-flex flex-col-reverse items-center text-[10px]">
            {renderSlot(0)}
            <span className="text-[20px] leading-none text-evergreen-950">{node.template === "sum" ? "Σ" : "Π"}</span>
            {renderSlot(1)}
          </span>
          {renderSlot(2)}
        </span>
      );
    case "limit":
      return (
        <span className="inline-flex items-baseline px-0.5">
          <span className="text-[15px] text-evergreen-950">lim</span>
          <span className="mb-1 text-[10px]">{renderSlot(0)}</span>
          <span className="ml-1">{renderSlot(1)}</span>
        </span>
      );
    case "derivative":
    case "secondderiv":
    case "partial":
      return (
        <span className="inline-flex items-center px-0.5">
          <span className="inline-flex flex-col items-center">
            <span className="text-[12px] text-evergreen-950">{node.template === "partial" ? "∂" : node.template === "secondderiv" ? "d²" : "d"}</span>
            <span className="my-0.5 h-px w-full min-w-5 bg-evergreen-950" aria-hidden="true" />
            <span className="inline-flex items-center text-[12px] text-evergreen-950">
              {node.template === "partial" ? "∂" : node.template === "secondderiv" ? "d" : "d"}
              {renderSlot(0, "text-[12px]")}
              {node.template === "secondderiv" ? <span className="text-[12px]">²</span> : null}
            </span>
          </span>
          {node.template === "partial" ? renderSlot(1) : <span className="ml-1">({renderSlot(1)})</span>}
        </span>
      );
    case "evalbar":
      return (
        <span className="inline-flex items-end px-0.5">
          <span className="text-[24px] leading-none text-evergreen-900/70">[</span>
          <span className="inline-flex flex-col items-center text-[10px]">
            {renderSlot(1)}
            {renderSlot(0)}
            {renderSlot(2)}
          </span>
          <span className="text-[24px] leading-none text-evergreen-900/70">]</span>
        </span>
      );
    case "matrix":
      return tally("matrix");
    default:
      // Generic structures (segment, vector, overline, boxes, text …) render
      // their slots in order with whatever fixed glyphs the definition carries.
      return (
        <span className="inline-flex items-center px-0.5">
          {glyphs.map((_, index) => glyph(index, "text-[15px] text-evergreen-900/70"))}
          {slots.map((_, index) => renderSlot(index))}
        </span>
      );
  }
}

function Slot({
  id,
  value,
  active,
  compact,
  label,
  register,
  onFocus,
  onChange,
  onKeyDown,
}: {
  id: string;
  value: string;
  active: boolean;
  compact: boolean;
  label: string;
  register: (id: string, el: HTMLInputElement | null) => void;
  onFocus: (id: string) => void;
  onChange: (id: string, value: string) => void;
  onKeyDown: (id: string, event: React.KeyboardEvent<HTMLInputElement>) => void;
}) {
  const width = Math.max(1, Math.min(14, (value || "km").length + 1));
  return (
    <input
      ref={(el) => register(id, el)}
      value={value}
      onChange={(event) => onChange(id, event.target.value)}
      onFocus={(event) => {
        onFocus(id);
        event.currentTarget.select();
      }}
      onKeyDown={(event) => onKeyDown(id, event)}
      size={width}
      aria-label={label}
      data-math-slot={id}
      spellCheck={false}
      autoComplete="off"
      placeholder="□"
      className={`mx-0.5 rounded border bg-white text-center font-serif ${
        compact ? "px-1 py-0.5 text-[13px]" : "px-1.5 py-1 text-[15px]"
      } ${
        active
          ? "border-evergreen-600 ring-2 ring-evergreen-600/25"
          : "border-evergreen-900/25 focus:border-evergreen-600 focus:ring-2 focus:ring-evergreen-600/25"
      } placeholder:text-evergreen-900/30 focus:outline-none`}
    />
  );
}
