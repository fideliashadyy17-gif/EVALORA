/**
 * Client-side attachment intake for the AI Workspace composer.
 *
 * The server (`src/lib/ai/attachments.ts`) is the authority: it sniffs magic
 * bytes, extracts document text, caps images at ~650 KB after resizing and
 * caps a turn at 4 files / ~1.95 MB of base64. These helpers mirror those
 * limits BEFORE a network request so the teacher gets an immediate, readable
 * message instead of a confusing server error after waiting for an upload.
 *
 * Pure input classification lives here so a unit suite can exercise it
 * without a browser; canvas/FileReader work stays in the component.
 */

/** Matches MAX_ATTACHMENTS_PER_TURN in src/lib/ai/attachments.ts. */
export const MAX_CLIENT_ATTACHMENTS = 4;
/** Raw document limit: 2 MB ≈ 2.7 M base64 chars, the server's single-file cap. */
export const MAX_CLIENT_DOC_BYTES = 2_000_000;
/** Matches MAX_IMAGE_BASE64 in src/lib/ai/attachments.ts (~650 KB). */
export const MAX_CLIENT_IMAGE_BASE64 = 900_000;

export const IMAGE_MIMES = new Set([
  "image/png",
  "image/jpeg",
  "image/jpg",
  "image/gif",
  "image/webp",
]);

export const DOC_MIMES = new Set([
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/plain",
  "text/csv",
  "text/markdown",
  "text/x-markdown",
  "application/json",
]);

export const DOC_EXTENSIONS = new Set([
  ".pdf",
  ".docx",
  ".xlsx",
  ".pptx",
  ".txt",
  ".csv",
  ".md",
  ".markdown",
]);

export function classifyFile(file: { name: string; type?: string; size: number }):
  | { kind: "image" | "document" }
  | { kind: "error"; reason: string } {
  const name = String(file.name ?? "");
  const mime = String(file.type ?? "").toLowerCase().split(";")[0].trim();
  const lower = name.toLowerCase();
  const ext = lower.slice(lower.lastIndexOf("."));
  const isImage = IMAGE_MIMES.has(mime) || (!mime && /\.(png|jpe?g|gif|webp)$/.test(lower));
  const isDoc =
    DOC_MIMES.has(mime) ||
    DOC_EXTENSIONS.has(ext) ||
    (mime.startsWith("text/") && ext === "");
  if (!isImage && !isDoc) {
    return {
      kind: "error",
      reason: "unsupported format (use PDF, Word, Excel, PowerPoint, TXT, CSV, Markdown or an image)",
    };
  }
  if (file.size <= 0) return { kind: "error", reason: "empty file" };
  // Images are resized client-side, so a large photo is fine; only documents
  // are bounded by their raw bytes here.
  if (!isImage && file.size > MAX_CLIENT_DOC_BYTES) {
    return { kind: "error", reason: "too large (max 2 MB)" };
  }
  return { kind: isImage ? "image" : "document" };
}

export interface ClassifiedDrop {
  accepted: { file: File; kind: "image" | "document" }[];
  rejected: { name: string; reason: string }[];
}

/** Classify a batch of dropped/selected files against the remaining slots. */
export function classifyFiles(files: File[], currentCount: number): ClassifiedDrop {
  const accepted: ClassifiedDrop["accepted"] = [];
  const rejected: ClassifiedDrop["rejected"] = [];
  for (const file of files) {
    const kind = classifyFile(file);
    if (kind.kind === "error") {
      rejected.push({ name: file.name, reason: kind.reason });
      continue;
    }
    if (currentCount + accepted.length >= MAX_CLIENT_ATTACHMENTS) {
      rejected.push({ name: file.name, reason: `maximum ${MAX_CLIENT_ATTACHMENTS} files per message` });
      continue;
    }
    accepted.push({ file, kind: kind.kind });
  }
  return { accepted, rejected };
}

/** Human-readable size of file bytes, used on composer chips. */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1_024 * 1_024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1_024 * 1_024)).toFixed(1)} MB`;
}

/** Size of base64 payload in human-readable KB (no `data:` prefix). */
export function base64SizeLabel(base64: string): string {
  const bytes = Math.floor((base64.length * 3) / 4);
  return formatFileSize(bytes);
}

/**
 * Downscale an image until its JPEG data URI fits the server's image budget.
 * A single 1600 px pass can still exceed 650 KB on a noisy photo (the server
 * would then reject the whole turn), so quality and edge shrink progressively
 * and honestly fail if the result still cannot fit.
 */
export async function downscaleImageToBudget(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error("unreadable image");
  const attempts: [number, number][] = [
    [1600, 0.82],
    [1400, 0.75],
    [1200, 0.68],
    [1000, 0.6],
    [800, 0.55],
  ];
  let last = "";
  try {
    for (const [maxEdge, quality] of attempts) {
      const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(bitmap.width * scale));
      canvas.height = Math.max(1, Math.round(bitmap.height * scale));
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("no canvas");
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      last = canvas.toDataURL("image/jpeg", quality);
      const base64 = last.slice(last.indexOf(",") + 1);
      if (base64.length <= MAX_CLIENT_IMAGE_BASE64) return last;
    }
    throw new Error("too large even after resizing (max ~650 KB)");
  } finally {
    bitmap.close?.();
  }
}

/** Read a file as bare base64 (no data-URI prefix), with a load/error callback. */
export function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? "");
      resolve(result.includes(",") ? result.slice(result.indexOf(",") + 1) : result);
    };
    reader.onerror = () => reject(new Error("could not be read"));
    reader.readAsDataURL(file);
  });
}

/** A short, honest preview of a text-based file (never pretends to parse a PDF). */
export function textPreviewOf(name: string, base64: string): string | undefined {
  const lower = name.toLowerCase();
  if (!/\.(txt|csv|md|markdown|json)$/.test(lower)) return undefined;
  try {
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const text = new TextDecoder("utf-8", { fatal: false }).decode(bytes).trim();
    return text ? text.slice(0, 400) : undefined;
  } catch {
    return undefined;
  }
}
