/**
 * EVALORA — shared interactive question formats.
 *
 * The six formats added alongside the originals (drag_and_drop,
 * image_labeling, hotspot, table_completion, graph_based, document_based)
 * keep everything they need in `questions.config` (authoring) and emit a
 * small, typed `answer` payload at submission time. This module is the
 * single source of truth for:
 *
 *   · the shapes of those configs (and hard limits),
 *   · answer-payload validation for the save path,
 *   · candidate-safe serialization (answer keys never leave the server),
 *   · deterministic auto-scoring, and
 *   · the "work present?" / "reveal summary" helpers the rest of the app uses.
 *
 * Nothing here talks to the database; it is pure and safely importable from
 * client components.
 */

export const INTERACTIVE_TYPES = [
  "drag_and_drop",
  "image_labeling",
  "hotspot",
  "table_completion",
  "graph_based",
  "document_based",
] as const;
export type InteractiveType = (typeof INTERACTIVE_TYPES)[number];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asString = (value: unknown, max: number): string | null =>
  typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;

const id = (value: unknown, max = 40): string | null => {
  const str = asString(value, max);
  return str && /^[A-Za-z0-9_-]+$/.test(str) ? str : null;
};

const finiteNumber = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : typeof value === "string" && value.trim() ? Number(value) : NaN;
  return Number.isFinite(n) ? n : null;
};

const httpImage = (value: unknown): string | null => {
  const str = asString(value, 2000);
  return str && /^https?:\/\//i.test(str) ? str : null;
};

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

// ─── Limits ────────────────────────────────────────────────────────────
export const INTERACTIVE_LIMITS = {
  items: 24,
  zones: 8,
  markers: 30,
  regions: 20,
  rows: 30,
  columns: 10,
  cellText: 200,
  answersPerBlank: 8,
  answerText: 120,
  label: 120,
  document: 20_000,
  targets: 8,
} as const;

// ─── Drag and drop ─────────────────────────────────────────────────────
export interface DragDropItem { id: string; label: string; zone: string }
export interface DragDropZone { id: string; label: string }
export interface DragDropConfig { items: DragDropItem[]; zones: DragDropZone[] }

export function parseDragDropConfig(raw: unknown): DragDropConfig | null {
  if (!isRecord(raw) || !Array.isArray(raw.items) || !Array.isArray(raw.zones)) return null;
  const zones: DragDropZone[] = [];
  for (const entry of raw.zones.slice(0, INTERACTIVE_LIMITS.zones)) {
    if (!isRecord(entry)) return null;
    const zid = id(entry.id);
    const label = asString(entry.label, INTERACTIVE_LIMITS.label);
    if (!zid || !label) return null;
    if (zones.some((z) => z.id === zid)) return null;
    zones.push({ id: zid, label });
  }
  if (zones.length < 2) return null;
  const items: DragDropItem[] = [];
  const seenItem = new Set<string>();
  for (const entry of raw.items.slice(0, INTERACTIVE_LIMITS.items)) {
    if (!isRecord(entry)) return null;
    const iid = id(entry.id);
    const label = asString(entry.label, INTERACTIVE_LIMITS.label);
    const zone = id(entry.zone);
    if (!iid || !label || !zone || seenItem.has(iid)) return null;
    if (!zones.some((z) => z.id === zone)) return null;
    seenItem.add(iid);
    items.push({ id: iid, label, zone });
  }
  if (items.length < 2) return null;
  return { items, zones };
}

/** Candidate-safe payload: labels and zone names only — never the key. */
export function publicDragDrop(cfg: DragDropConfig, shuffle: (arr: DragDropItem[]) => DragDropItem[]) {
  return {
    items: shuffle([...cfg.items]).map(({ id: iid, label }) => ({ id: iid, label })),
    zones: cfg.zones.map(({ id: zid, label }) => ({ id: zid, label })),
  };
}

