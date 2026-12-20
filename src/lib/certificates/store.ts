/**
 * Certificate persistence, issuance and asset plumbing.
 *
 * Every mutation is organization-scoped and audited. PDFs live in the private
 * `certificate-docs` bucket under the organization folder; student photos in
 * `certificate-photos`. The public portal can only reach a PDF through the
 * atomic one-time download RPC — never through a storage URL.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { SupabaseClient } from "@supabase/supabase-js";
import { type CertificateData, type CertElement } from "./types";
import { planCertificate, renderCertificatePdf, type RenderAssets, type RenderMode } from "./render";
import type { ResolvedCertificateSettings } from "./settings";

export const DOC_BUCKET = "certificate-docs";
export const PHOTO_BUCKET = "certificate-photos";

export function publicVerifyUrl(number: string): string {
  const base = (process.env.NEXT_PUBLIC_APP_URL || "https://evalora-edu.online").replace(/\/$/, "");
  return `${base}/verify-certificate?n=${encodeURIComponent(number)}`;
}

export interface AuditInput {
  organizationId: string;
  certificateId?: string | null;
  batchId?: string | null;
  action:
    | "settings_updated" | "template_saved" | "template_deleted" | "batch_prepared"
    | "batch_completed" | "certificates_generated" | "photo_attached" | "issued"
    | "printed" | "reprint" | "revoke" | "reissue" | "public_download" | "public_download_denied"
    | "batch_deleted";
  actorUserId?: string | null;
  actorKind?: "admin" | "public" | "system";
  metadata?: Record<string, unknown>;
}

export async function auditEvent(admin: SupabaseClient, input: AuditInput): Promise<void> {
  await admin.from("certificate_audit_events").insert({
    organization_id: input.organizationId,
    certificate_id: input.certificateId ?? null,
    batch_id: input.batchId ?? null,
    action: input.action,
    actor_user_id: input.actorUserId ?? null,
    actor_kind: input.actorKind ?? "admin",
    metadata: input.metadata ?? {},
  });
}

// ─── Assets ──────────────────────────────────────────────────────────────

async function storageBytes(admin: SupabaseClient, bucket: string, path: string): Promise<Uint8Array | null> {
  try {
    const { data, error } = await admin.storage.from(bucket).download(path);
    if (error || !data) return null;
    return new Uint8Array(await data.arrayBuffer());
  } catch {
    return null;
  }
}

async function urlBytes(url: string): Promise<Uint8Array | null> {
  try {
    // Root-relative organization assets (e.g. /brand/…logo.png) cannot be
    // fetched by Node's URL-less fetch — prefix the site origin so the
    // logo actually reaches the PDF instead of degrading to a dashed frame.
    const siteBase = (process.env.NEXT_PUBLIC_APP_URL || "https://evalora-edu.online").replace(/\/$/, "");
    const absolute = url.startsWith("/") ? `${siteBase}${url}` : url;
    const res = await fetch(absolute, { cache: "no-store" });
    if (!res.ok) return null;
    return new Uint8Array(await res.arrayBuffer());
  } catch {
    return null;
  }
}

/** Identify an image payload by magic bytes (the PDF renderer only embeds PNG/JPEG). */
export function detectImageFormat(bytes: Uint8Array): "png" | "jpeg" | "webp" | "gif" | "unknown" {
  if (bytes.length >= 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "jpeg";
  if (
    bytes.length >= 12 &&
    bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 && // "RIFF"
    bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50 // "WEBP"
  ) return "webp";
  if (bytes.length >= 6 && bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x38) return "gif";
  return "unknown";
}

/**
 * Fetch the organization logo with a precise failure reason instead of the
 * previous silent `null` (which degraded the PDF to a dashed frame).
 * Returns `bytes: null` plus `reason` when the asset cannot be used.
 *
 * Site-local assets (`/brand/…` etc.) are read straight from `public/` — the
 * exact file the HTTP route serves — removing a self-HTTP round trip (with
 * `cache: "no-store"`) from EVERY render. The fs read always sees the current
 * bytes, so nothing can go stale; if the file is not on disk (serverless
 * layouts that serve `public/` outside the function bundle), it falls back to
 * the original HTTP fetch unchanged.
 */
async function fetchLogo(url: string): Promise<{ bytes: Uint8Array | null; reason: string | null }> {
  const siteBase = (process.env.NEXT_PUBLIC_APP_URL || "https://evalora-edu.online").replace(/\/$/, "");
  const absolute = url.startsWith("/") ? `${siteBase}${url}` : url;

  let bytes: Uint8Array | null = null;
  let source = absolute;
  if (url.startsWith("/")) {
    const rel = path.normalize(url.slice(1)).replace(/^(\.\.[/\\])+/, "");
    try {
      bytes = new Uint8Array(await readFile(path.join(process.cwd(), "public", rel)));
      source = `public/${rel}`;
    } catch {
      bytes = null; // not on disk here — fall through to the HTTP fetch
    }
  }
  if (!bytes) {
    let res: Response;
    try {
      res = await fetch(absolute, { cache: "no-store" });
    } catch (err) {
      return { bytes: null, reason: `GET ${absolute} failed (${err instanceof Error ? err.message : String(err)})` };
    }
    if (!res.ok) {
      return { bytes: null, reason: `GET ${absolute} responded ${res.status} ${res.statusText}` };
    }
    try {
      bytes = new Uint8Array(await res.arrayBuffer());
    } catch (err) {
      return { bytes: null, reason: `reading the response body of ${absolute} failed (${err instanceof Error ? err.message : String(err)})` };
    }
  }

  const format = detectImageFormat(bytes);
  if (format !== "png" && format !== "jpeg") {
    return {
      bytes: null,
      reason: `the asset at ${source} is ${format === "unknown" ? "not a recognizable image" : format.toUpperCase()}, but the PDF renderer embeds PNG or JPEG only`,
    };
  }
  return { bytes, reason: null };
}

/** True when the template actually prints the organization logo. */
export function templateNeedsLogo(elements: CertElement[]): boolean {
  return elements.some((el) => el.type === "image" && el.source === "logo");
}

export interface LoadRenderAssetsOptions {
  photoPath?: string | null;
  customUrls?: string[];
  /**
   * When true, a missing/unfetchable/unsupported organization logo throws a
   * precise error instead of rendering the certificate without its logo.
   * Set by every certificate render entry point whose template prints a logo.
   */
  requireLogo?: boolean;
}

/**
 * Resolve every asset a render needs. Signatures/stamp/photo stay best-effort
 * (their absence is part of the design: blank signing space, empty photo
 * frame). The organization logo is mandatory whenever the template prints it.
 */
export async function loadRenderAssets(
  admin: SupabaseClient,
  settings: ResolvedCertificateSettings,
  options: LoadRenderAssetsOptions = {},
): Promise<RenderAssets> {
  const logoUrl = settings.logo_url;
  if (options.requireLogo && !logoUrl) {
    throw new Error(
      "Certificate logo unavailable: the organization has no logo configured (organizations.logo_url is empty).",
    );
  }
  const logoResult = logoUrl ? await fetchLogo(logoUrl) : { bytes: null as Uint8Array | null, reason: null as string | null };
  if (options.requireLogo && !logoResult.bytes) {
    throw new Error(`Certificate logo unavailable: ${logoResult.reason ?? "no logo asset"}`);
  }
  const logo = logoResult.bytes;

  const [directorSig, headSig, stamp, photo] = await Promise.all([
    settings.director_signature_path
      ? storageBytes(admin, PHOTO_BUCKET, settings.director_signature_path)
      : Promise.resolve(null),
    settings.head_signature_path
      ? storageBytes(admin, PHOTO_BUCKET, settings.head_signature_path)
      : Promise.resolve(null),
    settings.stamp_path ? storageBytes(admin, PHOTO_BUCKET, settings.stamp_path) : Promise.resolve(null),
    options.photoPath ? storageBytes(admin, PHOTO_BUCKET, options.photoPath) : Promise.resolve(null),
  ]);

  const assets: RenderAssets = {
    logo,
    director_signature: directorSig,
    head_signature: headSig,
    stamp,
    photo,
  };

  for (const url of options.customUrls ?? []) {
    if (!url) continue;
    // Custom artwork is stored privately (path) or may be an external URL.
    assets[`custom:${url}` as `custom:${string}`] = url.startsWith("http")
      ? await urlBytes(url)
      : await storageBytes(admin, PHOTO_BUCKET, url);
  }
  return assets;
}

/** Custom image elements carry their URL as the asset key. */
export function customUrlsFromElements(elements: CertElement[]): string[] {
  return elements
    .filter((el): el is Extract<CertElement, { type: "image" }> => el.type === "image" && el.source === "custom")
    .map((el) => el.customUrl)
    .filter((u): u is string => !!u);
}

export async function uploadCertificatePdf(
  admin: SupabaseClient,
  organizationId: string,
  fileName: string,
  bytes: Uint8Array,
): Promise<string> {
  const path = `${organizationId}/${fileName}`;
  const { error } = await admin.storage
    .from(DOC_BUCKET)
    .upload(path, bytes as unknown as Blob, { upsert: true, contentType: "application/pdf" });
  if (error) throw new Error(`PDF upload failed: ${error.message}`);
  return path;
}

// ─── Certificate data assembly ───────────────────────────────────────────

export interface SourceContext {
  competition_name: string;
  phase_title: string | null;
  season: string | null;
  class_name: string | null;
}

/**
 * Build the token payload for a certificate render.
 *
 * The date below is a print artifact: it is pinned to a fixed English long
 * format so a regenerated certificate PDF never reflows against the copy that
 * was already printed — the same reasoning as the pinned print layouts in
 * src/lib/mypPdf.ts.
 */
export function buildCertificateData(
  settings: ResolvedCertificateSettings,
  source: SourceContext,
  fields: {
    student_name: string;
    score: string | number | null;
    rank: number | null;
    distinction: string;
    certificate_number: string;
    date?: Date;
  },
): CertificateData {
  const date = fields.date ?? new Date();
  return {
    student_name: fields.student_name || "",
    score: fields.score == null ? "" : String(fields.score),
    rank: fields.rank == null ? "" : String(fields.rank),
    distinction: fields.distinction,
    competition: source.competition_name,
    phase: source.phase_title || "Final Round",
    // Last resort only: `source.season` is resolved from stored edition data
    // (settings.season / academic year / event name) upstream, and the server
    // date is consulted solely when the competition has no official edition.
    season: source.season || String(date.getFullYear()),
    class: source.class_name || "",
    certificate_number: fields.certificate_number,
    organization: settings.organization_name,
    director: settings.director_name || "",
    director_title: settings.director_title || "Director",
    head: settings.head_name || "",
    head_title: settings.head_title || "Head of Department",
    date: date.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" }),
  };
}

export interface TemplateRow {
  id: string;
  organization_id: string;
  name: string;
  orientation: "landscape" | "portrait";
  photo_enabled: boolean;
  elements: CertElement[];
  distinctions: string[];
  is_default: boolean;
  created_at?: string;
  updated_at?: string;
}

export function normalizeTemplateRow(row: Record<string, unknown>): TemplateRow {
  const parsed = (row.elements ?? []) as CertElement[];
  const distinctions = Array.isArray(row.distinctions) ? (row.distinctions as string[]) : [];
  return {
    id: String(row.id),
    organization_id: String(row.organization_id),
    name: String(row.name ?? "Certificate"),
    orientation: row.orientation === "portrait" ? "portrait" : "landscape",
    photo_enabled: Boolean(row.photo_enabled),
    elements: parsed,
    distinctions,
    is_default: Boolean(row.is_default),
    created_at: row.created_at as string | undefined,
    updated_at: row.updated_at as string | undefined,
  };
}

// ─── Rendering entry points ──────────────────────────────────────────────

export interface RenderContext {
  template: TemplateRow;
  settings: ResolvedCertificateSettings;
  source: SourceContext;
  assets: RenderAssets;
}

export function renderModes(
  ctx: RenderContext,
  data: CertificateData,
  mode: RenderMode,
  extra: { qrPayload?: string | null } = {},
) {
  return planCertificate({
    mode,
    orientation: ctx.template.orientation,
    elements: ctx.template.elements,
    photoEnabled: ctx.template.photo_enabled,
    signaturesEnabled: ctx.settings.signatures_enabled,
    qrEnabled: ctx.settings.qr_enabled,
    qrPayload: extra.qrPayload ?? null,
    data,
  });
}

export async function renderPdfFromPlans(
  orientation: "landscape" | "portrait",
  pages: ReturnType<typeof planCertificate>[],
  assets: RenderAssets,
  calibrationPage = false,
): Promise<Uint8Array> {
  return renderCertificatePdf({ orientation, pages, assets, calibrationPage });
}

// ─── Registry ────────────────────────────────────────────────────────────

export interface CertificateRecord {
  id: string;
  certificate_number: string;
  student_name: string;
  class_name: string | null;
  competition_name: string;
  phase_title: string | null;
  season: string | null;
  score: number | null;
  rank: number | null;
  distinction: string;
  status: string;
  kind: string;
  photo_path: string | null;
  pdf_path: string | null;
  overlay_path: string | null;
  public_download_used_at: string | null;
  public_download_count: number;
  printed_at: string | null;
  issued_at: string | null;
  revoked_at: string | null;
  created_at: string;
  updated_at: string;
}

export const CERTIFICATE_COLUMNS = `
  id, certificate_number, student_name, class_name, competition_name, phase_title,
  season, score, rank, distinction, status, kind, photo_path, pdf_path, overlay_path,
  public_download_used_at, public_download_count, printed_at, issued_at, revoked_at,
  created_at, updated_at
`;

export async function assertOrgCertAccess(
  admin: SupabaseClient,
  organizationId: string,
  certificateId: string,
): Promise<Record<string, unknown> | null> {
  const { data } = await admin
    .from("certificates")
    .select("*")
    .eq("id", certificateId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  return (data as Record<string, unknown> | null) ?? null;
}

// ─── Public verification ─────────────────────────────────────────────────

export interface PublicVerifyResult {
  found: boolean;
  revoced?: boolean;
  number?: string;
  organization?: string;
  student_masked?: string;
  competition?: string;
  phase?: string | null;
  distinction?: string | null;
  score?: number | null;
  rank?: number | null;
  issued_at?: string | null;
  status?: string;
  download_used?: boolean;
  download_enabled?: boolean;
  /** Only populated when requested (super-admin download affordance). */
  organization_id?: string;
  /** Set for Super Admin viewers: repeated downloads allowed. */
  download_unlimited?: boolean;
}

/** Parent-facing verification: authenticity + download status, minimal PII. */
export async function verifyCertificatePublic(
  admin: SupabaseClient,
  normalizedNumber: string,
  opts?: { includeOrganizationId?: boolean },
): Promise<PublicVerifyResult> {
  const { data } = await admin
    .from("certificates")
    .select(
      "certificate_number, organization_id, student_name, competition_name, phase_title, distinction, score, rank, issued_at, status, public_download_used_at, pdf_path",
    )
    .eq("certificate_number", normalizedNumber)
    .maybeSingle();

  if (!data) return { found: false };

  const settings = await admin
    .from("certificate_settings")
    .select("public_download_enabled")
    .eq("organization_id", data.organization_id)
    .maybeSingle();

  const name = String(data.student_name ?? "");
  const masked = name
    ? name
        .split(/\s+/)
        .map((part, i) => (i === 0 || part.length <= 2 ? part : `${part[0]}${"•".repeat(Math.min(6, part.length - 1))}`))
        .join(" ")
    : "";

  return {
    found: true,
    number: data.certificate_number,
    student_masked: masked,
    competition: data.competition_name,
    phase: data.phase_title,
    distinction: data.distinction,
    score: data.score as number | null,
    rank: data.rank as number | null,
    issued_at: data.issued_at,
    status: data.status,
    download_used: !!data.public_download_used_at,
    download_enabled: Boolean((settings?.data as { public_download_enabled?: boolean } | null)?.public_download_enabled) && !!data.pdf_path && data.status !== "revoked",
    revoced: data.status === "revoked",
    ...(opts?.includeOrganizationId ? { organization_id: data.organization_id as string } : {}),
  };
}
