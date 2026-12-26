import "server-only";

import { revalidatePath } from "next/cache";
import { audit } from "./admin";
import { loadQuizQuestions, type SessionQuestionRow } from "./live";
import { savePaperForActor, QuizSchema, type QuizPayload } from "./services/paperAuthoring";
import { saveQuestionForActor, type QuestionPayload } from "./services/questionAuthoring";
import { formatDuration } from "./examPaper";
import type { PrintableQuestion } from "./printablePaper";
import { richNodeToText } from "./candidatePaper";
import { authorizePaperView, loadPaperView, type PaperViewEditable, type PaperViewScope } from "./paperView";
import { renderCorrigePdf, type CorrigeQuestion } from "./corrigePdf";
import { renderExamPaperPdf, buildExamPaperFilename } from "./examPaperPdf";

export interface PaperEditItem {
  quiz_question_id: string;
  question_id: string;
  section_id: string | null;
  points: number;
  /** When set, swap the question for this published bank question. */
  replace_with_question_id?: string | null;
  /** Edited content (prompt, options, answer, explanation, media, …). */
  edit?: (PaperViewEditable & { scope: "this_paper" | "everywhere" }) | null;
}

export interface SavePaperViewInput {
  paper_id: string;
  scope: PaperViewScope;
  title: string;
  instructions: string;
  items: PaperEditItem[];
  confirm_in_progress: boolean;
  confirm_linked_exam: boolean;
}

function questionPayloadFromEditable(
  editable: PaperViewEditable & { scope: "this_paper" | "everywhere" },
  sectionId: string | null,
  questionId?: string,
  cloneOf?: string,
): QuestionPayload {
  const cfg = { ...(editable.config ?? {}) };
  if (sectionId) cfg.paper_section = sectionId;
  else delete cfg.paper_section;
  if (cloneOf) cfg.paper_clone_of = cloneOf;
  if (editable.media_url) {
    cfg.media_url = editable.media_url;
    cfg.media_type = editable.media_type === "video" ? "video" : "image";
  } else {
    delete cfg.media_url;
    delete cfg.media_type;
  }
  const difficulty = ["easy", "medium", "hard", "competition"].includes(editable.difficulty)
    ? editable.difficulty as QuestionPayload["difficulty"]
    : "medium";
  const validTypes = new Set([
    "single_choice", "multiple_select", "true_false", "short_answer", "numeric",
    "ordering", "matching", "dragdrop", "math_workspace", "poll", "open_ended", "assess_parts", "slide",
  ]);
  const status = ["draft", "pending_review", "published", "archived"].includes(editable.status)
    ? editable.status as QuestionPayload["status"]
    : "published";
  return {
    ...(questionId ? { id: questionId } : {}),
    type: validTypes.has(editable.type) ? editable.type as QuestionPayload["type"] : "short_answer",
    prompt: editable.prompt,
    prompt_doc: editable.prompt_doc ?? null,
    explanation: editable.explanation ?? "",
    explanation_doc: editable.explanation_doc ?? null,
    points: Math.max(0, Number(editable.points ?? 0)),
    difficulty,
    topic: editable.topic || undefined,
    status,
    config: cfg,
    options: (editable.options ?? []).map((o) => ({
      ...(o.id && !cloneOf ? { id: o.id } : {}),
      label: o.label,
      is_correct: Boolean(o.is_correct),
      content_doc: o.content_doc ?? null,
    })),
  };
}