export type DragDropAnswer = { assignments?: Record<string, string> } | null;
export function validateDragDropAnswer(raw: unknown, cfg: DragDropConfig): { assignments: Record<string, string> } | null {
  if (!isRecord(raw) || !isRecord(raw.assignments)) return null;
  const itemIds = new Set(cfg.items.map((i) => i.id));
  const zoneIds = new Set(cfg.zones.map((z) => z.id));
  const assignments: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.assignments)) {
    if (!itemIds.has(key) || typeof value !== "string" || !zoneIds.has(value)) return null;
    assignments[key] = value;
  }
  return { assignments };
}

export function scoreDragDrop(cfg: DragDropConfig, raw: unknown, max: number) {
  const answer = validateDragDropAnswer(raw, cfg);
  if (!answer) return null; // caller throws ScoringError
  let hits = 0;
  for (const item of cfg.items) if (answer.assignments[item.id] === item.zone) hits++;
  const ratio = hits / cfg.items.length;
  return { isCorrect: hits === cfg.items.length, points: Math.round(ratio * max * 100) / 100 };
}

// ─── Image labeling ────────────────────────────────────────────────────
export interface ImageLabelMarker { id: string; x: number; y: number; answer: string }
export interface ImageLabelingConfig { image_url: string; markers: ImageLabelMarker[] }

export function parseImageLabelingConfig(raw: unknown): ImageLabelingConfig | null {
  if (!isRecord(raw)) return null;
  const image_url = httpImage(raw.image_url);
  if (!image_url || !Array.isArray(raw.markers)) return null;
  const markers: ImageLabelMarker[] = [];
  const seen = new Set<string>();
  for (const entry of raw.markers.slice(0, INTERACTIVE_LIMITS.markers)) {
    if (!isRecord(entry)) return null;
    const mid = id(entry.id);
    const x = finiteNumber(entry.x);
    const y = finiteNumber(entry.y);
    const answer = asString(entry.answer, INTERACTIVE_LIMITS.answerText);
    if (!mid || seen.has(mid) || x === null || y === null || !answer) return null;
    if (x < 0 || x > 100 || y < 0 || y > 100) return null;
    seen.add(mid);
    markers.push({ id: mid, x, y, answer });
  }
  if (markers.length < 1) return null;
  return { image_url, markers };
}

export function publicImageLabeling(cfg: ImageLabelingConfig) {
  return {
    image_url: cfg.image_url,
    markers: cfg.markers.map(({ id: mid, x, y }) => ({ id: mid, x, y })),
  };
}

export function validateLabelingAnswer(raw: unknown, cfg: ImageLabelingConfig): { labels: Record<string, string> } | null {
  if (!isRecord(raw) || !isRecord(raw.labels)) return null;
  const markerIds = new Set(cfg.markers.map((m) => m.id));
  const labels: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.labels)) {
    if (!markerIds.has(key) || typeof value !== "string") return null;
    if (value.length > INTERACTIVE_LIMITS.answerText) return null;
    labels[key] = value;
  }
  return { labels };
}

export function scoreImageLabeling(cfg: ImageLabelingConfig, raw: unknown, max: number) {
  const answer = validateLabelingAnswer(raw, cfg);
  if (!answer) return null;
  let hits = 0;
  for (const marker of cfg.markers) {
    const given = answer.labels[marker.id];
    if (typeof given === "string" && norm(given) === norm(marker.answer)) hits++;
  }
  const ratio = hits / cfg.markers.length;
  return { isCorrect: hits === cfg.markers.length, points: Math.round(ratio * max * 100) / 100 };
}

// ─── Hotspot ───────────────────────────────────────────────────────────
export interface HotspotRegion { id: string; x: number; y: number; r: number }
export interface HotspotConfig { image_url: string; regions: HotspotRegion[]; correct: string[]; multiple: boolean }

