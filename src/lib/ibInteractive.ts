/**
 * IB (MYP) interactive question layer — additive to the existing 13 question
 * types. Nothing here replaces `dragdrop`, `assess_parts`, `graphSpec` or the
 * scoring engine: it adds inline blanks / drop boxes inside a prompt (text,
 * tables, image captions), clickable image zones and element connections to
 * ANY existing question type through `questions.config.ib`.
 *
 * One strict rule governs every export in this file: the server owns the key,
 * the browser only ever receives `publicIbInteractive(config)`, which removes
 * every `answer`, `accept`, `token` and `tokens` field before serialisation.
 *
 * Stored: questions.config.ib = IbInteractiveConfig
 * Answer:  exam_answers.answer.ib = IbAnswer
 */

import { textAnswersMatch } from "./assessParts";

export const IB_CRITERIA = ["A", "B", "C", "D"] as const;
export type IbCriterion = (typeof IB_CRITERIA)[number];

export const IB_TOKEN_KINDS = ["number", "symbol", "dash", "label", "line"] as const;
export type IbTokenKind = (typeof IB_TOKEN_KINDS)[number];

export const IB_LIMITS = {
  instructions: 400,
  tokens: 32,
  slots: 24,
  hotspots: 12,
  connections: 16,
  label: 120,
  answer: 240,
  blankLength: 120,
  backgroundUrl: 2048,
} as const;

export interface IbToken {
  id: string;
  label: string;
  kind: IbTokenKind;
}

export interface IbSlot {
  id: string;
  kind: "blank" | "drop";
  /** Visible hint printed inside/next to the slot. */
  label: string;
  /** Blank width in characters (4–24). */
  width: number;
  /** How many tokens a drop slot accepts (1–6). */
  capacity: number;
  /** Server-only answer key for blanks. */
  answer?: string;
  /** Server-only accepted variants for blanks. */
  accept?: string[];
  /** Server-only expected token id(s) for drop slots. */
  token?: string;
  tokens?: string[];
}

export interface IbHotspot {
  id: string;
  label: string;
  shape: "rect" | "circle";
  /** Normalised 0–100 coordinates so the overlay scales with any screen. */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Server-only: truthy means this zone must be selected. */
  answer?: string;
}

export interface IbConnection {
  id: string;
  left: string;
  right: string;
  /** Server-only: truthy means this pair is expected. */
  answer?: string;
}

export interface IbInteractiveSettings {
  allowReuse: boolean;
  distractors: boolean;
  partialCredit: boolean;
  showUndo: boolean;
  showReset: boolean;
}

export interface IbInteractiveConfig {
  version: 1;
  instructions: string;
  criterion: IbCriterion;
  autoMark: boolean;
  backgroundUrl: string;
  tokens: IbToken[];
  slots: IbSlot[];
  hotspots: IbHotspot[];
  connections: IbConnection[];
  settings: IbInteractiveSettings;
}

export interface PublicIbToken {
  id: string;
  label: string;
  kind: IbTokenKind;
}

export interface PublicIbSlot {
  id: string;
  kind: "blank" | "drop";
  label: string;
  width: number;
  capacity: number;
}

