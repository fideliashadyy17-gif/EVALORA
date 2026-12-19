/**
 * Competition certificate design model.
 *
 * A template is a list of absolutely positioned elements in A4 point
 * coordinates with the origin at the TOP-LEFT of the page — the same frame the
 * visual designer manipulates and the PDF renderer executes, so what the
 * administrator drags on screen is what prints. Nothing here touches the
 * examination certificate system.
 */
import { z } from "zod";

/** A4 in PDF points (1/72 inch). */
export const A4 = {
  landscape: { w: 841.89, h: 595.28 },
  portrait: { w: 595.28, h: 841.89 },
} as const;

export type Orientation = keyof typeof A4;

export const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** Tokens a designer may drop into any text element. */
export const TOKENS = [
  "student_name",
  "score",
  "rank",
  "distinction",
  "competition",
  "phase",
  "season",
  "class",
  "certificate_number",
  "organization",
  "director",
  "director_title",
  "head",
  "head_title",
  "date",
] as const;
export type TokenName = (typeof TOKENS)[number];

/** Tokens that only exist once the certificate is actually completed/issued. */
export const VARIABLE_TOKENS: readonly TokenName[] = ["student_name", "score", "date"];

export interface CertificateData {
  student_name: string;
  score: string;
  rank: string;
  distinction: string;
  competition: string;
  phase: string;
  season: string;
  class: string;
  certificate_number: string;
  organization: string;
  director: string;
  director_title: string;
  head: string;
  head_title: string;
  date: string;
}

export type CertElement =
  | {
      id: string;
      type: "text";
      x: number;
      y: number;
      w: number;
      h: number;
      text: string;
      fontSize: number;
      fontFamily: "serif" | "sans";
      fontWeight: "regular" | "bold";
      italic: boolean;
      color: string;
      align: "left" | "center" | "right";
      lineHeight: number;
      uppercase: boolean;
    }
  | {
      id: string;
      type: "image";
      x: number;
      y: number;
      w: number;
      h: number;
      source: "logo" | "director_signature" | "head_signature" | "stamp" | "photo" | "custom";
      /** Private storage path or external URL for source="custom". */
      customUrl?: string | null;
      fit: "contain" | "cover" | "stretch";
      radius: number;
      opacity: number;
      /** Photo/ signature area frame drawn on the pre-print sheet. */
      frame: boolean;
    }
  | {
      id: string;
      type: "rect";
      x: number;
      y: number;
      w: number;
      h: number;
      fill: string | null;
      stroke: string | null;
      strokeWidth: number;
      radius: number;
    }
  | {
      id: string;
      type: "line";
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
      strokeWidth: number;
    }
  | {
      id: string;
      type: "qr";
      x: number;
      y: number;
      w: number;
      h: number;
      color: string;
    };

export type CertElementType = CertElement["type"];

const idSchema = z.string().min(1).max(64).regex(/^[A-Za-z0-9_-]+$/);
const box = { x: z.number().finite(), y: z.number().finite(), w: z.number().finite().min(1).max(2000), h: z.number().finite().min(1).max(2000) };
const color = z.string().regex(HEX_COLOR);

export const certElementSchema = z.discriminatedUnion("type", [
  z.object({
    id: idSchema,
    type: z.literal("text"),
    ...box,
    text: z.string().max(2000),
    fontSize: z.number().min(4).max(240),
    fontFamily: z.enum(["serif", "sans"]),
    fontWeight: z.enum(["regular", "bold"]),
    italic: z.boolean(),
    color,
    align: z.enum(["left", "center", "right"]),
    lineHeight: z.number().min(0.8).max(3),
    uppercase: z.boolean(),
  }),
  z.object({
    id: idSchema,
    type: z.literal("image"),
    ...box,
    source: z.enum(["logo", "director_signature", "head_signature", "stamp", "photo", "custom"]),
    customUrl: z.string().max(500).nullable().optional(),
    fit: z.enum(["contain", "cover", "stretch"]),
    radius: z.number().min(0).max(64),
    opacity: z.number().min(0.1).max(1),
    frame: z.boolean(),
  }),
  z.object({
    id: idSchema,
    type: z.literal("rect"),
    ...box,
    fill: color.nullable(),
    stroke: color.nullable(),
    strokeWidth: z.number().min(0).max(24),
    radius: z.number().min(0).max(64),
  }),
  z.object({
    id: idSchema,
    type: z.literal("line"),
    ...box,
    // Horizontal rules have zero height (they are drawn as strokes).
    h: z.number().finite().min(0).max(2000),
    color,
    strokeWidth: z.number().min(0.5).max(24),
  }),
  z.object({
    id: idSchema,
    type: z.literal("qr"),
    ...box,
    color,
  }),
]);

export const certificateTemplateSchema = z.object({
  name: z.string().trim().min(1).max(120),
  orientation: z.enum(["landscape", "portrait"]),
  photo_enabled: z.boolean(),
  elements: z.array(certElementSchema).max(120),
  distinctions: z.array(z.string().trim().min(1).max(60)).max(40),
  is_default: z.boolean().optional().default(false),
});

export type CertificateTemplateInput = z.infer<typeof certificateTemplateSchema>;

export const DEFAULT_DISTINCTIONS = [
  "Champion",
  "First Runner-up",
  "Second Runner-up",
  "Third Place",
  "Fourth Place",
  "Fifth Place",
  "Sixth Place",
] as const;

