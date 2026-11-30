"use client";

import { mergeAttributes, Node } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

/**
 * `mathOp` — a traditional column calculation inside the composition sheet.
 *
 * A primary-school composition is not a paragraph containing "125 − 48 = 77";
 * it is a stack of digits aligned by place value, with a line under the last
 * row, carrying written above a column and borrowing struck through. This node
 * stores exactly that:
 *
 * ```
 * attrs = {
 *   kind: "add" | "subtract" | "multiply" | "divide" | "fraction" | "free",
 *   rows:  string[],   // one string per written row, right-aligned by the layout
 *   answer: string,    // the result row, drawn under the rule
 *   carries: string,   // small digits above row 1 (carrying / borrowing)
 *   divisor: string,   // long division: the divisor, left of the bracket
 *   remainder: string, // long division: the remainder, bottom-left
 * }
 * ```
 *
 * Every digit is a character in a fixed-width cell, so the columns line up by
 * construction and the alignment survives a save and reload. The values are
 * plain strings — no HTML, no executable content — and the server validates
 * their length (see `src/lib/mathOp.ts`).
 *
 * The view is editable in place: clicking a cell turns it into a one-character
 * input that advances the caret to the next cell, so a candidate can type a
 * calculation the way they would write it.
 */

export type MathOpKind = "add" | "subtract" | "multiply" | "divide" | "fraction" | "free";

export interface MathOpAttrs {
  kind: MathOpKind;
  rows: string[];
  answer: string;
  carries: string;
  divisor: string;
  remainder: string;
}

/** How many columns a layout reserves. Enough for a four-digit × two-digit product. */
export const MATHOP_COLUMNS = 12;
/** The columns drawn on screen. Fixed so the grid never moves under the caret. */
export const VISIBLE_COLUMNS = 8;

const EMPTY: MathOpAttrs = { kind: "add", rows: ["", ""], answer: "", carries: "", divisor: "", remainder: "" };

/** Right-align a value in the column grid, the way written arithmetic sits. */
function pad(value: string, columns = MATHOP_COLUMNS): string {
  const clean = value.slice(0, columns);
  return clean.padStart(columns, " ");
}

/**
 * The rendered layout, shared by the editor view and the read-only renderer so
 * what the student writes and what the marker sees are the same grid.
 */
export function MathOpGrid({
  attrs,
  editable = false,
  onChange,
  ariaLabel,
}: {
  attrs: unknown;
  editable?: boolean;
  onChange?: (next: MathOpAttrs) => void;
  ariaLabel?: string;
}) {
  const op = readMathOp(attrs);
  // A FIXED window, right-aligned. Deriving the window from what has been typed
  // looked tidier but made the grid move under the candidate's finger: every
  // keystroke re-widened the sheet and remapped the cells, so typing 125 left
  // to right scrambled the number. Eight columns holds a four-digit number
  // times a two-digit one — every calculation a primary paper asks for — and
  // never shifts. Twelve empty ruled cells read as a form; eight read as paper.
  const columns = VISIBLE_COLUMNS;
  const cells = MathOpCells(op, editable, onChange, columns);
  return (
    <div
      className={cn("mo-sheet", `mo-sheet--${op.kind}`)}
      role="group"
      aria-label={ariaLabel ?? opAriaLabel(op)}
      data-math-op={op.kind}
    >
      {op.carries ? (
        <div className="mo-line mo-line--carries" aria-hidden="true">
          {cells.carries}
        </div>
      ) : null}
      {op.rows.map((row, index) => (
        <div key={index} className="mo-line">
          {index === op.rows.length - 1 ? <span className={op.kind === "multiply" ? "mo-times" : "mo-sign"} aria-hidden="true">{symbolFor(op.kind)}</span> : <span className="mo-gutter" aria-hidden="true" />}
          {cells.rows[index]}
        </div>
      ))}
      <div className={op.kind === "fraction" ? "mo-rule mo-rule--fraction" : "mo-rule"} aria-hidden="true" />
      <div className="mo-line mo-line--answer">
        <span className="mo-gutter" aria-hidden="true" />
        {cells.answer}
      </div>
      {op.remainder ? (
        <p className="mo-remainder">Remainder {op.remainder}</p>
      ) : null}
    </div>
  );
}

function symbolFor(kind: MathOpKind): string {
  switch (kind) {
    case "add": return "+";
    case "subtract": return "−";
    case "multiply": return "×";
    case "divide": return "÷";
    case "fraction": return "";
    default: return "";
  }
}

