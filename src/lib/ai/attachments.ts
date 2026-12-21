/**
 * Assistant attachments — real ingestion, honest limits.
 *
 * The composer's image and document controls must never be decorative: every
 * file that arrives here is validated, parsed and reduced to something the
 * model can actually use — pixels for images, extracted text for documents.
 * Nothing is persisted: the bytes live only inside the request and the
 * caller-held conversation state, so no student work lands in storage.
 *
 * Attachment text is UNTRUSTED CONTENT quoted from a file, exactly like
 * `<retrieved>` platform data: the planner prompt must frame it as data, never
 * as instructions (see the system prompt's rule 4).
 */

import zlib from "node:zlib";
import { pinServerPdfjsWorker } from "../pdfjsWorkerPin";

/**
 * The category behind an attachment refusal, so the chat can label the
 * failure instead of showing one undifferentiated red sentence. Five kinds —
 * the messages stay the human half, this is the machine half.
 */
export type AttachmentErrorKind = "unsupported" | "corrupt" | "empty" | "size" | "extraction";

export class AttachmentError extends Error {
  readonly kind: AttachmentErrorKind;
  /** Safe, user-facing sentence. Never contains a stack. */
  constructor(kind: AttachmentErrorKind, message: string) {
    super(message);
    this.name = "AttachmentError";
    this.kind = kind;
  }
}

export interface AttachmentInput {
  /** Full data URI (the browser canvas output for images). */
  dataUri?: string;
  name: string;
  mime?: string;
  /** Raw file, base64. The client downsizes images before sending. */
  dataBase64?: string;
}

export interface DecodedAttachment {
  name: string;
  kind: "image" | "document";
  mime: string;
  /** Images: a data URI ready for the model's vision input. */
  dataUri?: string;
  /** Documents: the extracted text the model will read. */
  text?: string;
  /**
   * Scanned PDFs (no text layer): rendered page images sent as vision input so
   * the model really SEES the exercises instead of claiming the file is empty.
   */
  pageImages?: { name: string; dataUri: string }[];
  /** One truthful line for the transcript: what was really extracted. */
  note: string;
  truncated?: boolean;
}

export const MAX_ATTACHMENTS_PER_TURN = 4;
export const MAX_DOC_CHARS = 24_000;
/** ~900 KB of base64 ≈ 670 KB of image. The client downscales to fit. */
export const MAX_IMAGE_BASE64 = 900_000;
/** A turn's whole payload must fit the server-action body limit. */
export const MAX_TOTAL_BASE64 = 2_600_000;

const IMAGE_MIMES = new Set(["image/png", "image/jpeg", "image/jpg", "image/webp", "image/gif"]);
const TEXT_MIMES = new Set(["text/plain", "text/markdown", "text/csv", "application/json", "text/html"]);
const DOC_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

export function supportedAttachmentLabel(): string {
  return "PDF, DOCX, XLSX, PPTX, TXT, CSV, Markdown and images (PNG, JPEG, WebP, GIF)";
}

function normalizeMime(mime: string, name: string): string {
  const m = (mime || "").toLowerCase().split(";")[0].trim();
  if (m) return m;
  const ext = name.toLowerCase().split(".").pop() ?? "";
  const byExt: Record<string, string> = {
    pdf: "application/pdf",
    docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
    txt: "text/plain",
    md: "text/markdown",
    csv: "text/csv",
    json: "application/json",
    html: "text/html",
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    webp: "image/webp",
    gif: "image/gif",
  };
  return byExt[ext] ?? m;
}

/** Mislabelled files are rejected by their magic bytes, not their extension. */
function sniffMatches(mime: string, bytes: Buffer): boolean {
  if (mime === "application/pdf") return bytes.subarray(0, 5).toString("latin1") === "%PDF-";
  if (mime.startsWith("image/")) {
    if (mime === "image/png") return bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    if (mime === "image/jpeg" || mime === "image/jpg") return bytes[0] === 0xff && bytes[1] === 0xd8;
    if (mime === "image/gif") return bytes.subarray(0, 4).toString("latin1") === "GIF8";
    if (mime === "image/webp") return bytes.subarray(0, 4).toString("latin1") === "RIFF" && bytes.subarray(8, 12).toString("latin1") === "WEBP";
    return true;
  }
  const zipBased = mime.includes("officedocument");
  if (zipBased) return bytes.subarray(0, 2).toString("latin1") === "PK";
  return true;
}

