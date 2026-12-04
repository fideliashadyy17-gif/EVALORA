import { AdminBreadcrumbs, AdminControlCenterSubNav } from "@/components/admin/AdminPage";
import { ButtonLink, Card, PageTitle, StatCard } from "@/components/ui";
import { ReportConsole } from "@/components/reports/ReportConsole";
import { requireSuperAdmin } from "@/lib/admin";
import { canOperateMany } from "@/lib/operationalAccess";
import { reportConsoleState } from "@/lib/reportConsole";
import { REPORT_FAMILIES } from "@/lib/reportFamilies";
import { paramGetterFromRecord, REPORT_PARAMS, filterParam } from "@/lib/reportQuery";
import { createAdminClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteReport, saveReport, toggleReportOffer } from "./actions";
import { Section } from "../../ui";

export const metadata: Metadata = { title: "Report templates" };
export const dynamic = "force-dynamic";

const PATH = "/admin/control-center/reports";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Report templates — the platform console for `report_templates`.
 *
 * The rows written here have a null `organization_id`: they are EVALORA-curated
 * definitions offered to every organization as a read-only starting point. An
 * organization can copy one and own the copy; it can never edit the platform row,
 * because row-level security allows a Super Admin and nobody else to write one.
 *
 * This is also the one place a report can cross tenants, and it does so only
 * because the caller is a Super Admin: `requireSuperAdmin()` proves who is acting
 * and `canOperate(ctx, null, "reports.templates.manage")` asks the permission
 * catalog, so a Super Admin explicitly denied that permission in RBAC & User Role
 * Management is denied here too. Reading rows still needs `reports.export`, the
 * same permission a tenant's own report page checks — curating a definition is a
 * settings act, reading the data it produces is not.
 *
 * `reports.templates.manage` is granted to no role in the shipped seed and cannot
 * be granted to `school_founder`: `access_founder_permission_allowed` admits only
 * keys ending `.view|.analytics|.monitor` outside the identity namespaces, and
 * `access_guard_founder_permissions` raises on an attempt. So this console stays a
 * Super Admin surface by design, not by omission — and no grant migration is added
 * to paper over that.
 */