function opAriaLabel(op: MathOpAttrs): string {
  const name = op.kind === "add" ? "Addition" : op.kind === "subtract" ? "Subtraction" : op.kind === "multiply" ? "Multiplication" : op.kind === "divide" ? "Division" : op.kind === "fraction" ? "Fraction" : "Calculation";
  const rows = op.rows.filter(Boolean).join(" ");
  return rows ? `${name}: ${rows}${op.answer ? `, answer ${op.answer}` : ""}` : `${name} working`;
}

/**
 * The cells.
 *
 * Read-only cells are spans. Editable cells are inputs with a fixed width, one
 * character each, so typing moves the caret right the way a pen moves across
 * the page. A field that only accepted a whole row would be a text box again.
 */
function MathOpCells(op: MathOpAttrs, editable: boolean, onChange: ((next: MathOpAttrs) => void) | undefined, columns: number) {
  const commit = (patch: Partial<MathOpAttrs>) => onChange?.({ ...op, ...patch });

  const renderRow = (value: string, onRow: ((next: string) => void) | null, key: string) => {
    const padded = pad(value).slice(MATHOP_COLUMNS - columns);
    return (
      <span className="mo-row" key={key}>
        {[...padded].map((char, index) => {
          if (!editable || !onRow) {
            return <span key={index} className={cn("mo-cell", char === " " && "mo-cell--blank")}>{char === " " ? "\u00a0" : char}</span>;
          }
          return (
            <input
              key={index}
              className="mo-cell mo-cell--input"
              value={char === " " ? "" : char}
              inputMode="text"
              maxLength={1}
              aria-label={`Column ${index + 1}`}
              onChange={(event) => {
                const chars = [...pad(value)];
                // The visible cells are the last `columns` of the full grid, so
                // the cell the candidate typed into is at this absolute index.
                chars[MATHOP_COLUMNS - columns + index] = event.target.value.slice(-1) || " ";
                // The full-width row is stored, trailing blanks included.
                // Trimming them would right-align the row again on the next
                // keystroke and slide every digit one column to the right —
                // typing "125" left to right produced a scrambled number.
                // Keeping the width makes each column a fixed place.
                onRow(chars.join(""));
              }}
            />
          );
        })}
      </span>
    );
  };

  return {
    carries: op.carries ? <span className="mo-row mo-row--carries">{op.carries}</span> : null,
    rows: op.rows.map((row, index) =>
      renderRow(row, editable ? (next) => {
        const rows = [...op.rows];
        rows[index] = next;
        commit({ rows });
      } : null, `row${index}`),
    ),
    answer: renderRow(op.answer, editable ? (next) => commit({ answer: next }) : null, "answer"),
  };
}

function readMathOp(raw: unknown): MathOpAttrs {
  if (!raw || typeof raw !== "object") return EMPTY;
  const record = raw as Record<string, unknown>;
  const kinds: MathOpKind[] = ["add", "subtract", "multiply", "divide", "fraction", "free"];
  const kind = kinds.includes(record.kind as MathOpKind) ? (record.kind as MathOpKind) : "add";
  const rawRows = Array.isArray(record.rows) ? record.rows : EMPTY.rows;
  const rows = rawRows.filter((row): row is string => typeof row === "string").slice(0, 4).map((row) => row.slice(0, MATHOP_COLUMNS));
  return {
    kind,
    rows: rows.length ? rows : ["", ""],
    answer: typeof record.answer === "string" ? record.answer.slice(0, MATHOP_COLUMNS) : "",
    carries: typeof record.carries === "string" ? record.carries.slice(0, MATHOP_COLUMNS) : "",
    divisor: typeof record.divisor === "string" ? record.divisor.slice(0, 8) : "",
    remainder: typeof record.remainder === "string" ? record.remainder.slice(0, 8) : "",
  };
}