export interface PublicIbHotspot {
  id: string;
  label: string;
  shape: "rect" | "circle";
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface PublicIbConnection {
  id: string;
  left: string;
  right: string;
}

/** Candidate-safe projection. No key field can survive this function. */
export interface PublicIbInteractive {
  version: 1;
  instructions: string;
  criterion: IbCriterion;
  autoMark: boolean;
  backgroundUrl: string;
  tokens: PublicIbToken[];
  slots: PublicIbSlot[];
  hotspots: PublicIbHotspot[];
  connections: PublicIbConnection[];
  settings: IbInteractiveSettings;
}

export interface IbAnswer {
  blanks?: Record<string, string>;
  placements?: { target: string; item: string }[];
  hotspots?: string[];
  connections?: { left: string; right: string }[];
}

export interface IbComponentScore {
  id: string;
  kind: "blank" | "drop" | "hotspot" | "connection";
  earned: number;
  max: number;
}

export interface IbScoreResult {
  /** null → no complete key; the response must be marked manually. */
  isCorrect: boolean | null;
  points: number;
  components: IbComponentScore[];
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  Boolean(v) && typeof v === "object" && !Array.isArray(v);

const str = (v: unknown, max = 200): string =>
  typeof v === "string" ? v.trim().slice(0, max) : "";

const num = (v: unknown, fallback: number, min: number, max: number): number => {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

const SAFE_ID = /^[A-Za-z0-9_-]{1,40}$/;
const safeId = (v: unknown, fallback: string): string =>
  typeof v === "string" && SAFE_ID.test(v.trim()) ? v.trim() : fallback;

/** Safe image URL for the hotspot background (local path or https only). */
export function safeIbImageUrl(raw: unknown): string {
  const url = str(raw, IB_LIMITS.backgroundUrl);
  if (!url) return "";
  if (url.startsWith("/") && !url.startsWith("//")) return url;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password ? url : "";
  } catch {
    return "";
  }
}

export const DEFAULT_IB_SETTINGS: IbInteractiveSettings = {
  allowReuse: false,
  distractors: false,
  partialCredit: true,
  showUndo: true,
  showReset: true,
};

export function emptyIbInteractive(): IbInteractiveConfig {
  return {
    version: 1,
    instructions: "",
    criterion: "B",
    autoMark: true,
    backgroundUrl: "",
    tokens: [],
    slots: [],
    hotspots: [],
    connections: [],
    settings: { ...DEFAULT_IB_SETTINGS },
  };
}

/** Repair an authored config. The same normaliser runs in editor, server and scorer. */
export function normaliseIbInteractive(raw: unknown): IbInteractiveConfig | null {
  if (!isRecord(raw)) return null;
  const out = emptyIbInteractive();
  out.instructions = str(raw.instructions, IB_LIMITS.instructions);
  out.criterion = (IB_CRITERIA as readonly string[]).includes(String(raw.criterion))
    ? (String(raw.criterion) as IbCriterion)
    : "B";
  out.autoMark = raw.autoMark !== false;
  out.backgroundUrl = safeIbImageUrl(raw.backgroundUrl);

  const settings = isRecord(raw.settings) ? raw.settings : {};
  out.settings = {
    allowReuse: settings.allowReuse === true,
    distractors: settings.distractors === true,
    partialCredit: settings.partialCredit !== false,
    showUndo: settings.showUndo !== false,
    showReset: settings.showReset !== false,
  };

  const ids = new Set<string>();
  const tokensRaw = Array.isArray(raw.tokens) ? raw.tokens.slice(0, IB_LIMITS.tokens) : [];
  tokensRaw.forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const id = safeId(entry.id, `t${index + 1}`);
    if (ids.has(id)) return;
    const label = str(entry.label, IB_LIMITS.label);
    if (!label) return;
    ids.add(id);
    out.tokens.push({
      id,
      label,
      kind: (IB_TOKEN_KINDS as readonly string[]).includes(String(entry.kind))
        ? (String(entry.kind) as IbTokenKind)
        : "label",
    });
  });

  const slotIds = new Set<string>();
  const slotsRaw = Array.isArray(raw.slots) ? raw.slots.slice(0, IB_LIMITS.slots) : [];
  slotsRaw.forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const id = safeId(entry.id, `s${index + 1}`);
    if (slotIds.has(id)) return;
    const kind = entry.kind === "blank" ? "blank" : "drop";
    const label = str(entry.label, IB_LIMITS.label);
    const slot: IbSlot = {
      id,
      kind,
      label,
      width: Math.round(num(entry.width, 8, 4, 24)),
      capacity: Math.round(num(entry.capacity, 1, 1, 6)),
    };
    if (kind === "blank") {
      const answer = str(entry.answer, IB_LIMITS.answer);
      if (answer) slot.answer = answer;
      const accept = Array.isArray(entry.accept)
        ? entry.accept.map((v) => str(v, IB_LIMITS.answer)).filter(Boolean).slice(0, 8)
        : [];
      if (accept.length) slot.accept = accept;
    } else {
      const token = str(entry.token, 40);
      if (token) slot.token = token;
      const tokens = Array.isArray(entry.tokens)
        ? entry.tokens.map((v) => str(v, 40)).filter(Boolean).slice(0, 6)
        : [];
      if (tokens.length) slot.tokens = tokens;
    }
    slotIds.add(id);
    out.slots.push(slot);
  });

  const hotspotIds = new Set<string>();
  const hotspotsRaw = Array.isArray(raw.hotspots) ? raw.hotspots.slice(0, IB_LIMITS.hotspots) : [];
  hotspotsRaw.forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const id = safeId(entry.id, `h${index + 1}`);
    if (hotspotIds.has(id)) return;
    const label = str(entry.label, IB_LIMITS.label);
    if (!label) return;
    hotspotIds.add(id);
    const hotspot: IbHotspot = {
      id,
      label,
      shape: entry.shape === "circle" ? "circle" : "rect",
      x: num(entry.x, 0, 0, 100),
      y: num(entry.y, 0, 0, 100),
      w: num(entry.w, 20, 2, 100),
      h: num(entry.h, 20, 2, 100),
    };
    const answer = str(entry.answer, IB_LIMITS.answer);
    if (answer) hotspot.answer = answer;
    out.hotspots.push(hotspot);
  });

  const connIds = new Set<string>();
  const connsRaw = Array.isArray(raw.connections) ? raw.connections.slice(0, IB_LIMITS.connections) : [];
  connsRaw.forEach((entry, index) => {
    if (!isRecord(entry)) return;
    const left = str(entry.left, IB_LIMITS.label);
    const right = str(entry.right, IB_LIMITS.label);
    if (!left || !right) return;
    const id = safeId(entry.id, `c${index + 1}`);
    if (connIds.has(id)) return;
    connIds.add(id);
    const conn: IbConnection = { id, left, right };
    const answer = str(entry.answer, IB_LIMITS.answer);
    if (answer) conn.answer = answer;
    out.connections.push(conn);
  });

  return out;
}

