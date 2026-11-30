"use client";

/**
 * EVALORA — teacher-side editors for the six interactive formats.
 *
 * Each editor is controlled by the question form's state slices. Everything
 * visual happens here: image click-to-place markers, drag-and-drop zone
 * management, the completion-table grid and the structured graph marking
 * rules. No LaTeX, no JSON — authors click, drag, type and tick.
 */

import { useRef } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { cn } from "@/lib/utils";
import { Plus, Trash2 } from "lucide-react";

const newId = () => Math.random().toString(36).slice(2, 10);

// ─── Drag and drop ─────────────────────────────────────────────────────
export interface DragZoneState { clientKey: string; id: string; label: string }
export interface DragItemState { clientKey: string; id: string; label: string; zone: string }

export function DragDropEditor({ zones, items, onZones, onItems }: {
  zones: DragZoneState[];
  items: DragItemState[];
  onZones: (next: DragZoneState[]) => void;
  onItems: (next: DragItemState[]) => void;
}) {
  return (
    <div className="space-y-4 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="drag-drop-editor">
      <div>
        <h3 className="text-sm font-semibold text-evergreen-950">Drag-and-drop — zones and items</h3>
        <p className="mt-1 text-xs text-ink-soft">Create the zones students sort into, then the items and which zone each belongs to. Candidates see the items shuffled; the zone mapping is the answer key and is never shown to them.</p>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Zones ({zones.length}/8)</p>
          {zones.map((zone, index) => (
            <div key={zone.clientKey} className="flex items-center gap-2">
              <Input
                value={zone.label}
                maxLength={120}
                aria-label={`Zone ${index + 1} label`}
                placeholder={`Zone ${index + 1} (e.g. Solid, Liquid, Gas)`}
                onChange={(e) => onZones(zones.map((z, i) => (i === index ? { ...z, label: e.target.value } : z)))}
              />
              <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => {
                onZones(zones.filter((_, i) => i !== index));
                onItems(items.map((item) => (item.zone === zone.id ? { ...item, zone: "" } : item)));
              }}>✕</button>
            </div>
          ))}
          <Button type="button" variant="ghost" className="text-xs" onClick={() => onZones([...zones, { clientKey: newId(), id: newId(), label: "" }])}>
            <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add zone
          </Button>
        </div>
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Items ({items.length}/24)</p>
          {items.map((item, index) => (
            <div key={item.clientKey} className="flex items-center gap-2">
              <Input
                value={item.label}
                maxLength={120}
                aria-label={`Item ${index + 1} label`}
                placeholder={`Item ${index + 1}`}
                onChange={(e) => onItems(items.map((it, i) => (i === index ? { ...it, label: e.target.value } : it)))}
              />
              <select
                value={item.zone}
                aria-label={`Correct zone for item ${index + 1}`}
                className="h-10 max-w-[10rem] rounded-lg border border-evergreen-900/55 bg-white px-2 text-xs"
                onChange={(e) => onItems(items.map((it, i) => (i === index ? { ...it, zone: e.target.value } : it)))}
              >
                <option value="">Zone…</option>
                {zones.map((zone) => <option key={zone.id} value={zone.id}>{zone.label || "(unnamed zone)"}</option>)}
              </select>
              <button type="button" className="text-sm text-red-700 hover:underline" onClick={() => onItems(items.filter((_, i) => i !== index))}>✕</button>
            </div>
          ))}
          <Button type="button" variant="ghost" className="text-xs" onClick={() => onItems([...items, { clientKey: newId(), id: newId(), label: "", zone: "" }])}>
            <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add item
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Shared image click-to-place preview ───────────────────────────────
function ClickToPlaceImage({ imageUrl, onPlace, children, ariaLabel }: {
  imageUrl: string;
  onPlace: (x: number, y: number) => void;
  children?: React.ReactNode;
  ariaLabel: string;
}) {
  const frame = useRef<HTMLDivElement>(null);
  const usable = /^https?:\/\//i.test(imageUrl);
  if (!usable) {
    return <p className="rounded-lg border border-dashed border-evergreen-900/25 bg-white p-4 text-center text-xs text-ink-soft">Enter a valid image URL above to place markers on it.</p>;
  }
  return (
    <div
      ref={frame}
      className="relative inline-block max-w-full cursor-crosshair select-none overflow-hidden rounded-xl border border-evergreen-900/25 bg-white"
      role="button"
      tabIndex={0}
      aria-label={ariaLabel}
      data-testid="marker-placement-surface"
      onClick={(event) => {
        const rect = frame.current?.getBoundingClientRect();
        if (!rect || rect.width === 0 || rect.height === 0) return;
        const x = ((event.clientX - rect.left) / rect.width) * 100;
        const y = ((event.clientY - rect.top) / rect.height) * 100;
        onPlace(Math.min(100, Math.max(0, Math.round(x * 10) / 10)), Math.min(100, Math.max(0, Math.round(y * 10) / 10)));
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") { event.preventDefault(); onPlace(50, 50); }
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={imageUrl} alt="Marker placement surface" className="block max-h-80 max-w-full object-contain" onError={(e) => { (e.currentTarget as HTMLImageElement).alt = "The image could not be loaded — check the URL."; }} />
      {children}
    </div>
  );
}

// ─── Image labeling ────────────────────────────────────────────────────
export interface MarkerState { clientKey: string; id: string; x: number; y: number; answer: string }

export function ImageLabelingEditor({ imageUrl, markers, onImageUrl, onMarkers }: {
  imageUrl: string;
  markers: MarkerState[];
  onImageUrl: (next: string) => void;
  onMarkers: (next: MarkerState[]) => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="image-labeling-editor">
      <div>
        <h3 className="text-sm font-semibold text-evergreen-950">Image labeling — markers</h3>
        <p className="mt-1 text-xs text-ink-soft">Paste the diagram URL, then click the image wherever a marker belongs. Candidates type the label for each numbered marker; marking is exact (case-insensitive) against what you enter here.</p>
      </div>
      <Field label="Diagram image URL" hint="Any reachable https image — an uploaded diagram URL works well.">
        <Input type="url" value={imageUrl} onChange={(e) => onImageUrl(e.target.value)} placeholder="https://…/cell-diagram.png" />
      </Field>
      <ClickToPlaceImage imageUrl={imageUrl} ariaLabel="Click to add a marker" onPlace={(x, y) => onMarkers([...markers, { clientKey: newId(), id: newId(), x, y, answer: "" }])}>
        {markers.map((marker, index) => (
          <span key={marker.clientKey} aria-hidden="true" className="pointer-events-none absolute flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-evergreen-950 bg-gold-400 text-sm font-extrabold text-evergreen-950 shadow" style={{ left: `${marker.x}%`, top: `${marker.y}%` }}>{index + 1}</span>
        ))}
      </ClickToPlaceImage>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Markers ({markers.length}/30)</p>
        {markers.map((marker, index) => (
          <div key={marker.clientKey} className="flex flex-wrap items-center gap-2 rounded-lg border border-evergreen-900/10 bg-white p-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gold-400 text-sm font-extrabold">{index + 1}</span>
            <Input type="number" aria-label={`Marker ${index + 1} x (percent)`} value={String(marker.x)} onChange={(e) => onMarkers(markers.map((m, i) => (i === index ? { ...m, x: Number(e.target.value) } : m)))} className="w-20" />
            <Input type="number" aria-label={`Marker ${index + 1} y (percent)`} value={String(marker.y)} onChange={(e) => onMarkers(markers.map((m, i) => (i === index ? { ...m, y: Number(e.target.value) } : m)))} className="w-20" />
            <Input value={marker.answer} maxLength={120} aria-label={`Marker ${index + 1} accepted answer`} placeholder="Accepted label (e.g. Nucleus)" onChange={(e) => onMarkers(markers.map((m, i) => (i === index ? { ...m, answer: e.target.value } : m)))} className="min-w-40 flex-1" />
            <button type="button" className="text-sm text-red-700" aria-label={`Remove marker ${index + 1}`} onClick={() => onMarkers(markers.filter((_, i) => i !== index))}>✕</button>
          </div>
        ))}
        {markers.length === 0 && <p className="text-xs italic text-ink-soft">Click the image to add the first marker.</p>}
      </div>
    </div>
  );
}

// ─── Hotspot ───────────────────────────────────────────────────────────
export interface RegionState { clientKey: string; id: string; x: number; y: number; r: number }

export function HotspotEditor({ imageUrl, regions, correct, multiple, radius, onImageUrl, onRegions, onCorrect, onMultiple, onRadius }: {
  imageUrl: string;
  regions: RegionState[];
  correct: string[];
  multiple: boolean;
  radius: number;
  onImageUrl: (next: string) => void;
  onRegions: (next: RegionState[]) => void;
  onCorrect: (next: string[]) => void;
  onMultiple: (next: boolean) => void;
  onRadius: (next: number) => void;
}) {
  const toggleCorrect = (regionId: string) => {
    if (multiple) {
      onCorrect(correct.includes(regionId) ? correct.filter((id) => id !== regionId) : [...correct, regionId]);
    } else {
      onCorrect([regionId]);
    }
  };
  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="hotspot-editor">
      <div>
        <h3 className="text-sm font-semibold text-evergreen-950">Hotspot — clickable regions</h3>
        <p className="mt-1 text-xs text-ink-soft">Paste the image, click it to place a clickable region, set its size, then tick which region(s) are correct. Candidates tap the region they believe answers the question.</p>
      </div>
      <Field label="Image URL" hint="A map, a diagram or a photograph.">
        <Input type="url" value={imageUrl} onChange={(e) => onImageUrl(e.target.value)} placeholder="https://…/map-of-westafrica.png" />
      </Field>
      <div className="flex flex-wrap items-center gap-4">
        <label className="text-xs font-medium text-evergreen-900">New region size
          <input type="range" min={4} max={40} step={1} value={radius} aria-label="Region radius in percent" onChange={(e) => onRadius(Number(e.target.value))} className="ml-2 align-middle" />
          <span className="ml-1 tabular-nums">{radius}%</span>
        </label>
        <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
          <input type="checkbox" checked={multiple} onChange={(e) => onMultiple(e.target.checked)} className="h-4 w-4 accent-evergreen-700" />
          Multiple correct regions
        </label>
      </div>
      <ClickToPlaceImage imageUrl={imageUrl} ariaLabel="Click to add a hotspot region" onPlace={(x, y) => onRegions([...regions, { clientKey: newId(), id: newId(), x, y, r: radius }])}>
        {regions.map((region, index) => {
          const isCorrect = correct.includes(region.id);
          return (
            <span key={region.clientKey} aria-hidden="true" className={cn("pointer-events-none absolute flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 text-xs font-extrabold", isCorrect ? "border-evergreen-700 bg-evergreen-500/35 text-evergreen-950" : "border-evergreen-900/55 bg-white/30 text-evergreen-950")} style={{ left: `${region.x}%`, top: `${region.y}%`, width: `${region.r * 2}%`, minWidth: "1.75rem", aspectRatio: "1 / 1" }}>{index + 1}</span>
          );
        })}
      </ClickToPlaceImage>
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Regions ({regions.length}/20)</p>
        {regions.map((region, index) => (
          <div key={region.clientKey} className="flex flex-wrap items-center gap-2 rounded-lg border border-evergreen-900/10 bg-white p-2">
            <span className="flex h-7 w-7 items-center justify-center rounded-full border border-evergreen-900/30 text-sm font-extrabold">{index + 1}</span>
            <Input type="number" aria-label={`Region ${index + 1} x`} value={String(region.x)} onChange={(e) => onRegions(regions.map((r, i) => (i === index ? { ...r, x: Number(e.target.value) } : r)))} className="w-20" />
            <Input type="number" aria-label={`Region ${index + 1} y`} value={String(region.y)} onChange={(e) => onRegions(regions.map((r, i) => (i === index ? { ...r, y: Number(e.target.value) } : r)))} className="w-20" />
            <Input type="number" aria-label={`Region ${index + 1} radius`} value={String(region.r)} onChange={(e) => onRegions(regions.map((r, i) => (i === index ? { ...r, r: Math.max(2, Math.min(45, Number(e.target.value) || region.r)) } : r)))} className="w-20" />
            <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
              <input type="checkbox" checked={correct.includes(region.id)} onChange={() => toggleCorrect(region.id)} className="h-4 w-4 accent-evergreen-700" />
              Correct
            </label>
            <button type="button" className="ml-auto text-sm text-red-700" aria-label={`Remove region ${index + 1}`} onClick={() => { onRegions(regions.filter((_, i) => i !== index)); onCorrect(correct.filter((id) => id !== region.id)); }}>✕</button>
          </div>
        ))}
        {regions.length === 0 && <p className="text-xs italic text-ink-soft">Click the image to add the first region.</p>}
      </div>
    </div>
  );
}

// ─── Table completion ──────────────────────────────────────────────────
export interface TableCellEditor { kind: "text" | "blank"; text: string; answers: string }

export function TableCompletionEditor({ headers, rows, onHeaders, onRows }: {
  headers: string[];
  rows: TableCellEditor[][];
  onHeaders: (next: string[]) => void;
  onRows: (next: TableCellEditor[][]) => void;
}) {
  const colCount = headers.length;
  const blanks = rows.flat().filter((cell) => cell.kind === "blank").length;
  const setHeader = (index: number, value: string) => onHeaders(headers.map((h, i) => (i === index ? value : h)));
  const addColumn = () => {
    if (colCount >= 10) return;
    onHeaders([...headers, `Column ${colCount + 1}`]);
    onRows(rows.map((row) => [...row, { kind: "text", text: "", answers: "" }]));
  };
  const removeColumn = (index: number) => {
    if (colCount <= 1) return;
    onHeaders(headers.filter((_, i) => i !== index));
    onRows(rows.map((row) => row.filter((_, i) => i !== index)));
  };
  const addRow = () => {
    if (rows.length >= 30) return;
    onRows([...rows, Array.from({ length: colCount }, () => ({ kind: "text" as const, text: "", answers: "" }))]);
  };
  const setCell = (r: number, c: number, patch: Partial<TableCellEditor>) =>
    onRows(rows.map((row, ri) => (ri === r ? row.map((cell, ci) => (ci === c ? { ...cell, ...patch } : cell)) : row)));
  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="table-completion-editor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-evergreen-950">Table completion — fillable cells</h3>
          <p className="mt-1 text-xs text-ink-soft">Every cell can be fixed text or a blank the candidate fills. Blanks carry the accepted answers — one per line — and are marked automatically (case-insensitive; numbers tolerate rounding).</p>
        </div>
        <span className="rounded-full bg-evergreen-100 px-2.5 py-1 text-xs font-semibold text-evergreen-900">{blanks} blank(s)</span>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Columns</span>
        {headers.map((header, index) => (
          <span key={index} className="flex items-center gap-1">
            <Input value={header} maxLength={200} aria-label={`Column ${index + 1} heading`} onChange={(e) => setHeader(index, e.target.value)} className="w-32" />
            <button type="button" className="text-xs text-red-700" aria-label={`Remove column ${index + 1}`} onClick={() => removeColumn(index)}>✕</button>
          </span>
        ))}
        <Button type="button" variant="ghost" className="text-xs" onClick={addColumn}><Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add column</Button>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[36rem] border-collapse text-xs">
          <tbody>
            {rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c} className="border border-evergreen-900/15 p-1 align-top">
                    <div className="flex items-center gap-1">
                      <select
                        value={cell.kind}
                        aria-label={`Row ${r + 1}, column ${c + 1} cell kind`}
                        className="h-7 rounded border border-evergreen-900/30 bg-white px-1 text-[11px]"
                        onChange={(e) => setCell(r, c, { kind: e.target.value === "blank" ? "blank" : "text" })}
                      >
                        <option value="text">Text</option>
                        <option value="blank">Blank</option>
                      </select>
                      <button type="button" className="ml-auto text-[11px] text-red-700" aria-label={`Clear cell row ${r + 1} column ${c + 1}`} onClick={() => setCell(r, c, cell.kind === "blank" ? { answers: "" } : { text: "" })}>clear</button>
                    </div>
                    {cell.kind === "text" ? (
                      <Input value={cell.text} maxLength={200} aria-label={`Row ${r + 1} column ${c + 1} text`} onChange={(e) => setCell(r, c, { text: e.target.value })} className="mt-1 h-8 text-xs" placeholder="Fixed text…" />
                    ) : (
                      <Textarea value={cell.answers} rows={2} maxLength={600} aria-label={`Row ${r + 1} column ${c + 1} accepted answers, one per line`} onChange={(e) => setCell(r, c, { answers: e.target.value })} className="mt-1 w-full text-xs" placeholder={"Accepted answers\none per line"} />
                    )}
                  </td>
                ))}
                <td className="border-0 px-1 align-top">
                  <button type="button" className="mt-1 text-[11px] text-red-700" aria-label={`Remove row ${r + 1}`} onClick={() => onRows(rows.filter((_, i) => i !== r))}>✕</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Button type="button" variant="ghost" className="text-xs" onClick={addRow}><Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add row</Button>
    </div>
  );
}