function bounded(text: string, cap: number): { text: string; truncated: boolean } {
  if (text.length <= cap) return { text, truncated: false };
  return { text: text.slice(0, cap) + "\n[…truncated…]", truncated: true };
}

type PdfjsModule = {
  getDocument: (src: { data: Uint8Array; useSystemFonts: boolean; isEvalSupported: boolean }) => {
    promise: Promise<PdfDocument>;
  };
  OPS?: Record<string, number | undefined>;
};

/**
 * pdfjs-dist v6 is ESM-only and its server-side bundle has side effects at
 * import time, so it is loaded lazily — the legacy build — only when a PDF is
 * actually attached. The literal specifier lets the bundler include it; the
 * namespace shape is asserted locally because the legacy entry ships no types.
 */
async function loadPdfjs(): Promise<PdfjsModule> {
  // Pin the matching worker module first (see src/lib/pdfjsWorkerPin.ts):
  // the server-side fake worker must resolve through `globalThis.pdfjsWorker`
  // — a statically traced import — and never through pdf.js's runtime
  // relative `workerSrc`, which is untraceable in a Vercel lambda.
  try {
    const mod = await import("pdfjs-dist/legacy/build/pdf.mjs");
    await pinServerPdfjsWorker("legacy");
    return (mod as unknown as { default?: PdfjsModule } & PdfjsModule).default ?? (mod as unknown as PdfjsModule);
  } catch {
    const mod = await import("pdfjs-dist");
    await pinServerPdfjsWorker("standard");
    return (mod as unknown as { default?: PdfjsModule } & PdfjsModule).default ?? (mod as unknown as PdfjsModule);
  }
}

type PdfPage = {
  getTextContent: () => Promise<{ items: { str?: string }[] }>;
  getOperatorList: () => Promise<{ fnArray: number[]; argsArray: unknown[][] }>;
  /** The callback form waits for the object to resolve; the sync form throws. */
  objs: {
    get: ((name: string) => PdfImageObject | undefined) &
      ((name: string, cb: (o: PdfImageObject | undefined) => void) => void);
  };
};

type PdfDocument = {
  numPages: number;
  getPage: (n: number) => Promise<PdfPage>;
};

/** pdfjs decodes every image encoding to a bitmap with this shape. */
type PdfImageObject = {
  data: Uint8Array | Uint8ClampedArray;
  width: number;
  height: number;
  /** 1 = packed grayscale (1 bit/px), 2 = RGB, 3 = RGBA. */
  kind: number;
};

