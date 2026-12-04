import { AdminBreadcrumbs, AdminExamsSubNav } from "@/components/admin/AdminPage";
import { Badge, Button, PageTitle, Select, StatCard } from "@/components/ui";
import { PageNavigation } from "@/components/PageNavigation";
import { requireSuperAdmin } from "@/lib/auth";
import { authoritativeAttemptDeadline } from "@/lib/examSecurity";
import { presenceConnection } from "@/lib/presence";
import { chunkIds, parsePageParam } from "@/lib/requestUtils";
import { createAdminClient } from "@/lib/supabase/server";
import { Activity, Eye, Pause, Play, TriangleAlert, Users, Video } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { enterOrgWorkspace } from "../../actions/orgs";
import { Notice, Section, StatusBadge, Table } from "../../ui";
import { authorizeSecurityRecoveryAsAdmin, pauseAttemptAsAdmin, pauseExamAsAdmin, reviewProctoringIncidentAsAdmin } from "../actions";
import { SecurityIncidentsPanel } from "@/components/exam/SecurityIncidentsPanel";
import { listSecurityIncidents } from "@/lib/examSecurityServer";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Examination monitoring" };
export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  incident_reviewed: "Proctoring incident review saved.",
  status: "Invalid incident review status.",
  incident: "That incident no longer exists.",
  failed: "The request could not be completed.",
  exam_paused: "Assessment paused — every active attempt is frozen and blocked from composing.",
  exam_resumed: "Assessment resumed — individually paused students stay paused until resumed.",
  student_paused: "Student paused — only this attempt is frozen; everyone else continues.",
  student_resumed: "Student resumed with their preserved remaining time.",
  exam: "Examination not found.",
  attempt: "Attempt not found.",
  not_open: "Only an open examination can be paused.",
  not_paused: "That examination is not paused.",
  not_in_progress: "Only an attempt in progress can be paused or resumed.",
};

interface AttemptRow {
  id: string;
  exam_id: string;
  started_at: string;
  submitted_at: string | null;
  status: string;
  extension_minutes: number;
  pause_reasons: string[] | null;
  paused_at: string | null;
  security_deadline_at?: string | null;
  lockdown_verified?: boolean;
  lockdown_platform?: string | null;
  lockdown_app_version?: string | null;
  exam_candidates: { full_name: string; candidate_ref: string | null } | null;
  exams: { title: string; duration_minutes: number; ends_at: string | null; quiz_id: string | null; organization_id: string } | null;
  exam_answers: { count: number }[];
}

const ATTEMPTS_PAGE_SIZE = 25;
const INCIDENTS_PAGE_SIZE = 25;