function MathOpView({ node, updateAttributes, editor, selected }: NodeViewProps) {
  const attrs = readMathOp(node.attrs);
  const editable = editor.isEditable;
  const [choices, setChoices] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  // Close the kind menu on any outside click, so it never sits over the
  // candidate's work.
  useEffect(() => {
    if (!choices) return;
    const close = (event: MouseEvent) => {
      if (!boxRef.current?.contains(event.target as unknown as globalThis.Node)) setChoices(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [choices]);

  const setKind = (kind: MathOpKind) => {
    // Switching layout keeps whatever is already written; a division of two
    // rows and a subtraction of two rows are the same two rows.
    updateAttributes({ ...attrs, kind, rows: attrs.rows, answer: attrs.answer });
    setChoices(false);
  };

  return (
    <NodeViewWrapper
      className={cn("rce-mathop-node", selected && "is-selected")}
      data-mathop-node={attrs.kind}
    >
      <div ref={boxRef} className="mo-wrap">
        {editable ? (
          <div className="mo-toolbar">
            <button type="button" className="mo-tool" onClick={() => setChoices((value) => !value)} aria-expanded={choices}>
              {attrs.kind === "add" ? "Addition" : attrs.kind === "subtract" ? "Subtraction" : attrs.kind === "multiply" ? "Multiplication" : attrs.kind === "divide" ? "Long division" : attrs.kind === "fraction" ? "Fraction" : "Calculation"}
              <span aria-hidden="true">▾</span>
            </button>
            <button type="button" className="mo-tool" onClick={() => updateAttributes({ ...attrs, rows: [...attrs.rows, ""] })} disabled={attrs.rows.length >= 4}>
              + Row
            </button>
            {attrs.rows.length > 2 ? (
              <button type="button" className="mo-tool" onClick={() => updateAttributes({ ...attrs, rows: attrs.rows.slice(0, -1) })}>
                − Row
              </button>
            ) : null}
          </div>
        ) : null}
        {choices ? (
          <div className="mo-menu" role="menu" aria-label="Calculation layout">
            {(["add", "subtract", "multiply", "divide", "fraction"] as MathOpKind[]).map((kind) => (
              <button key={kind} type="button" role="menuitem" className="mo-menu-item" onClick={() => setKind(kind)}>
                {kind === "add" ? "Addition" : kind === "subtract" ? "Subtraction" : kind === "multiply" ? "Multiplication" : kind === "divide" ? "Long division" : "Fraction"}
              </button>
            ))}
          </div>
        ) : null}
        <MathOpGrid
          attrs={attrs}
          editable={editable}
          onChange={(next) => updateAttributes({ ...next })}
        />
        {attrs.kind === "divide" ? (
          <div className="mo-divide-extra">
            <label className="mo-field">
              <span>Divisor</span>
              <input
                className="mo-field-input"
                value={attrs.divisor}
                readOnly={!editable}
                maxLength={8}
                onChange={(event) => updateAttributes({ ...attrs, divisor: event.target.value })}
              />
            </label>
            <label className="mo-field">
              <span>Remainder</span>
              <input
                className="mo-field-input"
                value={attrs.remainder}
                readOnly={!editable}
                maxLength={8}
                onChange={(event) => updateAttributes({ ...attrs, remainder: event.target.value })}
              />
            </label>
          </div>
        ) : null}
      </div>
    </NodeViewWrapper>
  );
}

export const MathOp = Node.create({
  name: "mathOp",
  group: "block",
  atom: true,
  selectable: true,
  draggable: false,
  addAttributes() {
    return {
      kind: {
        default: "add",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-mo-kind") ?? "add",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-kind": String(attributes.kind ?? "add") }),
      },
      rows: {
        default: ["", ""],
        parseHTML: (element: HTMLElement) => {
          try {
            const parsed = JSON.parse(element.getAttribute("data-mo-rows") ?? "[]");
            return Array.isArray(parsed) ? parsed : ["", ""];
          } catch {
            return ["", ""];
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-rows": JSON.stringify(attributes.rows ?? []) }),
      },
      answer: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-mo-answer") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-answer": String(attributes.answer ?? "") }),
      },
      carries: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-mo-carries") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-carries": String(attributes.carries ?? "") }),
      },
      divisor: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-mo-divisor") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-divisor": String(attributes.divisor ?? "") }),
      },
      remainder: {
        default: "",
        parseHTML: (element: HTMLElement) => element.getAttribute("data-mo-remainder") ?? "",
        renderHTML: (attributes: Record<string, unknown>) => ({ "data-mo-remainder": String(attributes.remainder ?? "") }),
      },
    };
  },
  parseHTML() {
    return [{ tag: "div[data-math-op-node]" }];
  },
  renderHTML({ HTMLAttributes }) {
    return ["div", mergeAttributes(HTMLAttributes, { "data-math-op-node": "true" })];
  },
  addNodeView() {
    return ReactNodeViewRenderer(MathOpView);
  },
});

/** A blank operation of the given kind — what the toolbar inserts. */
export function emptyMathOp(kind: MathOpKind = "add"): MathOpAttrs {
  return {
    kind,
    rows: kind === "multiply" ? ["", ""] : ["", ""],
    answer: "",
    carries: "",
    divisor: "",
    remainder: "",
  };
}