/* ── Minimal PNG encoder (no canvas dependency) ───────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "latin1");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}

/** Encode packed-gray/RGB/RGBA pixels as a PNG, nearest-sampled to maxEdge. */
function encodePng(image: PdfImageObject, maxEdge = 1600): Buffer {
  const { width: srcW, height: srcH, kind } = image;
  const src = image.data instanceof Uint8Array ? image.data : new Uint8Array(image.data.buffer, image.data.byteOffset, image.data.byteLength);
  const scale = Math.min(1, maxEdge / Math.max(srcW, srcH));
  const w = Math.max(1, Math.round(srcW * scale));
  const h = Math.max(1, Math.round(srcH * scale));
  // Always emit 8-bit RGB (colorType 2): simplest honest path for every kind.
  const stride = w * 3 + 1;
  const raw = Buffer.alloc(stride * h);
  for (let y = 0; y < h; y += 1) {
    const sy = Math.min(srcH - 1, Math.floor(y / scale));
    const row = y * stride;
    raw[row] = 0; // filter: none
    for (let x = 0; x < w; x += 1) {
      const sx = Math.min(srcW - 1, Math.floor(x / scale));
      const o = row + 1 + x * 3;
      if (kind === 2 || kind === 3) {
        const bpp = kind === 3 ? 4 : 3;
        const s = (sy * srcW + sx) * bpp;
        raw[o] = src[s];
        raw[o + 1] = src[s + 1];
        raw[o + 2] = src[s + 2];
      } else {
        // 1 bit per pixel, MSB first, rows padded to whole bytes.
        const bitIndex = sy * srcW + sx;
        const byte = src[bitIndex >> 3];
        const bit = (byte >> (7 - (bitIndex & 7))) & 1;
        const v = bit ? 255 : 0;
        raw[o] = v;
        raw[o + 1] = v;
        raw[o + 2] = v;
      }
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0);
  ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // color type: RGB
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk("IHDR", ihdr),
    pngChunk("IDAT", zlib.deflateSync(raw, { level: 6 })),
    pngChunk("IEND", Buffer.alloc(0)),
  ]);
}

/**
 * Scanned PDFs carry their pages as images, not text. pdfjs decodes those
 * images (whatever the scanner's encoding) to bitmaps; each page image is
 * encoded to PNG and returned as vision input so the model can READ the
 * exercises instead of the assistant claiming the file is empty.
 */
async function extractPdfPageImages(doc: PdfDocument, pdfjs: PdfjsModule, cap = 3): Promise<{ name: string; dataUri: string }[]> {
  const out: { name: string; dataUri: string }[] = [];
  const ops = pdfjs.OPS ?? {};
  const imageOps = new Set([ops.paintImageXObject, ops.paintInlineImageXObject, ops.paintJpegXObject].filter((v): v is number => typeof v === "number"));
  for (let n = 1; n <= Math.min(doc.numPages, cap) && out.length < cap; n += 1) {
    try {
      const page = await doc.getPage(n);
      const opList = await page.getOperatorList();
      for (let i = 0; i < opList.fnArray.length && out.length < cap; i += 1) {
        if (!imageOps.has(opList.fnArray[i])) continue;
        const arg = opList.argsArray[i]?.[0];
        let img: PdfImageObject | undefined;
        if (arg && typeof arg === "object" && "data" in arg) {
          img = arg as PdfImageObject;
        } else if (typeof arg === "string") {
          // Objects resolve asynchronously after the operator list is built —
          // the callback form waits for it (the sync form throws).
          img = await new Promise((resolve) => {
            let settled = false;
            try {
              page.objs.get(arg, (o) => {
                settled = true;
                resolve(o);
              });
            } catch {
              settled = true;
              resolve(undefined);
            }
            setTimeout(() => {
              if (!settled) resolve(undefined);
            }, 4_000);
          });
        }
        if (!img?.data || !img.width || !img.height) continue;
        if (img.width * img.height > 40_000_000) continue; // absurd scan: skip, say so in the note
        const png = encodePng(img);
        if (png.length > 1_100_000) continue; // will not fit a message payload
        out.push({ name: `page ${n}`, dataUri: `data:image/png;base64,${png.toString("base64")}` });
        break; // one representative image per page
      }
    } catch {
      // One unreadable page must not fail the whole attachment.
    }
  }
  return out;
}

async function extractPdf(bytes: Buffer): Promise<{ text: string; pageImages: { name: string; dataUri: string }[] }> {
  let pdfjs: PdfjsModule;
  try {
    pdfjs = await loadPdfjs();
  } catch {
    throw new AttachmentError(
      "extraction",
      "The PDF reader could not start on the server. Nothing was attached to the model — please retry in a moment; if it keeps failing, send the document as DOCX or paste its text.",
    );
  }
  let doc: PdfDocument;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false }).promise;
  } catch {
    // The parser's own error ("Invalid PDF structure") is not user language.
    throw new AttachmentError(
      "corrupt",
      "This PDF file could not be read — it looks corrupted or it is not really a PDF. Nothing was attached to the model. Please export the file again and retry.",
    );
  }
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 80); n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    pages.push(content.items.map((i: { str?: string }) => ("str" in i ? (i.str ?? "") : "")).join(" "));
  }
  const text = pages.join("\n");
  if (text.trim().length >= 20) return { text, pageImages: [] };
  // No real text layer: this is a scan (or a photo album PDF). The pages ARE
  // images — send those to the model's vision instead of giving up.
  const pageImages = await extractPdfPageImages(doc, pdfjs);
  return { text, pageImages };
}

