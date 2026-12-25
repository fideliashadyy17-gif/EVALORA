/**
 * EVALORA AI CORE — the document-production pipeline (the SHARED execution
 * architecture).
 *
 * One workflow, both assistants, three formats: authorize args → author with
 * the Arena-routed model (or fail honestly as unconfigured) → render (PDF /
 * DOCX / XLSX) → inspect the actual bytes → correct once with the QC
 * findings → store only what passed → present real download links in the
 * conversation. A failure at any step returns `ok: false` and stores NOTHING
 * — a document is never announced as produced unless a validated file exists.
 *
 * Real progress (cycle 2): every stage is reported through `onProgress` at
 * the moment it actually starts — authoring, constructing, validating,
 * correcting, storing. No percentages, no scripted timeline.
 *
 * Preview mode (`isInPreviewScope`) runs the same authoring and validation —
 * the teacher sees the real unit count — but never uploads or records.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ToolError, type PreviewBlock, type ToolResult } from "../types";
import { CoreModelError } from "../provider";
import { materialForCall, sourceMaterialNames, type SourceMaterial } from "../sourceMaterial";
import { isInPreviewScope } from "@/lib/supabase/previewScope";
import type { MarkingTransport } from "../../ai-marking";
import type { ResearchFinding } from "../research";
import type { ProgressEvent } from "../progress";
import { modelDocumentPlan, type DocumentOutline, type DocumentSpec } from "./authoring";
import {
  MIN_OPERATION_SLICE_MS,
  POST_AUTHORING_RESERVE_MS,
  RENDER_GATE_MS,
  STORE_GATE_MS,
  VERIFY_GATE_MS,
  authoringBudgetMs,
  deadlineFrom,
  remainingMs,
} from "../executionBudget";
import { runDocumentVerification } from "./verify";
import {
  DOCUMENT_FORMATS,
  validateDocumentBytes,
  type DocumentFormat,
  type QcResult,
} from "./validate";
import { deliverableFilename, saveDeliverable } from "./store";

export interface DocumentProductionInput {
  admin: SupabaseClient;
  organizationId: string;
  userId: string;
  toolName: string;
  flavor: "org" | "saas";
  env: NodeJS.ProcessEnv;
  preferred: { provider?: string | null; model?: string | null } | null;
  modelTransport?: MarkingTransport;
  sourceMaterial?: SourceMaterial;
  /**
   * Real Internet sources gathered by web_search steps earlier in this plan
   * (cycle 3): the document cites them in a Sources section. Absent when the
   * request needed no research. See research.ts.
   */
  research?: ResearchFinding[];
  /** Real execution progress for this submission (see progress.ts). */
  onProgress?: (event: ProgressEvent) => void | Promise<void>;
  /** Cooperative stop signal, checked across the authoring pipeline. */
  isCancelled?: () => Promise<boolean>;
  now: () => Date;
  /** Whole-turn server deadline (cycle 11); defaults to now + safe window. */
  deadlineAt?: number;
  args: Record<string, unknown>;
}

interface ParsedArgs {
  title: string;
  brief: string;
  documentType: string;
  language?: string;
  audience?: string;
  fromAttachments: boolean;
  format: DocumentFormat;
}

const strArg = (value: unknown, field: string, max: number, min = 1): string => {
  const text = typeof value === "string" ? value.trim() : "";
  if (text.length < min) {
    throw new ToolError("invalid_arguments", `"${field}" is required.`, "Give the document a clear title and brief.");
  }
  if (text.length > max) {
    throw new ToolError("invalid_arguments", `"${field}" is limited to ${max} characters.`);
  }
  return text;
};