export default async function PlatformReportTemplatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireSuperAdmin();
  const sp = await searchParams;
  const admin = createAdminClient();

  const { canCurate, canRun } = await canOperateMany(ctx, null, {
    canCurate: { permission: "reports.templates.manage" },
    canRun: { permission: "reports.export" },
  });

  const get = paramGetterFromRecord(sp);
  const requestedOrg = String(get(filterParam("organization")) ?? "").trim();
  const organizationId = UUID.test(requestedOrg) ? requestedOrg : null;

  const [state, { data: rawOrgs }, { count: savedCount }] = await Promise.all([
    reportConsoleState({
      scopeKind: "platform",
      organizationId,
      actorId: ctx.user.id,
      get,
      pathname: PATH,
      canRun,
    }),
    admin.from("organizations").select("id, name").is("deleted_at", null).order("name").limit(500),
    admin.from("report_templates").select("id", { count: "exact", head: true }).is("organization_id", null),
  ]);

  const orgs = (rawOrgs ?? []) as { id: string; name: string }[];
  const orgName = orgs.find((org) => org.id === organizationId)?.name ?? null;
  const scopeLabel = organizationId ? (orgName ?? organizationId) : "every organization";
  const columns = REPORT_FAMILIES.reduce((total, family) => total + family.fields.length, 0);
  const exclusions = REPORT_FAMILIES.reduce((total, family) => total + family.excluded.length, 0);

  // A run href that keeps the rest of the definition and changes only the tenant,
  // so scoping a report to one organization is a link and not a rebuild.
  const orgHref = (id: string) => {
    const search = new URLSearchParams();
    for (const [key, value] of Object.entries(sp)) {
      if (typeof value === "string" && key !== filterParam("organization")) search.set(key, value);
    }
    if (id) search.set(filterParam("organization"), id);
    if (!search.has(REPORT_PARAMS.family) && state.activeFamily) search.set(REPORT_PARAMS.family, state.activeFamily.key);
    return `${PATH}?${search.toString()}`;
  };

  return (
    <>
      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Control Center", href: "/admin/control-center" }, { label: "Reports" }]} />
      <PageTitle
        eyebrow="Platform Administration · Section H"
        title="Report templates"
        subtitle="The definitions EVALORA curates and offers to every organization, and the one console where a report may read across tenants. A saved report stores columns, filters and grouping — never data — so it re-runs on current rows and stays honest as the product changes."
        action={
          <>
            <ButtonLink href="/admin/control-center" variant="outline">Control Center</ButtonLink>
            <ButtonLink href="/admin/examinations/reports" variant="gold">Examination reports</ButtonLink>
          </>
        }
      />
      <AdminControlCenterSubNav active="reports" />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Report families" value={REPORT_FAMILIES.length} hint="Each one a whitelist, not a query builder" />
        <StatCard label="Columns offered" value={columns} hint={`Across all families; ${exclusions} excluded by design`} />
        <StatCard label="Platform templates" value={savedCount ?? 0} hint="Rows with no organization — Super Admin only" />
        <StatCard label="Organizations" value={orgs.length} hint="Each may copy a template and own the copy" />
      </div>

      <Section
        title="Scope"
        hint="Choosing an organization narrows the rows this console reads. It does not change what a saved platform template is: a definition offered to everyone."
      >
        <div className="flex flex-wrap gap-2">
          <Link
            href={orgHref("")}
            className={
              organizationId === null
                ? "rounded-full bg-evergreen-800 px-3 py-1.5 text-sm font-semibold text-cream"
                : "rounded-full border border-evergreen-900/20 bg-paper px-3 py-1.5 text-sm text-evergreen-900 hover:border-evergreen-700"
            }
          >
            Every organization
          </Link>
          {orgs.slice(0, 40).map((org) => (
            <Link
              key={org.id}
              href={orgHref(org.id)}
              className={
                organizationId === org.id
                  ? "rounded-full bg-evergreen-800 px-3 py-1.5 text-sm font-semibold text-cream"
                  : "rounded-full border border-evergreen-900/20 bg-paper px-3 py-1.5 text-sm text-evergreen-900 hover:border-evergreen-700"
              }
            >
              {org.name}
            </Link>
          ))}
          {orgs.length > 40 && <span className="px-3 py-1.5 text-sm text-ink-soft">+ {orgs.length - 40} more — use the builder’s filter</span>}
        </div>
        {organizationId && (
          <p className="mt-3 text-xs text-ink-soft">
            Reading {scopeLabel}. This is the only console where a report crosses tenants, and it does so because you are a
            Super Admin — every query is still bounded by the same row ceilings a tenant’s own report uses.
          </p>
        )}
      </Section>

      {!canRun && (
        <p role="status" className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/25">
          Your account can curate report definitions but has been denied <span className="font-mono">reports.export</span> in
          RBAC & User Role Management, so no rows are read here. Definitions can still be saved and offered.
        </p>
      )}

      <div className="mt-6">
        <ReportConsole
          state={state}
          pathname={PATH}
          scopeKind="platform"
          scopeLabel={scopeLabel}
          canRun={canRun}
          canManage={canCurate}
          readOnlyNote={
            !canRun
              ? "Reading report data needs reports.export, which your account has been denied."
              : canCurate
                ? ""
                : "Your account has been denied reports.templates.manage in RBAC & User Role Management, so platform templates are read-only here."
          }
          saveAction={saveReport}
          deleteAction={deleteReport}
          pauseAction={toggleReportOffer}
        />
      </div>

      <Card className="mt-8 p-5">
        <h2 className="font-display text-base font-semibold text-evergreen-950">Why the whitelist is the feature</h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink-soft">
          A report builder that can select any column is a data-export tool with a friendly face. Each family here declares
          the columns it can produce, taken from the database’s own CHECK constraints rather than from whatever values
          happen to exist today, and lists what it excludes and why — access codes, join links, tokens, password hashes,
          candidate email addresses. The same whitelist is applied twice: once when a definition is normalized for a run, and
          again before it is written to <span className="font-mono">report_templates</span>, so a stored definition can never
          hold something the engine would refuse. A family that later loses a column reports the saved templates affected by
          name instead of silently changing what they mean.
        </p>
        <p className="mt-3 text-sm leading-relaxed text-ink-soft">
          What this console does <em>not</em> do is replace the existing report pages.{" "}
          <Link href="/admin/examinations/reports" className="font-medium text-evergreen-800 underline">Examination reports</Link>{" "}
          and{" "}
          <Link href="/admin/competitions/reports" className="font-medium text-evergreen-800 underline">Competition reports</Link>{" "}
          keep their own fixed views; the <span className="font-mono">exam_performance</span> family here exposes the same
          eighteen metrics as a definition a tenant can copy, trim and save.
        </p>
      </Card>
    </>
  );
}