async function cloneQuestionForPaper(
  row: SessionQuestionRow,
  actor: Parameters<typeof saveQuestionForActor>[1],
  sectionId: string | null,
  edited?: PaperViewEditable,
): Promise<string | { error: string }> {
  const originalId = String(row.question_id);
  const editable: PaperViewEditable = edited ?? {
    type: row.questions.type,
    prompt: row.questions.prompt,
    prompt_doc: row.questions.prompt_doc ?? null,
    explanation: row.questions.explanation ?? null,
    explanation_doc: row.questions.explanation_doc ?? null,
    points: Number(row.points ?? row.questions.points ?? 0),
    difficulty: row.questions.difficulty ?? "medium",
    topic: row.questions.topic ?? null,
    status: (row.questions as { status?: string }).status ?? "published",
    config: (row.questions.config ?? {}) as Record<string, unknown>,
    media_url: typeof ((row.questions.config ?? {}) as Record<string, unknown>).media_url === "string"
      ? String(((row.questions.config ?? {}) as Record<string, unknown>).media_url) : null,
    media_type: typeof ((row.questions.config ?? {}) as Record<string, unknown>).media_type === "string"
      ? String(((row.questions.config ?? {}) as Record<string, unknown>).media_type) : null,
    options: (row.questions.question_options ?? []).map((o) => ({
      id: o.id, label: o.label, is_correct: Boolean(o.is_correct),
      content_doc: o.content_doc ?? null, position: Number(o.position ?? 0),
    })),
  };
  const payload = questionPayloadFromEditable(
    { ...editable, scope: "this_paper" }, sectionId, undefined, originalId,
  );
  const result = await saveQuestionForActor(payload, actor);
  return "error" in result ? result : result.id;
}

