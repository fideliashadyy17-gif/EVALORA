/**
 * The only module that writes `report_templates`.
 *
 * The table shipped in Phase 2 with RLS and a permission key and nothing behind
 * them. Both consoles (platform and organization) come through here, so the
 * rules a saved report has to satisfy are stated once:
 *
 *  • **What is stored is what runs.** A definition is normalized against its
 *    family's whitelist before the write, and the normalized form is what lands
 *    in the jsonb column — so a saved template can never hold a column, filter
 *    or grouping the engine would refuse, and the console's preview of a saved
 *    template is the report it produces.
 *  • **A refusal keeps the draft.** Every outcome is structured
 *    (`{ ok, code, message, field? }`) rather than thrown, so the surface can
 *    render the reason next to the field that caused it.
 *  • **Scope is decided by the caller, never by the row.** An update re-reads
 *    the row and requires it to belong to the same scope; a tampered `id`
 *    answers `not_found` instead of quietly creating or overwriting a row in
 *    somebody else's scope.
 *  • **`is_shared` means different things on each side, and both are stated:**
 *    on a platform template it offers that definition to every organization as a
 *    read-only starting point; on an organization template it makes the report
 *    visible to every member of that tenant who can run reports, instead of only
 *    to the person who saved it.
 */
import {
  normalizeReportDefinition,
  reportFamily,
  type NormalizedReportDefinition,
  type ReportDefinitionInput,
} from "@/lib/reportFamilies";
import { createAdminClient } from "@/lib/supabase/server";

/** Either client: the platform console passes the service role, an organization console its own session (so RLS is a second boundary). */
export type ReportTemplateDb = ReturnType<typeof createAdminClient>;

