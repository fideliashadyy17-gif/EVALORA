"use server";

/**
 * Saved report actions — organization console.
 *
 * Thin adapters over the shared store in `src/lib/reportTemplateStore.ts`: they
 * authorize, they audit, and they convert a structured outcome into the shape the
 * workspace renders. Every validation rule — the family whitelist, the name
 * limits, the scope a definition may carry — lives in the store, so this console
 * and the platform one cannot drift apart about what a saved report is allowed to
 * be.
 *
 * The scope is derived from the caller's own membership, never from a form field:
 * `activeOrg(ctx)` decides which organization's rows are written, so a posted
 * `organization_id` or a tampered `f_organization` filter is either ignored or
 * refused with `scope_filter_forbidden`. The write then goes through the caller's
 * session client, where row-level security on `report_templates` requires
 * `is_org_member` to read and `can_create_content` to write — a second boundary,
 * not the only one.
 */
import { audit } from "@/lib/admin";
import { activeOrg, requireUser } from "@/lib/auth";
import type { ReportTemplateActionResult } from "@/components/reports/ReportTemplateWorkspace";
import { canOperate } from "@/lib/operationalAccess";
import { reportFamily } from "@/lib/reportFamilies";
import { definitionFromParams, paramGetterFromFormData } from "@/lib/reportQuery";
import { deleteReportTemplate, saveReportTemplate } from "@/lib/reportTemplateStore";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

const PATH = "/dashboard/settings/reports";
const DENIED = "You do not have permission to save reports for your organization.";

type Session = Awaited<ReturnType<typeof requireUser>>;

async function authorize(): Promise<{ ctx: Session; organizationId: string } | null> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return null;
  // The same operative permission and module this page is gated on, so a plan
  // without `org_settings` cannot reach these actions even by posting to them.
  if (!(await canOperate(ctx, org.id, "organizations.edit", "org_settings"))) return null;
  return { ctx, organizationId: org.id };
}

export async function saveReport(formData: FormData): Promise<ReportTemplateActionResult> {
  const auth = await authorize();
  if (!auth) return { ok: false, error: DENIED, code: "denied" };

  const get = paramGetterFromFormData(formData);
  const family = reportFamily(get("report"));
  if (!family) return { ok: false, error: "That report family does not exist.", code: "unknown_family", field: "report" };

  const db = await createClient();
  const result = await saveReportTemplate({
    db,
    actorId: auth.ctx.user.id,
    organizationId: auth.organizationId,
    scopeKind: "organization",
    id: String(get("template") ?? "") || null,
    name: String(get("name") ?? "") || family.label,
    reportKey: family.key,
    definition: definitionFromParams(family, get),
    isShared: formData.get("shared") === "on",
  });
  if (!result.ok) return { ok: false, error: result.message, code: result.code, field: result.field };

  // The audit record names the family and the shape of what was stored, not the
  // rows it produces: a definition is metadata, and the run itself is audited by
  // the export controls on the reports page.
  await audit(auth.ctx, "report_template.save", "report_templates", result.template?.id ?? family.key, auth.organizationId, {
    report_key: family.key,
    scope: "organization",
    shared: result.template?.is_shared ?? false,
    columns: Array.isArray(result.template?.definition?.fields) ? result.template?.definition?.fields.length : null,
    grouped: Array.isArray(result.template?.definition?.groupBy) ? result.template?.definition.groupBy : [],
  });
  revalidatePath(PATH);

  return {
    ok: true,
    message: `${result.message} It runs again each time on the rows your organization may read, so it stays current as new attempts arrive.`,
  };
}

export async function deleteReport(formData: FormData): Promise<ReportTemplateActionResult> {
  const auth = await authorize();
  if (!auth) return { ok: false, error: DENIED, code: "denied" };
  if (formData.get("confirm") !== "on") {
    return { ok: false, error: "Deleting a saved report is irreversible, so it needs the confirmation box ticked.", code: "unconfirmed" };
  }

  const id = String(formData.get("template") ?? "");
  const db = await createClient();
  const result = await deleteReportTemplate(db, { id, organizationId: auth.organizationId });
  if (!result.ok) return { ok: false, error: result.message, code: result.code };

  await audit(auth.ctx, "report_template.delete", "report_templates", id, auth.organizationId, { scope: "organization" });
  revalidatePath(PATH);
  return { ok: true, message: result.message };
}