export function parseHotspotConfig(raw: unknown): HotspotConfig | null {
  if (!isRecord(raw)) return null;
  const image_url = httpImage(raw.image_url);
  if (!image_url || !Array.isArray(raw.regions) || !Array.isArray(raw.correct)) return null;
  const regions: HotspotRegion[] = [];
  const seen = new Set<string>();
  for (const entry of raw.regions.slice(0, INTERACTIVE_LIMITS.regions)) {
    if (!isRecord(entry)) return null;
    const rid = id(entry.id);
    const x = finiteNumber(entry.x);
    const y = finiteNumber(entry.y);
    const r = finiteNumber(entry.r);
    if (!rid || seen.has(rid) || x === null || y === null || r === null) return null;
    if (x < 0 || x > 100 || y < 0 || y > 100 || r <= 0 || r > 45) return null;
    seen.add(rid);
    regions.push({ id: rid, x, y, r });
  }
  if (regions.length < 1) return null;
  const correct = [...new Set(raw.correct.filter((value): value is string => typeof value === "string" && seen.has(value)))];
  if (correct.length < 1) return null;
  const multiple = raw.multiple === true;
  if (!multiple && correct.length !== 1) return null;
  return { image_url, regions, correct, multiple };
}

export function publicHotspot(cfg: HotspotConfig) {
  return {
    image_url: cfg.image_url,
    regions: cfg.regions.map(({ id: rid, x, y, r }) => ({ id: rid, x, y, r })),
    multiple: cfg.multiple,
  };
}

export function validateHotspotAnswer(raw: unknown, cfg: HotspotConfig): { region_ids: string[] } | null {
  if (!isRecord(raw) || !Array.isArray(raw.region_ids)) return null;
  const seen = new Set(cfg.regions.map((region) => region.id));
  const picks = raw.region_ids.filter((value): value is string => typeof value === "string" && seen.has(value));
  if (picks.length === 0) return null;
  if (picks.length > INTERACTIVE_LIMITS.targets) return null;
  return { region_ids: [...new Set(picks)] };
}

export function scoreHotspot(cfg: HotspotConfig, raw: unknown, max: number) {
  const answer = validateHotspotAnswer(raw, cfg);
  if (!answer) return null;
  const wanted = new Set(cfg.correct);
  const picked = new Set(answer.region_ids);
  if (!cfg.multiple) {
    const ok = picked.size === 1 && picked.has(cfg.correct[0]);
    return { isCorrect: ok, points: ok ? max : 0 };
  }
  let hits = 0, wrong = 0;
  picked.forEach((rid) => (wanted.has(rid) ? hits++ : wrong++));
  const ratio = Math.max(0, (hits - wrong) / wanted.size);
  return { isCorrect: ratio === 1, points: Math.round(ratio * max * 100) / 100 };
}

// ─── Table completion ──────────────────────────────────────────────────
export type TableCellSpec =
  | { kind: "text"; text: string }
  | { kind: "blank"; answers: string[] };

export interface TableCompletionConfig { headers: string[]; rows: TableCellSpec[][] }

export function parseTableCompletionConfig(raw: unknown): TableCompletionConfig | null {
  if (!isRecord(raw) || !Array.isArray(raw.headers) || !Array.isArray(raw.rows)) return null;
  const headers = raw.headers.slice(0, INTERACTIVE_LIMITS.columns)
    .map((cell) => asString(cell, INTERACTIVE_LIMITS.cellText) ?? "");
  if (headers.length < 1) return null;
  const rows: TableCellSpec[][] = [];
  let blanks = 0;
  for (const rawRow of raw.rows.slice(0, INTERACTIVE_LIMITS.rows)) {
    if (!Array.isArray(rawRow)) return null;
    const row: TableCellSpec[] = [];
    for (const rawCell of rawRow.slice(0, headers.length)) {
      if (!isRecord(rawCell)) return null;
      if (rawCell.kind === "blank") {
        const answers = (Array.isArray(rawCell.answers) ? rawCell.answers : [])
          .map((a) => asString(a, INTERACTIVE_LIMITS.answerText))
          .filter((a): a is string => Boolean(a))
          .slice(0, INTERACTIVE_LIMITS.answersPerBlank);
        if (!answers.length) return null;
        blanks++;
        row.push({ kind: "blank", answers });
      } else {
        row.push({ kind: "text", text: asString(rawCell.text, INTERACTIVE_LIMITS.cellText) ?? "" });
      }
    }
    while (row.length < headers.length) row.push({ kind: "text", text: "" });
    rows.push(row);
  }
  if (rows.length < 1 || blanks < 1) return null;
  return { headers, rows };
}

