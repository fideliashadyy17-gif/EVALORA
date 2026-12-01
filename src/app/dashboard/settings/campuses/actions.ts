"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities } from "@/lib/capabilities";
import { requireModule } from "@/lib/capabilities";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { validateCampus } from "@/lib/campuses";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

/**
 * Campus administration.
 *
 * Every action re-establishes the actor's right to administer this organization
 * and then pins the write to `organization_id = org.id`. Nothing here accepts an
 * organization id from the request: a campus cannot be created in, moved to, or
 * renamed inside another tenant through this surface.
 */
async function authorize() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_settings", "/dashboard/settings?e=module");
  if (!(await canOperate(ctx, org.id, "organizations.edit", "org_settings"))) {
    redirect("/dashboard/settings/campuses?e=forbidden");
  }
  return { ctx, org };
}

export async function createCampus(formData: FormData) {
  const { ctx, org } = await authorize();
  const parsed = validateCampus({
    name: formData.get("name"),
    code: formData.get("code"),
    city: formData.get("city"),
    address: formData.get("address"),
  });
  if (!parsed.ok) redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(parsed.error)}`);

  const admin = createAdminClient();
  const { error } = await admin.from("campuses").insert({
    organization_id: org.id,
    ...parsed.value,
    created_by: ctx.profile.id,
  });
  if (error) {
    // A duplicate name is a fact the user can fix; it is reported, not thrown.
    const message = error.code === "23505" ? "A campus with that name already exists." : error.message;
    redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(message)}`);
  }
  revalidatePath("/dashboard/settings/campuses");
  redirect("/dashboard/settings/campuses?saved=created");
}

export async function updateCampus(formData: FormData) {
  const { org } = await authorize();
  const id = String(formData.get("id") ?? "");
  const parsed = validateCampus({
    name: formData.get("name"),
    code: formData.get("code"),
    city: formData.get("city"),
    address: formData.get("address"),
  });
  if (!parsed.ok) redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(parsed.error)}`);

  const admin = createAdminClient();
  const { error } = await admin
    .from("campuses")
    .update(parsed.value)
    .eq("id", id)
    .eq("organization_id", org.id); // the tenant pin, on the write itself
  if (error) redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(error.message)}`);
  revalidatePath("/dashboard/settings/campuses");
  redirect("/dashboard/settings/campuses?saved=updated");
}

export async function setCampusStatus(formData: FormData) {
  const { org } = await authorize();
  const id = String(formData.get("id") ?? "");
  const status = formData.get("status") === "archived" ? "archived" : "active";
  const admin = createAdminClient();
  // Archiving never deletes: the classes and registers that sat on this campus
  // are history and must stay readable.
  await admin
    .from("campuses")
    .update({ status, is_primary: status === "archived" ? false : undefined })
    .eq("id", id)
    .eq("organization_id", org.id);
  revalidatePath("/dashboard/settings/campuses");
  redirect("/dashboard/settings/campuses?saved=status");
}

export async function setPrimaryCampus(formData: FormData) {
  const { org } = await authorize();
  const id = String(formData.get("id") ?? "");
  const admin = createAdminClient();
  // Two steps, in this order, because the partial unique index allows only one
  // active primary per organization: clear the old one, then set the new one.
  const { error: clearError } = await admin
    .from("campuses")
    .update({ is_primary: false })
    .eq("organization_id", org.id)
    .eq("is_primary", true);
  if (clearError) redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(clearError.message)}`);
  const { error } = await admin
    .from("campuses")
    .update({ is_primary: true, status: "active" })
    .eq("id", id)
    .eq("organization_id", org.id);
  if (error) redirect(`/dashboard/settings/campuses?e=${encodeURIComponent(error.message)}`);
  revalidatePath("/dashboard/settings/campuses");
  redirect("/dashboard/settings/campuses?saved=primary");
}
