import { AdminBreadcrumbs, AdminExamsSubNav } from "@/components/admin/AdminPage";
import { Badge, Button, Card, Field, Input, PageTitle, Select, StatCard, Textarea } from "@/components/ui";
import { PageNavigation } from "@/components/PageNavigation";
import { RichContent } from "@/components/RichContent";
import { AnswerResponseView } from "@/components/AnswerResponseView";
import { assessPartsFromConfig, publicAssessParts } from "@/lib/assessParts";
import { requireSuperAdmin } from "@/lib/auth";
import type { RichDoc } from "@/lib/content";
import { parsePageParam } from "@/lib/requestUtils";
import { createAdminClient } from "@/lib/supabase/server";
import { CheckCircle2, ClipboardList, PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Notice } from "../../ui";
import { markExamAnswerAsAdmin } from "../actions";
import { requestFormatter } from "@/lib/formattingRequest";

export const metadata: Metadata = { title: "Examination marking" };
export const dynamic = "force-dynamic";

const MESSAGES: Record<string, string> = {
  marked: "Mark saved and the candidate total recalculated.",
  answer: "The answer, its question or paper could not be verified.",
  in_progress: "An answer cannot be marked while the candidate attempt is still in progress.",
  points: "Points must be between zero and the maximum for this question.",
  failed: "The mark could not be saved.",
  partial: "The answer mark may have been saved, but the attempt total could not be confirmed. Check the mark and total before publishing results.",
};

interface QueueRow {
  id: string;
  answer: Record<string, unknown> | null;
  updated_at: string;
  grading_status: string | null;
  quiz_questions: { id: string; quiz_id: string; question_id: string; points: number | null } | null;
  questions: {
    id: string;
    prompt: string;
    prompt_doc: RichDoc | null;
    explanation: string | null;
    explanation_doc: RichDoc | null;
    points: number;
    type: string;
    config: Record<string, unknown> | null;
  } | null;
  exam_attempts: {
    id: string;
    status: string;
    started_at: string;
    submitted_at: string | null;
    exam_candidates: { full_name: string; candidate_ref: string | null } | null;
    exams: { id: string; title: string; organization_id: string; quiz_id: string | null; organizations: { name: string } | null } | null;
  } | null;
}

const MARKING_PAGE_SIZE = 20;

interface QueueMetaRow {
  id: string;
  updated_at: string;
  grading_status: string | null;
  quiz_questions: { id: string; quiz_id: string; question_id: string; points: number | null } | null;
  questions: { id: string; points: number; type: string } | null;
  exam_attempts: {
    id: string;
    status: string;
    exams: { id: string; organization_id: string; quiz_id: string | null } | null;
  } | null;
}

