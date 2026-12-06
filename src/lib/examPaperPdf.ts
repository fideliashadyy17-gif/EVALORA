/**
 * Blank examination paper → A4 vector PDF.
 *
 * This is the paper a school prints and hands out: the cover the printable page
 * renders in the browser, every question with its marks, its illustrations and
 * its writing space — and nothing else. No candidate name, no answers, no
 * marking, no answer key.
 *
 * It is deliberately built ON the existing paper engine
 * (`src/lib/candidatePaperPdf.ts`): the same `PaperLayout` grid, the same
 * embedded DejaVu faces, the same rich-document drawer — so mathematics prints
 * as mathematics, and diagrams, graphs, statistics, geometry, data tables and
 * figures are drawn by the code that already draws them. No second renderer,
 * no second font stack, no second page grid.
 *
 * The question set is whatever `preparePrintableQuestions` produced for the
 * printable page, in the same order, so the PDF and the on-screen paper cannot
 * disagree about what the paper contains.
 */
import { PDFDocument } from "pdf-lib";
import type { CandidatePaperHeader } from "./candidatePaper";
import {
  PAPER_COLORS,
  PAPER_PAGE,
  PaperLayout,
  formatProseWithMath,
  sanitizeForPdfFont,
  tryEmbedImage,
} from "./candidatePaperPdf";
import type { ExamPaperHeader, ExamPaperSection } from "./examPaper";
import { formatDuration } from "./examPaper";
import type { PrintableQuestion } from "./printablePaper";
import { embedPaperFonts } from "./pdfFonts";

export interface ExamPaperPdfInput {
  /** The single header resolver every paper surface shares. */
  header: ExamPaperHeader;
  /** Sections in paper order (from `parsePaperSections`). */
  sections: ExamPaperSection[];
  /** Prepared, candidate-safe questions in paper order. */
  questions: PrintableQuestion[];
  /** Exam version label, when the examination carries one. */
  version?: string | null;
  /** Organization footer line (org_identity.paper_footer), when configured. */
  organizationFooter?: string | null;
}

const { marginX: MARGIN_X, width: A4_W, height: A4_H, contentWidth: CONTENT_W } = PAPER_PAGE;

/**
 * Filename shown in the browser's download bar.
 *
 * Contains the examination's own name and, where the paper carries them, the
 * class/grade and the version, so two downloaded papers never look identical in
 * a teacher's Downloads folder. Pure and dependency-free so it can be unit
 * tested without a PDF.
 */
export function buildExamPaperFilename(meta: {
  examTitle: string;
  subject?: string | null;
  gradeLabel?: string | null;
  className?: string | null;
  version?: string | null;
}): string {
  const token = (value: string | null | undefined, max: number): string => {
    const ascii = (value ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^A-Za-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "");
    return ascii.slice(0, max).replace(/_+$/g, "");
  };
  const className = token(meta.className, 24);
  const grade = token(meta.gradeLabel, 24) || className;
  const parts = [
    "EVALORA",
    grade,
    token(meta.subject, 20),
    token(meta.examTitle, 60) || "Examination",
    "Question_Paper",
    token(meta.version, 16),
  ].filter(Boolean);
  const stem = parts.join("_").slice(0, 124).replace(/_+$/g, "");
  return `${stem || "EVALORA_Question_Paper"}.pdf`;
}

/** Blank-paper header in the shape the shared layout expects. */
function layoutHeader(input: ExamPaperPdfInput, totalMarks: number): CandidatePaperHeader {
  const h = input.header;
  return {
    schoolName: h.organizationName,
    organizationLogoUrl: h.organizationLogoUrl,
    candidateFirstName: null,
    candidateLastName: null,
    // Printed in the running header of continuation pages. A blank paper has no
    // candidate, so it names the document instead of inventing a person.
    candidateFullName: "Official examination paper",
    className: null,
    gradeLabel: h.gradeLabel,
    examTitle: h.title,
    subject: h.subject ?? "Official examination paper",
    examVersion: input.version ?? null,
    examDateIso: null,
    submittedAtIso: null,
    startedAtIso: null,
    submissionStatus: "paper",
    submissionStatusLabel: "Question paper",
    attemptNumber: 1,
    durationMinutes: h.durationMinutes,
    totalMarks,
    questionCount: input.questions.length,
    answeredCount: 0,
    resultsPublished: false,
    markingPreview: false,
    score: null,
    maxScore: null,
    percentage: null,
    passMarkPercent: null,
    criteria: [],
    overallLevel: null,
  };
}

