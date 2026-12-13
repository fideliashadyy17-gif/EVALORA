import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { SettingsSubNav } from "@/components/dashboard/InternalNav";
import { Button, Card, Field, Input, Select } from "@/components/ui";
import { LogoUpload } from "@/components/LogoUpload";
import { activeOrg, requireUser, requireUserForSecuritySettings } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { ssoProviderStatus } from "@/lib/sso";
import { tenantPortalLabel, tenantPortalUrl } from "@/lib/tenant";
import type { Metadata } from "next";
import Link from "next/link";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const LOGO_TYPES = ["image/png", "image/jpeg", "image/webp"];
const LOGO_MAX_BYTES = 2 * 1024 * 1024;

async function updateOrgLogo(formData: FormData) {
  "use server";
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "organizations.edit", "org_settings"))) redirect("/dashboard/settings");
  const admin = createAdminClient();
  // Org-settings module gates org writes server-side, not just the page.
  const { entitlement: logoEnt } = await getCapabilities(admin, ctx, org.id);
  requireModule(logoEnt, "org_settings", "/dashboard/settings?e=module");
  const { data: current } = await admin.from("organizations").select("logo_url").eq("id", org.id).maybeSingle();
  const oldUrl = (current?.logo_url as string | null) ?? null;

  if (formData.get("remove_logo") === "on") {
    await admin.from("organizations").update({ logo_url: null }).eq("id", org.id);
    if (oldUrl) {
      const path = oldUrl.split("/org-logos/")[1]?.split("?")[0];
      if (path) await admin.storage.from("org-logos").remove([decodeURIComponent(path)]);
    }
    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard");
    redirect("/dashboard/settings?saved=logo");
  }

  const file = formData.get("logo") as File | null;
  if (!file || file.size === 0) redirect("/dashboard/settings?e=logo");
  if (!LOGO_TYPES.includes(file.type) || file.size > LOGO_MAX_BYTES) redirect("/dashboard/settings?e=logo");
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "") || "png";
  if (!["png", "jpg", "jpeg", "webp"].includes(ext)) redirect("/dashboard/settings?e=logo");
  const path = `${org.id}/logo-${Date.now()}.${ext}`;
  const { error: uploadError } = await admin.storage.from("org-logos").upload(path, file, { upsert: true });
  if (uploadError) redirect("/dashboard/settings?e=logo");
  const publicUrl = admin.storage.from("org-logos").getPublicUrl(path).data.publicUrl;
  const versioned = `${publicUrl}?v=${Date.now()}`;
  const { error: updateError } = await admin.from("organizations").update({ logo_url: versioned }).eq("id", org.id);
  if (updateError) redirect("/dashboard/settings?e=logo");
  if (oldUrl) {
    const oldPath = oldUrl.split("/org-logos/")[1]?.split("?")[0];
    if (oldPath && decodeURIComponent(oldPath) !== path) await admin.storage.from("org-logos").remove([decodeURIComponent(oldPath)]);
  }
  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
  redirect("/dashboard/settings?saved=logo");
}

export const metadata: Metadata = { title: "Settings" };

async function updateProfile(formData: FormData) {
  "use server";
  const ctx = await requireUser();
  const supabase = await createClient();
  await supabase.from("profiles").update({ full_name: String(formData.get("full_name") ?? "").slice(0, 120) }).eq("id", ctx.user.id);
  revalidatePath("/dashboard/settings");
  redirect("/dashboard/settings?saved=profile");
}

async function updateOrg(formData: FormData) {
  "use server";
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org || !(await canOperate(ctx, org.id, "organizations.edit", "org_settings"))) redirect("/dashboard/settings");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const type = String(formData.get("type") ?? "school");
  if (!name) redirect("/dashboard/settings");
  const supabase = await createClient();
  const { entitlement: orgEnt } = await getCapabilities(supabase, ctx, org.id);
  requireModule(orgEnt, "org_settings", "/dashboard/settings?e=module");
  await supabase.from("organizations").update({ name, type }).eq("id", org.id);
  revalidatePath("/dashboard/settings");
  redirect("/dashboard/settings?saved=org");
}