// ─── Document-based source ─────────────────────────────────────────────
export function DocumentBasedEditor({ document, imageUrl, onDocument, onImageUrl }: {
  document: string;
  imageUrl: string;
  onDocument: (next: string) => void;
  onImageUrl: (next: string) => void;
}) {
  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="document-based-editor">
      <div>
        <h3 className="text-sm font-semibold text-evergreen-950">Source document</h3>
        <p className="mt-1 text-xs text-ink-soft">Paste the passage or embed a source image (a historical source, an article, a graph, a novel excerpt). Candidates see it above their answer workspace; questions about it go in the main prompt.</p>
      </div>
      <Field label="Source image URL (optional)">
        <Input type="url" value={imageUrl} onChange={(e) => onImageUrl(e.target.value)} placeholder="https://…/source-image.png" />
      </Field>
      <Field label="Source passage" hint="Shown verbatim above the answer area. Plain text, up to 20,000 characters.">
        <Textarea rows={8} value={document} maxLength={20000} onChange={(e) => onDocument(e.target.value)} placeholder="Paste the source here…" />
      </Field>
    </div>
  );
}

// ─── Structured graph marking rules ────────────────────────────────────
export interface StructuredMarkRuleState {
  id: string;
  label: string;
  tool: "graph" | "statistics" | "stem_leaf" | "data_table";
  mode: "graph_points" | "graph_segments" | string;
  points: string;
  tolerance: string;
  /** Flattened expected points, edited inline. */
  pointsList: { x: string; y: string }[];
  segmentsList: { x1: string; y1: string; x2: string; y2: string }[];
}

