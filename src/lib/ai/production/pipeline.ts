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
import { modelDocumentPlan, type DocumentSpec } from "./authoring";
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
  now: () => Date;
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
  let rendered!: { bytes: Uint8Array; pages: number };
  let qc!: QcResult;
  let correction: string[] = [];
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
        },
      );
      spec = authored.spec;
      provider = authored.provider;
      model = authored.model;
    } catch (error) {
      if (error instanceof CoreModelError) {
        const code = error.code === "invalid_response" ? "internal" : "unconfigured";
        throw new ToolError(
          code,
          `The document could not be authored: ${error.message}. Nothing was saved — no file exists to download.`,
          "Retry in a moment; if it persists, check that an AI model is configured for this workspace.",
        );
      }
      throw error;
    }

    // ── A.1 controller: review the draft BEFORE anything is rendered ──────
    // ok:false → correction pass (same bounded 2-attempt loop as QC findings);
    // no verdict → inconclusive → production continues and the summary says so.
    await emit({ stage: "verifying", detail: "Cross-checking calculations and answer keys" });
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
      },
    );
    verificationNote = verification.note;
    if (verification.status === "issues") {
      correction = verification.issues;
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

    await emit({ stage: "constructing", detail: `Building the ${FORMAT_LABEL[format]} file` });
    rendered = await renderSpec(spec, format, {
      byline: args.audience ? `Prepared for: ${args.audience}` : undefined,
      dateLabel: input.now().toISOString().slice(0, 10),
      documentType: args.documentType,
    });

    await emit({ stage: "validating", detail: "Re-opening the file and inspecting it" });
    qc = await validateDocumentBytes(rendered.bytes, spec, format);

    // ── Visual/layout QC (cycle 5): layout audit always; rendered page
    // analysis only when a real renderer is available — never faked. Errors
    // enter the same correction pass as structural problems; warnings ride
    // along as non-blocking findings.
    {
      const { runVisualQc } = await import("./visualQc");
      const visual = await runVisualQc(rendered.bytes, spec, format);
      const visualErrors = visual.issues.filter((i) => i.severity === "error");
      if (visualErrors.length) {
        qc.ok = false;
        qc.problems.push(...visualErrors.map((i) => i.message));
      }
      qc.visual = {
        level: visual.level,
        ...(visual.renderer ? { renderer: visual.renderer } : {}),
        ...(visual.pagesRendered !== undefined ? { pagesRendered: visual.pagesRendered } : {}),
        warnings: visual.issues.filter((i) => i.severity === "warning").map((i) => i.message),
        note: visual.note,
      };
    }
    if (qc.ok) break;
    correction = qc.problems;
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
  await emit({ stage: "storing", detail: `Saving ${filename}` });
  let saved;
  try {
    saved = await saveDeliverable(input.admin, {
      organizationId: input.organizationId,
      userId: input.userId,
      tool: input.toolName,
      title: spec.title,
      bytes,
      pages,
      format,
    });
  } catch (error) {
    throw new ToolError(
      "internal",
      `The document passed validation but could not be stored (${error instanceof Error ? error.message : "file store error"}). Nothing was saved.`,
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