async function changePassword(formData: FormData) {
  "use server";
  // Account-security operation: stays reachable while a privileged account is
  // gated for TOTP enrolment, so the user can never be locked out of recovery.
  await requireUserForSecuritySettings();
  const password = String(formData.get("password") ?? "");
  if (password.length < 8) redirect("/dashboard/settings?e=password");
  const supabase = await createClient();
  const { error } = await supabase.auth.updateUser({ password });
  if (error) redirect("/dashboard/settings?e=password");
  redirect("/dashboard/settings?saved=password");
}

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ saved?: string; e?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  const sp = await searchParams;
  if (org.role === "school_founder") redirect("/dashboard?e=forbidden");
  const isManager = await canOperate(ctx, org.id, "organizations.edit", "org_settings");
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_settings", "/dashboard?e=module");
  const { data: orgFull } = await supabase.from("organizations").select("*").eq("id", org.id).single();
  const ssoProviders = ssoProviderStatus();
  const anySsoEnabled = ssoProviders.some((provider) => provider.enabled);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Administration · Workspace"
        title="Settings"
        description="Manage institutional branding, organization profile, personal security, and single sign-on preferences."
        actions={
          isManager ? (
            <div className="flex flex-wrap gap-2">
              <Link
                href="/dashboard/settings/proctoring"
                className="rounded-xl border border-evergreen-900/20 bg-white px-3 py-1.5 text-xs font-semibold text-evergreen-900 transition hover:bg-evergreen-50"
              >
                Proctoring retention
              </Link>
              <Link
                href="/dashboard/platform"
                className="rounded-xl border border-evergreen-900/20 bg-white px-3 py-1.5 text-xs font-semibold text-evergreen-900 transition hover:bg-evergreen-50"
              >
                Institution portal
              </Link>
            </div>
          ) : undefined
        }
      />

      {isManager && <SettingsSubNav active="general" />}

      {sp.saved && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Changes saved.
        </p>
      )}
      {sp.e === "password" && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          Password must be at least 8 characters.
        </p>
      )}
      {sp.e === "logo" && (
        <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          The logo could not be saved. Use a PNG, JPEG or WebP image up to 2 MB.
        </p>
      )}

      <div className="divide-y divide-evergreen-950/[0.08]">
        {/* Section 1: Branding */}
        <section className="grid gap-5 py-6 first:pt-2 lg:grid-cols-[260px_1fr] lg:gap-10">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">
              Branding &amp; crest
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              Displayed across your sidebar, school portal, official printed examination papers, and candidate headers.
            </p>
          </div>
          <Card className="p-5 sm:p-6">
            {isManager ? (
              <form action={updateOrgLogo} className="space-y-4">
                <LogoUpload currentUrl={(orgFull?.logo_url as string | null) ?? null} />
                <div className="flex flex-wrap items-center gap-4 border-t border-evergreen-950/[0.06] pt-4">
                  <Button type="submit" className="text-xs">Save logo</Button>
                  {(orgFull?.logo_url as string | null) && (
                    <label className="flex items-center gap-2 text-xs text-ink">
                      <input type="checkbox" name="remove_logo" className="h-4 w-4 accent-evergreen-700" />
                      Remove current logo
                    </label>
                  )}
                </div>
              </form>
            ) : (
              <p className="text-sm text-ink-soft">Only owners and administrators can change the organization logo.</p>
            )}
          </Card>
        </section>

        {/* Section 2: Organization */}
        <section className="grid gap-5 py-6 lg:grid-cols-[260px_1fr] lg:gap-10">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">
              Organization identity
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              Your institution name, category, and dedicated tenant address on EVALORA.
            </p>
          </div>
          <Card className="p-5 sm:p-6">
            {isManager ? (
              <form action={updateOrg} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label="Organization name">
                    <Input name="name" defaultValue={orgFull?.name ?? org.name} required />
                  </Field>
                  <Field label="Institution type">
                    <Select name="type" defaultValue={orgFull?.type ?? "school"}>
                      <option value="school">School</option>
                      <option value="university">University / College</option>
                      <option value="training_center">Training center</option>
                      <option value="exam_board">Examination organization</option>
                      <option value="independent">Independent educator</option>
                      <option value="other">Other</option>
                    </Select>
                  </Field>
                </div>
                <Field label="Platform identifier">
                  <Input value={orgFull?.slug ? tenantPortalLabel(orgFull.slug) : ""} disabled />
                </Field>
                <p className="text-xs leading-relaxed text-ink-soft">
                  Official portal:{" "}
                  <a className="font-semibold text-evergreen-800 underline" href={orgFull?.slug ? tenantPortalUrl(orgFull.slug) : "#"}>
                    {orgFull?.slug ? tenantPortalUrl(orgFull.slug) : "—"}
                  </a>
                  . Manage sharing from{" "}
                  <Link href="/dashboard/platform" className="font-semibold text-evergreen-800 underline underline-offset-2">
                    My Institution&apos;s Platform
                  </Link>
                  .
                </p>
                <div className="border-t border-evergreen-950/[0.06] pt-4">
                  <Button type="submit" className="text-xs">Save organization</Button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-ink-soft">Only owners and administrators can change organization settings.</p>
            )}
            <div className="mt-5 rounded-lg border border-evergreen-950/[0.06] bg-[#f8f9f6] p-3.5 text-xs leading-relaxed text-ink-soft">
              <strong className="text-[#062518]">Data isolation:</strong> Workspace data is strictly isolated by database
              row-level security. Contact EVALORA support to request a full export or deletion.
            </div>
          </Card>
        </section>

        {/* Section 3: Personal Profile & Password */}
        <section className="grid gap-5 py-6 lg:grid-cols-[260px_1fr] lg:gap-10">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">
              Personal profile &amp; security
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              Update your display name or rotate your account password.
            </p>
          </div>
          <Card className="p-5 sm:p-6">
            <form action={updateProfile} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Full name">
                  <Input name="full_name" defaultValue={ctx.profile.full_name ?? ""} />
                </Field>
                <Field label="Email">
                  <Input value={ctx.profile.email} disabled />
                </Field>
              </div>
              <Field label="Role in this organization">
                <Input value={org.role} disabled className="max-w-xs capitalize" />
              </Field>
              <Button type="submit" className="text-xs">Save profile</Button>
            </form>
            <form action={changePassword} className="mt-6 space-y-3 border-t border-evergreen-950/[0.07] pt-5">
              <h3 className="text-[13.5px] font-semibold text-[#062518]">Change password</h3>
              <div className="flex flex-wrap items-end gap-3">
                <Field label="New password" className="min-w-[240px] flex-1">
                  <Input name="password" type="password" required autoComplete="new-password" placeholder="At least 8 characters" />
                </Field>
                <Button type="submit" variant="outline" className="h-10 text-xs">Update password</Button>
              </div>
            </form>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-evergreen-950/[0.07] pt-5">
              <div>
                <h3 className="text-[13.5px] font-semibold text-[#062518]">Authenticator (two-factor authentication)</h3>
                <p className="mt-1 text-xs text-ink-soft">
                  TOTP authenticator app, AAL2 verification and single-use recovery codes. Mandatory for Super Admins and organization owners.
                </p>
              </div>
              <Link href="/settings/security" className="inline-flex items-center rounded-lg border border-evergreen-700/50 bg-white px-4 py-2 text-xs font-semibold text-evergreen-800 hover:bg-evergreen-50">
                Manage authenticator →
              </Link>
            </div>
          </Card>
        </section>

        {/* Section 4: SSO */}
        <section className="grid gap-5 py-6 last:pb-0 lg:grid-cols-[260px_1fr] lg:gap-10">
          <div>
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">
              Single sign-on
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-ink-soft">
              Allow invited staff to authenticate with their institutional identity provider once configured.
            </p>
          </div>
          <Card className="p-5 sm:p-6">
            <ul className="divide-y divide-evergreen-950/[0.07] rounded-lg border border-evergreen-950/[0.08]">
              {ssoProviders.map((provider) => (
                <li key={provider.id} className="flex items-center justify-between gap-3 px-4 py-3 text-[13.5px]">
                  <span className="font-medium text-[#062518]">{provider.label}</span>
                  <span
                    className={
                      provider.enabled
                        ? "rounded-full bg-evergreen-50 px-2.5 py-0.5 text-xs font-semibold text-evergreen-800"
                        : "rounded-full bg-[#f2f4f0] px-2.5 py-0.5 text-xs font-medium text-ink-soft"
                    }
                  >
                    {provider.enabled ? "Enabled" : "Not configured"}
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3.5 text-xs leading-relaxed text-ink-soft">
              {anySsoEnabled ? (
                <>
                  Sign in at{" "}
                  <a className="font-semibold text-evergreen-800 underline" href={orgFull?.slug ? tenantPortalUrl(orgFull.slug) : "#"}>
                    {orgFull?.slug ? tenantPortalLabel(orgFull.slug) : "your school portal"}
                  </a>{" "}
                  and choose “Continue with {ssoProviders.find((p) => p.enabled)?.label}”. Only existing organization members are admitted.
                </>
              ) : (
                <>
                  Single sign-on is not enabled in this deployment, so sign-in uses email and password. Enabling Google SSO requires an OAuth client, Supabase provider config, and{" "}
                  <code className="rounded bg-[#f2f4f0] px-1 py-0.5 text-[11px]">NEXT_PUBLIC_GOOGLE_SSO_ENABLED=true</code>.
                </>
              )}
            </p>
          </Card>
        </section>
      </div>
    </div>
  );
}
