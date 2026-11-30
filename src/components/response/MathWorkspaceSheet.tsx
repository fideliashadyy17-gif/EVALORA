"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { RichContentEditor } from "@/components/editor/RichContentEditor";
import { RichContent } from "@/components/RichContent";
import { cn } from "@/lib/utils";
import { emptyDoc, type RichDoc } from "@/lib/content";
import {
  normaliseMathWorkspace,
  normaliseMathWorkspaceAnswer,
  type MathWorkspaceAnswer,
  type MathWorkspaceSection,
} from "@/lib/mathWorkspace";

/**
 * The candidate's mathematical composition sheet.
 *
 * One sheet, several sections. Every section is the SAME rich editor — the one
 * the rest of EVALORA uses — so text, mathematics, tables, diagrams and
 * traditional column calculations coexist without switching tools. What makes
 * it a *sheet* rather than a stack of boxes is the frame: sections share one
 * border, the Primary template draws a real vertical rule between Solution and
 * Operation, and the page never widens past its column.
 *
 * ## Why the documents live here
 *
 * The paper autosaves on a debounce, and a section is one document, so a
 * keystroke in any section has to produce one complete payload. Keeping all the
 * documents in this component means `onChange` receives
 * `{ sections: { … } }` — the whole answer — every time, and the paper's
 * existing save queue does the rest unchanged.
 *
 * ## Recovery
 *
 * `value` is the last answer the paper knows about. When it changes underneath
 * us (a reload finished, another tab's save was acknowledged) a section that is
 * still EMPTY adopts the incoming document. A section the candidate has already
 * touched is never overwritten: a late acknowledgement from an older request
 * must not erase what was typed after it.
 */