/** Strip every answer field before anything reaches a candidate browser. */
export function publicIbInteractive(config: IbInteractiveConfig | null | undefined): PublicIbInteractive | null {
  const c = config ? normaliseIbInteractive(config) : null;
  if (!c) return null;
  return {
    version: 1,
    instructions: c.instructions,
    criterion: c.criterion,
    autoMark: c.autoMark,
    backgroundUrl: c.backgroundUrl,
    tokens: c.tokens.map(({ id, label, kind }) => ({ id, label, kind })),
    slots: c.slots.map(({ id, kind, label, width, capacity }) => ({ id, kind, label, width, capacity })),
    hotspots: c.hotspots.map(({ id, label, shape, x, y, w, h }) => ({ id, label, shape, x, y, w, h })),
    connections: c.connections.map(({ id, left, right }) => ({ id, left, right })),
    settings: { ...c.settings },
  };
}

export function hasIbInteractive(config: unknown): config is { ib: IbInteractiveConfig } {
  return isRecord(config) && isRecord(config.ib) && Boolean(normaliseIbInteractive(config.ib));
}

/** Validate and bound a candidate's `answer.ib` payload on the save route. */
export function validateIbAnswer(raw: unknown): { ok: true; answer: IbAnswer } | { ok: false; error: string } {
  if (raw === undefined || raw === null) return { ok: true, answer: {} };
  if (!isRecord(raw)) return { ok: false, error: "Invalid interactive response." };
  const out: IbAnswer = {};

  if (raw.blanks !== undefined) {
    if (!isRecord(raw.blanks)) return { ok: false, error: "Invalid fill-in answers." };
    const entries = Object.entries(raw.blanks);
    if (entries.length > IB_LIMITS.slots) return { ok: false, error: "Too many fill-in answers." };
    const blanks: Record<string, string> = {};
    for (const [id, value] of entries) {
      if (!SAFE_ID.test(id) || typeof value !== "string" || value.length > IB_LIMITS.blankLength) {
        return { ok: false, error: "Invalid fill-in answer." };
      }
      blanks[id] = value;
    }
    out.blanks = blanks;
  }

  if (raw.placements !== undefined) {
    if (!Array.isArray(raw.placements) || raw.placements.length > 256) {
      return { ok: false, error: "Invalid placements." };
    }
    const placements: { target: string; item: string }[] = [];
    for (const p of raw.placements) {
      if (!isRecord(p) || typeof p.target !== "string" || typeof p.item !== "string"
        || !SAFE_ID.test(p.target) || !SAFE_ID.test(p.item)) {
        return { ok: false, error: "Invalid placements." };
      }
      placements.push({ target: p.target, item: p.item });
    }
    out.placements = placements;
  }

  if (raw.hotspots !== undefined) {
    if (!Array.isArray(raw.hotspots) || raw.hotspots.length > IB_LIMITS.hotspots
      || !raw.hotspots.every((id) => typeof id === "string" && SAFE_ID.test(id))) {
      return { ok: false, error: "Invalid image zones." };
    }
    out.hotspots = [...new Set(raw.hotspots as string[])];
  }

  if (raw.connections !== undefined) {
    if (!Array.isArray(raw.connections) || raw.connections.length > IB_LIMITS.connections) {
      return { ok: false, error: "Invalid connections." };
    }
    const connections: { left: string; right: string }[] = [];
    for (const c of raw.connections) {
      if (!isRecord(c) || typeof c.left !== "string" || typeof c.right !== "string"
        || c.left.length > IB_LIMITS.label || c.right.length > IB_LIMITS.label) {
        return { ok: false, error: "Invalid connections." };
      }
      connections.push({ left: c.left, right: c.right });
    }
    out.connections = connections;
  }

  return { ok: true, answer: out };
}

function blankMatches(given: string, accepted: string[]): boolean {
  const g = given.trim();
  if (!g) return false;
  return accepted.some((a) => textAnswersMatch(g, a, { expression: true }));
}

