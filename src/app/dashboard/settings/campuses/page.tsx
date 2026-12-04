import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { canOperate } from "@/lib/operationalAccess";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { describeCampus, type Campus } from "@/lib/campuses";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { SettingsSubNav } from "@/components/dashboard/InternalNav";
import { Badge, Button, ButtonLink, Card, DataTable, EmptyState, Field, Input } from "@/components/ui";
import { redirect } from "next/navigation";
import type { Metadata } from "next";
import { Building2, Info } from "lucide-react";
import { createCampus, setCampusStatus, setPrimaryCampus, updateCampus } from "./actions";

export const metadata: Metadata = { title: "Campuses" };
export const dynamic = "force-dynamic";

/**
 * Several sites, one institution.
 *
 * A campus is a subdivision of THIS organization, never a tenant: the page says
 * so where an administrator will read it, because the consequence matters —
 * staff, plan and academic year stay shared, while registers and classes are
 * separated. Archiving is offered instead of deleting, so the history that sat
 * on a site survives its closure.
 */
export default async function CampusesPage({
  searchParams,
}: {
  searchParams: Promise<{ e?: string; saved?: string }>;
}) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  requireModule(entitlement, "org_settings", "/dashboard?e=module");
  const canEdit = await canOperate(ctx, org.id, "organizations.edit", "org_settings");

  const admin = createAdminClient();
  const { data: campusRows } = await admin
    .from("campuses")
    .select("id, name, code, city, address, status, is_primary")
    .eq("organization_id", org.id)
    .order("is_primary", { ascending: false })
    .order("name")
    .limit(100);

  const ids = (campusRows ?? []).map((row) => String(row.id));
  const classCounts = new Map<string, number>();
  const studentCounts = new Map<string, number>();
  if (ids.length > 0) {
    const { data: classRows } = await admin
      .from("classes")
      .select("campus_id")
      .eq("organization_id", org.id)
      .in("campus_id", ids);
    for (const row of classRows ?? []) {
      const id = String(row.campus_id);
      classCounts.set(id, (classCounts.get(id) ?? 0) + 1);
    }
    const { data: studentRows } = await admin
      .from("students")
      .select("campus_id")
      .eq("organization_id", org.id)
      .in("campus_id", ids);
    for (const row of studentRows ?? []) {
      const id = String(row.campus_id);
      studentCounts.set(id, (studentCounts.get(id) ?? 0) + 1);
    }
  }

  const campuses: Campus[] = (campusRows ?? []).map((row) => ({
    id: String(row.id),
    name: String(row.name),
    code: row.code ? String(row.code) : null,
    city: row.city ? String(row.city) : null,
    address: row.address ? String(row.address) : null,
    status: row.status === "archived" ? "archived" : "active",
    isPrimary: row.is_primary === true,
    classCount: classCounts.get(String(row.id)) ?? 0,
    studentCount: studentCounts.get(String(row.id)) ?? 0,
  }));

  const unassignedClasses = campuses.length > 0 ? await countUnassigned(admin, org.id) : { classes: 0, students: 0 };

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Settings", href: "/dashboard/settings" },
          { label: "Campuses" },
        ]}
        eyebrow="Organization · Campuses"
        title="Campuses and sites"
        description="Run several sites under one institution: staff, plan, and academic year stay shared while each site's classes and rolls remain cleanly separated."
        actions={
          <ButtonLink href="/dashboard/settings" variant="outline">
            Organization settings
          </ButtonLink>
        }
      />
      <SettingsSubNav active="campuses" />

      {sp.e && (
        <p className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900">{decodeURIComponent(sp.e)}</p>
      )}
      {sp.saved && (
        <p className="rounded-lg bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
          Saved. {sp.saved === "primary" ? "This campus is now the primary site." : "The change is in effect."}
        </p>
      )}

      <Card className="flex items-start gap-3 p-4">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-evergreen-700" aria-hidden />
        <p className="text-sm text-ink-soft">
          A campus narrows what you look at; it never widens what anyone may read. Isolation stays at the level of the
          institution, so a campus can never expose another organization&apos;s records. Rows with no campus — every
          class and student that existed before this page — continue to mean &ldquo;the whole institution&rdquo;, and
          nothing has been re-tagged.
        </p>
      </Card>

      {canEdit && (
        <Card className="p-4">
          <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
            <Building2 className="h-4 w-4 text-evergreen-700" aria-hidden /> Add a campus
          </h2>
          <form action={createCampus} className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Name" hint="Required, and unique within this institution.">
              <Input name="name" required maxLength={120} placeholder="North Campus" />
            </Field>
            <Field label="Code" hint="Optional short code used on printed papers.">
              <Input name="code" maxLength={24} placeholder="NTH" />
            </Field>
            <Field label="City">
              <Input name="city" maxLength={120} />
            </Field>
            <Field label="Address">
              <Input name="address" maxLength={300} />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit">Create campus</Button>
            </div>
          </form>
        </Card>
      )}

      <Card className="p-4">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">Sites in this institution</h2>
        {campuses.length === 0 ? (
          <EmptyState
            title="One institution, one site"
            body="Add a campus only if you run more than one site. With no campuses, everything behaves exactly as it did: classes and students belong to the whole institution."
          />
        ) : (
          <div className="mt-3">
            <DataTable head={["Campus", "Classes", "Students", "Status", canEdit ? "Actions" : ""]}>
              {campuses.map((campus) => (
                <tr key={campus.id}>
                  <td>
                    <p className="font-medium text-evergreen-950">
                      {campus.name}
                      {campus.isPrimary && (
                        <span className="ml-2">
                          <Badge tone="green">primary</Badge>
                        </span>
                      )}
                    </p>
                    <p className="text-xs text-ink-soft">{describeCampus(campus)}</p>
                  </td>
                  <td className="tabular-nums">{campus.classCount}</td>
                  <td className="tabular-nums">{campus.studentCount}</td>
                  <td>
                    <Badge tone={campus.status === "active" ? "green" : "gray"}>{campus.status}</Badge>
                  </td>
                  <td>
                    {canEdit && (
                      <div className="flex flex-wrap items-center gap-3">
                        {!campus.isPrimary && campus.status === "active" && (
                          <form action={setPrimaryCampus}>
                            <input type="hidden" name="id" value={campus.id} />
                            <button className="text-xs text-evergreen-800 underline-offset-2 hover:underline">
                              Make primary
                            </button>
                          </form>
                        )}
                        <form action={setCampusStatus}>
                          <input type="hidden" name="id" value={campus.id} />
                          <input type="hidden" name="status" value={campus.status === "active" ? "archived" : "active"} />
                          <button className="text-xs text-ink-soft underline-offset-2 hover:underline">
                            {campus.status === "active" ? "Archive" : "Reopen"}
                          </button>
                        </form>
                      </div>
                    )}
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
        {campuses.length > 0 && (
          <p className="mt-3 text-xs text-ink-soft">
            {unassignedClasses.classes} class(es) and {unassignedClasses.students} student(s) are not attached to a
            campus. They remain part of the whole institution and are untouched by any campus filter.
          </p>
        )}
      </Card>

      {canEdit && campuses.length > 0 && (
        <Card className="p-4">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Rename or relocate a campus</h2>
          <div className="mt-3 space-y-4">
            {campuses.map((campus) => (
              <form key={campus.id} action={updateCampus} className="grid gap-2 sm:grid-cols-5">
                <input type="hidden" name="id" value={campus.id} />
                <Field label="Name">
                  <Input name="name" defaultValue={campus.name} required maxLength={120} />
                </Field>
                <Field label="Code">
                  <Input name="code" defaultValue={campus.code ?? ""} maxLength={24} />
                </Field>
                <Field label="City">
                  <Input name="city" defaultValue={campus.city ?? ""} maxLength={120} />
                </Field>
                <Field label="Address">
                  <Input name="address" defaultValue={campus.address ?? ""} maxLength={300} />
                </Field>
                <div className="flex items-end">
                  <Button type="submit" variant="outline">
                    Save
                  </Button>
                </div>
              </form>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}

async function countUnassigned(
  admin: ReturnType<typeof createAdminClient>,
  organizationId: string,
): Promise<{ classes: number; students: number }> {
  const [{ count: classes }, { count: students }] = await Promise.all([
    admin
      .from("classes")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .is("campus_id", null),
    admin
      .from("students")
      .select("id", { count: "exact", head: true })
      .eq("organization_id", organizationId)
      .is("campus_id", null),
  ]);
  return { classes: classes ?? 0, students: students ?? 0 };
}
