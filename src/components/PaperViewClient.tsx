"use client";

import { RichContent } from "@/components/RichContent";
import { QuestionFigure } from "@/components/QuestionFigure";
import { RichContentEditor, type UploadResult } from "@/components/editor/RichContentEditor";
import { Badge, Button, ButtonLink, Card, Field, Input, Select, Textarea } from "@/components/ui";
import type { RichDoc } from "@/lib/content";
import { formatDuration } from "@/lib/examPaper";
import type { PaperViewData, PaperViewEditable } from "@/lib/paperView";
import type { PaperEditItem, SavePaperViewInput } from "@/lib/paperViewActions";
import { cn } from "@/lib/utils";
import {
  ArrowDown, ArrowUp, Check, Copy, Download, Eye, EyeOff, FileDown,
  GripVertical, Pencil, Plus, Printer, RotateCcw, Save, Search, Trash2, X,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

interface DraftItem {
  key: string;
  quiz_question_id: string;
  question_id: string;
  section_id: string | null;
  points: number;
  editable: PaperViewEditable;
  replace_with_question_id: string | null;
  edit_scope: "this_paper" | "everywhere";
  changed: boolean;
  usages: { other_papers: number; linked_exams: number; dedicated_clone: boolean };
}

type ConfirmKind = "save" | "cancel" | "revert" | "leave";

const CHOICE_TYPES = new Set(["single_choice", "multiple_select", "true_false"]);

function draftFrom(data: PaperViewData): DraftItem[] {
  return data.questions.map((q) => ({
    key: q.quiz_question_id,
    quiz_question_id: q.quiz_question_id,
    question_id: q.question_id,
    section_id: q.section_id,
    points: q.points,
    editable: structuredClone(q.editable),
    replace_with_question_id: null,
    edit_scope: "this_paper",
    changed: false,
    usages: q.usages,
  }));
}

export function PaperViewClient({
  data,
  backHref,
  saveEdits,
  duplicatePaper,
  uploadImage,
}: {
  data: PaperViewData;
  backHref: string;
  saveEdits: (raw: SavePaperViewInput) => Promise<{ ok: true } | { error: string }>;
  duplicatePaper: (raw: { paper_id: string; scope: PaperViewData["scope"] }) => Promise<{ ok: true; href: string } | { error: string }>;
  uploadImage?: (formData: FormData) => Promise<UploadResult>;
}) {
  const router = useRouter();
  const [savedDraft, setSavedDraft] = useState<DraftItem[]>(() => draftFrom(data));
  const [draft, setDraft] = useState<DraftItem[]>(() => draftFrom(data));
  const [title, setTitle] = useState(data.header.title);
  const [instructions, setInstructions] = useState(data.header.instructions ?? "");
  const [revealAnswers, setRevealAnswers] = useState(false);
  const [editMode, setEditMode] = useState(false);
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [bankFor, setBankFor] = useState<null | { mode: "add" } | { mode: "replace"; key: string }>(null);
  const [bankSearch, setBankSearch] = useState("");
  const [confirm, setConfirm] = useState<ConfirmKind | null>(null);
  const [confirmExam, setConfirmExam] = useState(false);
  const [confirmGlobal, setConfirmGlobal] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "error"; text: string } | null>(null);
  const [dragKey, setDragKey] = useState<string | null>(null);
  const [dragOverKey, setDragOverKey] = useState<string | null>(null);
  const justSavedRef = useRef(false);

  const dirty = useMemo(
    () => draft.length !== savedDraft.length || JSON.stringify(draft) !== JSON.stringify(savedDraft)
      || title !== data.header.title || instructions !== (data.header.instructions ?? ""),
    [draft, savedDraft, title, instructions, data.header.title, data.header.instructions],
  );

  // Keep the draft aligned with server truth after a refresh (save, revert, cancel).
  useEffect(() => {
    const fresh = draftFrom(data);
    setDraft(fresh);
    setSavedDraft(fresh);
    setTitle(data.header.title);
    setInstructions(data.header.instructions ?? "");
    if (justSavedRef.current) {
      justSavedRef.current = false;
      setEditMode(false);
      setMessage({ type: "ok", text: "Paper saved. The changes are live immediately." });
    }
  }, [data]);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const hasLinkedExam = data.linked_exams.some((e) => e.in_progress || e.has_attempts);
  const hasGlobalEdit = draft.some((i) => i.changed && i.edit_scope === "everywhere" && !i.replace_with_question_id);
  const relevantBank = useMemo(() => {
    const q = bankSearch.trim().toLowerCase();
    return data.bank.filter((b) => !q || b.prompt.toLowerCase().includes(q) || b.type.includes(q)).slice(0, 80);
  }, [bankSearch, data.bank]);

  const updateItem = useCallback((key: string, patch: Partial<DraftItem>) => {
    setDraft((prev) => prev.map((item) => item.key === key ? { ...item, ...patch, changed: true } : item));
  }, []);

  function moveItem(from: number, to: number, targetSection?: string | null) {
    setDraft((prev) => {
      if (from < 0 || from >= prev.length || to < 0 || to > prev.length) return prev;
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      const clamped = Math.min(to, next.length);
      next.splice(clamped, 0, {
        ...moved,
        ...(targetSection !== undefined ? { section_id: targetSection, changed: true } : {}),
      });
      return next;
    });
  }

  function removeItem(key: string) {
    setDraft((prev) => prev.filter((i) => i.key !== key));
  }

  function chooseBankQuestion(bankId: string) {
    if (bankFor?.mode === "replace") {
      const b = data.bank.find((x) => x.id === bankId);
      if (!b) return;
      updateItem(bankFor.key, {
        replace_with_question_id: b.id,
        points: Number(b.points ?? 1),
        changed: true,
      });
    } else if (bankFor?.mode === "add") {
      const b = data.bank.find((x) => x.id === bankId);
      if (!b) return;
      if (draft.some((i) => i.question_id === b.id && !i.replace_with_question_id)) {
        setMessage({ type: "error", text: "This question is already in the paper." });
        setBankFor(null);
        return;
      }
      setDraft((prev) => [...prev, {
        key: `new-${b.id}-${Date.now()}`,
        quiz_question_id: `new-${b.id}`,
        question_id: b.id,
        section_id: typeof b.config.paper_section === "string" ? b.config.paper_section : (CHOICE_TYPES.has(b.type) ? "A" : "B"),
        points: Number(b.points ?? 1),
        editable: {
          type: b.type, prompt: b.prompt, prompt_doc: b.prompt_doc ?? null,
          explanation: null, explanation_doc: null, points: Number(b.points ?? 1),
          difficulty: "medium", topic: b.topic, status: b.status,
          config: b.config, media_url: typeof b.config.media_url === "string" ? b.config.media_url : null,
          media_type: typeof b.config.media_type === "string" ? b.config.media_type : null,
          options: b.options,
        },
        replace_with_question_id: null,
        edit_scope: "this_paper",
        changed: true,
        usages: { other_papers: 0, linked_exams: 0, dedicated_clone: false },
      }]);
    }
    setBankFor(null);
  }

  async function performSave() {
    setBusy("save");
    setMessage(null);
    const items: PaperEditItem[] = draft.map((i) => ({
      quiz_question_id: i.quiz_question_id,
      question_id: i.question_id,
      section_id: i.section_id,
      points: i.points,
      ...(i.replace_with_question_id ? { replace_with_question_id: i.replace_with_question_id } : {}),
      ...(i.changed && !i.replace_with_question_id && !isOnlyReorder(i)
        ? { edit: { ...i.editable, points: i.points, scope: i.edit_scope } } : {}),
    }));
    const res = await saveEdits({
      paper_id: data.paper_id,
      scope: data.scope,
      title,
      instructions,
      items,
      confirm_in_progress: confirmExam,
      confirm_linked_exam: confirmExam,
    });
    setBusy(null);
    setConfirm(null);
    if ("error" in res) {
      setMessage({ type: "error", text: res.error });
      return;
    }
    justSavedRef.current = true;
    setConfirmExam(false);
    setConfirmGlobal(false);
    router.refresh();
  }

  function isOnlyReorder(i: DraftItem): boolean {
    const original = savedDraft.find((s) => s.key === i.key);
    if (!original) return false;
    return JSON.stringify({ ...i.editable, points: i.points }) === JSON.stringify({ ...original.editable, points: original.points })
      && i.section_id === original.section_id && !i.changed;
  }

  function requestSave() {
    if (!draft.length) {
      setMessage({ type: "error", text: "A paper must have at least one question." });
      return;
    }
    setConfirm("save");
  }

  function doCancelOrRevert() {
    setConfirm(null);
    setDraft(draftFrom(data));
    setSavedDraft(draftFrom(data));
    setTitle(data.header.title);
    setInstructions(data.header.instructions ?? "");
    setEditMode(false);
    setEditingKey(null);
    setConfirmExam(false);
    setConfirmGlobal(false);
    router.refresh();
    setMessage({ type: "ok", text: "Unsaved changes discarded — back to the saved version." });
  }

  async function doDuplicate() {
    setBusy("duplicate");
    setMessage(null);
    const res = await duplicatePaper({ paper_id: data.paper_id, scope: data.scope });
    setBusy(null);
    if ("error" in res) return setMessage({ type: "error", text: res.error });
    router.push(res.href);
    router.refresh();
  }

  const exportHref = (format: "pdf" | "docx", mode: "paper" | "corrige") =>
    `${data.export_base}?scope=${data.scope}&format=${format}&mode=${mode}`;
  const activeEditor = draft.find((i) => i.key === editingKey) ?? null;
  const totalMarks = draft.reduce((s, i) => s + Number(i.points || 0), 0);

  return (
    <div className={cn("space-y-5", revealAnswers && "show-paper-answers")}>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-evergreen-900/15 bg-white p-3 print:hidden">
        <div className="mr-auto min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-display text-sm font-semibold text-evergreen-950">View paper</span>
            <Badge tone={data.status === "published" ? "green" : "gold"}>{data.status ?? "draft"}</Badge>
            {dirty && <Badge tone="amber">Unsaved changes</Badge>}
          </div>
          <p className="text-xs text-ink-soft">
            {draft.length} questions · {totalMarks} marks · exact candidate / printed view
            {hasLinkedExam ? " · linked to an examination" : ""}
          </p>
        </div>

        <Button type="button" variant={revealAnswers ? "primary" : "outline"} className="gap-1.5 text-xs" onClick={() => setRevealAnswers((v) => !v)}>
          {revealAnswers ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
          {revealAnswers ? "Hide answers" : "Show answers"}
        </Button>
        {data.permissions.canPrint && (
          <>
            <Button type="button" variant="outline" className="gap-1.5 text-xs" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <ButtonLink href={exportHref("pdf", "paper")} variant="outline" className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" /> PDF subject
            </ButtonLink>
            <ButtonLink href={exportHref("pdf", "corrige")} variant="outline" className="gap-1.5 text-xs">
              <FileDown className="h-3.5 w-3.5" /> PDF corrigé
            </ButtonLink>
            <ButtonLink href={exportHref("docx", "paper")} variant="outline" className="gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> Word subject
            </ButtonLink>
            <ButtonLink href={exportHref("docx", "corrige")} variant="outline" className="gap-1.5 text-xs">
              <Download className="h-3.5 w-3.5" /> Word corrigé
            </ButtonLink>
          </>
        )}
        {data.permissions.canDuplicate && (
          <Button type="button" variant="outline" className="gap-1.5 text-xs" disabled={busy === "duplicate"} onClick={doDuplicate}>
            <Copy className="h-3.5 w-3.5" /> Duplicate
          </Button>
        )}
        {data.permissions.canEdit && !editMode && (
          <Button type="button" variant="gold" className="gap-1.5 text-xs" onClick={() => setEditMode(true)}>
            <Pencil className="h-3.5 w-3.5" /> Edit paper
          </Button>
        )}
        <ButtonLink href={backHref} variant="ghost" className="text-xs">← Back</ButtonLink>
      </div>

      {message && (
        <p role={message.type === "error" ? "alert" : "status"}
          className={cn("rounded-xl px-4 py-3 text-sm", message.type === "error" ? "bg-red-50 text-red-800" : "bg-evergreen-50 text-evergreen-900")}>
          {message.text}
        </p>
      )}

      {hasLinkedExam && (
        <div className="rounded-xl border border-gold-300 bg-gold-50/60 px-4 py-3 text-xs text-evergreen-950 print:hidden">
          <strong>Linked examination:</strong>{" "}
          {data.linked_exams.map((e) => e.title).join(", ")}.
          Existing candidate marks and attempt results are never modified by editing this paper; a confirmation is required before saving.
        </div>
      )}

      {/* Edit controls */}
      {editMode && data.permissions.canEdit && (
        <Card className="space-y-3 p-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display text-base font-semibold text-evergreen-950">Question Paper Builder · Edit mode</h2>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" className="gap-1 text-xs" onClick={() => { setBankSearch(""); setBankFor({ mode: "add" }); }}>
                <Plus className="h-3.5 w-3.5" /> Add question
              </Button>
              <Button type="button" variant="outline" className="gap-1 text-xs" onClick={() => setConfirm("revert")}>
                <RotateCcw className="h-3.5 w-3.5" /> Revert to previous version
              </Button>
              <Button type="button" variant="ghost" className="gap-1 text-xs" onClick={() => setConfirm("cancel")}>
                <X className="h-3.5 w-3.5" /> Cancel
              </Button>
              <Button type="button" variant="gold" className="gap-1 text-xs" disabled={busy === "save"} onClick={requestSave}>
                <Save className="h-3.5 w-3.5" /> {busy === "save" ? "Saving…" : "Save"}
              </Button>
            </div>
          </div>
          <p className="text-xs text-ink-soft">
            Drag a question onto another question or a section header to reorder or move it between sections; arrows also work.
            Numbering updates automatically. By default an edit creates a dedicated copy for THIS paper only — the bank and other uses stay untouched unless you explicitly choose “Everywhere”.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Paper title">
              <Input value={title} onChange={(e) => { setTitle(e.target.value); }} />
            </Field>
            <Field label="General instructions">
              <Textarea rows={2} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            </Field>
          </div>
        </Card>
      )}

      {/* The exact printed / candidate paper */}
      <article className="paper-document bg-white p-5 text-ink sm:p-8 print:p-0">
        <header className="paper-cover border-b-2 border-black pb-6 text-center">
          {data.header.showLogo && data.header.organizationLogoUrl && (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={data.header.organizationLogoUrl} alt="" className="mx-auto h-16 w-auto max-w-[20rem] object-contain" />
          )}
          <p className="mt-2 text-lg font-bold uppercase tracking-wide">{data.header.organizationName}</p>
          <p className="mt-1 text-sm font-semibold uppercase tracking-[0.2em]">Official Examination Paper</p>
          {data.header.period && <p className="mt-1 text-base font-bold uppercase">{data.header.period}</p>}
          <h1 className="mt-3 text-2xl font-bold sm:text-3xl">{title || "Untitled paper"}</h1>
          <p className="mt-3 text-sm">
            {[
              data.header.academicYear && `Academic Year: ${data.header.academicYear}`,
              data.header.gradeLabel && `Grade: ${data.header.gradeLabel}`,
              data.header.subject && `Subject: ${data.header.subject}`,
              data.header.durationMinutes ? `Duration: ${formatDuration(data.header.durationMinutes)}` : null,
              `Total Marks: ${totalMarks}`,
            ].filter(Boolean).join(" · ")}
          </p>
          <div className="mt-6 space-y-3 text-left text-sm sm:text-base">
            <p>Candidate name: ______________________________________________________</p>
            <p>Candidate reference: ___________________________ Class: __________________</p>
            <p>Date: ___________________________</p>
          </div>
          {instructions && (
            <section className="mt-6 text-left">
              <h2 className="font-bold">General Instructions</h2>
              <p className="mt-2 whitespace-pre-wrap">{instructions}</p>
            </section>
          )}
          {data.sections.length > 0 && (
            <div className="mt-5 space-y-2 text-left">
              {data.sections.map((s) => {
                const qs = draft.filter((i) => i.section_id === s.id);
                const marks = qs.reduce((sum, i) => sum + Number(i.points || 0), 0);
                return (
                  <div key={s.id}
                    onDragOver={editMode ? (e) => { e.preventDefault(); setDragOverKey(`section:${s.id}`); } : undefined}
                    onDrop={editMode ? (e) => {
                      e.preventDefault();
                      const from = draft.findIndex((i) => i.key === dragKey);
                      if (from >= 0) moveItem(from, draft.length, s.id);
                      setDragKey(null); setDragOverKey(null);
                    } : undefined}
                    className={cn("rounded border border-gray-400 px-4 py-2", dragOverKey === `section:${s.id}` && "bg-evergreen-50 ring-2 ring-evergreen-600")}>
                    <p className="font-bold">{s.title} <span className="font-normal">· {qs.length} questions · {marks} marks</span></p>
                    {s.instructions && <p className="text-sm text-gray-600">{s.instructions}</p>}
                  </div>
                );
              })}
            </div>
          )}
        </header>

        <section aria-label="Examination questions">
          {draft.map((item, i) => {
            const original = data.questions.find((q) => q.quiz_question_id === item.quiz_question_id);
            const section = data.sections.find((s) => s.id === item.section_id);
            const showSection = section && (i === 0 || draft[i - 1].section_id !== item.section_id);
            const isDragging = dragOverKey === item.key;
            return (
              <div key={item.key} id={`paper-q-${i + 1}`}
                onDragOver={editMode ? (e) => { e.preventDefault(); setDragOverKey(item.key); } : undefined}
                onDrop={editMode ? (e) => {
                  e.preventDefault();
                  const from = draft.findIndex((x) => x.key === dragKey);
                  const to = draft.findIndex((x) => x.key === item.key);
                  if (from >= 0 && to >= 0) moveItem(from, to, item.section_id);
                  setDragKey(null); setDragOverKey(null);
                } : undefined}
                className={cn(isDragging && "border-t-2 border-evergreen-700")}
              >
                {showSection ? (
                  <h2 className="mt-8 border-y-2 border-black py-3 text-center text-lg font-bold uppercase">{section.title}</h2>
                ) : null}
                <div className="paper-question border-b border-gray-300 py-5">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-center gap-2">
                      {editMode && (
                        <span draggable onDragStart={() => setDragKey(item.key)} onDragEnd={() => { setDragKey(null); setDragOverKey(null); }}
                          className="cursor-grab rounded p-1 text-evergreen-700 hover:bg-evergreen-50 print:hidden" title="Drag to reorder">
                          <GripVertical className="h-4 w-4" />
                        </span>
                      )}
                      <h3 className="font-bold">Question {i + 1}</h3>
                      {item.changed && editMode && <Badge tone="amber" className="print:hidden">Edited</Badge>}
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="shrink-0">[{item.points} mark{Number(item.points) === 1 ? "" : "s"}]</span>
                      {editMode && (
                        <div className="flex items-center gap-1 print:hidden">
                          <button type="button" aria-label={`Move question ${i + 1} up`} disabled={i === 0}
                            onClick={() => moveItem(i, i - 1)} className="rounded border border-evergreen-900/15 p-1 text-evergreen-800 disabled:opacity-30"><ArrowUp className="h-3.5 w-3.5" /></button>
                          <button type="button" aria-label={`Move question ${i + 1} down`} disabled={i === draft.length - 1}
                            onClick={() => moveItem(i, i + 1)} className="rounded border border-evergreen-900/15 p-1 text-evergreen-800 disabled:opacity-30"><ArrowDown className="h-3.5 w-3.5" /></button>
                          <Button type="button" variant="outline" className="px-2 py-1 text-[11px]" onClick={() => setEditingKey(item.key)}>Edit</Button>
                          <button type="button" aria-label={`Remove question ${i + 1}`} onClick={() => removeItem(item.key)}
                            className="rounded border border-red-200 p-1 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                        </div>
                      )}
                    </div>
                  </div>

                  {editMode && (
                    <div className="mt-2 flex flex-wrap items-center gap-3 rounded-lg bg-evergreen-50/60 px-3 py-2 text-xs print:hidden">
                      <label className="flex items-center gap-1.5 font-medium text-evergreen-900">
                        Section
                        <Select value={item.section_id ?? ""} onChange={(e) => updateItem(item.key, { section_id: e.target.value || null })}
                          className="h-7 w-20 py-0 text-xs" aria-label={`Section for question ${i + 1}`}>
                          {data.sections.map((s) => <option key={s.id} value={s.id}>{s.id}</option>)}
                        </Select>
                      </label>
                      <label className="flex items-center gap-1.5 font-medium text-evergreen-900">
                        Marks
                        <Input type="number" min={0} max={1000} value={item.points}
                          onChange={(e) => updateItem(item.key, { points: Math.max(0, Number(e.target.value) || 0) })}
                          className="h-7 w-16 py-0 text-xs" aria-label={`Marks for question ${i + 1}`} />
                      </label>
                      <Button type="button" variant="outline" className="px-2 py-1 text-[11px]" onClick={() => { setBankSearch(""); setBankFor({ mode: "replace", key: item.key }); }}>
                        Replace question
                      </Button>
                      {(item.usages.other_papers > 0 || item.usages.linked_exams > 0) && (
                        <span className="text-ink-soft">Used elsewhere: {item.usages.other_papers} other paper(s), {item.usages.linked_exams} exam(s)</span>
                      )}
                    </div>
                  )}

                  {item.replace_with_question_id && editMode && (
                    <p className="mt-2 rounded bg-gold-50 px-2 py-1 text-xs text-evergreen-900 print:hidden">
                      Will be replaced by bank question {item.replace_with_question_id.slice(0, 8)}… on Save.
                    </p>
                  )}

                  <PrintableQuestionContent q={original?.candidate ?? null} editable={item.editable}
                    reveal={revealAnswers ? original?.reveal ?? null : null}
                    explanation={revealAnswers ? (docToText(item.editable.explanation_doc) || item.editable.explanation) : null}
                  />
                </div>
              </div>
            );
          })}
        </section>
      </article>

      {/* Per-question editor dialog */}
      {activeEditor && (
        <QuestionEditDialog
          item={activeEditor}
          organizationId={data.organization_id}
          index={draft.findIndex((i) => i.key === activeEditor.key) + 1}
          uploadImage={uploadImage}
          onClose={() => setEditingKey(null)}
          onSave={(editable, scope) => {
            updateItem(activeEditor.key, { editable: { ...editable, points: activeEditor.points }, edit_scope: scope, changed: true });
            setEditingKey(null);
          }}
        />
      )}

      {/* Bank picker dialog */}
      {bankFor && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/50 p-4 print:hidden">
          <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl bg-white p-5 shadow-xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold text-evergreen-950">
                {bankFor.mode === "replace" ? "Replace with a bank question" : "Add a question from the bank"}
              </h2>
              <button type="button" onClick={() => setBankFor(null)} aria-label="Close" className="rounded p-1 text-ink-soft hover:bg-cream"><X className="h-4 w-4" /></button>
            </div>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-ink-soft" />
              <Input className="pl-9" placeholder="Search published questions…" value={bankSearch} onChange={(e) => setBankSearch(e.target.value)} />
            </div>
            <ul className="mt-3 flex-1 space-y-1.5 overflow-y-auto">
              {relevantBank.map((b) => (
                <li key={b.id} className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 bg-paper px-3 py-2 text-xs">
                  <span className="min-w-0 flex-1 truncate text-evergreen-950"><RichContent doc={b.prompt_doc} text={b.prompt} /></span>
                  <Badge tone="gray">{b.type.replace(/_/g, " ")}</Badge>
                  <span className="text-ink-soft">{b.points} pts</span>
                  <Button type="button" variant="outline" className="px-2 py-1 text-[11px]" onClick={() => chooseBankQuestion(b.id)}>Select</Button>
                </li>
              ))}
              {!relevantBank.length && <li className="py-6 text-center text-sm text-ink-soft">No matching published question.</li>}
            </ul>
          </div>
        </div>
      )}

      {/* Confirmation modal before any save / unsaved exit */}
      {confirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/60 p-4 print:hidden">
          <div role="dialog" aria-modal="true" className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl">
            <h2 className="font-display text-lg font-semibold text-evergreen-950">
              {confirm === "save" ? "Confirm paper changes"
                : confirm === "cancel" ? "Discard unsaved changes?"
                : confirm === "revert" ? "Return to the saved version?"
                : "Leave without saving?"}
            </h2>
            {confirm === "save" ? (
              <div className="mt-3 space-y-2 text-sm text-ink">
                <p>Saving applies the changes to this paper immediately. Existing candidate marks and results are never altered.</p>
                {hasLinkedExam && (
                  <label className="flex items-start gap-2 rounded-lg border border-gold-300 bg-gold-50/70 p-3 text-xs text-evergreen-950">
                    <input type="checkbox" checked={confirmExam} onChange={(e) => setConfirmExam(e.target.checked)} className="mt-0.5 h-4 w-4 accent-evergreen-700" />
                    <span><strong>{data.linked_exams.map((e) => e.title).join(", ")}</strong> is linked to this paper (in progress or already passed). I confirm that I want to save changes without modifying any candidate marks.</span>
                  </label>
                )}
                {hasGlobalEdit && (
                  <label className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50/70 p-3 text-xs text-red-900">
                    <input type="checkbox" checked={confirmGlobal} onChange={(e) => setConfirmGlobal(e.target.checked)} className="mt-0.5 h-4 w-4 accent-evergreen-700" />
                    <span><strong>“Everywhere”</strong> was selected for at least one question: the original bank question will be changed in place, affecting every quiz, paper and examination that uses it.</span>
                  </label>
                )}
                {!hasGlobalEdit && (
                  <p className="rounded-lg bg-evergreen-50 p-3 text-xs text-evergreen-900">
                    By default, any edited or moved question gets a dedicated copy for this paper only — other papers, quizzes, exams and the bank are untouched.
                  </p>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-ink">You have unsaved changes in this paper. {confirm === "revert" ? "Returning will discard them and reload the saved version." : "Leaving now will lose them."}</p>
            )}
            <div className="mt-5 flex flex-wrap justify-end gap-2">
              <Button type="button" variant="ghost" onClick={() => setConfirm(null)}>Keep editing</Button>
              {confirm === "save" ? (
                <Button type="button" variant="gold" disabled={busy === "save" || (hasLinkedExam && !confirmExam) || (hasGlobalEdit && !confirmGlobal)}
                  onClick={performSave}>
                  <Check className="mr-1 h-3.5 w-3.5" /> {busy === "save" ? "Saving…" : "Confirm & save"}
                </Button>
              ) : (
                <Button type="button" variant="primary" onClick={doCancelOrRevert}>
                  {confirm === "revert" ? "Revert" : "Discard changes"}
                </Button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Candidate / printed rendering of one question (never exposes the key by default). */
function PrintableQuestionContent({
  q, editable, reveal, explanation,
}: {
  q: PaperViewData["questions"][number]["candidate"] | null;
  editable: PaperViewEditable;
  reveal: PaperViewData["questions"][number]["reveal"] | null;
  explanation: string | null;
}) {
  const candidateOptions = q?.options ?? (CHOICE_TYPES.has(editable.type) || editable.type === "ordering"
    ? editable.options.map((o) => ({ id: o.id, label: o.label, content_doc: o.content_doc ?? null })) : []);
  return (
    <>
      {(editable.media_url || q?.media_url) && (editable.media_type ?? q?.media_type) === "image" && (
        <QuestionFigure src={String(editable.media_url || q?.media_url)} alt="Question illustration" className="mt-3" />
      )}
      <div className="mt-3"><RichContent doc={editable.prompt_doc ?? q?.prompt_doc ?? null} text={editable.prompt || q?.prompt || ""} /></div>

      {candidateOptions.length > 0 && (
        <ol className="mt-4 space-y-2">
          {candidateOptions.map((o, j) => (
            <li key={o.id} className={cn("flex items-start gap-2", reveal && editable.options.some((e) => e.id === o.id && e.is_correct) && "rounded bg-evergreen-50 px-1")}>
              <span className="shrink-0 font-medium">{CHOICE_TYPES.has(editable.type) ? "☐ " : ""}{String.fromCharCode(65 + j)}.</span>
              <span className="min-w-0 flex-1"><RichContent doc={(o.content_doc ?? null) as RichDoc | null} text={o.label} /></span>
              {reveal && editable.options.some((e) => e.id === o.id && e.is_correct) && (
                <span aria-label="Correct answer" className="shrink-0 font-bold text-evergreen-700">✓</span>
              )}
            </li>
          ))}
        </ol>
      )}

      {editable.type === "matching" && (
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <ol className="space-y-2">
            {((q as { matching_lefts?: string[] } | null)?.matching_lefts ?? []).map((left, idx) => (
              <li key={idx} className="flex items-baseline gap-2"><span className="font-semibold">{idx + 1}.</span><span className="flex-1"><RichContent text={left} /></span><span>[ &nbsp;&nbsp;&nbsp; ]</span></li>
            ))}
          </ol>
          <ol className="space-y-2">
            {((q as { matching_rights?: string[] } | null)?.matching_rights ?? []).map((right, idx) => (
              <li key={idx} className="flex items-baseline gap-2"><span className="font-semibold">{String.fromCharCode(65 + idx)}.</span><span><RichContent text={right} /></span></li>
            ))}
          </ol>
        </div>
      )}
      {editable.type === "assess_parts" && ((q as { assess_parts?: { id: string; label: string; prompt: string; points: number }[] } | null)?.assess_parts ?? []).length > 0 && (
        <div className="mt-4 space-y-3">
          {((q as { assess_parts?: { id: string; label: string; prompt: string; points: number }[] } | null)?.assess_parts ?? []).map((part) => (
            <div key={part.id}>
              <p className="flex flex-wrap items-baseline gap-2">
                <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-black px-1.5 text-xs font-bold text-white">{part.label}</span>
                <span className="flex-1 font-medium"><RichContent text={part.prompt} /></span>
                <span>[{part.points} mark{part.points === 1 ? "" : "s"}]</span>
              </p>
              <AnswerLines count={3} />
            </div>
          ))}
        </div>
      )}
      {!candidateOptions.length && editable.type !== "assess_parts" && editable.type !== "matching" && <AnswerLines count={editable.type === "open_ended" ? 7 : 2} />}

      {reveal && (
        <div className="paper-answer-key mt-4 rounded-lg border border-evergreen-600/40 bg-evergreen-50 p-3 text-xs text-evergreen-950">
          <p className="font-bold">Answer / marking guide</p>
          <p className="mt-1">{reveal.summary.length ? reveal.summary.join(" · ") : "Written response — marked by the organizer."}</p>
          {explanation && <p className="mt-2 whitespace-pre-wrap text-ink"><strong>Explanation:</strong> {explanation}</p>}
        </div>
      )}
    </>
  );
}

function AnswerLines({ count }: { count: number }) {
  return (
    <div aria-label="Answer space" className="paper-answer mt-4">
      {Array.from({ length: count }, (_, i) => <div key={i} className="h-7 border-b border-gray-400" />)}
    </div>
  );
}

/** In-place question editor, wired to the paper's draft (then saved with real services). */
function QuestionEditDialog({
  item, index, organizationId, uploadImage, onClose, onSave,
}: {
  item: DraftItem;
  index: number;
  organizationId: string;
  uploadImage?: (formData: FormData) => Promise<UploadResult>;
  onClose: () => void;
  onSave: (editable: PaperViewEditable, scope: "this_paper" | "everywhere") => void;
}) {
  const [editable, setEditable] = useState<PaperViewEditable>(() => structuredClone(item.editable));
  const [scope, setScope] = useState<"this_paper" | "everywhere">("this_paper");
  const [confirmGlobal, setConfirmGlobal] = useState(false);
  const usedElsewhere = item.usages.other_papers > 0 || item.usages.linked_exams > 0;
  const upload = uploadImage
    ? async (file: File): Promise<UploadResult> => {
        const fd = new FormData();
        fd.set("file", file);
        fd.set("organization_id", organizationId);
        return uploadImage(fd);
      }
    : undefined;

  function setOpt(i: number, patch: Partial<PaperViewEditable["options"][number]>) {
    setEditable((prev) => ({ ...prev, options: prev.options.map((o, j) => j === i ? { ...o, ...patch } : o) }));
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-evergreen-950/60 p-3 print:hidden">
      <div role="dialog" aria-modal="true" className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-2xl bg-white p-5 shadow-2xl">
        <div className="flex items-center justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Edit question {index}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded p-1 text-ink-soft hover:bg-cream"><X className="h-4 w-4" /></button>
        </div>
        <div className="mt-3 flex-1 space-y-4 overflow-y-auto pr-1">
          <Field as="div" label="Énoncé (texte, formules, schémas, images)">
            <RichContentEditor value={editable.prompt_doc} onChange={(doc) => setEditable((prev) => ({ ...prev, prompt_doc: doc, prompt: docToText(doc) || prev.prompt }))}
              uploadImage={upload} ariaLabel="Question prompt" />
          </Field>
          <Field label="Plain-text prompt (fallback)">
            <Textarea rows={2} value={editable.prompt} onChange={(e) => setEditable((prev) => ({ ...prev, prompt: e.target.value, prompt_doc: null }))} />
          </Field>

          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Points">
              <Input type="number" min={0} max={1000} value={item.points} disabled />
            </Field>
            <Field label="Media URL (image ou schéma)">
              <Input value={editable.media_url ?? ""} onChange={(e) => setEditable((prev) => ({ ...prev, media_url: e.target.value || null }))} placeholder="https://… ou /exam-figures/…" />
            </Field>
          </div>

          <div className="rounded-xl border border-evergreen-900/15 bg-cream p-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-evergreen-950">Options &amp; bonne réponse</p>
              <Button type="button" variant="outline" className="px-2 py-1 text-[11px]"
                onClick={() => setEditable((prev) => ({ ...prev, options: [...prev.options, { id: `opt-${Date.now()}`, label: "", is_correct: false, content_doc: null, position: prev.options.length }] }))}>
                <Plus className="mr-1 h-3 w-3" /> Option
              </Button>
            </div>
            <ul className="mt-2 space-y-2">
              {editable.options.map((o, i) => (
                <li key={o.id || i} className="grid grid-cols-[auto_1fr_auto_auto] items-center gap-2">
                  <span className="text-xs font-bold text-evergreen-800">{String.fromCharCode(65 + i)}</span>
                  <Input value={o.label} onChange={(e) => setOpt(i, { label: e.target.value })} placeholder={`Option ${String.fromCharCode(65 + i)}`} />
                  <label className="flex items-center gap-1 text-xs font-medium text-evergreen-900">
                    <input type="checkbox" checked={o.is_correct} onChange={(e) => setOpt(i, { is_correct: e.target.checked })} className="h-4 w-4 accent-evergreen-700" />
                    Correct
                  </label>
                  <button type="button" aria-label={`Remove option ${String.fromCharCode(65 + i)}`}
                    onClick={() => setEditable((prev) => ({ ...prev, options: prev.options.filter((_, j) => j !== i) }))}
                    className="rounded p-1 text-red-700 hover:bg-red-50"><Trash2 className="h-3.5 w-3.5" /></button>
                </li>
              ))}
              {!editable.options.length && <li className="text-xs text-ink-soft">No options for this question type.</li>}
            </ul>
          </div>

          <Field as="div" label="Explication / corrigé détaillé">
            <RichContentEditor value={editable.explanation_doc} onChange={(doc) => setEditable((prev) => ({ ...prev, explanation_doc: doc }))}
              uploadImage={upload} ariaLabel="Explanation" compact allowDiagrams={false} />
          </Field>
          <Field label="Explication (texte)">
            <Textarea rows={2} value={editable.explanation ?? ""} onChange={(e) => setEditable((prev) => ({ ...prev, explanation: e.target.value || null }))} />
          </Field>

          <div className="rounded-xl border border-evergreen-900/15 bg-cream p-3">
            <p className="text-sm font-semibold text-evergreen-950">Portée de la modification</p>
            <div className="mt-2 space-y-2 text-xs">
              <label className="flex items-start gap-2">
                <input type="radio" name="edit-scope" checked={scope === "this_paper"} onChange={() => setScope("this_paper")} className="mt-0.5 accent-evergreen-700" />
                <span><strong>Ce sujet uniquement (par défaut)</strong> : une copie dédiée est créée pour ce sujet ; la banque et les autres usages ne changent pas.</span>
              </label>
              <label className="flex items-start gap-2">
                <input type="radio" name="edit-scope" checked={scope === "everywhere"} onChange={() => setScope("everywhere")} className="mt-0.5 accent-evergreen-700" />
                <span><strong>Partout</strong> : la question d&apos;origine est modifiée dans la banque et dans tous les sujets, quiz et examens qui l&apos;utilisent.</span>
              </label>
            </div>
            {scope === "everywhere" && usedElsewhere && (
              <label className="mt-2 flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-900">
                <input type="checkbox" checked={confirmGlobal} onChange={(e) => setConfirmGlobal(e.target.checked)} className="mt-0.5 accent-evergreen-700" />
                <span>Je confirme vouloir modifier cette question partout ({item.usages.other_papers} autre(s) sujet(s), {item.usages.linked_exams} examen(s)).</span>
              </label>
            )}
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="button" variant="gold" disabled={!editable.prompt.trim() || (scope === "everywhere" && usedElsewhere && !confirmGlobal)}
            onClick={() => onSave(editable, scope)}>
            Apply to draft
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Plain text extracted from a rich document (keeps prompt fallback in sync). */
function docToText(doc: RichDoc | null | undefined): string {
  if (!doc) return "";
  const walk = (nodes: RichDoc["content"]): string =>
    (nodes ?? []).map((n) => [n.text, walk(n.content)].filter(Boolean).join(" ")).join(" ");
  return walk(doc.content).replace(/\s+/g, " ").trim();
}

