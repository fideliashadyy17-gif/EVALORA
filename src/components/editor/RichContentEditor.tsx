"use client";

import { emptyDoc, textToDoc, type RichDoc } from "@/lib/content";
import { mathInputManager, type MathInputTarget } from "@/lib/mathInputManager";
import type { PlainMathInsertion } from "./plainMathKeyboard";
import { Extension } from "@tiptap/core";
import Color from "@tiptap/extension-color";
import FontFamily from "@tiptap/extension-font-family";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Link from "@tiptap/extension-link";
import Table from "@tiptap/extension-table";
import TableCell from "@tiptap/extension-table-cell";
import TableHeader from "@tiptap/extension-table-header";
import TableRow from "@tiptap/extension-table-row";
import TextAlign from "@tiptap/extension-text-align";
import TextStyle from "@tiptap/extension-text-style";
import Underline from "@tiptap/extension-underline";
import { BubbleMenu, EditorContent, useEditor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { MathInputEditor } from "@/components/math/MathInputEditor";
import { EditorToolbar } from "./EditorToolbar";
import { toLatex, mathInputProblems, type MathNode } from "@/lib/mathInput";
import { latexToNodes } from "@/lib/mathReopen";
import { MathBlock, MathInline } from "./mathNodes";
import { VideoEmbed, type VideoEditRequest } from "./videoNodes";
import { MathOp, emptyMathOp, type MathOpKind } from "./mathOpNode";
import { formatVideoTime, parseVideoUrl, videoEmbedNode, videoThumbnailUrl, withVideoRange, type VideoEmbed as VideoEmbedData } from "@/lib/videoEmbed";
import { IbBlank, IbDrop } from "./ibInteractiveNodes";
import { ibSlotIdsInDoc } from "@/lib/ibInteractive";
import { DataTableBlock, GeometryBlock, GraphBlock, StatsBlock, emptyDiagramSpec, type DiagramKind, type DiagramSpec } from "./diagramNodes";
import { DiagramEditorDialog } from "./DiagramEditorDialog";

type Mode = "text" | "math";

const DIAGRAM_NODE_NAMES: Record<DiagramKind, string> = {
  graph: "graphBlock",
  geometry: "geometryBlock",
  statistics: "statsBlock",
  data_table: "dataTableBlock",
};

function diagramNodeName(kind: DiagramKind): string {
  return DIAGRAM_NODE_NAMES[kind];
}

/** Font-size mark support (TextStyle attribute). */
const FontSize = Extension.create({
  name: "fontSize",
  addOptions() {
    return { types: ["textStyle"] };
  },
  addGlobalAttributes() {
    return [
      {
        types: this.options.types,
        attributes: {
          fontSize: {
            default: null,
            parseHTML: (el: HTMLElement) => el.style.fontSize || null,
            renderHTML: (attrs: Record<string, unknown>) =>
              attrs.fontSize ? { style: `font-size: ${String(attrs.fontSize)}` } : {},
          },
        },
      },
    ];
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  addCommands(): any {
    return {
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      setFontSize: (fontSize: string) => ({ chain }: any) => chain().setMark("textStyle", { fontSize }).run(),
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      unsetFontSize: () => ({ chain }: any) =>
        chain().setMark("textStyle", { fontSize: null }).removeEmptyTextStyle().run(),
    };
  },
});

const RichImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      width: {
        default: 80,
        parseHTML: (el: HTMLElement) => Number(el.getAttribute("data-width") ?? 80),
        renderHTML: (attrs: Record<string, unknown>) => ({
          "data-width": attrs.width ?? 80,
          style: `max-width:${Number(attrs.width ?? 80)}%`,
        }),
      },
    };
  },
});

const btn =
  "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-md border border-evergreen-900/15 bg-white px-1.5 text-[13px] font-medium text-evergreen-950 hover:bg-evergreen-50 disabled:opacity-40";

export interface UploadResult {
  url?: string;
  error?: string;
}

const RCE_EXTENSIONS = [
  StarterKit.configure({ heading: { levels: [2, 3] } }),
  Underline,
  TextStyle,
  Color,
  Highlight.configure({ multicolor: true }),
  FontFamily,
  FontSize,
  TextAlign.configure({ types: ["heading", "paragraph"] }),
  Link.configure({ openOnClick: false, autolink: true }),
  RichImage.configure({ inline: false, allowBase64: false }),
  Table.configure({ resizable: false }),
  TableRow,
  TableHeader,
  TableCell,
  MathInline,
  MathBlock,
  GraphBlock,
  GeometryBlock,
  StatsBlock,
  DataTableBlock,
  VideoEmbed,
  MathOp,
  IbBlank,
  IbDrop,
];

