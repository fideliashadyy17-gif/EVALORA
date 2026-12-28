"use client";

import { MathText } from "@/components/MathText";
import { useFloatingPanel, PANEL_BOUNDS, type ResizeEdge } from "@/components/FloatingToolPanel";
import type { FormulaSheet } from "@/lib/examFormulas";
import { Sigma, X } from "lucide-react";
import { useEffect } from "react";

const PANEL_BOUNDS_FORMULAS = { ...PANEL_BOUNDS, minH: 220, maxH: 650 };

/**
 * Floating, movable, resizable and collapsible formula sheet.
 *
 * It is non-modal (`aria-modal="false"`): opening formulas never puts an
 * overlay over the question, never navigates, submits, saves or touches the
 * countdown. `TakeExamClient` reserves screen space while the panel is open so
 * the question and the answer workspace remain fully visible and usable.
 */
export function FormulaPanel({
  sheet,
  storageKey = "evalora-formulas",
  draggable = true,
  onVisibilityChange,
}: {
  sheet: FormulaSheet;
  storageKey?: string;
  draggable?: boolean;
  onVisibilityChange?: (visible: boolean) => void;
}) {
  const bounds = PANEL_BOUNDS_FORMULAS;
  const panel = useFloatingPanel({ storageKey, enabled: draggable, bounds, onVisibilityChange });
  const { rect, open, minimized, close, minimize, restore, beginInteraction, panelVisible } = panel;

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, close]);

  return (
    <div className="print:hidden">
      <button
        type="button"
        onClick={() => { if (open) close(); else restore(); }}
        aria-expanded={panelVisible}
        aria-haspopup="dialog"
        data-testid="formulas-button"
        className="inline-flex items-center gap-2 rounded-full border border-evergreen-900/20 bg-white px-3 py-1.5 text-xs font-semibold text-evergreen-900 shadow-sm transition hover:bg-evergreen-50"
      >
        <Sigma className="h-3.5 w-3.5" aria-hidden="true" />
        Formulas
        <span aria-hidden className="text-[10px] text-evergreen-700">{panelVisible ? "▾" : "▸"}</span>
      </button>
      {minimized && !open ? (
        <button
          type="button"
          onClick={restore}
          className="ml-2 rounded-full border border-evergreen-900/20 bg-cream px-2 py-1 text-[10px] font-semibold text-evergreen-800"
          aria-label="Restore formulas"
        >
          Restore formulas
        </button>
      ) : null}

      {panelVisible ? (
        <div
          role="dialog"
          aria-modal="false"
          aria-label={sheet.title}
          id="exam-formula-panel"
          data-testid="formula-panel"
          data-draggable={draggable ? "true" : "false"}
          className="fixed z-[70] flex flex-col overflow-hidden rounded-2xl border border-evergreen-900/20 bg-paper shadow-2xl"
          style={draggable ? { left: rect.x, top: rect.y, width: rect.w, height: rect.h } : undefined}
        >
          <div
            onPointerDown={(event) => {
              if ((event.target as HTMLElement).closest("button")) return;
              beginInteraction("drag", event);
            }}
            className={`flex shrink-0 items-center gap-3 border-b border-evergreen-900/10 bg-cream px-4 py-2 ${draggable ? "cursor-move touch-none select-none" : "cursor-default"}`}
            data-testid="formula-drag-handle"
            aria-label={draggable ? "Drag to move the formulas" : "Formulas panel"}
          >
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-evergreen-900 text-gold-300">
              <Sigma className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-display text-sm font-semibold text-evergreen-950">{sheet.title}</p>
              <p className="truncate text-[11px] text-ink-soft">General formulas only — no answers or worked solutions.</p>
            </div>
            <div className="flex items-center gap-1" onPointerDown={(event) => event.stopPropagation()}>
              <button
                type="button"
                onClick={minimize}
                aria-label="Collapse the formulas"
                className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800 hover:bg-evergreen-50"
              >—</button>
              <button
                type="button"
                onClick={close}
                aria-label="Close the formulas"
                className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1 text-[11px] font-semibold text-evergreen-800 hover:bg-evergreen-50"
              ><X className="h-3.5 w-3.5" aria-hidden="true" /></button>
            </div>
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
            <div className="grid gap-3 sm:grid-cols-2">
              {sheet.groups.map((group) => (
                <section key={group.title} className="rounded-xl border border-evergreen-900/10 bg-white/70 p-3">
                  <h3 className="mb-2 font-display text-sm font-semibold text-evergreen-900">{group.title}</h3>
                  <div className="space-y-2">
                    {group.items.map((item) => (
                      <div key={item.latex} className="rounded-lg bg-evergreen-50/60 px-2.5 py-2">
                        <div className="overflow-x-auto text-[0.95rem] leading-relaxed text-evergreen-950">
                          <MathText text={`$${item.latex}$`} />
                        </div>
                        {item.note ? <p className="mt-1 text-xs leading-snug text-ink-soft">{item.note}</p> : null}
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          </div>

          {draggable ? (["n", "s", "e", "w", "ne", "nw", "se", "sw"] as ResizeEdge[]).map((edge) => (
            <span
              key={edge}
              role="presentation"
              onPointerDown={(event) => beginInteraction("resize", event, edge)}
              className={`absolute touch-none ${
                edge === "n" ? "left-2 right-2 top-0 h-1.5 cursor-ns-resize" :
                edge === "s" ? "bottom-0 left-2 right-2 h-1.5 cursor-s-resize" :
                edge === "e" ? "bottom-2 right-0 top-2 w-1.5 cursor-ew-resize" :
                edge === "w" ? "bottom-2 left-0 top-2 w-1.5 cursor-ew-resize" :
                edge === "ne" ? "right-0 top-0 h-3 w-3 cursor-nesw-resize" :
                edge === "nw" ? "left-0 top-0 h-3 w-3 cursor-nwse-resize" :
                edge === "se" ? "bottom-0 right-0 h-3 w-3 cursor-nwse-resize" :
                "bottom-0 left-0 h-3 w-3 cursor-nesw-resize"
              }`}
            />
          )) : null}
        </div>
      ) : null}
    </div>
  );
}
