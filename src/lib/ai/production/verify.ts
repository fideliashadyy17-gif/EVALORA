/**
 * EVALORA AI CORE — document verification stage (the "controller inspects
 * before delivery" step of the premium document pipeline).
 *
 * After the author model produces a `DocumentSpec` and BEFORE any file is
 * rendered, a second model call reviews the spec as a senior examiner would:
 * every calculation recomputed, every answer key checked, level/ambiguity/
 * program coherence flagged. The reviewer returns ONLY a strict verdict
 * object; the pipeline turns `ok:false` into the correction string of the
 * existing two-attempt loop, so a defective draft never reaches the renderer.
 *
 * Honesty rules (never weaken):
 * - An unparseable reply, a missing verdict, or a transport error makes the
 *   stage `inconclusive`: production CONTINUES (the author already produced
 *   a structurally valid spec) and the summary says the review was
 *   inconclusive — it never claims a verification that did not run.
 * - Only an explicit `ok: false` with at least one issue blocks rendering,
 *   bounded by the same 2-attempt loop as QC findings.
 * - Existing test doubles return a DocumentSpec-shaped JSON for every call;
 *   that parses without an `ok` field → `inconclusive` → render proceeds,
 *   which keeps prior suites honest without special-casing them here.
 *
 * Dependency direction mirrors `authoring.ts`: provider layer only — never
 * handlers, engine or planner.
 */

import { callModel, extractJsonObject, type ModelReply } from "../provider";
import { PLANNER_TIMEOUT_MS } from "../providerManager";
import { callTimeoutMs } from "../executionBudget";
import type { MarkingTransport } from "../../ai-marking";
import type { DocumentSpec } from "./authoring";
import type { SourceMaterial } from "../sourceMaterial";

/** The instruction facts the reviewer needs alongside the spec itself. */
export interface VerifyRequest {
  title: string;
  brief: string;
  documentType?: string | undefined;
  audience?: string | undefined;
  language?: string | undefined;
  format: string;
}

export interface VerifyOptions {
  env: NodeJS.ProcessEnv;
  preferred?: { provider?: string | null; model?: string | null } | null;
  transport?: MarkingTransport | undefined;
  material?: SourceMaterial | undefined;
  flavor?: string | undefined;
  /** Cycle 11: clamp this call to the safe remaining turn budget. */
  deadlineAt?: number | undefined;
}

export type VerificationOutcome =
  | { status: "ok"; note: string }
  | { status: "inconclusive"; note: string }
  | { status: "issues"; issues: string[]; sections?: number[]; note: string };

/** Spec payloads are capped: the reviewer sees structure + all content, not megabytes. */
const MAX_SPEC_CHARS = 20_000;

const SYSTEM = `You are the senior content reviewer in a document-production pipeline. You receive the original request and the drafted document as JSON. Review it the way an examiner reviews a paper before it is printed.

Check, in order:
1. Mathematics and data: recompute EVERY calculation, fraction, percentage, formula result and answer key you can verify. A wrong result is an issue.
2. Answer keys and solutions: each key must match the exercise it answers; MCQ keys must match the stated option.
3. Pedagogy: statements clear and unambiguous, data sufficient to solve each exercise, difficulty progressing, no exercise whose figure or wording gives the answer away.
4. Coherence: grade level, subject, program/language of the request respected (e.g. Mathematics in English, Mathématiques in French); requested sections present.

Reply with ONLY a JSON object, no prose, no markdown fences:
{"ok": true} when nothing worth fixing was found, or
{"ok": false, "issues": [{"section": 3, "problem": "short actionable finding"}, {"section": 0, "problem": "document-wide finding"}]}
"section" is the 1-based number of the draft's sections array (cite the EXACT section that must be rewritten; use 0 only for findings that span the whole document). The correction pass rewrites ONLY the sections you cite, so a wrong number rewrites the wrong content — double-check it against the section headings.
Write each problem in the language of the document. Never invent findings to appear diligent; if the content is sound, return ok:true. If you cannot verify something, leave it out of the issues rather than guessing.`;