function parseArgs(args: Record<string, unknown>): ParsedArgs {
  const title = strArg(args.title, "title", 160);
  const brief = strArg(args.brief, "brief", 4000);
  const documentType =
    typeof args.document_type === "string" && args.document_type.trim()
      ? args.document_type.trim().slice(0, 40)
      : "report";
  const language =
    typeof args.language === "string" && args.language.trim() ? args.language.trim().slice(0, 10) : undefined;
  const audience =
    typeof args.audience === "string" && args.audience.trim() ? args.audience.trim().slice(0, 80) : undefined;
  const rawFormat = typeof args.format === "string" ? args.format.trim().toLowerCase() : "";
  if (rawFormat && !DOCUMENT_FORMATS.includes(rawFormat as DocumentFormat)) {
    throw new ToolError(
      "invalid_arguments",
      `"format" must be one of: ${DOCUMENT_FORMATS.join(", ")}.`,
      "The document was not produced — nothing was saved.",
    );
  }
  const format = (rawFormat || "pdf") as DocumentFormat;
  return { title, brief, documentType, language, audience, fromAttachments: args.from_attachments === true, format };
}

const kb = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1024))} KB`;

const FORMAT_LABEL: Record<DocumentFormat, string> = { pdf: "PDF", docx: "DOCX", xlsx: "XLSX", pptx: "PPTX" };

function previewBlock(spec: DocumentSpec, qc: QcResult, filename: string, format: DocumentFormat): PreviewBlock {
  const unitLabel = format === "pdf" ? "Pages" : format === "docx" ? "Paragraphs" : format === "pptx" ? "Slides" : "Sheets";
  const unitValue = format === "pdf" ? String(qc.pages) : String(qc.units ?? 0);
  return {
    kind: "analysis",
    title: spec.title,
    sections: [
      {
        heading: "Document",
        rows: [
          { label: "Filename", value: filename },
          { label: "Format", value: FORMAT_LABEL[format] },
          { label: unitLabel, value: unitValue },
          { label: "Extracted text", value: `${qc.chars} characters` },
          {
            label: "Inspection",
            value: qc.visual ? `passed — ${qc.visual.note}` : "passed — title, headings and every unit checked",
          },
        ],
      },
      {
        heading: "Contents",
        bullets: spec.sections.map((s) => s.heading),
      },
    ],
  };
}

/** Load the renderer for the requested format (lazy: keeps the tool graph light). */
async function renderSpec(
  spec: DocumentSpec,
  format: DocumentFormat,
  opts: { byline?: string; dateLabel?: string; documentType?: string },
): Promise<{ bytes: Uint8Array; pages: number }> {
  if (format === "docx") {
    const { renderDocumentDocx } = await import("./docxWriter");
    return renderDocumentDocx(spec, opts);
  }
  if (format === "xlsx") {
    const { renderDocumentXlsx } = await import("./xlsxWriter");
    return renderDocumentXlsx(spec, opts);
  }
  if (format === "pptx") {
    const { renderDocumentPptx } = await import("./pptxWriter");
    return renderDocumentPptx(spec, opts);
  }
  const { renderDocumentPdf } = await import("./reportPdf");
  return renderDocumentPdf(spec, opts);
}

/**
 * Run the full workflow. Shared verbatim by the organization tool
 * (`produce_document`) and the SaaS twin (`produce_platform_report`).
 */
export async function runDocumentProduction(input: DocumentProductionInput): Promise<ToolResult> {
  const args = parseArgs(input.args);
  const format = args.format;
  const emit = async (event: ProgressEvent) => {
    try {
      await input.onProgress?.(event);
    } catch {
      /* progress must never break the operation it observes */
    }
  };

  // Cycle 11: one deadline for the whole turn; every phase below checks it
  // BEFORE starting, so the function always ends inside `maxDuration` with a
  // truthful terminal state instead of being killed mid-stage.
  // `input.now()` is the document's DATE LABEL (fixtures pin it); the budget
  // runs on the real wall clock — otherwise a pinned date would put the
  // deadline in the past and every direct call would fail honestly but wrongly.
  const deadlineAt = input.deadlineAt ?? deadlineFrom(Date.now());
  const need = (gateMs: number, what: string): void => {
    if (remainingMs(deadlineAt) < gateMs) {
      throw new ToolError(
        "internal",
        `Not enough of the server execution budget remains for ${what} — stopping safely before it starts. Nothing was saved, so there is no broken file to download.`,
        "Retry the request; the pipeline stops early with an honest message instead of letting the server function be killed mid-run.",
      );
    }
  };

  const material = materialForCall(input.sourceMaterial, args.fromAttachments);
  if (args.fromAttachments && !material) {
    throw new ToolError(
      "invalid_arguments",
      "No file is attached to this conversation, so the document cannot be written from one. Nothing was created.",
      "Attach the document or photo (PDF, DOCX, XLSX, PPTX, image) and ask again.",
    );
  }

  // ── Author → render → inspect, with ONE correction pass on QC findings ──
  // Definite assignment: the loop body either assigns all three or throws.
  let spec!: DocumentSpec;
  let provider = "";
  let model = "";
  // Completed outline reused by the correction pass (resume: the outline
  // stage is never paid for twice in one production).
  let outline: DocumentOutline | null = null;
  let rendered!: { bytes: Uint8Array; pages: number };
  let qc!: QcResult;
  let correction: string[] = [];
  // Section numbers the reviewer attributed issues to (cycle 11): only those
  // are re-authored on the correction pass; every other section is preserved
  // byte-for-byte from the approved draft. Undefined → full re-author.
  let correctionSections: number[] | undefined;
  // Honest record of the pre-render content review (Axe A.1): "passed",
  // "inconclusive (…)" — never claimed when the stage did not run.
  let verificationNote = "content review not run";

  for (let attempt = 1; attempt <= 2; attempt++) {
    await emit({
      stage: attempt === 1 ? "authoring" : "correcting",
      detail:
        attempt === 1
          ? `Writing the ${FORMAT_LABEL[format]} content with the AI model`
          : `Fixing ${correction.length} quality-control finding(s)`,
    });
    try {
      need(POST_AUTHORING_RESERVE_MS + MIN_OPERATION_SLICE_MS, "document authoring");
      const authored = await modelDocumentPlan(
        {
          title: args.title,
          brief: args.brief,
          documentType: args.documentType,
          audience: args.audience,
          language: args.language,
          format,
          material,
          research: input.research,
          flavor: input.flavor,
          correction: attempt > 1 ? correction : undefined,
        },
        {
          env: input.env,
          preferred: input.preferred,
          transport: input.modelTransport,
          material,
          flavor: input.flavor,
          outline,
          deadlineAt,
          isCancelled: input.isCancelled,
          budgetMs: authoringBudgetMs(deadlineAt),
          // Targeted correction keeps the APPROVED draft: on attempt 2 the
          // current spec (attempt 1's) travels along, untouched except for
          // the attributed sections.
          ...(attempt > 1 && correctionSections?.length
            ? { correctSections: correctionSections, priorSpec: spec }
            : {}),
          onDetail: (detail) => void emit({ stage: attempt === 1 ? "authoring" : "correcting", detail }),
        },
      );
      spec = authored.spec;
      provider = authored.provider;
      model = authored.model;
      outline = authored.outline;
    } catch (error) {
      if (error instanceof CoreModelError) {
        // "unconfigured" is ONLY a missing credential. A timeout, an HTTP
        // failure or an unreadable reply (cycle 10: the production journal
        // recorded a 90 s authoring timeout as "unconfigured") is an internal
        // failure of the model call and must say so.
        const code = error.code === "unconfigured" ? "unconfigured" : "internal";
        throw new ToolError(
          code,
          `The document could not be authored: ${error.message}. Nothing was saved — no file exists to download.`,
          error.code === "unconfigured"
            ? "Retry in a moment; if it persists, check that an AI model is configured for this workspace."
            : "Retry in a moment; the model is configured but this request failed — nothing was written, so a retry starts clean.",
        );
      }
      throw error;
    }

    // ── A.1 controller: review the draft BEFORE anything is rendered ──────
    // ok:false → correction pass (same bounded 2-attempt loop as QC findings);
    // no verdict → inconclusive → production continues and the summary says so.
    await emit({ stage: "verifying", detail: "Cross-checking calculations and answer keys" });
    need(VERIFY_GATE_MS, "content verification");
    const verification = await runDocumentVerification(
      spec,
      {
        title: args.title,
        brief: args.brief,
        documentType: args.documentType,
        audience: args.audience,
        language: args.language,
        format,
      },
      {
        env: input.env,
        preferred: input.preferred,
        transport: input.modelTransport,
        material,
        flavor: input.flavor,
        deadlineAt,
      },
    );
    verificationNote = verification.note;
    if (verification.status === "issues") {
      correction = verification.issues;
      correctionSections = verification.sections;
      if (attempt === 2) {
        const more = verification.issues.length > 1 ? `; ${verification.issues.length - 1} more issue(s)` : "";
        throw new ToolError(
          "internal",
          `The document failed content verification (${verification.issues[0]}${more}). Nothing was saved, so there is no broken file to download.`,
          "Retry the request; simplifying the brief occasionally helps the content pass review.",
        );
      }
      continue;
    }

    // Construction, structural validation and visual QC as one stage chain:
    // a transient failure here resumes THIS chain with the same spec — the
    // completed authoring and verification are not thrown away.
    const renderAndInspect = async (): Promise<{ r: { bytes: Uint8Array; pages: number }; q: QcResult }> => {
      need(RENDER_GATE_MS, "file construction, structural validation and visual QC");
      await emit({ stage: "constructing", detail: `Building the ${FORMAT_LABEL[format]} file` });
      const r = await renderSpec(spec, format, {
        byline: args.audience ? `Prepared for: ${args.audience}` : undefined,
        dateLabel: input.now().toISOString().slice(0, 10),
        documentType: args.documentType,
      });

      await emit({ stage: "validating", detail: "Re-opening the file and inspecting it" });
      const q = await validateDocumentBytes(r.bytes, spec, format);

      // ── Visual/layout QC (cycle 5, its own reported stage in cycle 10):
      // layout audit always; rendered page analysis only when a real renderer
      // is available — never faked. Errors enter the same correction pass as
      // structural problems; warnings ride along as non-blocking findings.
      await emit({ stage: "visualqc", detail: "Inspecting layout and rendered pages" });
      {
        const { runVisualQc } = await import("./visualQc");
        const visual = await runVisualQc(r.bytes, spec, format);
        const visualErrors = visual.issues.filter((i) => i.severity === "error");
        if (visualErrors.length) {
          q.ok = false;
          q.problems.push(...visualErrors.map((i) => i.message));
        }
        q.visual = {
          level: visual.level,
          ...(visual.renderer ? { renderer: visual.renderer } : {}),
          ...(visual.pagesRendered !== undefined ? { pagesRendered: visual.pagesRendered } : {}),
          warnings: visual.issues.filter((i) => i.severity === "warning").map((i) => i.message),
          note: visual.note,
        };
      }
      return { r, q };
    };
    try {
      const first = await renderAndInspect();
      rendered = first.r;
      qc = first.q;
    } catch (error) {
      if (attempt === 1 && !(error instanceof ToolError)) {
        await emit({ stage: "constructing", detail: "Retrying file construction (content already authored)" });
        const second = await renderAndInspect();
        rendered = second.r;
        qc = second.q;
      } else {
        throw error;
      }
    }
    if (qc.ok) break;
    correction = qc.problems;
    // Layout findings are not section-attributed: the safe fallback is the
    // full bounded re-author this loop always did.
    correctionSections = undefined;
    if (attempt === 2) {
      throw new ToolError(
        "internal",
        `The produced document failed quality control (${qc.problems[0]}${qc.problems.length > 1 ? `; ${qc.problems.length - 1} more issue(s)` : ""}). Nothing was saved, so there is no broken file to download.`,
        "Retry the request; shortening the brief occasionally helps the layout pass.",
      );
    }
  }

  const filename = deliverableFilename(spec.title, format);
  const bytes = rendered.bytes;
  const pages = rendered.pages;
  const label = FORMAT_LABEL[format];
  const unitCount =
    format === "pdf"
      ? `${pages}-page PDF`
      : format === "docx"
        ? "DOCX"
        : format === "pptx"
          ? `${qc.units ?? 1}-slide PPTX`
          : `${qc.units ?? 1}-sheet XLSX`;

  // ── Preview: real render + real inspection, zero writes ─────────────────
  if (isInPreviewScope()) {
    return {
      ok: true,
      data: {
        title: spec.title,
        filename,
        pages,
        units: qc.units ?? 0,
        bytes: bytes.length,
        format,
        saved: false,
        provider,
        model,
      },
      summary: `Preview only: "${spec.title}" renders as a ${unitCount} (${kb(bytes.length)}) and ${qc.visual ? qc.visual.note : "passed inspection"} — NOT saved. Content review: ${verificationNote}. Run for real to store it and get the download link.`,
      preview: previewBlock(spec, qc, filename, format),
    };
  }

  // ── Store the validated file, then present real links ───────────────────
  if (input.isCancelled && (await input.isCancelled())) {
    throw new ToolError("internal", "Stopped by the user before the finished file was saved; nothing was stored.");
  }
  need(STORE_GATE_MS, "storage of the finished file");
  await emit({ stage: "storing", detail: `Saving ${filename}` });
  const storeOnce = () =>
    saveDeliverable(input.admin, {
      organizationId: input.organizationId,
      userId: input.userId,
      tool: input.toolName,
      title: spec.title,
      bytes,
      pages,
      format,
    });
  let saved;
  try {
    saved = await storeOnce();
  } catch (first) {
    // One bounded retry for a TRANSIENT store failure only (network/timeout
    // class). saveDeliverable is idempotent per attempt — unique object path,
    // row after upload, object removed when the row fails — so a retry can
    // never duplicate the document or leave an unaccounted file.
    const transient = /network|timeout|fetch|ECONN|temporarily|unavailable|too many|\b50[234]\b/i.test(
      first instanceof Error ? first.message : "",
    );
    if (!transient) {
      throw new ToolError(
        "internal",
        `The document passed validation but could not be stored (${first instanceof Error ? first.message : "file store error"}). Nothing was saved.`,
        "Retry in a moment.",
      );
    }
    await new Promise((resolve) => setTimeout(resolve, 300 + Math.floor(Math.random() * 400)));
    try {
      saved = await storeOnce();
    } catch (second) {
      throw new ToolError(
        "internal",
        `The document passed validation but could not be stored (${second instanceof Error ? second.message : "file store error"}). Nothing was saved.`,
        "Retry in a moment.",
      );
    }
  }
  if (!saved) {
    throw new ToolError(
      "internal",
      "The document passed validation but could not be stored. Nothing was saved.",
      "Retry in a moment.",
    );
  }

  const href = `/api/ai/deliverables/${saved.id}`;
  const downloadLink = {
    label: `Download ${saved.filename} · ${label} · ${kb(saved.bytes)}`,
    href,
  };
  const links =
    format === "pdf"
      ? [downloadLink, { label: `Preview ${saved.filename}`, href: `${href}?view=1` }]
      : [downloadLink];

  return {
    ok: true,
    data: {
      id: saved.id,
      title: spec.title,
      filename: saved.filename,
      path: saved.path,
      pages,
      units: qc.units ?? 0,
      bytes: saved.bytes,
      format,
      provider,
      model,
      from_material: material ? sourceMaterialNames(material) : null,
    },
    summary:
      (format === "pdf"
        ? `Produced "${spec.title}" — a validated ${pages}-page PDF (${saved.filename}, ${kb(saved.bytes)}) stored in the organization's private files. The download and preview links below are live.`
        : `Produced "${spec.title}" — a validated ${label} (${saved.filename}, ${kb(saved.bytes)}, ${format === "docx" ? `${qc.units ?? 0} paragraphs` : format === "pptx" ? `${qc.units ?? 0} slides` : `${qc.units ?? 0} sheets`}) stored in the organization's private files. The download link below is live.`) +
      (qc.visual ? ` Inspection: ${qc.visual.note}.` : "") +
      ` Content review: ${verificationNote}.`,
    links,
    ...(qc.visual?.warnings.length ? { warnings: qc.visual.warnings } : {}),
  };
}
