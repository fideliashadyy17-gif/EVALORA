/**
 * Live Class — client-safe shared types, labels and validators.
 *
 * Everything here is isomorphic (browser + server) and MUST stay free of
 * server-only imports: the whiteboard document validator is deliberately
 * shared so the server route and the client both enforce the exact same
 * document contract — the server never trusts a client-rendered document.
 */

/* ── Lifecycle ─────────────────────────────────────────────────────────── */

export const LIVE_CLASS_STATUSES = [
  "draft",
  "scheduled",
  "waiting",
  "live",
  "completed",
  "cancelled",
] as const;
export type LiveClassStatus = (typeof LIVE_CLASS_STATUSES)[number];

export const LIVE_CLASS_FORMATS = ["tutoring", "group"] as const;
export type LiveClassFormat = (typeof LIVE_CLASS_FORMATS)[number];

export const PARTICIPANT_STATUSES = [
  "invited",
  "waiting",
  "admitted",
  "denied",
  "removed",
  "left",
] as const;
export type ParticipantStatus = (typeof PARTICIPANT_STATUSES)[number];

export const CLASS_STATUS_LABEL: Record<LiveClassStatus, string> = {
  draft: "Draft",
  scheduled: "Scheduled",
  waiting: "Waiting room open",
  live: "Live now",
  completed: "Completed",
  cancelled: "Cancelled",
};

/** Badge tone tokens — exactly the union accepted by <Badge tone>. */
export const CLASS_STATUS_TONE: Record<
  LiveClassStatus,
  "green" | "gold" | "gray" | "red" | "amber"
> = {
  draft: "gray",
  scheduled: "gold",
  waiting: "amber",
  live: "green",
  completed: "gray",
  cancelled: "red",
};

export const PARTICIPANT_STATUS_LABEL: Record<ParticipantStatus, string> = {
  invited: "Invited",
  waiting: "In waiting room",
  admitted: "Admitted",
  denied: "Denied",
  removed: "Removed",
  left: "Left",
};

/* ── Server-validated limits (mirrored in the DB checks) ───────────────── */

export const CHAT_MAX_LENGTH = 4000;
export const WB_MAX_PAGES = 20;
export const WB_MAX_OBJECTS = 4000;
export const WB_MAX_POINTS_PER_PATH = 4000;
export const WB_MAX_TEXT_LENGTH = 500;
export const WB_MAX_LATEX_LENGTH = 2000;

/* ── Whiteboard document model ─────────────────────────────────────────── */

export type WbTool =
  | "select"
  | "pen"
  | "eraser"
  | "line"
  | "arrow"
  | "rect"
  | "circle"
  | "text"
  | "math"
  | "hand";

export type WbObject =
  | { id: string; type: "path"; points: number[][]; color: string; width: number }
  | { id: string; type: "line" | "arrow"; x1: number; y1: number; x2: number; y2: number; color: string; width: number }
  | { id: string; type: "rect" | "ellipse"; x: number; y: number; w: number; h: number; color: string; width: number; fill?: string | null }
  | { id: string; type: "text"; x: number; y: number; text: string; color: string; size: number }
  | { id: string; type: "math"; x: number; y: number; latex: string; color: string; scale: number };

export interface WhiteboardDocument {
  objects: WbObject[];
  background?: "grid" | "plain";
}

export const WB_EMPTY_DOCUMENT: WhiteboardDocument = { objects: [], background: "grid" };

const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;

