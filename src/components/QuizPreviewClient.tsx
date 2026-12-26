"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import {
  Eye, EyeOff, ChevronLeft, ChevronRight, Printer, X, Settings2, Play, Copy, Maximize2,
  ArrowUp, ArrowDown, Trash2, Replace, Plus, ShieldAlert, FileDown, Check, RotateCcw,
} from "lucide-react";
import { QuestionRunner, type PublicQuestion } from "./QuestionRunner";
import { RichContent } from "./RichContent";
import { Badge, Button, ButtonLink } from "./ui";
import type { QuizPreviewData, QuizPreviewAnswer, PreviewScope } from "@/lib/quizPreview";
import type { QuizPreviewManageData } from "@/lib/quizPreviewManage";
import { getQuizPreviewAnswer } from "@/lib/quizPreviewActions";

type SavePayload = {
  quiz_id: string;
  title: string;
  status: "draft" | "published" | "archived";
  time_per_question_seconds: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  question_ids: string[];
  points?: Record<string, number>;
};
type LiveResult = { ok: true; session_id: string; join_code: string; host_href: string } | { error: string };
type DuplicateResult = { ok: true; href: string } | { error: string };

export interface QuizPreviewClientActions {
  saveSettings: (payload: SavePayload) => Promise<{ ok: true } | { error: string }>;
  launchLive: (quizId: string) => Promise<LiveResult>;
  duplicateQuiz: (quizId: string) => Promise<DuplicateResult>;
}

function explanationDoc(doc: unknown) {
  return doc && typeof doc === "object" && "content" in doc ? (doc as import("@/lib/content").RichDoc | null) : null;
}

interface Draft {
  title: string;
  status: "draft" | "published" | "archived";
  time_per_question_seconds: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  question_ids: string[];
  points: Record<string, number>;
}

function draftFrom(manage: QuizPreviewManageData): Draft {
  return {
    title: manage.title,
    status: (["draft", "published", "archived"].includes(manage.status ?? "") ? manage.status : "draft") as Draft["status"],
    time_per_question_seconds: manage.time_per_question_seconds,
    randomize_questions: manage.randomize_questions,
    randomize_options: manage.randomize_options,
    question_ids: dataOrder(manage),
    points: { ...manage.points },
  };
}

function dataOrder(manage: QuizPreviewManageData): string[] {
  // Order is supplied by the parent through `order_hint` on the preview data.
  return manage.question_ids ?? [];
}

/**
 * Read-only preview of a quiz's actual question set, rendered with the same
 * QuestionRunner candidates use. Opening it never creates a session, a
 * participant or a result. All management actions are explicit and re-check
 * authorization on the server.
 */
