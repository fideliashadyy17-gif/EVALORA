"use server";

import { audit, FLASH_COOKIE, fstr, requireSuperAdmin } from "@/lib/admin";
import { sendNotification } from "@/lib/notificationDelivery";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";

const MEMBER_ROLES = ["owner", "admin", "teacher", "organizer", "supervisor", "corrector", "participant", "candidate", "parent", "student"];

/** One-time, httpOnly flash (e.g. a generated temporary password shown once). */
async function setFlash(message: string) {
  const store = await cookies();
  store.set(FLASH_COOKIE, encodeURIComponent(message), {
    httpOnly: true, sameSite: "lax", path: "/admin", maxAge: 120,
  });
}

export async function createUserAccount(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const email = fstr(formData, "email", 200)?.toLowerCase();
  const fullName = fstr(formData, "full_name", 160);
  const mode = String(formData.get("mode") ?? "invite");
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) redirect("/admin/users/new?e=email");

  const { data: existing } = await admin.from("profiles").select("id").eq("email", email!).maybeSingle();
  if (existing) redirect(`/admin/users/${existing.id}?e=exists`);

  let userId: string | null = null;
  let tempPassword: string | null = null;
  if (mode === "password") {
    tempPassword = `Ev!${crypto.randomUUID().replace(/-/g, "").slice(0, 14)}a9`;
    const { data, error } = await admin.auth.admin.createUser({
      email: email!, password: tempPassword, email_confirm: true,
      user_metadata: { full_name: fullName ?? "" },
    });
    if (error || !data?.user) redirect("/admin/users/new?e=failed");
    userId = data!.user.id;
  } else {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email!, {
      data: { full_name: fullName ?? "" },
    });
    if (error || !data?.user) redirect("/admin/users/new?e=failed");
    userId = data!.user.id;
  }

  // Optional organization membership on creation.
  const orgId = fstr(formData, "organization_id", 60);
  const roleRaw = String(formData.get("role") ?? "teacher");
  if (orgId) {
    const role = MEMBER_ROLES.includes(roleRaw) ? roleRaw : "teacher";
    await admin.from("organization_members").upsert(
      { organization_id: orgId, user_id: userId, role, status: "active" },
      { onConflict: "organization_id,user_id" },
    );
    await sendNotification(admin, {
      event: "account_created",
      organizationId: orgId,
      userIds: userId ? [userId] : [],
      values: { member_role: role },
    });
  }

  await audit(ctx, "user.created", "profiles", userId!, orgId ?? null, { email, mode });
  if (tempPassword) {
    await setFlash(
      `Temporary password for ${email}: ${tempPassword} — share it privately; the user should change it in Settings after first sign-in. This is shown once.`,
    );
  }
  revalidatePath("/admin/users");
  redirect(`/admin/users/${userId}?ok=created`);
}

export async function updateUserAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const id = String(formData.get("id"));
  await admin.from("profiles").update({ full_name: fstr(formData, "full_name", 160) }).eq("id", id);
  await audit(ctx, "user.updated", "profiles", id);
  revalidatePath(`/admin/users/${id}`);
  redirect(`/admin/users/${id}?ok=saved`);
}

export async function sendPasswordResetAdmin(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const id = String(formData.get("id"));
  const back = String(formData.get("back") ?? `/admin/users/${id}`);
  const { data: profile } = await admin.from("profiles").select("email").eq("id", id).maybeSingle();
  if (!profile) redirect(back);
  const { error } = await admin.auth.resetPasswordForEmail(profile!.email);
  await audit(ctx, "user.password_reset_sent", "profiles", id, null, { delivered: !error });
  redirect(`${back}${back.includes("?") ? "&" : "?"}${error ? "e=reset_failed" : "ok=reset_sent"}`);
}

export async function setSuperAdminRole(formData: FormData) {
  const ctx = await requireSuperAdmin();
  // Only the Primary Super Admin may create or remove administrators.
  if (!ctx.profile.is_primary) redirect("/admin/users?e=primary_only");
  const admin = createAdminClient();
  const id = String(formData.get("id"));
  const grant = String(formData.get("grant")) === "1";
  if (formData.get("confirm") !== "on") redirect(`/admin/users/${id}?e=confirm`);

  const { data: target } = await admin
    .from("profiles")
    .select("id, email, platform_role, is_primary")
    .eq("id", id)
    .maybeSingle();
  if (!target) redirect("/admin/users");
  if (target!.is_primary) redirect(`/admin/users/${id}?e=primary_protected`);
  if (id === ctx.user.id) redirect(`/admin/users/${id}?e=self`);

  await admin.from("profiles").update({ platform_role: grant ? "super_admin" : "user" }).eq("id", id);
  // A platform-security message: only the platform default template applies,
  // and only the platform's own in-app switch can suppress it. No tenant's
  // configuration is involved in telling someone their access changed.
  await sendNotification(admin, {
    event: grant ? "super_admin_granted" : "super_admin_revoked",
    userIds: [id],
  });
  await audit(ctx, grant ? "user.super_admin_granted" : "user.super_admin_revoked", "profiles", id, null, { email: target!.email });
  revalidatePath(`/admin/users/${id}`);
  redirect(`/admin/users/${id}?ok=${grant ? "admin_granted" : "admin_revoked"}`);
}

