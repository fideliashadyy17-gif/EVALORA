/**
 * Content-sniffed upload validation for private storage buckets.
 *
 * `File.type` and `file.name` are attacker-controlled strings. Accepting them
 * lets a caller store an HTML/SVG payload under an image extension; a signed
 * URL would then serve active content inline. Both payment-proof uploaders
 * (Super Admin console and organization billing) therefore verify the MAGIC
 * BYTES and derive the stored extension + Content-Type from the real payload.
 *
 * HEIC/HEIF is deliberately supported: school bursars photograph receipts with
 * iPhones, and rejecting those would push staff back to unrecorded channels.
 */

export interface SniffedProof {
  mime: string;
  ext: string;
}

const HEIF_BRANDS = new Set(["heic", "heix", "hevc", "hevx", "heim", "heis", "hevm", "hevs", "mif1", "msf1"]);

export const PAYMENT_PROOF_MIMES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "application/pdf",
  "image/heic",
  "image/heif",
] as const;

export const PAYMENT_PROOF_ACCEPT = PAYMENT_PROOF_MIMES.join(",");

const ascii = (bytes: Uint8Array, start: number, end: number): string => {
  let out = "";
  for (let i = start; i < Math.min(end, bytes.length); i += 1) out += String.fromCharCode(bytes[i]);
  return out;
};

/** Magic-byte identification of an allowed payment proof; null when refused. */
export function sniffPaymentProof(head: Uint8Array): SniffedProof | null {
  if (!head || head.length < 12) return null;
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47 && head[4] === 0x0d && head[5] === 0x0a && head[6] === 0x1a && head[7] === 0x0a) {
    return { mime: "image/png", ext: "png" };
  }
  // JPEG: FF D8 FF
  if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) {
    return { mime: "image/jpeg", ext: "jpg" };
  }
  // WebP: "RIFF" <4 size bytes> "WEBP"
  if (ascii(head, 0, 4) === "RIFF" && ascii(head, 8, 12) === "WEBP") {
    return { mime: "image/webp", ext: "webp" };
  }
  // PDF: "%PDF-" (must lead the file — leading whitespace/HTML is refused)
  if (ascii(head, 0, 5) === "%PDF-") {
    return { mime: "application/pdf", ext: "pdf" };
  }
  // ISO-BMFF HEIC/HEIF: <4 size> "ftyp" <4 brand>
  if (ascii(head, 4, 8) === "ftyp") {
    const brand = ascii(head, 8, 12).toLowerCase();
    if (HEIF_BRANDS.has(brand)) {
      return { mime: brand === "mif1" || brand === "msf1" ? "image/heif" : "image/heic", ext: "heic" };
    }
  }
  return null;
}

/** Read only the header needed for sniffing (never buffers a 10 MB file twice). */
export async function sniffPaymentProofFile(file: Blob): Promise<SniffedProof | null> {
  const head = new Uint8Array(await file.slice(0, 32).arrayBuffer());
  return sniffPaymentProof(head);
}

/**
 * Student import originals (CSV / Excel / Word / PDF / TXT — OCR reads scanned
 * registers). The wizard already validates the extension before parsing; it
 * sends this normalised Content-Type so the bucket's MIME allowlist is
 * compatible by construction, including on browsers that would otherwise
 * guess `application/octet-stream` or an empty type.
 */
export const STUDENT_IMPORT_MIME_BY_EXT: Record<string, string> = {
  csv: "text/csv",
  txt: "text/plain",
  xls: "application/vnd.ms-excel",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  pdf: "application/pdf",
};

export const STUDENT_IMPORT_BUCKET_MIMES: string[] = [
  ...new Set([
    ...Object.values(STUDENT_IMPORT_MIME_BY_EXT),
    // Legacy aliases some desktop browsers still emit for CSV files.
    "application/csv",
    "application/x-csv",
    "text/x-csv",
    "text/comma-separated-values",
  ]),
];

export function studentImportContentType(fileName: string): string | null {
  const ext = fileName.split(".").pop()?.toLowerCase() ?? "";
  return STUDENT_IMPORT_MIME_BY_EXT[ext] ?? null;
}