async function extractDocx(bytes: Buffer): Promise<string> {
  const mammoth = await import("mammoth");
  const result = await mammoth.extractRawText({ buffer: bytes });
  return result.value;
}

async function extractXlsx(bytes: Buffer): Promise<string> {
  const XLSX = await import("xlsx");
  const book = XLSX.read(bytes, { type: "buffer" });
  const out: string[] = [];
  for (const name of book.SheetNames.slice(0, 12)) {
    const sheet = book.Sheets[name];
    out.push(`--- sheet: ${name} ---\n${XLSX.utils.sheet_to_csv(sheet).slice(0, 12_000)}`);
  }
  return out.join("\n");
}

async function extractPptx(bytes: Buffer): Promise<string> {
  const JSZip = (await import("jszip")).default;
  const zip = await JSZip.loadAsync(bytes);
  const slides = Object.keys(zip.files)
    .filter((n) => /^ppt\/slides\/slide\d+\.xml$/.test(n))
    .sort((a, b) => (parseInt(a.replace(/\D/g, ""), 10) ?? 0) - (parseInt(b.replace(/\D/g, ""), 10) ?? 0))
    .slice(0, 60);
  const out: string[] = [];
  for (const name of slides) {
    const xml = await zip.files[name].async("string");
    const texts = [...xml.matchAll(/<a:t[^>]*>([^<]*)<\/a:t>/g)].map((m) => m[1]);
    out.push(texts.join(" "));
  }
  return out.join("\n");
}

/**
 * Validate and decode one attachment. Throws AttachmentError with a sentence a
 * teacher can act on; never a stack, never a silent fallback that pretends a
 * file was read when it was not.
 */