/**
 * Audited administrative MFA recovery for a user who lost BOTH their device
 * and all 10 recovery codes.
 *
 * `requireSuperAdmin()` already enforces that the ACTOR holds AAL2 + verified
 * TOTP. The SQL RPC additionally enforces: documented reason (>=10 chars),
 * Primary Super Admin protection, and Primary-only reset of another platform
 * administrator. On success it deletes the user's factors and recovery codes,
 * forfeits any grace window, revokes every session/refresh token, writes a
 * `critical` audit row and notifies the recovered account.
 */
export async function resetUserMfa(formData: FormData) {
  await requireSuperAdmin();
  const id = String(formData.get("id") ?? "");
  const reason = fstr(formData, "reason", 500) ?? "";
  const back = `/admin/users/${id}`;
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/users");
  // ConfirmField serialises value="yes"; native checkboxes default to "on".
  // An unchecked box is simply absent from FormData — test presence.
  const confirmed = formData.get("confirm");
  if (confirmed !== "yes" && confirmed !== "on") redirect(`${back}?e=mfa_confirm`);
  if (reason.trim().length < 10) redirect(`${back}?e=mfa_reason`);

  // Call through the ACTOR's JWT (not the service role): the RPC checks
  // auth.uid(), auth.jwt()->>'aal' and is_super_admin() itself.
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("security_admin_reset_mfa", { p_target: id, p_reason: reason });
  if (error || !(data as { reset?: boolean } | null)?.reset) {
    const msg = error?.message ?? "";
    const code = /Primary Super Admin/.test(msg)
      ? "mfa_primary"
      : /aal2_required/.test(msg)
        ? "mfa_aal2"
        : /Only the Primary/.test(msg)
          ? "primary_only"
          : "mfa_reset_failed";
    redirect(`${back}?e=${code}`);
  }
  revalidatePath(back);
  redirect(`${back}?ok=mfa_reset`);
}

export async function userMembershipOp(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const userId = String(formData.get("user_id"));
  const op = String(formData.get("op"));

  if (op === "add") {
    const orgId = fstr(formData, "organization_id", 60);
    const roleRaw = String(formData.get("role") ?? "teacher");
    const role = MEMBER_ROLES.includes(roleRaw) && roleRaw !== "owner" ? roleRaw : "teacher";
    if (!orgId) redirect(`/admin/users/${userId}?e=org`);
    await admin.from("organization_members").upsert(
      { organization_id: orgId, user_id: userId, role, status: "active" },
      { onConflict: "organization_id,user_id" },
    );
    await audit(ctx, "user.membership_added", "organization_members", userId, orgId, { role });
  } else if (op === "role") {
    const memberId = String(formData.get("member_id"));
    const roleRaw = String(formData.get("role") ?? "");
    if (!MEMBER_ROLES.includes(roleRaw) || roleRaw === "owner") redirect(`/admin/users/${userId}?e=role`);
    await admin.from("organization_members").update({ role: roleRaw }).eq("id", memberId).eq("user_id", userId).neq("role", "owner");
    await audit(ctx, "user.membership_role_changed", "organization_members", memberId, null, { role: roleRaw });
  } else if (op === "remove") {
    const memberId = String(formData.get("member_id"));
    await admin.from("organization_members").delete().eq("id", memberId).eq("user_id", userId).neq("role", "owner");
    await audit(ctx, "user.membership_removed", "organization_members", memberId);
  }
  revalidatePath(`/admin/users/${userId}`);
  redirect(`/admin/users/${userId}?ok=membership_updated`);
}

export async function deleteUserAccount(formData: FormData) {
  const ctx = await requireSuperAdmin();
  const admin = createAdminClient();
  const id = String(formData.get("id"));
  if (formData.get("confirm") !== "on") redirect(`/admin/users/${id}?e=confirm`);
  const { data: target } = await admin
    .from("profiles")
    .select("email, platform_role, is_primary")
    .eq("id", id)
    .maybeSingle();
  if (!target) redirect("/admin/users");
  if (target!.is_primary || id === ctx.user.id) redirect(`/admin/users/${id}?e=primary_protected`);
  if (target!.platform_role === "super_admin" && !ctx.profile.is_primary) redirect(`/admin/users/${id}?e=primary_only`);

  await audit(ctx, "user.deleted", "profiles", id, null, { email: target!.email });
  const { error } = await admin.auth.admin.deleteUser(id);
  if (error) redirect(`/admin/users/${id}?e=delete_failed`);
  revalidatePath("/admin/users");
  redirect("/admin/users?ok=user_deleted");
}

/** Clear the one-time flash after it has been displayed (client-called). */
export async function clearFlash() {
  await requireSuperAdmin();
  const store = await cookies();
  store.delete(FLASH_COOKIE);
}