// Ordering prints as a tile bank plus numbered boxes, not as tick boxes — the
// candidate orders tiles, they do not select one.
const MULTI_ANSWER_TYPES = new Set(["single_choice", "multiple_select", "true_false"]);

/** How much writing space a question needs, in ruled lines. */
function optionsOf(q: PrintableQuestion): PrintableQuestion["options"] {
  return Array.isArray(q.options) ? q.options : [];
}

function writingLines(q: PrintableQuestion): number {
  if (q.type === "assess_parts" && (q.assess_parts?.length ?? 0) > 0) return 0;
  if (q.type === "ordering" || q.type === "dragdrop" || (q.type === "matching" && q.match_mode !== "letters")) {
    return Math.max(3, Math.min(24, q.answerLines ?? 3));
  }
  if (q.type === "matching" && q.match_mode === "letters") return 0;
  if (optionsOf(q).length > 0) return 0;
  return q.type === "open_ended" ? 7 : 2;
}

/**
 * Render the examination paper to PDF bytes.
 *
 * Deterministic given its input: same paper, same bytes, so a school can
 * regenerate the sheet it handed out and get the same document back.
 */
export async function renderExamPaperPdf(input: ExamPaperPdfInput): Promise<Uint8Array> {
  const questions = input.questions;
  if (!questions.length) throw new Error("This examination has no questions to print.");
  const totalMarks = questions.reduce((sum, q) => sum + Number(q.points ?? 0), 0);

  const pdf = await PDFDocument.create();
  pdf.setTitle(sanitizeForPdfFont(`${input.header.title} — Question Paper`));
  pdf.setAuthor(sanitizeForPdfFont(`${input.header.organizationName} via EVALORA`));
  pdf.setSubject(
    sanitizeForPdfFont(
      [input.header.subject, input.version, "Official examination paper"].filter(Boolean).join(" — "),
    ),
  );
  pdf.setCreator("EVALORA Assessment Platform");
  pdf.setProducer("EVALORA PDF Engine");

  const fonts = await embedPaperFonts(pdf);
  const layout = new PaperLayout(pdf, fonts, layoutHeader(input, totalMarks));
  layout.newPage(true);
  const logo = input.header.showLogo && input.header.organizationLogoUrl
    ? await tryEmbedImage(pdf, input.header.organizationLogoUrl, layout.imageCache)
    : null;
  await drawCover(layout, input, totalMarks, logo);

  const sectionsById = new Map(input.sections.map((s) => [s.id, s]));
  let lastSection: string | null | undefined;
  for (let index = 0; index < questions.length; index += 1) {
    const q = questions[index];
    const meta = (q.question_meta ?? null) as {
      question_number?: number | null;
      question_label?: string | null;
      paper_section?: string | null;
    } | null;
    const sectionId = meta?.paper_section ?? null;
    if (sectionId !== lastSection) {
      const section = sectionId ? sectionsById.get(sectionId) ?? null : null;
      if (section) layout.drawSectionBanner(section.title, section.instructions, section.marks);
      lastSection = sectionId;
    }
    await drawQuestion(layout, q, index + 1, meta ?? null);
  }

  stampFooters(layout, input, totalMarks);
  return pdf.save();
}

/* ─── Cover ─────────────────────────────────────────────────────────── */