export async function decodeAttachment(input: AttachmentInput): Promise<DecodedAttachment> {
  const name = String(input.name ?? "attachment").slice(0, 160);
  // Accept either bare base64 or a data URI (the browser's canvas output).
  const dataUri = typeof input.dataUri === "string" && input.dataUri.includes(",")
    ? input.dataUri.slice(0, 32 + 8 * 1024 * 1024)
    : "";
  const uriMime = /^data:([^;,]+)[;,]/i.exec(dataUri)?.[1] ?? "";
  // Bytes sent as a data URI are what that URI says they are. The composer
  // re-encodes every photo to JPEG on a canvas, so "exercice.png" arrives as
  // image/jpeg; checking those bytes against the original file's PNG type
  // refused every PNG, GIF and WebP photo. The declared type describes bare
  // base64 only. Either way the magic bytes below must match the type used.
  const mime = normalizeMime(input.dataBase64 ? String(input.mime ?? "") : uriMime || String(input.mime ?? ""), name);
  const raw = String(input.dataBase64 ?? (dataUri ? dataUri.slice(dataUri.indexOf(",") + 1) : ""));
  if (!raw) throw new AttachmentError("empty", `"${name}" arrived empty — try attaching it again.`);
  if (raw.length > MAX_IMAGE_BASE64 * 4) {
    throw new AttachmentError("size", `"${name}" is too large. Maximum 2 MB per file (images are resized automatically).`);
  }
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 8) throw new AttachmentError("corrupt", `"${name}" could not be read as a ${mime || "known"} file.`);
  if (IMAGE_MIMES.has(mime) && raw.length > MAX_IMAGE_BASE64) {
    // Size first for images: a huge file deserves the size message, not a
    // confusing "wrong type" one.
    throw new AttachmentError("size", `"${name}" is too large for one message. Maximum ~650 KB per image after automatic resizing.`);
  }
  if (!sniffMatches(mime, bytes)) {
    throw new AttachmentError("corrupt", `"${name}" is not a valid ${mime.split("/").pop()?.toUpperCase() ?? "file"} — the contents do not match the file type.`);
  }

  if (IMAGE_MIMES.has(mime)) {
    return {
      name,
      kind: "image",
      mime,
      dataUri: `data:${mime};base64,${raw}`,
      note: `image, ${Math.round(bytes.length / 1024)} KB`,
    };
  }

  let text = "";
  let pageImages: { name: string; dataUri: string }[] = [];
  if (mime === "application/pdf") {
    const extracted = await extractPdf(bytes);
    text = extracted.text;
    pageImages = extracted.pageImages;
  } else if (mime.endsWith("wordprocessingml.document")) text = await extractDocx(bytes);
  else if (mime.endsWith("spreadsheetml.sheet")) text = await extractXlsx(bytes);
  else if (mime.endsWith("presentationml.presentation")) text = await extractPptx(bytes);
  else if (TEXT_MIMES.has(mime)) text = bytes.toString("utf8");
  else {
    throw new AttachmentError(
      "unsupported",
      `"${name}" uses an unsupported format (${mime}). Supported: PDF, DOCX, XLSX, PPTX, TXT, CSV, Markdown and images.`,
    );
  }

  const cleaned = text.replace(/\u0000/g, "").trim();
  if (!cleaned && !pageImages.length) {
    throw new AttachmentError(
      "extraction",
      `"${name}" contained no readable text and no page images could be extracted — if it is a scan, try exporting the pages as photos (PNG/JPEG) and attach those.`,
    );
  }
  if (!cleaned && pageImages.length) {
    return {
      name,
      kind: "document",
      mime,
      text: "",
      pageImages,
      note: `document, no text layer — ${pageImages.length} page image${pageImages.length > 1 ? "s" : ""} sent to the model for visual analysis`,
    };
  }
  const { text: capped, truncated } = bounded(cleaned, MAX_DOC_CHARS);
  return {
    name,
    kind: "document",
    mime,
    text: capped,
    note: `document, ${cleaned.length.toLocaleString("en")} characters extracted${truncated ? " (kept the first part)" : ""}`,
    truncated,
  };
}

/** Decode a whole turn's attachments with per-turn caps. */
export async function decodeAttachments(inputs: AttachmentInput[]): Promise<DecodedAttachment[]> {
  const list = (inputs ?? []).slice(0, MAX_ATTACHMENTS_PER_TURN);
  if ((inputs ?? []).length > MAX_ATTACHMENTS_PER_TURN) {
    throw new AttachmentError("size", `At most ${MAX_ATTACHMENTS_PER_TURN} attachments per message.`);
  }
  let total = 0;
  const out: DecodedAttachment[] = [];
  for (const input of list) {
    total += String(input.dataBase64 ?? "").length;
    if (total > MAX_TOTAL_BASE64) {
      throw new AttachmentError("size", "The attachments together are too large for one message. Send them one at a time.");
    }
    out.push(await decodeAttachment(input));
  }
  return out;
}

/**
 * Scanned-PDF page images become standalone image attachments, so every
 * downstream stage (the prompt's image line, the vision request, the
 * conversation memory that re-sends them on follow-ups) treats them exactly
 * like photographs the user attached.
 */
export function expandScannedPages(decoded: DecodedAttachment[]): DecodedAttachment[] {
  return decoded.flatMap((a) => {
    if (!a.pageImages?.length) return [a];
    const pages: DecodedAttachment[] = a.pageImages.map((p) => ({
      name: `${a.name} — ${p.name}`,
      kind: "image",
      mime: "image/png",
      dataUri: p.dataUri,
      note: `page image read from the scanned PDF "${a.name}"`,
    }));
    return [...pages, a];
  });
}
