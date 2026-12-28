"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Shared geometry + pointer interaction for floating examination tools.
 *
 * Both the calculator and the formula sheet use this hook, so they behave
 * identically on mouse and touch: drag by the header, resize from any edge,
 * collapse to a small launcher, remember geometry for the tab only, and clamp
 * to the viewport. `TakeExamClient` reserves space for whichever panels are
 * open, so a panel never covers the question or the answer workspace.
 */
export type PanelRect = { x: number; y: number; w: number; h: number };
export type ResizeEdge = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

export const PANEL_BOUNDS = {
  minW: 272,
  minH: 260,
  maxW: 580,
  maxH: 760,
  edge: 8,
} as const;

export interface PanelBounds {
  minW: number;
  minH: number;
  maxW: number;
  maxH: number;
  edge: number;
}

export function viewportSize(): { w: number; h: number } {
  if (typeof window === "undefined") return { w: 1280, h: 800 };
  return { w: window.innerWidth, h: window.innerHeight };
}

export function clampPanelRect(rect: PanelRect, bounds: PanelBounds = PANEL_BOUNDS): PanelRect {
  const vp = viewportSize();
  const maxW = Math.max(bounds.minW, Math.min(bounds.maxW, vp.w - bounds.edge * 2));
  const maxH = Math.max(bounds.minH, Math.min(bounds.maxH, vp.h - bounds.edge * 2));
  const w = Math.min(maxW, Math.max(bounds.minW, rect.w));
  const h = Math.min(maxH, Math.max(bounds.minH, rect.h));
  const x = Math.min(Math.max(bounds.edge, rect.x), Math.max(bounds.edge, vp.w - w - bounds.edge));
  const y = Math.min(Math.max(bounds.edge, rect.y), Math.max(bounds.edge, vp.h - h - bounds.edge));
  return { x, y, w, h };
}

export function defaultPanelRect(bounds: PanelBounds = PANEL_BOUNDS): PanelRect {
  const vp = viewportSize();
  const mobile = vp.w < 640;
  const w = mobile ? Math.max(bounds.minW, vp.w - 16) : 336;
  const h = mobile ? Math.min(bounds.maxH, Math.max(bounds.minH, Math.round(vp.h * 0.55))) : 520;
  return clampPanelRect({ x: vp.w - w - 20, y: vp.h - h - 20, w, h }, bounds);
}