export function StructuredMarksEditor({ rules, onChange }: {
  rules: StructuredMarkRuleState[];
  onChange: (next: StructuredMarkRuleState[]) => void;
}) {
  const update = (index: number, patch: Partial<StructuredMarkRuleState>) =>
    onChange(rules.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));
  const updatePoint = (ruleIndex: number, pointIndex: number, patch: Partial<{ x: string; y: string }>) =>
    update(ruleIndex, { pointsList: rules[ruleIndex].pointsList.map((point, i) => (i === pointIndex ? { ...point, ...patch } : point)) });
  const updateSegment = (ruleIndex: number, segIndex: number, patch: Partial<{ x1: string; y1: string; x2: string; y2: string }>) =>
    update(ruleIndex, { segmentsList: rules[ruleIndex].segmentsList.map((segment, i) => (i === segIndex ? { ...segment, ...patch } : segment)) });
  return (
    <div className="space-y-3 rounded-xl border border-evergreen-900/15 bg-cream/50 p-4" data-testid="structured-marks-editor">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-evergreen-950">Structured marking (automatic)</h3>
          <p className="mt-1 text-xs text-ink-soft">Optional automatic marks for the graph or table the candidate builds — based on the structured data they enter, not on pixels. Each rule awards its marks proportionally to matched elements. Rules of other kinds stored on the question are preserved untouched.</p>
        </div>
        <Button type="button" variant="ghost" className="text-xs" onClick={() => onChange([...rules, { id: newId(), label: `Rule ${rules.length + 1}`, tool: "graph", mode: "graph_points", points: "1", tolerance: "0.1", pointsList: [{ x: "", y: "" }], segmentsList: [] }])}>
          <Plus className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />Add rule
        </Button>
      </div>
      {rules.length === 0 && <p className="text-xs italic text-ink-soft">No structured rules yet. Without them the response is marked by the organizer.</p>}
      {rules.map((rule, ruleIndex) => {
        const editable = rule.tool === "graph" && (rule.mode === "graph_points" || rule.mode === "graph_segments");
        return (
          <div key={rule.id} className="space-y-2 rounded-lg border border-evergreen-900/10 bg-white p-3">
            <div className="flex flex-wrap items-center gap-2">
              <Input value={rule.label} maxLength={120} aria-label={`Rule ${ruleIndex + 1} label`} placeholder="e.g. Correct vertex" onChange={(e) => update(ruleIndex, { label: e.target.value })} className="min-w-40 flex-1" />
              <select value={rule.mode} aria-label={`Rule ${ruleIndex + 1} mode`} className="h-10 rounded-lg border border-evergreen-900/55 bg-white px-2 text-xs" onChange={(e) => update(ruleIndex, { mode: e.target.value })}>
                <option value="graph_points">Graph — points the candidate must plot</option>
                <option value="graph_segments">Graph — line segments the candidate must draw</option>
                <option value="statistics">Statistics chart (kept as-is)</option>
                <option value="stem_leaf">Stem-and-leaf (kept as-is)</option>
                <option value="data_table">Data table (kept as-is)</option>
              </select>
              <Input type="number" min="0.5" step="0.5" aria-label={`Rule ${ruleIndex + 1} marks`} value={rule.points} onChange={(e) => update(ruleIndex, { points: e.target.value })} className="w-20" title="Marks" />
              <Input type="number" min="0" step="0.01" aria-label={`Rule ${ruleIndex + 1} tolerance`} value={rule.tolerance} onChange={(e) => update(ruleIndex, { tolerance: e.target.value })} className="w-20" title="Tolerance" />
              <button type="button" className="text-sm text-red-700" aria-label={`Remove rule ${ruleIndex + 1}`} onClick={() => onChange(rules.filter((_, i) => i !== ruleIndex))}><Trash2 className="h-4 w-4" aria-hidden="true" /></button>
            </div>
            {!editable ? (
              <p className="text-xs italic text-ink-soft">This rule is stored on the question and kept unchanged. Edit statistics/stem-leaf/data-table rules through their own authoring flows.</p>
            ) : rule.mode === "graph_points" ? (
              <div className="space-y-1.5 pl-1">
                {rule.pointsList.map((point, pointIndex) => (
                  <div key={pointIndex} className="flex items-center gap-2 text-xs">
                    <span className="w-24 text-ink-soft">Expected point {pointIndex + 1}</span>
                    <span>x =</span><Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} point ${pointIndex + 1} x`} value={point.x} onChange={(e) => updatePoint(ruleIndex, pointIndex, { x: e.target.value })} className="w-24" />
                    <span>y =</span><Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} point ${pointIndex + 1} y`} value={point.y} onChange={(e) => updatePoint(ruleIndex, pointIndex, { y: e.target.value })} className="w-24" />
                    <button type="button" className="text-xs text-red-700" aria-label={`Remove point ${pointIndex + 1}`} onClick={() => update(ruleIndex, { pointsList: rule.pointsList.filter((_, i) => i !== pointIndex) })}>✕</button>
                  </div>
                ))}
                <Button type="button" variant="ghost" className="text-xs" onClick={() => update(ruleIndex, { pointsList: [...rule.pointsList, { x: "", y: "" }] })}><Plus className="mr-1 inline h-3 w-3" aria-hidden="true" />Add expected point</Button>
              </div>
            ) : (
              <div className="space-y-1.5 pl-1">
                {rule.segmentsList.map((segment, segmentIndex) => (
                  <div key={segmentIndex} className="flex flex-wrap items-center gap-2 text-xs">
                    <span className="w-24 text-ink-soft">Segment {segmentIndex + 1}</span>
                    <span>x1 =</span>
                    <Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} segment ${segmentIndex + 1} x1`} value={segment.x1} onChange={(e) => updateSegment(ruleIndex, segmentIndex, { x1: e.target.value })} className="w-20" />
                    <span>y1 =</span>
                    <Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} segment ${segmentIndex + 1} y1`} value={segment.y1} onChange={(e) => updateSegment(ruleIndex, segmentIndex, { y1: e.target.value })} className="w-20" />
                    <span>x2 =</span>
                    <Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} segment ${segmentIndex + 1} x2`} value={segment.x2} onChange={(e) => updateSegment(ruleIndex, segmentIndex, { x2: e.target.value })} className="w-20" />
                    <span>y2 =</span>
                    <Input type="number" step="any" aria-label={`Rule ${ruleIndex + 1} segment ${segmentIndex + 1} y2`} value={segment.y2} onChange={(e) => updateSegment(ruleIndex, segmentIndex, { y2: e.target.value })} className="w-20" />
                    <button type="button" className="text-xs text-red-700" aria-label={`Remove segment ${segmentIndex + 1}`} onClick={() => update(ruleIndex, { segmentsList: rule.segmentsList.filter((_, i) => i !== segmentIndex) })}>✕</button>
                  </div>
                ))}
                <Button type="button" variant="ghost" className="text-xs" onClick={() => update(ruleIndex, { segmentsList: [...rule.segmentsList, { x1: "", y1: "", x2: "", y2: "" }] })}><Plus className="mr-1 inline h-3 w-3" aria-hidden="true" />Add expected segment</Button>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
