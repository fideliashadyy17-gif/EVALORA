"use client";

import { DragDropResponse } from "./DragDropResponse";
import { MathWorkspaceSheet } from "./response/MathWorkspaceSheet";
import { mathWorkspaceAnswerHasWork, type MathWorkspaceAnswer } from "@/lib/mathWorkspace";
import { dragDropAnswerHasWork, type DragDropAnswer, type PublicDragDrop } from "@/lib/dragDrop";
import { MathText } from "./MathText";
import { RichContent } from "./RichContent";
import { QuestionFigure } from "./QuestionFigure";
import type { RichDoc } from "@/lib/content";
import { Button } from "./ui";
import { cn } from "@/lib/utils";
import { LIVE_OPTION_BADGE_CLASS, LIVE_OPTION_TEXT_CLASS, liveOptionColorClass } from "@/lib/liveOptionColors";
import { useEffect, useMemo, useRef, useState, type DragEvent } from "react";
import { bankChips, moveItem, normaliseMatchMode, placeChip, removeChip, toPairs } from "@/lib/matchDnd";
import { responseWorkspaceFor, type ResponseWorkspace } from "@/lib/responseTools";
import type { PublicAssessPart } from "@/lib/assessParts";
import { StructuredResponseEditor } from "@/components/response/StructuredResponseEditor";
import { MathAnswerInput } from "@/components/MathAnswerInput";
import { CalculatorLauncher } from "@/components/Calculator";
import { DEFAULT_EXAM_EXPERIENCE, type ExamExperience } from "@/lib/examExperience";
import { IbInteractiveSurface } from "./IbInteractiveSurface";
import type { IbAnswer, PublicIbInteractive } from "@/lib/ibInteractive";

const isStringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every((item) => typeof item === "string");
const isPairs = (value: unknown): value is { left: string; right: string }[] => Array.isArray(value)
  && value.every((item) => item && typeof item === "object" && typeof item.left === "string" && typeof item.right === "string")
  && new Set(value.map((item) => item.left)).size === value.length;

export interface PublicQuestion {
  quiz_question_id: string;
  question_id: string;
  type: string;
  prompt: string;
  prompt_doc?: RichDoc | null;
  points: number;
  media_url: string | null;
  media_type: string | null;
  options: { id: string; label: string; content_doc?: RichDoc | null }[];
  matching_lefts?: string[];
  matching_rights?: string[];
  /**
   * "match": one choice per row. "sort": tiles dropped into categories.
   * "letters": a typed P–U letter in a box printed before each definition.
   */
  match_mode?: "match" | "sort" | "letters";
  /**
   * Candidate-safe row metadata for the typed-letter layout. `left` is the
   * definition and is also the key used in the stored `pairs` answer; no
   * answer letter is present.
   */
  matching_rows?: { label: string; criterion: string | null; left: string }[];
  /** Candidate-safe drag-and-drop view; the key never travels with it. */
  dragdrop?: PublicDragDrop | null;
  /** Candidate-safe IB interactive layer (inline blanks, tiles, zones, links). */
  ib?: PublicIbInteractive | null;
  /** Response sheet for a mathematical problem-solving question. */
  math_workspace?: Record<string, unknown> | null;
  reveal?: {
    correct_option_ids: string[];
    accepted_answers: string[];
    numeric_answer: number | null;
    tolerance: number | null;
    correct_order: string[];
    matching_pairs: { left: string; right: string }[];
    summary: string[];
  } | null;
  explanation?: string | null;
  explanation_doc?: RichDoc | null;
  /**
   * Candidate-safe composition description computed on the server. It never
   * carries an answer key; it only names the tools this question needs.
   */
  response_workspace?: ResponseWorkspace | null;
  /**
   * Whether the paper permits a calculator on this question. Independent of
   * the response workspace: a multiple-choice question permits one too.
   */
  calculator?: boolean;
  /** M9: permitted calculator tier for this paper. */
  calculatorKind?: import("@/lib/calculatorPolicy").CalculatorKind;
  /** Set by the server when optional premium workspaces were withheld. */
  premium_tools_limited?: boolean | null;
  /** Assess Prep typed parts (keys never included) + curriculum metadata. */
  assess_parts?: PublicAssessPart[] | null;
  topic?: string | null;
  criterion?: string | null;
  /** Marks per criterion when this one question spans more than one. */
  criterion_shares?: { criterion: string; points: number }[] | null;
  strand?: string | null;
  /** Criterion, level, marks and printed question number as the paper shows them. */
  question_meta?: QuestionMeta | null;
}

/** The paper's own metadata for a question, shown to candidates and markers. */
export interface QuestionMeta {
  question_number: number | null;
  /** The number the paper prints, e.g. "15–18" for one grouped exercise. */
  question_label?: string | null;
  /** How many printed question numbers this record represents (default 1). */
  question_span?: number | null;
  paper_section: string | null;
  criterion: string | null;
  criterion_label: string | null;
  criterion_title: string | null;
  difficulty_level: string | null;
  marks: number;
}

/**
 * Interactive renderer for every question type. Emits the answer
 * payload consumed by the server scoring engine. `onAnswer` is called
 * immediately for tap-to-answer types, and via the submit button for
 * composite types. `initial` restores a previously saved answer (exams).
 */
