"use client";

import { RichContent } from "@/components/RichContent";
import { RichContentEditor, type UploadResult } from "@/components/editor/RichContentEditor";
import { Button, Field, Input, Select } from "@/components/ui";
import { docIsEmpty, docToPlainText, emptyDoc, type RichDoc } from "@/lib/content";
import { DIFFICULTIES, QUESTION_TYPES } from "@/lib/questionBankBrowse";
import { createQuestionForPaper } from "@/app/dashboard/paper-builder/createQuestionAction";
import { uploadQuestionImage } from "@/app/dashboard/questions/actions";
import { X } from "lucide-react";
import { useState } from "react";

type Opt = { doc: RichDoc; label: string; is_correct: boolean };

const CHOICE_TYPES = new Set(["single_choice", "multiple_select", "true_false", "poll"]);
const LABEL_TYPES = new Set(["short_answer", "ordering"]);
const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H"];

function newRequestId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = Math.floor(Math.random() * 16);
    return (c === "x" ? r : (r & 3) | 8).toString(16);
  });
}

export function CreateQuestionInPaper({
  open,
  onClose,
  subjects,
  classes,
  chapters,
  defaultSubjectId,
  canPublish,
  onCreated,
}: {
  open: boolean;
  onClose: () => void;
  subjects: { id: string; name: string; count: number }[];
  classes: { id: string; name: string }[];
  chapters: string[];
  defaultSubjectId?: string;
  canPublish: boolean;
  onCreated: (q: {
    id: string;
    type: string;
    prompt: string;
    prompt_doc: RichDoc | null;
    points: number;
    status: string;
    topic: string | null;
    subject_id: string | null;
    class_id: string | null;
    language: string | null;
    difficulty: string | null;
    config: Record<string, unknown> | null;
    subjects?: { id: string; name: string } | { id: string; name: string }[] | null;
    classes?: { id: string; name: string } | { id: string; name: string }[] | null;
  }, status: "draft" | "published") => void;
}) {
  const [requestId, setRequestId] = useState(newRequestId);
  const [type, setType] = useState("single_choice");
  const [subjectId, setSubjectId] = useState(defaultSubjectId ?? "");
  const [classId, setClassId] = useState("");
  const [chapter, setChapter] = useState("");
  const [difficulty, setDifficulty] = useState("medium");
  const [language, setLanguage] = useState("");
  const [promptDoc, setPromptDoc] = useState<RichDoc>(() => emptyDoc());
  const [options, setOptions] = useState<Opt[]>(() => [
    { doc: emptyDoc(), label: "", is_correct: true },
    { doc: emptyDoc(), label: "", is_correct: false },
    { doc: emptyDoc(), label: "", is_correct: false },
    { doc: emptyDoc(), label: "", is_correct: false },
  ]);
  const [explanationDoc, setExplanationDoc] = useState<RichDoc>(() => emptyDoc());
  const [points, setPoints] = useState(1);
  const [numericAnswer, setNumericAnswer] = useState("");
  const [tolerance, setTolerance] = useState("0");
  const [acceptedAnswers, setAcceptedAnswers] = useState("");
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (!open) return null;

  const isChoice = CHOICE_TYPES.has(type);
  const isLabel = LABEL_TYPES.has(type);
  const promptText = docToPlainText(promptDoc);
  const promptEmpty = !promptText.trim() && docIsEmpty(promptDoc);

  const upload = async (file: File): Promise<UploadResult> => {
    const formData = new FormData();
    formData.set("file", file);
    return uploadQuestionImage(formData);
  };

  function resetForm() {
    setRequestId(newRequestId());
    setType("single_choice");
    setSubjectId(defaultSubjectId ?? "");
    setClassId("");
    setChapter("");
    setDifficulty("medium");
    setLanguage("");
    setPromptDoc(emptyDoc());
    setOptions([
      { doc: emptyDoc(), label: "", is_correct: true },
      { doc: emptyDoc(), label: "", is_correct: false },
      { doc: emptyDoc(), label: "", is_correct: false },
      { doc: emptyDoc(), label: "", is_correct: false },
    ]);
    setExplanationDoc(emptyDoc());
    setPoints(1);
    setNumericAnswer("");
    setTolerance("0");
    setAcceptedAnswers("");
    setPreview(false);
    setError(null);
    setNotice(null);
  }

  function validate(): string | null {
    if (promptEmpty) return "Write the question first.";
    if (isChoice) {
      const filled = options.map((o, i) => ({ ...o, label: o.label.trim() || docToPlainText(o.doc).trim(), i }))
        .filter((o) => o.label.length > 0);
      if (filled.length < 2) return "Add at least two answer options.";
      if (type === "single_choice" || type === "true_false" || type === "poll") {
        if (filled.filter((o) => o.is_correct).length !== 1) return "Mark exactly one option as the correct answer.";
      } else if (!filled.some((o) => o.is_correct)) return "Mark at least one option as correct.";
    }
    if (type === "numeric" && (numericAnswer.trim() === "" || Number.isNaN(Number(numericAnswer)))) {
      return "Enter the correct numeric answer.";
    }
    if (isLabel && !acceptedAnswers.split("\n").some((s) => s.trim())) {
      return "Enter at least one accepted answer.";
    }
    return null;
  }

  const setOpt = (i: number, patch: Partial<Opt>) =>
    setOptions((prev) => prev.map((o, idx) => (idx === i ? { ...o, ...patch } : o)));

  async function submit(status: "draft" | "published") {
    const validationError = validate();
    if (validationError) {
      setError(validationError);
      setPreview(false);
      return;
    }
    const filledOptions = isChoice
      ? options
          .map((o) => ({ label: o.label.trim() || docToPlainText(o.doc).trim(), is_correct: o.is_correct, content_doc: docIsEmpty(o.doc) ? null : o.doc }))
          .filter((o) => o.label.length > 0)
      : [];
    setBusy(true);
    setError(null);
    setNotice(null);
    const res = await createQuestionForPaper({
      requestId,
      status,
      type: type as "single_choice",
      subjectId: subjectId || null,
      classId: classId || null,
      chapter: chapter.trim() || undefined,
      difficulty: difficulty as "medium",
      language: (language || null) as "en" | null,
      prompt: promptText.trim(),
      prompt_doc: docIsEmpty(promptDoc) ? null : promptDoc,
      explanation: docToPlainText(explanationDoc).trim() || undefined,
      explanation_doc: docIsEmpty(explanationDoc) ? null : explanationDoc,
      points: Number(points) || 1,
      options: filledOptions.map((o) => ({ label: o.label, is_correct: o.is_correct, content_doc: o.content_doc })),
      ...(type === "numeric" ? { numericAnswer: Number(numericAnswer), tolerance: Number(tolerance) || 0 } : {}),
      ...(isLabel ? { acceptedAnswers: acceptedAnswers.split("\n").map((s) => s.trim()).filter(Boolean) } : {}),
    });
    setBusy(false);
    if ("error" in res) {
      // Permission or server failure: keep every field intact, no paper changes.
      setError(res.error);
      return;
    }
    const subject = subjects.find((s) => s.id === (subjectId || defaultSubjectId));
    const cls = classes.find((c) => c.id === classId);
    onCreated({
      id: res.id,
      type,
      prompt: promptText.trim(),
      prompt_doc: docIsEmpty(promptDoc) ? null : promptDoc,
      points: Number(points) || 1,
      status: res.status,
      topic: chapter.trim() || null,
      subject_id: subjectId || null,
      class_id: classId || null,
      language: language || null,
      difficulty,
      config: type === "numeric"
        ? { numeric_answer: Number(numericAnswer), tolerance: Number(tolerance) || 0 }
        : isLabel
          ? { accepted_answers: acceptedAnswers.split("\n").map((s) => s.trim()).filter(Boolean) }
          : {},
      subjects: subject ? [{ id: subject.id, name: subject.name }] : null,
      classes: cls ? [{ id: cls.id, name: cls.name }] : null,
    }, res.status);
    setNotice(
      res.status === "published"
        ? res.alreadyExists
          ? "Question already published and already in this paper — no duplicate was created."
          : "Question published in the bank and added to this paper."
        : "Draft saved in the bank. Publish it to add it to this paper.",
    );
    resetForm();
    // Keep the short success banner visible for a moment, then close.
    setTimeout(onClose, 900);
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-evergreen-950/50 p-4 sm:p-6" role="dialog" aria-modal="true" aria-label="Create a question">
      <div className="my-2 w-full max-w-3xl rounded-2xl border border-evergreen-950/15 bg-white shadow-2xl">
        <div className="flex items-center justify-between border-b border-evergreen-950/10 px-6 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Create a question</h2>
            <p className="text-xs text-ink-soft">
              Write it here without leaving the paper. Published questions go straight into their subject in the bank and into this paper.
            </p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close create a question" className="rounded-lg p-1.5 text-ink-soft hover:bg-cream">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-4 px-6 py-5">
          {notice && <p role="status" className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{notice}</p>}
          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">{error}</p>}

          <div className="flex items-center gap-2">
            <Button type="button" variant={preview ? "outline" : "primary"} className="h-8 px-3 py-1 text-xs" onClick={() => { setPreview(false); setError(null); }}>
              Edit
            </Button>
            <Button type="button" variant={preview ? "primary" : "outline"} className="h-8 px-3 py-1 text-xs" onClick={() => { setError(null); setPreview(true); }}>
              Preview before saving
            </Button>
          </div>

          {preview ? (
            <div className="rounded-xl border border-evergreen-950/10 bg-[#f8f9f6] p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-soft">
                {[subjects.find((s) => s.id === subjectId)?.name ?? "Non classées", classes.find((c) => c.id === classId)?.name, chapter, type.replace(/_/g, " "), `${points} marks`].filter(Boolean).join(" · ")}
              </p>
              <div className="mt-3 text-[15px] leading-relaxed text-[#062518]">
                <RichContent doc={docIsEmpty(promptDoc) ? null : promptDoc} text={promptText} />
              </div>
              {isChoice && (
                <ul className="mt-4 space-y-2">
                  {options.map((o, i) => {
                    const label = o.label.trim() || docToPlainText(o.doc).trim();
                    if (!label) return null;
                    return (
                      <li key={i} className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-sm ${o.is_correct ? "border-emerald-300 bg-emerald-50" : "border-evergreen-950/10 bg-white"}`}>
                        <span className="font-bold">{LETTERS[i] ?? i + 1}.</span>
                        <span className="flex-1">{docIsEmpty(o.doc) ? label : <RichContent doc={o.doc} text={label} />}</span>
                        {o.is_correct && <span className="text-xs font-semibold text-emerald-800">Correct</span>}
                      </li>
                    );
                  })}
                </ul>
              )}
              {type === "numeric" && <p className="mt-3 text-xs text-ink-soft">Numeric answer: {numericAnswer} (±{tolerance || 0})</p>}
              {isLabel && <p className="mt-3 text-xs text-ink-soft">Accepted answers: {acceptedAnswers.split("\n").filter(Boolean).join(" · ")}</p>}
              {!docIsEmpty(explanationDoc) && (
                <div className="mt-4 border-t border-evergreen-950/10 pt-3 text-sm">
                  <p className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Explanation</p>
                  <RichContent doc={explanationDoc} text={docToPlainText(explanationDoc)} />
                </div>
              )}
            </div>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Field label="Subject">
                  <Select value={subjectId} onChange={(e) => setSubjectId(e.target.value)} className="h-9 py-1 text-xs" aria-label="Question subject">
                    <option value="">Non classées</option>
                    {subjects.filter((s) => s.id !== "00000000-0000-0000-0000-000000000000").map((s) => (
                      <option key={s.id} value={s.id}>{s.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="Class">
                  <Select value={classId} onChange={(e) => setClassId(e.target.value)} className="h-9 py-1 text-xs" aria-label="Question class">
                    <option value="">No class</option>
                    {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </Select>
                </Field>
                <Field label="Type">
                  <Select value={type} onChange={(e) => setType(e.target.value)} className="h-9 py-1 text-xs" aria-label="Question type">
                    {QUESTION_TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </Select>
                </Field>
                <Field label="Points">
                  <Input type="number" min={0} max={1000} value={points} onChange={(e) => setPoints(Number(e.target.value))} className="h-9 py-1 text-xs" aria-label="Question points" />
                </Field>
                <Field label="Chapter / topic">
                  <Input list="m8-chapters" value={chapter} onChange={(e) => setChapter(e.target.value)} placeholder="e.g. Algebra" className="h-9 py-1 text-xs" aria-label="Question chapter" />
                  <datalist id="m8-chapters">{chapters.slice(0, 100).map((c) => <option key={c} value={c} />)}</datalist>
                </Field>
                <Field label="Difficulty">
                  <Select value={difficulty} onChange={(e) => setDifficulty(e.target.value)} className="h-9 py-1 text-xs" aria-label="Question difficulty">
                    {DIFFICULTIES.map((d) => <option key={d} value={d}>{d}</option>)}
                  </Select>
                </Field>
                <Field label="Language">
                  <Select value={language} onChange={(e) => setLanguage(e.target.value)} className="h-9 py-1 text-xs" aria-label="Question language">
                    <option value="">Not specified</option>
                    <option value="en">English</option>
                    <option value="fr">Français</option>
                    <option value="es">Español</option>
                    <option value="pt">Português</option>
                  </Select>
                </Field>
              </div>

              <Field as="div" label="Question prompt" hint="Text, Math, LaTeX, uploaded images and diagrams are all supported.">
                <RichContentEditor value={promptDoc} onChange={setPromptDoc} uploadImage={upload} ariaLabel="Question prompt" />
              </Field>

              {isChoice && (
                <div>
                  <p className="mb-2 text-sm font-medium text-evergreen-900">Answer options & correct answer</p>
                  <div className="space-y-2">
                    {options.map((o, i) => (
                      <div key={i} className="rounded-xl border border-evergreen-900/10 bg-cream p-2.5">
                        <div className="mb-1.5 flex items-center gap-3 text-xs">
                          <span className="font-bold text-evergreen-900">{LETTERS[i] ?? i + 1}</span>
                          <label className="flex items-center gap-1.5 font-medium text-evergreen-900">
                            <input
                              type={type === "multiple_select" ? "checkbox" : "radio"}
                              name="correct-option"
                              checked={o.is_correct}
                              onChange={() => setOptions((prev) => prev.map((x, idx) => ({
                                ...x,
                                is_correct: type === "multiple_select" ? (idx === i ? !x.is_correct : x.is_correct) : idx === i,
                              })))}
                              className="h-4 w-4 accent-evergreen-700"
                            />
                            Correct answer
                          </label>
                          <button type="button" className="ml-auto text-red-700" onClick={() => setOptions((prev) => prev.filter((_, idx) => idx !== i))}>Remove</button>
                        </div>
                        <RichContentEditor value={o.doc} onChange={(doc) => setOpt(i, { doc })} compact uploadImage={upload} ariaLabel={`Option ${LETTERS[i] ?? i + 1}`} />
                        <Input value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} placeholder="Plain-text option label (optional if written above)" className="mt-1.5 h-8 py-1 text-xs" aria-label={`Option ${LETTERS[i] ?? i + 1} label`} />
                      </div>
                    ))}
                  </div>
                  <Button type="button" variant="ghost" className="mt-2" onClick={() => setOptions((p) => [...p, { doc: emptyDoc(), label: "", is_correct: false }])}>
                    + Add option
                  </Button>
                </div>
              )}

              {type === "numeric" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Correct numeric answer">
                    <Input value={numericAnswer} onChange={(e) => setNumericAnswer(e.target.value)} placeholder="e.g. 12.5" className="h-9 py-1 text-xs" />
                  </Field>
                  <Field label="Tolerance">
                    <Input value={tolerance} onChange={(e) => setTolerance(e.target.value)} placeholder="0" className="h-9 py-1 text-xs" />
                  </Field>
                </div>
              )}

              {isLabel && (
                <Field label="Accepted answers" hint="One exact answer per line">
                  <textarea value={acceptedAnswers} onChange={(e) => setAcceptedAnswers(e.target.value)} rows={3} className="w-full rounded-lg border border-evergreen-900/20 bg-white px-3 py-2 text-sm" />
                </Field>
              )}

              <Field as="div" label="Explanation / mark scheme" hint="Visible when a teacher reveals answers.">
                <RichContentEditor value={explanationDoc} onChange={setExplanationDoc} compact uploadImage={upload} ariaLabel="Question explanation" />
              </Field>
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-evergreen-950/10 px-6 py-4">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <div className="flex flex-wrap gap-2">
            {canPublish && (
              <Button type="button" variant="gold" disabled={busy} onClick={() => void submit("published")}>
                {busy ? "Saving…" : "Publish and add to paper"}
              </Button>
            )}
            <Button type="button" variant="outline" disabled={busy} onClick={() => void submit("draft")}>
              {busy ? "Saving…" : "Save as draft"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
