import { PageNavigation } from "@/components/PageNavigation";
import {
  DashboardEmptyState,
  DashboardFilterBar,
  DashboardMetricStrip,
  DashboardPageHeader,
} from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, Input, Select } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { relationCount } from "@/lib/requestUtils";
import { PenSquare, Play } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { deleteQuiz, duplicateQuiz, setQuizStatus, startSession } from "./actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Quiz Studio" };
export const dynamic = "force-dynamic";

export default async function QuizzesPage({ searchParams }: { searchParams: Promise<{ e?: string; q?: string; status?: string; page?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const { dateTime: fmtDateTime } = await requestFormatter(org?.id ?? null);
  const supabase = await createClient();
  const [{ entitlement }, perms] = await Promise.all([
    getCapabilities(supabase, ctx, org.id),
    canOperateMany(ctx, org.id, {
      canCreate: { permission: "quizzes.create", module: "quizzes" },
      canEdit: { permission: "quizzes.edit", module: "quizzes" },
      canDelete: { permission: "quizzes.delete", module: "quizzes" },
      canHost: { permission: "competitions.edit", module: "competitions" },
    }),
  ]);
  requireModule(entitlement, "quizzes", "/dashboard?e=module");
  const page = Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1);
  const pageSize = 12;
  let quizQuery = supabase
    .from("quizzes")
    .select("id, title, description, status, updated_at, quiz_questions(count), quiz_sessions(count)", { count: "exact" })
    .eq("organization_id", org.id)
    .order("updated_at", { ascending: false });
  if (sp.q?.trim()) quizQuery = quizQuery.ilike("title", `%${sp.q.trim()}%`);
  if (sp.status) quizQuery = quizQuery.eq("status", sp.status);
  const [
    { data: quizzes, count: quizTotal },
    { count: publishedQuizzes },
    { count: liveSessions },
  ] = await Promise.all([
    quizQuery.range((page - 1) * pageSize, page * pageSize - 1),
    supabase.from("quizzes").select("id", { count: "exact", head: true }).eq("organization_id", org.id).eq("status", "published"),
    supabase.from("quiz_sessions").select("id", { count: "exact", head: true }).eq("organization_id", org.id).in("status", ["lobby", "live"]),
  ]);

  return (
    <div className="space-y-6">
      <DashboardPageHeader
        eyebrow="Assessment · Studio"
        title="Quiz Studio"
        description="Assemble reusable papers and quizzes from your question bank, publish them, run live classroom sessions, or attach them to formal examinations."
        badge={<Badge tone="green">{quizTotal ?? 0} total</Badge>}
        actions={
          <>
            <ButtonLink href="/dashboard/questions" variant="outline" className="text-xs">
              Question bank
            </ButtonLink>
            {perms.canCreate && (
              <ButtonLink href="/dashboard/quizzes/new" variant="primary" className="text-xs">
                New quiz
              </ButtonLink>
            )}
          </>
        }
      />
      {sp.e === "module" && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          The Live Quizzes module is temporarily disabled platform-wide by the administrator. Existing sessions are unaffected.
        </p>
      )}

      <DashboardMetricStrip
        items={[
          { label: "Matching quizzes", value: quizTotal ?? 0 },
          { label: "Published papers", value: publishedQuizzes ?? 0, tone: "emerald" },
          { label: "Open / live sessions", value: liveSessions ?? 0, tone: (liveSessions ?? 0) > 0 ? "gold" : "muted" },
        ]}
      />

      <DashboardFilterBar>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              ["", "All statuses"],
              ["published", "Published"],
              ["draft", "Draft"],
              ["archived", "Archived"],
            ].map(([val, label]) => {
              const active = (sp.status ?? "") === val;
              const href = val
                ? `/dashboard/quizzes?status=${val}${sp.q ? `&q=${encodeURIComponent(sp.q)}` : ""}`
                : sp.q
                  ? `/dashboard/quizzes?q=${encodeURIComponent(sp.q)}`
                  : "/dashboard/quizzes";
              return (
                <Link
                  key={val || "all"}
                  href={href}
                  className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                    active
                      ? "bg-[#0b2b1e] text-white shadow-sm"
                      : "bg-white text-ink-soft ring-1 ring-evergreen-950/[0.08] hover:text-[#062518]"
                  }`}
                >
                  {label}
                </Link>
              );
            })}
          </div>
          <form method="get" className="flex flex-wrap items-center gap-2">
            {sp.status && <input type="hidden" name="status" value={sp.status} />}
            <Input
              name="q"
              defaultValue={sp.q ?? ""}
              placeholder="Search quiz title…"
              aria-label="Search quizzes"
              className="h-9 min-w-[200px] py-1 text-xs sm:w-64"
            />
            <Button type="submit" variant="outline" className="h-9 px-3 py-1 text-xs">Search</Button>
            {(sp.q || sp.status) && (
              <Link href="/dashboard/quizzes" className="text-xs font-medium text-evergreen-800 underline underline-offset-2">
                Clear
              </Link>
            )}
          </form>
        </div>
      </DashboardFilterBar>

      {(quizzes ?? []).length === 0 ? (
        <DashboardEmptyState
          icon={<PenSquare className="h-5 w-5" />}
          title={sp.q || sp.status ? "No quizzes match these filters" : "No quizzes yet"}
          description={sp.q || sp.status ? "Try another search or clear the status filter." : "Build your first quiz or examination paper from your question bank."}
          action={perms.canCreate ? <ButtonLink href="/dashboard/quizzes/new">Create your first quiz</ButtonLink> : undefined}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {(quizzes ?? []).map((q) => {
            const nQ = relationCount(q.quiz_questions);
            const nS = relationCount(q.quiz_sessions);
            return (
              <Card key={q.id} className="flex flex-col p-5 transition-colors hover:border-evergreen-700/25">
                <div className="flex items-center justify-between gap-2">
                  <Badge tone={q.status === "published" ? "green" : "gray"}>{q.status}</Badge>
                  <span className="tabular-nums text-xs font-medium text-ink-soft">
                    {nQ} Qs · {nS} session{nS === 1 ? "" : "s"}
                  </span>
                </div>
                <h2 className="mt-3 font-display text-[16.5px] font-semibold leading-snug text-[#062518]">
                  <Link href={`/dashboard/quizzes/${q.id}`} className="hover:text-evergreen-800 hover:underline underline-offset-2">
                    {q.title}
                  </Link>
                </h2>
                <p className="mt-1.5 line-clamp-2 flex-1 text-[13px] leading-relaxed text-ink-soft">
                  {q.description || "No description provided."}
                </p>
                <p className="mt-3 tabular-nums text-[11.5px] text-ink-soft">Updated {fmtDateTime(q.updated_at)}</p>

                <div className="mt-4 space-y-2.5 border-t border-evergreen-950/[0.07] pt-3.5">
                  {perms.canHost && q.status === "published" && nQ > 0 && (
                    <form action={startSession} className="flex gap-2">
                      <input type="hidden" name="quiz_id" value={q.id} />
                      <Select name="mode" aria-label="Session pacing mode" className="h-9 flex-1 py-1 text-xs">
                        <option value="synchronized">Host-paced (sync)</option>
                        <option value="self_paced">Self-paced</option>
                      </Select>
                      <Button type="submit" className="h-9 px-3 py-1 text-xs">
                        <Play className="mr-1 h-3 w-3" aria-hidden="true" /> Go live
                      </Button>
                    </form>
                  )}
                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium">
                    <Link href={`/dashboard/quizzes/${q.id}`} className="font-semibold text-evergreen-800 underline-offset-2 hover:underline">
                      {perms.canEdit ? "Edit & preview" : "Inspect"}
                    </Link>
                    {perms.canCreate && (
                      <form action={duplicateQuiz}>
                        <input type="hidden" name="id" value={q.id} />
                        <button className="text-ink-soft underline-offset-2 hover:text-[#062518] hover:underline">Duplicate</button>
                      </form>
                    )}
                    {perms.canEdit && (
                      q.status !== "published" ? (
                        <form action={setQuizStatus}>
                          <input type="hidden" name="id" value={q.id} />
                          <input type="hidden" name="status" value="published" />
                          <button className="text-amber-800 underline-offset-2 hover:underline">Publish</button>
                        </form>
                      ) : (
                        <form action={setQuizStatus}>
                          <input type="hidden" name="id" value={q.id} />
                          <input type="hidden" name="status" value="draft" />
                          <button className="text-ink-soft underline-offset-2 hover:text-[#062518] hover:underline">Unpublish</button>
                        </form>
                      )
                    )}
                    {perms.canDelete && (
                      <form action={deleteQuiz} className="ml-auto">
                        <input type="hidden" name="id" value={q.id} />
                        <button className="text-red-700 underline-offset-2 hover:underline">Delete</button>
                      </form>
                    )}
                  </div>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <PageNavigation
        page={page}
        pageSize={pageSize}
        total={quizTotal ?? 0}
        pathname="/dashboard/quizzes"
        query={{ q: sp.q, status: sp.status }}
        label="quizzes"
      />
    </div>
  );
}