export function RichContentEditor({
  value,
  onChange,
  compact = false,
  uploadImage,
  ariaLabel,
  allowDiagrams = true,
  allowImages = true,
  allowLinks = true,
  allowOperations = true,
  placeholder,
  minHeight,
  targetId: explicitTargetId,
  questionId,
  fieldId,
  targetLabel,
  onSlotCreated,
  onSlotEdit,
  onInsertSlotReady,
}: {
  value: RichDoc | null;
  onChange: (doc: RichDoc) => void;
  compact?: boolean;
  uploadImage?: (file: File) => Promise<UploadResult>;
  ariaLabel?: string;
  /** Graph, geometry, statistics and table builders (teachers). */
  allowDiagrams?: boolean;
  allowImages?: boolean;
  allowLinks?: boolean;
  /**
   * Traditional column calculations. On for a composition sheet and for a
   * teacher authoring a Primary problem; off where a calculation block would
   * make no sense (an option row, a short comment).
   */
  allowOperations?: boolean;
  placeholder?: string;
  minHeight?: string;
  /**
   * Central math-keyboard routing (candidate written answers): this editor
   * registers as an active target so the shared symbol keyboard inserts at
   * ITS caret instead of falling through to another field of the question.
   */
  targetId?: string;
  questionId?: string;
  fieldId?: string;
  targetLabel?: string;
  /** Called after a new inline blank/drop node is inserted at the caret. */
  onSlotCreated?: (id: string, kind: "blank" | "drop") => void;
  onSlotEdit?: (id: string, kind: "blank" | "drop") => void;
  /** Shares the caret-aware insertion command with an external visual panel. */
  onInsertSlotReady?: (insert: (kind: "blank" | "drop") => void) => void;
}) {
  const autoTargetId = useId();
  const resolvedTargetId =
    explicitTargetId ?? (questionId && fieldId ? `${questionId}:${fieldId}` : (fieldId ?? autoTargetId));
  const [mode, setMode] = useState<Mode>("text");
  const [showKeyboard, setShowKeyboard] = useState(false);
  const [mathNodes, setMathNodes] = useState<MathNode[]>([]);
  const [mathProblems, setMathProblems] = useState<string[]>([]);
  const [editingPos, setEditingPos] = useState<number | null>(null);
  const [editingDisplay, setEditingDisplay] = useState(false);
  const [switchMsg, setSwitchMsg] = useState<string | null>(null);
  const [showLinkRow, setShowLinkRow] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const [showImageUrlRow, setShowImageUrlRow] = useState(false);
  const [showVideoRow, setShowVideoRow] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoTitle, setVideoTitle] = useState("");
  const [videoStart, setVideoStart] = useState("0");
  const [videoEnd, setVideoEnd] = useState("0");
  const [videoEditPos, setVideoEditPos] = useState<number | null>(null);
  const [videoError, setVideoError] = useState<string | null>(null);
  const videoRef = useRef({ videoUrl, videoTitle, videoStart, videoEnd, videoEditPos });
  videoRef.current = { videoUrl, videoTitle, videoStart, videoEnd, videoEditPos };
  const [imageUrl, setImageUrl] = useState("");
  const [uploadBusy, setUploadBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [diagramEdit, setDiagramEdit] = useState<{ pos: number; kind: DiagramKind; spec: DiagramSpec } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const initialDoc = useMemo(() => value ?? emptyDoc(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const onSlotCreatedRef = useRef(onSlotCreated);
  onSlotCreatedRef.current = onSlotCreated;


  const isInternalUpdateRef = useRef(false);
  const lastEmittedRef = useRef<string>("");

  const openMathEditor = (pos: number, latex: string, display: boolean) => {
    setEditingPos(pos);
    setEditingDisplay(display);
    // Existing (possibly hand-written) LaTeX is parsed into the structured
    // document so the author can click into its slots. Anything the parser does
    // not recognise survives as literal text, so nothing is ever lost.
    setMathNodes(latexToNodes(latex));
    setMode("math");
    setShowKeyboard(true);
    setSwitchMsg(null);
  };

  const openMathEditorRef = useRef(openMathEditor);
  openMathEditorRef.current = openMathEditor;
  const openDiagramRef = useRef<(pos: number, kind: DiagramKind, spec: unknown) => void>(() => {});
  openDiagramRef.current = (pos: number, kind: DiagramKind, spec: unknown) => {
    setDiagramEdit({ pos, kind, spec: spec as DiagramSpec });
  };

  /**
   * The writing surface has a floor, not just a ceiling.
   *
   * Without one the editor shrank to the height of whatever was in it — an
   * empty prompt box was about three lines tall, and the most-used surface in
   * the product looked like a text input rather than the place a question is
   * written. `compact` option rows keep a smaller floor. A caller can override
   * either.
   */
  const surfaceMinHeight = minHeight ?? (compact ? "4.5rem" : "14rem");

  const editorProps = useMemo(
    () => ({
      attributes: {
        "aria-label": ariaLabel ?? "Content editor",
        ...(placeholder ? { "data-placeholder": placeholder } : {}),
        style: `min-height:${surfaceMinHeight}`,
        // Contain the caret's focus ring in the writing area. The shell cannot
        // clip it (the toolbar is `sticky`, and `overflow: hidden` would kill
        // the sticky positioning), and an un-offset ring bled over the
        // toolbar's edge next to Bulleted list.
        class: "tiptap",
      },
    }),
    [ariaLabel, placeholder, surfaceMinHeight],
  );

  const editor = useEditor({
    immediatelyRender: false,
    extensions: RCE_EXTENSIONS,
    content: initialDoc as never,
    editorProps,
    onUpdate: ({ editor }) => {
      const json = editor.getJSON() as RichDoc;
      lastEmittedRef.current = JSON.stringify(json);
      isInternalUpdateRef.current = true;
      onChangeRef.current(json);
    },
    onFocus: () => {
      // The candidate is working HERE: make this editor the authoritative
      // target for the shared mathematical keyboard.
      mathInputManager.setActiveTarget(resolvedTargetId);
    },
    onCreate: ({ editor }) => {
      const storage = editor.storage as unknown as Record<string, { onEditRequest?: unknown }>;
      if (storage.mathInline) {
        storage.mathInline.onEditRequest = (pos: number, latex: string, display: boolean) => {
          openMathEditorRef.current?.(pos, latex, display);
        };
      }
      if (storage.mathBlock) {
        storage.mathBlock.onEditRequest = (pos: number, latex: string, display: boolean) => {
          openMathEditorRef.current?.(pos, latex, display);
        };
      }
      for (const name of ["graphBlock", "geometryBlock", "statsBlock", "dataTableBlock"]) {
        if (storage[name]) {
          storage[name].onEditRequest = (pos: number, kind: DiagramKind, spec: unknown) => {
            openDiagramRef.current?.(pos, kind, spec);
          };
        }
      }
      if (storage.videoEmbed) {
        (storage.videoEmbed as { onEditRequest?: VideoEditRequest }).onEditRequest = (pos: number) => {
          const attrs = editor.state.doc.nodeAt(pos)?.attrs ?? {};
          setVideoUrl(attrs.videoId
            ? (attrs.provider === "vimeo" ? `https://vimeo.com/${attrs.videoId}` : `https://www.youtube.com/watch?v=${attrs.videoId}`)
            : "");
          setVideoTitle(String(attrs.title ?? ""));
          setVideoStart(String(Number(attrs.start ?? 0) || 0));
          setVideoEnd(String(Number(attrs.end ?? 0) || 0));
          setVideoEditPos(pos);
          setVideoError(null);
          setShowVideoRow(true);
        };
      }
      for (const name of ["ibBlank", "ibDrop"]) {
        if (storage[name]) {
          (storage[name] as { onSlotEdit?: (id: string, kind: "blank" | "drop") => void }).onSlotEdit = (id, kind) => {
            onSlotEdit?.(id, kind);
          };
        }
      }
    },
  });

  useEffect(() => {
    if (!editor || editor.isDestroyed || !onInsertSlotReady) return;
    onInsertSlotReady((kind) => {
      const taken = new Set(ibSlotIdsInDoc(editor.getJSON() as RichDoc));
      const prefix = kind === "drop" ? "d" : "b";
      let n = 1;
      while (taken.has(`${prefix}${n}`)) n += 1;
      const id = `${prefix}${n}`;
      editor.chain().focus().insertContent({
        type: kind === "drop" ? "ibDrop" : "ibBlank",
        attrs: { id, label: kind === "drop" ? "Drop here" : "Answer", width: 8, capacity: 1 },
      }).run();
      onSlotCreatedRef.current?.(id, kind);
    });
  }, [editor, onInsertSlotReady]);

  // Plain-text insertion for the shared math keyboard: insert at the live
  // ProseMirror selection (tiptap replaces any active selection with the
  // content), then leave the caret after the inserted run so text and math
  // keep interleaving at the cursor.
  const applyRichInsertion = useCallback(
    (ins: PlainMathInsertion) => {
      if (!editor || editor.isDestroyed) return;
      editor.chain().focus().insertContent({ type: "text", text: ins.text }).run();
    },
    [editor],
  );
  const applyRichInsertionRef = useRef(applyRichInsertion);
  applyRichInsertionRef.current = applyRichInsertion;

  // Register with the platform-wide central math input manager (see
  // src/lib/mathInputManager.ts). Unregisters on unmount so navigation
  // between questions can never leave a stale target behind.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    const target: MathInputTarget = {
      id: resolvedTargetId,
      questionId,
      fieldId,
      label: targetLabel ?? ariaLabel ?? "Written answer",
      variant: "full",
      getElement: () => editor.view.dom as unknown as HTMLTextAreaElement,
      getValue: () => editor.getText(),
      setValue: (next) => {
        const doc = textToDoc(next);
        isInternalUpdateRef.current = true;
        lastEmittedRef.current = JSON.stringify(doc);
        editor.commands.setContent(doc, false);
        onChangeRef.current(doc);
      },
      applyInsertion: (ins) => applyRichInsertionRef.current(ins),
      focus: (start, end) => {
        const chain = editor.chain().focus();
        if (typeof start === "number") chain.setTextSelection({ from: start, to: end ?? start });
        chain.run();
      },
      getSelection: () => ({ start: editor.state.selection.from, end: editor.state.selection.to }),
    };
    return mathInputManager.register(target);
  }, [editor, resolvedTargetId, questionId, fieldId, targetLabel, ariaLabel]);

  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    // CRITICAL: NEVER overwrite or reset editor content while the user has focus / is typing!
    if (editor.isFocused) return;
    if (isInternalUpdateRef.current) {
      isInternalUpdateRef.current = false;
      return;
    }
    if (!value) return;
    const valueStr = JSON.stringify(value);
    if (valueStr === lastEmittedRef.current) return;
    try {
      const current = editor.getJSON();
      const currentStr = JSON.stringify(current);
      if (currentStr !== valueStr) {
        lastEmittedRef.current = valueStr;
        editor.commands.setContent(value, false);
      }
    } catch {
      // Ignore serialization differences
    }
  }, [value, editor]);

  if (!editor) {
    return <div className="rce-shell p-4 text-sm text-ink-soft">Loading editor…</div>;
  }
  const ed = editor; // narrowed, non-null alias for use inside closures

  const isMathSelected = editor.isActive("mathInline") || editor.isActive("mathBlock");
  const isImageSelected = editor.isActive("image");
  const inTable = editor.isActive("table");

  function insertMathNode(latex: string, display: boolean) {
    ed.chain().focus().insertContent({ type: display ? "mathBlock" : "mathInline", attrs: { latex } }).run();
    setEditingPos(null);
  }

  /**
   * Insert a real diagram node and immediately open its builder. The node keeps
   * the whole specification, so reopening the question reopens the same graph,
   * construction, chart or table for editing rather than showing a flattened
   * picture.
   */
  function insertDiagram(kind: DiagramKind) {
    const spec = emptyDiagramSpec(kind);
    const before = ed.state.selection.from;
    ed.chain().focus().insertContent({
      type: diagramNodeName(kind),
      attrs: { spec },
    }).run();
    const pos = Math.max(0, Math.min(before, ed.state.doc.content.size - 1));
    setDiagramEdit({ pos, kind, spec });
  }

  function saveDiagram(spec: DiagramSpec) {
    if (!diagramEdit) return;
    const name = diagramNodeName(diagramEdit.kind);
    const node = ed.state.doc.nodeAt(diagramEdit.pos);
    if (node && node.type.name === name) {
      ed.chain().setNodeSelection(diagramEdit.pos).updateAttributes(node.type.name, { spec }).focus().run();
    } else {
      ed.chain().focus().insertContent({ type: name, attrs: { spec } }).run();
    }
    setDiagramEdit(null);
  }

  function applyMathNode(latex: string): boolean {
    if (editingPos == null) return false;
    const node = ed.state.doc.nodeAt(editingPos);
    if (!node || (node.type.name !== "mathInline" && node.type.name !== "mathBlock")) return false;
    ed.chain().setNodeSelection(editingPos).updateAttributes(node.type.name, { latex }).focus().run();
    setEditingPos(null);
    setMathNodes([]);
    return true;
  }

  /**
   * Write the structured mathematics back into the document.
   *
   * Unfinished slots are refused rather than saved: a formula that still shows
   * a □ would print as a hole in a real examination. The author is told which
   * slots are outstanding instead of being silently blocked.
   */
  function commitMath(nodes: MathNode[], display: boolean) {
    const problems = mathInputProblems(nodes);
    if (problems.length) {
      setSwitchMsg(`Finish the formula before saving it: ${problems.join(" ")}`);
      return;
    }
    const clean = toLatex(nodes, { strict: true }).trim();
    if (!clean) return;
    setSwitchMsg(null);
    if (!applyMathNode(clean)) insertMathNode(clean, display);
    setMode("text");
    setShowKeyboard(false);
  }

  async function onFileChosen(file: File | null) {
    if (!file || !uploadImage) return;
    setUploadBusy(true);
    setUploadError(null);
    const res = await uploadImage(file);
    setUploadBusy(false);
    if (res.error || !res.url) {
      setUploadError(res.error ?? "Upload failed.");
      return;
    }
    ed.chain().focus().setImage({ src: res.url, alt: "" }).updateAttributes("image", { width: 70 }).run();
  }

  function currentMathNode(): { pos: number; latex: string; display: boolean } | null {
    const sel = ed.state.selection;
    const node = ed.state.doc.nodeAt(sel.from);
    if (node && (node.type.name === "mathInline" || node.type.name === "mathBlock")) {
      return { pos: sel.from, latex: String(node.attrs.latex ?? ""), display: node.type.name === "mathBlock" };
    }
    return null;
  }

  function toggleMathDisplay() {
    const cur = currentMathNode();
    if (!cur) return;
    ed.chain().focus().deleteSelection().insertContent({
      type: cur.display ? "mathInline" : "mathBlock",
      attrs: { latex: cur.latex },
    }).run();
  }

  return (
    <div className={`rce-shell ${compact ? "rce-compact" : ""}`} data-target-id={resolvedTargetId}>
      <EditorToolbar
        editor={ed}
        compact={compact}
        allowDiagrams={allowDiagrams}
        allowImages={allowImages}
        allowLinks={allowLinks}
        uploadBusy={uploadBusy}
        onInsertEquation={() => {
          setEditingPos(null);
          setEditingDisplay(false);
          setMathNodes([]);
          setShowKeyboard(true);
          setMode("math");
        }}
        onOpenLatex={() => {
          // LaTeX is now the optional source view INSIDE the visual editor —
          // same place, one click, no mode to get lost in.
          setShowKeyboard(true);
          setMode("math");
        }}
        onInsertDiagram={allowDiagrams ? insertDiagram : undefined}
        onUploadImage={uploadImage && allowImages ? () => fileRef.current?.click() : undefined}
        onToggleImageUrl={() => setShowImageUrlRow((current) => !current)}
        onInsertVideo={() => {
          setVideoError(null);
          setVideoEditPos(null);
          setShowVideoRow((current) => !current);
        }}
        onInsertSlot={(kind) => {
          if (!ed || ed.isDestroyed) return;
          const taken = new Set(ibSlotIdsInDoc(ed.getJSON() as RichDoc));
          const prefix = kind === "drop" ? "d" : "b";
          let n = 1;
          while (taken.has(`${prefix}${n}`)) n += 1;
          const id = `${prefix}${n}`;
          ed.chain().focus().insertContent({
            type: kind === "drop" ? "ibDrop" : "ibBlank",
            attrs: { id, label: kind === "drop" ? "Drop here" : "Answer", width: 8, capacity: 1 },
          }).run();
          onSlotCreated?.(id, kind);
        }}
        onInsertOp={allowOperations ? (kind: MathOpKind) => {
          // Inserted at the live selection like any other block, then left
          // selected so the candidate can start typing digits immediately.
          ed.chain().focus().insertContent({ type: "mathOp", attrs: emptyMathOp(kind) }).run();
        } : undefined}
        onToggleLink={() => {
          setShowLinkRow((current) => !current);
          setLinkUrl(String(ed.getAttributes("link").href ?? ""));
        }}
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif"
        className="hidden"
        onChange={(event) => {
          void onFileChosen(event.target.files?.[0] ?? null);
          event.target.value = "";
        }}
      />

      {/* The mixed-content document — always visible and editable */}
      <div
        className="rce-editor"
        onClick={() => {
          // Clicking the shell (not the text) puts the caret at the end so a
          // teacher who clicks the blank area below a paragraph can type.
          if (ed && !ed.isFocused) ed.commands.focus("end");
        }}
      >
        <EditorContent editor={ed} />
      </div>

      {uploadError && (
        <p className="border-t border-red-200 bg-red-50 px-3 py-2 text-[13px] text-red-800">{uploadError}</p>
      )}

      {showLinkRow && allowLinks && (
        <div className="flex items-center gap-2 border-t border-evergreen-900/10 px-3 py-2">
          <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} placeholder="https://…" className="h-8 flex-1 rounded-md border border-evergreen-900/20 px-2 text-sm" aria-label="Link URL" />
          <button type="button" className={btn} onClick={() => { if (linkUrl.trim()) ed.chain().focus().setLink({ href: linkUrl.trim() }).run(); setShowLinkRow(false); }}>Apply link</button>
          <button type="button" className={btn} onClick={() => { ed.chain().focus().unsetLink().run(); setShowLinkRow(false); }}>Remove</button>
        </div>
      )}
      {showVideoRow && (
        <VideoLinkRow
          url={videoUrl}
          setUrl={(v) => { setVideoUrl(v); setVideoError(null); }}
          title={videoTitle}
          setTitle={setVideoTitle}
          start={videoStart}
          setStart={setVideoStart}
          end={videoEnd}
          setEnd={setVideoEnd}
          error={videoError}
          setError={setVideoError}
          editing={videoEditPos !== null}
          onCancel={() => { setShowVideoRow(false); setVideoEditPos(null); setVideoError(null); }}
          onInsert={(embed) => {
            const node = videoEmbedNode(embed, videoTitle.trim() || embed.title);
            const pos = videoRef.current.videoEditPos;
            if (typeof pos === "number") {
              ed.chain().focus().deleteRange({ from: pos, to: pos + 1 }).insertContentAt(pos, node).run();
            } else {
              ed.chain().focus().insertContent(node).run();
            }
            setVideoUrl("");
            setVideoTitle("");
            setVideoStart("0");
            setVideoEnd("0");
            setVideoEditPos(null);
            setVideoError(null);
            setShowVideoRow(false);
          }}
        />
      )}

      {showImageUrlRow && allowImages && (
        <div className="flex items-center gap-2 border-t border-evergreen-900/10 px-3 py-2">
          <input value={imageUrl} onChange={(event) => setImageUrl(event.target.value)} placeholder="https://…/diagram.png" className="h-8 flex-1 rounded-md border border-evergreen-900/20 px-2 text-sm" aria-label="Image URL" />
          <button type="button" className={btn} onClick={() => { if (imageUrl.trim()) ed.chain().focus().setImage({ src: imageUrl.trim() }).updateAttributes("image", { width: 70 }).run(); setImageUrl(""); setShowImageUrlRow(false); }}>Insert image</button>
        </div>
      )}

      {switchMsg && (
        <p role="status" className="border-t border-amber-200 bg-amber-50 px-3 py-2 text-[13px] text-amber-900">{switchMsg}</p>
      )}

      {/*
        Mathematical editor panel.
        Kept mounted and toggled with `hidden`: Tiptap's BubbleMenu/Tippy moves
        its DOM node to <body>, so conditionally inserting a previous sibling
        makes React insert before a node that is no longer a child of this shell.
      */}
      <div className="border-t border-evergreen-900/10 bg-white" hidden={!showKeyboard || mode !== "math"}>
        <div className="flex flex-wrap items-center gap-2 border-b border-evergreen-900/10 bg-cream/60 px-3 py-2">
          <span className="text-[12px] font-semibold text-evergreen-950">
            {editingPos != null ? "Editing this equation" : "New equation"}
          </span>
          {editingPos != null && (
            <button
              type="button"
              className="text-[11px] font-medium text-evergreen-800 underline-offset-2 hover:underline"
              onClick={() => {
                setEditingPos(null);
                setMathNodes([]);
                setMode("text");
              }}
            >
              cancel
            </button>
          )}
          <div className="ml-auto flex items-center gap-1.5">
            <label className="inline-flex items-center gap-1 text-[11px] font-medium text-evergreen-900">
              <input
                type="checkbox"
                checked={editingDisplay}
                onChange={(event) => setEditingDisplay(event.target.checked)}
                className="h-4 w-4 accent-evergreen-700"
              />
              Own line
            </label>
            <button
              type="button"
              className={`${btn} !bg-evergreen-700 !text-white font-semibold hover:!bg-evergreen-800 disabled:!opacity-50`}
              disabled={mathProblems.length > 0 || mathNodes.length === 0}
              title={mathProblems.length ? mathProblems.join(" ") : "Insert this equation"}
              onClick={() => commitMath(mathNodes, editingDisplay)}
            >
              {editingPos != null ? "Apply" : "Insert"}
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                setMathNodes([]);
                setSwitchMsg(null);
              }}
              title="Clear the editor"
            >
              Clear
            </button>
            <button
              type="button"
              className={btn}
              onClick={() => {
                setShowKeyboard(false);
                setMode("text");
                setEditingPos(null);
              }}
              title="Close the mathematical editor"
            >
              Done
            </button>
          </div>
        </div>
        <MathInputEditor
          value={mathNodes}
          onChange={setMathNodes}
          onProblemsChange={setMathProblems}
          density={compact ? "compact" : "comfortable"}
          previewSize={compact ? "sm" : "md"}
          ariaLabel="Equation editor"
          suggested={["frac", "power", "sqrt", "paren", "pi", "int"]}
        />
      </div>

      {/*
        Stable host-node anchor before the BubbleMenus. Tippy detaches/moves
        BubbleMenu roots, so they must never be React's insertion anchor for
        preceding conditional siblings.
      */}
      <div aria-hidden="true" data-rce-bubble-menu-anchor="" />

      {/* Bubble menus */}
      <BubbleMenu
        editor={editor}
        shouldShow={() => isMathSelected}
        tippyOptions={{ duration: 120 }}
        className="flex items-center gap-1 rounded-lg border border-evergreen-900/20 bg-white p-1 shadow-lg"
      >
        <button type="button" className={btn} onClick={() => { const c = currentMathNode(); if (c) openMathEditor(c.pos, c.latex, c.display); }}>✎ Edit</button>
        <button type="button" className={btn} onClick={toggleMathDisplay}>Inline/display</button>
        <button type="button" className={`${btn} text-red-700`} onClick={() => editor.chain().focus().deleteSelection().run()}>Delete</button>
      </BubbleMenu>

      <BubbleMenu
        editor={editor}
        shouldShow={() => isImageSelected}
        tippyOptions={{ duration: 120 }}
        className="flex max-w-[92vw] flex-wrap items-center gap-1 rounded-lg border border-evergreen-900/20 bg-white p-1.5 shadow-lg"
      >
        {[30, 50, 70, 100].map((w) => (
          <button key={w} type="button" className={btn} onClick={() => editor.chain().focus().updateAttributes("image", { width: w }).run()}>{w}%</button>
        ))}
        <input
          key={`alt-${editor.state.selection.from}`}
          defaultValue={String(editor.getAttributes("image").alt ?? "")}
          placeholder="Alt text (accessibility)"
          className="h-8 w-40 rounded-md border border-evergreen-900/20 px-2 text-xs"
          onBlur={(e) => editor.chain().updateAttributes("image", { alt: e.target.value }).run()}
        />
        <input
          key={`cap-${editor.state.selection.from}`}
          defaultValue={String(editor.getAttributes("image").title ?? "")}
          placeholder="Caption"
          className="h-8 w-32 rounded-md border border-evergreen-900/20 px-2 text-xs"
          onBlur={(e) => editor.chain().updateAttributes("image", { title: e.target.value }).run()}
        />
        <button type="button" className={`${btn} text-red-700`} onClick={() => editor.chain().focus().deleteSelection().run()}>Delete</button>
      </BubbleMenu>

      <BubbleMenu
        editor={editor}
        shouldShow={() => inTable}
        tippyOptions={{ duration: 120 }}
        className="flex max-w-[92vw] flex-wrap items-center gap-1 rounded-lg border border-evergreen-900/20 bg-white p-1 shadow-lg"
      >
        <button type="button" className={btn} onClick={() => editor.chain().focus().addRowAfter().run()}>Row +</button>
        <button type="button" className={btn} onClick={() => editor.chain().focus().addColumnAfter().run()}>Col +</button>
        <button type="button" className={btn} onClick={() => editor.chain().focus().deleteRow().run()}>Row −</button>
        <button type="button" className={btn} onClick={() => editor.chain().focus().deleteColumn().run()}>Col −</button>
        <button type="button" className={btn} onClick={() => editor.chain().focus().toggleHeaderRow().run()}>Header row</button>
        <button type="button" className={`${btn} text-red-700`} onClick={() => editor.chain().focus().deleteTable().run()}>Delete table</button>
      </BubbleMenu>

      {diagramEdit && (
        <DiagramEditorDialog
          kind={diagramEdit.kind}
          initial={diagramEdit.spec}
          onSave={saveDiagram}
          onClose={() => setDiagramEdit(null)}
        />
      )}
    </div>
  );
}

