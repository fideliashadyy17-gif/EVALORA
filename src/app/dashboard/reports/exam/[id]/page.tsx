import { RichContent } from "@/components/RichContent";
import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { ExamDetailSubNav } from "@/components/dashboard/InternalNav";
import { Badge, ButtonLink, Card, DataTable, StatCard } from "@/components/ui";
import { ExportButton, PrintButton } from "@/components/ExportTools";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperateMany } from "@/lib/operationalAccess";
import { firstRel, UUID_RE } from "@/lib/requestUtils";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/utils";
import { resolveAssessmentConfig } from "@/lib/assessmentConfig";
import { passMarkFrom } from "@/lib/examFeedback";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MypExportButton } from "@/components/myp/MypExportButton";
import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { isAttemptEligibleForPaperPdf } from "@/lib/candidatePaper";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Examination report" };
export const dynamic = "force-dynamic";

export default async function ExamReportPage({ params }: { params: Promise<{ id: string }> }) {
  const ctx = await requireUser();
  const [{ id }, supabase] = await Promise.all([params, createClient()]);
  if (!UUID_RE.test(id)) notFound();
  const org = activeOrg(ctx)!;
  // Configured date, time and number profile (Platform Control Center →
  // Presentation), resolved once per request from the session's own organization.
  const [
    { dateTime: fmtDateTime },
    { canExport, canViewCodes },
    { data: exam },
    assessmentCfg,
    { data: hintUsage },
    { data: attempts },
    { count: candidateTotal },
  ] = await Promise.all([
    requestFormatter(org?.id ?? null),
    canOperateMany(ctx, org.id, {
      canExport: { permission: "reports.export", module: "exam_reports" },
      canViewCodes: { permission: "candidate_links.edit", module: "exam_share_codes" },
    }),
    supabase.from("exams").select("id, title, access_code, quiz_id, settings, deleted_at").eq("id", id).eq("organization_id", org.id).maybeSingle(),
    resolveAssessmentConfig(org.id),
    supabase.from("exam_hint_usage").select("attempt_id, question_id").eq("exam_id", id),
    supabase
      .from("exam_attempts")
      .select("id, status, score, max_score, submitted_at, exam_candidates(full_name, candidate_ref), exam_answers(question_id, is_correct, points_awarded)")
      .eq("exam_id", id)
      .order("score", { ascending: false, nullsFirst: false }),
    supabase.from("exam_candidates").select("id", { count: "exact", head: true }).eq("exam_id", id),
  ]);
  if (!exam) notFound();
  const settings = (exam.settings ?? {}) as Record<string, unknown>;
  const passMark = passMarkFrom(settings, assessmentCfg.defaultPassPercent);

  const hintsByAttempt = new Map<string, number>();
  const hintsByQuestion = new Map<string, number>();
  for (const u of hintUsage ?? []) {
    hintsByAttempt.set(u.attempt_id, (hintsByAttempt.get(u.attempt_id) ?? 0) + 1);
    hintsByQuestion.set(u.question_id, (hintsByQuestion.get(u.question_id) ?? 0) + 1);
  }

  const { data: qq } = await supabase
    .from("quiz_questions")
    .select("question_id, questions(prompt, prompt_doc, type, topic, difficulty, config)")
    .eq("quiz_id", exam.quiz_id);

  const list = attempts ?? [];
  const submitted = list.filter((a) => a.status !== "in_progress" && a.score !== null);
  const pcts = submitted.map((a) => (Number(a.score) / Math.max(1, Number(a.max_score ?? 1))) * 100);
  const avgPct = pcts.length ? pcts.reduce((s, v) => s + v, 0) / pcts.length : 0;
  const passCount = pcts.filter((p) => p >= passMark).length;

  // Single-pass O(answers) aggregation instead of O(Q * A * answers).
  const answerTotalsByQuestion = new Map<string, { answered: number; graded: number; correct: number }>();
  for (const a of list) {
    const ansList = (a.exam_answers as { question_id: string; is_correct: boolean | null }[] | null) ?? [];
    for (const x of ansList) {
      const bucket = answerTotalsByQuestion.get(x.question_id) ?? { answered: 0, graded: 0, correct: 0 };
      bucket.answered += 1;
      if (x.is_correct !== null) {
        bucket.graded += 1;
        if (x.is_correct === true) bucket.correct += 1;
      }
      answerTotalsByQuestion.set(x.question_id, bucket);
    }
  }

  const qStats = (qq ?? []).map((r) => {
    const q = (Array.isArray(r.questions) ? r.questions[0] : r.questions) as unknown as {
      prompt: string;
      prompt_doc?: import("@/lib/content").RichDoc | null;
      type: string;
      topic: string | null;
      difficulty: string;
      config: Record<string, unknown> | null;
    };
    const crit = typeof q.config?.myp_criterion === "string" ? q.config.myp_criterion : null;
    const strand = typeof q.config?.strand === "string" ? q.config.strand : null;
    const totals = answerTotalsByQuestion.get(r.question_id);
    const answered = totals?.answered ?? 0;
    const graded = totals?.graded ?? 0;
    const correct = totals?.correct ?? 0;
    return { ...q, crit, strand, question_id: r.question_id, answered, pct: graded ? Math.round((correct / graded) * 100) : null };
  });

  const csv = toCsv([
    ["Candidate", "Reference", "Status", "Score", "Max", "%", "Result", "Hints used", "Submitted"],
    ...list.map((a) => {
      const pct = a.score !== null && a.max_score ? Math.round((Number(a.score) / Number(a.max_score)) * 1000) / 10 : "";
      const cand = firstRel(a.exam_candidates as { full_name: string; candidate_ref: string | null } | { full_name: string; candidate_ref: string | null }[] | null);
      return [
        cand?.full_name ?? "",
        cand?.candidate_ref ?? "",
        a.status,
        a.score !== null ? Number(a.score) : "",
        a.max_score !== null ? Number(a.max_score) : "",
        pct,
        typeof pct === "number" ? (pct >= passMark ? "PASS" : "FAIL") : "",
        hintsByAttempt.get(a.id) ?? 0,
        a.submitted_at ?? "",
      ];
    }),
    [],
    ["Question", "Type", "Topic", "Difficulty", "Answered", "% Correct"],
    ...qStats.map((q, i) => [`Q${i + 1}`, q.type, q.topic ?? "", q.difficulty, q.answered, q.pct ?? "n/a"]),
  ]);

  // MYP reports are only meaningful when the paper is criterion-mapped. The
  // links take the same examination scope into the MYP results workspace, where
  // the configured criteria, levels and 1–7 grade are computed by one engine.
  const hasCriteria = qStats.some((q) => q.crit);
  const mypQuery = `exam=${encodeURIComponent(id)}`;

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Examinations", href: "/dashboard/exams" },
          { label: exam.title, href: `/dashboard/exams/${id}` },
          { label: "Report" },
        ]}
        eyebrow="Analytics & Evidence · Examination Report"
        title={exam.title}
        badge={
          <Badge tone={settings.results_published ? "green" : "gray"}>
            {settings.results_published ? "Published" : "Unpublished"}
          </Badge>
        }
        description={`Pass mark ${passMark}% · Results ${settings.results_published ? "published" : "not yet published"}`}
        actions={
          <div className="flex flex-wrap gap-2 print:hidden">
            <ButtonLink href={`/dashboard/exams/${id}`} variant="outline">← Examination</ButtonLink>
            {hasCriteria && (
              <>
                <ButtonLink href={`/dashboard/myp-results?${mypQuery}`} variant="outline">MYP criterion results</ButtonLink>
                {canExport && (
                  <>
                    <MypExportButton format="pdf" scope="collective" query={mypQuery} label="MYP PDF" />
                    <MypExportButton format="xlsx" scope="collective" query={mypQuery} label="MYP Excel" />
                  </>
                )}
              </>
            )}
            {canExport && <ExportButton filename={`exam-${canViewCodes ? exam.access_code : exam.id}.csv`} csv={csv} />}
            <PrintButton />
          </div>
        }
      />
      <div className="print:hidden">
        <ExamDetailSubNav examId={id} active="report" />
      </div>

      <div className="grid gap-4 sm:grid-cols-4">
        <StatCard label="Registered candidates" value={candidateTotal ?? 0} />
        <StatCard label="Submitted" value={submitted.length} hint={`${list.filter((a) => a.status === "in_progress").length} still in progress`} />
        <StatCard label="Average" value={`${avgPct.toFixed(1)}%`} />
        <StatCard label="Pass rate" value={submitted.length ? `${Math.round((passCount / submitted.length) * 100)}%` : "—"} hint={`${passCount}/${submitted.length} passed`} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Candidate results</h2>
          <div className="mt-3 max-h-[560px] overflow-y-auto scroll-slim">
            {list.length === 0 ? (
              <p className="py-3 text-sm text-ink-soft">No attempts yet.</p>
            ) : (
              <DataTable
                head={hasCriteria ? ["Candidate", "Score", "%", "Hints", "Result", "Paper", "MYP"] : ["Candidate", "Score", "%", "Hints", "Result", "Paper"]}
                label="Candidate examination results"
              >
                {list.map((a) => {
                  const pct = a.score !== null && a.max_score ? (Number(a.score) / Number(a.max_score)) * 100 : null;
                  return (
                    <tr key={a.id}>
                      <td>
                        <span className="font-medium">{firstRel(a.exam_candidates as { full_name: string } | { full_name: string }[] | null)?.full_name}</span>
                        <span className="block text-xs text-ink-soft">{a.status.replace(/_/g, " ")}{a.submitted_at ? ` · ${fmtDateTime(a.submitted_at)}` : ""}</span>
                      </td>
                      <td className="tabular-nums">{a.score !== null ? `${Number(a.score)}/${Number(a.max_score ?? 0)}` : "—"}</td>
                      <td className="tabular-nums">{pct !== null ? `${pct.toFixed(0)}%` : "—"}</td>
                      <td className="tabular-nums" title="Hint openings recorded for this candidate">{hintsByAttempt.get(a.id) ?? 0}</td>
                      <td>{pct !== null ? <Badge tone={pct >= passMark ? "green" : "red"}>{pct >= passMark ? "PASS" : "FAIL"}</Badge> : <Badge tone="gray">Pending</Badge>}</td>
                      <td className="whitespace-nowrap">
                        {isAttemptEligibleForPaperPdf(a.status) ? (
                          <CandidatePaperDownloadButton
                            mode="staff"
                            examId={id}
                            attemptId={a.id}
                            label="Download Candidate Paper (PDF)"
                            compact
                          />
                        ) : (
                          <span className="text-xs text-ink-soft">—</span>
                        )}
                      </td>
                      {hasCriteria && (
                        <td className="whitespace-nowrap">
                          <a
                            className="text-xs font-semibold text-evergreen-800 underline underline-offset-2"
                            href={`/dashboard/myp-results/${a.id}`}
                          >
                            Report
                          </a>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </DataTable>
            )}
          </div>
        </Card>

        <Card className="p-6">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Question &amp; topic analysis</h2>
          <div className="mt-3 space-y-3">
            {qStats.map((q, i) => (
              <div key={i}>
                <div className="flex items-start justify-between gap-3">
                  <p className="line-clamp-2 flex-1 text-sm font-medium"><span className="text-ink-soft">Q{i + 1}.</span> <RichContent doc={(q as { prompt_doc?: import("@/lib/content").RichDoc | null }).prompt_doc ?? null} text={q.prompt} /></p>
                  {q.pct !== null ? <Badge tone={q.pct >= 70 ? "green" : q.pct >= 40 ? "amber" : "red"}>{q.pct}%</Badge> : <Badge tone="gray">manual</Badge>}
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-evergreen-100">
                  <div className={`h-full ${(q.pct ?? 0) >= 70 ? "bg-evergreen-600" : (q.pct ?? 0) >= 40 ? "bg-gold-500" : "bg-red-500"}`} style={{ width: `${q.pct ?? 0}%` }} />
                </div>
                <p className="mt-1 text-xs text-ink-soft">{q.answered} answers · {q.difficulty}{q.topic ? ` · ${q.topic}` : ""}{q.crit ? ` · Criterion ${q.crit}${q.strand ? ` ${q.strand}` : ""}` : ""} · {hintsByQuestion.get(q.question_id) ?? 0} hint openings</p>
              </div>
            ))}
          </div>
        </Card>
      </div>
    </>
  );
}