/** Candidate-safe table: blank cells carry only their slot id, never answers. */
export function publicTableCompletion(cfg: TableCompletionConfig) {
  return {
    headers: cfg.headers,
    rows: cfg.rows.map((row, r) =>
      row.map((cell, c) => cell.kind === "text"
        ? { kind: "text" as const, text: cell.text }
        : { kind: "blank" as const, id: `${r}:${c}` }),
    ),
  };
}

export function blankSlotIds(cfg: TableCompletionConfig): string[] {
  const ids: string[] = [];
  cfg.rows.forEach((row, r) => row.forEach((cell, c) => { if (cell.kind === "blank") ids.push(`${r}:${c}`); }));
  return ids;
}

export function validateTableCellsAnswer(raw: unknown, cfg: TableCompletionConfig): { cells: Record<string, string> } | null {
  if (!isRecord(raw) || !isRecord(raw.cells)) return null;
  const valid = new Set(blankSlotIds(cfg));
  const cells: Record<string, string> = {};
  for (const [key, value] of Object.entries(raw.cells)) {
    if (!valid.has(key) || typeof value !== "string") return null;
    if (value.length > INTERACTIVE_LIMITS.cellText) return null;
    cells[key] = value;
  }
  return { cells };
}

const numericEquivalent = (a: string, b: string): boolean => {
  const na = finiteNumber(a.replace(/,/g, ""));
  const nb = finiteNumber(b.replace(/,/g, ""));
  if (na === null || nb === null) return false;
  const tolerance = Math.max(1e-9, Math.abs(nb) * 1e-6);
  return Math.abs(na - nb) <= tolerance;
};

export function scoreTableCompletion(cfg: TableCompletionConfig, raw: unknown, max: number) {
  const answer = validateTableCellsAnswer(raw, cfg);
  if (!answer) return null;
  const blanks: { r: number; c: number; answers: string[] }[] = [];
  cfg.rows.forEach((row, r) => row.forEach((cell, c) => {
    if (cell.kind === "blank") blanks.push({ r, c, answers: cell.answers });
  }));
  let hits = 0;
  for (const blank of blanks) {
    const given = answer.cells[`${blank.r}:${blank.c}`];
    if (typeof given !== "string" || !given.trim()) continue;
    const givenNorm = norm(given);
    const ok = blank.answers.some((accepted) => {
      const acceptedNorm = norm(accepted);
      return givenNorm === acceptedNorm || numericEquivalent(given, accepted);
    });
    if (ok) hits++;
  }
  const ratio = hits / blanks.length;
  return { isCorrect: hits === blanks.length, points: Math.round(ratio * max * 100) / 100 };
}

// ─── Document-based (source passage) ───────────────────────────────────
export interface DocumentBasedConfig { document: string; image_url: string | null }

export function parseDocumentBasedConfig(raw: unknown): DocumentBasedConfig | null {
  if (!isRecord(raw)) return null;
  const document = asString(raw.document, INTERACTIVE_LIMITS.document);
  const image = raw.image_url ? httpImage(raw.image_url) : null;
  if (raw.image_url && !image) return null;
  if (!document && !image) return null;
  return { document: document ?? "", image_url: image };
}

