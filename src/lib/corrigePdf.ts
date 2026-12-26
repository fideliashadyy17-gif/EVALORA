/**
 * Staff-only mark scheme → A4 vector PDF ("corrigé").
 *
 * Reuses the same `PaperLayout`, fonts and A4 grid as the official question
 * paper so the subject and its corrigé share one visual identity. Unlike the
 * blank paper, this document contains answers, explanations and rubrics, and
 * is therefore strictly gated to authorized staff (Super Admin or teachers
 * with exams.edit in the examination's own organization).
 */
import { PDFDocument } from "pdf-lib";
import { PAPER_COLORS, PAPER_PAGE, PaperLayout, sanitizeForPdfFont } from "./candidatePaperPdf";
import type { CandidatePaperHeader } from "./candidatePaper";
import type { ExamPaperHeader, ExamPaperSection } from "./examPaper";
import { embedPaperFonts } from "./pdfFonts";

export interface CorrigeQuestion {
  number: number;
  points: number;
  prompt: string;
  sectionTitle: string | null;
  summary: string[];
  explanation: string | null;
  rubric: { title: string; criteria: { code: string | null; label: string; maxMarks: number }[] } | null;
}

export interface CorrigePdfInput {
  header: ExamPaperHeader;
  sections: ExamPaperSection[];
  questions: CorrigeQuestion[];
  instructions?: string | null;
  organizationFooter?: string | null;
}

function layoutHeader(input: CorrigePdfInput, totalMarks: number): CandidatePaperHeader {
  const h = input.header;
  return {
    schoolName: h.organizationName,
    organizationLogoUrl: h.organizationLogoUrl,
    candidateFirstName: null,
    candidateLastName: null,
    candidateFullName: "Mark scheme — staff copy",
    className: null,
    gradeLabel: h.gradeLabel,
    examTitle: h.title,
    subject: h.subject ?? "Official mark scheme",
    examVersion: null,
    examDateIso: null,
    submittedAtIso: null,
    startedAtIso: null,
    submissionStatus: "paper",
    submissionStatusLabel: "Mark scheme",
    attemptNumber: 1,
    durationMinutes: h.durationMinutes,
    totalMarks,
    questionCount: input.questions.length,
    answeredCount: 0,
    resultsPublished: false,
    markingPreview: true,
    score: null,
    maxScore: null,
    percentage: null,
    passMarkPercent: null,
    criteria: [],
    overallLevel: null,
  };
}

export async function renderCorrigePdf(input: CorrigePdfInput): Promise<Uint8Array> {
  const totalMarks = input.questions.reduce((s, q) => s + Number(q.points ?? 0), 0);
  const pdf = await PDFDocument.create();
  pdf.setTitle(sanitizeForPdfFont(`${input.header.title} — Mark scheme`));
  pdf.setAuthor(sanitizeForPdfFont(`${input.header.organizationName} via EVALORA`));
  pdf.setCreator("EVALORA Assessment Platform");

  const fonts = await embedPaperFonts(pdf);
  const layout = new PaperLayout(pdf, fonts, layoutHeader(input, totalMarks));
  layout.newPage(true);

  const { marginX: MARGIN_X, height: A4_H, width: A4_W } = PAPER_PAGE;
  layout.page.drawRectangle({ x: 0, y: A4_H - 6, width: A4_W, height: 6, color: PAPER_COLORS.evergreen });
  layout.page.drawRectangle({ x: 0, y: A4_H - 8.5, width: A4_W, height: 2.5, color: PAPER_COLORS.gold });
  layout.y = A4_H - 34;

  layout.drawWrapped(input.header.organizationName, {
    font: layout.fontBold, size: 14, lineHeight: 17, color: PAPER_COLORS.evergreenDark, gapAfter: 1,
  });
  layout.drawWrapped("OFFICIAL MARK SCHEME — STAFF COPY", {
    font: layout.fontBold, size: 9, lineHeight: 12, color: PAPER_COLORS.gold, gapAfter: 6,
  });
  layout.drawWrapped(input.header.title, {
    font: layout.fontBold, size: 17, lineHeight: 21, color: PAPER_COLORS.evergreenDark, gapAfter: 4,
  });
  const meta = [
    input.header.period, input.header.academicYear, input.header.gradeLabel, input.header.subject,
    input.header.durationMinutes ? `${input.header.durationMinutes} min` : null,
    `${totalMarks} marks`,
  ].filter(Boolean).join(" · ");
  if (meta) layout.drawWrapped(meta, { size: 9, color: PAPER_COLORS.muted, gapAfter: 8 });
  if (input.instructions) {
    layout.drawWrapped("Instructions", { font: layout.fontBold, size: 9.5, gapAfter: 2 });
    layout.drawWrapped(input.instructions, { size: 9, gapAfter: 8 });
  }

  let lastSection: string | null = null;
  for (const q of input.questions) {
    if (q.sectionTitle && q.sectionTitle !== lastSection) {
      layout.drawWrapped(q.sectionTitle, {
        font: layout.fontBold, size: 11, lineHeight: 14, color: PAPER_COLORS.evergreenDark, gapAfter: 6,
      });
      lastSection = q.sectionTitle;
    }
    layout.ensure(58);
    layout.drawWrapped(`Question ${q.number}  ·  ${q.points} mark${q.points === 1 ? "" : "s"}`, {
      font: layout.fontBold, size: 10.5, lineHeight: 13, color: PAPER_COLORS.evergreenDark, gapAfter: 3,
    });
    if (q.prompt) layout.drawWrapped(q.prompt, { size: 9, color: PAPER_COLORS.muted, gapAfter: 3 });
    layout.drawWrapped("Answer", { font: layout.fontBold, size: 9, color: PAPER_COLORS.evergreenDark, gapAfter: 1 });
    if (q.summary.length) {
      for (const line of q.summary) {
        layout.drawWrapped(`• ${line}`, { x: MARGIN_X + 8, size: 9, gapAfter: 1 });
      }
    } else {
      layout.drawWrapped("No stored short answer key — use the rubric / written guidance below.", {
        x: MARGIN_X + 8, size: 8.5, color: PAPER_COLORS.muted, gapAfter: 2,
      });
    }
    if (q.rubric && q.rubric.criteria.length) {
      layout.drawWrapped(`Marking rubric: ${q.rubric.title}`, { font: layout.fontBold, size: 8.8, gapAfter: 1 });
      for (const c of q.rubric.criteria) {
        layout.drawWrapped(`${[c.code, c.label].filter(Boolean).join(" — ")}  ·  ${c.maxMarks} marks`, {
          x: MARGIN_X + 8, size: 8.5, gapAfter: 1,
        });
      }
    }
    if (q.explanation) {
      layout.drawWrapped(`Explanation: ${q.explanation}`, { size: 8.5, color: PAPER_COLORS.muted, gapAfter: 8 });
    } else {
      layout.y -= 8;
    }
  }

  for (const page of layout.pages) {
    const text = input.organizationFooter || `${input.header.organizationName} · EVALORA — staff mark scheme`;
    page.drawText(layout.truncate(sanitizeForPdfFont(text), 480, layout.fontRegular, 7), {
      x: MARGIN_X, y: 18, size: 7, font: layout.fontRegular, color: PAPER_COLORS.muted,
    });
  }
  return pdf.save();
}