/**
 * Paste a YouTube / Vimeo link: validate it, show a preview, choose the start
 * and end of the clip, and insert a clean in-exam player (never raw HTML).
 */
function VideoLinkRow({
  url, setUrl, title, setTitle, start, setStart, end, setEnd,
  error, setError, editing, onCancel, onInsert,
}: {
  url: string; setUrl: (v: string) => void;
  title: string; setTitle: (v: string) => void;
  start: string; setStart: (v: string) => void;
  end: string; setEnd: (v: string) => void;
  error: string | null; setError: (v: string | null) => void;
  editing: boolean; onCancel: () => void; onInsert: (embed: VideoEmbedData) => void;
}) {
  const parsed = parseVideoUrl(url);
  const thumb = parsed.ok && parsed.embed ? videoThumbnailUrl(parsed.embed) : null;
  const sec = (v: string) => {
    const clean = v.trim().toLowerCase();
    if (/^\d+$/.test(clean)) return Math.min(86_400, Number(clean));
    const m = clean.match(/^(?:(\d+):)?(\d{1,2}):(\d{2})$/);
    if (m) return Math.min(86_400, Number(m[1] ?? 0) * 3600 + Number(m[2]) * 60 + Number(m[3]));
    return NaN;
  };
  const startSec = sec(start);
  const endSec = end.trim() ? sec(end) : 0;

  const submit = () => {
    if (!parsed.ok || !parsed.embed) {
      setError(parsed.error ?? "That video cannot be embedded.");
      return;
    }
    if (!Number.isFinite(startSec) || startSec < 0 || (!end.trim() ? false : (!Number.isFinite(endSec) || endSec <= startSec))) {
      setError("Start and end must be times such as 0:30 or 90 seconds, with the end after the start.");
      return;
    }
    // Rebuild the player URL from the validated id + range; never from the pasted text.
    const embed = withVideoRange({ ...parsed.embed, title: title.trim().slice(0, 200) }, startSec, endSec);
    onInsert(embed);
  };

  return (
    <div className="space-y-2 border-t border-evergreen-900/10 px-3 py-2" data-video-editor="true">
      <div className="flex items-center gap-2">
        <input
          value={url}
          onChange={(event) => { setUrl(event.target.value); setError(null); }}
          placeholder="Paste a YouTube or Vimeo link…"
          className="h-8 flex-1 rounded-md border border-evergreen-900/20 px-2 text-sm"
          aria-label="Video link"
          aria-invalid={Boolean(error)}
        />
        <button type="button" className={btn} onClick={submit}>
          {editing ? "Update video" : "Insert video"}
        </button>
        <button type="button" className={btn} onClick={onCancel}>Cancel</button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        <label className="text-xs text-evergreen-900">Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Optional caption" className="ml-1 h-8 w-40 rounded-md border border-evergreen-900/20 px-2 text-sm" />
        </label>
        <label className="text-xs text-evergreen-900">Start
          <input value={start} onChange={(e) => setStart(e.target.value)} placeholder="0:00" className="ml-1 h-8 w-20 rounded-md border border-evergreen-900/20 px-2 text-sm" aria-label="Video start time" />
        </label>
        <label className="text-xs text-evergreen-900">End (optional)
          <input value={end} onChange={(e) => setEnd(e.target.value)} placeholder="0:00" className="ml-1 h-8 w-20 rounded-md border border-evergreen-900/20 px-2 text-sm" aria-label="Video end time" />
        </label>
      </div>
      {parsed.ok && parsed.embed ? (
        <div className="flex items-center gap-3 rounded-lg border border-evergreen-900/10 bg-evergreen-50/40 p-2">
          {thumb ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={thumb} alt="Video preview" className="h-14 w-24 rounded object-cover" />
          ) : (
            <span className="grid h-14 w-24 place-items-center rounded bg-evergreen-900 text-xs text-white">Vimeo</span>
          )}
          <div className="min-w-0 text-xs text-evergreen-900">
            <p className="font-semibold">{parsed.embed.provider === "youtube" ? "YouTube" : "Vimeo"} · ID {parsed.embed.videoId}</p>
            <p className="text-ink-soft">
              Clip {formatVideoTime(Number.isFinite(startSec) ? startSec : 0)}
              {endSec > (Number.isFinite(startSec) ? startSec : 0) ? ` – ${formatVideoTime(endSec)}` : " – end"}
              · plays inside the examination, no external links.
            </p>
          </div>
        </div>
      ) : null}
      {error ? <p role="alert" className="text-xs text-red-700">{error}</p> : (
        <p className="text-xs text-ink-soft">Link validated before insertion. YouTube uses the privacy-enhanced player; candidates cannot open YouTube or another page.</p>
      )}
    </div>
  );
}
