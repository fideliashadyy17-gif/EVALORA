"use client";

import { Fragment, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, ChevronLeft, ChevronRight, Printer, GraduationCap, Lock, Video, Settings2, Copy, FileDown, ShieldAlert, X } from "lucide-react";
import { CalculatorLauncher } from "./Calculator";
import { CALCULATOR_KIND_LABEL } from "@/lib/calculatorPolicy";
import { QuestionRunner, type PublicQuestion } from "./QuestionRunner";
import { MathInputProvider } from "./math-input/MathInputContext";
import { RichContent } from "./RichContent";
import { Badge, Button, ButtonLink } from "./ui";
import type { ExamPreviewAnswer, ExamPreviewData, ExamPreviewQuestion, ExamPreviewScope } from "@/lib/examPreview";
import { CandidatePaperDownloadButton } from "./CandidatePaperDownloadButton";

type FormAction = (formData: FormData) => void | Promise<void>;

export interface ExamPreviewActions {
  setStatus: FormAction;
  setLockdown: FormAction;
  setProctoring: FormAction;
  setSchedule: FormAction;
  setTiming: FormAction;
  setClasses: FormAction;
  duplicate: FormAction;
}

/** Confirmation dialog shown before any change to an exam in progress or already sat. */
function ConfirmForm({
  action,
  confirmMessage,
  needsConfirm,
  children,
  className,
}: {
  action: FormAction;
  confirmMessage?: string;
  needsConfirm: boolean;
  children: React.ReactNode;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const confirmed = useRef(false);
  const form = useRef<HTMLFormElement>(null);

  return (
    <>
      <form
        ref={form}
        action={action}
        className={className}
        onSubmit={(e) => {
          if (needsConfirm && !confirmed.current) {
            e.preventDefault();
            setOpen(true);
          } else {
            confirmed.current = false;
          }
        }}
      >
        {children}
      </form>
      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-evergreen-900/15 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <h3 className="font-display text-lg font-semibold text-evergreen-950">Confirm modification</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{confirmMessage}</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button type="button" onClick={() => {
                confirmed.current = true;
                setOpen(false);
                form.current?.requestSubmit();
              }}>Confirm &amp; save</Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AnswerPanel({ answer, marks }: { answer: ExamPreviewAnswer; marks: number }) {
  const summary = answer.reveal.summary ?? [];
  const hasKey = summary.length > 0 || Boolean(answer.explanation || answer.explanation_doc) || Boolean(answer.rubric?.criteria.length);
  return (
    <div className="mt-4 rounded-xl border border-evergreen-700/30 bg-evergreen-50 p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">
        Answer &amp; mark scheme · {marks} mark{marks === 1 ? "" : "s"}
      </p>
      {!hasKey && <p className="mt-1.5 text-sm text-ink-soft">No written answer key is stored for this question.</p>}
      {summary.length > 0 && (
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm font-medium text-evergreen-950">
          {summary.map((s, i) => <li key={i}>{s}</li>)}
        </ul>
      )}
      {answer.rubric && answer.rubric.criteria.length > 0 && (
        <div className="mt-3">
          <p className="text-xs font-semibold text-evergreen-900">Rubric: {answer.rubric.title}</p>
          <ul className="mt-1 space-y-1 text-xs text-evergreen-950">
            {answer.rubric.criteria.map((c, i) => (
              <li key={i} className="flex justify-between gap-2 border-b border-evergreen-700/10 pb-1">
                <span>{[c.code, c.label].filter(Boolean).join(" — ")}</span>
                <span className="tabular-nums font-semibold">{c.maxMarks}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(answer.explanation || answer.explanation_doc) && (
        <div className="mt-3 border-t border-evergreen-700/15 pt-3 text-sm text-ink">
          <p className="mb-1 text-xs font-semibold text-evergreen-900">Explanation</p>
          {answer.explanation_doc ? <RichContent doc={answer.explanation_doc} /> : <p>{answer.explanation}</p>}
        </div>
      )}
    </div>
  );
}

function QuestionCard({
  q,
  sectionTitle,
  showAnswers,
  trying,
  answer,
  setAnswer,
  displayNumber,
}: {
  q: ExamPreviewQuestion;
  sectionTitle: string | null;
  showAnswers: boolean;
  trying: boolean;
  answer: Record<string, unknown> | null;
  setAnswer: (payload: Record<string, unknown>) => void;
  displayNumber: number;
}) {
  const markings = useMemo(() => {
    if (!showAnswers || trying) return undefined;
    const correct = new Set(q.answer.reveal.correct_option_ids ?? []);
    if (!correct.size) return undefined;
    const out: Record<string, "correct" | "wrong"> = {};
    for (const opt of q.view.options ?? []) if (correct.has(opt.id)) out[opt.id] = "correct";
    return out;
  }, [showAnswers, trying, q]);

  const question: PublicQuestion = useMemo(() => ({
    ...q.view,
    reveal: showAnswers && !trying ? q.answer.reveal : null,
    explanation: showAnswers && !trying ? q.answer.explanation : null,
    explanation_doc: showAnswers && !trying ? q.answer.explanation_doc : null,
  }), [q, showAnswers, trying]);

  return (
    <article className="rounded-2xl border border-evergreen-900/20 bg-white p-5 sm:p-7" data-question-number={displayNumber}>
      {sectionTitle && (
        <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-evergreen-700">{sectionTitle}</p>
      )}
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        <Badge tone="green">Question {displayNumber}</Badge>
        <Badge tone="gold">{q.view.points} mark{q.view.points === 1 ? "" : "s"}</Badge>
        {q.view.question_meta?.criterion_label && <Badge tone="gray">{q.view.question_meta.criterion_label}</Badge>}
        {q.view.type && <Badge tone="gray">{q.view.type.replace(/_/g, " ")}</Badge>}
      </div>
      <MathInputProvider currentQuestionId={q.question_id}>
        <QuestionRunner
          key={`${q.question_id}-${trying ? "try" : "view"}-${showAnswers ? "key" : "blind"}`}
          question={question}
          initial={trying ? answer : null}
          disabled={!trying}
          submitLabel="Check locally (not saved)"
          onAnswer={(payload) => { if (trying) setAnswer(payload); }}
          markings={markings}
          displayQuestionNumber={displayNumber}
        />
      </MathInputProvider>
      {showAnswers && !trying && <AnswerPanel answer={q.answer} marks={q.view.points} />}
      {trying && (
        <p role="status" className="mt-3 rounded-lg bg-evergreen-50 px-3 py-2 text-xs text-evergreen-900">
          Practice mode: your answer stays on this screen only — no attempt, submission or mark is recorded.
        </p>
      )}
    </article>
  );
}

export function ExamPreviewClient({
  data,
  backHref,
  actions,
}: {
  data: ExamPreviewData;
  backHref: string;
  actions: ExamPreviewActions;
}) {
  const [showAnswers, setShowAnswers] = useState(false);
  const [trying, setTrying] = useState(false);
  const [viewMode, setViewMode] = useState<"one" | "list">("one");
  const [index, setIndex] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [localAnswers, setLocalAnswers] = useState<Record<string, Record<string, unknown>>>({});
  const scope: ExamPreviewScope = data.scope;
  const isAdmin = scope === "admin";
  const confirmMessage =
    "This examination is already in progress or has candidates' attempts. The change applies to the live examination configuration; existing grades and submitted answers are never altered. Continue?";
  const needsConfirm = data.linked_exam_in_progress || data.linked_exam_past;
  const current = data.questions[index];
  const editHref = isAdmin ? `/admin/examinations?exam=${data.exam_id}` : `/dashboard/exams/${data.exam_id}`;

  // Number questions inside their printed sections, exactly as on the candidate paper.
  const sectionOf = useMemo(() => {
    const out = new Map<string, string>();
    const counters = new Map<string, number>();
    for (const q of data.questions) {
      const sid = q.view.question_meta?.paper_section ?? null;
      const sec = data.sections.find((s) => s.id === sid);
      const n = (counters.get(sid ?? "__none__") ?? 0) + 1;
      counters.set(sid ?? "__none__", n);
      out.set(q.question_id, sec ? `${sec.title} · Q${n}` : `Q${n}`);
    }
    return out;
  }, [data.questions, data.sections]);

  const visible = viewMode === "list" ? data.questions : current ? [current] : [];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={backHref} className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">← Back</Link>
          <h1 className="mt-1 font-display text-2xl font-semibold text-evergreen-950">View exam</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {data.title} · {data.organization_name} · {data.questions.length} question{data.questions.length === 1 ? "" : "s"} · {data.total_marks} marks · {data.duration_label}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">
            Preview only — no attempt, session or result is created. Answers hidden by default; candidates see this exact paper.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={data.status === "open" ? "green" : "amber"}>{data.status ?? "draft"}</Badge>
          {data.lockdown_enabled && <Badge tone="green"><Lock className="mr-1 h-3 w-3" />Lockdown on</Badge>}
          {data.proctoring_enabled && <Badge tone="green"><Video className="mr-1 h-3 w-3" />Proctoring on</Badge>}
          <Badge tone={data.calculator_kind === "none" ? "gray" : "green"}>{CALCULATOR_KIND_LABEL[data.calculator_kind]}</Badge>
        </div>
      </div>

      {/* Candidate-exact paper header */}
      <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-7" aria-label="Examination paper header">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-evergreen-900/10 pb-4">
          <div className="flex items-center gap-3">
            {data.header.showLogo && data.header.organizationLogoUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={data.header.organizationLogoUrl} alt={data.header.organizationName} className="h-12 w-12 rounded-lg object-contain" />
            )}
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-700">{data.header.organizationName}</p>
              <h2 className="font-display text-xl font-semibold text-evergreen-950">{data.header.title}</h2>
              <p className="text-xs text-ink-soft">
                {[data.header.period, data.header.academicYear, data.header.gradeLabel, data.header.subject].filter(Boolean).join(" · ")}
              </p>
            </div>
          </div>
          <div className="text-right text-xs text-ink-soft tabular-nums">
            <p><strong className="text-evergreen-950">Duration:</strong> {data.duration_label}</p>
            <p><strong className="text-evergreen-950">Total marks:</strong> {data.total_marks}</p>
            <p><strong className="text-evergreen-950">Questions:</strong> {data.questions.length}</p>
          </div>
        </div>
        {data.instructions && (
          <div className="mt-4 text-sm text-ink">
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-evergreen-800">Instructions</p>
            <p className="leading-relaxed whitespace-pre-wrap">{data.instructions}</p>
          </div>
        )}
      </section>

      {/* Toolbar: display controls + real actions */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-evergreen-900/15 bg-paper p-3">
        <Button type="button" variant={showAnswers ? "primary" : "outline"} className="gap-1.5 text-xs" onClick={() => {
          setShowAnswers((v) => !v);
          if (!showAnswers) setTrying(false);
        }}>
          {showAnswers ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {showAnswers ? "Hide answers & mark scheme" : "Show answers & mark scheme"}
        </Button>
        <Button type="button" variant={trying ? "gold" : "outline"} className="gap-1.5 text-xs" onClick={() => {
          setTrying((v) => !v);
          setShowAnswers(false);
        }}>
          <GraduationCap className="h-3.5 w-3.5" />
          {trying ? "Exit student practice" : "Try as a student (not saved)"}
        </Button>
        <div className="inline-flex rounded-lg border border-evergreen-900/15 bg-white p-0.5 text-xs">
          <button type="button" onClick={() => setViewMode("one")} className={`rounded-md px-3 py-1.5 ${viewMode === "one" ? "bg-evergreen-700 font-semibold text-white" : "text-evergreen-900"}`}>One by one</button>
          <button type="button" onClick={() => setViewMode("list")} className={`rounded-md px-3 py-1.5 ${viewMode === "list" ? "bg-evergreen-700 font-semibold text-white" : "text-evergreen-900"}`}>Full list</button>
        </div>
        {data.calculator_kind !== "none" && (
          <CalculatorLauncher
            draggable
            storageKey={`evalora-preview-calculator-${data.exam_id}`}
            kind={data.calculator_kind}
            angleMode={data.calculator_angle_mode}
          />
        )}
        <Button type="button" variant="outline" className="ml-auto gap-1.5 text-xs" onClick={() => setSettingsOpen((v) => !v)}>
          <Settings2 className="h-3.5 w-3.5" /> Settings &amp; actions
        </Button>
      </div>

      {settingsOpen && (
        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-6" aria-label="Examination settings and actions">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Settings &amp; actions</h2>
            <button type="button" aria-label="Close settings" onClick={() => setSettingsOpen(false)} className="rounded-lg p-1 text-ink-soft hover:bg-cream"><X className="h-4 w-4" /></button>
          </div>
          {(data.linked_exam_in_progress || data.linked_exam_past) && (
            <p role="status" className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0" />
              This exam is {data.linked_exam_in_progress ? "in progress" : "already past"} ({data.attempt_count} attempt{data.attempt_count === 1 ? "" : "s"}). Any change asks for confirmation before saving; grades are never modified.
            </p>
          )}
          <div className="mt-4 grid gap-5 md:grid-cols-2">
            {/* Lockdown */}
            {data.permissions.canEdit && (
              <div className="rounded-xl border border-evergreen-900/10 bg-[#f8f9f6] p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-evergreen-950"><Lock className="h-4 w-4" /> Secure lockdown browser</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  {data.lockdown_enabled
                    ? "Enabled: candidates must pass the EVALORA Secure Exam Application handshake; standard browsers are denied when require_app is on."
                    : "Disabled: candidates may use a standard browser. Enabling requires the EVALORA Secure Exam Application."}
                </p>
                <ConfirmForm action={actions.setLockdown} confirmMessage={confirmMessage} needsConfirm={needsConfirm} className="mt-3">
                  <input type="hidden" name="id" value={data.exam_id} />
                  <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <input type="hidden" name="lockdown_strict_multi_display" value="on" />
                  <input type="hidden" name="lockdown_block_clipboard" value="on" />
                  <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                    <input type="checkbox" name="lockdown_enabled" defaultChecked={data.lockdown_enabled} className="h-4 w-4 accent-evergreen-700" />
                    Require secure lockdown browser
                  </label>
                  <Button type="submit" variant="outline" className="mt-3 px-3 py-1.5 text-xs">Save lockdown</Button>
                </ConfirmForm>
              </div>
            )}

            {/* Proctoring */}
            {data.permissions.canManageProctoring && (
              <div className="rounded-xl border border-evergreen-900/10 bg-[#f8f9f6] p-4">
                <h3 className="flex items-center gap-2 text-sm font-semibold text-evergreen-950"><Video className="h-4 w-4" /> Live video proctoring</h3>
                <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                  {data.proctoring_enabled
                    ? "Enabled: LiveKit video room + screen-share control, presence and incident review."
                    : "Disabled: no LiveKit room is opened for this examination."}
                </p>
                <ConfirmForm action={actions.setProctoring} confirmMessage={confirmMessage} needsConfirm={needsConfirm} className="mt-3">
                  <input type="hidden" name="exam_id" value={data.exam_id} />
                  <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <input type="hidden" name="return_to" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                    <input type="checkbox" name="proctoring" defaultChecked={data.proctoring_enabled} className="h-4 w-4 accent-evergreen-700" />
                    Enable LiveKit video proctoring
                  </label>
                  <label className="mt-2 flex items-center gap-2 text-xs font-medium text-evergreen-900">
                    <input type="checkbox" name="require_screen_share" defaultChecked={data.require_screen_share} className="h-4 w-4 accent-evergreen-700" />
                    Require screen sharing
                  </label>
                  <Button type="submit" variant="outline" className="mt-3 px-3 py-1.5 text-xs">Save proctoring</Button>
                </ConfirmForm>
              </div>
            )}

            {/* Duration & pass mark (timing) */}
            {data.permissions.canSchedule && (
              <div className="rounded-xl border border-evergreen-900/10 bg-[#f8f9f6] p-4">
                <h3 className="text-sm font-semibold text-evergreen-950">Duration &amp; opening window</h3>
                <ConfirmForm action={actions.setTiming} confirmMessage={confirmMessage} needsConfirm={needsConfirm} className="mt-3 space-y-2">
                  <input type="hidden" name="exam_id" value={data.exam_id} />
                  <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <label className="block text-xs font-medium text-evergreen-900">
                    Duration (minutes)
                    <input type="number" name="duration_minutes" min={1} max={1440} defaultValue={data.duration_minutes} className="mt-1 w-full rounded-lg border border-evergreen-900/20 bg-white px-2 py-1.5 text-sm" />
                  </label>
                  <Button type="submit" variant="outline" className="px-3 py-1.5 text-xs">Save duration</Button>
                </ConfirmForm>
                <ConfirmForm action={actions.setSchedule} confirmMessage={confirmMessage} needsConfirm={needsConfirm} className="mt-3 space-y-2 border-t border-evergreen-900/10 pt-3">
                  <input type="hidden" name="exam_id" value={data.exam_id} />
                  <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <input type="hidden" name="status" value={data.status ?? "draft"} />
                  <label className="block text-xs font-medium text-evergreen-900">
                    Opens at
                    <input type="datetime-local" name="starts_at" defaultValue={data.starts_at ? data.starts_at.slice(0, 16) : ""} className="mt-1 w-full rounded-lg border border-evergreen-900/20 bg-white px-2 py-1.5 text-sm" />
                  </label>
                  <label className="block text-xs font-medium text-evergreen-900">
                    Closes at
                    <input type="datetime-local" name="ends_at" defaultValue={data.ends_at ? data.ends_at.slice(0, 16) : ""} className="mt-1 w-full rounded-lg border border-evergreen-900/20 bg-white px-2 py-1.5 text-sm" />
                  </label>
                  <Button type="submit" variant="outline" className="px-3 py-1.5 text-xs">Save dates</Button>
                </ConfirmForm>
              </div>
            )}

            {/* Eligible classes */}
            {data.permissions.canSchedule && data.all_classes.length > 0 && (
              <div className="rounded-xl border border-evergreen-900/10 bg-[#f8f9f6] p-4">
                <h3 className="text-sm font-semibold text-evergreen-950">Eligible classes</h3>
                <p className="mt-1 text-xs text-ink-soft">{data.eligible_classes.length} class{data.eligible_classes.length === 1 ? "" : "es"} selected</p>
                <ConfirmForm action={actions.setClasses} confirmMessage={confirmMessage} needsConfirm={needsConfirm} className="mt-3">
                  <input type="hidden" name="exam_id" value={data.exam_id} />
                  <div className="max-h-36 space-y-1 overflow-y-auto rounded-lg border border-evergreen-900/10 bg-white p-2">
                    {data.all_classes.map((c) => (
                      <label key={c.id} className="flex items-center gap-2 text-xs text-evergreen-950">
                        <input type="checkbox" name="eligible_class_ids" value={c.id} defaultChecked={data.eligible_classes.some((e) => e.id === c.id)} className="h-3.5 w-3.5 accent-evergreen-700" />
                        {c.name}
                      </label>
                    ))}
                  </div>
                  <Button type="submit" variant="outline" className="mt-3 px-3 py-1.5 text-xs">Save classes</Button>
                </ConfirmForm>
              </div>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2 border-t border-evergreen-900/10 pt-4">
            {data.permissions.canEdit && (
              <>
                <ButtonLink href={editHref} variant="primary" className="gap-1.5 text-xs">Edit examination</ButtonLink>
                <ConfirmForm action={actions.setStatus} confirmMessage={confirmMessage} needsConfirm={needsConfirm}>
                  <input type="hidden" name="id" value={data.exam_id} />
                  <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                  <input type="hidden" name="status" value={data.status === "open" ? "closed" : "open"} />
                  <Button type="submit" variant={data.status === "open" ? "danger" : "gold"} className="gap-1.5 text-xs">
                    {data.status === "open" ? "Unpublish / close exam" : "Publish / open exam"}
                  </Button>
                </ConfirmForm>
              </>
            )}
            {data.permissions.canDuplicate && (
              <ConfirmForm action={actions.duplicate} confirmMessage="Duplicate this examination with its current questions?" needsConfirm={false}>
                <input type="hidden" name="id" value={data.exam_id} />
                <input type="hidden" name="back" value={`/dashboard/exams/${data.exam_id}/view`} />
                <Button type="submit" variant="outline" className="gap-1.5 text-xs"><Copy className="h-3.5 w-3.5" /> Duplicate</Button>
              </ConfirmForm>
            )}
            {data.permissions.canPrint && (
              <ButtonLink href={`/dashboard/exams/${data.exam_id}/paper`} variant="outline" className="gap-1.5 text-xs">
                <Printer className="h-3.5 w-3.5" /> Print paper
              </ButtonLink>
            )}
            <CandidatePaperDownloadButton mode="paper" examId={data.exam_id} variant="outline" dense label="PDF — Subject" />
            <ButtonLink href={`/api/staff/exams/${data.exam_id}/corrige-pdf`} variant="outline" className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" /> PDF — Mark scheme
            </ButtonLink>
          </div>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-evergreen-900/15 bg-paper p-3">
          <div className="px-2 pb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">
            Questions · {data.questions.length}
          </div>
          <div className="flex max-h-[70vh] flex-wrap gap-1.5 overflow-y-auto lg:flex-col lg:max-h-[75vh]">
            {data.questions.map((q, i) => (
              <button
                key={q.quiz_question_id}
                type="button"
                onClick={() => { setIndex(i); setViewMode("one"); }}
                className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                  i === index && viewMode === "one"
                    ? "border-evergreen-700 bg-evergreen-700 text-white"
                    : "border-evergreen-900/15 bg-white text-evergreen-950 hover:bg-evergreen-50"
                }`}
              >
                <span>Question {i + 1}</span>
                <span className="opacity-75">{q.view.points} pt{q.view.points === 1 ? "" : "s"}</span>
              </button>
            ))}
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          {viewMode === "one" && current && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-evergreen-900/15 bg-cream px-4 py-2.5 text-sm font-medium text-evergreen-950">
              <span>Question {index + 1} of {data.questions.length} · {current.view.points} pt{current.view.points === 1 ? "" : "s"}</span>
              <div className="flex items-center gap-2">
                <button type="button" aria-label="Previous question" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))} className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" aria-label="Next question" disabled={index >= data.questions.length - 1} onClick={() => setIndex((i) => Math.min(data.questions.length - 1, i + 1))} className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}
          {data.sections.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {data.sections.map((s) => (
                <span key={s.id} className="rounded-lg border border-evergreen-900/15 bg-white px-2.5 py-1 text-xs text-evergreen-900">{s.title}</span>
              ))}
            </div>
          )}
          {visible.length === 0 && (
            <p className="rounded-xl border border-evergreen-900/15 bg-cream p-6 text-sm text-ink-soft">This examination has no questions yet.</p>
          )}
          {visible.map((q) => {
            const displayNumber = data.questions.findIndex((x) => x.question_id === q.question_id) + 1;
            return (
              <Fragment key={q.quiz_question_id}>
                <QuestionCard
                  q={q}
                  sectionTitle={sectionOf.get(q.question_id) ?? null}
                  showAnswers={showAnswers}
                  trying={trying}
                  answer={localAnswers[q.question_id] ?? null}
                  setAnswer={(payload) => setLocalAnswers((prev) => ({ ...prev, [q.question_id]: payload }))}
                  displayNumber={displayNumber}
                />
              </Fragment>
            );
          })}
        </div>
      </div>
    </div>
  );
}
