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


export class AttachmentError extends Error {
  /** Safe, user-facing sentence. Never contains a stack. */
  constructor(message: string) {
    super(message);
    this.name = "AttachmentError";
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
    promise: Promise<{
      numPages: number;
      getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }>;
    }>;
  };
};

/**
 * pdfjs-dist v6 is ESM-only and its server-side bundle has side effects at
 * import time, so it is loaded lazily — the legacy build — only when a PDF is
 * actually attached. The literal specifier lets the bundler include it; the
 * namespace shape is asserted locally because the legacy entry ships no types.
 */
async function loadPdfjs(): Promise<PdfjsModule> {
  try {
    const mod = await import("pdfjs-dist/legacy/build/pdf.mjs");
    return (mod as unknown as { default?: PdfjsModule } & PdfjsModule).default ?? (mod as unknown as PdfjsModule);
  } catch {
    const mod = await import("pdfjs-dist");
    return (mod as unknown as { default?: PdfjsModule } & PdfjsModule).default ?? (mod as unknown as PdfjsModule);
  }
}

type PdfDocument = {
  numPages: number;
  getPage: (n: number) => Promise<{ getTextContent: () => Promise<{ items: { str?: string }[] }> }>;
};

async function extractPdf(bytes: Buffer): Promise<string> {
  const pdfjs = await loadPdfjs();
  let doc: PdfDocument;
  try {
    doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false }).promise;
  } catch {
    // The parser's own error ("Invalid PDF structure") is not user language.
    throw new AttachmentError(
      "This PDF file could not be read — it looks corrupted or it is not really a PDF. Nothing was attached to the model. Please export the file again and retry.",
    );
  }
  const pages: string[] = [];
  for (let n = 1; n <= Math.min(doc.numPages, 80); n += 1) {
    const page = await doc.getPage(n);
    const content = await page.getTextContent();
    pages.push(content.items.map((i: { str?: string }) => ("str" in i ? (i.str ?? "") : "")).join(" "));
  }
  return pages.join("\n");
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
  const uriMime = dataUri.slice(5, dataUri.indexOf(";"));
  const mime = normalizeMime(String(input.mime ?? uriMime ?? ""), name);
  const raw = String(input.dataBase64 ?? (dataUri ? dataUri.slice(dataUri.indexOf(",") + 1) : ""));
  if (!raw) throw new AttachmentError(`"${name}" arrived empty — try attaching it again.`);
  if (raw.length > MAX_IMAGE_BASE64 * 4) {
    throw new AttachmentError(`"${name}" is too large. Maximum 2 MB per file (images are resized automatically).`);
  }
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 8) throw new AttachmentError(`"${name}" could not be read as a ${mime || "known"} file.`);
  if (IMAGE_MIMES.has(mime) && raw.length > MAX_IMAGE_BASE64) {
    // Size first for images: a huge file deserves the size message, not a
    // confusing "wrong type" one.
    throw new AttachmentError(`"${name}" is too large for one message. Maximum ~650 KB per image after automatic resizing.`);
  }
  if (!sniffMatches(mime, bytes)) {
    throw new AttachmentError(`"${name}" is not a valid ${mime.split("/").pop()?.toUpperCase() ?? "file"} — the contents do not match the file type.`);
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
  if (mime === "application/pdf") text = await extractPdf(bytes);
  else if (mime.endsWith("wordprocessingml.document")) text = await extractDocx(bytes);
  else if (mime.endsWith("spreadsheetml.sheet")) text = await extractXlsx(bytes);
  else if (mime.endsWith("presentationml.presentation")) text = await extractPptx(bytes);
  else if (TEXT_MIMES.has(mime)) text = bytes.toString("utf8");
  else {
    throw new AttachmentError(
      `"${name}" uses an unsupported format (${mime}). Supported: PDF, DOCX, XLSX, PPTX, TXT, CSV, Markdown and images.`,
    );
  }

  const cleaned = text.replace(/\u0000/g, "").trim();
  if (!cleaned) {
    throw new AttachmentError(`"${name}" contained no readable text (scanned images inside a PDF are not read yet).`);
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
    throw new AttachmentError(`At most ${MAX_ATTACHMENTS_PER_TURN} attachments per message.`);
  }
  let total = 0;
  const out: DecodedAttachment[] = [];
  for (const input of list) {
    total += String(input.dataBase64 ?? "").length;
    if (total > MAX_TOTAL_BASE64) {
      throw new AttachmentError("The attachments together are too large for one message. Send them one at a time.");
    }
    out.push(await decodeAttachment(input));
  }
  return out;
}