export function publicDocumentBased(cfg: DocumentBasedConfig) {
  return { document: cfg.document, image_url: cfg.image_url };
}

// ─── Reveal summaries (post-release only) ──────────────────────────────
export function revealSummaryForInteractive(type: string, cfgRaw: unknown): string[] {
  const cfg = isRecord(cfgRaw) ? cfgRaw : {};
  if (type === "drag_and_drop") {
    const parsed = parseDragDropConfig(cfg.drag_drop);
    if (!parsed) return [];
    const zoneLabel = new Map(parsed.zones.map((z) => [z.id, z.label]));
    return parsed.items.map((item) => `${item.label} → ${zoneLabel.get(item.zone) ?? item.zone}`);
  }
  if (type === "image_labeling") {
    const parsed = parseImageLabelingConfig(cfg.image_labeling);
    if (!parsed) return [];
    return parsed.markers.map((marker, index) => `Marker ${index + 1} → ${marker.answer}`);
  }
  if (type === "hotspot") {
    const parsed = parseHotspotConfig(cfg.hotspot);
    if (!parsed) return [];
    return parsed.correct.map((rid) => {
      const index = parsed.regions.findIndex((region) => region.id === rid);
      return `Region ${index + 1}`;
    });
  }
  if (type === "table_completion") {
    const parsed = parseTableCompletionConfig(cfg.table_completion);
    if (!parsed) return [];
    const lines: string[] = [];
    parsed.rows.forEach((row, r) => row.forEach((cell, c) => {
      if (cell.kind === "blank") lines.push(`Row ${r + 1} · Col ${c + 1} → ${cell.answers[0]}`);
    }));
    return lines;
  }
  if (type === "graph_based" || type === "document_based") {
    return ["Written response — marked by the organizer."];
  }
  return [];
}

// ─── Validation helpers shared by save-time checks ─────────────────────
export function interactiveConfigIssues(type: string, cfgRaw: unknown): string[] {
  const cfg = isRecord(cfgRaw) ? cfgRaw : {};
  const issues: string[] = [];
  if (type === "drag_and_drop") {
    const parsed = parseDragDropConfig(cfg.drag_drop);
    if (!parsed) issues.push("drag-and-drop needs at least two zones and two labelled items, each assigned to a zone");
  } else if (type === "image_labeling") {
    const parsed = parseImageLabelingConfig(cfg.image_labeling);
    if (!parsed) issues.push("image labeling needs an image URL and at least one marker with an accepted answer");
  } else if (type === "hotspot") {
    const parsed = parseHotspotConfig(cfg.hotspot);
    if (!parsed) issues.push("hotspot needs an image URL, at least one clickable region and the correct region(s) marked");
    else if (!parsed.multiple && parsed.correct.length !== 1) issues.push("single-answer hotspot must mark exactly one correct region");
  } else if (type === "table_completion") {
    const parsed = parseTableCompletionConfig(cfg.table_completion);
    if (!parsed) issues.push("table completion needs at least one blank cell with an accepted answer");
  } else if (type === "document_based") {
    const parsed = parseDocumentBasedConfig(cfg.document_based);
    if (!parsed) issues.push("document-based needs a source passage or a source image URL");
  }
  return issues;
}

/** Presence checks for a submitted answer (candidate paper / autosave guards). */
export function hasInteractiveWork(type: string, answer: unknown): boolean {
  if (!isRecord(answer)) return false;
  if (type === "drag_and_drop") return isRecord(answer.assignments) && Object.keys(answer.assignments).length > 0;
  if (type === "image_labeling") return isRecord(answer.labels) && Object.values(answer.labels).some((v) => typeof v === "string" && v.trim());
  if (type === "hotspot") return Array.isArray(answer.region_ids) && answer.region_ids.length > 0;
  if (type === "table_completion") return isRecord(answer.cells) && Object.values(answer.cells).some((v) => typeof v === "string" && v.trim());
  return false;
}