async function drawCover(
  layout: PaperLayout,
  input: ExamPaperPdfInput,
  totalMarks: number,
  logo: Awaited<ReturnType<typeof tryEmbedImage>>,
): Promise<void> {
  const h = input.header;
  const page = layout.page;
  page.drawRectangle({ x: 0, y: A4_H - 6, width: A4_W, height: 6, color: PAPER_COLORS.evergreen });
  page.drawRectangle({ x: 0, y: A4_H - 8.5, width: A4_W, height: 2.5, color: PAPER_COLORS.gold });
  layout.y = A4_H - 34;

  let logoWidth = 0;
  if (logo) {
    const scale = Math.min(112 / logo.width, 42 / logo.height, 1);
    const w = logo.width * scale;
    const height = logo.height * scale;
    page.drawImage(logo, { x: A4_W - MARGIN_X - w, y: layout.y - height + 6, width: w, height });
    logoWidth = w + 14;
  }

  // Organization identity first: the paper belongs to the school, not to us.
  layout.drawWrapped(h.organizationName, {
    maxWidth: CONTENT_W - logoWidth,
    font: layout.fontBold,
    size: 14,
    lineHeight: 17,
    color: PAPER_COLORS.evergreenDark,
    gapAfter: 1,
  });
  layout.drawWrapped("OFFICIAL EXAMINATION PAPER", {
    maxWidth: CONTENT_W - logoWidth,
    font: layout.fontBold,
    size: 9,
    lineHeight: 12,
    color: PAPER_COLORS.gold,
    gapAfter: 2,
  });

  layout.y -= 4;
  layout.drawWrapped(sanitizeForPdfFont(h.title), {
    font: layout.fontBold,
    size: 17,
    lineHeight: 21,
    color: PAPER_COLORS.evergreenDark,
    gapAfter: 3,
  });
  if (h.period) {
    layout.drawWrapped(h.period, {
      font: layout.fontBold,
      size: 9.5,
      lineHeight: 12.5,
      color: PAPER_COLORS.muted,
      gapAfter: 2,
    });
  }

  const meta = [
    h.academicYear ? `Academic year: ${h.academicYear}` : null,
    h.gradeLabel ? `Grade: ${h.gradeLabel}` : null,
    h.subject ? `Subject: ${h.subject}` : null,
    `Duration: ${formatDuration(h.durationMinutes)}`,
    `Total marks: ${formatNum(totalMarks)}`,
    input.version ? `Version: ${input.version}` : null,
  ].filter(Boolean) as string[];
  layout.drawWrapped(meta.join("   ·   "), {
    font: layout.fontRegular,
    size: 9,
    lineHeight: 12.5,
    color: PAPER_COLORS.ink,
    gapAfter: 8,
  });

  // Candidate block, ruled exactly like the printed sheet.
  layout.ensure(66);
  const boxTop = layout.y;
  const boxH = 62;
  page.drawRectangle({
    x: MARGIN_X,
    y: boxTop - boxH,
    width: CONTENT_W,
    height: boxH,
    color: PAPER_COLORS.cardBg,
    borderColor: PAPER_COLORS.rule,
    borderWidth: 0.7,
  });
  const lines = [
    "Candidate name: ______________________________________________________",
    "Candidate reference: ____________________   Class: ____________________",
    "Date: ____________________   Invigilator: ____________________",
  ];
  lines.forEach((line, i) => {
    page.drawText(sanitizeForPdfFont(line), {
      x: MARGIN_X + 12,
      y: boxTop - 18 - i * 17,
      size: 9,
      font: layout.fontRegular,
      color: PAPER_COLORS.ink,
    });
  });
  layout.y = boxTop - boxH - 12;

  if (h.instructions) {
    layout.drawWrapped("GENERAL INSTRUCTIONS", {
      font: layout.fontBold,
      size: 8.6,
      lineHeight: 11,
      color: PAPER_COLORS.evergreenDark,
      gapAfter: 2,
    });
    layout.drawWrapped(formatProseWithMath(h.instructions), {
      font: layout.fontRegular,
      size: 8.6,
      lineHeight: 11.4,
      color: PAPER_COLORS.ink,
      gapAfter: 8,
    });
  }

  const bySection = new Map<string, { title: string; instructions: string | null; marks: number }>();
  for (const s of input.sections) bySection.set(s.id, { title: s.title, instructions: s.instructions, marks: 0 });
  if (bySection.size) {
    layout.drawWrapped("SECTIONS", {
      font: layout.fontBold,
      size: 8.6,
      lineHeight: 11,
      color: PAPER_COLORS.evergreenDark,
      gapAfter: 3,
    });
    for (const section of input.sections) {
      const marks = input.questions
        .filter((q) => ((q.question_meta as { paper_section?: string | null } | null)?.paper_section ?? null) === section.id)
        .reduce((sum, q) => sum + Number(q.points ?? 0), 0);
      layout.drawWrapped(
        `${section.title}  ·  ${section.questionCount} question${section.questionCount === 1 ? "" : "s"}  ·  ${formatNum(marks)} mark${marks === 1 ? "" : "s"}`,
        {
          font: layout.fontBold,
          size: 8.6,
          lineHeight: 11,
          color: PAPER_COLORS.ink,
          gapAfter: 1,
        },
      );
    }
    layout.y -= 4;
  }
  layout.y -= 6;
}

/* ─── One question ──────────────────────────────────────────────────── */

