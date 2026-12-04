import {
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, Field, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { formatOrganizationRoleLabel } from "@/lib/accountCreationPolicy";
import { loadAccountCreationRoles } from "@/lib/accountCreationRoles";
import { canOperateMany } from "@/lib/operationalAccess";
import { ORG_ROLES } from "@/lib/brand";
import { getEntitlementFor } from "@/lib/entitlements";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { inviteMember, removeMember, revokeInvitation, updateMemberRole } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Team & Roles" };
export const dynamic = "force-dynamic";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ invited?: string; e?: string }>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { date: fmtDate } = await requestFormatter(org?.id ?? null);
  const sp = await searchParams;
  if (org.role === "school_founder") redirect("/dashboard?e=forbidden");
  const { isManager, canViewRoles } = await canOperateMany(ctx, org.id, {
    isManager: { permission: "organizations.manage_members", module: "team" },
    canViewRoles: { permission: "roles.view", module: "accounts" },
  });
  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "team", "/dashboard?e=module");
  const admin = createAdminClient();

  // Members, invitations, RBAC role catalog and plan entitlement are independent.
  const [{ data: members }, { data: invitations }, ent, inviteRoles] = await Promise.all([
    supabase
      .from("organization_members")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at"),
    supabase
      .from("invitations")
      .select("*")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false }),
    getEntitlementFor(supabase, ctx, org.id),
    isManager ? loadAccountCreationRoles(ctx, org.id) : Promise.resolve([]),
  ]);
  const memberIds = (members ?? []).map((m) => m.user_id);
  const { data: profiles } = memberIds.length
    ? await admin.from("profiles").select("id, email, full_name").in("id", memberIds)
    : { data: [] };
  const profileById = new Map((profiles ?? []).map((p) => [p.id, p]));

  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "";

  const pendingInvitations = (invitations ?? []).filter((i) => i.status === "pending");
  const defaultInviteRole = inviteRoles.find((r) => r.slug === "teacher")?.slug ?? inviteRoles[0]?.slug ?? "";

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Administration · Access Control"
        title="Team & Roles"
        description={`Every permission is enforced server-side. Your current plan allows ${ent.limits.max_members === -1 ? "unlimited" : ent.limits.max_members} workspace members.`}
        badge={<Badge tone="green">{(members ?? []).length} active</Badge>}
        actions={
          isManager ? (
            <>
              {canViewRoles && (
                <ButtonLink href="/dashboard/rbac" variant="outline" className="text-xs">
                  Role &amp; access matrix
                </ButtonLink>
              )}
              <ButtonLink href="/dashboard/accounts" variant="outline" className="text-xs">
                Account credentials
              </ButtonLink>
            </>
          ) : undefined
        }
      />

      {sp.invited && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          Invitation created — copy its link below and share it with the invitee (valid 7 days).
        </p>
      )}
      {sp.e === "limit" && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Your plan&apos;s member limit has been reached.</p>}
      {sp.e === "owner" && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">The organization owner or School Founder role cannot be modified here.</p>}
      {sp.e === "exists" && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">That person already belongs to this organization or already has a pending invitation.</p>}
      {sp.e === "founder_conflict" && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">School Founder / Institutional Supervisor requires a dedicated read-only email and cannot be invited for an existing administrator or staff account.</p>}
      {sp.e === "invalid" && <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">Enter a valid email address and authorized organization role.</p>}

      <DashboardMetricStrip
        items={[
          { label: "Workspace members", value: (members ?? []).length, tone: "emerald" },
          {
            label: "Pending invitations",
            value: pendingInvitations.length,
            tone: pendingInvitations.length > 0 ? "gold" : "muted",
          },
          {
            label: "Plan seat limit",
            value: ent.limits.max_members === -1 ? "Unlimited" : ent.limits.max_members,
            tone: "muted",
          },
        ]}
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
        <div className="min-w-0 space-y-6">
          <DashboardTableContainer
            title="Active members"
            subtitle={`${(members ?? []).length} account${(members ?? []).length === 1 ? "" : "s"} in ${org.name}`}
          >
            <DataTable head={isManager ? ["Member", "Role", "Joined", "Actions"] : ["Member", "Role", "Joined"]} label="Workspace members">
              {(members ?? []).map((m) => {
                const p = profileById.get(m.user_id);
                const label = p?.full_name || p?.email || "Member";
                const initials = String(label)
                  .split(/\s+/)
                  .filter(Boolean)
                  .slice(0, 2)
                  .map((part: string) => part[0]?.toUpperCase() ?? "")
                  .join("") || "M";
                return (
                  <tr key={m.id} className="align-middle">
                    <td>
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-evergreen-50 text-[11px] font-semibold text-evergreen-800 ring-1 ring-evergreen-900/10">
                          {initials}
                        </span>
                        <div className="min-w-0">
                          <span className="block truncate text-[13.5px] font-semibold text-[#062518]">{label}</span>
                          {p?.full_name && <span className="block truncate text-xs text-ink-soft">{p.email}</span>}
                        </div>
                      </div>
                    </td>
                    <td>
                      {isManager && m.role !== "owner" && m.role !== "school_founder" ? (
                        <form action={updateMemberRole} className="flex items-center gap-1.5">
                          <input type="hidden" name="id" value={m.id} />
                          <Select name="role" defaultValue={m.role} aria-label="Member role" className="h-8 max-w-44 py-1 text-xs">
                            {ORG_ROLES.filter((r) => ["admin", "teacher", "organizer", "supervisor", "corrector", "student", "candidate"].includes(r.value)).map((r) => (
                              <option key={r.value} value={r.value}>{formatOrganizationRoleLabel(r.value, r.label)}</option>
                            ))}
                          </Select>
                          <button className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">Save</button>
                        </form>
                      ) : (
                        <Badge tone={m.role === "owner" || m.role === "school_founder" ? "gold" : "green"}>
                          {formatOrganizationRoleLabel(m.role)}
                        </Badge>
                      )}
                    </td>
                    <td className="tabular-nums text-xs text-ink-soft">{fmtDate(m.created_at)}</td>
                    {isManager && (
                      <td>
                        {m.role !== "owner" && (
                          <form action={removeMember}>
                            <input type="hidden" name="id" value={m.id} />
                            <button className="text-xs font-medium text-red-700 underline-offset-2 hover:underline">Remove</button>
                          </form>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </DataTable>
          </DashboardTableContainer>

          {pendingInvitations.length > 0 && (
            <DashboardTableContainer
              title="Pending invitations"
              subtitle="Share the unique link with each invitee — valid for 7 days."
            >
              <ul className="divide-y divide-evergreen-950/[0.07]">
                {pendingInvitations.map((i) => (
                  <li key={i.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5 text-[13px]">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-semibold text-[#062518]">{i.email}</span>
                        <Badge tone="gold">{formatOrganizationRoleLabel(i.role)}</Badge>
                      </div>
                      <code className="mt-1 block max-w-full truncate font-mono text-[11px] text-ink-soft">
                        {appUrl}/invite/{i.token}
                      </code>
                    </div>
                    {isManager && (
                      <form action={revokeInvitation}>
                        <input type="hidden" name="id" value={i.id} />
                        <button className="text-xs font-medium text-red-700 underline-offset-2 hover:underline">Revoke</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </DashboardTableContainer>
          )}
        </div>

        {isManager ? (
          <Card className="h-fit p-5 sm:p-6 xl:sticky xl:top-20">
            <h2 className="font-display text-[16px] font-semibold text-[#062518]">Invite a member</h2>
            <p className="mt-0.5 text-xs text-ink-soft">Generate a single-use onboarding link tied to a role.</p>
            <form action={inviteMember} className="mt-4 space-y-3">
              <Field label="Email address">
                <Input name="email" type="email" required placeholder="colleague@school.edu" />
              </Field>
              <Field label="Role">
                <Select name="role" defaultValue={defaultInviteRole} required>
                  {inviteRoles.map((r) => (
                    <option key={r.id} value={r.slug}>{r.label}</option>
                  ))}
                </Select>
              </Field>
              <Button type="submit" className="w-full text-xs" disabled={inviteRoles.length === 0}>
                Create invitation link
              </Button>
            </form>
            <div className="mt-5 space-y-2 border-t border-evergreen-950/[0.07] pt-4 text-xs leading-relaxed text-ink-soft">
              <p><strong className="text-[#062518]">Owner / Admin:</strong> settings, accounts, RBAC, team, billing.</p>
              <p><strong className="text-[#062518]">School Founder:</strong> read-only operational oversight across the institution.</p>
              <p><strong className="text-[#062518]">Teacher / Organizer:</strong> questions, quizzes, exams, live sessions.</p>
              <p><strong className="text-[#062518]">Supervisor / Corrector:</strong> invigilation or script marking.</p>
            </div>
          </Card>
        ) : (
          <Card className="h-fit p-5 sm:p-6">
            <p className="text-sm text-ink-soft">Only organization owners and administrators can manage the team.</p>
          </Card>
        )}
      </div>
    </div>
  );
}