export function useFloatingPanel({
  storageKey,
  enabled = true,
  bounds = PANEL_BOUNDS,
  initialOpen = false,
  defaultRect,
  onVisibilityChange,
}: {
  storageKey: string;
  enabled?: boolean;
  bounds?: PanelBounds;
  initialOpen?: boolean;
  defaultRect?: (viewport: { w: number; h: number }, bounds: PanelBounds) => PanelRect;
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const boundsRef = useRef(bounds);
  boundsRef.current = bounds;
  const defaultRectRef = useRef(defaultRect);
  defaultRectRef.current = defaultRect;
  const [open, setOpen] = useState(initialOpen);
  const [minimized, setMinimized] = useState(false);
  // Initial state must be deterministic across server and client hydration;
  // the real viewport geometry is applied immediately after mount below.
  const [rect, setRect] = useState<PanelRect>(() => {
    const make = defaultRectRef.current;
    return make ? make({ w: 1280, h: 800 }, bounds) : defaultPanelRect(bounds);
  });
  const [interacting, setInteracting] = useState(false);
  const interaction = useRef<{
    mode: "drag" | "resize";
    edge?: ResizeEdge;
    startX: number;
    startY: number;
    rect: PanelRect;
  } | null>(null);

  const close = useCallback(() => setOpen(false), []);
  const minimize = useCallback(() => { setOpen(false); setMinimized(true); }, []);
  const restore = useCallback(() => { setOpen(true); setMinimized(false); }, []);
  const panelVisible = enabled && open && !minimized;

  useEffect(() => { onVisibilityChange?.(panelVisible); }, [panelVisible, onVisibilityChange]);

  // Session storage only: a second tab or candidate never inherits geometry.
  // SSR renders with the 1280×800 fallback; on hydration, replace that with
  // the real viewport geometry whenever the candidate has no stored rect.
  const hasStoredRect = useRef(false);
  const hydrated = useRef(false);
  useEffect(() => {
    if (typeof window === "undefined") return;
    hydrated.current = true;
    try {
      const raw = window.sessionStorage.getItem(storageKey);
      if (!raw) {
        const make = defaultRectRef.current;
        setRect(make ? make(viewportSize(), boundsRef.current) : defaultPanelRect(boundsRef.current));
        return;
      }
      const stored = JSON.parse(raw) as { rect?: Partial<PanelRect>; open?: boolean; minimized?: boolean };
      if (stored.rect) {
        hasStoredRect.current = true;
        setRect(clampPanelRect({
          x: Number(stored.rect.x ?? 0), y: Number(stored.rect.y ?? 0),
          w: Number(stored.rect.w ?? 336), h: Number(stored.rect.h ?? 520),
        }, boundsRef.current));
      } else {
        const make = defaultRectRef.current;
        setRect(make ? make(viewportSize(), boundsRef.current) : defaultPanelRect(boundsRef.current));
      }
      setOpen(Boolean(stored.open));
      setMinimized(Boolean(stored.minimized));
    } catch {
      const make = defaultRectRef.current;
      setRect(make ? make(viewportSize(), boundsRef.current) : defaultPanelRect(boundsRef.current));
    }
  }, [storageKey]);

  useEffect(() => {
    if (typeof window === "undefined" || !hydrated.current) return;
    try {
      window.sessionStorage.setItem(storageKey, JSON.stringify({ rect, open, minimized }));
    } catch {}
  }, [rect, open, minimized, storageKey]);

  useEffect(() => {
    const onResize = () => {
      if (!hasStoredRect.current && !interacting) {
        const make = defaultRectRef.current;
        setRect(make ? make(viewportSize(), boundsRef.current) : defaultPanelRect(boundsRef.current));
        return;
      }
      setRect((current) => clampPanelRect(current, bounds));
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [interacting, bounds]);

  useEffect(() => {
    if (!interacting || !enabled) return;
    const move = (event: PointerEvent) => {
      const current = interaction.current;
      if (!current) return;
      if (current.mode === "drag") {
        setRect(clampPanelRect({
          ...current.rect,
          x: current.rect.x + (event.clientX - current.startX),
          y: current.rect.y + (event.clientY - current.startY),
        }, bounds));
        return;
      }
      const dx = event.clientX - current.startX;
      const dy = event.clientY - current.startY;
      const edge = current.edge ?? "se";
      let { x, y, w, h } = current.rect;
      if (edge.includes("e")) w = current.rect.w + dx;
      if (edge.includes("s")) h = current.rect.h + dy;
      if (edge.includes("w")) { w = current.rect.w - dx; x = current.rect.x + dx; }
      if (edge.includes("n")) { h = current.rect.h - dy; y = current.rect.y + dy; }
      const vp = viewportSize();
      const maxW = Math.max(bounds.minW, Math.min(bounds.maxW, vp.w - bounds.edge * 2));
      const maxH = Math.max(bounds.minH, Math.min(bounds.maxH, vp.h - bounds.edge * 2));
      w = Math.min(maxW, Math.max(bounds.minW, w));
      h = Math.min(maxH, Math.max(bounds.minH, h));
      if (edge.includes("w")) x = current.rect.x + current.rect.w - w;
      if (edge.includes("n")) y = current.rect.y + current.rect.h - h;
      setRect(clampPanelRect({ x, y, w, h }, bounds));
    };
    const up = () => { interaction.current = null; setInteracting(false); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, [interacting, enabled, bounds]);

  const beginInteraction = useCallback((
    mode: "drag" | "resize",
    event: React.PointerEvent<HTMLElement>,
    edge?: ResizeEdge,
  ) => {
    if (!enabled) return;
    event.preventDefault();
    interaction.current = { mode, edge, startX: event.clientX, startY: event.clientY, rect };
    setInteracting(true);
  }, [enabled, rect]);

  return {
    rect, open, minimized, setOpen, setMinimized, close, minimize, restore,
    beginInteraction, panelVisible,
  };
}
