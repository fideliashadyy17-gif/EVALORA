"use client";

/**
 * Reusable non-modal floating work window for examination tools.
 *
 * A candidate must always be able to read and answer the question while a
 * construction editor is open. Unlike a modal dialog there is no backdrop and
 * no focus trap: on desktop the window is small, draggable by its header,
 * resizable from any edge and collapsible to a launcher; on a phone it becomes
 * a collapsible bottom sheet. Geometry lives in `useFloatingPanel` (session
 * storage) and the content stays mounted while collapsed, so a graph, drawing
 * or draft is never lost when the student reduces or closes the window.
 */
import {
  useFloatingPanel,
  type PanelBounds,
  type PanelRect,
  type ResizeEdge,
} from "./FloatingToolPanel";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export const EDITOR_BOUNDS: PanelBounds = {
  minW: 320,
  minH: 260,
  maxW: 860,
  maxH: 720,
  edge: 8,
};

function compactViewport(): boolean {
  if (typeof window === "undefined") return false;
  return window.innerWidth < 640;
}

export function FloatingWindow({
  title,
  subtitle,
  children,
  footer,
  launcherLabel,
  storageKey,
  onClose,
  bounds = EDITOR_BOUNDS,
  defaultRect,
  className,
  bodyClassName,
  initialOpen = true,
  testId,
  /** When true, reducing/closing hides the window but keeps `children` mounted (state preserved). */
  keepMounted = true,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  footer?: ReactNode;
  launcherLabel?: string;
  storageKey: string;
  onClose?: () => void;
  bounds?: PanelBounds;
  defaultRect?: (viewport: { w: number; h: number }, bounds: PanelBounds) => PanelRect;
  className?: string;
  bodyClassName?: string;
  initialOpen?: boolean;
  testId?: string;
  keepMounted?: boolean;
}) {
  // Deterministic on server and first client render; real viewport applied on
  // mount so hydration never keeps a desktop rect on a phone or tablet.
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const onResize = () => setCompact(compactViewport());
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const panel = useFloatingPanel({ storageKey, bounds, initialOpen, defaultRect });
  const { rect, open, minimized, setOpen, setMinimized, close, minimize, beginInteraction, panelVisible } = panel;

  // Reuse the examination's existing reserved-space convention so a floating
  // window never permanently covers the question's answer controls.
  useEffect(() => {
    if (typeof document === "undefined") return;
    const sync = () => {
      const anyOpen = Boolean(document.querySelector('[data-floating-window]:not([hidden])'));
      document.body.classList.toggle("exam-tools-open", anyOpen);
      document.body.classList.toggle("evalora-floating-window-open", anyOpen);
    };
    sync();
    return () => {
      // Other floating windows may still be open when this one unmounts.
      window.setTimeout(sync, 0);
    };
  }, [panelVisible]);
  const draggable = !compact;

  // On small screens the window is a bottom sheet: full width minus margins,
  // anchored to the bottom, with a compact collapsed bar.
  const sheetStyle = compact
    ? { left: 8, right: 8, bottom: 8, top: "auto", width: "auto", height: minimized ? "auto" : undefined, maxHeight: "58vh" }
    : undefined;
  const desktopStyle = draggable ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : undefined;
  const collapsed = !open || minimized;

  const hide = useCallback(() => {
    close();
    // `onClose` is optional: when omitted, closing only hides the window so
    // the caller can keep the component mounted and preserve its draft.
    onClose?.();
  }, [close, onClose]);

  const restore = useCallback(() => {
    setOpen(true);
    setMinimized(false);
  }, [setOpen, setMinimized]);

  const launcher = collapsed ? (
    <button
      type="button"
      onClick={restore}
      aria-label={`Open ${launcherLabel || title}`}
      data-testid={testId ? `${testId}-launcher` : undefined}
      className={cn(
        "print:hidden inline-flex min-h-10 items-center gap-2 rounded-full border border-evergreen-900/25 bg-white px-4 text-xs font-bold text-evergreen-900 shadow-lg transition hover:bg-evergreen-50",
        compact ? "fixed bottom-3 left-1/2 z-[70] -translate-x-1/2" : "fixed bottom-4 right-4 z-[70]",
      )}
    >
      <span aria-hidden className="text-evergreen-700">⠿</span>
      {launcherLabel || title}
      <span aria-hidden className="text-[10px] text-evergreen-700">▴</span>
    </button>
  ) : null;

  if (collapsed && !keepMounted) return launcher;

  return (
    <>
      {launcher}
      <div
        role="dialog"
        aria-modal="false"
        aria-label={title}
        data-testid={testId}
        data-floating-window="true"
        data-compact={compact ? "true" : "false"}
        hidden={collapsed}
        style={compact ? sheetStyle : desktopStyle}
        className={cn(
          "fixed z-[70] flex flex-col overflow-hidden rounded-2xl border border-evergreen-900/20 bg-white shadow-2xl print:hidden",
          collapsed && "hidden",
          compact ? "bottom-2 left-2 right-2 max-h-[58vh]" : "",
          className,
        )}
      >
        <div
          onPointerDown={(event) => {
            if (!draggable) return;
            if ((event.target as HTMLElement).closest("button")) return;
            beginInteraction("drag", event);
          }}
          className={cn(
            "flex shrink-0 items-center justify-between gap-2 border-b border-evergreen-900/10 bg-cream/80 px-3 py-2",
            draggable && "cursor-move touch-none select-none",
          )}
          data-testid={testId ? `${testId}-handle` : undefined}
          aria-label={draggable ? `Drag ${title}` : title}
        >
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 truncate text-xs font-bold uppercase tracking-wide text-evergreen-800">
              {draggable && <span aria-hidden className="text-evergreen-600">⠿</span>}
              {title}
            </p>
            {subtitle && !compact ? <p className="truncate text-[11px] text-ink-soft">{subtitle}</p> : null}
          </div>
          <div className="flex shrink-0 items-center gap-1" onPointerDown={(event) => event.stopPropagation()}>
            <button
              type="button"
              onClick={minimize}
              aria-label={`Minimize ${title}`}
              data-testid={testId ? `${testId}-minimize` : undefined}
              className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800 hover:bg-evergreen-50"
            >
              —
            </button>
            <button
              type="button"
              onClick={hide}
              aria-label={`Close ${title}`}
              data-testid={testId ? `${testId}-close` : undefined}
              className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800 hover:bg-evergreen-50"
            >
              ✕
            </button>
          </div>
        </div>

        <div className={cn("min-h-0 flex-1 overflow-y-auto bg-cream/40 p-2", bodyClassName)}>{children}</div>
        {footer ? <div className="shrink-0 border-t border-evergreen-900/10 bg-white px-3 py-2">{footer}</div> : null}

        {draggable ? (
          <>
            {(["n", "s", "e", "w", "ne", "nw", "se", "sw"] as ResizeEdge[]).map((edge) => (
              <span
                key={edge}
                role="presentation"
                data-testid={testId ? `${testId}-resize-${edge}` : undefined}
                onPointerDown={(event) => beginInteraction("resize", event, edge)}
                className={cn(
                  "absolute touch-none",
                  edge === "n" && "left-2 right-2 top-0 h-1.5 cursor-ns-resize",
                  edge === "s" && "bottom-0 left-2 right-2 h-1.5 cursor-s-resize",
                  edge === "e" && "bottom-2 right-0 top-2 w-1.5 cursor-ew-resize",
                  edge === "w" && "bottom-2 left-0 top-2 w-1.5 cursor-ew-resize",
                  edge === "ne" && "right-0 top-0 h-3 w-3 cursor-nesw-resize",
                  edge === "nw" && "left-0 top-0 h-3 w-3 cursor-nwse-resize",
                  edge === "se" && "bottom-0 right-0 h-3 w-3 cursor-nwse-resize",
                  edge === "sw" && "bottom-0 left-0 h-3 w-3 cursor-nesw-resize",
                )}
              />
            ))}
            <span aria-hidden className="pointer-events-none absolute bottom-0.5 right-0.5 text-[10px] leading-none text-evergreen-700/60">◢</span>
          </>
        ) : null}
      </div>
    </>
  );
}

/** Default floating geometry for a diagram editor: compact, lower-right, never full-screen. */
export function defaultDiagramRect(vp: { w: number; h: number }, bounds: PanelBounds): PanelRect {
  const w = Math.min(bounds.maxW, Math.max(bounds.minW, Math.round(vp.w * 0.44)));
  const h = Math.min(bounds.maxH, Math.max(bounds.minH, Math.round(vp.h * 0.62)));
  return { x: Math.max(bounds.edge, vp.w - w - 20), y: Math.max(bounds.edge, Math.round(vp.h * 0.14)), w, h };
}
