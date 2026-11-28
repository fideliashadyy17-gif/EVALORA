"use server";

/**
 * Saved report actions — platform console.
 *
 * Same store, same rules, one difference that matters: rows written here have a
 * null `organization_id`, which makes them platform-curated definitions offered to
 * every tenant as a read-only starting point. Row-level security on
 * `report_templates` allows a Super Admin to write them and allows nobody else to,
 * so an organization console structurally cannot create one — it can copy one.
 *
 * Authorization is two-layered on purpose. `requireSuperAdmin()` proves who is
 * acting; `canOperate(ctx, null, "reports.templates.manage")` asks the permission
 * catalog, so a Super Admin explicitly denied that permission in RBAC & User Role
 * Management is denied here too. Note that `reports.templates.manage` is granted to
 * no role in the shipped seed and cannot be granted to `school_founder` —
 * `access_founder_permission_allowed` admits only `*.view|analytics|monitor` keys
 * outside the identity namespaces — so this console stays a Super Admin surface by
 * design rather than by omission.
 */
import { audit, requireSuperAdmin } from "@/lib/admin";
import type { ReportTemplateActionResult } from "@/components/reports/ReportTemplateWorkspace";
import { canOperate } from "@/lib/operationalAccess";
import { reportFamily } from "@/lib/reportFamilies";
import { definitionFromParams, paramGetterFromFormData } from "@/lib/reportQuery";
import {
  deleteReportTemplate,
  saveReportTemplate,
  setReportTemplateActive,
} from "@/lib/reportTemplateStore";
import { createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";

const PATH = "/admin/control-center/reports";
const PERMISSION = "reports.templates.manage";
const DENIED = "You do not have permission to curate platform report templates.";

type Session = Awaited<ReturnType<typeof requireSuperAdmin>>;

async function authorize(): Promise<Session | null> {
  const ctx = await requireSuperAdmin();
  if (!(await canOperate(ctx, null, PERMISSION))) return null;
  return ctx;
}

export async function saveReport(formData: FormData): Promise<ReportTemplateActionResult> {
  const ctx = await authorize();
  if (!ctx) return { ok: false, error: DENIED, code: "denied" };

  const get = paramGetterFromFormData(formData);
  const family = reportFamily(get("report"));
  if (!family) return { ok: false, error: "That report family does not exist.", code: "unknown_family", field: "report" };

  const db = await createClient();
  const result = await saveReportTemplate({
    db,
    actorId: ctx.user.id,
    organizationId: null,
    scopeKind: "platform",
    id: String(get("template") ?? "") || null,
    name: String(get("name") ?? "") || family.label,
    reportKey: family.key,
    definition: definitionFromParams(family, get),
    // A platform row that is not shared is invisible to every organization, which
    // is a legitimate draft state — so the checkbox is honoured, not defaulted on.
    isShared: formData.get("shared") === "on",
  });
  if (!result.ok) return { ok: false, error: result.message, code: result.code, field: result.field };

  await audit(ctx, "report_template.save", "report_templates", result.template?.id ?? family.key, null, {
    report_key: family.key,
    scope: "platform",
    offered: result.template?.is_shared ?? false,
    columns: Array.isArray(result.template?.definition?.fields) ? result.template?.definition?.fields.length : null,
  });
  revalidatePath(PATH);
  revalidatePath("/dashboard/settings/reports", "layout");

  return {
    ok: true,
    message: `${result.message}${
      result.template?.is_shared
        ? " It is now offered to every organization as a read-only starting point; their own saved copies are untouched."
        : " It is not offered to organizations until you tick “Offer to every organization”."
    }`,
  };
}

export async function toggleReportOffer(formData: FormData): Promise<ReportTemplateActionResult> {
  const ctx = await authorize();
  if (!ctx) return { ok: false, error: DENIED, code: "denied" };

  const id = String(formData.get("template") ?? "");
  const isActive = String(formData.get("active") ?? "") === "on";
  const db = await createClient();
  const result = await setReportTemplateActive(db, { id, organizationId: null, isActive });
  if (!result.ok) return { ok: false, error: result.message, code: result.code };

  await audit(ctx, "report_template.pause", "report_templates", id, null, { scope: "platform", is_active: isActive });
  revalidatePath(PATH);
  revalidatePath("/dashboard/settings/reports", "layout");
  return { ok: true, message: result.message };
}

export async function deleteReport(formData: FormData): Promise<ReportTemplateActionResult> {
  const ctx = await authorize();
  if (!ctx) return { ok: false, error: DENIED, code: "denied" };
  if (formData.get("confirm") !== "on") {
    return { ok: false, error: "Deleting a platform report is irreversible, so it needs the confirmation box ticked.", code: "unconfirmed" };
  }

  const id = String(formData.get("template") ?? "");
  const db = await createClient();
  const result = await deleteReportTemplate(db, { id, organizationId: null });
  if (!result.ok) return { ok: false, error: result.message, code: result.code };

  await audit(ctx, "report_template.delete", "report_templates", id, null, { scope: "platform" });
  revalidatePath(PATH);
  revalidatePath("/dashboard/settings/reports", "layout");
  return { ok: true, message: result.message };
}
