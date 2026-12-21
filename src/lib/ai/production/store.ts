/**
 * EVALORA AI CORE — deliverable storage (the "deliver" foundation).
 *
 * Produced files live in the private `ai-documents` bucket under the owning
 * organization's folder; one `ai_deliverables` row per artifact carries the
 * metadata the conversation presents and the download route checks. Nothing
 * here streams to a caller — `api/ai/deliverables/[id]` performs the
 * server-side authorization (session → active organization → row's tenant)
 * before any byte leaves the platform.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import type { DocumentFormat } from "./validate";

export const DELIVERABLE_BUCKET = "ai-documents";

export interface SavedDeliverable {
  id: string;
  title: string;
  filename: string;
  path: string;
  bytes: number;
  pages: number;
  format: DocumentFormat;
}

export interface DeliverableRow extends SavedDeliverable {
  organization_id: string;
  user_id: string;
  tool: string;
}

/** The stored object's MIME type, as the download route serves it. */
export function contentTypeFor(format: DocumentFormat | null | undefined): string {
  if (format === "docx") return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (format === "xlsx") return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  if (format === "pptx") return "application/vnd.openxmlformats-officedocument.presentationml.presentation";
  return "application/pdf";
}

/** URL-safe, font-safe filename derived from the document title and format. */
export function deliverableFilename(title: string, format: DocumentFormat = "pdf"): string {
  const slug = title
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  return `${slug || "document"}.${format}`;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Store a validated PDF and its metadata row. The row is written only after
 * the object upload succeeded; if the row fails, the object is removed again
 * so the bucket never holds files the platform cannot account for.
 */
export async function saveDeliverable(
  admin: SupabaseClient,
  input: {
    organizationId: string;
    userId: string;
    tool: string;
    title: string;
    bytes: Uint8Array;
    pages: number;
    format: DocumentFormat;
  },
): Promise<SavedDeliverable> {
  const filename = deliverableFilename(input.title, input.format);
  const day = new Date().toISOString().slice(0, 10);
  const path = `${input.organizationId}/${day}/${crypto.randomUUID()}-${filename}`;

  const upload = await admin.storage.from(DELIVERABLE_BUCKET).upload(path, input.bytes, {
    contentType: contentTypeFor(input.format),
    upsert: false,
  });
  if (upload.error) {
    throw new Error(`the file store refused the document (${upload.error.message})`);
  }

  const insert = await admin
    .from("ai_deliverables")
    .insert({
      organization_id: input.organizationId,
      user_id: input.userId,
      tool: input.tool,
      title: input.title,
      filename,
      path,
      bytes: input.bytes.length,
      pages: input.pages,
      format: input.format,
    })
    .select("id")
    .single();

  if (insert.error || !insert.data) {
    // Account for every object: a row that cannot be written means the file
    // must not linger unlisted in the bucket.
    await admin.storage.from(DELIVERABLE_BUCKET).remove([path]).catch(() => undefined);
    throw new Error(`the deliverable record could not be saved (${insert.error?.message ?? "no id"})`);
  }

  return {
    id: String(insert.data.id),
    title: input.title,
    filename,
    path,
    bytes: input.bytes.length,
    pages: input.pages,
    format: input.format,
  };
}

/**
 * Server-side authorization for one download: the viewer must be a member of
 * the row's organization (or the platform super admin). Returns the row only
 * when the caller may have the file — never the bytes on mismatch.
 */
export async function loadDeliverableForDownload(
  admin: SupabaseClient,
  id: string,
  viewer: { userId: string; activeOrgId: string | null; isSuperAdmin: boolean },
): Promise<DeliverableRow | null> {
  if (!UUID.test(id)) return null;
  const { data, error } = await admin
    .from("ai_deliverables")
    .select("id, organization_id, user_id, tool, title, filename, path, bytes, pages, format")
    .eq("id", id)
    .maybeSingle();
  if (error || !data) return null;
  const orgOk = Boolean(viewer.activeOrgId) && data.organization_id === viewer.activeOrgId;
  if (!orgOk && !viewer.isSuperAdmin) return null;
  return data as DeliverableRow;
}

/** Read the stored object back for streaming. */
export async function readDeliverableBytes(
  admin: SupabaseClient,
  row: DeliverableRow,
): Promise<Uint8Array | null> {
  const { data, error } = await admin.storage.from(DELIVERABLE_BUCKET).download(row.path);
  if (error || !data) return null;
  return new Uint8Array(await data.arrayBuffer());
}
