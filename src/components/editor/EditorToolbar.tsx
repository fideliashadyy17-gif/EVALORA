"use client";

/**
 * The question editor's formatting toolbar.
 *
 * The problem this replaces: every control lived in one long flex row — undo,
 * bold, fonts, colours, headings, lists, alignment, table, four diagram
 * builders, link, two image commands, equation, LaTeX and clear-formatting —
 * which on a laptop either overflowed or wrapped into an intimidating wall of
 * 25 buttons. Authors had to scan the whole row to find "Insert equation".
 *
 * The information architecture here is three tiers:
 *
 *   1. The primary row: the eight things used in almost every question
 *      (undo/redo, bold, italic, underline, bullet list, equation, insert).
 *      Always visible, never scrolled.
 *   2. "Insert ▾": one menu for everything that ADDS a block — table, image,
 *      link and the four editable diagram builders.
 *   3. "Format ▾": everything that CHANGES text — headings, font, size,
 *      colour, highlight, alignment, clear formatting, and the LaTeX source
 *      entry point for advanced users.
 *
 * Menus are popovers inside the toolbar's own stacking context, close on
 * outside click or Escape, and never move the caret out of the document, so an
 * author can open a menu mid-sentence without losing their place.
 */

import { useEffect, useRef, useState } from "react";
import type { Editor } from "@tiptap/react";
import type { MathOpKind } from "./mathOpNode";
import { Bold, Italic, Underline, Redo2, Undo2, List, ListOrdered, Sigma, Plus, Paintbrush, Image as ImageIcon, Table2, Link2, ChartLine, Triangle, ChartBar, Table, Eraser, Trash2, Play, Calculator, Square, LayoutGrid } from "lucide-react";

const btn =
  "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border border-evergreen-900/15 bg-white px-1.5 text-[13px] font-medium text-evergreen-950 hover:bg-evergreen-50 disabled:opacity-40";
const btnActive = "bg-evergreen-700 text-white hover:bg-evergreen-700 border-evergreen-700";

export interface EditorToolbarProps {
  editor: Editor;
  onInsertEquation: () => void;
  onOpenLatex: () => void;
  onInsertDiagram?: (kind: "graph" | "geometry" | "statistics" | "data_table") => void;
  onUploadImage?: () => void;
  uploadBusy?: boolean;
  onToggleImageUrl?: () => void;
  /** Opens the small form that turns a pasted link into an inline player. */
  onInsertVideo?: () => void;
  /** Places an inline blank or drop box at the caret (IB interactive layer). */
  onInsertSlot?: (kind: "blank" | "drop") => void;
  /** Inserts a traditional column calculation. */
  onInsertOp?: (kind: MathOpKind) => void;
  onToggleLink?: () => void;
  allowDiagrams?: boolean;
  allowImages?: boolean;
  allowLinks?: boolean;
  /** Compact editors (option rows) get the primary row only. */
  compact?: boolean;
}