function finite(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/**
 * Server-side whiteboard validator. Rejects oversized or malformed documents
 * before they reach the database; returns a sanitized deep copy otherwise.
 * Called by the save route on EVERY write — the client's rendering is never
 * trusted.
 */
export function validateWhiteboardDocument(
  raw: unknown,
): { ok: true; document: WhiteboardDocument } | { ok: false; error: string } {
  if (!raw || typeof raw !== "object") return { ok: false, error: "Invalid whiteboard document." };
  const doc = raw as Partial<WhiteboardDocument>;
  const background = doc.background === "plain" ? "plain" : "grid";
  if (!Array.isArray(doc.objects)) return { ok: false, error: "Invalid whiteboard document." };
  if (doc.objects.length > WB_MAX_OBJECTS)
    return { ok: false, error: `Whiteboard page exceeds ${WB_MAX_OBJECTS} objects.` };

  const objects: WbObject[] = [];
  for (const entry of doc.objects) {
    if (!entry || typeof entry !== "object") return { ok: false, error: "Invalid whiteboard object." };
    const o = entry as Record<string, unknown>;
    const id = typeof o.id === "string" && o.id.length <= 64 ? o.id : randomId();
    const type = o.type;
    const color = typeof o.color === "string" && HEX_COLOR.test(o.color) ? o.color : "#111827";

    if (type === "path") {
      if (!Array.isArray(o.points) || o.points.length === 0 || o.points.length > WB_MAX_POINTS_PER_PATH)
        return { ok: false, error: "Invalid pen stroke." };
      const points: number[][] = [];
      for (const p of o.points) {
        if (!Array.isArray(p) || p.length < 2 || !finite(p[0]) || !finite(p[1]))
          return { ok: false, error: "Invalid pen stroke." };
        points.push([p[0], p[1]]);
      }
      objects.push({
        id,
        type: "path",
        points,
        color,
        width: clampNumber(o.width, 1, 40, 3),
      });
    } else if (type === "line" || type === "arrow") {
      if (!finite(o.x1) || !finite(o.y1) || !finite(o.x2) || !finite(o.y2))
        return { ok: false, error: "Invalid shape." };
      objects.push({ id, type, x1: o.x1, y1: o.y1, x2: o.x2, y2: o.y2, color, width: clampNumber(o.width, 1, 40, 3) });
    } else if (type === "rect" || type === "ellipse") {
      if (!finite(o.x) || !finite(o.y) || !finite(o.w) || !finite(o.h))
        return { ok: false, error: "Invalid shape." };
      objects.push({
        id,
        type,
        x: o.x,
        y: o.y,
        w: o.w,
        h: o.h,
        color,
        width: clampNumber(o.width, 1, 40, 3),
        fill: typeof o.fill === "string" && HEX_COLOR.test(o.fill) ? o.fill : null,
      });
    } else if (type === "text") {
      if (!finite(o.x) || !finite(o.y) || typeof o.text !== "string")
        return { ok: false, error: "Invalid text object." };
      const text = o.text.slice(0, WB_MAX_TEXT_LENGTH);
      if (!text.trim()) continue;
      objects.push({ id, type: "text", x: o.x, y: o.y, text, color, size: clampNumber(o.size, 8, 96, 18) });
    } else if (type === "math") {
      if (!finite(o.x) || !finite(o.y) || typeof o.latex !== "string")
        return { ok: false, error: "Invalid equation object." };
      const latex = o.latex.slice(0, WB_MAX_LATEX_LENGTH);
      if (!latex.trim()) continue;
      objects.push({ id, type: "math", x: o.x, y: o.y, latex, color, scale: clampNumber(o.scale, 0.4, 4, 1) });
    } else {
      return { ok: false, error: "Unsupported whiteboard object type." };
    }
  }
  return { ok: true, document: { objects, background } };
}

function clampNumber(v: unknown, min: number, max: number, fallback: number): number {
  if (!finite(v)) return fallback;
  return Math.min(max, Math.max(min, v));
}

export function randomId(): string {
  // Works in browser and Node without importing node:crypto.
  const c = globalThis.crypto;
  if (c && typeof c.randomUUID === "function") return c.randomUUID();
  return `wb-${Math.random().toString(36).slice(2)}-${Date.now().toString(36)}`;
}

/* ── Row shapes (mirrors the production tables) ────────────────────────── */

export interface LiveClassRow {
  id: string;
  organization_id: string;
  created_by: string | null;
  title: string;
  description: string | null;
  format: LiveClassFormat;
  subject: string | null;
  scheduled_at: string | null;
  duration_minutes: number;
  status: LiveClassStatus;
  room_name: string;
  settings: Record<string, unknown>;
  started_at: string | null;
  ended_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiveClassParticipantRow {
  id: string;
  class_id: string;
  user_id: string | null;
  guest_name: string | null;
  display_name: string;
  role: "teacher" | "student";
  status: ParticipantStatus;
  identity: string;
  can_speak: boolean;
  can_video: boolean;
  can_whiteboard: boolean;
  hand_raised: boolean;
  first_joined_at: string | null;
  last_left_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface LiveClassRecordingRow {
  id: string;
  class_id: string;
  egress_id: string | null;
  status: "pending" | "starting" | "active" | "processing" | "completed" | "failed";
  error: string | null;
  storage_path: string | null;
  duration_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
}

/** The exact student-facing playback surface of live_class_recordings_safe. */
export interface LiveClassRecordingSafeRow {
  id: string;
  class_id: string;
  status: LiveClassRecordingRow["status"];
  duration_seconds: number | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

export type ActionResult<T = unknown> =
  | ({ ok: true } & T)
  | { ok: false; status: number; error: string };
