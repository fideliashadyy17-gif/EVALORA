import {
  DashboardDisclosure,
  DashboardEmptyState,
  DashboardMetricStrip,
  DashboardPageHeader,
  DashboardTableContainer,
} from "@/components/dashboard/DashboardPage";
import { PageNavigation } from "@/components/PageNavigation";
import { Badge, Button, ButtonLink, Card, DataTable, Field, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { relationCount } from "@/lib/requestUtils";
import { COMPETITION_FORMATS } from "@/lib/brand";
import { Plus, Trophy } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { createOrgCompetition, deleteDraftCompetition, setOrgCompetitionStatus } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Live competitions" };
export const dynamic = "force-dynamic";

const FORMAT_LABELS = Object.fromEntries(COMPETITION_FORMATS.map((f) => [f.value, f.label]));

const STATUS_TONE: Record<string, "green" | "amber" | "gray" | "red" | "gold"> = {
  draft: "gray",
  published: "green",
  scheduled: "amber",
  live: "green",
  paused: "amber",
  ended: "gray",
  cancelled: "red",
  archived: "gray",
};

interface CompetitionRow {
  id: string;
  title: string;
  format: string;
  status: string;
  session_id: string | null;
  quiz_id: string | null;
  max_participants: number | null;
  created_at: string;
  results_published: boolean;
  competition_registrations?: { id: string; status: string }[] | null;
  competition_access_codes?: { count: number }[] | { id: string }[] | null;
  quizzes?: { title: string } | null;
}

/**
 * The organization's own live-competition management.
 *
 * Reads with the member's session (RLS on organization_id) and writes through
 * server actions that re-verify the caller's organization role, so an
 * administrator manages their institution's competitions without touching the
 * global console — and without any way to reach another tenant's.
 */
export default async function OrganizationCompetitionsPage({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; q?: string; status?: string; page?: string }>;
}) {
  const ctx = await requireUser();
  const [sp, supabase] = await Promise.all([searchParams, createClient()]);
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 20;
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const [{ date: fmtDate }, { canCreate, isManager }, { entitlement }] = await Promise.all([
    requestFormatter(org?.id ?? null),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "competitions.create", module: "competitions" },
      isManager: { permission: "competitions.delete", module: "competitions" },
    }),
    getCapabilities(supabase, ctx, org.id),
  ]);
  requireModule(entitlement, "competitions", "/dashboard?e=module");
  // Assessment Code module: the admission-code column and code lifecycle are
  // a separately entitled feature of the Live Competitions page.
  const codeEnabled = moduleEnabled(entitlement.modules, "competition_code");
  // competition_config gates the create form; competition_results gates the
  // rankings entry point (the Rankings & Results sidebar module's page link).
  const configEnabled = moduleEnabled(entitlement.modules, "competition_config");
  const resultsEnabled = moduleEnabled(entitlement.modules, "competition_results");

  const [{ data: comps }, { data: quizzes }] = await Promise.all([
    supabase
      .from("competitions")
      .select("id, title, format, status, session_id, quiz_id, max_participants, created_at, results_published, competition_registrations(id, status), competition_access_codes(count), quizzes(title)")
      .eq("organization_id", org.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("quizzes").select("id, title").eq("organization_id", org.id).order("title").limit(200),
  ]);

  const allRows = ((comps ?? []) as unknown as CompetitionRow[]);
  const rows = allRows.filter((c) => {
    if (sp.status && c.status !== sp.status) return false;
    if (sp.q && !c.title.toLowerCase().includes(sp.q.toLowerCase())) return false;
    return true;
  });
  const live = allRows.filter((c) => c.status === "live" || c.status === "paused");
  const participants = allRows.reduce(
    (total, c) => total + (c.competition_registrations ?? []).filter((r) => r.status !== "removed").length,
    0,
  );

  const metricItems = [
    { label: "Total competitions", value: allRows.length },
    { label: "Live or paused", value: live.length, tone: (live.length > 0 ? "emerald" : "muted") as "emerald" | "muted" },
    { label: "Registered participants", value: participants },
    ...(resultsEnabled
      ? [{ label: "Results published", value: allRows.filter((c) => c.results_published).length, tone: "gold" as const }]
      : []),
  ];

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Competitions · Live Events"
        title="Live competitions"
        description={
          codeEnabled
            ? `Competitions hosted by ${org.name}. Join codes, participants, and live host rooms connect directly to the public competition portal.`
            : `Competitions hosted by ${org.name}. Enable the Assessment Code module to manage admission codes.`
        }
        badge={live.length > 0 ? <Badge tone="green">{live.length} live</Badge> : undefined}
        actions={
          <>
            <ButtonLink href="/dashboard/competitions/areas-of-concentration" variant="outline" className="text-xs">
              Areas of concentration
            </ButtonLink>
            {resultsEnabled && (
              <ButtonLink href="/dashboard/competitions/rankings" variant="outline" className="text-xs">
                Rankings &amp; results
              </ButtonLink>
            )}
            {canCreate && configEnabled && (
              <ButtonLink href="#new-competition" variant="primary" className="text-xs">
                New competition
              </ButtonLink>
            )}
          </>
        }
      />

      {sp.ok && (
        <p className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          {sp.ok === "created" ? "Competition created with a fresh admission code." : `Competition marked ${sp.ok}.`}
        </p>
      )}
      {sp.e && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {sp.e === "forbidden"
            ? "Your role cannot change competitions in this organization."
            : sp.e === "title"
              ? "Give the competition a title."
              : sp.e === "quiz"
                ? "Choose a quiz that belongs to this organization."
                : sp.e === "not_draft"
                  ? "Only draft competitions can be deleted."
                  : "That competition could not be found in your organization."}
        </p>
      )}

      <DashboardMetricStrip items={metricItems} />

      {live.length > 0 && !sp.status && !sp.q && (
        <div className="grid gap-3 lg:grid-cols-2">
          {live.slice(0, 2).map((c) => {
            const regCount = (c.competition_registrations ?? []).filter((r) => r.status !== "removed").length;
            return (
              <Card key={c.id} className="flex flex-wrap items-center justify-between gap-4 border-evergreen-700/25 bg-[#f7faf8] p-4 sm:px-5">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge tone={c.status === "live" ? "green" : "amber"}>
                      {c.status === "live" ? "Live now" : "Paused"}
                    </Badge>
                    <span className="tabular-nums text-xs text-ink-soft">{regCount} registered</span>
                  </div>
                  <p className="mt-1.5 truncate font-display text-[15px] font-semibold text-[#062518]">{c.title}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {c.session_id && (
                    <ButtonLink href={`/dashboard/sessions/${c.session_id}/host`} variant="primary" className="h-9 px-3 py-1 text-xs">
                      Host console
                    </ButtonLink>
                  )}
                  <ButtonLink href={`/dashboard/competitions/${c.id}`} variant="outline" className="h-9 px-3 py-1 text-xs">
                    Details
                  </ButtonLink>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <DashboardTableContainer
        title="All competitions"
        subtitle={`${rows.length} matching competition${rows.length === 1 ? "" : "s"}`}
        toolbar={
          <form method="get" className="flex flex-wrap items-center gap-2">
            <div className="min-w-[220px] flex-1">
              <Input
                name="q"
                defaultValue={sp.q ?? ""}
                placeholder="Search competition title…"
                aria-label="Search competitions"
                className="h-9 py-1 text-xs"
              />
            </div>
            <Select name="status" defaultValue={sp.status ?? ""} className="h-9 w-40 py-1 text-xs" aria-label="Status">
              <option value="">All statuses</option>
              <option value="draft">Draft</option>
              <option value="published">Published</option>
              <option value="scheduled">Scheduled</option>
              <option value="live">Live</option>
              <option value="paused">Paused</option>
              <option value="ended">Ended</option>
            </Select>
            <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">Apply</Button>
            {(sp.q || sp.status) && (
              <Link href="/dashboard/competitions" className="px-1.5 text-xs font-medium text-evergreen-800 underline underline-offset-2">
                Clear
              </Link>
            )}
          </form>
        }
      >
        {rows.length === 0 ? (
          <div className="p-6">
            <DashboardEmptyState
              icon={<Trophy className="h-5 w-5" />}
              title={sp.q || sp.status ? "No competitions match these filters" : "No competitions yet"}
              description={
                sp.q || sp.status
                  ? "Try another search or clear the filters."
                  : "Create a competition for your institution, share its admission code, and run it from the live host console."
              }
            />
          </div>
        ) : (
          <>
            <DataTable
              head={codeEnabled ? ["Competition", "Format", "Participants", "Admission codes", "Status", "Actions"] : ["Competition", "Format", "Participants", "Status", "Actions"]}
              label="Organization competitions"
            >
              {rows.slice((page - 1) * pageSize, page * pageSize).map((c) => {
                const codeCount = relationCount(c.competition_access_codes);
                const regCount = (c.competition_registrations ?? []).filter((r) => r.status !== "removed").length;
                return (
                  <tr key={c.id} className="align-middle">
                    <td>
                      <Link
                        href={`/dashboard/competitions/${c.id}`}
                        className="font-semibold text-[#062518] underline-offset-2 hover:text-evergreen-800 hover:underline"
                      >
                        {c.title}
                      </Link>
                      <span className="mt-0.5 block text-xs text-ink-soft">
                        {c.quizzes?.title ? `Quiz: ${c.quizzes.title} · ` : ""}Created {fmtDate(c.created_at)}
                      </span>
                    </td>
                    <td className="text-xs text-ink-soft">{FORMAT_LABELS[c.format] ?? c.format}</td>
                    <td className="tabular-nums text-xs font-medium text-[#062518]">
                      {regCount === 0 ? "—" : regCount}
                    </td>
                    {codeEnabled && (
                      <td className="text-xs">
                        {codeCount ? (
                          <Link
                            href={`/dashboard/competitions/${c.id}`}
                            className="font-medium text-evergreen-800 underline-offset-2 hover:underline"
                          >
                            {codeCount} code{codeCount === 1 ? "" : "s"}
                          </Link>
                        ) : (
                          <span className="text-ink-soft">none</span>
                        )}
                      </td>
                    )}
                    <td>
                      <Badge tone={STATUS_TONE[c.status] ?? "gray"}>{c.status}</Badge>
                    </td>
                    <td>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-medium">
                        {c.session_id && (
                          <Link href={`/dashboard/sessions/${c.session_id}/host`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
                            Host
                          </Link>
                        )}
                        <Link href={`/dashboard/competitions/${c.id}`} className="text-evergreen-800 underline-offset-2 hover:underline">
                          Details
                        </Link>
                        {canCreate && c.status === "draft" && (
                          <form action={setOrgCompetitionStatus}>
                            <input type="hidden" name="id" value={c.id} />
                            <input type="hidden" name="status" value="published" />
                            <button className="text-amber-800 underline-offset-2 hover:underline">Publish</button>
                          </form>
                        )}
                        {isManager && c.status === "draft" && (
                          <form action={deleteDraftCompetition}>
                            <input type="hidden" name="id" value={c.id} />
                            <button className="text-red-700 underline-offset-2 hover:underline">Delete</button>
                          </form>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </DataTable>
            <div className="border-t border-evergreen-950/[0.06] px-4 py-2">
              <PageNavigation
                page={page}
                pageSize={pageSize}
                total={rows.length}
                pathname="/dashboard/competitions"
                query={{ q: sp.q, status: sp.status }}
                label="competitions"
              />
            </div>
          </>
        )}
      </DashboardTableContainer>

      {canCreate && configEnabled && (
        <DashboardDisclosure
          id="new-competition"
          title="Create a new competition"
          description={`Creates a draft inside ${org.name} with a fresh admission code.`}
          icon={<Plus className="h-4 w-4" />}
          defaultOpen={allRows.length === 0}
          className="scroll-mt-24"
        >
          <form action={createOrgCompetition} className="grid gap-4 sm:grid-cols-2">
            <Field label="Title" className="sm:col-span-2">
              <Input name="title" required maxLength={160} placeholder="Inter-house mathematics challenge" />
            </Field>
            <Field label="Format">
              <Select name="format" defaultValue="live_synchronous">
                {COMPETITION_FORMATS.map((f) => (
                  <option key={f.value} value={f.value}>{f.label}</option>
                ))}
              </Select>
            </Field>
            <Field label="Quiz (optional)" hint="Questions come from the selected quiz's bank.">
              <Select name="quiz_id" defaultValue="">
                <option value="">No quiz attached</option>
                {(quizzes ?? []).map((q) => (
                  <option key={q.id} value={q.id}>{q.title}</option>
                ))}
              </Select>
            </Field>
            <Field label="Description" className="sm:col-span-2">
              <Input name="description" maxLength={1000} placeholder="Short description shown to participants" />
            </Field>
            <div className="sm:col-span-2">
              <Button type="submit" className="text-xs">Create draft competition</Button>
            </div>
          </form>
        </DashboardDisclosure>
      )}
    </div>
  );
}
