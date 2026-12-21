/**
 * EVALORA AI CORE — the document-production pipeline (the SHARED execution
 * architecture of cycle 1).
 *
 * One workflow, both assistants: authorize args → author with the Arena-routed
 * model (or fail honestly as unconfigured) → render to PDF → inspect the bytes
 * page by page → correct once with the QC findings → store only what passed →
 * present real download/preview links in the conversation. A failure at any
 * step returns `ok: false` and stores NOTHING — a document is never announced
 * as produced unless a validated file exists.
 *
 * Preview mode (`isInPreviewScope`) runs the same authoring and validation —
 * the teacher sees the real page count — but never uploads or records.
 */

import type { SupabaseClient } from "@supabase/supabase-js";
import { ToolError, type PreviewBlock, type ToolResult } from "../types";
import { CoreModelError } from "../provider";
import { materialForCall, sourceMaterialNames, type SourceMaterial } from "../sourceMaterial";
import { isInPreviewScope } from "@/lib/supabase/previewScope";
import type { MarkingTransport } from "../../ai-marking";
import { modelDocumentPlan, type DocumentSpec } from "./authoring";
import { validateDocumentPdf, type QcResult } from "./validate";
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
  return { title, brief, documentType, language, audience, fromAttachments: args.from_attachments === true };
}

const kb = (bytes: number): string => `${Math.max(1, Math.round(bytes / 1024))} KB`;

function previewBlock(spec: DocumentSpec, qc: QcResult, filename: string): PreviewBlock {
  return {
    kind: "analysis",
    title: spec.title,
    sections: [
      {
        heading: "Document",
        rows: [
          { label: "Filename", value: filename },
          { label: "Pages", value: String(qc.pages) },
          { label: "Extracted text", value: `${qc.chars} characters` },
          { label: "Inspection", value: "passed — title, headings and every page checked" },
        ],
      },
      {
        heading: "Contents",
        bullets: spec.sections.map((s) => s.heading),
      },
    ],
  };
}

/**
 * Run the full workflow. Shared verbatim by the organization tool
 * (`produce_document`) and the SaaS twin (`produce_platform_report`).
 */
export async function runDocumentProduction(input: DocumentProductionInput): Promise<ToolResult> {
  const args = parseArgs(input.args);

  const material = materialForCall(input.sourceMaterial, args.fromAttachments);
  if (args.fromAttachments && !material) {
    throw new ToolError(
      "invalid_arguments",
      "No file is attached to this conversation, so the document cannot be written from one. Nothing was created.",
      "Attach the document or photo (PDF, DOCX, XLSX, PPTX, image) and ask again.",
    );
  }

  // The renderer (fonts, flow layout) is loaded only when a document is
  // actually being produced: the registry and the conversation suites import
  // the tool graph without a PDF runtime.
  const { renderDocumentPdf } = await import("./reportPdf");

  // ── Author → render → inspect, with ONE correction pass on QC findings ──
  // Definite assignment: the loop body either assigns all three or throws.
  let spec!: DocumentSpec;
  let provider = "";
  let model = "";
  let rendered!: { bytes: Uint8Array; pages: number };
  let qc!: QcResult;
  let correction: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const authored = await modelDocumentPlan(
        {
          title: args.title,
          brief: args.brief,
          documentType: args.documentType,
          audience: args.audience,
          language: args.language,
          material,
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

    rendered = await renderDocumentPdf(spec, {
      byline: args.audience ? `Prepared for: ${args.audience}` : undefined,
      dateLabel: input.now().toISOString().slice(0, 10),
    });
    qc = await validateDocumentPdf(rendered.bytes, spec);
    if (qc.ok) break;
    correction = qc.problems;
    if (attempt === 2) {
      throw new ToolError(
        "internal",
        `The produced document failed page-by-page quality control (${qc.problems[0]}${qc.problems.length > 1 ? `; ${qc.problems.length - 1} more issue(s)` : ""}). Nothing was saved, so there is no broken file to download.`,
        "Retry the request; shortening the brief occasionally helps the layout pass.",
      );
    }
  }

  const filename = deliverableFilename(spec.title);
  const bytes = rendered.bytes;
  const pages = rendered.pages;

  // ── Preview: real render + real inspection, zero writes ─────────────────
  if (isInPreviewScope()) {
    return {
      ok: true,
      data: {
        title: spec.title,
        filename,
        pages,
        bytes: bytes.length,
        format: "pdf",
        saved: false,
        provider,
        model,
      },
      summary: `Preview only: "${spec.title}" renders as a ${pages}-page PDF (${kb(bytes.length)}) and passed page-by-page inspection — NOT saved. Run for real to store it and get the download link.`,
      preview: previewBlock(spec, qc, filename),
    };
  }

  // ── Store the validated file, then present real links ───────────────────
  let saved;
  try {
    saved = await saveDeliverable(input.admin, {
      organizationId: input.organizationId,
      userId: input.userId,
      tool: input.toolName,
      title: spec.title,
      bytes,
      pages,
    });
  } catch (error) {
    throw new ToolError(
      "internal",
      `The document passed validation but could not be stored (${error instanceof Error ? error.message : "file store error"}). Nothing was saved.`,
      "Retry in a moment.",
    );
  }

  const href = `/api/ai/deliverables/${saved.id}`;
  return {
    ok: true,
    data: {
      id: saved.id,
      title: spec.title,
      filename: saved.filename,
      path: saved.path,
      pages,
      bytes: saved.bytes,
      format: "pdf",
      provider,
      model,
      from_material: material ? sourceMaterialNames(material) : null,
    },
    summary: `Produced "${spec.title}" — a validated ${pages}-page PDF (${saved.filename}, ${kb(saved.bytes)}) stored in the organization's private files. The download and preview links below are live.`,
    links: [
      { label: `Download ${saved.filename} · ${pages} pp · ${kb(saved.bytes)}`, href },
      { label: `Preview ${saved.filename}`, href: `${href}?view=1` },
    ],
  };
}