export function EditorToolbar({
  editor,
  onInsertEquation,
  onOpenLatex,
  onInsertDiagram,
  onUploadImage,
  uploadBusy = false,
  onToggleImageUrl,
  onInsertVideo,
  onInsertSlot,
  onInsertOp,
  onToggleLink,
  allowDiagrams = true,
  allowImages = true,
  allowLinks = true,
  compact = false,
}: EditorToolbarProps) {
  const [menu, setMenu] = useState<"insert" | "format" | null>(null);
  const shellRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (event: MouseEvent | KeyboardEvent) => {
      if (event instanceof KeyboardEvent) {
        if (event.key === "Escape") setMenu(null);
        return;
      }
      if (shellRef.current && !shellRef.current.contains(event.target as Node)) setMenu(null);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [menu]);

  /**
   * Menus must not steal the document's focus: `onMouseDown` is prevented on
   * the trigger so ProseMirror keeps the caret and the command applies to the
   * author's actual selection.
   */
  const trigger = (id: "insert" | "format", label: string, Icon: typeof Plus) => (
    <button
      type="button"
      className={`${btn} ${menu === id ? btnActive : ""}`}
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => setMenu((current) => (current === id ? null : id))}
      aria-expanded={menu === id}
      aria-haspopup="menu"
      // The label is hidden below `sm`, so on a phone the trigger had no
      // accessible name at all. It reads as "Insert" / "Format" everywhere now.
      aria-label={label}
      title={label}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      <span className="hidden sm:inline">{label}</span>
    </button>
  );

  const item = (label: string, Icon: typeof Plus, onClick: () => void, title?: string) => (
    <button
      key={label}
      type="button"
      role="menuitem"
      className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium text-evergreen-950 hover:bg-evergreen-50"
      onMouseDown={(event) => event.preventDefault()}
      onClick={() => {
        onClick();
        setMenu(null);
      }}
      title={title ?? label}
    >
      <Icon className="h-3.5 w-3.5 text-evergreen-700" aria-hidden="true" />
      {label}
    </button>
  );

  return (
    <div className="sticky top-0 z-20 border-b border-evergreen-900/10 bg-cream/90 backdrop-blur" ref={shellRef}>
      <div className="flex flex-wrap items-center gap-1 px-2 py-1.5" role="toolbar" aria-label="Formatting tools">
        <button type="button" className={btn} disabled={!editor.can().undo()} onClick={() => editor.chain().focus().undo().run()} title="Undo (Ctrl+Z)" aria-label="Undo">
          <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button type="button" className={btn} disabled={!editor.can().redo()} onClick={() => editor.chain().focus().redo().run()} title="Redo (Ctrl+Y)" aria-label="Redo">
          <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        <span className="mx-1 h-5 w-px bg-evergreen-900/15" aria-hidden="true" />

        <button type="button" className={`${btn} ${editor.isActive("bold") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleBold().run()} title="Bold (Ctrl+B)" aria-label="Bold" aria-pressed={editor.isActive("bold")}>
          <Bold className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button type="button" className={`${btn} ${editor.isActive("italic") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleItalic().run()} title="Italic (Ctrl+I)" aria-label="Italic" aria-pressed={editor.isActive("italic")}>
          <Italic className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
        <button type="button" className={`${btn} ${editor.isActive("underline") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleUnderline().run()} title="Underline (Ctrl+U)" aria-label="Underline" aria-pressed={editor.isActive("underline")}>
          <Underline className="h-3.5 w-3.5" aria-hidden="true" />
        </button>

        {!compact && (
          <>
            <button type="button" className={`${btn} ${editor.isActive("bulletList") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleBulletList().run()} title="Bulleted list" aria-label="Bulleted list" aria-pressed={editor.isActive("bulletList")}>
              <List className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button type="button" className={`${btn} ${editor.isActive("orderedList") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleOrderedList().run()} title="Numbered list" aria-label="Numbered list" aria-pressed={editor.isActive("orderedList")}>
              <ListOrdered className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </>
        )}

        <span className="mx-1 h-5 w-px bg-evergreen-900/15" aria-hidden="true" />

        {/* The one control an assessment author needs constantly. */}
        {/* Deliberately NOT built on `btn`: mixing its `bg-white` with
            `bg-evergreen-700` puts the two utilities in the same cascade layer,
            so which one wins depends on stylesheet order and the label can end
            up white-on-white. A dedicated class list cannot lose that way. */}
        <button
          type="button"
          className="inline-flex h-8 items-center justify-center gap-1.5 rounded-md border border-evergreen-700 bg-evergreen-700 px-2 text-[13px] font-semibold text-white hover:bg-evergreen-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
          onClick={onInsertEquation}
          title="Insert a mathematical equation at the cursor"
          aria-label="Insert equation"
        >
          <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Equation</span>
        </button>

        {!compact && (
          <>
            {trigger("insert", "Insert", Plus)}
            {trigger("format", "Format", Paintbrush)}
          </>
        )}

        {compact && <span className="ml-auto text-[11px] text-ink-soft">Formatting and insert tools appear in the question editor.</span>}
      </div>

      {menu === "insert" && (
        <div role="menu" aria-label="Insert" className="absolute left-2 top-full z-30 w-56 rounded-lg border border-evergreen-900/15 bg-white p-1 shadow-xl">
          {allowImages && onUploadImage && item(uploadBusy ? "Uploading…" : "Image from your device", ImageIcon, onUploadImage)}
          {allowImages && onToggleImageUrl && item("Image from a URL", Link2, onToggleImageUrl)}
          {allowLinks && onToggleLink && item("Link", Link2, onToggleLink)}
          {onInsertVideo && item("Video (YouTube / Vimeo)", Play, onInsertVideo, "Paste a link, choose start and end, preview and embed")}
          {onInsertSlot && (
            <>
              <div className="my-1 h-px bg-evergreen-900/10" aria-hidden="true" />
              {item("Small answer box", Square, () => onInsertSlot("blank"), "Place a small number or short-text box anywhere in the text or a table")}
              {item("Drop box", LayoutGrid, () => onInsertSlot("drop"), "Place a drop target anywhere in the text, table or diagram caption")}
            </>
          )}
          <div className="my-1 h-px bg-evergreen-900/10" aria-hidden="true" />
          {item("Table", Table2, () => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run())}
          {onInsertOp && (
            <>
              <div className="my-1 h-px bg-evergreen-900/10" aria-hidden="true" />
              {item("Addition (column)", Calculator, () => onInsertOp("add"), "A vertical addition with carrying")}
              {item("Subtraction (column)", Calculator, () => onInsertOp("subtract"), "A vertical subtraction with borrowing")}
              {item("Multiplication (column)", Calculator, () => onInsertOp("multiply"), "A vertical multiplication")}
              {item("Long division", Calculator, () => onInsertOp("divide"), "Long division with quotient and remainder")}
            </>
          )}
          {allowDiagrams && onInsertDiagram && (
            <>
              {item("Graph", ChartLine, () => onInsertDiagram("graph"), "Insert an editable mathematical graph")}
              {item("Geometry", Triangle, () => onInsertDiagram("geometry"), "Insert an editable geometric construction")}
              {item("Statistics chart", ChartBar, () => onInsertDiagram("statistics"), "Insert an editable statistics chart")}
              {item("Data table", Table, () => onInsertDiagram("data_table"), "Insert an editable data table")}
            </>
          )}
        </div>
      )}

      {menu === "format" && (
        <div role="menu" aria-label="Format" className="absolute left-2 top-full z-30 w-64 space-y-1.5 rounded-lg border border-evergreen-900/15 bg-white p-2 shadow-xl">
          <div className="flex flex-wrap gap-1">
            <button type="button" className={`${btn} ${editor.isActive("heading", { level: 2 }) ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleHeading({ level: 2 }).run()} title="Heading">
              H2
            </button>
            <button type="button" className={`${btn} ${editor.isActive("heading", { level: 3 }) ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleHeading({ level: 3 }).run()} title="Sub-heading">
              H3
            </button>
            <button type="button" className={`${btn} ${editor.isActive("blockquote") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleBlockquote().run()} title="Quote">
              ❝
            </button>
          </div>
          <div className="flex flex-wrap gap-1">
            <button type="button" className={btn} onClick={() => editor.chain().focus().setTextAlign("left").run()} title="Align left" aria-label="Align left">⇤</button>
            <button type="button" className={btn} onClick={() => editor.chain().focus().setTextAlign("center").run()} title="Align centre" aria-label="Align centre">↔</button>
            <button type="button" className={btn} onClick={() => editor.chain().focus().setTextAlign("right").run()} title="Align right" aria-label="Align right">⇥</button>
            <button type="button" className={`${btn} ${editor.isActive("strike") ? btnActive : ""}`} onClick={() => editor.chain().focus().toggleStrike().run()} title="Strikethrough" aria-label="Strikethrough">
              S
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              className="h-8 flex-1 rounded-md border border-evergreen-900/15 bg-white px-1 text-[13px]"
              aria-label="Font family"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value;
                if (value) editor.chain().focus().setFontFamily(value).run();
                else editor.chain().focus().unsetFontFamily().run();
              }}
            >
              <option value="">Font</option>
              <option value="'Public Sans', sans-serif">Sans</option>
              <option value="Georgia, serif">Serif</option>
              <option value="'Courier New', monospace">Mono</option>
            </select>
            <select
              className="h-8 flex-1 rounded-md border border-evergreen-900/15 bg-white px-1 text-[13px]"
              aria-label="Font size"
              defaultValue=""
              onChange={(event) => {
                const value = event.target.value;
                const commands = editor.commands as unknown as { setFontSize: (size: string) => void; unsetFontSize: () => void };
                editor.chain().focus().run();
                if (value) commands.setFontSize(value);
                else commands.unsetFontSize();
              }}
            >
              <option value="">Size</option>
              <option value="0.85rem">Small</option>
              <option value="1rem">Normal</option>
              <option value="1.15rem">Large</option>
              <option value="1.35rem">XL</option>
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-ink-soft">
            <label className="inline-flex items-center gap-1" title="Text colour">
              A<input type="color" aria-label="Text colour" className="h-7 w-7 cursor-pointer rounded border border-evergreen-900/15" onChange={(event) => editor.chain().focus().setColor(event.target.value).run()} />
            </label>
            <label className="inline-flex items-center gap-1" title="Highlight colour">
              ▤<input type="color" defaultValue="#fef08a" aria-label="Highlight colour" className="h-7 w-7 cursor-pointer rounded border border-evergreen-900/15" onChange={(event) => editor.chain().focus().setHighlight({ color: event.target.value }).run()} />
            </label>
            <button type="button" className={btn} onClick={() => editor.chain().focus().unsetColor().unsetHighlight().run()} title="Remove colours" aria-label="Remove colours">
              <Eraser className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
          {!compact && (
            <>
              <div className="h-px bg-evergreen-900/10" aria-hidden="true" />
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium text-evergreen-900 hover:bg-evergreen-50"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  onOpenLatex();
                  setMenu(null);
                }}
                title="Write LaTeX source (optional)"
              >
                <Sigma className="h-3.5 w-3.5 text-evergreen-700" aria-hidden="true" />
                LaTeX source (advanced)
              </button>
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-[13px] font-medium text-red-700 hover:bg-red-50"
                onMouseDown={(event) => event.preventDefault()}
                onClick={() => {
                  editor.chain().focus().unsetAllMarks().clearNodes().run();
                  setMenu(null);
                }}
                title="Clear formatting of the selection"
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Clear formatting
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
