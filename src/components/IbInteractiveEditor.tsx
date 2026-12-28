"use client";

import { useMemo, useRef, useState, type PointerEvent } from "react";
import { Button, Field, Input, Select } from "@/components/ui";
import {
  emptyIbInteractive,
  ibSlotIdsInDoc,
  normaliseIbInteractive,
  type IbInteractiveConfig,
  type IbSlot,
  type IbTokenKind,
} from "@/lib/ibInteractive";
import type { RichDoc } from "@/lib/content";

/**
 * Visual authoring panel for the additive IB interactive layer. No JSON, no
 * code: the teacher clicks buttons to place small answer boxes and drop zones
 * in the prompt, builds a tile bank, paints clickable zones on an image and
 * defines connections. Answer keys are stored server-side in `config.ib` and
 * are never rendered on a candidate page.
 */
export function IbInteractiveEditor({
  value,
  onChange,
  promptDoc,
  onInsertSlot,
}: {
  value: unknown;
  onChange: (next: IbInteractiveConfig) => void;
  promptDoc: RichDoc;
  onInsertSlot: (kind: "blank" | "drop") => void;
}) {
  const cfg = normaliseIbInteractive(value) ?? emptyIbInteractive();
  const patch = (next: Partial<IbInteractiveConfig>) => onChange({ ...cfg, ...next });
  const [painting, setPainting] = useState<{ x: number; y: number } | null>(null);
  const paintRef = useRef<HTMLDivElement>(null);
  const docSlotIds = ibSlotIdsInDoc(promptDoc);

  // Every slot shown corresponds to a real node in the prompt; the key is kept
  // alongside the node so deleting the node removes its key too.
  const effectiveSlots = useMemo(() => {
    const allowed = new Set(docSlotIds);
    const kept = cfg.slots.filter((s) => allowed.has(s.id));
    for (const id of docSlotIds) {
      if (!kept.some((s) => s.id === id)) {
        kept.push({ id, kind: id.startsWith("d") ? "drop" : "blank", label: "", width: 8, capacity: 1 });
      }
    }
    return kept;
  }, [cfg.slots, docSlotIds.join("|")]); // eslint-disable-line react-hooks/exhaustive-deps

  const updateSlot = (id: string, changes: Partial<IbSlot>) =>
    patch({ slots: cfg.slots.map((s) => (s.id === id ? { ...s, ...changes } : s)) });

  const onPaintDown = (event: PointerEvent<HTMLDivElement>) => {
    const rect = paintRef.current?.getBoundingClientRect();
    if (!rect) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    setPainting({ x: Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100)), y: Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100)) });
  };
  const onPaintUp = (event: PointerEvent<HTMLDivElement>) => {
    if (!painting) return;
    const rect = paintRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x2 = Math.max(0, Math.min(100, ((event.clientX - rect.left) / rect.width) * 100));
    const y2 = Math.max(0, Math.min(100, ((event.clientY - rect.top) / rect.height) * 100));
    const x = Math.min(painting.x, x2);
    const y = Math.min(painting.y, y2);
    const w = Math.max(4, Math.abs(x2 - painting.x));
    const h = Math.max(4, Math.abs(y2 - painting.y));
    const id = `h${Date.now().toString(36).slice(-4)}`;
    patch({
      hotspots: [...cfg.hotspots, {
        id, label: `Region ${cfg.hotspots.length + 1}`, shape: "rect",
        x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10,
        w: Math.round(w * 10) / 10, h: Math.round(h * 10) / 10,
        answer: "required",
      }],
    });
    setPainting(null);
  };

  return (
    <div className="space-y-4 rounded-xl border border-evergreen-900/15 bg-cream/40 p-4" data-ib-editor="true">
      <div>
        <h3 className="font-display text-base font-semibold text-evergreen-950">Interactive IB layers (visual)</h3>
        <p className="mt-1 text-xs text-ink-soft">
          Place small answer boxes and drop zones directly in the question above, add tiles, paint clickable image regions or connect items. No code required.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Short student instruction">
          <Input value={cfg.instructions} onChange={(e) => patch({ instructions: e.target.value })} placeholder="Fill the boxes or drag the tiles…" />
        </Field>
        <Field label="MYP criterion">
          <Select value={cfg.criterion} onChange={(e) => patch({ criterion: e.target.value as IbInteractiveConfig["criterion"] })}>
            <option value="A">A — Knowing and understanding</option>
            <option value="B">B — Investigating patterns</option>
            <option value="C">C — Communicating</option>
            <option value="D">D — Applying mathematics</option>
          </Select>
        </Field>
        <Field as="div" label="Correction">
          <label className="mt-2 flex items-center gap-2 text-sm text-evergreen-900">
            <input type="checkbox" className="h-4 w-4 accent-evergreen-700" checked={cfg.autoMark} onChange={(e) => patch({ autoMark: e.target.checked })} />
            Automatic where an answer key is set (otherwise manual)
          </label>
        </Field>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button type="button" variant="outline" className="text-xs" onClick={() => onInsertSlot("blank")}>+ Small answer box in text</Button>
        <Button type="button" variant="outline" className="text-xs" onClick={() => onInsertSlot("drop")}>+ Drop box in text</Button>
      </div>

      {docSlotIds.length > 0 ? (
        <div className="space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Boxes in the question — expected answers</p>
          {effectiveSlots.map((slot) => (
            <div key={slot.id} className="grid gap-2 rounded-lg border border-evergreen-900/10 bg-white p-2 sm:grid-cols-[auto_1fr_1fr_1fr]">
              <span className="self-center rounded bg-evergreen-50 px-2 py-1 font-mono text-xs text-evergreen-900">{slot.id}</span>
              <Input value={slot.label} onChange={(e) => updateSlot(slot.id, { label: e.target.value })} placeholder="Hint shown in the box" />
              {slot.kind === "blank" ? (
                <>
                  <Input value={slot.answer ?? ""} onChange={(e) => updateSlot(slot.id, { answer: e.target.value })} placeholder="Correct answer (key)" />
                  <Input value={(slot.accept ?? []).join(", ")} onChange={(e) => updateSlot(slot.id, { accept: e.target.value.split(",").map((s) => s.trim()).filter(Boolean) })} placeholder="Other accepted answers" />
                </>
              ) : (
                <>
                  <Select value={slot.token ?? ""} onChange={(e) => updateSlot(slot.id, { token: e.target.value, tokens: [] })}>
                    <option value="">Expected tile…</option>
                    {cfg.tokens.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </Select>
                  <Input type="number" min={1} max={6} value={slot.capacity} onChange={(e) => updateSlot(slot.id, { capacity: Number(e.target.value) })} placeholder="Capacity" />
                </>
              )}
            </div>
          ))}
        </div>
      ) : (
        <p className="rounded-lg bg-white px-3 py-2 text-xs text-ink-soft">
          Click a button above to insert your first answer box into the question text (or into a table cell).
        </p>
      )}

      {/* Tile bank */}
      <div className="space-y-2 rounded-lg border border-evergreen-900/10 bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Draggable tiles (numbers, symbols, −, labels, lines)</p>
          <Button type="button" variant="ghost" className="text-xs" onClick={() => patch({ tokens: [...cfg.tokens, { id: `t${Date.now().toString(36).slice(-4)}`, label: "", kind: "number" }] })}>+ Add tile</Button>
        </div>
        {cfg.tokens.map((token, index) => (
          <div key={token.id} className="flex items-center gap-2">
            <Input value={token.label} onChange={(e) => patch({ tokens: cfg.tokens.map((t) => t.id === token.id ? { ...t, label: e.target.value } : t) })} placeholder="e.g. 7, −, x², numerator" />
            <Select value={token.kind} onChange={(e) => patch({ tokens: cfg.tokens.map((t) => t.id === token.id ? { ...t, kind: e.target.value as IbTokenKind } : t) })}>
              <option value="number">Number</option>
              <option value="symbol">Symbol</option>
              <option value="dash">Dash / line</option>
              <option value="label">Label</option>
              <option value="line">Line style</option>
            </Select>
            <button type="button" className="text-sm text-red-700" aria-label={`Remove tile ${index + 1}`} onClick={() => patch({ tokens: cfg.tokens.filter((t) => t.id !== token.id) })}>✕</button>
          </div>
        ))}
        <div className="flex flex-wrap gap-3 pt-1 text-xs text-evergreen-900">
          <label><input type="checkbox" className="mr-1 accent-evergreen-700" checked={cfg.settings.allowReuse} onChange={(e) => patch({ settings: { ...cfg.settings, allowReuse: e.target.checked } })} />Reuse a tile</label>
          <label><input type="checkbox" className="mr-1 accent-evergreen-700" checked={cfg.settings.distractors} onChange={(e) => patch({ settings: { ...cfg.settings, distractors: e.target.checked } })} />Include distractors</label>
          <label><input type="checkbox" className="mr-1 accent-evergreen-700" checked={cfg.settings.partialCredit} onChange={(e) => patch({ settings: { ...cfg.settings, partialCredit: e.target.checked } })} />Partial credit</label>
        </div>
      </div>

      {/* Clickable image zones */}
      <div className="space-y-2 rounded-lg border border-evergreen-900/10 bg-white p-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Clickable zones on an image or diagram</p>
        <Field label="Background image URL (optional — drag on the canvas below to paint a zone)">
          <Input value={cfg.backgroundUrl} onChange={(e) => patch({ backgroundUrl: e.target.value })} placeholder="/exam-figures/… or https://…" />
        </Field>
        <div
          ref={paintRef}
          onPointerDown={onPaintDown}
          onPointerUp={onPaintUp}
          className="ib-paint-canvas relative h-40 w-full touch-none overflow-hidden rounded-lg border border-dashed border-evergreen-700/40 bg-evergreen-50/40"
        >
          {cfg.backgroundUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={cfg.backgroundUrl} alt="" className="pointer-events-none h-full w-full object-contain" />
          ) : (
            <span className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-ink-soft">Drag to paint a clickable zone</span>
          )}
          {cfg.hotspots.map((h) => (
            <span
              key={h.id}
              className="ib-paint-zone"
              style={{ left: `${h.x}%`, top: `${h.y}%`, width: `${h.w}%`, height: `${h.h}%`, borderRadius: h.shape === "circle" ? "9999px" : undefined }}
            >{h.label}</span>
          ))}
          {painting ? (
            <span className="ib-paint-zone is-new" style={{
              left: `${Math.min(painting.x, 90)}%`, top: `${Math.min(painting.y, 85)}%`,
              width: "10%", height: "15%",
            }} />
          ) : null}
        </div>
        {cfg.hotspots.map((h) => (
          <div key={h.id} className="flex items-center gap-2">
            <Input value={h.label} onChange={(e) => patch({ hotspots: cfg.hotspots.map((x) => x.id === h.id ? { ...x, label: e.target.value } : x) })} placeholder="Zone label" />
            <Select value={h.shape} onChange={(e) => patch({ hotspots: cfg.hotspots.map((x) => x.id === h.id ? { ...x, shape: e.target.value as "rect" | "circle" } : x) })}>
              <option value="rect">Rectangle</option>
              <option value="circle">Circle</option>
            </Select>
            <label className="whitespace-nowrap text-xs text-evergreen-900">
              <input type="checkbox" className="mr-1 accent-evergreen-700" checked={Boolean(h.answer)} onChange={(e) => patch({ hotspots: cfg.hotspots.map((x) => x.id === h.id ? { ...x, answer: e.target.checked ? "required" : undefined } : x) })} />
              Expected
            </label>
            <button type="button" className="text-sm text-red-700" aria-label={`Remove zone ${h.label}`} onClick={() => patch({ hotspots: cfg.hotspots.filter((x) => x.id !== h.id) })}>✕</button>
          </div>
        ))}
      </div>

      {/* Connections */}
      <div className="space-y-2 rounded-lg border border-evergreen-900/10 bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Connect elements</p>
          <Button type="button" variant="ghost" className="text-xs" onClick={() => patch({ connections: [...cfg.connections, { id: `c${Date.now().toString(36).slice(-4)}`, left: "", right: "", answer: "required" }] })}>+ Add pair</Button>
        </div>
        {cfg.connections.map((c) => (
          <div key={c.id} className="flex items-center gap-2">
            <Input value={c.left} onChange={(e) => patch({ connections: cfg.connections.map((x) => x.id === c.id ? { ...x, left: e.target.value } : x) })} placeholder="Left item" />
            <span aria-hidden="true">→</span>
            <Input value={c.right} onChange={(e) => patch({ connections: cfg.connections.map((x) => x.id === c.id ? { ...x, right: e.target.value } : x) })} placeholder="Right item" />
            <label className="whitespace-nowrap text-xs text-evergreen-900">
              <input type="checkbox" className="mr-1 accent-evergreen-700" checked={Boolean(c.answer)} onChange={(e) => patch({ connections: cfg.connections.map((x) => x.id === c.id ? { ...x, answer: e.target.checked ? "required" : undefined } : x) })} />
              Expected
            </label>
            <button type="button" className="text-sm text-red-700" aria-label={`Remove pair ${c.left}`} onClick={() => patch({ connections: cfg.connections.filter((x) => x.id !== c.id) })}>✕</button>
          </div>
        ))}
      </div>
    </div>
  );
}
