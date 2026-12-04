import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { SettingsSubNav } from "@/components/dashboard/InternalNav";
import { ButtonLink } from "@/components/ui";
import { ReportConsole } from "@/components/reports/ReportConsole";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { canOperateMany } from "@/lib/operationalAccess";
import { reportConsoleState } from "@/lib/reportConsole";
import { paramGetterFromRecord } from "@/lib/reportQuery";
import { createAdminClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { deleteReport, saveReport } from "./actions";

export const metadata: Metadata = { title: "Saved reports" };
export const dynamic = "force-dynamic";

const PATH = "/dashboard/settings/reports";

/**
 * Saved reports — the organization console for `report_templates`.
 *
 * The table shipped in Phase 2 with row-level security, an index and a permission
 * key, and nothing behind them: no way to save a report, no way to run one that
 * somebody else had saved, and no way to see what a saved report actually does.
 * This page is that missing half.
 *
 * Three things about it are load-bearing:
 *
 *  • **A run is a URL.** The builder is a GET form, the page reads the same flat
 *    parameters back, and every saved report in the list renders as a real link.
 *    A report can be bookmarked, pasted into a support ticket, and opened without
 *    JavaScript — and what renders is exactly what the address bar describes.
 *  • **A saved report stores a definition, never data.** It is re-run on every
 *    visit against the rows this organization may read, so it stays current as new
 *    attempts arrive and cannot go stale in the way an exported snapshot does.
 *  • **The scope is the session's.** Rows are read through the caller's own
 *    identity and the organization comes from `activeOrg(ctx)`; a posted
 *    `organization_id` is ignored and a posted tenant filter is refused outright
 *    rather than quietly dropped, because a report that rendered fewer rows than
 *    it claimed to would be worse than no report.
 *
 * Two different capabilities gate two different acts, which is why the page can be
 * open to somebody who may not save: running a report reads tenant data, so it
 * needs `reports.export` under the reporting module — the same pair the existing
 * per-examination report pages check. Saving a definition is a settings act, so it
 * needs `organizations.edit` under `org_settings`, the module that owns this page
 * and its sidebar entry.
 */
export default async function OrganizationReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");
  const sp = await searchParams;

  const admin = createAdminClient();
  const { entitlement } = await getCapabilities(admin, ctx, org.id);
  // `org_settings` owns Organization Settings and the Configuration and
  // Notification wording consoles beside it, and it is the module the sidebar
  // entry is registered under — the catalog and this gate must name the same key
  // or the sidebar offers a destination that redirects (see src/lib/navModules.ts
  // and scripts/test-module-sync.mjs §H).
  requireModule(entitlement, "org_settings", "/dashboard?e=module");

  const { canRun, canManage } = await canOperateMany(ctx, org.id, {
    canRun: { permission: "reports.export", module: "exam_reports" },
    canManage: { permission: "organizations.edit", module: "org_settings" },
  });

  const state = await reportConsoleState({
    scopeKind: "organization",
    organizationId: org.id,
    actorId: ctx.user.id,
    get: paramGetterFromRecord(sp),
    pathname: PATH,
    canRun,
  });

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Settings", href: "/dashboard/settings" },
          { label: "Saved reports" },
        ]}
        eyebrow="Organization Settings · Results & Reports"
        title="Saved reports"
        description="Define reusable report columns, filters, and groupings. Each saved definition re-runs live against current records."
        actions={
          <>
            <ButtonLink href="/dashboard/reports" variant="outline">Results &amp; Reports</ButtonLink>
            <ButtonLink href="/dashboard/settings" variant="outline">Organization settings</ButtonLink>
          </>
        }
      />
      <SettingsSubNav active="reports" />

      {!canRun && (
        <p role="status" className="mb-4 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/25">
          You can read and save report definitions, but your role cannot export report data. Running a report is
          therefore switched off here; ask an owner or administrator to grant{" "}
          <span className="font-mono">reports.export</span> in{" "}
          <Link href="/dashboard/rbac" className="font-medium underline">Role & Access Management</Link>.
        </p>
      )}

      <ReportConsole
        state={state}
        pathname={PATH}
        scopeKind="organization"
        scopeLabel={org.name}
        canRun={canRun}
        canManage={canManage}
        readOnlyNote={
          !canRun
            ? "Running a report reads your organization's data, so it needs the export permission your role does not have."
            : canManage
              ? ""
              : "You can build and run reports, but only an owner or administrator of your organization can save one."
        }
        saveAction={saveReport}
        deleteAction={deleteReport}
      />

      <section className="mt-8">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">What a saved report can and cannot do</h2>
        <div className="mt-3 grid gap-4 lg:grid-cols-2">
          <div className="rounded-2xl border border-evergreen-900/20 bg-paper p-5 shadow-[var(--shadow-card)]">
            <h3 className="font-display text-base font-semibold text-evergreen-950">Columns come from a whitelist</h3>
            <p className="mt-1.5 text-sm text-ink-soft">
              Each report family declares the columns it can produce, taken from the database’s own constraints, and
              nothing else. Access codes, join links, tokens and password hashes are not in any family, so no saved
              definition can ask for one — a list of exclusions with the reason for each is printed under every builder.
            </p>
          </div>
          <div className="rounded-2xl border border-evergreen-900/20 bg-paper p-5 shadow-[var(--shadow-card)]">
            <h3 className="font-display text-base font-semibold text-evergreen-950">Rows stay inside your organization</h3>
            <p className="mt-1.5 text-sm text-ink-soft">
              Every query is filtered to your organization before a column is chosen, and a saved definition may not carry
              a tenant filter of its own. Reports you export are formatted in your configured timezone, date style and
              number style — the same profile the rest of your workspace uses.
            </p>
          </div>
          <div className="rounded-2xl border border-evergreen-900/20 bg-paper p-5 shadow-[var(--shadow-card)]">
            <h3 className="font-display text-base font-semibold text-evergreen-950">Platform reports are starting points</h3>
            <p className="mt-1.5 text-sm text-ink-soft">
              EVALORA curates a few definitions and offers them read-only. Copy one, change the columns, save it under your
              own name — your copy is yours and is not changed when the platform one is updated or withdrawn.
            </p>
          </div>
          <div className="rounded-2xl border border-evergreen-900/20 bg-paper p-5 shadow-[var(--shadow-card)]">
            <h3 className="font-display text-base font-semibold text-evergreen-950">A truncated report says so</h3>
            <p className="mt-1.5 text-sm text-ink-soft">
              One run reads a bounded number of rows so a large tenant cannot stall the page. If a report stops at that
              ceiling it tells you on screen and in the export, and asks you to narrow the window rather than presenting a
              partial result as a complete one.
            </p>
          </div>
        </div>
      </section>
    </>
  );
}