export function ordinal(n: number): string {
  const s = ["th", "st", "nd", "rd"];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

/** Award title for a rank position, falling back to "Nth Place". */
export function distinctionForRank(rank: number, distinctions: readonly string[]): string {
  const explicit = distinctions[rank - 1];
  if (explicit && explicit.trim()) return explicit.trim();
  return `${ordinal(rank)} Place`;
}

/** Replace {{token}} placeholders. Unknown tokens render empty. */
export function resolveTokens(text: string, data: Partial<CertificateData>): string {
  return text.replace(/\{\{\s*([a-z_]+)\s*\}\}/gi, (_m, key: string) => {
    // Callers may uppercase the template before resolving (element
    // `uppercase: true`), so the captured key must be normalised before the
    // lookup — otherwise {{ORGANIZATION}} silently resolves to "".
    const value = (data as Record<string, string | undefined>)[key.toLowerCase()];
    return value == null ? "" : String(value);
  });
}

export function textUsesVariableTokens(text: string): boolean {
  return VARIABLE_TOKENS.some((t) => new RegExp(`\\{\\{\\s*${t}\\s*\\}\\}`, "i").test(text));
}

export function elementIsVariable(el: CertElement): boolean {
  if (el.type === "text") return textUsesVariableTokens(el.text);
  if (el.type === "image") return el.source === "photo";
  return false;
}

/** Signature images belong to the overlay when digital signatures are on. */
export function elementIsSignature(el: CertElement): boolean {
  return el.type === "image" && (el.source === "director_signature" || el.source === "head_signature");
}

export function newElementId(): string {
  return `e${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

/** A premium A4 landscape starter template an organization can refine. */
export function defaultTemplateElements(orientation: Orientation = "landscape"): CertElement[] {
  const W = A4[orientation].w;
  const H = A4[orientation].h;
  const cx = W / 2;
  const serif = (id: string, text: string, y: number, h: number, fontSize: number, opts: Partial<Extract<CertElement, { type: "text" }>> = {}): CertElement => ({
    id,
    type: "text",
    x: 48,
    y,
    w: W - 96,
    h,
    text,
    fontSize,
    fontFamily: "serif",
    fontWeight: "regular",
    italic: false,
    color: "#123524",
    align: "center",
    lineHeight: 1.25,
    uppercase: false,
    ...opts,
  });

  return [
    // Outer + inner premium rule frame
    { id: "frame-outer", type: "rect", x: 22, y: 22, w: W - 44, h: H - 44, fill: null, stroke: "#123524", strokeWidth: 3, radius: 4 },
    { id: "frame-inner", type: "rect", x: 30, y: 30, w: W - 60, h: H - 60, fill: null, stroke: "#c9a227", strokeWidth: 1, radius: 2 },
    // Institutional logo
    { id: "logo", type: "image", x: cx - 42, y: 44, w: 84, h: 64, source: "logo", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false },
    serif("title", "Certificate of Achievement", 116, 44, 34, { fontWeight: "bold", color: "#0c2a1b" }),
    { id: "title-rule", type: "line", x: cx - 130, y: 166, w: 260, h: 0, color: "#c9a227", strokeWidth: 1.5 },
    serif("presented", "This is to certify that", 184, 24, 14, { italic: true, color: "#3d5a4c" }),
    serif("student", "{{student_name}}", 212, 52, 40, { fontWeight: "bold", color: "#0c2a1b" }),
    { id: "name-rule", type: "line", x: cx - 200, y: 268, w: 400, h: 0, color: "#123524", strokeWidth: 0.75 },
    serif("earned", "has been awarded", 282, 22, 13, { italic: true, color: "#3d5a4c" }),
    serif("distinction", "{{distinction}}", 308, 40, 27, { fontWeight: "bold", color: "#8a6d0f" }),
    serif("context", "at {{competition}}", 354, 26, 15, {}),
    serif("meta", "{{phase}} · {{season}} · {{class}} · Score: {{score}} · Rank: {{rank}}", 384, 22, 12, { color: "#3d5a4c" }),
    // Photo area (disabled by default; toggled in the designer)
    { id: "photo", type: "image", x: W - 176, y: 210, w: 112, h: 140, source: "photo", customUrl: null, fit: "cover", radius: 6, opacity: 1, frame: true },
    // Signatures
    { id: "sig-director", type: "image", x: 78, y: H - 150, w: 150, h: 52, source: "director_signature", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false },
    { id: "sig-head", type: "image", x: W - 228, y: H - 150, w: 150, h: 52, source: "head_signature", customUrl: null, fit: "contain", radius: 0, opacity: 1, frame: false },
    { id: "rule-director", type: "line", x: 70, y: H - 96, w: 166, h: 0, color: "#123524", strokeWidth: 0.75 },
    { id: "rule-head", type: "line", x: W - 236, y: H - 96, w: 166, h: 0, color: "#123524", strokeWidth: 0.75 },
    serif("director", "{{director}}", H - 92, 20, 13, { x: 70, w: 166, fontWeight: "bold", align: "center" }),
    serif("director-title", "{{director_title}}", H - 74, 18, 10.5, { x: 70, w: 166, color: "#3d5a4c", align: "center" }),
    serif("head", "{{head}}", H - 92, 20, 13, { x: W - 236, w: 166, fontWeight: "bold", align: "center" }),
    serif("head-title", "{{head_title}}", H - 74, 18, 10.5, { x: W - 236, w: 166, color: "#3d5a4c", align: "center" }),
    // Footer: number + QR
    serif("number", "{{certificate_number}}", H - 62, 18, 9.5, { x: 48, w: 320, align: "left", color: "#3d5a4c" }),
    { id: "qr", type: "qr", x: W - 92, y: H - 92, w: 44, h: 44, color: "#123524" },
    serif("footer", "Issued by {{organization}} · {{date}}", H - 44, 16, 9.5, { align: "center", color: "#3d5a4c" }),
  ];
}
