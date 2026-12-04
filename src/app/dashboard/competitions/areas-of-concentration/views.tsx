"use client";

import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, ButtonLink, Card, DataTable, EmptyState, StatCard } from "@/components/ui";
import { CalendarClock, Inbox, Link2, ListChecks } from "lucide-react";
import Link from "next/link";
import type { AocAdminCopy } from "@/lib/competitions/aocAdminCopy";
import { ConsoleFrame, ConsoleNotice } from "./frames";
import { useAocAdmin } from "./console";

/**
 * Presentational views of the organization console.
 *
 * They receive plain data and choose every string from the active dictionary, so
 * switching language re-renders the whole page — headings, table headers, empty
 * states, notices — without a request and without touching a single form field.
 */

export interface RoundCardModel {
  id: string;
  title: string;
  /** Present only in the cross-organization Super Admin list. */
  organizationName?: string;
  slug: string;
  academicYearLabel: string;
  status: string;
  enrolledGrades: number;
  seats: number;
  invites: number;
  submissions: number;
  approved: number;
  missing: number;
  opensLabel: string | null;
  closesLabel: string | null;
}

function statusTone(status: string): "green" | "amber" | "gray" | "gold" {
  if (status === "open") return "green";
  if (status === "closed") return "amber";
  if (status === "archived") return "gray";
  return "gold";
}

function useNotice(ok: string | null, error: string | null) {
  const { t } = useAocAdmin();
  const okText = ok ? (t.result as Record<string, string>)[ok] : undefined;
  const errorText = error ? (t.errors as Record<string, string>)[error] : undefined;
  return {
    ok: okText ?? null,
    error: errorText ?? null,
  };
}

export function RoundListView({
  rounds,
  ok,
  error,
  linksGenerated,
  scope = "organization",
}: {
  rounds: RoundCardModel[];
  ok: string | null;
  error: string | null;
  linksGenerated: number | null;
  /** The Super Admin register lists every organization; the org console does not. */
  scope?: "organization" | "global";
}) {
  const { t, basePath } = useAocAdmin();
  const notice = useNotice(ok, error);
  const global = scope === "global";

  const totalLinks = rounds.reduce((n, r) => n + r.invites, 0);
  const totalSubmitted = rounds.reduce((n, r) => n + r.submissions, 0);
  const totalMissing = rounds.reduce((n, r) => n + r.missing, 0);

  return (
    <ConsoleFrame active="list">
      <DashboardPageHeader
        eyebrow={t.header.eyebrow}
        title={t.header.title}
        description={global ? t.header.globalSubtitle : t.header.subtitle}
        actions={
          <ButtonLink href={`${basePath}/new`} variant="primary">
            {t.list.create}
          </ButtonLink>
        }
      />

      {notice.ok && (
        <ConsoleNotice
          tone="success"
          body={
            linksGenerated !== null && linksGenerated > 0 && ok === "created"
              ? `${notice.ok} ${linksGenerated}`
              : notice.ok
          }
        />
      )}
      {notice.error && <ConsoleNotice tone="error" body={notice.error} />}

      {rounds.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label={t.list.stats.rounds} value={rounds.length} icon={<ListChecks size={18} />} />
          <StatCard label={t.list.stats.links} value={totalLinks} icon={<Link2 size={18} />} />
          <StatCard label={t.list.stats.submitted} value={totalSubmitted} icon={<Inbox size={18} />} />
          <StatCard label={t.list.stats.missing} value={totalMissing} icon={<CalendarClock size={18} />} />
        </div>
      )}

      {rounds.length === 0 ? (
        <EmptyState
          title={t.list.emptyTitle}
          body={t.list.emptyBody}
          action={
            <ButtonLink href={`${basePath}/new`} variant="primary">
              {t.list.create}
            </ButtonLink>
          }
        />
      ) : (
        <Card className="p-0">
          <div className="px-5 py-4">
            <h2 className="font-display text-lg font-semibold text-evergreen-900">
              {global ? t.list.globalTitle : t.list.title}
            </h2>
            <p className="text-sm text-ink-soft">{global ? t.list.globalSubtitle : t.list.subtitle}</p>
            <p className="mt-1 text-xs text-ink-soft">{global ? t.list.globalCaption : t.list.caption}</p>
          </div>
          <div className="px-5 pb-5">
            <DataTable
              label={t.list.title}
              head={[
                t.list.columns.round,
                t.list.columns.year,
                t.list.columns.window,
                t.list.columns.status,
                t.list.columns.links,
                t.list.columns.submissions,
                t.list.columns.actions,
              ]}
            >
              {rounds.map((round) => (
                <tr key={round.id}>
                  <td>
                    <Link
                      href={`${basePath}/${round.id}`}
                      className="font-medium text-evergreen-900 underline decoration-evergreen-900/30 underline-offset-2 hover:decoration-evergreen-900"
                    >
                      {round.title}
                    </Link>
                    {round.organizationName && (
                      <p className="text-xs font-medium text-evergreen-800">{round.organizationName}</p>
                    )}
                    <p className="text-xs text-ink-soft">{round.slug}</p>
                  </td>
                  <td className="whitespace-nowrap text-ink-soft">{round.academicYearLabel}</td>
                  <td className="text-xs text-ink-soft">
                    {round.opensLabel || round.closesLabel ? (
                      <>
                        {round.opensLabel && <span>{`${t.status.opensOn} ${round.opensLabel}`}</span>}
                        {round.opensLabel && round.closesLabel && <span> · </span>}
                        {round.closesLabel && <span>{`${t.status.closesOn} ${round.closesLabel}`}</span>}
                      </>
                    ) : (
                      t.status.noDates
                    )}
                  </td>
                  <td>
                    <Badge tone={statusTone(round.status)}>
                      {(t.status as Record<string, string>)[round.status] ?? round.status}
                    </Badge>
                  </td>
                  <td className="tabular-nums text-ink-soft">
                    {round.invites}
                    <span className="text-xs text-ink-soft/70"> / {round.seats}</span>
                  </td>
                  <td className="tabular-nums text-ink-soft">
                    {round.submissions}
                    <span className="text-xs text-ink-soft/70"> / {round.seats}</span>
                  </td>
                  <td>
                    <Link
                      href={`${basePath}/${round.id}`}
                      className="text-sm font-medium text-evergreen-800 underline decoration-evergreen-900/30 underline-offset-2"
                    >
                      {t.list.manage}
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        </Card>
      )}
    </ConsoleFrame>
  );
}

export type { AocAdminCopy };
export { CreateRoundView } from "./views-create";