async function drawQuestion(
  layout: PaperLayout,
  q: PrintableQuestion,
  position: number,
  meta: { question_number?: number | null; question_label?: string | null } | null,
): Promise<void> {
  const page = layout.page;
  layout.ensure(84);

  // Question header bar — the number the paper prints, else the sheet position.
  const barH = 20;
  const barTop = layout.y;
  const barBottom = barTop - barH;
  const printed = meta?.question_label ?? (meta?.question_number != null ? String(meta.question_number) : null);
  const heading = printed && printed !== String(position)
    ? `Question ${printed}  (sheet item ${position})`
    : `Question ${position}`;

  page.drawRectangle({
    x: MARGIN_X,
    y: barBottom,
    width: CONTENT_W,
    height: barH,
    color: PAPER_COLORS.cardBg,
    borderColor: PAPER_COLORS.rule,
    borderWidth: 0.6,
  });
  page.drawRectangle({ x: MARGIN_X, y: barBottom, width: 3, height: barH, color: PAPER_COLORS.evergreen });
  page.drawText(sanitizeForPdfFont(heading), {
    x: MARGIN_X + 9,
    y: barBottom + 6.3,
    size: 9.5,
    font: layout.fontBold,
    color: PAPER_COLORS.evergreenDark,
  });
  const marksLabel = `[${formatNum(Number(q.points ?? 0))} mark${Number(q.points) === 1 ? "" : "s"}]`;
  page.drawText(marksLabel, {
    x: MARGIN_X + CONTENT_W - 8 - layout.fontBold.widthOfTextAtSize(marksLabel, 8.6),
    y: barBottom + 6.5,
    size: 8.6,
    font: layout.fontBold,
    color: PAPER_COLORS.muted,
  });
  layout.y = barBottom - 8;

  // Authored illustration, when the question carries one.
  await drawQuestionMedia(layout, q);

  // Prompt: the full rich document (prose, maths, tables, graphs, diagrams).
  if (q.prompt_doc) {
    // Awaited: the rich-document drawer paginates and embeds images, so drawing
    // must finish before the options and writing space claim space below it.
    await layout.drawRichDoc(q.prompt_doc, 4, 9.6);
  } else if (q.prompt) {
    layout.drawWrapped(formatProseWithMath(q.prompt), {
      x: MARGIN_X + 4,
      maxWidth: CONTENT_W - 4,
      size: 9.6,
      lineHeight: 13.2,
      color: PAPER_COLORS.ink,
      gapAfter: 3,
    });
  }

  // Options, with a print-ready tick box drawn beside each letter. The box is a
  // vector square, not a font glyph: a candidate ticks it with a pen, and no
  // font in the stack is guaranteed to carry U+2610.
  const options = optionsOf(q);
  if (options.length > 0 && MULTI_ANSWER_TYPES.has(q.type)) {
    layout.y -= 2;
    options.forEach((opt, index) => {
      const letter = String.fromCharCode(65 + index);
      const text = opt.content_doc
        ? formatProseWithMath(layout.extractRichDocInline(opt.content_doc) || opt.label)
        : formatProseWithMath(opt.label);
      const lines = layout.wrap(text, CONTENT_W - 60, layout.fontRegular, 9.2);
      const safeLines = lines.length ? lines : [""];
      const blockH = safeLines.length * 13 + 2;
      layout.ensure(blockH + 2);
      layout.page.drawRectangle({
        x: MARGIN_X + 12,
        y: layout.y - 8.6,
        width: 7.5,
        height: 7.5,
        borderColor: PAPER_COLORS.rule,
        borderWidth: 0.8,
        color: PAPER_COLORS.white,
      });
      layout.page.drawText(`${letter}.`, {
        x: MARGIN_X + 26,
        y: layout.y - 9,
        size: 9.2,
        font: layout.fontBold,
        color: PAPER_COLORS.ink,
      });
      safeLines.forEach((line, i) => {
        layout.page.drawText(line, {
          x: MARGIN_X + 42,
          y: layout.y - 9 - i * 13,
          size: 9.2,
          font: layout.fontRegular,
          color: PAPER_COLORS.ink,
        });
      });
      layout.y -= blockH;
    });
    layout.y -= 3;
  }

  drawStructuredAnswerSpace(layout, q);
  drawWritingSpace(layout, q);

  layout.y -= 6;
  layout.ensure(6);
  // `ensure` may have started a new page while the question was drawing, so the
  // divider is drawn on layout.page, never on the page captured at the top.
  layout.page.drawLine({
    start: { x: MARGIN_X, y: layout.y },
    end: { x: MARGIN_X + CONTENT_W, y: layout.y },
    thickness: 0.45,
    color: PAPER_COLORS.rule,
  });
  layout.y -= 12;
}