export default async function ExaminationMonitoringPage({
  searchParams,
}: {
  searchParams: Promise<{
    exam?: string;
    severity?: string;
    incident?: string;
    a_page?: string;
    i_page?: string;
    ok?: string;
    e?: string;
    security_ok?: string;
    security_error?: string;
  }>;
}) {
  await requireSuperAdmin();
  const [{ dateTime: fmtDateTime }, sp] = await Promise.all([requestFormatter(null), searchParams]);
  const attemptPage = parsePageParam(sp.a_page);
  const incidentPage = parsePageParam(sp.i_page);
  const admin = createAdminClient();

  let attemptQuery = admin
    .from("exam_attempts")
    .select(
      "id, exam_id, started_at, submitted_at, status, extension_minutes, pause_reasons, paused_at, security_deadline_at, lockdown_verified, lockdown_platform, lockdown_app_version, exam_candidates(full_name, candidate_ref), exams(title, duration_minutes, ends_at, quiz_id, organization_id), exam_answers(count)",
      { count: "exact" },
    )
    .order("started_at", { ascending: false })
    .range((attemptPage - 1) * ATTEMPTS_PAGE_SIZE, attemptPage * ATTEMPTS_PAGE_SIZE - 1);
  if (sp.exam) attemptQuery = attemptQuery.eq("exam_id", sp.exam);

  let activeCountQuery = admin
    .from("exam_attempts")
    .select("id", { count: "exact", head: true })
    .eq("status", "in_progress");
  if (sp.exam) activeCountQuery = activeCountQuery.eq("exam_id", sp.exam);

  let incidentQuery = admin
    .from("proctoring_incidents")
    .select(
      "id, exam_id, type, note, severity, status, created_at, exams(title, organization_id, organizations(name)), exam_candidates(full_name), reporter:profiles!proctoring_incidents_reported_by_fkey(email), reviewer:profiles!proctoring_incidents_reviewed_by_fkey(email)",
      { count: "exact" },
    )
    .order("created_at", { ascending: false })
    .range((incidentPage - 1) * INCIDENTS_PAGE_SIZE, incidentPage * INCIDENTS_PAGE_SIZE - 1);
  if (sp.exam) incidentQuery = incidentQuery.eq("exam_id", sp.exam);
  if (sp.severity) incidentQuery = incidentQuery.eq("severity", sp.severity);
  if (sp.incident) incidentQuery = incidentQuery.eq("status", sp.incident);

  let openIncidentCountQuery = admin
    .from("proctoring_incidents")
    .select("id", { count: "exact", head: true })
    .eq("status", "open");
  if (sp.exam) openIncidentCountQuery = openIncidentCountQuery.eq("exam_id", sp.exam);
  if (sp.severity) openIncidentCountQuery = openIncidentCountQuery.eq("severity", sp.severity);

  const safeList = async <T,>(
    query: PromiseLike<{ data: T[] | null; count?: number | null; error?: unknown }>,
  ): Promise<{ data: T[]; count: number | null; degraded: boolean }> => {
    let timer: ReturnType<typeof setTimeout> | null = null;
    try {
      const res = await Promise.race([
        Promise.resolve(query),
        new Promise<{ data: null; count: null; error: { message: string } }>((resolve) => {
          timer = setTimeout(() => resolve({ data: null, count: null, error: { message: "timeout" } }), 6_500);
        }),
      ]);
      if (res.error) return { data: [], count: null, degraded: true };
      return { data: res.data ?? [], count: res.count ?? null, degraded: false };
    } catch {
      return { data: [], count: null, degraded: true };
    } finally {
      if (timer) clearTimeout(timer);
    }
  };

  const [examsResult, attemptsResult, incidentsResult, activeCountRes, openIncidentCountRes, securityIncidents] = await Promise.all([
    safeList(admin.from("exams").select("id, title, status, paused_at, organization_id, settings, organizations(name)").order("created_at", { ascending: false }).limit(300)),
    safeList(attemptQuery),
    safeList(incidentQuery),
    safeList(activeCountQuery),
    safeList(openIncidentCountQuery),
    listSecurityIncidents(admin, { examId: sp.exam || null }),
  ]);
  const exams = examsResult.data;
  const rawAttempts = attemptsResult.data;
  const attemptsTotal = attemptsResult.count ?? rawAttempts.length;
  const incidents = incidentsResult.data;
  const incidentsTotal = incidentsResult.count ?? incidents.length;
  const attempts = (rawAttempts ?? []) as unknown as AttemptRow[];

  // Live connection state per attempt: heartbeats (exam_presence) plus the
  // server-validated pause-credit ledger (exam_connection_events). Read-only;
  // supervisors see who is online, whose timer is paused for a connectivity
  // problem, and how much pause time the server has credited automatically.
  const activeIds = attempts.filter((a) => a.status === "in_progress").map((a) => a.id);
  const [presenceRows, creditRows] = await Promise.all([
    activeIds.length
      ? Promise.all(
          chunkIds(activeIds).map((batch) =>
            admin.from("exam_presence").select("attempt_id, last_seen_at, pending_saves, unconfirmed_lost_at").in("attempt_id", batch),
          ),
        ).then((batches) => batches.flatMap((b) => b.data ?? []))
      : Promise.resolve([] as unknown[]),
    activeIds.length
      ? Promise.all(
          chunkIds(activeIds).map((batch) =>
            admin.from("exam_connection_events").select("attempt_id, credit_ms").in("attempt_id", batch),
          ),
        ).then((batches) => batches.flatMap((b) => b.data ?? []))
      : Promise.resolve([] as unknown[]),
  ]);
  const presenceBy = new Map(
    (presenceRows as { attempt_id: string; last_seen_at: string | null; pending_saves: number | null; unconfirmed_lost_at: string | null }[])
      .map((row) => [row.attempt_id, row]),
  );
  const creditBy = new Map<string, number>();
  for (const row of creditRows as { attempt_id: string; credit_ms: number | null }[]) {
    creditBy.set(row.attempt_id, (creditBy.get(row.attempt_id) ?? 0) + Math.max(0, Number(row.credit_ms ?? 0)));
  }
  const activeAttempts = attempts.filter((a) => a.status === "in_progress");
  const activeTotal = activeCountRes.count ?? activeAttempts.length;
  const openIncidentsTotal =
    sp.incident && sp.incident !== "open"
      ? 0
      : (openIncidentCountRes.count ?? incidents.filter((i) => i.status === "open").length);
  const backParams = new URLSearchParams();
  if (sp.exam) backParams.set("exam", sp.exam);
  if (sp.severity) backParams.set("severity", sp.severity);
  if (sp.incident) backParams.set("incident", sp.incident);
  if (attemptPage > 1) backParams.set("a_page", String(attemptPage));
  if (incidentPage > 1) backParams.set("i_page", String(incidentPage));
  const back = `/admin/examinations/monitoring${backParams.toString() ? `?${backParams}` : ""}`;
  const now = Date.now();
  const overdue = activeAttempts.filter((a) => a.exams && authoritativeAttemptDeadline(a.exams, a, now).getTime() < now).length;
  const pausedExams = (exams ?? []).filter((e) => e.status === "paused");

  return (
    <>
      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Examinations", href: "/admin/examinations" }, { label: "Monitoring" }]} />
      <PageTitle
        eyebrow="Examinations · Live Supervision & Pause Control"
        title="Examination monitoring"
        subtitle="Live candidate progress, server deadlines, saved-answer volume and human-reviewed proctoring incidents. Incidents are observations for review, never automatic proof of misconduct."
      />
      <AdminExamsSubNav active="monitoring" />

      <Notice ok={sp.ok} e={sp.e} messages={MESSAGES} />
      {sp.security_ok && (
        <p role="status" className="mb-4 rounded-lg bg-evergreen-50 px-4 py-3 text-sm text-evergreen-900">
          {sp.security_ok === "continue"
            ? "Examination continued with the same attempt and the server-recorded remaining time."
            : "Examination restarted as a new attempt; the previous attempt and audit history are preserved."}
        </p>
      )}
      {sp.security_error && (
        <p role="alert" className="mb-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
          {sp.security_error === "invalid" ? "The security recovery request was invalid." : sp.security_error}
        </p>
      )}

      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Attempts in progress" value={activeTotal} icon={<Activity className="h-5 w-5" />} />
        <StatCard label="Total attempts" value={attemptsTotal} icon={<Users className="h-5 w-5" />} />
        <StatCard label="Past deadline (page)" value={overdue} icon={<TriangleAlert className="h-5 w-5" />} />
        <StatCard label="Open incidents" value={openIncidentsTotal} icon={<Eye className="h-5 w-5" />} />
      </div>

      <form method="get" className="mb-5 flex flex-wrap items-end gap-2">
        <Select name="exam" defaultValue={sp.exam ?? ""} className="min-w-[260px]" aria-label="Examination">
          <option value="">All examinations</option>
          {(exams ?? []).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </Select>
        <Select name="severity" defaultValue={sp.severity ?? ""} className="w-44" aria-label="Incident severity">
          <option value="">All severities</option>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </Select>
        <Select name="incident" defaultValue={sp.incident ?? ""} className="w-48" aria-label="Incident status">
          <option value="">All incident states</option>
          <option value="open">Open</option>
          <option value="investigating">Investigating</option>
          <option value="valid">Valid</option>
          <option value="invalid">Invalid</option>
        </Select>
        <Button type="submit" variant="outline">Filter</Button>
        {(sp.exam || sp.severity || sp.incident) && (
          <Link href="/admin/examinations/monitoring" className="pb-2 font-medium text-evergreen-700 underline-offset-2 hover:underline">Reset</Link>
        )}
        <Link href={back} className="pb-2 font-medium text-evergreen-700 underline-offset-2 hover:underline">↻ Refresh</Link>
      </form>

      <Section title="Proctoring rooms">
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {(exams ?? [])
            .filter((e) => Boolean((e.settings as Record<string, unknown> | null)?.proctoring))
            .slice(0, 12)
            .map((e) => (
              <div key={e.id} className="rounded-2xl border border-evergreen-900/15 bg-paper p-4">
                <p className="font-semibold text-evergreen-950">{e.title}</p>
                <p className="mt-1 text-xs text-ink-soft">{(e.organizations as unknown as { name?: string } | null)?.name} · {e.status}{Boolean((e.settings as Record<string, unknown>)?.require_screen_share) ? " · screen share required" : ""}</p>
                <form action={enterOrgWorkspace} className="mt-3">
                  <input type="hidden" name="organization_id" value={e.organization_id} />
                  <input type="hidden" name="next" value={`/dashboard/exams/${e.id}/proctor`} />
                  <Button type="submit" variant="gold" className="px-3 py-2 text-xs">
                    <Video className="h-3.5 w-3.5" aria-hidden="true" /> Open proctoring room
                  </Button>
                </form>
              </div>
            ))}
          {(exams ?? []).every((e) => !Boolean((e.settings as Record<string, unknown> | null)?.proctoring)) && (
            <p className="text-sm text-ink-soft">No examinations currently have video proctoring enabled.</p>
          )}
        </div>
      </Section>

      <Section title="Assessment pause control">
        {pausedExams.length === 0 ? (
          <p className="text-sm text-ink-soft">No examination is currently paused. Pausing freezes every active attempt of one examination (timers, composition) and students see an ASSESSMENT PAUSED notice; resuming restores each student&apos;s preserved remaining time. Individually paused students stay paused until resumed.</p>
        ) : (
          <div className="grid gap-3 md:grid-cols-2">
            {pausedExams.map((e) => (
              <div key={e.id} className="rounded-2xl border border-amber-500/40 bg-amber-50 p-4">
                <p className="inline-flex items-center gap-1.5 font-semibold text-evergreen-950">
                  <Pause className="h-3.5 w-3.5 text-amber-800" aria-hidden="true" /> {e.title}
                </p>
                <p className="mt-1 text-xs text-ink-soft">Paused{(e as { paused_at?: string | null }).paused_at ? ` since ${fmtDateTime((e as { paused_at: string }).paused_at)}` : ""} · all active attempts frozen</p>
                <form action={pauseExamAsAdmin} className="mt-3">
                  <input type="hidden" name="exam_id" value={e.id} />
                  <input type="hidden" name="pause_action" value="resume" />
                  <input type="hidden" name="back" value={back} />
                  <Button type="submit" className="px-3 py-2 text-xs">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" /> Resume assessment
                  </Button>
                </form>
              </div>
            ))}
          </div>
        )}
        {sp.exam && (exams ?? []).filter((e) => e.id === sp.exam && e.status === "open").map((e) => (
          <form action={pauseExamAsAdmin} className="mt-3 inline-flex items-center gap-3" key={e.id}>
            <input type="hidden" name="exam_id" value={e.id} />
            <input type="hidden" name="pause_action" value="pause" />
            <input type="hidden" name="back" value={back} />
            <Button type="submit" variant="outline" className="px-3 py-2 text-xs">
              <Pause className="h-3.5 w-3.5" aria-hidden="true" /> Pause “{e.title}” for everyone
            </Button>
            <span className="text-xs text-ink-soft">Freezes all active attempts immediately; no answer is lost.</span>
          </form>
        ))}
      </Section>

      <Section title="Candidate attempts">
        {attempts.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-evergreen-900/30 bg-paper px-6 py-10 text-center text-sm text-ink-soft">No attempts match.</p>
        ) : (
          <Table head={["Candidate / examination", "Started", "Server deadline", "Connection", "Pause", "Saved answers", "Extension", "Status", "Actions"]}>
            {attempts.map((a) => {
              const deadline = a.exams ? authoritativeAttemptDeadline(a.exams, a, now) : null;
              const remaining = deadline ? Math.ceil((deadline.getTime() - now) / 60000) : null;
              const presence = presenceBy.get(a.id);
              const conn = a.status === "in_progress" ? presenceConnection(presence?.last_seen_at ?? null, now) : null;
              const lostSince = presence?.unconfirmed_lost_at ? Date.parse(presence.unconfirmed_lost_at) : null;
              const lostMin = lostSince !== null && Number.isFinite(lostSince) ? Math.max(0, Math.round((now - lostSince) / 60000)) : null;
              const creditedMin = Math.round((creditBy.get(a.id) ?? 0) / 60000);
              return (
                <tr key={a.id}>
                  <td>
                    <span className="font-medium">{a.exam_candidates?.full_name ?? "Candidate"}</span>
                    <span className="block text-xs text-ink-soft">{a.exams?.title}{a.exam_candidates?.candidate_ref ? ` · ${a.exam_candidates.candidate_ref}` : ""}</span>
                    <span className="mt-1 flex flex-wrap gap-1">
                      {a.lockdown_verified ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
                          Verified Secure App ({a.lockdown_platform ?? "desktop"})
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-stone-100 px-2 py-0.5 text-[10px] font-medium text-stone-600">
                          Standard Browser
                        </span>
                      )}
                    </span>
                  </td>
                  <td className="text-ink-soft">{fmtDateTime(a.started_at)}</td>
                  <td>{deadline ? fmtDateTime(deadline.toISOString()) : "—"}<span className="block text-xs text-ink-soft">{a.status === "in_progress" && remaining !== null ? (remaining < 0 ? `${Math.abs(remaining)} min overdue` : `${remaining} min left`) : a.submitted_at ? `Submitted ${fmtDateTime(a.submitted_at)}` : ""}</span></td>
                  <td>
                    {conn === null ? <span className="text-xs text-ink-soft">—</span> : conn === "online" ? (
                      <span className="text-xs font-semibold text-evergreen-700">● Online</span>
                    ) : conn === "idle" ? (
                      <span className="text-xs font-semibold text-amber-600">● Reconnecting</span>
                    ) : (
                      <span className="text-xs font-semibold text-red-700">● Connection lost{lostMin !== null && lostMin > 0 ? ` · ${lostMin} min · timer paused on return` : ""}</span>
                    )}
                    <span className="block text-xs text-ink-soft">
                      {a.status === "in_progress" ? (
                        <>
                          {presence?.last_seen_at ? `Heartbeat ${fmtDateTime(presence.last_seen_at)}` : "No heartbeat yet"}
                          {Number(presence?.pending_saves ?? 0) > 0 ? ` · ${presence?.pending_saves} answer(s) syncing` : ""}
                          {creditedMin > 0 ? ` · +${creditedMin} min pause credited` : ""}
                        </>
                      ) : ""}
                    </span>
                  </td>
                  <td>
                    {a.status === "in_progress" && (a.pause_reasons ?? []).length > 0 ? (
                      <>
                        <Badge tone="amber">
                          <Pause className="h-3 w-3" aria-hidden="true" />{" "}
                          {(a.pause_reasons ?? []).includes("assessment") ? "Assessment" : ""}{(a.pause_reasons ?? []).includes("assessment") && (a.pause_reasons ?? []).includes("student") ? " + " : ""}{(a.pause_reasons ?? []).includes("student") ? "Individual" : ""}
                        </Badge>
                        {a.paused_at && <span className="mt-1 block text-xs text-ink-soft">since {fmtDateTime(a.paused_at)} · timer frozen</span>}
                      </>
                    ) : <span className="text-xs text-ink-soft">—</span>}
                  </td>
                  <td className="tabular-nums">{a.exam_answers[0]?.count ?? 0}</td>
                  <td>{Number(a.extension_minutes) > 0 ? <Badge tone="gold">+{a.extension_minutes} min</Badge> : "—"}</td>
                  <td><StatusBadge status={a.status} /></td>
                  <td>
                    <div className="flex flex-wrap gap-x-3 gap-y-1">
                      <Link href={`/admin/examinations/time-limits?exam=${a.exam_id}`} className="font-medium text-evergreen-700 hover:underline">Time / extension</Link>
                      <Link href={`/admin/examinations/candidates?exam=${a.exam_id}`} className="font-medium text-evergreen-700 hover:underline">Candidates</Link>
                      {a.status === "in_progress" && a.exams?.organization_id && (
                        <form action={enterOrgWorkspace} className="inline">
                          <input type="hidden" name="organization_id" value={a.exams.organization_id} />
                          <input type="hidden" name="next" value={`/dashboard/exams/${a.exam_id}/monitor`} />
                          <button type="submit" className="font-medium text-evergreen-700 hover:underline">Live supervision</button>
                        </form>
                      )}
                      {a.status === "in_progress" && ((a.pause_reasons ?? []).includes("student") ? (
                        <form action={pauseAttemptAsAdmin} className="inline">
                          <input type="hidden" name="attempt_id" value={a.id} />
                          <input type="hidden" name="pause_action" value="resume" />
                          <input type="hidden" name="back" value={back} />
                          <button type="submit" className="inline-flex items-center gap-1 font-medium text-evergreen-700 hover:underline">
                            <Play className="h-3 w-3" aria-hidden="true" /> Resume student
                          </button>
                        </form>
                      ) : (
                        <form action={pauseAttemptAsAdmin} className="inline">
                          <input type="hidden" name="attempt_id" value={a.id} />
                          <input type="hidden" name="pause_action" value="pause" />
                          <input type="hidden" name="back" value={back} />
                          <button type="submit" className="inline-flex items-center gap-1 font-medium text-amber-700 hover:underline">
                            <Pause className="h-3 w-3" aria-hidden="true" /> Pause student
                          </button>
                        </form>
                      ))}
                      {a.status !== "in_progress" && <Link href={`/admin/examinations/results?exam=${a.exam_id}`} className="font-medium text-evergreen-700 hover:underline">Result</Link>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        <PageNavigation
          page={attemptPage}
          pageSize={ATTEMPTS_PAGE_SIZE}
          total={attemptsTotal}
          pathname="/admin/examinations/monitoring"
          pageParam="a_page"
          query={{
            exam: sp.exam,
            severity: sp.severity,
            incident: sp.incident,
            i_page: incidentPage > 1 ? String(incidentPage) : undefined,
          }}
          label="attempts"
        />
      </Section>

      <Section title="Security interruptions requiring administrator authorization">
        <SecurityIncidentsPanel
          incidents={securityIncidents}
          action={authorizeSecurityRecoveryAsAdmin}
          canManage
          showOrganization
          formatDateTime={fmtDateTime}
        />
      </Section>

      <Section title="Proctoring incidents requiring human review">
        {(incidents ?? []).length === 0 ? (
          <p className="rounded-2xl border border-dashed border-evergreen-900/30 bg-paper px-6 py-10 text-center text-sm text-ink-soft">No proctoring incidents match.</p>
        ) : (
          <Table head={["Recorded", "Candidate / examination", "Observation", "Severity", "Reported by", "Review"]}>
            {(incidents ?? []).map((i) => {
              const exam = i.exams as unknown as { title: string; organizations: { name: string } | null } | null;
              return (
                <tr key={i.id}>
                  <td className="text-ink-soft">{fmtDateTime(i.created_at)}</td>
                  <td><span className="font-medium">{(i.exam_candidates as unknown as { full_name?: string } | null)?.full_name ?? "Unassigned"}</span><span className="block text-xs text-ink-soft">{exam?.title} · {exam?.organizations?.name}</span></td>
                  <td>{String(i.type).replace(/_/g, " ")}{i.note ? <span className="block text-xs text-ink-soft">{i.note}</span> : null}</td>
                  <td><Badge tone={i.severity === "high" ? "red" : i.severity === "medium" ? "amber" : "gray"}>{i.severity}</Badge></td>
                  <td className="text-ink-soft">{(i.reporter as unknown as { email?: string } | null)?.email ?? "System"}</td>
                  <td>
                    <form action={reviewProctoringIncidentAsAdmin} className="flex min-w-[210px] gap-2">
                      <input type="hidden" name="incident_id" value={i.id} />
                      <input type="hidden" name="back" value={back} />
                      <Select name="status" defaultValue={i.status} aria-label="Incident review status">
                        <option value="open">Open</option>
                        <option value="investigating">Investigating</option>
                        <option value="valid">Valid concern</option>
                        <option value="invalid">Dismissed / invalid</option>
                      </Select>
                      <Button type="submit" variant="outline" className="px-3 py-2 text-xs">Save</Button>
                    </form>
                    {(i.reviewer as unknown as { email?: string } | null)?.email && <span className="mt-1 block text-xs text-ink-soft">Reviewed by {(i.reviewer as unknown as { email?: string }).email}</span>}
                  </td>
                </tr>
              );
            })}
          </Table>
        )}
        <PageNavigation
          page={incidentPage}
          pageSize={INCIDENTS_PAGE_SIZE}
          total={incidentsTotal}
          pathname="/admin/examinations/monitoring"
          pageParam="i_page"
          query={{
            exam: sp.exam,
            severity: sp.severity,
            incident: sp.incident,
            a_page: attemptPage > 1 ? String(attemptPage) : undefined,
          }}
          label="incidents"
        />
      </Section>
    </>
  );
}