export default async function ExaminationMarkingPage({
  searchParams,
}: {
  searchParams: Promise<{ exam?: string; org?: string; ok?: string; e?: string; page?: string }>;
}) {
  await requireSuperAdmin();
  const [{ dateTime: fmtDateTime }, sp] = await Promise.all([requestFormatter(null), searchParams]);
  const page = parsePageParam(sp.page);
  const admin = createAdminClient();

  // Fetch lean metadata rows (excluding heavy JSONB answer/prompt_doc/config)
  // with SQL-level status/exam/org filters so the queue KPI counts stay exact,
  // then load full rich documents ONLY for the current page of 20 answers.
  let metaQuery = admin
    .from("exam_answers")
    .select(
      "id, updated_at, grading_status, quiz_questions(id, quiz_id, question_id, points), questions(id, points, type), exam_attempts!inner(id, status, exams!inner(id, organization_id, quiz_id))",
    )
    .is("is_correct", null)
    .neq("exam_attempts.status", "in_progress")
    .order("updated_at", { ascending: true })
    .limit(1000);
  if (sp.exam) metaQuery = metaQuery.eq("exam_attempts.exams.id", sp.exam);
  if (sp.org) metaQuery = metaQuery.eq("exam_attempts.exams.organization_id", sp.org);

  const [{ data: rawMeta }, { data: exams }, { data: orgs }, { count: markedCount }] = await Promise.all([
    metaQuery,
    admin.from("exams").select("id, title").order("created_at", { ascending: false }).limit(300),
    admin.from("organizations").select("id, name").order("name").limit(500),
    admin.from("exam_attempts").select("id", { count: "exact", head: true }).eq("status", "marked"),
  ]);

  const queue = ((rawMeta ?? []) as unknown as QueueMetaRow[]).filter((row) => {
    const needsMarker = row.questions?.type === "open_ended" ||
      row.grading_status === "not_graded" || row.grading_status === "grading_failed";
    if (!needsMarker) return false;
    if (!row.exam_attempts || row.exam_attempts.status === "in_progress") return false;
    if (sp.exam && row.exam_attempts.exams?.id !== sp.exam) return false;
    if (sp.org && row.exam_attempts.exams?.organization_id !== sp.org) return false;
    return true;
  });

  const pageCount = Math.max(1, Math.ceil(queue.length / MARKING_PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageMeta = queue.slice((currentPage - 1) * MARKING_PAGE_SIZE, currentPage * MARKING_PAGE_SIZE);
  const pageIds = pageMeta.map((r) => r.id);

  let pageRows: QueueRow[] = [];
  if (pageIds.length > 0) {
    const { data: richRows } = await admin
      .from("exam_answers")
      .select("id, answer, updated_at, grading_status, quiz_questions(id, quiz_id, question_id, points), questions(id, prompt, prompt_doc, explanation, explanation_doc, points, type, config), exam_attempts!inner(id, status, started_at, submitted_at, exam_candidates(full_name, candidate_ref), exams!inner(id, title, organization_id, quiz_id, organizations(name)))")
      .in("id", pageIds);
    const byId = new Map(((richRows ?? []) as unknown as QueueRow[]).map((r) => [r.id, r]));
    pageRows = pageIds.map((id) => byId.get(id)).filter((r): r is QueueRow => Boolean(r));
  }

  const backParams = new URLSearchParams();
  if (sp.exam) backParams.set("exam", sp.exam);
  if (sp.org) backParams.set("org", sp.org);
  if (currentPage > 1) backParams.set("page", String(currentPage));
  const back = `/admin/examinations/marking${backParams.toString() ? `?${backParams}` : ""}`;
  // Legacy answers may have no quiz_question_id; do not guess their paper
  // override in the UI. The action resolves it authoritatively on save.
  function knownMaximum(row: {
    questions: { id: string; points: number } | null;
    quiz_questions: { quiz_id: string; question_id: string; points: number | null } | null;
    exam_attempts: { exams: { quiz_id: string | null } | null } | null;
  }): number | null {
    const question = row.questions;
    const paper = row.quiz_questions;
    if (!question || !paper || paper.question_id !== question.id || paper.quiz_id !== row.exam_attempts?.exams?.quiz_id) return null;
    const value = Number(paper.points ?? question.points);
    return Number.isFinite(value) && value >= 0 ? value : null;
  }
  const unknownMaximums = queue.filter((row) => knownMaximum(row) === null).length;
  const totalMarksPending = queue.reduce((sum, row) => sum + (knownMaximum(row) ?? 0), 0);

  return (
    <>
      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Examinations", href: "/admin/examinations" }, { label: "Marking" }]} />
      <PageTitle
        eyebrow="Examinations · Constructed-Response Marking Queue"
        title="Marking & grading"
        subtitle="Objective questions and typed multi-part answers are scored by the server at submission. This queue lists open constructed responses requiring a first marker and every answer the server could not grade (not graded or grading failed), so nothing is hidden as a silent zero. A failed answer shows its exact reason in the complete script."
      />
      <AdminExamsSubNav active="marking" />

      <Notice ok={sp.ok} e={sp.e} messages={MESSAGES} />

      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Answers awaiting marking" value={queue.length} icon={<ClipboardList className="h-5 w-5" />} />
        <StatCard label="Known marks represented" value={totalMarksPending} icon={<PenLine className="h-5 w-5" />} />
        <StatCard label="Fully marked attempts" value={markedCount ?? 0} icon={<CheckCircle2 className="h-5 w-5" />} />
      </div>

      {unknownMaximums > 0 && <p className="mb-4 text-sm text-ink-soft">{unknownMaximums} answer(s) have a paper maximum that must be verified when saving; their marks are excluded from the known total.</p>}

      <form method="get" className="mb-6 flex flex-wrap items-end gap-2">
        <Select name="exam" defaultValue={sp.exam ?? ""} className="min-w-[280px]" aria-label="Examination">
          <option value="">All examinations</option>
          {(exams ?? []).map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </Select>
        <Select name="org" defaultValue={sp.org ?? ""} className="w-56" aria-label="Organization">
          <option value="">All organizations</option>
          {(orgs ?? []).map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
        </Select>
        <Button type="submit" variant="outline">Filter queue</Button>
        {(sp.exam || sp.org) && (
          <Link href="/admin/examinations/marking" className="inline-flex min-h-10 items-center px-2.5 text-sm font-medium text-evergreen-800 underline underline-offset-2">
            Reset
          </Link>
        )}
      </form>

      {queue.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-evergreen-900/30 bg-paper px-6 py-12 text-center text-sm text-ink-soft">
          The marking queue is clear. Submitted objective answers have already been graded automatically.
        </p>
      ) : (
        <div className="space-y-5">
          {pageRows.map((row) => {
            const q = row.questions!;
            const attempt = row.exam_attempts!;
            const criteria = String(q.config?.marking_criteria ?? "").trim();
            const maximum = knownMaximum(row);
            return (
              <Card key={row.id} className="p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-lg font-semibold text-evergreen-950">{attempt.exam_candidates?.full_name ?? "Candidate"}</p>
                    <p className="text-sm text-ink-soft">
                      {attempt.exams?.title} · {attempt.exams?.organizations?.name}
                      {attempt.exam_candidates?.candidate_ref ? ` · ${attempt.exam_candidates.candidate_ref}` : ""}
                      {attempt.submitted_at ? ` · submitted ${fmtDateTime(attempt.submitted_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Badge tone={row.grading_status === "grading_failed" ? "red" : row.grading_status === "not_graded" ? "gold" : "gray"}>
                      {row.grading_status === "grading_failed" ? "Grading failed" : row.grading_status === "not_graded" ? "Not graded" : "Awaiting marker"}
                    </Badge>
                    <Badge tone="gold">{maximum === null ? "Maximum verified on save" : `Maximum ${maximum} marks`}</Badge>
                    <Link href={`/admin/questions/${q.id}`} className="text-sm font-medium text-evergreen-700 hover:underline">Question editor →</Link>
                  </div>
                </div>

                <div className="mt-5 grid gap-5 lg:grid-cols-2">
                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Question</h3>
                    <div className="mt-2 rounded-xl bg-cream p-4"><RichContent doc={q.prompt_doc} text={q.prompt} /></div>

                    <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Candidate response</h3>
                    <div className="mt-2">
                      <AnswerResponseView answer={row.answer} showComponents assessParts={publicAssessParts(assessPartsFromConfig(q.config))} />
                    </div>
                  </div>

                  <div>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Marking criteria</h3>
                    <div className="mt-2 whitespace-pre-wrap rounded-xl bg-evergreen-50 p-4 text-sm">
                      {criteria || "No explicit criteria were saved. Use the worked solution and the question's mark allocation."}
                    </div>

                    <h3 className="mt-5 text-xs font-semibold uppercase tracking-wide text-ink-soft">Worked solution (marker view)</h3>
                    <div className="mt-2 rounded-xl bg-cream p-4">
                      {q.explanation_doc || q.explanation ? <RichContent doc={q.explanation_doc} text={q.explanation ?? ""} /> : <p className="text-sm text-ink-soft">No worked solution saved.</p>}
                    </div>

                    <form action={markExamAnswerAsAdmin} className="mt-5 grid gap-3 rounded-xl border border-evergreen-900/15 p-4 sm:grid-cols-[130px_1fr_auto]">
                      <input type="hidden" name="answer_id" value={row.id} />
                      <input type="hidden" name="back" value={back} />
                      <Field label={maximum === null ? "Marks (maximum verified on save)" : `Marks (0–${maximum})`}>
                        <Input name="points" type="number" min={0} max={maximum ?? undefined} step="0.5" required />
                      </Field>
                      <Field label="Marker note / feedback">
                        <Textarea name="note" rows={2} maxLength={1000} placeholder="Method, accuracy and final-answer feedback…" />
                      </Field>
                      <div className="flex items-end"><Button type="submit" variant="gold">Save mark</Button></div>
                    </form>
                  </div>
                </div>
              </Card>
            );
          })}
          <PageNavigation
            page={currentPage}
            pageSize={MARKING_PAGE_SIZE}
            total={queue.length}
            pathname="/admin/examinations/marking"
            query={{ exam: sp.exam, org: sp.org }}
            label="answers awaiting marking"
          />
        </div>
      )}
    </>
  );
}