/** The question's own media (an authored figure stored on the question row). */
async function drawQuestionMedia(layout: PaperLayout, q: PrintableQuestion): Promise<void> {
  if (!q.media_url || q.media_type !== "image") return;
  // Same hardened loader (host allow-list, 2 MB cap, 2.5 s timeout, PNG/JPEG
  // transcode) the candidate paper uses for organization logos.
  const cached = await tryEmbedImage(layout.pdf, q.media_url, layout.imageCache);
  if (!cached) return;
  const scale = Math.min((CONTENT_W - 40) / cached.width, 190 / cached.height, 1);
  const w = cached.width * scale;
  const height = cached.height * scale;
  layout.ensure(height + 10);
  layout.page.drawImage(cached, {
    x: MARGIN_X + (CONTENT_W - w) / 2,
    y: layout.y - height,
    width: w,
    height,
  });
  layout.y -= height + 8;
}

/** Matching / ordering / drag-and-drop / multi-part structures. */
function drawStructuredAnswerSpace(layout: PaperLayout, q: PrintableQuestion): void {
  const dash = "_".repeat(16);

  if (q.type === "matching") {
    if (q.match_mode === "letters" && (q.matching_rows?.length ?? 0) > 0) {
      for (const row of q.matching_rows ?? []) {
        layout.drawWrapped(`${row.label}.  ${formatProseWithMath(row.left)}   [ ${dash.slice(0, 10)} ]`, {
          x: MARGIN_X + 10,
          maxWidth: CONTENT_W - 18,
          size: 9.2,
          lineHeight: 13.2,
          color: PAPER_COLORS.ink,
          gapAfter: 1,
        });
      }
      layout.y -= 2;
      return;
    }
    if (q.match_mode === "sort") {
      for (const left of q.matching_lefts ?? []) {
        layout.drawWrapped(`${formatProseWithMath(left)}:  ${dash}`, {
          x: MARGIN_X + 10,
          maxWidth: CONTENT_W - 18,
          size: 9.2,
          lineHeight: 13.2,
          color: PAPER_COLORS.ink,
          gapAfter: 1,
        });
      }
    } else if ((q.matching_lefts?.length ?? 0) > 0) {
      (q.matching_lefts ?? []).forEach((left, i) => {
        layout.drawWrapped(`${i + 1}.  ${formatProseWithMath(left)}   [ ${dash.slice(0, 10)} ]`, {
          x: MARGIN_X + 10,
          maxWidth: CONTENT_W - 18,
          size: 9.2,
          lineHeight: 13.2,
          color: PAPER_COLORS.ink,
          gapAfter: 1,
        });
      });
    }
    if ((q.matching_rights?.length ?? 0) > 0) {
      layout.drawWrapped("Available choices:", {
        x: MARGIN_X + 10,
        maxWidth: CONTENT_W - 18,
        font: layout.fontBold,
        size: 8.4,
        lineHeight: 11,
        color: PAPER_COLORS.muted,
        gapAfter: 1,
      });
      (q.matching_rights ?? []).forEach((right, i) => {
        layout.drawWrapped(`${String.fromCharCode(65 + i)}.  ${formatProseWithMath(right)}`, {
          x: MARGIN_X + 16,
          maxWidth: CONTENT_W - 24,
          size: 9,
          lineHeight: 12.6,
          color: PAPER_COLORS.ink,
          gapAfter: 1,
        });
      });
    }
    layout.y -= 3;
    return;
  }

  if (q.type === "ordering" && optionsOf(q).length > 0) {
    layout.drawWrapped("Write the numbers 1, 2, 3 … in the boxes to show the correct order.", {
      x: MARGIN_X + 4,
      maxWidth: CONTENT_W - 8,
      font: layout.fontItalic,
      size: 8.4,
      lineHeight: 11,
      color: PAPER_COLORS.muted,
      gapAfter: 3,
    });
    layout.drawWrapped(`Tiles:  ${optionsOf(q).map((o) => formatProseWithMath(o.label)).join("     ·     ")}`, {
      x: MARGIN_X + 4,
      maxWidth: CONTENT_W - 8,
      size: 9,
      lineHeight: 12.6,
      color: PAPER_COLORS.ink,
      gapAfter: 3,
    });
    return;
  }

  if (q.type === "dragdrop" && (q.dragdrop?.items.length ?? 0) > 0) {
    const items = q.dragdrop?.items ?? [];
    layout.drawWrapped(`Items to place:  ${items.map((item, i) => `${String.fromCharCode(65 + i)}. ${formatProseWithMath(item.label)}`).join("     ")}`, {
      x: MARGIN_X + 4,
      maxWidth: CONTENT_W - 8,
      size: 8.8,
      lineHeight: 12.2,
      color: PAPER_COLORS.ink,
      gapAfter: 2,
    });
    layout.drawWrapped("Write the letter of each item beside its target.", {
      x: MARGIN_X + 4,
      maxWidth: CONTENT_W - 8,
      font: layout.fontItalic,
      size: 8.4,
      lineHeight: 11,
      color: PAPER_COLORS.muted,
      gapAfter: 3,
    });
    for (const target of q.dragdrop?.targets ?? []) {
      layout.drawWrapped(`${formatProseWithMath(target.label)}:  ${dash}${target.capacity ? `  (${target.capacity})` : ""}`, {
        x: MARGIN_X + 12,
        maxWidth: CONTENT_W - 18,
        size: 9,
        lineHeight: 14,
        color: PAPER_COLORS.ink,
        gapAfter: 2,
      });
    }
    return;
  }

  if (q.type === "assess_parts" && (q.assess_parts?.length ?? 0) > 0) {
    for (const part of q.assess_parts ?? []) {
      layout.ensure(34);
      layout.drawWrapped(
        `${part.label})   ${formatProseWithMath(part.prompt)}   [${formatNum(part.points)} mark${Number(part.points) === 1 ? "" : "s"}]`,
        {
          x: MARGIN_X + 8,
          maxWidth: CONTENT_W - 14,
          size: 9.2,
          lineHeight: 13,
          color: PAPER_COLORS.ink,
          gapAfter: 2,
        },
      );
      const lines = part.kind === "numeric" ? 2 : 3;
      drawRuledLines(layout, lines);
      layout.y -= 4;
    }
  }
}