/** `report_templates_name_ck`. */
export const REPORT_TEMPLATE_NAME_MIN = 2;
export const REPORT_TEMPLATE_NAME_MAX = 160;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ReportTemplateRow {
  id: string;
  /** null = a platform template, offered to every organization. */
  organization_id: string | null;
  name: string;
  report_key: string;
  definition: ReportDefinitionInput | null;
  is_shared: boolean;
  is_active: boolean;
  created_by: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export type ReportTemplateOutcome =
  | { ok: true; message: string; template?: ReportTemplateRow }
  | { ok: false; code: string; message: string; field?: string };

export interface SaveReportTemplateInput {
  db: ReportTemplateDb;
  actorId: string;
  /** The tenant this template belongs to, or null for a platform template. */
  organizationId: string | null;
  /** Which whitelist rules apply: an organization may not carry a tenant filter. */
  scopeKind: "organization" | "platform";
  /** Present = update that row; absent = create. */
  id?: string | null;
  name: string;
  reportKey: string;
  definition: ReportDefinitionInput | null;
  isShared?: boolean;
}

function rowFrom(record: Record<string, unknown> | null | undefined): ReportTemplateRow | null {
  if (!record || typeof record !== "object") return null;
  const row = record as Partial<ReportTemplateRow>;
  // A row this function cannot fully read is not a template: returning a
  // half-shaped one would list a blank name and a definition that cannot run.
  if (typeof row.id !== "string" || typeof row.report_key !== "string" || typeof row.name !== "string") return null;
  return {
    id: row.id,
    organization_id: typeof row.organization_id === "string" ? row.organization_id : null,
    name: typeof row.name === "string" ? row.name : "",
    report_key: row.report_key,
    definition: (row.definition ?? null) as ReportDefinitionInput | null,
    is_shared: row.is_shared === true,
    is_active: row.is_active !== false,
    created_by: typeof row.created_by === "string" ? row.created_by : null,
    created_at: typeof row.created_at === "string" ? row.created_at : null,
    updated_at: typeof row.updated_at === "string" ? row.updated_at : null,
  };
}

/**
 * Validate and write one template. Returns the stored row so the surface can
 * show what is now saved rather than what was posted.
 */
export async function saveReportTemplate(input: SaveReportTemplateInput): Promise<ReportTemplateOutcome> {
  const { db, actorId, organizationId, scopeKind } = input;

  if (!actorId) return { ok: false, code: "no_actor", message: "Your session could not be resolved, so nothing was saved." };
  if (scopeKind === "organization" && !UUID_RE.test(String(organizationId ?? ""))) {
    return { ok: false, code: "bad_scope", message: "A saved report belongs to one organization, and none was resolved from your session." };
  }
  if (scopeKind === "platform" && organizationId !== null && !UUID_RE.test(String(organizationId))) {
    return { ok: false, code: "bad_scope", message: "An organization id must be a real identifier." };
  }

  const name = String(input.name ?? "").trim().replace(/\s+/g, " ");
  if (name.length < REPORT_TEMPLATE_NAME_MIN || name.length > REPORT_TEMPLATE_NAME_MAX) {
    return {
      ok: false,
      code: "bad_name",
      message: `A name between ${REPORT_TEMPLATE_NAME_MIN} and ${REPORT_TEMPLATE_NAME_MAX} characters, so somebody else can tell two saved reports apart.`,
      field: "name",
    };
  }

  const family = reportFamily(input.reportKey);
  if (!family) {
    return { ok: false, code: "unknown_family", message: "That report family does not exist.", field: "report_key" };
  }

  const validation = normalizeReportDefinition(family, input.definition ?? {}, scopeKind);
  if (!validation.ok) return { ...validation, field: validation.field ?? undefined };
  const definition: NormalizedReportDefinition = validation.definition;

  const payload = {
    organization_id: organizationId,
    name,
    report_key: family.key,
    definition: definition as unknown as Record<string, unknown>,
    is_shared: input.isShared === true,
    updated_at: new Date().toISOString(),
  };

  const existingId = typeof input.id === "string" && UUID_RE.test(input.id) ? input.id : null;
  if (existingId) {
    // Re-read inside the same client so the row's own scope is checked, not
    // assumed: an id from another tenant answers not_found.
    const { data } = await db.from("report_templates").select("*").eq("id", existingId).maybeSingle();
    const existing = rowFrom(data as Record<string, unknown> | null);
    if (!existing) return { ok: false, code: "not_found", message: "That saved report no longer exists." };
    if ((existing.organization_id ?? null) !== (organizationId ?? null)) {
      return { ok: false, code: "scope_mismatch", message: "That saved report belongs to another scope, so it was not changed." };
    }
    // `.eq("organization_id", null)` matches nothing in PostgREST, so a platform
    // row is addressed with `.is()` — and either way the update carries the scope
    // it was just verified against, so a row cannot be moved between scopes here.
    const update = db.from("report_templates").update(payload).eq("id", existingId);
    if (organizationId === null) await update.is("organization_id", null);
    else await update.eq("organization_id", organizationId);
    return {
      ok: true,
      message: `“${name}” was updated.`,
      template: { ...existing, ...payload, definition } as unknown as ReportTemplateRow,
    };
  }

  const { data } = await db
    .from("report_templates")
    .insert({ ...payload, is_active: true, created_by: actorId })
    .select("*")
    .maybeSingle();
  const created = rowFrom(data as Record<string, unknown> | null);
  if (!created) {
    return { ok: false, code: "not_saved", message: "The report was accepted but could not be stored. Nothing was exported." };
  }
  return { ok: true, message: `“${created.name}” was saved.`, template: created };
}

/**
 * The templates a caller may see.
 *
 * An organization gets its own active templates — shared ones and its own
 * private ones — and never another tenant's. Platform templates are read
 * separately because row-level security on `report_templates` shows rows with a
 * null `organization_id` to Super Admins only, and a curated definition contains
 * no tenant data: it is a list of columns and filters, which is exactly what an
 * organization is being offered.
 */
export async function listReportTemplates(
  db: ReportTemplateDb,
  options: { organizationId: string; actorId: string; includeInactive?: boolean },
): Promise<ReportTemplateRow[]> {
  if (!UUID_RE.test(String(options.organizationId ?? ""))) return [];
  let query = db
    .from("report_templates")
    .select("*")
    .eq("organization_id", options.organizationId)
    .order("updated_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (!options.includeInactive) query = query.eq("is_active", true);
  const { data } = await query;
  const rows = ((data ?? []) as unknown as Record<string, unknown>[]).map(rowFrom).filter((r): r is ReportTemplateRow => r !== null);
  // A private template is the saver's own; a shared one belongs to the tenant.
  return rows.filter((row) => row.is_shared || row.created_by === options.actorId);
}

/**
 * Platform-curated templates.
 *
 * `includeUnshared` separates the two audiences for the same rows. An
 * organization is offered only what EVALORA has actually offered — `is_shared`
 * and not paused — because an unshared row is a draft in progress. The platform
 * console passes true: a curator who cannot see their own drafts would save a
 * second copy of one instead of finishing it, and a draft that is invisible to
 * its author is a draft that gets lost.
 */
export async function listPlatformReportTemplates(
  db: ReportTemplateDb,
  options: { includeInactive?: boolean; includeUnshared?: boolean } = {},
): Promise<ReportTemplateRow[]> {
  let query = db
    .from("report_templates")
    .select("*")
    .is("organization_id", null)
    .order("updated_at", { ascending: false, nullsFirst: false })
    .limit(200);
  if (!options.includeUnshared) query = query.eq("is_shared", true);
  if (!options.includeInactive) query = query.eq("is_active", true);
  const { data } = await query;
  return ((data ?? []) as unknown as Record<string, unknown>[]).map(rowFrom).filter((r): r is ReportTemplateRow => r !== null);
}

/** One template, only if it belongs to the scope asking for it. */
export async function getReportTemplate(
  db: ReportTemplateDb,
  options: { id: string; organizationId: string | null },
): Promise<ReportTemplateRow | null> {
  if (!UUID_RE.test(String(options.id ?? ""))) return null;
  let query = db.from("report_templates").select("*").eq("id", options.id);
  query = options.organizationId === null ? query.is("organization_id", null) : query.eq("organization_id", options.organizationId);
  const { data } = await query.maybeSingle();
  return rowFrom(data as Record<string, unknown> | null);
}

/**
 * Offer a platform template to every tenant, or withdraw it. Pausing is the
 * reversible move and is why the column exists: a definition every organization
 * may have copied should stop being offered without being deleted out from under
 * the copies.
 */
export async function setReportTemplateActive(
  db: ReportTemplateDb,
  options: { id: string; organizationId: string | null; isActive: boolean },
): Promise<ReportTemplateOutcome> {
  const existing = await getReportTemplate(db, { id: options.id, organizationId: options.organizationId });
  if (!existing) return { ok: false, code: "not_found", message: "That saved report no longer exists." };
  const payload = { is_active: options.isActive, updated_at: new Date().toISOString() };
  if (options.organizationId === null) await db.from("report_templates").update(payload).eq("id", existing.id).is("organization_id", null);
  else await db.from("report_templates").update(payload).eq("id", existing.id).eq("organization_id", options.organizationId);
  return {
    ok: true,
    message: options.isActive
      ? `“${existing.name}” is offered again.`
      : `“${existing.name}” is no longer offered. Copies already saved by an organization are untouched.`,
    template: { ...existing, is_active: options.isActive },
  };
}

/** Remove a saved report. Irreversible, which is why the surfaces gate it on an explicit confirmation. */
export async function deleteReportTemplate(
  db: ReportTemplateDb,
  options: { id: string; organizationId: string | null },
): Promise<ReportTemplateOutcome> {
  const existing = await getReportTemplate(db, { id: options.id, organizationId: options.organizationId });
  if (!existing) return { ok: false, code: "not_found", message: "That saved report no longer exists." };
  if (options.organizationId === null) await db.from("report_templates").delete().eq("id", existing.id).is("organization_id", null);
  else await db.from("report_templates").delete().eq("id", existing.id).eq("organization_id", options.organizationId);
  return { ok: true, message: `“${existing.name}” was deleted.` };
}

/**
 * Re-validate a stored definition against the registry as it is NOW. A family
 * can lose a column in a later release; this is what turns that into a named
 * reason on the page instead of a report that silently changed meaning.
 */
export function storedDefinitionState(
  row: ReportTemplateRow,
  scopeKind: "organization" | "platform",
): { ok: true; definition: NormalizedReportDefinition } | { ok: false; code: string; message: string } {
  const family = reportFamily(row.report_key);
  if (!family) return { ok: false, code: "unknown_family", message: `The ${row.report_key} report family no longer exists.` };
  const validation = normalizeReportDefinition(family, row.definition ?? {}, scopeKind);
  if (!validation.ok) return { ok: false, code: validation.code, message: validation.message };
  return { ok: true, definition: validation.definition };
}