function setEquals(a: string[], b: string[]): boolean {
  return a.length === b.length && new Set(a).size === a.length && a.every((v) => b.includes(v));
}

/**
 * Score the interactive layer. Returns `isCorrect: null` when there is no
 * complete key, so the existing manual-marking pipeline takes over instead of
 * inventing a zero.
 */
export function scoreIbInteractive(
  config: IbInteractiveConfig | null | undefined,
  answer: IbAnswer | null | undefined,
  maxPoints: number,
): IbScoreResult {
  const cfg = config ? normaliseIbInteractive(config) : null;
  if (!cfg || !cfg.autoMark || !Number.isFinite(maxPoints) || maxPoints <= 0) {
    return { isCorrect: null, points: 0, components: [] };
  }
  const components: IbComponentScore[] = [];

  for (const slot of cfg.slots) {
    const weight = 1;
    if (slot.kind === "blank") {
      const accepted = [slot.answer, ...(slot.accept ?? [])].filter((v): v is string => Boolean(v?.trim()));
      if (!accepted.length) continue; // unkeyed → manual
      const given = answer?.blanks?.[slot.id] ?? "";
      components.push({ id: slot.id, kind: "blank", earned: blankMatches(given, accepted) ? weight : 0, max: weight });
    } else {
      const expected = [...new Set([slot.token, ...(slot.tokens ?? [])].filter((v): v is string => Boolean(v)))];
      if (!expected.length) continue;
      const placed = (answer?.placements ?? [])
        .filter((p) => p.target === slot.id)
        .map((p) => p.item)
        .slice(0, slot.capacity);
      const hits = expected.filter((token) => placed.includes(token)).length;
      const wrong = placed.filter((token) => !expected.includes(token)).length;
      const exact = setEquals(placed, expected);
      const earned = exact ? weight : cfg.settings.partialCredit ? Math.max(0, (hits - wrong) / expected.length) : 0;
      components.push({ id: slot.id, kind: "drop", earned, max: weight });
    }
  }

  const requiredHotspots = cfg.hotspots.filter((h) => Boolean(h.answer)).map((h) => h.id);
  if (requiredHotspots.length) {
    const chosen = answer?.hotspots ?? [];
    const hits = requiredHotspots.filter((id) => chosen.includes(id)).length;
    const wrong = chosen.filter((id) => !requiredHotspots.includes(id)).length;
    const exact = setEquals([...new Set(chosen)], requiredHotspots);
    const earned = exact ? 1 : cfg.settings.partialCredit ? Math.max(0, (hits - wrong) / requiredHotspots.length) : 0;
    components.push({ id: "hotspots", kind: "hotspot", earned, max: 1 });
  }

  const requiredConnections = cfg.connections.filter((c) => Boolean(c.answer));
  if (requiredConnections.length) {
    const byLeft = new Map<string, string>();
    for (const c of requiredConnections) byLeft.set(c.left, c.right);
    const given = new Map<string, string>();
    for (const c of answer?.connections ?? []) if (!given.has(c.left)) given.set(c.left, c.right);
    const hits = [...byLeft.entries()].filter(([left, right]) => given.get(left) === right).length;
    const wrong = [...given.entries()].filter(([left, right]) => byLeft.has(left) && byLeft.get(left) !== right).length;
    const exact = hits === byLeft.size && given.size === byLeft.size;
    const earned = exact ? 1 : cfg.settings.partialCredit ? Math.max(0, (hits - wrong) / byLeft.size) : 0;
    components.push({ id: "connections", kind: "connection", earned, max: 1 });
  }

  if (!components.length) return { isCorrect: null, points: 0, components: [] };
  const total = components.reduce((sum, c) => sum + c.max, 0);
  const earned = components.reduce((sum, c) => sum + c.earned, 0);
  return {
    isCorrect: earned >= total - 1e-9,
    points: Math.round((earned / total) * maxPoints * 100) / 100,
    components,
  };
}

/** Collect the ids of `ibBlank` / `ibDrop` nodes referenced inside a rich doc. */
export function ibSlotIdsInDoc(doc: unknown): string[] {
  if (!isRecord(doc) || !Array.isArray(doc.content)) return [];
  const found = new Set<string>();
  const walk = (nodes: unknown[]) => {
    for (const node of nodes) {
      if (!isRecord(node)) continue;
      if (node.type === "ibBlank" || node.type === "ibDrop") {
        const id = str(node.attrs && isRecord(node.attrs) ? node.attrs.id : "", 40);
        if (id && SAFE_ID.test(id)) found.add(id);
      }
      if (Array.isArray(node.content)) walk(node.content);
    }
  };
  walk(doc.content);
  return [...found];
}
