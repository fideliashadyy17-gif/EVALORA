"use client";

import { useCallback, useMemo, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, ChevronLeft, ChevronRight, Printer, X } from "lucide-react";
import { QuestionRunner, type PublicQuestion } from "./QuestionRunner";
import { RichContent } from "./RichContent";
import { Badge, Button } from "./ui";
import type { QuizPreviewData, QuizPreviewAnswer } from "@/lib/quizPreview";
import type { PreviewScope } from "@/lib/quizPreview";
import { getQuizPreviewAnswer } from "@/lib/quizPreviewActions";

function explanationDoc(doc: unknown) {
  return doc && typeof doc === "object" && "content" in doc ? (doc as import("@/lib/content").RichDoc | null) : null;
}

/**
 * Read-only preview of a quiz's actual question set, rendered with the same
 * QuestionRunner candidates use. No session is created and no answer is saved.
 * The answer key is fetched per question only when the reviewer asks to reveal it.
 */
export function QuizPreviewClient({
  data,
  backHref,
}: {
  data: QuizPreviewData;
  backHref: string;
}) {
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState<Record<string, QuizPreviewAnswer>>({});
  const [loading, setLoading] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  const current = data.questions[index];
  const scope: PreviewScope = data.scope;
  const answersRevealed = Object.keys(revealed).length;

  const question = useMemo<PublicQuestion | null>(() => {
    if (!current) return null;
    const answer = revealed[current.question_id];
    return {
      ...current.view,
      reveal: answer?.reveal ?? null,
      explanation: answer?.explanation ?? null,
      explanation_doc: explanationDoc(answer?.explanation_doc),
    } as PublicQuestion;
  }, [current, revealed]);

  const markings = useMemo<Record<string, "correct" | "wrong"> | undefined>(() => {
    const answer = current ? revealed[current.question_id] : undefined;
    if (!answer) return undefined;
    const correct = new Set(answer.reveal.correct_option_ids);
    const out: Record<string, "correct" | "wrong"> = {};
    for (const opt of current?.view.options ?? []) {
      if (correct.has(opt.id)) out[opt.id] = "correct";
    }
    return out;
  }, [current, revealed]);

  const toggleReveal = useCallback(async () => {
    if (!current) return;
    const qid = current.question_id;
    if (revealed[qid]) {
      setRevealed((prev) => {
        const next = { ...prev };
        delete next[qid];
        return next;
      });
      setRevealError(null);
      return;
    }
    setLoading(true);
    setRevealError(null);
    try {
      const answer = await getQuizPreviewAnswer(data.quiz_id, qid, scope);
      if (!answer) {
        setRevealError("Answer key unavailable or access denied.");
      } else {
        setRevealed((prev) => ({ ...prev, [qid]: answer }));
      }
    } catch {
      setRevealError("Could not load the answer key.");
    } finally {
      setLoading(false);
    }
  }, [current, revealed, data.quiz_id, scope]);

  const revealedIds = useMemo(() => new Set(Object.keys(revealed)), [revealed]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={backHref} className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">
            ← Back
          </Link>
          <h1 className="mt-1 font-display text-2xl font-semibold text-evergreen-950">{data.title}</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {data.questions.length} question{data.questions.length === 1 ? "" : "s"}
            {data.phase_label ? ` · ${data.phase_label}` : ""}
            {data.organization_name ? ` · ${data.organization_name}` : ""}
            {" · "}Preview only — no live session or participant data is created
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={data.status === "published" ? "green" : "amber"}>{data.status ?? "draft"}</Badge>
          <Button
            type="button"
            variant="outline"
            className="inline-flex items-center gap-1.5 text-xs"
            onClick={() => window.print()}
          >
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </Button>
        </div>
      </div>

      {data.questions.length === 0 ? (
        <p className="rounded-xl border border-evergreen-900/15 bg-cream p-6 text-sm text-ink-soft">
          This quiz has no questions yet.
        </p>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
          <aside className="rounded-2xl border border-evergreen-900/15 bg-paper p-3">
            <div className="flex items-center justify-between px-2 pb-2">
              <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Questions</span>
              <span className="text-[11px] text-ink-soft">{answersRevealed} key shown</span>
            </div>
            <div className="flex max-h-[70vh] flex-wrap gap-1.5 overflow-y-auto lg:flex-col lg:max-h-[75vh]">
              {data.questions.map((q, i) => (
                <button
                  key={q.quiz_question_id}
                  type="button"
                  onClick={() => setIndex(i)}
                  className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition ${
                    i === index
                      ? "border-evergreen-700 bg-evergreen-700 text-white"
                      : "border-evergreen-900/15 bg-white text-evergreen-950 hover:bg-evergreen-50"
                  }`}
                >
                  <span>Question {q.number}</span>
                  <span className="flex items-center gap-1.5 opacity-75">
                    {q.points} pt{q.points === 1 ? "" : "s"}
                    {revealedIds.has(q.question_id) && <Eye className="h-3 w-3" aria-label="Answer shown" />}
                  </span>
                </button>
              ))}
            </div>
          </aside>

          <div className="min-w-0 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-evergreen-900/15 bg-cream px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-medium text-evergreen-950">
                <span>Question {current.number} of {data.questions.length}</span>
                <span className="text-xs font-normal text-ink-soft">· {current.points} pt{current.points === 1 ? "" : "s"} · {current.view.type}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs"
                  disabled={loading}
                  onClick={toggleReveal}
                >
                  {revealed[current.question_id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {revealed[current.question_id] ? "Hide answer" : loading ? "Loading…" : "Reveal answer"}
                </Button>
                <button
                  type="button"
                  aria-label="Previous question"
                  disabled={index === 0}
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                  className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  aria-label="Next question"
                  disabled={index >= data.questions.length - 1}
                  onClick={() => setIndex((i) => Math.min(data.questions.length - 1, i + 1))}
                  className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            </div>

            {revealError && (
              <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800">
                {revealError}
              </p>
            )}

            {question && (
              <div className="rounded-2xl border border-evergreen-900/20 bg-white p-5 sm:p-7">
                <QuestionRunner
                  question={question}
                  onAnswer={() => {}}
                  disabled
                  markings={markings}
                  displayQuestionNumber={current.number}
                />
                {revealed[current.question_id] && (
                  <div className="mt-5 rounded-xl border border-evergreen-700/30 bg-evergreen-50 p-4">
                    <p className="text-sm font-semibold text-evergreen-950">
                      Answer: {revealed[current.question_id].reveal.summary.join(" · ") || "See marking guidance"}
                    </p>
                    {(revealed[current.question_id].explanation || revealed[current.question_id].explanation_doc) && (
                      <div className="mt-2 text-sm text-ink">
                        <RichContent
                          doc={explanationDoc(revealed[current.question_id].explanation_doc)}
                          text={revealed[current.question_id].explanation}
                        />
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      <p className="flex items-center gap-1.5 text-xs text-ink-soft">
        <X className="h-3 w-3" /> This preview never records participant answers or changes quiz status.
      </p>
    </div>
  );
}
