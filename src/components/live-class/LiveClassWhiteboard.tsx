"use client";

/**
 * Collaborative mathematical whiteboard.
 *
 * Real notation — equations, fractions, exponents, roots, algebra, axes,
 * graphs and geometry are real objects (KaTeX-rendered math objects,
 * precise vector shapes, text), never Latin-text approximations. The
 * document model is versioned per page, validated on the server and
 * synchronized to classmates through LiveKit data channels (the room
 * refetches on every sync signal) plus persisted rows in
 * live_class_whiteboard_documents.
 *
 * Read-only mode (no permission, or class history) keeps pan/zoom so
 * former participants can review the board, but performs zero writes.
 */

import { Button } from "@/components/ui";
import { MathField, type MathFieldHandle } from "@/components/editor/MathField";
import {
  randomId,
  validateWhiteboardDocument,
  WB_MAX_PAGES,
  type WhiteboardDocument,
  type WbObject,
} from "@/lib/liveClassShared";
import katex from "katex";
import {
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  Hand,
  Lock,
  MousePointer2,
  Pencil,
  Plus,
  Redo2,
  RectangleHorizontal,
  Sigma,
  Trash2,
  Type,
  Undo2,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

type Tool = "select" | "pen" | "eraser" | "line" | "arrow" | "rect" | "circle" | "text" | "math" | "hand";

const PALETTE = ["#111827", "#dc2626", "#2563eb", "#16a34a", "#d97706", "#7c3aed", "#ffffff"];
const WIDTHS = [2, 4, 8, 14];

const WORLD_W = 4000;
const WORLD_H = 3000;

/* TS5.9 does not eliminate union members whose discriminant is a UNION of
   literals ("line" | "arrow") through inline `a || b` checks — guard
   predicates restore exact narrowing. */
function isPath(o: WbObject): o is Extract<WbObject, { type: "path" }> {
  return o.type === "path";
}
function isLineArrow(o: WbObject): o is Extract<WbObject, { type: "line" | "arrow" }> {
  return o.type === "line" || o.type === "arrow";
}
function isRectEllipse(o: WbObject): o is Extract<WbObject, { type: "rect" | "ellipse" }> {
  return o.type === "rect" || o.type === "ellipse";
}
function isTextOrMath(o: WbObject): o is Extract<WbObject, { type: "text" | "math" }> {
  return o.type === "text" || o.type === "math";
}

interface View {
  scale: number;
  tx: number;
  ty: number;
}

export interface LiveClassWhiteboardProps {
  canEdit: boolean;
  readOnlyReason?: string;
  loadPage: (page: number) => Promise<{ document: WhiteboardDocument; version: number } | null>;
  savePage: (
    page: number,
    doc: WhiteboardDocument,
    expectedVersion?: number,
  ) => Promise<{ ok: boolean; version?: number; error?: string }>;
  /** Bumped by the room on incoming data-channel sync → refetch page. */
  syncNonce: number;
  /** Called after a successful local save so the room can broadcast sync. */
  onSaved?: (page: number) => void;
}

export function LiveClassWhiteboard({
  canEdit,
  readOnlyReason,
  loadPage,
  savePage,
  syncNonce,
  onSaved,
}: LiveClassWhiteboardProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  const [page, setPage] = useState(1);
  const [objects, setObjects] = useState<WbObject[]>([]);
  const [version, setVersion] = useState<number | undefined>(undefined);
  const [tool, setTool] = useState<Tool>("pen");
  const [color, setColor] = useState(PALETTE[0]);
  const [width, setWidth] = useState(4);
  const [view, setView] = useState<View>({ scale: 1, tx: 0, ty: 0 });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WbObject | null>(null);
  const [sizes, setSizes] = useState<Record<string, { w: number; h: number }>>({});
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error" | "conflict">("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [clearConfirm, setClearConfirm] = useState(false);
  const [mathDialog, setMathDialog] = useState<{ latex: string; targetId: string | null; at: { x: number; y: number } } | null>(null);
  const [textEditor, setTextEditor] = useState<{ id: string; x: number; y: number; text: string } | null>(null);
  const [loadTick, setLoadTick] = useState(0);

  const undoStack = useRef<WbObject[][]>([]);
  const redoStack = useRef<WbObject[][]>([]);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dirty = useRef(false);
  const objectsRef = useRef(objects);
  objectsRef.current = objects;
  const viewRef = useRef(view);
  viewRef.current = view;
  const gesture = useRef<{
    kind: "draw" | "shape" | "pan" | "move" | null;
    erase?: boolean;
    startScreen?: { x: number; y: number };
    startWorld?: { x: number; y: number };
    path?: number[][];
    object?: WbObject;
    moveId?: string;
    moveOrig?: WbObject;
    panView?: View;
  }>({ kind: null });

  /* ── Page loading ───────────────────────────────────────────────────── */
  const reload = useCallback(
    async (targetPage: number) => {
      try {
        const result = await loadPage(targetPage);
        setObjects(result?.document.objects ?? []);
        setVersion(result?.version);
        undoStack.current = [];
        redoStack.current = [];
        dirty.current = false;
        setSaveState("idle");
        setLoadTick((t) => t + 1);
      } catch {
        setSaveError("Could not load this page.");
      }
    },
    [loadPage],
  );

  useEffect(() => {
    reload(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Remote sync signal from the room (data channel) → refetch if not mid-edit.
  useEffect(() => {
    if (syncNonce === 0) return;
    if (!dirty.current) reload(page).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncNonce]);

  const switchPage = useCallback(
    (next: number) => {
      const clamped = Math.min(WB_MAX_PAGES, Math.max(1, next));
      if (clamped === page) return;
      setPage(clamped);
      setSelectedId(null);
      reload(clamped).catch(() => undefined);
    },
    [page, reload],
  );

  /* ── History + persistence ──────────────────────────────────────────── */

  const pushHistory = useCallback((before: WbObject[]) => {
    undoStack.current.push(JSON.parse(JSON.stringify(before)) as WbObject[]);
    if (undoStack.current.length > 60) undoStack.current.shift();
    redoStack.current = [];
  }, []);

  const scheduleSave = useCallback(() => {
    dirty.current = true;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(async () => {
      const doc: WhiteboardDocument = {
        objects: objectsRef.current,
        background: "grid",
      };
      // Local contract check mirrors the server validator — a client bug
      // fails here instead of producing a rejected request.
      const check = validateWhiteboardDocument(doc);
      if (!check.ok) {
        setSaveState("error");
        setSaveError(check.error);
        return;
      }
      setSaveState("saving");
      const result = await savePage(page, check.document, version);
      if (result.ok) {
        setVersion(result.version);
        dirty.current = false;
        setSaveState("saved");
        setSaveError(null);
        onSaved?.(page);
      } else if (result.error === "The whiteboard changed since you loaded it.") {
        setSaveState("conflict");
        reload(page).catch(() => undefined);
      } else {
        setSaveState("error");
        setSaveError(result.error ?? "Save failed.");
      }
    }, 400);
  }, [page, version, savePage, onSaved, reload]);

  const commit = useCallback(
    (before: WbObject[], after: WbObject[]) => {
      pushHistory(before);
      setObjects(after);
      scheduleSave();
    },
    [pushHistory, scheduleSave],
  );

  const undo = useCallback(() => {
    const prev = undoStack.current.pop();
    if (!prev) return;
    redoStack.current.push(JSON.parse(JSON.stringify(objectsRef.current)) as WbObject[]);
    setObjects(prev);
    scheduleSave();
  }, [scheduleSave]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current.push(JSON.parse(JSON.stringify(objectsRef.current)) as WbObject[]);
    setObjects(next);
    scheduleSave();
  }, [scheduleSave]);

  /* ── Coordinate helpers ─────────────────────────────────────────────── */

  const toWorld = useCallback((clientX: number, clientY: number) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    const v = viewRef.current;
    return {
      x: (clientX - rect.left - v.tx) / v.scale,
      y: (clientY - rect.top - v.ty) / v.scale,
    };
  }, []);

  const hitTest = useCallback(
    (wx: number, wy: number): string | null => {
      const list = objectsRef.current;
      for (let i = list.length - 1; i >= 0; i--) {
        const o = list[i];
        const margin = 8;
        if (o.type === "path") {
          let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
          for (const [px, py] of o.points) {
            minX = Math.min(minX, px); maxX = Math.max(maxX, px);
            minY = Math.min(minY, py); maxY = Math.max(maxY, py);
          }
          if (wx >= minX - margin && wx <= maxX + margin && wy >= minY - margin && wy <= maxY + margin) {
            // Segment-level precision for strokes.
            for (let p = 1; p < o.points.length; p++) {
              const [x1, y1] = o.points[p - 1];
              const [x2, y2] = o.points[p];
              const dx = x2 - x1, dy = y2 - y1;
              const len2 = dx * dx + dy * dy || 1;
              const t = Math.max(0, Math.min(1, ((wx - x1) * dx + (wy - y1) * dy) / len2));
              const ex = x1 + t * dx - wx, ey = y1 + t * dy - wy;
              if (ex * ex + ey * ey <= (o.width / 2 + margin) ** 2) return o.id;
            }
            if (o.points.length === 1) {
              const [px, py] = o.points[0];
              if ((px - wx) ** 2 + (py - wy) ** 2 <= (o.width / 2 + margin) ** 2) return o.id;
            }
            continue;
          }
          continue;
        }
        if (o.type === "line" || o.type === "arrow") {
          const minX = Math.min(o.x1, o.x2) - margin, maxX = Math.max(o.x1, o.x2) + margin;
          const minY = Math.min(o.y1, o.y2) - margin, maxY = Math.max(o.y1, o.y2) + margin;
          if (wx >= minX && wx <= maxX && wy >= minY && wy <= maxY) return o.id;
          continue;
        }
        if (o.type === "rect" || o.type === "ellipse") {
          const x1 = Math.min(o.x, o.x + o.w), x2 = Math.max(o.x, o.x + o.w);
          const y1 = Math.min(o.y, o.y + o.h), y2 = Math.max(o.y, o.y + o.h);
          if (wx >= x1 - margin && wx <= x2 + margin && wy >= y1 - margin && wy <= y2 + margin) return o.id;
          continue;
        }
        // text / math — measured size when available, estimate otherwise
        if (!isTextOrMath(o)) continue;
        const size = sizes[o.id] ?? {
          w: o.type === "text" ? o.text.length * o.size * 0.6 : o.latex.length * 9 * o.scale,
          h: o.type === "text" ? o.size * 1.4 : 44 * o.scale,
        };
        if (wx >= o.x - 4 && wx <= o.x + size.w + 4 && wy >= o.y - 4 && wy <= o.y + size.h + 4)
          return o.id;
      }
      return null;
    },
    [sizes],
  );

  /* ── Pointer interaction ────────────────────────────────────────────── */

  function onPointerDown(e: React.PointerEvent<HTMLCanvasElement>) {
    if (e.button === 1 || (e.button === 0 && tool === "hand")) {
      gesture.current = { kind: "pan", startScreen: { x: e.clientX, y: e.clientY }, panView: { ...view } };
      (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);
      return;
    }
    if (e.button !== 0) return;
    const world = toWorld(e.clientX, e.clientY);
    (e.target as HTMLCanvasElement).setPointerCapture(e.pointerId);

    if (!canEdit) {
      gesture.current = { kind: "pan", startScreen: { x: e.clientX, y: e.clientY }, panView: { ...view } };
      return;
    }

    if (tool === "pen") {
      gesture.current = { kind: "draw", path: [[world.x, world.y]] };
      setDraft({ id: "draft", type: "path", points: [[world.x, world.y]], color, width });
      return;
    }
    if (tool === "line" || tool === "arrow" || tool === "rect" || tool === "circle") {
      const base =
        tool === "line" || tool === "arrow"
          ? ({ id: "draft", type: tool, x1: world.x, y1: world.y, x2: world.x, y2: world.y, color, width } as WbObject)
          : ({ id: "draft", type: tool === "rect" ? "rect" : "ellipse", x: world.x, y: world.y, w: 0, h: 0, color, width, fill: null } as WbObject);
      gesture.current = { kind: "shape", startWorld: world, object: base };
      setDraft(base);
      return;
    }
    if (tool === "eraser") {
      const before = objectsRef.current;
      const hit = hitTest(world.x, world.y);
      if (hit) {
        pushHistory(before);
        setObjects(before.filter((o) => o.id !== hit));
        dirty.current = true;
      }
      gesture.current = { kind: "draw", erase: true };
      return;
    }
    if (tool === "text") {
      const id = randomId();
      setTextEditor({ id, x: world.x, y: world.y, text: "" });
      return;
    }
    if (tool === "math") {
      setMathDialog({ latex: "", targetId: null, at: world });
      return;
    }
    // select
    const hit = hitTest(world.x, world.y);
    setSelectedId(hit);
    if (hit) {
      const orig = objectsRef.current.find((o) => o.id === hit) ?? null;
      gesture.current = { kind: "move", startWorld: world, moveId: hit, moveOrig: orig ?? undefined };
    }
  }

  function onPointerMove(e: React.PointerEvent<HTMLCanvasElement>) {
    const g = gesture.current;
    if (!g.kind) return;
    const world = toWorld(e.clientX, e.clientY);

    if (g.kind === "pan" && g.startScreen && g.panView) {
      setView({
        ...g.panView,
        tx: g.panView.tx + (e.clientX - g.startScreen.x),
        ty: g.panView.ty + (e.clientY - g.startScreen.y),
      });
      return;
    }
    if (g.kind === "draw") {
      if (g.erase) {
        const hit = hitTest(world.x, world.y);
        if (hit) {
          const before = objectsRef.current;
          const after = before.filter((o) => o.id !== hit);
          if (after.length !== before.length) {
            setObjects(after);
            dirty.current = true;
          }
        }
        return;
      }
      if (g.path) {
        const last = g.path[g.path.length - 1];
        if (!last || Math.hypot(world.x - last[0], world.y - last[1]) > 1.5 / viewRef.current.scale) {
          g.path.push([world.x, world.y]);
          setDraft({ id: "draft", type: "path", points: [...g.path], color, width });
        }
      }
      return;
    }
    if (g.kind === "shape" && g.object && g.startWorld) {
      const o = g.object;
      if (o.type === "line" || o.type === "arrow") {
        setDraft({ ...o, x2: world.x, y2: world.y });
      } else if (o.type === "rect" || o.type === "ellipse") {
        setDraft({ ...o, w: world.x - o.x, h: world.y - o.y });
      }
      return;
    }
    if (g.kind === "move" && g.moveId && g.moveOrig && g.startWorld) {
      const dx = world.x - g.startWorld.x;
      const dy = world.y - g.startWorld.y;
      const o = g.moveOrig;
      const moved: WbObject = isPath(o)
        ? { ...o, points: o.points.map(([px, py]) => [px + dx, py + dy]) }
        : isLineArrow(o)
          ? { ...o, x1: o.x1 + dx, y1: o.y1 + dy, x2: o.x2 + dx, y2: o.y2 + dy }
          : isRectEllipse(o)
            ? { ...o, x: o.x + dx, y: o.y + dy }
            : isTextOrMath(o)
              ? { ...o, x: o.x + dx, y: o.y + dy }
              : o;
      setObjects((prev) => prev.map((x) => (x.id === o.id ? moved : x)));
    }
  }

  function onPointerUp(e: React.PointerEvent<HTMLCanvasElement>) {
    const g = gesture.current;
    gesture.current = { kind: null };
    if (!canEdit) return;

    if (g.kind === "draw") {
      if (g.erase) {
        // Persist the eraser sweep.
        scheduleSave();
        return;
      }
      if (g.path && g.path.length > 0) {
        const before = objectsRef.current;
        const stroke: WbObject = { id: randomId(), type: "path", points: g.path, color, width };
        commit(before, [...before, stroke]);
      }
      setDraft(null);
      return;
    }
    if (g.kind === "shape" && g.object && g.startWorld) {
      const world = toWorld(e.clientX, e.clientY);
      const o = g.object;
      let committed: WbObject | null = null;
      if (o.type === "line" || o.type === "arrow") {
        const m = { ...o, x2: world.x, y2: world.y };
        if (Math.hypot(m.x2 - m.x1, m.y2 - m.y1) > 4) committed = { ...m, id: randomId() };
      } else if (o.type === "rect" || o.type === "ellipse") {
        const m = { ...o, w: world.x - o.x, h: world.y - o.y };
        if (Math.abs(m.w) + Math.abs(m.h) > 4) committed = { ...m, id: randomId() };
      }
      if (committed) {
        const before = objectsRef.current;
        commit(before, [...before, committed]);
      }
      setDraft(null);
      return;
    }
    if (g.kind === "move") {
      // Persist the move (objects already updated live).
      scheduleSave();
      return;
    }
  }

  function onWheel(e: React.WheelEvent<HTMLCanvasElement>) {
    const rect = canvasRef.current!.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    setView((v) => {
      const factor = Math.exp(-e.deltaY * 0.0015);
      const scale = Math.min(4, Math.max(0.15, v.scale * factor));
      const k = scale / v.scale;
      return { scale, tx: cx - (cx - v.tx) * k, ty: cy - (cy - v.ty) * k };
    });
  }

  /* ── Keyboard ───────────────────────────────────────────────────────── */

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement;
      if (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId && canEdit) {
        e.preventDefault();
        commit(objectsRef.current, objectsRef.current.filter((o) => o.id !== selectedId));
        setSelectedId(null);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selectedId, canEdit, undo, redo, commit]);

  /* ── Canvas rendering ───────────────────────────────────────────────── */

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const dpr = window.devicePixelRatio || 1;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      draw();
    };

    const draw = () => {
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const v = viewRef.current;
      const w = canvas.width / dpr;
      const h = canvas.height / dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);
      // board background
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, w, h);
      ctx.save();
      ctx.translate(v.tx, v.ty);
      ctx.scale(v.scale, v.scale);

      // grid (world-anchored)
      const grid = 40;
      const x0 = Math.max(0, Math.floor((-v.tx / v.scale) / grid) * grid);
      const y0 = Math.max(0, Math.floor((-v.ty / v.scale) / grid) * grid);
      const x1 = Math.min(WORLD_W, (w - v.tx) / v.scale + grid);
      const y1 = Math.min(WORLD_H, (h - v.ty) / v.scale + grid);
      ctx.strokeStyle = "#e7e5e4";
      ctx.lineWidth = 1 / v.scale;
      ctx.beginPath();
      for (let x = x0; x <= x1; x += grid) {
        ctx.moveTo(x, y0);
        ctx.lineTo(x, y1);
      }
      for (let y = y0; y <= y1; y += grid) {
        ctx.moveTo(x0, y);
        ctx.lineTo(x1, y);
      }
      ctx.stroke();

      const all = draft ? [...objectsRef.current, draft] : objectsRef.current;
      for (const o of all) drawObject(ctx, o, sizes);

      // selection outline
      if (selectedId) {
        const sel = objectsRef.current.find((o) => o.id === selectedId);
        if (sel) {
          const b = objectBounds(sel, sizes);
          if (b) {
            ctx.strokeStyle = "#2563eb";
            ctx.lineWidth = 2 / v.scale;
            ctx.setLineDash([6 / v.scale, 4 / v.scale]);
            ctx.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12);
            ctx.setLineDash([]);
          }
        }
      }
      ctx.restore();
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(container);
    return () => observer.disconnect();
  }, [objects, draft, view, selectedId, sizes, loadTick]);

  /* ── Overlay (text + math objects as crisp HTML) ────────────────────── */

  const overlayItems = useMemo(() => objects.filter((o) => o.type === "text" || o.type === "math"), [objects]);

  function measure(id: string, el: HTMLElement | null) {
    if (!el) return;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    setSizes((prev) => {
      const cur = prev[id];
      if (cur && Math.abs(cur.w - w) < 2 && Math.abs(cur.h - h) < 2) return prev;
      return { ...prev, [id]: { w, h } };
    });
  }

  /* ── Math dialog ────────────────────────────────────────────────────── */

  const mathHandleRef = useRef<MathFieldHandle | null>(null);

  function commitMath() {
    if (!mathDialog) return;
    const latex = mathDialog.latex.trim();
    if (!latex) {
      setMathDialog(null);
      return;
    }
    const before = objectsRef.current;
    if (mathDialog.targetId) {
      commit(
        before,
        before.map((o) => (o.id === mathDialog.targetId && o.type === "math" ? { ...o, latex } : o)),
      );
    } else {
      const obj: WbObject = {
        id: randomId(),
        type: "math",
        x: mathDialog.at.x,
        y: mathDialog.at.y,
        latex,
        color: "#111827",
        scale: 1,
      };
      commit(before, [...before, obj]);
    }
    setMathDialog(null);
  }

  function commitText() {
    if (!textEditor) return;
    const text = textEditor.text.trim();
    const id = textEditor.id;
    const at = { x: textEditor.x, y: textEditor.y };
    setTextEditor(null);
    if (!text) return;
    const before = objectsRef.current;
    const obj: WbObject = { id, type: "text", x: at.x, y: at.y, text, color, size: 20 };
    commit(before, [...before, obj]);
  }

  const toolButtons: { id: Tool; label: string; icon: React.ReactNode }[] = [
    { id: "select", label: "Select", icon: <MousePointer2 className="h-4 w-4" /> },
    { id: "pen", label: "Pen", icon: <Pencil className="h-4 w-4" /> },
    { id: "eraser", label: "Eraser", icon: <Eraser className="h-4 w-4" /> },
    { id: "line", label: "Line", icon: <ArrowUpRight className="h-4 w-4 rotate-45" /> },
    { id: "arrow", label: "Arrow", icon: <ArrowUpRight className="h-4 w-4" /> },
    { id: "rect", label: "Rectangle", icon: <RectangleHorizontal className="h-4 w-4" /> },
    { id: "circle", label: "Circle", icon: <Circle className="h-4 w-4" /> },
    { id: "text", label: "Text", icon: <Type className="h-4 w-4" /> },
    { id: "math", label: "Equation", icon: <Sigma className="h-4 w-4" /> },
    { id: "hand", label: "Pan", icon: <Hand className="h-4 w-4" /> },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Toolbar */}
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {canEdit ? (
          toolButtons.map((t) => (
            <button
              key={t.id}
              type="button"
              title={t.label}
              aria-label={t.label}
              aria-pressed={tool === t.id}
              onClick={() => setTool(t.id)}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition ${
                tool === t.id
                  ? "border-evergreen-700 bg-evergreen-700 text-white"
                  : "border-evergreen-900/15 bg-paper text-evergreen-800 hover:bg-cream"
              }`}
            >
              {t.icon}
            </button>
          ))
        ) : (
          <span className="inline-flex items-center gap-1.5 rounded-lg bg-stone-200/60 px-2.5 py-1.5 text-xs text-stone-600">
            <Lock className="h-3.5 w-3.5" /> Read-only{readOnlyReason ? ` — ${readOnlyReason}` : ""}
          </span>
        )}

        {canEdit && (
          <>
            <span className="mx-1 h-6 w-px bg-evergreen-900/10" />
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                onClick={() => setColor(c)}
                className={`h-6 w-6 rounded-full border-2 transition ${color === c ? "border-evergreen-700 scale-110" : "border-evergreen-900/20"}`}
                style={{ background: c }}
              />
            ))}
            <span className="mx-1 h-6 w-px bg-evergreen-900/10" />
            {WIDTHS.map((w) => (
              <button
                key={w}
                type="button"
                aria-label={`Stroke width ${w}`}
                onClick={() => setWidth(w)}
                className={`flex h-8 w-8 items-center justify-center rounded-lg border ${width === w ? "border-evergreen-700 bg-evergreen-50" : "border-evergreen-900/15 bg-paper"}`}
              >
                <span className="rounded-full bg-evergreen-900" style={{ width: w + 2, height: w + 2 }} />
              </button>
            ))}
            <span className="mx-1 h-6 w-px bg-evergreen-900/10" />
            <ToolBtn label="Undo" onClick={undo}><Undo2 className="h-4 w-4" /></ToolBtn>
            <ToolBtn label="Redo" onClick={redo}><Redo2 className="h-4 w-4" /></ToolBtn>
            <ToolBtn label="Clear page" onClick={() => setClearConfirm(true)}><Trash2 className="h-4 w-4" /></ToolBtn>
          </>
        )}

        <span className="ml-auto flex items-center gap-1.5">
          <ToolBtn label="Previous page" onClick={() => switchPage(page - 1)}><ChevronLeft className="h-4 w-4" /></ToolBtn>
          <span className="min-w-[64px] text-center text-xs font-medium text-evergreen-900">
            Page {page}/{WB_MAX_PAGES}
          </span>
          <ToolBtn label="Next page" onClick={() => switchPage(page + 1)}><ChevronRight className="h-4 w-4" /></ToolBtn>
          <ToolBtn label="Add page" onClick={() => switchPage(page + 1 < WB_MAX_PAGES ? page + 1 : page)}><Plus className="h-4 w-4" /></ToolBtn>
        </span>
      </div>

      {/* Save indicator */}
      <div className="mb-1.5 flex items-center gap-3 text-[11px] text-ink-soft">
        <span>
          {saveState === "saving" && "Saving…"}
          {saveState === "saved" && "All changes saved (versioned)"}
          {saveState === "error" && <span className="text-red-600">{saveError ?? "Save failed"}</span>}
          {saveState === "conflict" && <span className="text-amber-700">Synced with the latest board version</span>}
          {saveState === "idle" && "Ready"}
        </span>
        <span>Zoom {Math.round(view.scale * 100)}%</span>
        <button type="button" className="underline-offset-2 hover:underline"
          onClick={() => setView({ scale: 1, tx: 20, ty: 20 })}>
          Reset view
        </button>
        {canEdit && (
          <span className="rounded-full bg-evergreen-50 px-2 py-0.5 text-evergreen-700">
            Math notation on: equations, fractions, roots, graphs
          </span>
        )}
      </div>

      {/* Board */}
      <div ref={containerRef} className="relative min-h-[340px] flex-1 overflow-hidden rounded-xl border border-evergreen-900/15 bg-white shadow-inner">
        <canvas
          ref={canvasRef}
          className={`absolute inset-0 touch-none ${
            tool === "hand" || !canEdit ? "cursor-grab" : tool === "eraser" ? "cursor-cell" : "cursor-crosshair"
          }`}
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onWheel={onWheel}
        />
        {/* HTML overlay for text + math (crisp KaTeX) */}
        <div ref={overlayRef} className="pointer-events-none absolute inset-0 overflow-hidden">
          {overlayItems.map((o) => {
            const v = view;
            const style: React.CSSProperties = {
              position: "absolute",
              left: 0,
              top: 0,
              transform: `translate(${o.x * v.scale + v.tx}px, ${o.y * v.scale + v.ty}px) scale(${v.scale})`,
              transformOrigin: "0 0",
              color: o.color,
              outline: selectedId === o.id ? "2px dashed #2563eb" : "none",
              outlineOffset: "4px",
            };
            if (o.type === "text") {
              return (
                <div
                  key={o.id}
                  ref={(el) => measure(o.id, el)}
                  style={{ ...style, fontSize: o.size, fontWeight: 600, whiteSpace: "pre-wrap", lineHeight: 1.3 }}
                  onDoubleClick={() => canEdit && setTextEditor({ id: o.id, x: o.x, y: o.y, text: o.text })}
                >
                  {o.text}
                </div>
              );
            }
            return (
              <div
                key={o.id}
                ref={(el) => measure(o.id, el)}
                style={{ ...style, transform: `${style.transform} scale(${o.scale})`, cursor: canEdit ? "pointer" : "default" }}
                onDoubleClick={() => canEdit && setMathDialog({ latex: o.latex, targetId: o.id, at: { x: o.x, y: o.y } })}
                dangerouslySetInnerHTML={{
                  __html: katex.renderToString(o.latex, { throwOnError: false, displayMode: false }),
                }}
              />
            );
          })}
        </div>

        {/* Inline text editor */}
        {textEditor && canEdit && (
          <textarea
            autoFocus
            value={textEditor.text}
            onChange={(e) => setTextEditor({ ...textEditor, text: e.target.value })}
            onBlur={commitText}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                commitText();
              }
              if (e.key === "Escape") setTextEditor(null);
            }}
            className="absolute z-20 min-w-[160px] rounded-lg border-2 border-evergreen-700 bg-white px-2 py-1 font-semibold outline-none"
            style={{
              left: textEditor.x * view.scale + view.tx,
              top: textEditor.y * view.scale + view.ty,
              fontSize: 20 * view.scale,
              color,
            }}
            placeholder="Type… (Enter to place)"
            maxLength={500}
          />
        )}
      </div>

      {/* Clear confirm */}
      {clearConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/40 p-4" role="dialog" aria-modal="true">
          <div className="rounded-2xl bg-paper p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold">Clear this page?</h3>
            <p className="mt-1.5 text-sm text-ink-soft">Everything on page {page} will be removed. You can undo this with Ctrl+Z.</p>
            <div className="mt-4 flex gap-2">
              <Button variant="danger" onClick={() => {
                const before = objectsRef.current;
                commit(before, []);
                setClearConfirm(false);
              }}>
                Clear page
              </Button>
              <Button variant="ghost" onClick={() => setClearConfirm(false)}>Keep drawing</Button>
            </div>
          </div>
        </div>
      )}

      {/* Math dialog */}
      {mathDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-2xl bg-paper p-6 shadow-xl">
            <h3 className="font-display text-lg font-semibold">
              {mathDialog.targetId ? "Edit equation" : "Insert equation"}
            </h3>
            <p className="mt-1 text-xs text-ink-soft">
              Real mathematical notation — fractions, exponents, roots, integrals and symbols render
              exactly as written. Use the templates or your keyboard.
            </p>
            <div className="mt-3 rounded-xl border border-evergreen-900/15 bg-white p-3">
              <MathField
                initialValue={mathDialog.latex}
                ariaLabel="Equation LaTeX"
                onInput={(latex) => setMathDialog((d) => (d ? { ...d, latex } : d))}
                onReady={(handle) => {
                  mathHandleRef.current = handle;
                }}
              />
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5">
              {[
                { label: "a/b", tpl: "\\frac{}{}" },
                { label: "√", tpl: "\\sqrt{}" },
                { label: "x²", tpl: "^2" },
                { label: "xₙ", tpl: "_{}" },
                { label: "π", tpl: "\\pi" },
                { label: "∞", tpl: "\\infty" },
                { label: "∫", tpl: "\\int_{}^{}" },
                { label: "Σ", tpl: "\\sum_{}^{}" },
                { label: "lim", tpl: "\\lim_{x \\to }" },
                { label: "±", tpl: "\\pm" },
                { label: "≤", tpl: "\\le" },
                { label: "→", tpl: "\\to" },
                { label: "sin", tpl: "\\sin\\left(\\right)" },
                { label: "log", tpl: "\\log_{}\\left(\\right)" },
                { label: "matrix", tpl: "\\begin{pmatrix} & \\\\ & \\end{pmatrix}" },
                { label: "f(x)", tpl: "f\\left(x\\right)" },
              ].map((t) => (
                <button
                  key={t.label}
                  type="button"
                  className="rounded-md border border-evergreen-900/15 bg-cream px-2 py-1 text-xs font-medium hover:bg-evergreen-50"
                  onClick={() => mathHandleRef.current?.insert(t.tpl)}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <div className="mt-2 min-h-[40px] rounded-lg bg-white px-3 py-2 text-sm"
              dangerouslySetInnerHTML={{
                __html: mathDialog.latex
                  ? katex.renderToString(mathDialog.latex, { throwOnError: false })
                  : "<span style='color:#a8a29e'>Preview…</span>",
              }}
            />
            <div className="mt-4 flex gap-2">
              <Button variant="gold" onClick={commitMath}>Insert</Button>
              <Button variant="ghost" onClick={() => setMathDialog(null)}>Cancel</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function ToolBtn({
  children,
  label,
  onClick,
}: {
  children: React.ReactNode;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      onClick={onClick}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-evergreen-900/15 bg-paper text-evergreen-800 hover:bg-cream"
    >
      {children}
    </button>
  );
}

/* ── Drawing ──────────────────────────────────────────────────────────── */

function drawObject(
  ctx: CanvasRenderingContext2D,
  o: WbObject,
  sizes: Record<string, { w: number; h: number }>,
) {
  if (o.type === "path") {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.width;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    o.points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
    if (o.points.length === 1) ctx.lineTo(o.points[0][0] + 0.01, o.points[0][1] + 0.01);
    ctx.stroke();
    return;
  }
  if (o.type === "line" || o.type === "arrow") {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(o.x1, o.y1);
    ctx.lineTo(o.x2, o.y2);
    ctx.stroke();
    if (o.type === "arrow") {
      const ang = Math.atan2(o.y2 - o.y1, o.x2 - o.x1);
      const head = 12 + o.width * 2;
      ctx.beginPath();
      ctx.moveTo(o.x2, o.y2);
      ctx.lineTo(o.x2 - head * Math.cos(ang - Math.PI / 7), o.y2 - head * Math.sin(ang - Math.PI / 7));
      ctx.moveTo(o.x2, o.y2);
      ctx.lineTo(o.x2 - head * Math.cos(ang + Math.PI / 7), o.y2 - head * Math.sin(ang + Math.PI / 7));
      ctx.stroke();
    }
    return;
  }
  if (o.type === "rect") {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.width;
    if (o.fill) {
      ctx.fillStyle = o.fill;
      ctx.fillRect(o.x, o.y, o.w, o.h);
    }
    ctx.strokeRect(o.x, o.y, o.w, o.h);
    return;
  }
  if (o.type === "ellipse") {
    ctx.strokeStyle = o.color;
    ctx.lineWidth = o.width;
    ctx.beginPath();
    ctx.ellipse(o.x + o.w / 2, o.y + o.h / 2, Math.abs(o.w / 2), Math.abs(o.h / 2), 0, 0, Math.PI * 2);
    if (o.fill) ctx.fill();
    ctx.stroke();
    return;
  }
  // text + math are rendered as HTML in the overlay — nothing to draw here
  void sizes;
}

function objectBounds(
  o: WbObject,
  sizes: Record<string, { w: number; h: number }>,
): { x: number; y: number; w: number; h: number } | null {
  if (o.type === "path") {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [px, py] of o.points) {
      minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      minY = Math.min(minY, py); maxY = Math.max(maxY, py);
    }
    if (!Number.isFinite(minX)) return null;
    return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
  }
  if (o.type === "line" || o.type === "arrow")
    return {
      x: Math.min(o.x1, o.x2),
      y: Math.min(o.y1, o.y2),
      w: Math.abs(o.x2 - o.x1),
      h: Math.abs(o.y2 - o.y1),
    };
  if (o.type === "rect" || o.type === "ellipse")
    return { x: Math.min(o.x, o.x + o.w), y: Math.min(o.y, o.y + o.h), w: Math.abs(o.w), h: Math.abs(o.h) };
  if (!isTextOrMath(o)) return null;
  const size = sizes[o.id] ?? {
    w: o.type === "text" ? o.text.length * o.size * 0.6 : o.latex.length * 9 * o.scale,
    h: o.type === "text" ? o.size * 1.4 : 44 * o.scale,
  };
  return { x: o.x, y: o.y, w: size.w, h: size.h };
}