function buildUserPrompt(request: VerifyRequest, spec: DocumentSpec): string {
  const original = [
    `Title: ${request.title}`,
    request.documentType ? `Document type: ${request.documentType}` : null,
    request.audience ? `Audience: ${request.audience}` : null,
    request.language ? `Language: ${request.language}` : null,
    `Format: ${request.format.toUpperCase()}`,
    `Request: ${request.brief}`,
  ]
    .filter(Boolean)
    .join("\n");
  const json = JSON.stringify(spec, null, 1);
  const specBlock =
    json.length > MAX_SPEC_CHARS
      ? `${json.slice(0, MAX_SPEC_CHARS)}\n… (spec truncated for review; the structure and most content are above)`
      : json;
  const sectionList = spec.sections.map((s, i) => `${i + 1}. ${s.heading}`).join("\n");
  return `${original}\n\nSections (cite these numbers):\n${sectionList}\n\nDrafted document JSON:\n${specBlock}`;
}

/**
 * Review a drafted spec. Never throws for model-side problems: production
 * continues with an honest `inconclusive` outcome instead.
 */
export async function runDocumentVerification(
  spec: DocumentSpec,
  request: VerifyRequest,
  options: VerifyOptions,
): Promise<VerificationOutcome> {
  let reply: ModelReply;
  try {
    reply = await callModel(
      { system: SYSTEM, user: buildUserPrompt(request, spec) },
      {
        env: options.env,
        preferred: options.preferred,
        transport: options.transport,
        maxChars: 40_000,
        purpose: "planner",
        ...(options.deadlineAt
          ? {
              timeoutMs: callTimeoutMs(PLANNER_TIMEOUT_MS, options.deadlineAt),
              deadlineAt: options.deadlineAt,
            }
          : {}),
        // Same declaration the author call used: the brief travels under the
        // planner's flag; material only when it exists and was declared.
        containsStudentData: Boolean(options.material?.containsStudentData),
        ...(options.material?.images.length
          ? { images: options.material.images.slice(0, 4).map((i) => i.dataUri) }
          : {}),
      },
    );
  } catch {
    return {
      status: "inconclusive",
      note: "content review inconclusive (reviewer call failed; production continued)",
    };
  }

  let verdict: unknown;
  try {
    verdict = extractJsonObject(reply.text);
  } catch {
    return {
      status: "inconclusive",
      note: "content review inconclusive (reviewer reply was not JSON; production continued)",
    };
  }

  if (verdict && typeof verdict === "object" && !Array.isArray(verdict)) {
    const v = verdict as { ok?: unknown; issues?: unknown };
    if (v.ok === false) {
      // Cycle 11: findings may be objects {section, problem} so the
      // correction pass rewrites ONLY the defective sections. Plain strings
      // (legacy doubles, older prompts) stay valid and simply carry no
      // attribution → the pipeline falls back to the full bounded re-author.
      const issues: string[] = [];
      const sections: number[] = [];
      for (const item of Array.isArray(v.issues) ? v.issues : []) {
        if (typeof item === "string" && item.trim()) {
          issues.push(item.trim());
          continue;
        }
        if (item && typeof item === "object" && !Array.isArray(item)) {
          const o = item as { section?: unknown; problem?: unknown; text?: unknown; finding?: unknown };
          const problem = [o.problem, o.text, o.finding].find(
            (x): x is string => typeof x === "string" && x.trim().length > 0,
          );
          if (!problem) continue;
          const n = typeof o.section === "number" && Number.isInteger(o.section) ? o.section : 0;
          issues.push(n >= 1 ? `Section ${n}: ${problem.trim()}` : problem.trim());
          if (n >= 1 && !sections.includes(n)) sections.push(n);
        }
      }
      if (issues.length > 0) {
        return {
          status: "issues",
          issues: issues.slice(0, 8),
          ...(sections.length ? { sections: sections.sort((a, b) => a - b) } : {}),
          note: `content review found ${issues.length} issue(s)`,
        };
      }
      // ok:false with no usable issue text cannot drive a correction pass.
      return {
        status: "inconclusive",
        note: "content review inconclusive (reviewer returned no usable findings; production continued)",
      };
    }
    if (v.ok === true) {
      return { status: "ok", note: "content review passed" };
    }
  }

  return {
    status: "inconclusive",
    note: "content review inconclusive (no verdict in reviewer reply; production continued)",
  };
}