export function QuestionRunner({
  question,
  onAnswer,
  onDirtyChange,
  onRegisterFlush,
  disabled: initiallyDisabled = false,
  initial,
  submitLabel = "Submit answer",
  markings,
  liveColors = false,
  autosave = false,
  onHintUse,
  experience = DEFAULT_EXAM_EXPERIENCE,
  displayQuestionNumber,
}: {
  question: PublicQuestion;
  onAnswer: (payload: Record<string, unknown>) => void | boolean | Promise<void | boolean>;
  /** Optional exam-only signal: changes have not yet been handed to onAnswer. */
  onDirtyChange?: (dirty: boolean) => void;
  /** Optional exam-only hook: lets the host flush an unsaved draft synchronously before navigation/submit. */
  onRegisterFlush?: (flush: (() => boolean) | null) => void;
  disabled?: boolean;
  initial?: Record<string, unknown> | null;
  submitLabel?: string;
  /** Post-submission marking: option id → "correct" | "wrong". */
  markings?: Record<string, "correct" | "wrong">;
  /**
   * Live competition mode: render each option with the shared
   * position-indexed palette so the student's device matches the Quiz
   * Master's Live Screen exactly. Off by default — examinations keep their
   * neutral styling.
   */
  liveColors?: boolean;
  /** Enable the durable autosave loop (examinations only). */
  autosave?: boolean;
  /** Records that a per-part hint was opened at a level (examinations only). */
  onHintUse?: (partId: string, level: number) => void;
  /** Premium capability set for this examination. */
  experience?: ExamExperience;
  /** Displayed sequential question number, e.g. 1, 2, 3... */
  displayQuestionNumber?: number | string;
}) {
  /** Marked options win over the neutral/selected styling after submission. */
  const optionClass = (id: string, idle: string, picked: string) => {
    const mark = markings?.[id];
    if (mark === "correct") return "border-evergreen-600 bg-evergreen-50 text-evergreen-950";
    if (mark === "wrong") return "border-red-400 bg-red-50 text-red-900";
    return selected.includes(id) ? picked : idle;
  };
  const optionMark = (id: string) => markings?.[id];

  const selectedFromSaved = () => isStringArray(initial?.option_ids) ? initial.option_ids : typeof initial?.option_id === "string" ? [initial.option_id] : [];
  const orderFromSaved = () => isStringArray(initial?.order) ? initial.order : question.options.map((o) => o.label);
  const pairsFromSaved = () => Object.fromEntries((isPairs(initial?.pairs) ? initial.pairs : []).map((pair) => [pair.left, pair.right]));
  // Do not silently replace malformed persisted data with a blank answer. The
  // candidate can continue to other questions, but must ask for help before
  // overwriting this one. Validate only the fields used by this question type.
  const present = (value: unknown) => value !== null && value !== undefined;
  const t = question.type;
  const invalidSavedAnswer = present(initial) && (
    typeof initial !== "object" || Array.isArray(initial) ||
    ((t === "single_choice" || t === "true_false" || t === "poll") && present(initial?.option_id) && typeof initial?.option_id !== "string") ||
    (t === "multiple_select" && present(initial?.option_ids) && !isStringArray(initial?.option_ids)) ||
    (t === "ordering" && present(initial?.order) && !isStringArray(initial?.order)) ||
    (t === "matching" && present(initial?.pairs) && !isPairs(initial?.pairs)) ||
    ((t === "short_answer" || t === "open_ended") && present(initial?.text) && typeof initial?.text !== "string") ||
    (t === "open_ended" && present(initial?.doc) && (typeof initial?.doc !== "object" || (initial?.doc as { type?: unknown })?.type !== "doc")) ||
    (t === "open_ended" && present(initial?.graph) && (typeof initial?.graph !== "object" || Array.isArray(initial?.graph))) ||
    (t === "open_ended" && present(initial?.geometry) && (typeof initial?.geometry !== "object" || Array.isArray(initial?.geometry))) ||
    (t === "math_workspace" && present(initial) && present((initial as { sections?: unknown }).sections)
      && !((initial as { sections?: unknown }).sections && typeof (initial as { sections?: unknown }).sections === "object"
        && !Array.isArray((initial as { sections?: unknown }).sections))) ||
    (t === "dragdrop" && present(initial) && present((initial as { placements?: unknown }).placements)
      && !(Array.isArray((initial as { placements?: unknown }).placements)
        && ((initial as { placements: unknown[] }).placements).every((p) => p && typeof p === "object"
          && typeof (p as { target?: unknown }).target === "string"
          && typeof (p as { item?: unknown }).item === "string"))) ||
    (t === "numeric" && present(initial?.value) && (typeof initial?.value !== "string" && typeof initial?.value !== "number" || String(initial.value).trim() === "" || !Number.isFinite(Number(initial.value))))
  );
  // A saved answer that cannot be read must never leave the candidate with a
  // question whose options silently do nothing — which is exactly what a
  // returning candidate saw when a restored attempt carried a malformed
  // payload. The protections stay (nothing is overwritten, and the organizer is
  // told), but the candidate has an explicit way out: answering again replaces
  // the unreadable value instead of dead-ending the question.
  const [recoveredInvalid, setRecoveredInvalid] = useState(false);
  const disabled = initiallyDisabled || (invalidSavedAnswer && !recoveredInvalid);
  const [selected, setSelected] = useState<string[]>(selectedFromSaved);
  const [text, setText] = useState(typeof initial?.text === "string" ? initial.text : "");
  const [num, setNum] = useState(typeof initial?.value === "string" || typeof initial?.value === "number" ? String(initial.value) : "");
  const [order, setOrder] = useState<string[]>(orderFromSaved);
  const [pairs, setPairs] = useState<Record<string, string>>(pairsFromSaved);
  const [selectedChip, setSelectedChip] = useState<string | null>(null);
  // The placement state lives here, like every other answer, so an autosave and
  // a restore go through exactly the same path as a typed answer.
  const [dragAnswer, setDragAnswer] = useState<DragDropAnswer>(() =>
    (initial && typeof initial === "object" && Array.isArray((initial as { placements?: unknown }).placements)
      ? { placements: (initial as unknown as DragDropAnswer).placements }
      : { placements: [] }));
  const dragAnswerRef = useRef(dragAnswer);
  dragAnswerRef.current = dragAnswer;
  // IB interactive layer state lives with the other answer state so undo,
  // autosave, restore and submit all share one path. Questions without `ib`
  // never gain an `ib` key in their answer payload.
  const initialIb: IbAnswer = initial && typeof initial === "object" && !Array.isArray(initial) && initial.ib && typeof initial.ib === "object" && !Array.isArray(initial.ib)
    ? (initial.ib as IbAnswer)
    : {};
  const [ibAnswer, setIbAnswer] = useState<IbAnswer>(initialIb);
  const ibAnswerRef = useRef(ibAnswer);
  ibAnswerRef.current = ibAnswer;
  const [ibHistory, setIbHistory] = useState<IbAnswer[]>([]);
  const ibHistoryRef = useRef(ibHistory);
  ibHistoryRef.current = ibHistory;
  const mathWorkspaceRef = useRef<MathWorkspaceAnswer>({ sections: {} });
  const savedParts = (initial && typeof initial === "object" && (initial as { parts?: unknown }).parts && typeof (initial as { parts?: unknown }).parts === "object")
    ? ((initial as { parts: Record<string, unknown> }).parts) : {};
  const [partValues, setPartValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(Object.entries(savedParts).map(([k, v]) => [k, typeof v === "string" || typeof v === "number" ? String(v) : ""])));
  const partValuesRef = useRef<Record<string, string>>(partValues);
  partValuesRef.current = partValues;
  const textRef = useRef(text);
  textRef.current = text;
  const numRef = useRef(num);
  numRef.current = num;
  const pairsRef = useRef(pairs);
  pairsRef.current = pairs;
  const orderRef = useRef(order);
  orderRef.current = order;
  const partAutosaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const localDirtyRef = useRef(false);
  const [openPartHints, setOpenPartHints] = useState<Record<string, number>>({});
  const savedWorking = (initial && typeof initial === "object" && (initial as { working?: unknown }).working
    && typeof (initial as { working?: unknown }).working === "object" && !Array.isArray((initial as { working?: unknown }).working))
    ? ((initial as { working: Record<string, unknown> }).working) : {};
  const [workingParts, setWorkingParts] = useState<Record<string, unknown>>(savedWorking);
  const workingPartsRef = useRef<Record<string, unknown>>(savedWorking);
  const [openWorking, setOpenWorking] = useState<Record<string, boolean>>({});
  // A part's *typed answer* is what is marked. Working is an optional, separately
  // stored composition surface for questions that ask the candidate to show a
  // method — it is preserved for the marker and never changes a mark.
  const workingWorkspace = useMemo(
    () => (t === "assess_parts" && question.response_workspace && question.response_workspace.tools.length
      ? question.response_workspace
      : null),
    [t, question.response_workspace],
  );
  const hasWorkingWorkspace = Boolean(workingWorkspace);

  // Reset only when the candidate advances to a different question. Including
  // `initial` in the effect dependencies would replace unsaved local
  // construction with each server refresh/acknowledgement, defeating the
  // durable draft and recovery flow. The refs deliberately provide the newest
  // saved state when an identity change does occur.
  const latestQuestionRef = useRef(question);
  latestQuestionRef.current = question;
  const latestInitialRef = useRef(initial);
  latestInitialRef.current = initial;
  useEffect(() => {
    const saved = latestInitialRef.current;
    const activeQuestion = latestQuestionRef.current;
    if (partAutosaveTimerRef.current) {
      clearTimeout(partAutosaveTimerRef.current);
      partAutosaveTimerRef.current = null;
    }
    localDirtyRef.current = false;
    setRecoveredInvalid(false);
    setSelected(isStringArray(saved?.option_ids) ? saved.option_ids : typeof saved?.option_id === "string" ? [saved.option_id] : []);
    setText(typeof saved?.text === "string" ? saved.text : "");
    setNum(typeof saved?.value === "string" || typeof saved?.value === "number" ? String(saved.value) : "");
    setOrder(isStringArray(saved?.order) ? saved.order : activeQuestion.options.map((option) => option.label));
    setPairs(Object.fromEntries((isPairs(saved?.pairs) ? saved.pairs : []).map((pair) => [pair.left, pair.right])));
    setSelectedChip(null);
    const restoredParts = Object.fromEntries(Object.entries(
      (saved && typeof saved === "object" && !Array.isArray(saved) && (saved as { parts?: Record<string, unknown> }).parts) || {},
    ).map(([key, value]) => [key, typeof value === "string" || typeof value === "number" ? String(value) : ""]));
    setPartValues(restoredParts);
    partValuesRef.current = restoredParts;
    setOpenPartHints({});
    const restoredWorking = (saved && typeof saved === "object" && !Array.isArray(saved)
      && (saved as { working?: unknown }).working && typeof (saved as { working?: unknown }).working === "object"
      && !Array.isArray((saved as { working?: unknown }).working))
      ? (saved as { working: Record<string, unknown> }).working : {};
    setWorkingParts(restoredWorking);
    workingPartsRef.current = restoredWorking;
    setOpenWorking({});
  }, [question.quiz_question_id, question.question_id]); // reset per question

  const editRevision = useRef(0);
  useEffect(() => () => {
    editRevision.current += 1;
    if (partAutosaveTimerRef.current) {
      clearTimeout(partAutosaveTimerRef.current);
      partAutosaveTimerRef.current = null;
    }
  }, []);

  function changed() {
    editRevision.current += 1;
    localDirtyRef.current = true;
    onDirtyChange?.(true);
  }
  // The structured response editor reports dirtiness itself *and* saves through
  // emit(), which also clears the draft flag. Notify the parent of "clean" only
  // once so a save does not produce duplicate state updates.
  const structuredDirty = useRef(false);
  function emit(payload: Record<string, unknown>): boolean | void {
    if (partAutosaveTimerRef.current) {
      clearTimeout(partAutosaveTimerRef.current);
      partAutosaveTimerRef.current = null;
    }
    const finalPayload = question.ib ? { ...payload, ib: ibAnswerRef.current } : payload;
    // Leave existing live-session callback behavior unchanged when draft
    // tracking is not requested.
    if (!onDirtyChange) { void onAnswer(finalPayload); return; }
    const revision = editRevision.current;
    try {
      const result = onAnswer(finalPayload);
      if (result instanceof Promise) {
        void result.then((accepted) => {
          if (accepted !== false && revision === editRevision.current) {
            localDirtyRef.current = false;
            onDirtyChange?.(false);
          }
        }).catch(() => {});
        return true;
      }
      if (result === false) return false;
      localDirtyRef.current = false;
      onDirtyChange?.(false);
      return true;
    } catch {
      // Keep the draft marked unsaved when the consumer rejects it.
      return false;
    }
  }

  function ibCommit(next: IbAnswer) {
    ibAnswerRef.current = next;
    setIbAnswer(next);
    changed();
    // Preserve the base type's current saved answer while committing the IB layer.
    const base = latestInitialRef.current && typeof latestInitialRef.current === "object" && !Array.isArray(latestInitialRef.current)
      ? ({ ...(latestInitialRef.current as Record<string, unknown>) })
      : {};
    delete base.ib;
    emit({ ...base, ib: next });
  }

  function ibSet(next: IbAnswer) {
    const nextHistory = [...ibHistoryRef.current.slice(-29), ibAnswerRef.current];
    ibHistoryRef.current = nextHistory;
    setIbHistory(nextHistory);
    ibCommit(next);
  }

  function ibUndo() {
    const prev = ibHistoryRef.current;
    if (!prev.length) return;
    const nextHistory = prev.slice(0, -1);
    ibHistoryRef.current = nextHistory;
    setIbHistory(nextHistory);
    ibCommit(prev[prev.length - 1]);
  }

  function scheduleAssessPartsAutosave(nextParts: Record<string, string>) {
    if (!autosave || disabled) return;
    if (partAutosaveTimerRef.current) clearTimeout(partAutosaveTimerRef.current);
    partAutosaveTimerRef.current = setTimeout(() => {
      partAutosaveTimerRef.current = null;
      const hasAnyValue = Object.values(nextParts).some((val) => val.trim().length > 0);
      const hasAnyWorking = Object.keys(workingPartsRef.current).length > 0;
      const hadSaved = Boolean(latestInitialRef.current);
      if (!hasAnyValue && !hasAnyWorking && !hadSaved) return;
      emit(hasWorkingWorkspace ? { parts: partValuesRef.current, working: workingPartsRef.current } : { parts: partValuesRef.current });
    }, 500);
  }

  // Register a synchronous draft-flush callback when autosave is enabled so
  // clicking Next / Previous / Submit commits pending typed/matching/numeric
  // drafts immediately instead of showing a discard confirmation dialog.
  const flushDraftImplRef = useRef<() => boolean>(() => false);
  flushDraftImplRef.current = () => {
    if (disabled || !localDirtyRef.current) return false;
    if (partAutosaveTimerRef.current) {
      clearTimeout(partAutosaveTimerRef.current);
      partAutosaveTimerRef.current = null;
    }
    if (t === "assess_parts") {
      return emit(hasWorkingWorkspace ? { parts: partValuesRef.current, working: workingPartsRef.current } : { parts: partValuesRef.current }) !== false;
    }
    if (t === "short_answer") {
      if (!textRef.current.trim() && !latestInitialRef.current) return false;
      return emit({ text: textRef.current }) !== false;
    }
    if (t === "numeric") {
      const trimmed = numRef.current.trim();
      if (!trimmed || !Number.isFinite(Number(trimmed))) return false;
      return emit({ value: Number(trimmed) }) !== false;
    }
    if (t === "matching") {
      const built = Object.entries(pairsRef.current)
        .filter(([, right]) => Boolean(right))
        .map(([left, right]) => ({ left, right }));
      if (!built.length && !latestInitialRef.current) return false;
      return emit({ pairs: built }) !== false;
    }
    if (t === "ordering") {
      return emit({ order: orderRef.current }) !== false;
    }
    if (t === "math_workspace") {
      // One payload for the whole sheet: every section, as the candidate wrote
      // it. An untouched blank sheet must not overwrite a saved answer.
      const pending = mathWorkspaceRef.current;
      if (!mathWorkspaceAnswerHasWork(pending) && !latestInitialRef.current) return false;
      if (!mathWorkspaceAnswerHasWork(pending)) return false;
      return emit(pending) !== false;
    }
    if (t === "dragdrop") {
      // A drag-and-drop answer is only a real answer once something has been
      // placed; an empty payload would otherwise overwrite a saved one.
      const pending = dragAnswerRef.current;
      if (!dragDropAnswerHasWork(pending) && !latestInitialRef.current) return false;
      if (!dragDropAnswerHasWork(pending)) return false;
      return emit(pending) !== false;
    }
    return false;
  };

  useEffect(() => {
    if (!onRegisterFlush || !autosave) return;
    const handle = () => flushDraftImplRef.current();
    onRegisterFlush(handle);
    return () => onRegisterFlush(null);
  }, [onRegisterFlush, autosave]);

  const runner = (
    <div className="question-runner" data-question-type={t}>
      {invalidSavedAnswer && (
        <div role="alert" className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-800">
          <p>Your saved answer for this question could not be displayed safely. It has not been changed.</p>
          {recoveredInvalid ? (
            <p className="mt-1">Answering again now replaces that saved value. Please contact the organizer if you are unsure what it held.</p>
          ) : (
            <p className="mt-1">
              You can answer the question again below, or contact the organizer before doing so.
              <button
                type="button"
                data-testid="recover-saved-answer"
                onClick={() => setRecoveredInvalid(true)}
                className="ml-2 rounded-md bg-red-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-900"
              >
                Answer this question again
              </button>
            </p>
          )}
        </div>
      )}
      {(question.media_url || question.prompt_doc || question.prompt) && <div className="question-prompt-panel">
        {question.media_url && question.media_type === "image" && (
          <div className="question-media-frame">
            <QuestionFigure src={question.media_url} alt="" eager className="rich-figure" />
          </div>
        )}
        {question.media_url && question.media_type === "audio" && (
          <audio controls src={question.media_url} className="question-audio w-full" />
        )}
        {question.media_url && question.media_type === "video" && (
          <video controls src={question.media_url} className="question-video max-h-[34rem] w-full rounded-xl" />
        )}

        <div className="question-prompt text-lg font-medium leading-relaxed text-ink sm:text-xl">
          <RichContent
            doc={question.prompt_doc ?? null}
            text={question.prompt}
            figureCaptions={Boolean(markings)}
            candidateSafe
          />
        </div>
        {question.premium_tools_limited ? (
          <p role="note" className="mt-3 rounded-lg border border-evergreen-900/15 bg-cream px-3 py-2 text-xs leading-relaxed text-ink-soft">
            Optional premium workspaces (for example a graph or statistics canvas) are not included in this
            institution&apos;s plan. Every answer field and any workspace this question genuinely requires stays
            available; ask your institution if you need the optional tools enabled.
          </p>
        ) : null}
      </div>}

      {question.question_meta ? (() => {
        const meta = question.question_meta;
        const level = meta.difficulty_level;
        const bits = [
          meta.criterion_label ?? (meta.criterion ? `Criterion ${meta.criterion}` : null),
          level ? level[0].toUpperCase() + level.slice(1) : null,
          meta.marks ? `${meta.marks} mark${meta.marks === 1 ? "" : "s"}` : null,
          meta.paper_section ? (meta.paper_section === "A" ? "Part A" : "Part B") : null,
        ].filter(Boolean) as string[];
        if (!bits.length) return null;
        return (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {(displayQuestionNumber !== undefined || meta.question_number !== null) ? (
              <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-md bg-evergreen-700 px-1.5 text-xs font-bold text-white">
                {displayQuestionNumber ?? meta.question_label ?? meta.question_number}
              </span>
            ) : null}
            {bits.map((bit) => (
              <span key={bit} className="rounded-md border border-evergreen-900/15 bg-cream px-2 py-0.5 text-[11px] font-semibold text-evergreen-900">
                {bit}
              </span>
            ))}
            {question.calculator ? (
              <span className="rounded-md border border-evergreen-900/15 bg-white px-2 py-0.5 text-[11px] font-semibold text-evergreen-800">
                Calculator allowed
              </span>
            ) : null}
          </div>
        );
      })() : null}

      {/* A calculator is a computation aid, not a composition tool, so it is
          offered for every question type the paper allows one on — including
          objective questions whose interface is otherwise native. It is a
          sibling of the answer controls and never writes to them. */}
      {question.calculator ? (
        <div className="mt-3 flex justify-end">
          <CalculatorLauncher
            draggable={experience.floatingCalculator}
            storageKey="evalora-calculator-question"
            kind={question.calculatorKind && question.calculatorKind !== "none" ? question.calculatorKind : "scientific"}
          />
        </div>
      ) : null}

      <div className="question-response mt-6">
        {(t === "single_choice" || t === "true_false" || t === "poll") && (
          <div
            role="radiogroup"
            aria-label="Answer options"
            className="grid gap-2.5 sm:grid-cols-2"
          >
            {question.options.map((o, i) => (
              <button
                key={o.id}
                disabled={disabled}
                onClick={() => { changed(); setSelected([o.id]); emit({ option_id: o.id }); }}
                role="radio"
                aria-checked={selected.includes(o.id)}
                // Arrow keys move between options and select, the behaviour a
                // real radio group has. Without them a screen-reader or
                // keyboard-only candidate had to Tab through every option.
                tabIndex={selected.includes(o.id) || (selected.length === 0 && i === 0) ? 0 : -1}
                onKeyDown={(event) => {
                  if (!["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"].includes(event.key)) return;
                  event.preventDefault();
                  const list = question.options;
                  const step = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : -1;
                  const nextIndex = (i + step + list.length) % list.length;
                  const next = list[nextIndex];
                  changed();
                  setSelected([next.id]);
                  emit({ option_id: next.id });
                  const group = (event.currentTarget as HTMLElement).parentElement;
                  const target = group?.querySelectorAll<HTMLElement>('[role="radio"]')[nextIndex];
                  target?.focus();
                }}
                className={cn(
                  "flex min-h-14 items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left font-medium transition disabled:opacity-60",
                  liveColors
                    ? cn(
                        liveOptionColorClass(i),
                        LIVE_OPTION_TEXT_CLASS,
                        "border-transparent",
                        selected.includes(o.id) ? "ring-4 ring-white shadow-lg" : "hover:brightness-110",
                      )
                    : optionClass(o.id, "border-evergreen-900/25 bg-white hover:border-evergreen-600/60 hover:bg-evergreen-50", "border-evergreen-700 bg-evergreen-700 text-white shadow"),
                )}
              >
                <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold", liveColors ? LIVE_OPTION_BADGE_CLASS : selected.includes(o.id) ? "bg-white text-evergreen-800" : "bg-gold-400 text-evergreen-950")}>{String.fromCharCode(65 + i)}</span>
                <span className="min-w-0 flex-1"><RichContent doc={o.content_doc ?? null} text={o.label} /></span>
                {optionMark(o.id) === "correct" && (
                  <span aria-label="Correct answer" title="Correct answer" className="mt-0.5 shrink-0 font-bold text-evergreen-700">✓</span>
                )}
                {optionMark(o.id) === "wrong" && (
                  <span aria-label="Your answer, incorrect" title="Your answer, incorrect" className="mt-0.5 shrink-0 font-bold text-red-600">✗</span>
                )}
              </button>
            ))}
          </div>
        )}

        {t === "multiple_select" && (
          <div>
            <div
              role="group"
              aria-label="Select all that apply"
              className="grid gap-2.5 sm:grid-cols-2"
            >
              {question.options.map((o, i) => (
                <button
                  key={o.id}
                  disabled={disabled}
                  onClick={() => {
                    changed();
                    setSelected((prev) => (prev.includes(o.id) ? prev.filter((x) => x !== o.id) : [...prev, o.id]));
                  }}
                  role="checkbox"
                  aria-checked={selected.includes(o.id)}
                  className={cn(
                    "flex min-h-14 items-start gap-3 rounded-xl border-2 px-4 py-3.5 text-left font-medium transition disabled:opacity-60",
                    liveColors
                      ? cn(
                          liveOptionColorClass(i),
                          LIVE_OPTION_TEXT_CLASS,
                          "border-transparent",
                          selected.includes(o.id) ? "ring-4 ring-white shadow-lg" : "hover:brightness-110",
                        )
                      : optionClass(o.id, "border-evergreen-900/25 bg-white hover:border-evergreen-600/60", "border-evergreen-700 bg-evergreen-100 text-evergreen-950"),
                  )}
                >
                  <span className={cn("flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-sm font-extrabold", liveColors ? LIVE_OPTION_BADGE_CLASS : selected.includes(o.id) ? "bg-evergreen-700 text-white" : "bg-gold-400 text-evergreen-950")}>{String.fromCharCode(65 + i)}</span>
                  <span className="min-w-0 flex-1"><RichContent doc={o.content_doc ?? null} text={o.label} /></span>
                {optionMark(o.id) === "correct" && (
                  <span aria-label="Correct answer" title="Correct answer" className="mt-0.5 shrink-0 font-bold text-evergreen-700">✓</span>
                )}
                {optionMark(o.id) === "wrong" && (
                  <span aria-label="Your answer, incorrect" title="Your answer, incorrect" className="mt-0.5 shrink-0 font-bold text-red-600">✗</span>
                )}
                </button>
              ))}
            </div>
            <Button className="mt-4" disabled={disabled || selected.length === 0} onClick={() => emit({ option_ids: selected })}>
              {submitLabel}
            </Button>
          </div>
        )}

        {t === "short_answer" && (
          <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-start">
            <div className="min-w-0 flex-1">
              {/* Plain-text answer with the integrated math keyboard (∑). The
                  stored payload stays { text } — autosave, scoring and teacher
                  marking are unchanged. */}
              <MathAnswerInput
                value={text}
                disabled={disabled}
                placeholder="Type your answer… (tap ∑ for math symbols)"
                ariaLabel="Short answer"
                questionId={question.question_id}
                fieldId="short_answer"
                floatingKeyboard={experience.premiumMathInterface}
                onChange={(next) => { changed(); setText(next); }}
                onCommit={() => text.trim() && emit({ text })}
              />
            </div>
            <Button className="shrink-0" disabled={disabled || !text.trim()} onClick={() => emit({ text })}>{submitLabel}</Button>
          </div>
        )}

        {t === "numeric" && (() => {
          const parseNumeric = (raw: string): number | null => {
            const s = raw.trim().replace(/[\u2212\u2013\u2014]/g, "-");
            if (s.includes("/")) {
              const parts = s.split("/").map((p) => p.trim());
              if (parts.length === 2) {
                const [n, d] = parts.map(Number);
                if (Number.isFinite(n) && Number.isFinite(d) && d !== 0) return n / d;
              }
            }
            const f = parseFloat(s);
            return Number.isFinite(f) ? f : null;
          };
          const numericVal = parseNumeric(num);
          return (
            <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-start">
              <div className="min-w-0 flex-1">
                {/* inputMode="decimal" (not type="number") so π, √ and fractions
                    composed with the math keyboard stay visible and editable;
                    the emitted payload is still the finite { value } number. */}
                <MathAnswerInput
                  value={num}
                  disabled={disabled}
                  variant="numeric"
                  inputMode="decimal"
                  placeholder="Enter a number… (tap ∑ for π, √, fractions)"
                  ariaLabel="Numeric answer"
                  questionId={question.question_id}
                  fieldId="numeric"
                  floatingKeyboard={experience.premiumMathInterface}
                  onChange={(next) => { changed(); setNum(next); }}
                  onCommit={() => numericVal !== null && emit({ value: numericVal })}
                />
              </div>
              <Button className="shrink-0" disabled={disabled || numericVal === null} onClick={() => numericVal !== null && emit({ value: numericVal })}>{submitLabel}</Button>
            </div>
          );
        })()}

        {t === "ordering" && (
          <div>
            <p className="mb-2 text-sm text-ink-soft">Drag each item onto the position where it belongs, or use the arrows.</p>
            <ol className="space-y-2">
              {order.map((label, i) => (
                <li
                  key={`${label}-${i}`}
                  draggable={!disabled}
                  onDragStart={(e) => { if (disabled) return; e.dataTransfer.setData("text/plain", String(i)); e.dataTransfer.effectAllowed = "move"; }}
                  onDragOver={(e) => { if (!disabled) e.preventDefault(); }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (disabled) return;
                    const from = Number(e.dataTransfer.getData("text/plain"));
                    if (!Number.isInteger(from) || from === i) return;
                    changed();
                    setOrder((p) => moveItem(p, from, i));
                  }}
                  className={cn("flex items-center gap-2 rounded-xl border border-evergreen-900/25 bg-white px-4 py-3", !disabled && "cursor-grab active:cursor-grabbing")}
                >
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-evergreen-100 text-xs font-bold text-evergreen-800">{i + 1}</span>
                  <span className="flex-1 font-medium"><MathText text={label} /></span>
                  <button aria-label={`Move ${label} up`} disabled={disabled || i === 0} className="rounded px-2 py-1 text-ink-soft hover:bg-cream disabled:opacity-30" onClick={() => { changed(); setOrder((p) => moveItem(p, i, i - 1)); }}>↑</button>
                  <button aria-label={`Move ${label} down`} disabled={disabled || i === order.length - 1} className="rounded px-2 py-1 text-ink-soft hover:bg-cream disabled:opacity-30" onClick={() => { changed(); setOrder((p) => moveItem(p, i, i + 1)); }}>↓</button>
                </li>
              ))}
            </ol>
            <Button className="mt-4" disabled={disabled} onClick={() => emit({ order })}>{submitLabel}</Button>
          </div>
        )}

        {t === "math_workspace" && (
          <MathWorkspaceSheet
            definition={question.math_workspace}
            value={initial}
            disabled={disabled}
            autosave={autosave}
            questionId={question.question_id}
            fieldId="workspace"
            submitLabel={submitLabel}
            onChange={(answer) => {
              if (disabled) return;
              mathWorkspaceRef.current = answer;
              changed();
              if (autosave) emit(answer);
            }}
            onSubmit={(answer) => {
              if (disabled) return;
              mathWorkspaceRef.current = answer;
              emit(answer);
            }}
          />
        )}

        {t === "dragdrop" && question.dragdrop && (
          <div className="mt-1">
            <DragDropResponse
              view={question.dragdrop}
              questionId={question.question_id}
              fieldId="dragdrop"
              value={initial}
              disabled={disabled}
              onChange={(answer) => {
                if (disabled) return;
                changed();
                setDragAnswer(answer);
                if (autosave) emit(answer);
              }}
            />
          </div>
        )}

        {t === "matching" && (() => {
          if (question.match_mode === "letters") {
            // One parent matching exercise: the formula bank is part of the
            // prompt, and every definition owns one small typed letter box.
            // The stored answer is still the same `{ left, right }` pair list,
            // so the existing server scorer and saved-answer format apply.
            const rows = (question.matching_rows?.length
              ? question.matching_rows
              : (question.matching_lefts ?? []).map((left, index) => ({ label: String(index + 1), criterion: null, left })));
            const setLetter = (left: string, raw: string) => {
              const letter = String(raw ?? "").toUpperCase().replace(/[^P-U]/g, "").slice(0, 1);
              // A rejected character never clears an answer the candidate
              // already gave: only an empty box may be cleared.
              if (!letter && String(raw ?? "").trim()) return;
              if ((pairs[left] ?? "").toUpperCase() === letter) return;
              // Normalise every saved letter as well, so an older lower-case
              // draft is upgraded the first time the candidate edits a box.
              const next = Object.fromEntries(
                Object.entries(pairs).map(([key, value]) => [key, String(value).toUpperCase()]),
              );
              if (letter) next[left] = letter;
              else delete next[left];
              changed();
              setPairs(next);
              emit({ pairs: toPairs(next) });
            };
            return (
              <div className="space-y-3" role="group" aria-label="Matching answers, one letter P to U per statement">
                <p className="text-sm text-ink-soft">
                  Tap a box and type one letter, P to U. Capitals and small letters are both accepted.
                </p>
                {rows.map((row, index) => {
                  const fieldId = `match-letter-${question.quiz_question_id}-${index}`;
                  const promptId = `${fieldId}-prompt`;
                  return (
                    <div key={`${row.label}-${index}`} className="flex items-start gap-3 rounded-xl border border-evergreen-900/20 bg-white p-3 sm:p-4">
                      <span className="w-7 shrink-0 pt-2 text-right text-sm font-bold text-evergreen-900">{row.label}</span>
                      <input
                        id={fieldId}
                        value={(pairs[row.left] ?? "").toUpperCase()}
                        disabled={disabled}
                        maxLength={1}
                        inputMode="text"
                        autoCapitalize="characters"
                        autoComplete="off"
                        spellCheck={false}
                        pattern="[P-U]"
                        aria-label={`Letter for question ${row.label}`}
                        aria-describedby={promptId}
                        onFocus={(event) => event.currentTarget.select()}
                        onChange={(event) => setLetter(row.left, event.target.value)}
                        className="mt-0.5 h-11 w-11 shrink-0 rounded-lg border-2 border-evergreen-900/35 bg-white text-center text-lg font-bold uppercase text-evergreen-950 outline-none transition focus:border-evergreen-700 focus:ring-2 focus:ring-evergreen-600/30 disabled:opacity-60"
                      />
                      <div className="min-w-0 flex-1 pt-1">
                        <p id={promptId} className="text-base font-medium leading-relaxed text-ink">
                          <MathText text={row.left} />
                        </p>
                        {row.criterion ? (
                          <span className="mt-1 inline-block rounded-md bg-evergreen-700/10 px-2 py-0.5 text-[11px] font-bold text-evergreen-900">
                            Criterion {row.criterion}
                          </span>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            );
          }
          const mode = normaliseMatchMode(question.match_mode);
          const chips = mode === "sort" ? (question.matching_lefts ?? []) : (question.matching_rights ?? []);
          const zones = mode === "sort" ? (question.matching_rights ?? []) : (question.matching_lefts ?? []);
          const bank = bankChips(pairs, mode, chips);
          const placedIn = (zone: string) => mode === "sort"
            ? Object.keys(pairs).filter((key) => pairs[key] === zone)
            : (pairs[zone] ? [pairs[zone]] : []);
          const chipClass = (active: boolean) => cn(
            "select-none rounded-lg border px-3 py-2 text-sm font-medium",
            !disabled && "cursor-grab active:cursor-grabbing",
            active ? "border-evergreen-700 bg-evergreen-100 ring-2 ring-evergreen-600" : "border-evergreen-900/25 bg-white",
          );
          const dropOn = (zone: string) => (e: DragEvent<HTMLDivElement>) => {
            e.preventDefault();
            if (disabled) return;
            const chip = e.dataTransfer.getData("text/plain");
            if (!chip) return;
            changed();
            setPairs((p) => placeChip(p, mode, chip, zone));
            setSelectedChip(null);
          };
          return (
            <div>
              <p className="mb-2 text-sm text-ink-soft">
                {mode === "sort"
                  ? "Drag each tile into its group. Touch: tap a tile, then tap a group."
                  : "Drag each choice onto its row, using each choice once. Touch: tap a choice, then tap a row."}
              </p>
              <div
                aria-label="Tiles and choices still to place"
                onDragOver={(e) => { if (!disabled) e.preventDefault(); }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (disabled) return;
                  const chip = e.dataTransfer.getData("text/plain");
                  if (!chip) return;
                  changed();
                  setPairs((p) => removeChip(p, mode, chip));
                }}
                className="mb-4 flex min-h-14 flex-wrap gap-2 rounded-xl border border-dashed border-evergreen-900/30 bg-cream/50 p-3"
              >
                {bank.map((chip) => (
                  <button
                    type="button"
                    key={chip}
                    disabled={disabled}
                    draggable={!disabled}
                    aria-pressed={selectedChip === chip}
                    onDragStart={(e) => { e.dataTransfer.setData("text/plain", chip); e.dataTransfer.effectAllowed = "move"; }}
                    onClick={() => setSelectedChip((c) => (c === chip ? null : chip))}
                    className={chipClass(selectedChip === chip)}
                  >
                    <MathText text={chip} />
                  </button>
                ))}
                {bank.length === 0 && <span className="text-sm text-ink-soft">Everything is placed. Drag a tile here to take it back.</span>}
              </div>
              <div className="space-y-2">
                {zones.map((zone) => {
                  const items = placedIn(zone);
                  return (
                    <div
                      key={zone}
                      role="group"
                      aria-label={mode === "sort" ? `Group ${zone}` : `Row ${zone}`}
                      onDragOver={(e) => { if (!disabled) e.preventDefault(); }}
                      onDrop={dropOn(zone)}
                      onClick={() => {
                        if (disabled || !selectedChip) return;
                        changed();
                        setPairs((p) => placeChip(p, mode, selectedChip, zone));
                        setSelectedChip(null);
                      }}
                      className={cn(
                        "flex min-h-12 flex-wrap items-center gap-2 rounded-xl border bg-white px-4 py-3",
                        selectedChip && !disabled ? "border-evergreen-700" : "border-evergreen-900/25",
                      )}
                    >
                      <span className="min-w-32 flex-1 font-medium"><MathText text={zone} /></span>
                      {mode === "sort" ? (
                        items.map((chip) => (
                          <span key={chip} draggable={!disabled} onDragStart={(e) => { e.dataTransfer.setData("text/plain", chip); }} className={cn("inline-flex items-center gap-1 rounded-lg border border-evergreen-900/25 bg-evergreen-50 px-2 py-1 text-sm", !disabled && "cursor-grab")}>
                            <MathText text={chip} />
                            {!disabled && <button type="button" aria-label={`Remove ${chip}`} className="rounded px-1 text-ink-soft hover:bg-white" onClick={(e) => { e.stopPropagation(); changed(); setPairs((p) => removeChip(p, mode, chip)); }}>×</button>}
                          </span>
                        ))
                      ) : items.length ? (
                        items.map((chip) => (
                          <span key={chip} draggable={!disabled} onDragStart={(e) => { e.dataTransfer.setData("text/plain", chip); }} className={cn("inline-flex items-center gap-1 rounded-lg border border-evergreen-900/25 bg-evergreen-50 px-2 py-1 text-sm", !disabled && "cursor-grab")}>
                            <MathText text={chip} />
                            {!disabled && <button type="button" aria-label={`Remove ${chip}`} className="rounded px-1 text-ink-soft hover:bg-white" onClick={(e) => { e.stopPropagation(); changed(); setPairs((p) => removeChip(p, mode, chip)); }}>×</button>}
                          </span>
                        ))
                      ) : (
                        <span className="text-sm text-ink-soft">Drop a choice here</span>
                      )}
                    </div>
                  );
                })}
              </div>
              <Button
                className="mt-4"
                disabled={disabled || Object.values(pairs).filter(Boolean).length === 0}
                onClick={() => emit({ pairs: toPairs(pairs) })}
              >
                {submitLabel}
              </Button>
            </div>
          );
        })()}

        {t === "assess_parts" && (
          <div className="space-y-4">
            {(question.assess_parts ?? []).map((part) => {
              const shownHints = openPartHints[part.id] ?? 0;
              return (
                <div key={part.id} className="rounded-xl border border-evergreen-900/20 bg-white p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="flex h-7 min-w-7 items-center justify-center rounded-full bg-evergreen-700 px-1.5 text-sm font-bold text-white">{part.label}</span>
                    {part.prompt ? <span className="min-w-0 flex-1 font-medium"><MathText text={part.prompt} /></span> : <span className="flex-1" />}
                    {part.strand ? <span className="rounded-md bg-evergreen-700/10 px-2 py-0.5 text-[11px] font-bold text-evergreen-900">Criterion {part.strand}</span> : null}
                    <span className="text-xs font-semibold text-ink-soft">{part.points} mark{part.points === 1 ? "" : "s"}</span>
                    <button
                      type="button"
                      disabled={disabled}
                      aria-expanded={shownHints > 0}
                      onClick={() => {
                        if (shownHints === 0) { setOpenPartHints((h) => ({ ...h, [part.id]: 1 })); onHintUse?.(part.id, 1); }
                        else setOpenPartHints((h) => ({ ...h, [part.id]: 0 }));
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gold-500/60 bg-gold-100/70 px-3 py-1.5 text-sm font-semibold text-gold-700 hover:bg-gold-100 disabled:opacity-50"
                    >
                      💡 Hint
                    </button>
                  </div>
                  {hasWorkingWorkspace && !disabled ? (
                    <div className="mt-2">
                      <button
                        type="button"
                        aria-expanded={Boolean(openWorking[part.id])}
                        onClick={() => setOpenWorking((w) => ({ ...w, [part.id]: !w[part.id] }))}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-evergreen-900/20 bg-cream px-3 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-white"
                      >
                        ✎ {openWorking[part.id] ? "Hide working" : "Show your working"}
                        {workingParts[part.id] ? " · saved" : ""}
                      </button>
                    </div>
                  ) : null}
                  <div className="mt-3">
                    {/* Math keyboard for every part kind; numeric parts get the
                        compact keyboard and a decimal input mode. */}
                    <MathAnswerInput
                      value={partValues[part.id] ?? ""}
                      disabled={disabled}
                      variant={part.kind === "numeric" ? "numeric" : "full"}
                      inputMode={part.kind === "numeric" ? "decimal" : "text"}
                      placeholder={part.placeholder ?? (part.kind === "expression" ? "Type your answer (use ^ for powers, e.g. n^2, or tap ∑)" : "Type your answer…")}
                      ariaLabel={`Answer for part ${part.label}`}
                      unit={part.unit}
                      questionId={question.question_id}
                      fieldId={part.id}
                      floatingKeyboard={experience.premiumMathInterface}
                      onChange={(next) => {
                        changed();
                        const updated = { ...partValuesRef.current, [part.id]: next };
                        partValuesRef.current = updated;
                        setPartValues(updated);
                        scheduleAssessPartsAutosave(updated);
                      }}
                      onCommit={() => emit(hasWorkingWorkspace ? { parts: partValuesRef.current, working: workingPartsRef.current } : { parts: partValuesRef.current })}
                    />
                  </div>
                  {workingWorkspace && openWorking[part.id] ? (
                    <div className="mt-3 rounded-xl border border-evergreen-900/15 bg-cream/60 p-3">
                      <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-ink-soft">
                        Working for part {part.label} — {workingWorkspace.guidance || "show each step so your reasoning can be credited"}
                      </p>
                      <StructuredResponseEditor
                        workspace={workingWorkspace}
                        premium={experience.premiumMathInterface}
                        questionId={question.question_id}
                        fieldId={`working:${part.id}`}
                        initial={(workingParts[part.id] as Record<string, unknown>) ?? null}
                        disabled={disabled}
                        autosave={autosave}
                        submitLabel="Save working"
                        emit={(payload) => {
                          const nextWorking = { ...workingPartsRef.current, [part.id]: payload };
                          workingPartsRef.current = nextWorking;
                          setWorkingParts(nextWorking);
                          return emit({ parts: partValues, working: nextWorking });
                        }}
                        onPayloadChange={(payload) => {
                          // Captures the latest local construction even when the student
                          // submits the typed parts before pressing “Save working”. Do not
                          // create a new parent state object for an unchanged payload.
                          if (JSON.stringify(workingPartsRef.current[part.id] ?? null) === JSON.stringify(payload)) return;
                          const nextWorking = { ...workingPartsRef.current, [part.id]: payload };
                          workingPartsRef.current = nextWorking;
                          setWorkingParts(nextWorking);
                        }}
                      />
                    </div>
                  ) : null}
                  {shownHints > 0 && (
                    <div className="mt-3 rounded-lg border border-gold-500/50 bg-gold-100/50 p-3 text-sm" role="region" aria-label={`Hint for part ${part.label}`}>
                      <p className="font-semibold text-evergreen-950">Hint {shownHints} of 2 — {shownHints === 1 ? "a nudge" : "the first step"}</p>
                      <p className="mt-1 leading-relaxed">{part.hints[shownHints - 1]}</p>
                      {shownHints < 2 ? (
                        <button type="button" className="mt-2 text-xs font-semibold text-evergreen-800 underline underline-offset-2"
                          onClick={() => { setOpenPartHints((h) => ({ ...h, [part.id]: 2 })); onHintUse?.(part.id, 2); }}>
                          Still stuck? See hint 2
                        </button>
                      ) : null}
                    </div>
                  )}
                </div>
              );
            })}
            <Button disabled={disabled || !(question.assess_parts ?? []).some((p) => (partValues[p.id] ?? "").trim())}
              onClick={() => emit(hasWorkingWorkspace ? { parts: partValues, working: workingPartsRef.current } : { parts: partValues })}>
              {submitLabel}
            </Button>
          </div>
        )}

        {t === "open_ended" && (
          <StructuredResponseEditor
            workspace={question.response_workspace ?? responseWorkspaceFor(question)}
            premium={experience.premiumMathInterface}
            questionId={question.question_id}
            fieldId="written"
            initial={initial ?? null}
            disabled={disabled}
            autosave={autosave}
            submitLabel={submitLabel}
            emit={(payload) => {
              const accepted = emit(payload);
              if (accepted !== false) structuredDirty.current = false;
              return accepted;
            }}
            onDirtyChange={(dirty) => {
              if (dirty) { structuredDirty.current = true; changed(); return; }
              if (structuredDirty.current) { structuredDirty.current = false; onDirtyChange?.(false); }
            }}
          />
        )}

        {t === "slide" && (
          <Button disabled={disabled} onClick={() => emit({ acknowledged: true })}>
            Continue
          </Button>
        )}
      </div>
    </div>
  );

  return question.ib ? (
    <IbInteractiveSurface
      config={question.ib}
      answer={ibAnswer}
      onChange={ibSet}
      disabled={disabled}
      onUndo={ibHistory.length ? ibUndo : undefined}
      onReset={() => { if (Object.keys(ibAnswer).length) ibSet({}); }}
    >
      {runner}
    </IbInteractiveSurface>
  ) : runner;
}