/** Save QPB edits immediately, using the site's real authoring services. */
export async function savePaperViewEdits(raw: SavePaperViewInput): Promise<{ ok: true } | { error: string }> {
  const auth = await authorizePaperView(raw.paper_id, raw.scope);
  if (!auth || !auth.permissions.canEdit) return { error: "You do not have permission to edit this paper." };
  const { supabase, quiz, ctx } = auth;
  const view = await loadPaperView(raw.paper_id, raw.scope);
  if (!view) return { error: "Paper not found." };

  const inProgress = view.linked_exams.some((e) => e.in_progress || e.has_attempts);
  if (inProgress && (!raw.confirm_in_progress || !raw.confirm_linked_exam)) {
    return { error: "Confirm that you understand this paper is linked to an examination before saving." };
  }
  if (!raw.items.length) return { error: "A paper must contain at least one question." };

  const rows = await loadQuizQuestions(supabase, raw.paper_id, { failOnError: true });
  const byQuizQuestionId = new Map(rows.map((r) => [String(r.id), r]));
  const currentSettings = (quiz.settings ?? {}) as Record<string, unknown>;
  const actor = {
    ctx,
    organizationId: auth.organizationId,
    supabase,
    authorize: raw.scope === "admin" ? async () => true : undefined,
  };

  const desiredIds: string[] = [];
  const pointsByQuestion: Record<string, number> = {};
  const sectionByQuestion: Record<string, string | null> = {};

  for (const item of raw.items) {
    const source = byQuizQuestionId.get(item.quiz_question_id);
    if (!source) return { error: "One of the questions is no longer in this paper. Reload and try again." };
    let targetId = String(source.question_id);
    const sectionId = item.section_id && view.sections.some((s) => s.id === item.section_id) ? item.section_id : null;
    const points = Math.max(0, Math.min(1000, Number(item.points ?? source.points ?? 0)));

    if (item.replace_with_question_id && item.replace_with_question_id !== targetId) {
      const { data: bankQ } = await supabase.from("questions")
        .select("id").eq("id", item.replace_with_question_id)
        .eq("organization_id", auth.organizationId).eq("status", "published").maybeSingle();
      if (!bankQ) return { error: "The replacement question is not available in this organization's bank." };
      targetId = String(bankQ.id);
    } else if (item.edit) {
      const edit = item.edit;
      if (edit.scope === "everywhere") {
        const payload = questionPayloadFromEditable(edit, sectionId, targetId);
        const result = await saveQuestionForActor(payload, actor);
        if ("error" in result) return { error: result.error };
      } else {
        const originalCfg = (source.questions.config ?? {}) as Record<string, unknown>;
        const isDedicatedClone = originalCfg.paper_clone_of !== undefined
          && (view.questions.find((q) => q.question_id === targetId)?.usages.other_papers ?? 0) === 0;
        if (isDedicatedClone) {
          const payload = questionPayloadFromEditable(edit, sectionId, targetId);
          const result = await saveQuestionForActor(payload, actor);
          if ("error" in result) return { error: result.error };
        } else {
          const cloned = await cloneQuestionForPaper(source, actor, sectionId, edit);
          if (typeof cloned === "object" && "error" in cloned) return { error: cloned.error };
          targetId = cloned;
        }
      }
    } else if (sectionId !== (view.questions.find((q) => q.quiz_question_id === item.quiz_question_id)?.section_id ?? null)) {
      // Section move without content edit still must not change other papers.
      const originalCfg = (source.questions.config ?? {}) as Record<string, unknown>;
      const isDedicatedClone = originalCfg.paper_clone_of !== undefined
        && (view.questions.find((q) => q.question_id === targetId)?.usages.other_papers ?? 0) === 0;
      if (isDedicatedClone) {
        const nextCfg: Record<string, unknown> = { ...originalCfg };
        if (sectionId) nextCfg.paper_section = sectionId;
        else delete nextCfg.paper_section;
        const { error } = await supabase.from("questions")
          .update({ config: nextCfg, updated_at: new Date().toISOString() })
          .eq("id", targetId).eq("organization_id", auth.organizationId);
        if (error) return { error: error.message };
      } else {
        const cloned = await cloneQuestionForPaper(source, actor, sectionId);
        if (typeof cloned === "object" && "error" in cloned) return { error: cloned.error };
        targetId = cloned;
      }
    }
    if (desiredIds.includes(targetId)) return { error: "A question cannot appear twice in the same paper." };
    desiredIds.push(targetId);
    pointsByQuestion[targetId] = points;
    sectionByQuestion[targetId] = sectionId;
  }

  const sections = view.sections.map((s) => ({
    id: s.id,
    title: s.title,
    instructions: s.instructions ?? "",
    questions: desiredIds.filter((id) => sectionByQuestion[id] === s.id).length,
    marks: desiredIds.filter((id) => sectionByQuestion[id] === s.id).reduce((sum, id) => sum + (pointsByQuestion[id] ?? 0), 0),
  }));
  const parsed = QuizSchema.safeParse({
    id: raw.paper_id,
    title: raw.title.trim() || quiz.title,
    description: quiz.description ?? undefined,
    status: (quiz.status ?? "draft") as QuizPayload["status"],
    randomize_questions: Boolean(currentSettings.randomize_questions),
    randomize_options: Boolean(currentSettings.randomize_options),
    time_per_question_seconds: Number(currentSettings.time_per_question_seconds ?? 30),
    sections,
    question_ids: desiredIds,
  });
  if (!parsed.success) return { error: "The edited paper is not valid." };
  const saved = await savePaperForActor(parsed.data, actor, {
    revalidate: () => {
      revalidatePath("/dashboard/paper-builder");
      revalidatePath(`/dashboard/paper-builder/${raw.paper_id}/view`);
      revalidatePath("/admin/paper-builder");
      revalidatePath(`/admin/paper-builder/${raw.paper_id}/view`);
      revalidatePath(`/dashboard/exams/${raw.paper_id}/paper`);
    },
  });
  if ("error" in saved) return { error: saved.error };

  for (const [qid, pts] of Object.entries(pointsByQuestion)) {
    await supabase.from("quiz_questions")
      .update({ points: Math.round(pts * 10) / 10 })
      .eq("quiz_id", raw.paper_id).eq("question_id", qid);
  }
  await audit(ctx, "paper.view_saved", "quizzes", raw.paper_id, auth.organizationId, {
    scope: raw.scope,
    question_count: desiredIds.length,
    confirmed_linked_exam: raw.confirm_linked_exam,
  });
  return { ok: true };
}

