/**
 * Certificate rendering: a PURE planning layer and a PDF execution layer.
 *
 * planCertificate() decides exactly which design elements print for a given
 * mode — the contract the tests lock down:
 *
 *   complete  everything (the archived digital certificate)
 *   preprint  static design ONLY: borders, logo, competition context,
 *             distinction, number, printed names — never the student's name,
 *             score, date, photo pixels, signature images or QR-free variable
 *             data. This sheet is what the organization prints BEFORE the
 *             competition.
 *   overlay   ONLY the variable data: student name, score, date, the photo
 *             (when enabled) and digital signatures (when enabled). The
 *             overlay never redraws background, borders, logo or pre-printed
 *             text — that is the two-layer printing requirement.
 *
 * Coordinates are A4 points with a top-left origin; the PDF layer flips Y.
 */
import { PDFDocument, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { A4, elementIsSignature, elementIsVariable, resolveTokens, type CertElement, type CertificateData, type Orientation } from "./types";
import { embedCertificateFonts, type CertificateFonts } from "./fonts";

export type RenderMode = "complete" | "preprint" | "overlay";

export interface RenderAssets {
  logo?: Uint8Array | null;
  director_signature?: Uint8Array | null;
  head_signature?: Uint8Array | null;
  stamp?: Uint8Array | null;
  photo?: Uint8Array | null;
  [customKey: `custom:${string}`]: Uint8Array | null | undefined;
}

export type DrawOp =
  | {
      kind: "text";
      x: number; y: number; w: number; h: number;
      text: string;
      fontSize: number;
      fontFamily: "serif" | "sans";
      fontWeight: "regular" | "bold";
      italic: boolean;
      color: string;
      align: "left" | "center" | "right";
      lineHeight: number;
    }
  | {
      kind: "image";
      x: number; y: number; w: number; h: number;
      asset: keyof RenderAssets;
      fit: "contain" | "cover" | "stretch";
      opacity: number;
      /** Draw only the reserved frame (pre-print photo area), no pixels. */
      frameOnly?: boolean;
      radius: number;
    }
  | { kind: "rect"; x: number; y: number; w: number; h: number; fill: string | null; stroke: string | null; strokeWidth: number }
  | { kind: "line"; x: number; y: number; w: number; h: number; color: string; strokeWidth: number }
  | { kind: "qr"; x: number; y: number; w: number; h: number; color: string; payload: string };

export interface PlanInput {
  mode: RenderMode;
  orientation: Orientation;
  elements: CertElement[];
  photoEnabled: boolean;
  signaturesEnabled: boolean;
  qrEnabled: boolean;
  qrPayload?: string | null;
  data: CertificateData;
}

function customAssetKey(el: Extract<CertElement, { type: "image" }>): keyof RenderAssets | null {
  if (el.source === "custom") return el.customUrl ? (`custom:${el.id}` as const) : null;
  return el.source;
}

/**
 * Decide which elements a mode prints. Pure — no I/O — so the two-layer
 * contract is directly testable.
 */
export function planCertificate(input: PlanInput): DrawOp[] {
  const { mode, elements, data } = input;
  const ops: DrawOp[] = [];

  for (const el of elements) {
    const variable = elementIsVariable(el);
    const signature = elementIsSignature(el);

    if (el.type === "text") {
      if (mode === "preprint" && variable) continue;      // blank until results
      if (mode === "overlay" && !variable) continue;      // already printed
      // Resolve tokens first, then apply `uppercase` — uppercasing the raw
      // template would break the lookup ({{ORGANIZATION}}) and would leave a
      // substituted value in its original case anyway.
      const resolvedText = resolveTokens(el.text, data);
      ops.push({
        kind: "text",
        x: el.x, y: el.y, w: el.w, h: el.h,
        text: el.uppercase ? resolvedText.toUpperCase() : resolvedText,
        fontSize: el.fontSize,
        fontFamily: el.fontFamily,
        fontWeight: el.fontWeight,
        italic: el.italic,
        color: el.color,
        align: el.align,
        lineHeight: el.lineHeight,
      });
      continue;
    }

    if (el.type === "rect" || el.type === "line") {
      if (mode === "overlay") continue;                  // never redraw the design
      if (el.type === "rect") {
        ops.push({ kind: "rect", x: el.x, y: el.y, w: el.w, h: el.h, fill: el.fill, stroke: el.stroke, strokeWidth: el.strokeWidth });
      } else {
        ops.push({ kind: "line", x: el.x, y: el.y, w: el.w, h: el.h, color: el.color, strokeWidth: el.strokeWidth });
      }
      continue;
    }

    if (el.type === "qr") {
      if (mode === "overlay") continue;                  // printed with the sheet
      if (!input.qrEnabled || !input.qrPayload) continue;
      ops.push({ kind: "qr", x: el.x, y: el.y, w: el.w, h: el.h, color: el.color, payload: input.qrPayload });
      continue;
    }

    // image
    const asset = customAssetKey(el);
    if (!asset) continue;

    if (el.source === "photo") {
      if (!input.photoEnabled) continue;
      if (mode === "preprint") {
        // Reserve the area: frame only, no student pixels before results.
        if (el.frame) {
          ops.push({ kind: "image", x: el.x, y: el.y, w: el.w, h: el.h, asset: "photo", fit: el.fit, opacity: 1, frameOnly: true, radius: el.radius });
        }
        continue;
      }
      ops.push({ kind: "image", x: el.x, y: el.y, w: el.w, h: el.h, asset, fit: el.fit, opacity: el.opacity, radius: el.radius });
      continue;
    }

    if (signature) {
      if (!input.signaturesEnabled) continue;            // blank area for manual signing
      if (mode === "preprint") continue;                 // signatures belong to the overlay
      ops.push({ kind: "image", x: el.x, y: el.y, w: el.w, h: el.h, asset, fit: el.fit, opacity: el.opacity, radius: el.radius });
      continue;
    }

    // logo / stamp / custom artwork — static design
    if (mode === "overlay") continue;
    ops.push({ kind: "image", x: el.x, y: el.y, w: el.w, h: el.h, asset, fit: el.fit, opacity: el.opacity, radius: el.radius });
  }

  return ops;
}

// ─── PDF execution ───────────────────────────────────────────────────────

function hexColor(hex: string) {
  const raw = hex.replace("#", "");
  const full = raw.length === 3 ? raw.split("").map((c) => c + c).join("") : raw;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return rgb(0, 0, 0);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function pickFont(fonts: CertificateFonts, op: Extract<DrawOp, { kind: "text" }>): PDFFont {
  if (op.fontFamily === "sans") return op.fontWeight === "bold" ? fonts.sansBold : fonts.sans;
  if (op.fontWeight === "bold") return fonts.serifBold;
  if (op.italic) return fonts.serifItalic;
  return fonts.serif;
}

function wrapText(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const out: string[] = [];
  for (const paragraph of text.split("\n")) {
    if (!paragraph) { out.push(""); continue; }
    const words = paragraph.split(/\s+/);
    let line = "";
    for (const word of words) {
      const candidate = line ? `${line} ${word}` : word;
      let width: number;
      try {
        width = font.widthOfTextAtSize(candidate, size);
      } catch {
        width = candidate.length * size * 0.5;
      }
      if (width > maxWidth && line) {
        out.push(line);
        line = word;
      } else {
        line = candidate;
      }
    }
    if (line) out.push(line);
  }
  return out.length ? out : [""];
}

function drawText(page: PDFPage, pageHeight: number, fonts: CertificateFonts, op: Extract<DrawOp, { kind: "text" }>) {
  const font = pickFont(fonts, op);
  const lines = wrapText(op.text, font, op.fontSize, Math.max(8, op.w));
  const lineH = op.fontSize * op.lineHeight;
  const blockH = lines.length * lineH;
  let top = op.y + Math.max(0, (op.h - blockH) / 2);
  for (const line of lines) {
    let width = 0;
    try {
      width = font.widthOfTextAtSize(line, op.fontSize);
    } catch {
      width = line.length * op.fontSize * 0.5;
    }
    let x = op.x;
    if (op.align === "center") x = op.x + (op.w - width) / 2;
    else if (op.align === "right") x = op.x + (op.w - width);
    const baseline = top + op.fontSize * 0.8;
    page.drawText(line, {
      x,
      y: pageHeight - baseline,
      size: op.fontSize,
      font,
      color: hexColor(op.color),
    });
    top += lineH;
  }
}

async function embedAsset(pdf: PDFDocument, bytes: Uint8Array): Promise<{ img: Awaited<ReturnType<PDFDocument["embedPng"]>> | Awaited<ReturnType<PDFDocument["embedJpg"]>>; w: number; h: number } | null> {
  try {
    // Sniff PNG vs JPEG: both are supported by pdf-lib.
    const isPng = bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50;
    const img = isPng ? await pdf.embedPng(bytes) : await pdf.embedJpg(bytes);
    return { img, w: img.width, h: img.height };
  } catch {
    return null;
  }
}

function drawImage(
  page: PDFPage,
  pageHeight: number,
  op: Extract<DrawOp, { kind: "image" }>,
  embedded: { img: Awaited<ReturnType<PDFDocument["embedPng"]>> | Awaited<ReturnType<PDFDocument["embedJpg"]>>; w: number; h: number } | null,
) {
  if (op.frameOnly || !embedded) {
    // Reserved area: dashed frame so the sheet shows where the photo goes.
    page.drawRectangle({
      x: op.x,
      y: pageHeight - op.y - op.h,
      width: op.w,
      height: op.h,
      borderColor: hexColor("#3d5a4c"),
      borderWidth: 0.75,
      borderDashArray: [4, 3],
      borderOpacity: 0.8,
    });
    return;
  }
  const { img, w: iw, h: ih } = embedded;
  if (!iw || !ih) return;

  let drawW: number, drawH: number, x: number, y: number;
  let source: { sourceLeft: number; sourceTop: number; sourceWidth: number; sourceHeight: number } | undefined;

  if (op.fit === "stretch") {
    drawW = op.w; drawH = op.h;
    x = op.x; y = pageHeight - op.y - op.h;
  } else {
    const scale = op.fit === "cover" ? Math.max(op.w / iw, op.h / ih) : Math.min(op.w / iw, op.h / ih);
    drawW = iw * scale; drawH = ih * scale;
    x = op.x + (op.w - drawW) / 2;
    y = pageHeight - op.y - op.h + (op.h - drawH) / 2;
    if (op.fit === "cover") {
      const cropW = op.w / scale;
      const cropH = op.h / scale;
      source = {
        sourceLeft: Math.max(0, (iw - cropW) / 2),
        sourceTop: Math.max(0, (ih - cropH) / 2),
        sourceWidth: Math.min(iw, cropW),
        sourceHeight: Math.min(ih, cropH),
      };
      // Align the cropped window to the box exactly.
      x = op.x;
      y = pageHeight - op.y - op.h;
      drawW = op.w;
      drawH = op.h;
    }
  }

  page.drawImage(img, {
    x, y, width: drawW, height: drawH,
    opacity: op.opacity,
    ...(source ? { ...source } : {}),
  });
}

/** Render one or more certificate pages into a single A4 PDF. */
export async function renderCertificatePdf(input: {
  orientation: Orientation;
  pages: DrawOp[][];
  assets: RenderAssets;
  /** Append a marks-only page for printer alignment test prints. */
  calibrationPage?: boolean;
}): Promise<Uint8Array> {
  const dims = A4[input.orientation];
  const pdf = await PDFDocument.create();
  const fonts = await embedCertificateFonts(pdf);

  // Embed every referenced asset once.
  const embeddedCache = new Map<string, { img: Awaited<ReturnType<PDFDocument["embedPng"]>> | Awaited<ReturnType<PDFDocument["embedJpg"]>>; w: number; h: number } | null>();
  const qrCache = new Map<string, Uint8Array>();
  const allOps = input.pages.flat();
  for (const op of allOps) {
    if (op.kind === "image" && !op.frameOnly && !embeddedCache.has(op.asset)) {
      const bytes = input.assets[op.asset];
      embeddedCache.set(op.asset, bytes ? await embedAsset(pdf, bytes) : null);
    }
    if (op.kind === "qr" && !qrCache.has(op.payload)) {
      try {
        const png = await QRCode.toBuffer(op.payload, { type: "png", width: 512, margin: 0, errorCorrectionLevel: "M", color: { dark: op.color, light: "#FFFFFF00" } });
        qrCache.set(op.payload, new Uint8Array(png));
      } catch {
        qrCache.set(op.payload, new Uint8Array(0));
      }
    }
  }

  for (const ops of input.pages) {
    const page = pdf.addPage([dims.w, dims.h]);
    for (const op of ops) {
      if (op.kind === "text") drawText(page, dims.h, fonts, op);
      else if (op.kind === "image") drawImage(page, dims.h, op, embeddedCache.get(op.asset) ?? null);
      else if (op.kind === "rect") {
        page.drawRectangle({
          x: op.x,
          y: dims.h - op.y - op.h,
          width: op.w,
          height: op.h,
          ...(op.fill ? { color: hexColor(op.fill) } : {}),
          ...(op.stroke && op.strokeWidth > 0 ? { borderColor: hexColor(op.stroke), borderWidth: op.strokeWidth } : {}),
        });
      } else if (op.kind === "line") {
        const y1 = dims.h - op.y;
        const y2 = dims.h - op.y - op.h;
        page.drawLine({
          start: { x: op.x, y: y1 },
          end: { x: op.x + op.w, y: y2 },
          thickness: op.strokeWidth,
          color: hexColor(op.color),
        });
      } else if (op.kind === "qr") {
        const png = qrCache.get(op.payload);
        if (png && png.length) {
          try {
            const img = await pdf.embedPng(png);
            const side = Math.min(op.w, op.h);
            page.drawImage(img, {
              x: op.x + (op.w - side) / 2,
              y: dims.h - op.y - op.h + (op.h - side) / 2,
              width: side,
              height: side,
            });
          } catch {
            /* QR is best-effort; the printed number remains authoritative */
          }
        }
      }
    }
  }

  if (input.calibrationPage) {
    await appendCalibrationMarks(pdf, dims, fonts);
  }

  return pdf.save();
}

/** Append the printer-alignment page to an existing overlay PDF. */
export async function appendCalibrationPage(pdfBytes: Uint8Array): Promise<Uint8Array> {
  const pdf = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const fonts = await embedCertificateFonts(pdf);
  const dims = { w: pdf.getPage(0)?.getWidth() ?? A4.landscape.w, h: pdf.getPage(0)?.getHeight() ?? A4.landscape.h };
  await appendCalibrationMarks(pdf, dims, fonts);
  return pdf.save();
}

async function appendCalibrationMarks(
  pdf: PDFDocument,
  dims: { w: number; h: number },
  fonts: CertificateFonts,
): Promise<void> {
  const page = pdf.addPage([dims.w, dims.h]);
  const c = hexColor("#123524");
  const m = 40;
  // Corner registration crosses
  for (const [cx, cy] of [[m, m], [dims.w - m, m], [m, dims.h - m], [dims.w - m, dims.h - m]]) {
    page.drawLine({ start: { x: cx - 12, y: cy }, end: { x: cx + 12, y: cy }, thickness: 0.5, color: c });
    page.drawLine({ start: { x: cx, y: cy - 12 }, end: { x: cx, y: cy + 12 }, thickness: 0.5, color: c });
    page.drawCircle({ x: cx, y: cy, size: 6, borderColor: c, borderWidth: 0.5 });
  }
  page.drawText("OVERLAY ALIGNMENT TEST \u2014 print this page on a blank sheet first.", {
    x: m, y: dims.h - m - 6, size: 11, font: fonts.sansBold, color: c,
  });
  page.drawText("Line up the corner crosses with the pre-printed sheet's frame, then print the overlay pages with the same printer, scale (100%) and margins.", {
    x: m, y: dims.h - m - 24, size: 9, font: fonts.sans, color: c,
  });
  page.drawText("If the crosses drift, adjust paper orientation / scaling in the print dialog and re-test. Do NOT enable 'fit to page'.", {
    x: m, y: dims.h - m - 38, size: 9, font: fonts.sans, color: c,
  });
  // Alignment box matching a typical name field
  page.drawRectangle({ x: dims.w / 2 - 160, y: dims.h / 2 - 20, width: 320, height: 40, borderColor: c, borderWidth: 0.5, borderDashArray: [3, 3] });
  page.drawText("name field", { x: dims.w / 2 - 24, y: dims.h / 2 - 4, size: 8, font: fonts.sans, color: c });
}
