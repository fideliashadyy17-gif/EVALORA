"use client";

/**
 * EVALORA — candidate-side inputs for the six interactive formats.
 *
 * These are controlled components: the examination runner owns the state so
 * it can validate, flush and autosave through the same path as every other
 * question type. Each input emits a small typed payload:
 *
 *   drag_and_drop    → { assignments: { itemId: zoneId } }
 *   image_labeling   → { labels: { markerId: text } }      (Submit button)
 *   hotspot          → { region_ids: string[] }
 *   table_completion → { cells: { "row:col": text } }      (Submit button)
 */

import { useState } from "react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui";

export interface DragDropPublic {
  items: { id: string; label: string }[];
  zones: { id: string; label: string }[];
}

export function DragDropInput({
  config,
  value,
  onChange,
  disabled,
  questionId,
}: {
  config: DragDropPublic;
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  disabled?: boolean;
  questionId?: string;
}) {
  const [selectedChip, setSelectedChip] = useState<string | null>(null);
  const [status, setStatus] = useState("");
  const unassigned = config.items.filter((item) => !value[item.id]);
  const labelOf = new Map(config.items.map((item) => [item.id, item.label]));

  const place = (itemId: string, zoneId: string | null) => {
    if (disabled) return;
    const next = { ...value };
    if (zoneId === null) delete next[itemId];
    else next[itemId] = zoneId;
    setSelectedChip(null);
    setStatus(zoneId === null
      ? `${labelOf.get(itemId) ?? itemId} returned to the pool.`
      : `${labelOf.get(itemId) ?? itemId} placed in ${config.zones.find((z) => z.id === zoneId)?.label ?? zoneId}.`);
    onChange(next);
  };

  const chip = (item: { id: string; label: string }) => (
    <button
      key={item.id}
      type="button"
      draggable={!disabled}
      onDragStart={(e) => { e.dataTransfer.setData("text/plain", item.id); e.dataTransfer.effectAllowed = "move"; setSelectedChip(item.id); }}
      onClick={() => { if (!disabled) setSelectedChip((current) => (current === item.id ? null : item.id)); }}
      disabled={disabled}
      aria-pressed={selectedChip === item.id}
      aria-label={`Item ${item.label}`}
      className={cn(
        "rounded-lg border-2 px-3 py-2 text-left text-sm font-medium transition",
        selectedChip === item.id
          ? "border-evergreen-700 bg-evergreen-100 text-evergreen-950 ring-2 ring-evergreen-600/40"
          : "border-evergreen-900/20 bg-white text-evergreen-950 hover:border-evergreen-600/60",
      )}
    >
      {item.label}
    </button>
  );

  return (
    <div data-testid="drag-drop-input" data-question-id={questionId}>
      <p className="mb-2 text-sm text-ink-soft">
        Tap an item, then tap a zone to place it — or drag it with a mouse. Tap a placed item to move it again.
      </p>
      <p aria-live="polite" className="sr-only">{status}</p>
      <div className="grid gap-3 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <div className="rounded-xl border border-evergreen-900/15 bg-cream/50 p-3">
          <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Items to place</p>
          {unassigned.length === 0 ? (
            <p className="text-sm italic text-ink-soft">All items placed.</p>
          ) : (
            <div className="flex flex-wrap gap-2">{unassigned.map(chip)}</div>
          )}
        </div>
        <div className="space-y-2">
          {config.zones.map((zone) => {
            const placed = config.items.filter((item) => value[item.id] === zone.id);
            return (
              <button
                key={zone.id}
                type="button"
                disabled={disabled}
                onClick={() => selectedChip && place(selectedChip, zone.id)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const itemId = e.dataTransfer.getData("text/plain");
                  if (itemId && config.items.some((item) => item.id === itemId)) place(itemId, zone.id);
                }}
                className="block w-full rounded-xl border-2 border-dashed border-evergreen-900/25 bg-white p-3 text-left transition hover:border-evergreen-600/60 focus:border-evergreen-700 focus:outline-none disabled:opacity-70"
                aria-label={`Zone ${zone.label}`}
              >
                <span className="text-sm font-semibold text-evergreen-950">{zone.label}</span>
                <span className="mt-1.5 flex min-h-8 flex-wrap gap-2">
                  {placed.length === 0 ? (
                    <span className="text-xs italic text-ink-soft">Drop items here</span>
                  ) : placed.map((item) => (
                    <span
                      key={item.id}
                      role="button"
                      tabIndex={disabled ? -1 : 0}
                      aria-label={`Move ${item.label} back to the pool`}
                      onClick={(e) => { e.stopPropagation(); place(item.id, null); }}
                      onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); place(item.id, null); } }}
                      className="cursor-pointer rounded-lg border border-evergreen-700/40 bg-evergreen-50 px-2.5 py-1.5 text-sm text-evergreen-950 hover:bg-evergreen-100"
                    >
                      {item.label}
                    </span>
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export interface ImageLabelingPublic {
  image_url: string;
  markers: { id: string; x: number; y: number }[];
}

export function ImageLabelingInput({
  config,
  value,
  onChange,
  onSubmit,
  submitLabel = "Submit answer",
  disabled,
}: {
  config: ImageLabelingPublic;
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  submitLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div data-testid="image-labeling-input">
      <div className="relative inline-block max-w-full select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={config.image_url} alt="Diagram to label" className="block max-h-[26rem] max-w-full rounded-xl border border-evergreen-900/20 object-contain" />
        {config.markers.map((marker, index) => (
          <span
            key={marker.id}
            aria-hidden="true"
            className="pointer-events-none absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-evergreen-950 bg-gold-400 text-sm font-extrabold text-evergreen-950 shadow"
            style={{ left: `${marker.x}%`, top: `${marker.y}%` }}
          >
            {index + 1}
          </span>
        ))}
      </div>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2">
        {config.markers.map((marker, index) => (
          <li key={marker.id} className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white p-2">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-gold-400 text-sm font-extrabold text-evergreen-950">{index + 1}</span>
            <input
              type="text"
              value={value[marker.id] ?? ""}
              disabled={disabled}
              onChange={(e) => onChange({ ...value, [marker.id]: e.target.value })}
              placeholder="Type the label…"
              aria-label={`Label for marker ${index + 1}`}
              className="h-10 min-w-0 flex-1 rounded-md border border-evergreen-900/25 px-2 text-sm outline-none focus:border-evergreen-600 focus:ring-2 focus:ring-evergreen-600/30 disabled:opacity-60"
            />
          </li>
        ))}
      </ol>
      <Button className="mt-3" disabled={disabled || !Object.values(value).some((v) => v.trim())} onClick={onSubmit}>{submitLabel}</Button>
    </div>
  );
}

export interface HotspotPublic {
  image_url: string;
  regions: { id: string; x: number; y: number; r: number }[];
  multiple: boolean;
}

export function HotspotInput({
  config,
  value,
  onChange,
  disabled,
}: {
  config: HotspotPublic;
  value: string[];
  onChange: (next: string[]) => void;
  disabled?: boolean;
}) {
  const selected = new Set(value);
  const toggle = (regionId: string) => {
    if (disabled) return;
    if (config.multiple) {
      const next = new Set(selected);
      if (next.has(regionId)) next.delete(regionId);
      else next.add(regionId);
      onChange([...next]);
    } else {
      onChange([regionId]);
    }
  };
  return (
    <div data-testid="hotspot-input">
      <p className="mb-2 text-sm text-ink-soft">
        {config.multiple ? "Tap every region on the image that answers the question. Tap again to deselect." : "Tap the region on the image that answers the question."}
      </p>
      <div className="relative inline-block max-w-full select-none">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={config.image_url} alt="Select the correct region" className="block max-h-[26rem] max-w-full rounded-xl border border-evergreen-900/20 object-contain" />
        {config.regions.map((region) => {
          const active = selected.has(region.id);
          return (
            <button
              key={region.id}
              type="button"
              disabled={disabled}
              onClick={() => toggle(region.id)}
              aria-pressed={active}
              aria-label={`Region ${region.id}`}
              className={cn(
                "absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-evergreen-600 disabled:opacity-70",
                active
                  ? "border-evergreen-700 bg-evergreen-500/40 ring-2 ring-evergreen-700"
                  : "border-evergreen-900/50 bg-white/25 hover:border-evergreen-700 hover:bg-evergreen-200/40",
              )}
              style={{ left: `${region.x}%`, top: `${region.y}%`, width: `${region.r * 2}%`, minWidth: "2.5rem", aspectRatio: "1 / 1" }}
            />
          );
        })}
      </div>
    </div>
  );
}

export interface TableCompletionPublic {
  headers: string[];
  rows: ({ kind: "text"; text: string } | { kind: "blank"; id: string })[][];
}

export function TableCompletionInput({
  config,
  value,
  onChange,
  onSubmit,
  submitLabel = "Submit answer",
  disabled,
}: {
  config: TableCompletionPublic;
  value: Record<string, string>;
  onChange: (next: Record<string, string>) => void;
  onSubmit: () => void;
  submitLabel?: string;
  disabled?: boolean;
}) {
  return (
    <div data-testid="table-completion-input" className="overflow-x-auto">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr>
            {config.headers.map((header, index) => (
              <th key={index} scope="col" className="border border-evergreen-900/30 bg-evergreen-50 px-3 py-2 text-left font-semibold text-evergreen-950">{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {config.rows.map((row, r) => (
            <tr key={r}>
              {row.map((cell, c) => cell.kind === "text" ? (
                <td key={c} className="border border-evergreen-900/30 px-3 py-2 align-middle">{cell.text}</td>
              ) : (
                <td key={c} className="border border-evergreen-900/30 bg-gold-100/30 px-1.5 py-1.5 align-middle">
                  <input
                    type="text"
                    value={value[cell.id] ?? ""}
                    disabled={disabled}
                    onChange={(e) => onChange({ ...value, [cell.id]: e.target.value })}
                    placeholder="…"
                    aria-label={`Row ${r + 1}, column ${c + 1}`}
                    className="h-10 w-full min-w-20 rounded-md border border-evergreen-900/25 bg-white px-2 outline-none focus:border-evergreen-600 focus:ring-2 focus:ring-evergreen-600/30 disabled:opacity-60"
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <Button className="mt-3" disabled={disabled || !Object.values(value).some((v) => v.trim())} onClick={onSubmit}>{submitLabel}</Button>
    </div>
  );
}

/** The source panel for document-based questions. The response editor itself is the shared structured editor. */
export function DocumentSource({ config }: { config: { document: string; image_url: string | null } }) {
  return (
    <figure data-testid="document-source" className="rounded-xl border border-evergreen-900/20 bg-cream/60 p-4">
      <figcaption className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">Source — read this before answering</figcaption>
      {config.image_url && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={config.image_url} alt="Source document" className="mb-3 max-h-96 max-w-full rounded-lg border border-evergreen-900/15 object-contain" />
      )}
      {config.document ? (
        <div className="max-h-96 overflow-y-auto whitespace-pre-wrap text-[15px] leading-relaxed text-ink">{config.document}</div>
      ) : null}
    </figure>
  );
}