/** Duplicate a paper from View paper without touching the original or any marks. */
export async function duplicatePaperFromView(
  raw: { paper_id: string; scope: PaperViewScope },
): Promise<{ ok: true; href: string } | { error: string }> {
  const auth = await authorizePaperView(raw.paper_id, raw.scope);
  if (!auth || !auth.permissions.canDuplicate) return { error: "You do not have permission to duplicate this paper." };
  const { supabase, quiz } = auth;
  const { data: copy, error } = await supabase.from("quizzes").insert({
    organization_id: auth.organizationId,
    title: `${quiz.title} (copy)`,
    description: quiz.description,
    status: "draft",
    settings: quiz.settings,
    created_by: auth.ctx.user.id,
  }).select("id").maybeSingle();
  if (error || !copy) return { error: "Could not duplicate this paper." };
  const { data: qq } = await supabase.from("quiz_questions").select("*").eq("quiz_id", raw.paper_id).order("position");
  if (qq?.length) {
    const { error: copyErr } = await supabase.from("quiz_questions").insert(
      qq.map((r) => ({ quiz_id: copy.id, question_id: r.question_id, position: r.position, points: r.points, time_limit_seconds: r.time_limit_seconds, assessment: r.assessment })),
    );
    if (copyErr) return { error: copyErr.message };
  }
  await audit(auth.ctx, "paper.duplicated_from_view", "quizzes", copy.id, auth.organizationId, { source_paper_id: raw.paper_id });
  revalidatePath("/dashboard/paper-builder");
  revalidatePath("/admin/paper-builder");
  return { ok: true, href: raw.scope === "admin" ? `/admin/paper-builder/${copy.id}/view` : `/dashboard/paper-builder/${copy.id}/view` };
}

/** Build the real Word (.docx) subject or mark scheme of this paper. */
export async function buildPaperDocx(
  raw: { paper_id: string; scope: PaperViewScope; mode: "paper" | "corrige" },
): Promise<{ ok: true; bytes: Uint8Array; filename: string } | { error: string }> {
  const auth = await authorizePaperView(raw.paper_id, raw.scope);
  if (!auth || !auth.permissions.canPrint) return { error: "Forbidden." };
  const view = await loadPaperView(raw.paper_id, raw.scope);
  if (!view || !view.questions.length) return { error: "This paper has no questions." };
  const {
    Document, Packer, Paragraph, TextRun, HeadingLevel, AlignmentType,
  } = await import("docx");
  const h = view.header;
  const total = view.questions.reduce((s, q) => s + q.points, 0);
  const children: InstanceType<typeof Paragraph>[] = [];
  const p = (text: string, opts: { bold?: boolean; size?: number; align?: "center"; heading?: "title" | "h1" | "h2"; space?: number } = {}) =>
    new Paragraph({
      heading: opts.heading === "title" ? HeadingLevel.TITLE : opts.heading === "h1" ? HeadingLevel.HEADING_1 : opts.heading === "h2" ? HeadingLevel.HEADING_2 : undefined,
      alignment: opts.align === "center" ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: opts.space ?? 120 },
      children: [new TextRun({ text, bold: opts.bold, size: opts.size ?? 21 })],
    });

  children.push(p(h.organizationName, { bold: true, size: 26, align: "center" }));
  children.push(p(raw.mode === "corrige" ? "OFFICIAL MARK SCHEME" : "OFFICIAL EXAMINATION PAPER", {
    bold: true, size: 18, align: "center",
  }));
  children.push(p(h.title, { bold: true, size: 30, align: "center", heading: "title" }));
  children.push(p([
    h.period,
    h.academicYear ? `Academic year: ${h.academicYear}` : null,
    h.gradeLabel ? `Grade: ${h.gradeLabel}` : null,
    h.subject ? `Subject: ${h.subject}` : null,
    h.durationMinutes ? `Duration: ${formatDuration(h.durationMinutes)}` : null,
    `Total marks: ${total}`,
  ].filter(Boolean).join("   ·   "), { align: "center" }));
  if (h.instructions) {
    children.push(p("GENERAL INSTRUCTIONS", { bold: true, heading: "h2" }));
    children.push(p(h.instructions));
  }
  if (view.sections.length) {
    children.push(p("SECTIONS", { bold: true, heading: "h2" }));
    for (const s of view.sections) {
      const qs = view.questions.filter((q) => q.section_id === s.id);
      children.push(p(`${s.title} · ${s.questionCount || qs.length} questions · ${s.marks || qs.reduce((a, q) => a + q.points, 0)} marks`));
      if (s.instructions) children.push(p(s.instructions, { size: 19 }));
    }
  }

  let lastSection: string | null | undefined;
  view.questions.forEach((q, i) => {
    if (q.section_id !== lastSection) {
      const sec = view.sections.find((s) => s.id === q.section_id);
      if (sec) children.push(p(sec.title, { bold: true, heading: "h1" }));
      lastSection = q.section_id;
    }
    children.push(p(`Question ${i + 1}   [${q.points} mark${q.points === 1 ? "" : "s"}]`, {
      bold: true, heading: "h2", space: 60,
    }));
    const stem = richNodeToText(q.candidate.prompt_doc ?? null) || q.candidate.prompt || "";
    children.push(p(stem));
    if (q.candidate.media_url && q.candidate.media_type === "image") {
      children.push(p(`[Question illustration: ${q.candidate.media_url}]`, { size: 18 }));
    }
    (q.candidate.options ?? []).forEach((o, j) => {
      children.push(p(`${raw.mode === "corrige" && q.reveal.correct_option_ids.includes(o.id) ? "✓ " : "☐ "}${String.fromCharCode(65 + j)}. ${richNodeToText((o.content_doc ?? null) as never) || o.label}`));
    });
    if (raw.mode === "corrige") {
      const key = q.reveal.summary.length ? q.reveal.summary.join(" · ") : "Written response — marked by the organizer.";
      children.push(p(`Answer: ${key}`, { bold: true }));
      const expl = richNodeToText(q.explanation_doc ?? null) || q.explanation;
      if (expl) children.push(p(`Explanation: ${expl}`));
    } else {
      for (let line = 0; line < 2; line += 1) children.push(p("____________________________________________________________________", { size: 18, space: 40 }));
    }
  });

  const doc = new Document({
    creator: "EVALORA Question Paper Builder",
    title: `${h.title} — ${raw.mode === "corrige" ? "Mark scheme" : "Question paper"}`,
    sections: [{
      properties: {},
      children,
    }],
  });
  const bytes = await Packer.toBuffer(doc);
  const base = `${h.title.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60) || "Paper"}_${raw.mode === "corrige" ? "Mark_Scheme" : "Question_Paper"}`;
  return { ok: true, bytes: new Uint8Array(bytes), filename: `${base}.docx` };
}