function drawWritingSpace(layout: PaperLayout, q: PrintableQuestion): void {
  const lines = writingLines(q);
  if (lines > 0) drawRuledLines(layout, lines);
}

function drawRuledLines(layout: PaperLayout, count: number): void {
  const gap = 15;
  layout.ensure(count * gap + 4);
  for (let i = 0; i < count; i += 1) {
    layout.y -= gap;
    layout.page.drawLine({
      start: { x: MARGIN_X + 8, y: layout.y },
      end: { x: MARGIN_X + CONTENT_W - 8, y: layout.y },
      thickness: 0.5,
      color: PAPER_COLORS.rule,
    });
  }
}

function stampFooters(layout: PaperLayout, input: ExamPaperPdfInput, totalMarks: number): void {
  const total = layout.pages.length;
  const footer = input.organizationFooter?.trim();
  const left = [input.header.title, `Total: ${formatNum(totalMarks)} marks`, footer || null]
    .filter(Boolean)
    .join("   ·   ");
  layout.pages.forEach((page, index) => {
    page.drawLine({
      start: { x: MARGIN_X, y: PAPER_PAGE.marginBottom - 10 },
      end: { x: A4_W - MARGIN_X, y: PAPER_PAGE.marginBottom - 10 },
      thickness: 0.5,
      color: PAPER_COLORS.rule,
    });
    page.drawText(layout.truncate(sanitizeForPdfFont(left), 380, layout.fontRegular, 7.4), {
      x: MARGIN_X,
      y: PAPER_PAGE.marginBottom - 22,
      size: 7.4,
      font: layout.fontRegular,
      color: PAPER_COLORS.subtle,
    });
    const label = `Page ${index + 1} of ${total}`;
    page.drawText(label, {
      x: A4_W - MARGIN_X - layout.fontBold.widthOfTextAtSize(label, 7.6),
      y: PAPER_PAGE.marginBottom - 22,
      size: 7.6,
      font: layout.fontBold,
      color: PAPER_COLORS.muted,
    });
  });
}

function formatNum(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.abs(value - Math.round(value)) < 1e-9 ? String(Math.round(value)) : String(Math.round(value * 100) / 100);
}