export function QuizPreviewClient({
  data,
  manage,
  actions,
  backHref,
}: {
  data: QuizPreviewData;
  manage: QuizPreviewManageData;
  actions: QuizPreviewClientActions;
  backHref: string;
}) {
  const router = useRouter();
  const [index, setIndex] = useState(0);
  const [revealed, setRevealed] = useState<Record<string, QuizPreviewAnswer>>({});
  const [loading, setLoading] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(() => draftFrom(manage));
  const [dirty, setDirty] = useState(false);
  const [panel, setPanel] = useState<null | "settings" | "live" | "questions" | "bank">(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<null | (() => void)>(null);
  const [live, setLive] = useState<LiveResult | null>(null);
  const [qr, setQr] = useState<string>("");
  const [projecting, setProjecting] = useState(false);
  const [bankSearch, setBankSearch] = useState("");
  const [replaceIndex, setReplaceIndex] = useState<number | null>(null);

  const scope: PreviewScope = data.scope;
  const isAdmin = scope === "admin";
  const canEdit = manage.permissions.canEdit;
  const needsConfirm = manage.linked_exam_in_progress;
  const confirmText =
    "This quiz is published, linked to an examination, or has an active live session. Changes apply to the live quiz configuration; existing attempts, answers and grades are never altered. Continue?";

  useEffect(() => {
    setDraft(draftFrom(manage));
    setDirty(false);
  }, [manage]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  useEffect(() => {
    if (live && "ok" in live) {
      QRCode.toDataURL(`${window.location.origin}/play/${live.join_code}`, { width: 220, margin: 1 })
        .then(setQr).catch(() => setQr(""));
    }
  }, [live]);

  useEffect(() => {
    if (!projecting) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setProjecting(false); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [projecting]);

  const patch = useCallback((next: Partial<Draft>) => {
    setDraft((prev) => ({ ...prev, ...next }));
    setDirty(true);
  }, []);

  const order = draft.question_ids.length ? draft.question_ids : data.questions.map((q) => q.question_id);
  const byId = useMemo(() => new Map(data.questions.map((q) => [q.question_id, q])), [data.questions]);
  const orderedQuestions = useMemo(
    () => order.map((id, i) => byId.get(id) ?? null).map((q, i) => q && ({ ...q, number: i + 1 })),
    [order, byId],
  );
  const current = orderedQuestions[index];
  const answersRevealed = Object.keys(revealed).length;

  const question = useMemo<PublicQuestion | null>(() => {
    if (!current) return null;
    const answer = revealed[current.question_id];
    return {
      ...current.view,
      points: draft.points[current.question_id] ?? current.points,
      reveal: answer?.reveal ?? null,
      explanation: answer?.explanation ?? null,
      explanation_doc: explanationDoc(answer?.explanation_doc),
    } as PublicQuestion;
  }, [current, revealed, draft.points]);

  const markings = useMemo<Record<string, "correct" | "wrong"> | undefined>(() => {
    const answer = current ? revealed[current.question_id] : undefined;
    if (!answer || !current) return undefined;
    const correct = new Set(answer.reveal.correct_option_ids);
    const out: Record<string, "correct" | "wrong"> = {};
    for (const opt of current.view.options ?? []) if (correct.has(opt.id)) out[opt.id] = "correct";
    return out;
  }, [current, revealed]);

  const runGuarded = (fn: () => void) => {
    if (needsConfirm) setConfirmAction(() => fn);
    else fn();
  };

  const toggleReveal = useCallback(async () => {
    if (!current) return;
    const qid = current.question_id;
    if (revealed[qid]) {
      setRevealed((prev) => { const next = { ...prev }; delete next[qid]; return next; });
      setRevealError(null);
      return;
    }
    setLoading(true);
    setRevealError(null);
    try {
      const answer = await getQuizPreviewAnswer(data.quiz_id, qid, scope);
      if (!answer) setRevealError("Answer key unavailable or access denied.");
      else setRevealed((prev) => ({ ...prev, [qid]: answer }));
    } catch {
      setRevealError("Could not load the answer key.");
    } finally {
      setLoading(false);
    }
  }, [current, revealed, data.quiz_id, scope]);

  async function save() {
    if (!canEdit) return;
    setBusy("save");
    setMessage(null);
    const result = await actions.saveSettings({
      quiz_id: data.quiz_id,
      title: draft.title,
      status: draft.status,
      time_per_question_seconds: Math.max(5, Math.min(3600, Number(draft.time_per_question_seconds) || 30)),
      randomize_questions: draft.randomize_questions,
      randomize_options: draft.randomize_options,
      question_ids: order,
      points: draft.points,
    });
    setBusy(null);
    if ("error" in result) { setMessage(result.error); return; }
    setDirty(false);
    setMessage("Saved. The quiz is updated immediately.");
    router.refresh();
  }

  async function launch() {
    setBusy("launch");
    setMessage(null);
    const result = await actions.launchLive(data.quiz_id);
    setBusy(null);
    setLive(result);
    if ("error" in result) setMessage(result.error);
  }

  async function duplicate() {
    setBusy("duplicate");
    setMessage(null);
    const result = await actions.duplicateQuiz(data.quiz_id);
    setBusy(null);
    if ("error" in result) { setMessage(result.error); return; }
    router.push(result.href);
  }

  function moveQuestion(from: number, to: number) {
    if (to < 0 || to >= order.length || !canEdit) return;
    runGuarded(() => {
      const next = [...order];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      patch({ question_ids: next });
      setIndex(to);
      setMessage("Question moved — click Save changes to persist.");
    });
  }

  function removeQuestion(pos: number) {
    if (!canEdit) return;
    runGuarded(() => {
      const next = order.filter((_, i) => i !== pos);
      patch({ question_ids: next });
      setIndex(Math.max(0, Math.min(index, next.length - 1)));
      setMessage("Question removed from this quiz — click Save changes to persist.");
    });
  }

  function replaceOrAdd(bankId: string) {
    if (!canEdit) return;
    runGuarded(() => {
      const next = [...order];
      if (replaceIndex !== null) next[replaceIndex] = bankId;
      else next.push(bankId);
      patch({ question_ids: next });
      setReplaceIndex(null);
      setPanel(null);
      setMessage("Question list updated — click Save changes to persist.");
      router.refresh();
    });
  }

  const bankItems = manage.bank.filter((b) =>
    !bankSearch.trim() || b.prompt.toLowerCase().includes(bankSearch.trim().toLowerCase()) || b.type.includes(bankSearch.trim().toLowerCase()),
  );
  const revealedIds = useMemo(() => new Set(Object.keys(revealed)), [revealed]);
  const editQuestionHref = (qid: string) => isAdmin ? `/admin/questions/${qid}` : `/dashboard/questions/${qid}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <Link href={backHref} className="text-xs font-semibold text-evergreen-800 underline-offset-2 hover:underline">← Back</Link>
          <h1 className="mt-1 font-display text-2xl font-semibold text-evergreen-950">View quiz</h1>
          <p className="mt-1 text-sm text-ink-soft">
            {data.title}
            {data.phase_label ? ` · ${data.phase_label}` : ""}
            {data.organization_name ? ` · ${data.organization_name}` : ""}
            {" · "}{orderedQuestions.length} question{orderedQuestions.length === 1 ? "" : "s"}
          </p>
          <p className="mt-0.5 text-xs text-ink-soft">Preview only — opening it never creates a live session or participant data.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={draft.status === "published" ? "green" : "amber"}>{draft.status}</Badge>
          <Button type="button" variant="outline" className="gap-1.5 text-xs" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Print / PDF
          </Button>
        </div>
      </div>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-evergreen-900/15 bg-paper p-3">
        <Button type="button" variant="outline" className="gap-1.5 text-xs" onClick={() => setPanel(panel === "settings" ? null : "settings")}>
          <Settings2 className="h-3.5 w-3.5" /> Settings &amp; actions
        </Button>
        {manage.permissions.canLaunch && (
          <Button type="button" variant="primary" className="gap-1.5 text-xs" onClick={() => setPanel(panel === "live" ? null : "live")}>
            <Play className="h-3.5 w-3.5" /> Launch live
          </Button>
        )}
        {canEdit && (
          <Button type="button" variant="outline" className="gap-1.5 text-xs" onClick={() => setPanel(panel === "questions" ? null : "questions")}>
            <Replace className="h-3.5 w-3.5" /> Questions
          </Button>
        )}
        <Button type="button" variant="outline" className="gap-1.5 text-xs" onClick={() => setProjecting(true)}>
          <Maximize2 className="h-3.5 w-3.5" /> Fullscreen projection
        </Button>
        {manage.permissions.canDuplicate && (
          <Button type="button" variant="outline" className="gap-1.5 text-xs" disabled={busy === "duplicate"} onClick={() => runGuarded(duplicate)}>
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </Button>
        )}
        {dirty && (
          <div className="ml-auto flex items-center gap-2">
            <Button type="button" variant="outline" className="gap-1 text-xs" onClick={() => { setDraft(draftFrom(manage)); setDirty(false); setMessage("Changes reverted."); }}>
              <RotateCcw className="h-3.5 w-3.5" /> Cancel
            </Button>
            <Button type="button" className="gap-1 text-xs" disabled={busy === "save"} onClick={() => runGuarded(save)}>
              <Check className="h-3.5 w-3.5" /> {busy === "save" ? "Saving…" : "Save changes"}
            </Button>
          </div>
        )}
      </div>

      {message && (
        <p role="status" className="rounded-xl border border-evergreen-200 bg-evergreen-50 px-4 py-2 text-xs text-evergreen-900">{message}</p>
      )}

      {/* Settings panel: timer, points, shuffle, publish, PDF */}
      {panel === "settings" && (
        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-6" aria-label="Quiz settings and actions">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Settings &amp; actions</h2>
          {needsConfirm && (
            <p role="status" className="mt-3 flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              <ShieldAlert className="h-4 w-4 shrink-0" /> This quiz is published or linked to an active session/exam; saving asks for confirmation. Existing answers and grades are never modified.
            </p>
          )}
          {canEdit ? (
            <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <label className="text-xs font-medium text-evergreen-900">
                Timer (seconds / question)
                <input type="number" min={5} max={3600} value={draft.time_per_question_seconds}
                  onChange={(e) => patch({ time_per_question_seconds: Number(e.target.value) })}
                  className="mt-1 w-full rounded-lg border border-evergreen-900/20 bg-white px-2.5 py-2 text-sm" />
              </label>
              <label className="text-xs font-medium text-evergreen-900">
                Status
                <select value={draft.status} onChange={(e) => patch({ status: e.target.value as Draft["status"] })}
                  className="mt-1 w-full rounded-lg border border-evergreen-900/20 bg-white px-2.5 py-2 text-sm">
                  <option value="draft">Draft</option>
                  <option value="published">Published</option>
                  <option value="archived">Archived</option>
                </select>
              </label>
              <div className="flex flex-col justify-center gap-2">
                <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                  <input type="checkbox" checked={draft.randomize_questions} onChange={(e) => patch({ randomize_questions: e.target.checked })} className="h-4 w-4 accent-evergreen-700" />
                  Shuffle questions
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                  <input type="checkbox" checked={draft.randomize_options} onChange={(e) => patch({ randomize_options: e.target.checked })} className="h-4 w-4 accent-evergreen-700" />
                  Shuffle options
                </label>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-ink-soft">Read-only access: settings are visible but cannot be changed with your permissions.</p>
          )}
          <div className="mt-4 border-t border-evergreen-900/10 pt-4">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-soft">Points per question</p>
            <div className="flex flex-wrap gap-2">
              {orderedQuestions.map((q, i) => q && (
                <label key={q.question_id} className="flex items-center gap-1.5 rounded-lg border border-evergreen-900/15 bg-paper px-2 py-1 text-xs">
                  Q{i + 1}
                  <input type="number" min={0} max={1000} step={0.5}
                    disabled={!canEdit}
                    value={draft.points[q.question_id] ?? q.points}
                    onChange={(e) => patch({ points: { ...draft.points, [q.question_id]: Number(e.target.value) } })}
                    className="w-14 rounded border border-evergreen-900/20 bg-white px-1 py-0.5 text-xs" />
                </label>
              ))}
            </div>
          </div>
          <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-evergreen-900/10 pt-4">
            {canEdit && dirty && (
              <Button type="button" onClick={() => runGuarded(save)} disabled={busy === "save"} className="text-xs">
                <Check className="mr-1.5 h-3.5 w-3.5" /> {busy === "save" ? "Saving…" : "Save settings"}
              </Button>
            )}
            <ButtonLink href={`/api/staff/quizzes/${data.quiz_id}/pdf?mode=paper`} variant="outline" className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" /> PDF — Subject
            </ButtonLink>
            <ButtonLink href={`/api/staff/quizzes/${data.quiz_id}/pdf?mode=corrige`} variant="outline" className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" /> PDF — Corrigé
            </ButtonLink>
          </div>
        </section>
      )}

      {/* Live launch panel: code + QR code, from the real session created on demand */}
      {panel === "live" && (
        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-6" aria-label="Launch live quiz">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Launch in live</h2>
          <p className="mt-1 text-xs text-ink-soft">
            Creates a real lobby session on demand, with a join code, QR code and organizer Host Control Screen. Opening this preview never creates a session.
          </p>
          {manage.active_sessions.length > 0 && (
            <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900">
              {manage.active_sessions.length} active session(s) already exist for this quiz: {manage.active_sessions.map((s) => `${s.join_code} (${s.status})`).join(", ")}.
            </p>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <Button type="button" disabled={busy === "launch" || draft.status !== "published"} onClick={() => runGuarded(launch)} className="gap-1.5 text-xs">
              <Play className="h-3.5 w-3.5" /> {busy === "launch" ? "Creating session…" : "Launch live session"}
            </Button>
            {draft.status !== "published" && (
              <span className="text-xs text-amber-800">Publish the quiz first (Settings → Status).</span>
            )}
          </div>
          {live && "ok" in live && (
            <div className="mt-5 flex flex-wrap items-center gap-5 rounded-xl border border-evergreen-700/30 bg-evergreen-50 p-4">
              {qr && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qr} alt="QR code to join this live quiz" className="h-32 w-32 rounded-lg border border-evergreen-900/15 bg-white p-1" />
              )}
              <div className="space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-800">Join code</p>
                <p className="font-display text-3xl font-bold tracking-widest text-evergreen-950">{live.join_code}</p>
                <p className="text-xs text-ink-soft">Students join at <code>/play/{live.join_code}</code> or scan the QR code.</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  <ButtonLink href={live.host_href} variant="primary" className="text-xs">Open Host Control Screen →</ButtonLink>
                  <Button type="button" variant="outline" className="text-xs" onClick={() => setProjecting(true)}>Project fullscreen</Button>
                </div>
              </div>
            </div>
          )}
          {live && "error" in live && <p role="alert" className="mt-3 text-xs text-red-700">{live.error}</p>}
        </section>
      )}

      {/* Question management: edit, replace, reorder, add, remove */}
      {panel === "questions" && canEdit && (
        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-6" aria-label="Manage quiz questions">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Edit, replace &amp; reorder questions</h2>
            <Button type="button" variant="outline" className="gap-1 text-xs" onClick={() => { setReplaceIndex(null); setPanel("bank"); }}>
              <Plus className="h-3.5 w-3.5" /> Add question
            </Button>
          </div>
          <p className="mt-1 text-xs text-ink-soft">Use arrows to reorder, “Replace” to swap with a question from the bank, “Edit” to open the full question editor. Click Save changes to persist.</p>
          <ul className="mt-4 space-y-2">
            {orderedQuestions.map((q, i) => q && (
              <li key={q.question_id} className="flex flex-wrap items-center gap-2 rounded-xl border border-evergreen-900/15 bg-paper px-3 py-2 text-xs">
                <span className="w-9 font-semibold text-evergreen-800">Q{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-evergreen-950">{q.view.prompt || q.view.type}</span>
                <div className="flex items-center gap-1">
                  <button type="button" aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => moveQuestion(i, i - 1)} className="rounded border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                  <button type="button" aria-label={`Move question ${i + 1} down`} disabled={i === orderedQuestions.length - 1} onClick={() => moveQuestion(i, i + 1)} className="rounded border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                  <ButtonLink href={editQuestionHref(q.question_id)} variant="outline" className="px-2.5 py-1 text-[11px]">Edit</ButtonLink>
                  <Button type="button" variant="outline" className="gap-1 px-2.5 py-1 text-[11px]" onClick={() => { setReplaceIndex(i); setPanel("bank"); }}><Replace className="h-3 w-3" /> Replace</Button>
                  <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => removeQuestion(i)} className="rounded border border-red-200 bg-white p-1.5 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}

      {panel === "bank" && canEdit && (
        <section className="rounded-2xl border border-evergreen-900/15 bg-white p-5 sm:p-6" aria-label="Question bank picker">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">
              {replaceIndex !== null ? `Replace question ${replaceIndex + 1}` : "Add a question from the bank"}
            </h2>
            <Button type="button" variant="outline" className="text-xs" onClick={() => setPanel("questions")}>← Back</Button>
          </div>
          <input type="search" placeholder="Search published questions…" value={bankSearch} onChange={(e) => setBankSearch(e.target.value)}
            className="mt-3 w-full rounded-lg border border-evergreen-900/20 bg-white px-3 py-2 text-sm" />
          <ul className="mt-3 max-h-80 space-y-1.5 overflow-y-auto">
            {bankItems.slice(0, 60).map((b) => (
              <li key={b.id} className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 bg-paper px-3 py-2 text-xs">
                <span className="min-w-0 flex-1 truncate text-evergreen-950">{b.prompt}</span>
                <Badge tone="gray">{b.type.replace(/_/g, " ")}</Badge>
                <Button type="button" variant="outline" className="px-2 py-1 text-[11px]" onClick={() => replaceOrAdd(b.id)}>Select</Button>
              </li>
            ))}
            {bankItems.length === 0 && <li className="p-3 text-xs text-ink-soft">No matching published question.</li>}
          </ul>
        </section>
      )}

      <div className="grid gap-5 lg:grid-cols-[220px_minmax(0,1fr)]">
        <aside className="rounded-2xl border border-evergreen-900/15 bg-paper p-3">
          <div className="flex items-center justify-between px-2 pb-2">
            <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Questions</span>
            <span className="text-[11px] text-ink-soft">{answersRevealed} key shown</span>
          </div>
          <div className="flex max-h-[70vh] flex-wrap gap-1.5 overflow-y-auto lg:flex-col lg:max-h-[75vh]">
            {orderedQuestions.map((q, i) => q && (
              <button
                key={q.question_id}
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
                  {draft.points[q.question_id] ?? q.points} pt{(draft.points[q.question_id] ?? q.points) === 1 ? "" : "s"}
                  {revealedIds.has(q.question_id) && <Eye className="h-3 w-3" aria-label="Answer shown" />}
                </span>
              </button>
            ))}
          </div>
        </aside>

        <div className="min-w-0 space-y-4">
          {current && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-evergreen-900/15 bg-cream px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm font-medium text-evergreen-950">
                <span>Question {current.number} of {orderedQuestions.length}</span>
                <span className="text-xs font-normal text-ink-soft">· {draft.points[current.question_id] ?? current.points} pt{(draft.points[current.question_id] ?? current.points) === 1 ? "" : "s"} · {current.view.type}</span>
              </div>
              <div className="flex items-center gap-2">
                <Button type="button" variant="outline" className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs" disabled={loading} onClick={toggleReveal}>
                  {revealed[current.question_id] ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  {revealed[current.question_id] ? "Hide answer" : loading ? "Loading…" : "Reveal answer & explanation"}
                </Button>
                <button type="button" aria-label="Previous question" disabled={index === 0} onClick={() => setIndex((i) => Math.max(0, i - 1))} className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"><ChevronLeft className="h-4 w-4" /></button>
                <button type="button" aria-label="Next question" disabled={index >= orderedQuestions.length - 1} onClick={() => setIndex((i) => Math.min(orderedQuestions.length - 1, i + 1))} className="rounded-lg border border-evergreen-900/15 bg-white p-1.5 text-evergreen-800 disabled:opacity-40"><ChevronRight className="h-4 w-4" /></button>
              </div>
            </div>
          )}

          {revealError && <p role="alert" className="rounded-xl bg-red-50 px-4 py-2 text-sm text-red-800">{revealError}</p>}

          {question && current && (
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
                      <RichContent doc={explanationDoc(revealed[current.question_id].explanation_doc)} text={revealed[current.question_id].explanation} />
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <p className="flex items-center gap-1.5 text-xs text-ink-soft">
        <X className="h-3 w-3" /> Opening this preview never records participant answers or creates a session.
      </p>

      {/* Fullscreen projection overlay */}
      {projecting && question && (
        <div className="fixed inset-0 z-[70] flex flex-col bg-evergreen-950 p-4 text-white sm:p-8" role="dialog" aria-modal="true" aria-label="Fullscreen projection">
          <div className="flex items-center justify-between gap-2 border-b border-white/20 pb-3 text-sm">
            <div>
              <p className="font-display text-lg font-semibold">{data.title}</p>
              <p className="text-xs text-white/70">Projection · Question {current?.number} / {orderedQuestions.length} · {draft.time_per_question_seconds}s · {draft.points[current?.question_id ?? ""] ?? current?.points} pt</p>
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" className="border-white/40 bg-white/10 text-xs text-white hover:bg-white/20" onClick={() => setProjecting(false)}>
                <X className="mr-1 h-3.5 w-3.5" /> Exit (Esc)
              </Button>
            </div>
          </div>
          <div className="mx-auto mt-6 w-full max-w-4xl flex-1 overflow-y-auto rounded-2xl bg-white p-5 text-evergreen-950 sm:p-8">
            <QuestionRunner question={{ ...question, reveal: null, explanation: null, explanation_doc: null }} onAnswer={() => {}} disabled displayQuestionNumber={current?.number ?? 1} />
          </div>
          <div className="mt-4 flex justify-center gap-3">
            <Button type="button" variant="outline" disabled={index === 0} className="border-white/40 bg-white/10 text-white" onClick={() => setIndex((i) => Math.max(0, i - 1))}>Previous</Button>
            <Button type="button" variant="outline" disabled={index >= orderedQuestions.length - 1} className="border-white/40 bg-white/10 text-white" onClick={() => setIndex((i) => Math.min(orderedQuestions.length - 1, i + 1))}>Next</Button>
          </div>
        </div>
      )}

      {/* Confirmation before modifying a live / in-progress quiz */}
      {confirmAction && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-evergreen-950/60 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-md rounded-2xl border border-evergreen-900/15 bg-white p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
              <div>
                <h3 className="font-display text-lg font-semibold text-evergreen-950">Confirm action</h3>
                <p className="mt-2 text-sm leading-relaxed text-ink-soft">{confirmText}</p>
              </div>
            </div>
            <div className="mt-6 flex justify-end gap-2">
              <Button type="button" variant="outline" onClick={() => setConfirmAction(null)}>Cancel</Button>
              <Button type="button" onClick={() => { const fn = confirmAction; setConfirmAction(null); fn(); }}>Confirm</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