/** Build the real PDF subject or mark scheme of this paper. */
export async function buildPaperPdf(
  raw: { paper_id: string; scope: PaperViewScope; mode: "paper" | "corrige" },
): Promise<{ ok: true; bytes: Uint8Array; filename: string } | { error: string }> {
  const auth = await authorizePaperView(raw.paper_id, raw.scope);
  if (!auth || !auth.permissions.canPrint) return { error: "Forbidden." };
  const view = await loadPaperView(raw.paper_id, raw.scope);
  if (!view || !view.questions.length) return { error: "This paper has no questions." };
  if (raw.mode === "paper") {
    const pdf = await renderExamPaperPdf({
      header: view.header,
      sections: view.sections,
      questions: view.questions.map((q) => ({
        ...q.candidate,
        question_meta: { ...(q.candidate.question_meta ?? {}), paper_section: q.section_id },
      })) as PrintableQuestion[],
      organizationFooter: view.header.footer ?? null,
    });
    return {
      ok: true, bytes: pdf,
      filename: buildExamPaperFilename({
        examTitle: view.header.title, subject: view.header.subject, gradeLabel: view.header.gradeLabel,
      }),
    };
  }
  const questions: CorrigeQuestion[] = view.questions.map((q, i) => ({
    number: i + 1,
    points: q.points,
    prompt: richNodeToText(q.candidate.prompt_doc ?? null) || q.candidate.prompt,
    sectionTitle: view.sections.find((s) => s.id === q.section_id)?.title ?? null,
    summary: q.reveal.summary.slice(0, 20),
    explanation: richNodeToText(q.explanation_doc ?? null) || q.explanation || null,
    rubric: null,
  }));
  const pdf = await renderCorrigePdf({
    header: view.header,
    sections: view.sections,
    questions,
    instructions: view.header.instructions,
    organizationFooter: view.header.footer ?? null,
  });
  return {
    ok: true, bytes: pdf,
    filename: `${view.header.title.replace(/[^A-Za-z0-9_-]+/g, "_").slice(0, 60)}_Mark_Scheme.pdf`,
  };
}
