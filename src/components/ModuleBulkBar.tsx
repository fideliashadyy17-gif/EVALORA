"use client";

import { CheckSquare, Loader2, Trash2, X } from "lucide-react";

interface ModuleBulkBarProps {
  selectedCount: number;
  totalVisible: number;
  allVisibleSelected: boolean;
  busy: boolean;
  error?: string | null;
  onToggleAll: () => void;
  onDelete: () => void;
  onClear: () => void;
}

/** Floating counter/action bar shown as soon as at least one checkbox is ticked. */
export function ModuleBulkBar({
  selectedCount,
  totalVisible,
  allVisibleSelected,
  busy,
  error,
  onToggleAll,
  onDelete,
  onClear,
}: ModuleBulkBarProps) {
  if (selectedCount === 0 && !error) return null;
  return (
    <div className="sticky bottom-3 z-30 rounded-2xl border border-evergreen-900/10 bg-[#062518] px-4 py-3 text-white shadow-xl shadow-evergreen-950/20 sm:px-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 text-xs sm:text-sm">
          <button
            type="button"
            onClick={onToggleAll}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-white/10 px-2.5 py-1.5 font-medium hover:bg-white/20 disabled:opacity-60"
          >
            <CheckSquare className="h-4 w-4" />
            {allVisibleSelected ? "Tout désélectionner" : `Tout sélectionner (${totalVisible})`}
          </button>
          <span className="font-semibold tabular-nums">{selectedCount} sélectionné{selectedCount > 1 ? "s" : ""}</span>
          <button type="button" onClick={onClear} disabled={busy} className="text-white/70 hover:text-white disabled:opacity-60">
            <X className="h-4 w-4" aria-label="Effacer la sélection" />
          </button>
        </div>
        <div className="flex items-center gap-2">
          {error && <span role="alert" className="max-w-md text-xs text-amber-200">{error}</span>}
          <button
            type="button"
            onClick={onDelete}
            disabled={busy || selectedCount === 0}
            className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-red-700 disabled:opacity-60"
          >
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
            {busy ? "Suppression…" : `Déplacer vers la corbeille (${selectedCount})`}
          </button>
        </div>
      </div>
    </div>
  );
}