export function MathWorkspaceSheet({
  definition: rawDefinition,
  value,
  disabled = false,
  autosave = false,
  questionId,
  fieldId,
  onChange,
  onSubmit,
  submitLabel = "Save answer",
  onDirtyChange,
}: {
  definition: unknown;
  value: unknown;
  disabled?: boolean;
  autosave?: boolean;
  questionId: string;
  fieldId?: string;
  onChange: (answer: MathWorkspaceAnswer) => void;
  onSubmit?: (answer: MathWorkspaceAnswer) => void;
  submitLabel?: string;
  onDirtyChange?: (dirty: boolean) => void;
}) {
  const definition = useMemo(() => normaliseMathWorkspace(rawDefinition), [rawDefinition]);
  const [docs, setDocs] = useState<Record<string, RichDoc>>(
    () => normaliseMathWorkspaceAnswer(value, definition).sections,
  );
  const [dirty, setDirty] = useState(false);
  const touched = useRef<Set<string>>(new Set());
  const lastValue = useRef<string>(JSON.stringify(value ?? null));

  // A new question is a new sheet. Keying on the section list means a reload
  // that adds or removes a section also reseeds, while an ordinary save does not.
  const sectionKey = definition.sections.map((section) => section.id).join("|");
  useEffect(() => {
    setDocs(normaliseMathWorkspaceAnswer(value, definition).sections);
    touched.current = new Set();
    setDirty(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sectionKey]);

  // A value that genuinely changed (a restore after a refresh) fills in the
  // sections the candidate has not written in yet.
  const lastValueSeen = useRef<unknown>(value);
  useEffect(() => {
    const serialised = JSON.stringify(value ?? null);
    if (serialised === lastValue.current) return;
    lastValue.current = serialised;
    lastValueSeen.current = value;
    const incoming = normaliseMathWorkspaceAnswer(value, definition).sections;
    setDocs((current) => {
      let changed = false;
      const next = { ...current };
      for (const section of definition.sections) {
        const mine = current[section.id];
        if (touched.current.has(section.id)) continue;
        if (mine && !docIsBlank(mine)) continue;
        const theirs = incoming[section.id];
        if (theirs && JSON.stringify(theirs) !== JSON.stringify(mine)) {
          next[section.id] = theirs;
          changed = true;
        }
      }
      return changed ? next : current;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const payload = useCallback((): MathWorkspaceAnswer => ({ sections: docs }), [docs]);

  const setSection = (id: string, doc: RichDoc) => {
    touched.current.add(id);
    setDocs((current) => {
      const next = { ...current, [id]: doc };
      // Emitted from the new value, not from state, so the paper always saves
      // exactly what the candidate just typed.
      onChange({ sections: next });
      return next;
    });
    if (!dirty) {
      setDirty(true);
      onDirtyChange?.(true);
    }
  };

  const written = definition.sections.filter((section) => !docIsBlank(docs[section.id])).length;

  return (
    <div className="mw-root" data-math-workspace={definition.template}>
      {definition.instructions ? (
        <p className="mw-instructions">{definition.instructions}</p>
      ) : null}

      <div className="mw-meta">
        <span className="mw-meta-text">
          {written} of {definition.sections.length} {definition.sections.length === 1 ? "section" : "sections"} written
        </span>
        <span className="mw-meta-text mw-meta-state" aria-live="polite">
          {disabled ? "Answer locked" : dirty ? "Unsaved changes" : autosave ? "Autosave on" : "Not yet saved"}
        </span>
      </div>

      <div
        className={cn("mw-sheet", definition.divider && "mw-sheet--divided")}
        // One CSS grid per composition row. Primary is DATA across the top and
        // SOLUTION beside OPERATION beneath it; a single-section template is one
        // row of one. Laying every section out as a direct child of one grid —
        // what this used to do — made "three sections" mean "three columns",
        // which is how the primary format lost its structure and gave each part
        // a third of the sheet.
        style={{ ["--mw-cols" as string]: "minmax(0, 1fr)" }}
      >
        {sectionRows(definition.sections).map((row, rowIndex) => (
        <div
          key={`row-${rowIndex}`}
          className="mw-row"
          style={{ ["--mw-cols" as string]: sectionWidths(row) }}
        >
        {row.map((section) => (
          <section
            key={section.id}
            className={cn("mw-section", section.kind === "operation" && "mw-section--operation")}
            style={{ "--mw-span": section.width, "--mw-min": `${section.minHeight}px` } as React.CSSProperties}
            aria-labelledby={`mw-${section.id}-heading`}
            data-mw-kind={section.kind}
          >
            <header className="mw-section-head">
              <h4 id={`mw-${section.id}-heading`} className="mw-section-title">{section.label}</h4>
              {section.marks > 0 ? <span className="mw-section-marks">[{section.marks}]</span> : null}
            </header>
            {section.hint ? <p className="mw-section-hint">{section.hint}</p> : null}

            <div className="mw-writing" style={{ minHeight: section.minHeight }}>
              {disabled ? (
                // A locked answer is displayed, never mounted as an editor: a
                // candidate must not be able to change text after the deadline.
                docIsBlank(docs[section.id])
                  ? <p className="mw-empty">No answer written.</p>
                  : <RichContent doc={docs[section.id]} />
              ) : (
                <RichContentEditor
                  value={docs[section.id] ?? emptyDoc()}
                  onChange={(doc) => setSection(section.id, doc)}
                  ariaLabel={section.label}
                  questionId={questionId}
                  fieldId={`${fieldId ?? "workspace"}:${section.id}`}
                  allowDiagrams={definition.tools.includes("diagram")}
                  allowOperations={definition.tools.includes("operations")}
                  allowImages={false}
                  allowLinks={false}
                  placeholder={placeholderFor(section)}
                  minHeight={`${Math.max(90, section.minHeight - 60)}px`}
                />
              )}
            </div>
          </section>
        ))}
        </div>
        ))}
      </div>

      {onSubmit ? (
        <div className="mw-actions">
          <button
            type="button"
            className="mw-submit mw-submit--primary"
            disabled={disabled || written === 0}
            onClick={() => onSubmit(payload())}
          >
            {submitLabel}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function placeholderFor(section: MathWorkspaceSection): string {
  switch (section.kind) {
    case "data": return "Write what the problem tells you…";
    case "operation": return "Work your calculation here — use Insert → column calculation for a vertical sum.";
    case "diagram": return "Describe or insert your figure…";
    case "conclusion": return "State your final answer…";
    default: return "Write your reasoning…";
  }
}

/** Sections grouped into composition rows, in the order they were authored. */
function sectionRows(sections: MathWorkspaceSection[]): MathWorkspaceSection[][] {
  const rows: MathWorkspaceSection[][] = [];
  for (const section of sections) {
    const index = Math.max(0, Math.min(rows.length, Math.round(section.row) || 0));
    while (rows.length <= index) rows.push([]);
    rows[index].push(section);
  }
  // A page with a gap (row 0 and row 2 only) must not render an empty band.
  return rows.filter((row) => row.length > 0);
}

/** `"1fr 1fr"` for two 50% sections, `"1fr"` for one full-width section. */
function sectionWidths(sections: MathWorkspaceSection[]): string {
  const total = sections.reduce((sum, section) => sum + section.width, 0) || 1;
  return sections.map((section) => `${(section.width / total) * 100}fr`).join(" ");
}

function docIsBlank(doc: RichDoc | undefined): boolean {
  if (!doc) return true;
  const text = JSON.stringify(doc);
  // The cheapest reliable test: a document with no text node, no equation, no
  // calculation and no embedded block is blank. Anything richer needs the real
  // renderer, and the caller only asks this to decide what to display.
  return !/"text"\s*:/.test(text)
    && !/"mathInline"|"mathBlock"|"mathOp"|"image"|"graphBlock"|"geometryBlock"|"statsBlock"|"dataTableBlock"/.test(text);
}
