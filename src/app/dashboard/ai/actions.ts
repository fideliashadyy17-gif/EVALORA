"use server";

/**
 * The native EVALORA AI Assistant.
 *
 * This action is the browser's only entry into the AI core. It does NOT contain
 * a second implementation of anything: it resolves the signed-in teacher, asks
 * the core to plan the instruction, and lets the shared engine execute the
 * chosen tools with the same services the dashboard uses.
 *
 * Two modes, and the difference is visible to the user:
 *   - `preview` runs read-only/draft tools and returns the result for review;
 *   - `execute` may run a writing tool. A sensitive one still returns
 *     `approval_required` unless an approval already exists.
 */

import { activeOrg, requireSuperAdmin, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import {
  decodeAttachments,
  expandScannedPages,
  AttachmentError,
  type AttachmentErrorKind,
  type AttachmentInput,
} from "@/lib/ai/attachments";
import { CoreModelError } from "@/lib/ai/provider";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { audit } from "@/lib/admin";
import { loadOrganizationContext, renderContextForModel } from "@/lib/ai/context";
import { executeTool, loadAiSettings } from "@/lib/ai/engine";
import { runConversationTurn } from "@/lib/ai/conversationRunner";
import {
  deserialiseConversation,
  serializeConversation,
  type ConversationState,
  type SerializedConversation,
  type TurnAttachmentCard,
} from "@/lib/ai/conversation";
import type { PageFacts } from "@/lib/ai/intent";
import { loadAssistantPageContext, renderPageContextForModel, type AssistantPageContext } from "./pageContext";
import { TOOLS, toolsForPermissions } from "@/lib/ai/tools";
import type { ExecutionOutcome } from "@/lib/ai/engine";
import { ToolError } from "@/lib/ai/types";
import { subjectScopeGate } from "@/lib/ai/subjectScope";
import { decideApprovalForAssistant } from "@/lib/ai/approvals";
import { isCancelled, progressWriter, reconcileStaleExecutions, terminalProgressFor } from "@/lib/ai/progress";
import { deadlineFrom } from "@/lib/ai/executionBudget";

/**
 * What the page already knows, in the shape the deterministic rules read.
 *
 * The rules must not ask for facts the user is already looking at, and must not
 * guess them either: when the page has no class selected, `classId` stays
 * undefined and the rule asks rather than acting on an arbitrary class.
 */
function factsFromPage(page: AssistantPageContext | null): PageFacts | undefined {
  if (!page) return undefined;
  return {
    surface: page.surface,
    classId: page.class?.id ?? null,
    subjectId: page.subject?.id ?? null,
    studentId: page.student?.id ?? null,
    academicYearId: page.academicYear?.id ?? null,
  };
}

/**
 * Why this turn failed, as a category the chat can label. Attachment kinds
 * come from the decoder itself; the other three cover the rest of the
 * pipeline — `provider` (the model could not be reached/configured),
 * `operation` (a tool refused or failed) and `transmission` (the request
 * never reached the server; the client sets that one).
 */
export type AssistantTurnErrorKind = AttachmentErrorKind | "provider" | "operation" | "transmission";

export interface AssistantTurn {
  instruction: string;
  reply: string;
  strategy: "model" | "rules";
  note?: string;
  refusal?: string;
  executed: {
    tool: string;
    title: string;
    ok: boolean;
    summary?: string;
    detail?: string;
    code?: string;
    approvalId?: string;
    links?: { label: string; href: string }[];
    preview?: ExecutionOutcome["preview"];
    warnings?: string[];
    /**
     * A credential issued by this call, shown once. Never persisted to the
     * transcript, the journal or any log — only returned to the caller that
     * caused it.
     */
    issuedToken?: string;
  }[];
  /** Live facts the assistant actually used, so the UI can show its grounding. */
  grounding: {
    classes: number;
    subjects: number;
    questions: number;
    examinations: number;
    modules: string[];
    notes: string[];
  };
  error?: string;
  /** The category behind `error` — drives the labelled chip on the error card. */
  errorKind?: AssistantTurnErrorKind;
  /**
   * Display cards for the files attached to this message (name, size, the
   * server's extraction note, bytes for reopening). The server never sets
   * them: the workspace builds them from the composer snapshot and annotates
   * them from this turn's conversation, so they ride along in the persisted
   * thread and survive a reload. Harness seeds may set them directly.
   */
  attachments?: TurnAttachmentCard[];
  /** Where the assistant understood the teacher to be, when it could resolve it. */
  pageContext?: {
    surface: string;
    summary: string;
    class: { id: string; name: string } | null;
    subject: { id: string; name: string } | null;
    academicYear: { id: string; name: string } | null;
    notes: string[];
  } | null;
  /**
   * The conversation after this turn: transcript, open clarification and
   * conversation language. The client persists it and sends it back with the
   * next instruction, so the assistant remembers what was already said without
   * a schema change.
   */
  conversation: SerializedConversation;
}

/**
 * Extracts a freshly issued credential from a tool result.
 *
 * Only `register_ai_agent` returns one, and only in `data.token`. It is lifted
 * into the turn so the UI can show it once; nothing else reads it.
 */
function readIssuedToken(outcome: ExecutionOutcome): string | undefined {
  if (outcome.tool !== "register_ai_agent" || !outcome.ok) return undefined;
  const token = (outcome.data as Record<string, unknown> | undefined)?.token;
  return typeof token === "string" && token.startsWith("evalora_") ? token : undefined;
}

/** Turns an engine outcome into a sentence the teacher can act on. */
function summariseOutcome(outcome: ExecutionOutcome): string {
  if (outcome.ok) return outcome.summary ?? "Done.";
  if (outcome.code === "approval_required") {
    return (
      `${outcome.detail ?? "This operation needs a human approval."}\n` +
      "An administrator can approve it in Agents & approvals; nothing has changed yet."
    );
  }
  return outcome.detail ?? "The operation failed and nothing was changed.";
}

/**
 * Runs one instruction from the workspace assistant.
 *
 * `mode = "execute"` is required for anything that writes: the composer's
 * default is a preview, so a teacher cannot accidentally publish by talking.
 */
/**
 * Classifies a caught failure for `AssistantTurn.errorKind`. The model
 * planner already falls back to the deterministic router on its own errors,
 * so what reaches the run catch is either a tool's refusal (`operation`) or
 * a model failure that a handler re-threw as `unconfigured` naming the
 * model/credential (`provider`); a raw CoreModelError is provider by
 * definition.
 */
function errorKindOf(err: unknown): "provider" | "operation" {
  if (err instanceof CoreModelError) return "provider";
  if (
    err instanceof ToolError &&
    err.code === "unconfigured" &&
    /model|credential|provider/i.test(err.message)
  ) {
    return "provider";
  }
  return "operation";
}

export async function runAssistant(input: {
  instruction: string;
  mode: "preview" | "execute";
  approvalId?: string;
  /**
   * Stable id for one submission. The composer mints it once per instruction and
   * reuses it on retry, so a double submit or a browser retry returns the first
   * result instead of authoring a second paper.
   */
  requestId?: string;
  /**
   * The workspace path the teacher asked from, so the assistant knows which
   * class, subject or record "this" refers to. A hint about intent only — it
   * grants nothing, and every tool call is still authorized on its own.
   */
  pagePath?: string;
  /**
   * The conversation so far, as the client persisted it: transcript, the open
   * clarification (with the arguments already gathered) and the conversation
   * language. Continuity lives in this state — the server keeps none — so
   * nothing here needs a schema change, and a NEW conversation simply sends no
   * state and therefore can never inherit another conversation's details.
   */
  conversation?: SerializedConversation;
  /**
   * Files attached to this message. Documents are parsed server-side into
   * quoted text context (a PDF never "uploads" past validation without being
   * read), images are sent to the model as real vision parts. Everything is
   * request-scoped: nothing is stored.
   */
  attachments?: AttachmentInput[];
}): Promise<AssistantTurn> {
  const instruction = String(input?.instruction ?? "").trim().slice(0, 4000);
  // The one conversation state this turn reads and advances.
  const state: ConversationState = deserialiseConversation(input.conversation);
  const empty: AssistantTurn = {
    instruction,
    reply: "",
    strategy: "rules",
    executed: [],
    grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: [], notes: [] },
    conversation: serializeConversation(state),
  };

  // Any non-empty message counts ("Hi", "OK", "?"); a file alone counts too —
  // the three-character minimum never meant anything.
  if (!instruction && !input.attachments?.length) {
    return { ...empty, error: "Write an instruction first." };
  }

  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { ...empty, error: "Select a workspace first." };
  if (org.status !== "active" && ctx.profile.platform_role !== "super_admin") {
    return { ...empty, error: "This organization is not active." };
  }

  // The assistant itself is a permission, not a free feature.
  if (!(await canOperate(ctx, org.id, "ai.use"))) {
    return { ...empty, error: "You do not have the \"ai.use\" permission. An administrator can grant it in Role & Access Management." };
  }

  const supabase = await createClient();
  const admin = createAdminClient();

  const settings = await loadAiSettings(admin, org.id);
  if (!settings.enabled || !settings.nativeAssistantEnabled) {
    return { ...empty, error: "The AI assistant is disabled for this organization." };
  }

  // ── Attachments: validate and process server-side, honestly ─────────
  // A PDF that is empty or a 40 MB video is refused here with a clear
  // message — never silently ignored, never "uploaded" without being read.
  let attachments: Awaited<ReturnType<typeof decodeAttachments>> = [];
  if (input.attachments?.length) {
    try {
      attachments = expandScannedPages(await decodeAttachments(input.attachments));
    } catch (err) {
      const message =
        err instanceof AttachmentError ? err.message : "The attached file could not be processed.";
      return {
        ...empty,
        error: message,
        errorKind: err instanceof AttachmentError ? err.kind : "corrupt",
      };
    }
  }

  // ── Grounding: read the live structures, never a static description ──
  const context = await loadOrganizationContext(supabase, ctx, org.id);

  // ── Where the teacher is standing ───────────────────────────────────
  // "Make this harder" and "import these" have no meaning without it. Only the
  // path is taken from the client; every entity is resolved server-side inside
  // this organization, so a hand-edited path cannot point the assistant at
  // another school's class.
  const pagePath =
    typeof input.pagePath === "string" && input.pagePath.startsWith("/dashboard/")
      ? input.pagePath.slice(0, 300)
      : "/dashboard/ai";
  let pageContext: AssistantPageContext | null = null;
  let pageContextText = "";
  try {
    pageContext = await loadAssistantPageContext(admin, org.id, {
      path: pagePath,
      permissions: {
        canUseAssistant: true,
        mayWrite: await canOperate(ctx, org.id, "questions.create"),
      },
    });
    pageContextText = renderPageContextForModel(pageContext);
  } catch {
    // A context that cannot be resolved is stated, not silently dropped: the
    // assistant then asks which class rather than assuming "this page".
    pageContextText =
      "The page context could not be read, so ask the teacher which class, subject or record they mean before acting on one.";
  }
  const grounding = {
    classes: context.classes.length,
    subjects: context.subjects.length,
    questions: context.counts.questions,
    examinations: context.counts.exams,
    modules: context.modules.filter((m) => m.enabled).map((m) => m.key),
    notes: context.notes,
  };

  const hasPermission = (permission: string) => canOperate(ctx, org.id, permission);
  const actor = {
    kind: "human" as const,
    userId: ctx.user.id,
    userEmail: ctx.user.email,
  };
  const requestId = typeof input?.requestId === "string" && /^[0-9a-f-]{36}$/i.test(input.requestId)
    ? input.requestId
    : crypto.randomUUID();
  const scope = { surface: "native" as const, organizationId: org.id, requestId };
  // Real execution progress for this submission: written only at actual
  // execution points (planner, steps, document pipeline), polled by the
  // composer while this turn runs. Never simulated.
  const emit = progressWriter(admin, { id: requestId, organizationId: org.id, userId: ctx.user.id });
  // Cycle 11: one hard deadline for the WHOLE server function lifetime
  // (matches `maxDuration` on this route) - set before planning, so every
  // stage budgets against the same clock. Also self-heals rows a previous
  // function kill could not finalise.
  const deadlineAt = deadlineFrom(Date.now());
  await reconcileStaleExecutions(admin);

  // ── Execute the instruction ─────────────────────────────────────────
  let executed: AssistantTurn["executed"] = [];
  // The conversation after this turn. Set by the conversation run below (or by
  // the signing flow), returned to the client, which persists it.
  let advanced: ConversationState | null = null;
  let reply = "";
  let strategy: AssistantTurn["strategy"] = "rules";
  let note: string | undefined;
  let refusal: string | undefined;

  try {
    // One conversation turn. The transcript and the open clarification reach
    // the planner (its <conversation> / <pending> blocks), the conversation
    // language directs the reply, and `execute` is true only for "Run for
    // real": a preview runs read-only steps on real data and DESCRIBES writing
    // steps instead of running them (enforced by the engine, not by this text).
    await emit({ stage: "starting", detail: "Request received" });
    const turn = await runConversationTurn(
      state,
      instruction,
      {
        admin,
        supabase,
        actor,
        scope,
        settings,
        hasPermission,
        onProgress: emit,
        isCancelled: () => isCancelled(admin, requestId),
        subjectScope: subjectScopeGate(admin, org.id, ctx.user.id),
        deadlineAt,
        context: [renderContextForModel(context, 3000), pageContextText].join("\n\n"),
        facts: factsFromPage(pageContext),
        // The school's real catalogue, so a short answer like "CE2" resolves to
        // the class the organization actually has — never an invented one.
        catalog: { classes: context.classes, subjects: context.subjects },
        // Declared by the page context, which is the only place that knows
        // whether a real student's name reached the prompt.
        containsStudentData: pageContext?.containsStudentData,
        execute: input.mode === "execute",
        approvalId: input.approvalId,
        // Processed attachments: document text becomes quoted context (rule
        // 14) and images become real vision parts in the model request.
        attachments,
      },
    );
    const plan = turn.run;
    advanced = turn.state;
    strategy = plan.plan.strategy;
    note = plan.plan.note;
    refusal = plan.plan.refusal;
    const planned = plan.plan.steps;
    if (!planned.length && refusal) {
      reply = refusal;
    } else {
      executed = plan.outcomes.map((outcome) => ({
        tool: outcome.tool,
        title: TOOLS.find((t) => t.name === outcome.tool)?.title ?? outcome.tool,
        ok: outcome.ok,
        summary: outcome.summary,
        detail: outcome.detail,
        code: outcome.code,
        approvalId: outcome.approvalId,
        links: outcome.links,
        preview: outcome.preview,
        warnings: outcome.warnings,
        issuedToken: readIssuedToken(outcome),
      }));
      const lines: string[] = [];
      if (input.mode === "preview") {
        const readOnly = planned.every((step) => !TOOLS.find((t) => t.name === step.tool)?.risk.writes);
        if (!readOnly) {
          lines.push(
            "This instruction would change data, so it was not run in preview. Press “Run for real” to execute it.",
          );
        }
        // Steps the preview did not run are covered by the line above; their
        // per-step cards carry the detail.
        lines.push(
          ...executed
            .filter((e) => e.code !== "not_executed")
            .map((e) => (e.ok ? e.summary ?? "" : e.detail ?? ""))
            .filter(Boolean),
        );
      } else {
        lines.push(...executed.map((e) => (e.ok ? e.summary ?? "" : e.detail ?? "")).filter(Boolean));
        if (executed.some((e) => e.code === "approval_required")) {
          lines.push("Nothing was changed: the operation is waiting for a human approval.");
        }
        // Cycle 5: the concise final summary of what actually ran (multi-step
        // runs only; a preview ran nothing and the approval notice already
        // says exactly what happened — no summary is repeated).
        if (plan.summary && !executed.some((e) => e.code === "approval_required")) lines.push(plan.summary);
      }
      reply = lines.filter(Boolean).join("\n\n") || "Done.";
    }

  } catch (error) {
    // A ToolError's detail is its way forward ("Which one? « A » (draft);
    // « B » (draft)") — dropping it would leave a refusal with no next step.
    const message =
      error instanceof ToolError
        ? [error.message, error.detail].filter(Boolean).join(" ")
        : error instanceof Error
          ? error.message
          : "The assistant could not complete that request.";
    await emit({ stage: "failed", detail: message, status: "failed" });
    return { ...empty, grounding, error: message, errorKind: errorKindOf(error) };
  }

  // The transcript remembers exactly what the user was shown, and the state
  // travels back to the client, which persists it for the next instruction.
  const finalState = advanced ?? state;
  if (advanced && advanced.turns.length) {
    advanced.turns[advanced.turns.length - 1] = {
      role: "assistant",
      text: reply || "The assistant had nothing to add.",
    };
  }

  // The workspace audit log records that the assistant acted, separately from
  // the AI journal (which records each tool call).
  if (executed.some((e) => e.ok)) {
    try {
      await audit(ctx, "ai.assistant.execute", "ai_assistant", org.id, org.id, {
        tools: executed.map((e) => e.tool),
        strategy,
      });
    } catch {
      /* the tool call is already journaled in ai_executions */
    }
  }

  // Terminal progress state for this submission (cycle 10, truthful): only
  // real successes count as completed — a failed operation ends the row as
  // `failed` with its own detail, never as a success. A user-initiated stop
  // keeps its `cancelled` status rather than being marked "complete".
  if (await isCancelled(admin, requestId)) {
    await emit({ stage: "failed", detail: "Stopped by the user.", status: "cancelled" });
  } else {
    await emit(terminalProgressFor(executed));
  }

  return {
    instruction,
    reply: reply || "The assistant had nothing to add.",
    strategy,
    note,
    refusal,
    executed,
    grounding,
    conversation: serializeConversation(finalState),
    pageContext: pageContext
      ? {
          surface: pageContext.surface,
          summary: pageContext.summary,
          class: pageContext.class ? { id: pageContext.class.id, name: pageContext.class.name } : null,
          subject: pageContext.subject,
          academicYear: pageContext.academicYear,
          notes: pageContext.notes,
        }
      : null,
  };
}

/** Executes one specific tool, used by the confirmation UI for an approval. */
export async function runAssistantTool(input: {
  tool: string;
  args: Record<string, unknown>;
  approvalId?: string;
}): Promise<{ ok: boolean; summary?: string; detail?: string; code?: string; links?: { label: string; href: string }[] }> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { ok: false, detail: "Select a workspace first." };
  if (!(await canOperate(ctx, org.id, "ai.use"))) {
    return { ok: false, detail: "You do not have the \"ai.use\" permission." };
  }
  const supabase = await createClient();
  const admin = createAdminClient();
  const deadlineAt = deadlineFrom(Date.now());
  const outcome = await executeTool(
    {
      tool: input.tool,
      args: input.args ?? {},
      actor: { kind: "human", userId: ctx.user.id, userEmail: ctx.user.email },
      scope: { surface: "native", organizationId: org.id, requestId: crypto.randomUUID() },
      approvalId: input.approvalId,
    },
    {
      hasPermission: (permission) => canOperate(ctx, org.id, permission),
      hasPermissionFor: (permission) => canOperate(ctx, org.id, permission),
      // The native assistant runs on the service-role client too, so the database
      // policies do not apply to it either. Same resolver the agent routes use —
      // one rule for the dashboard, the API and MCP.
      subjectScope: subjectScopeGate(admin, org.id, ctx.user.id),
      deadlineAt,
      admin,
      supabase,
      modelTransport: undefined,
      publicBaseUrl: process.env.NEXT_PUBLIC_APP_URL ?? undefined,
    },
  );
  return {
    ok: outcome.ok,
    summary: outcome.summary,
    detail: outcome.detail,
    code: outcome.code,
    links: outcome.links,
  };
}

/** The capability list the composer shows, computed from this teacher's rights. */
export async function assistantCapabilities() {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { tools: [] as { name: string; title: string; risk: string }[] };
  const checks = new Map<string, boolean>();
  for (const tool of TOOLS.filter((t) => (t.risk.context ?? "org") === "org")) {
    if (!checks.has(tool.risk.permission)) {
      checks.set(tool.risk.permission, await canOperate(ctx, org.id, tool.risk.permission));
    }
  }
  return {
    tools: toolsForPermissions((permission) => checks.get(permission) === true).map((tool) => ({
      name: tool.name,
      title: tool.title,
      risk: tool.risk.risk,
    })),
  };
}

/**
 * Runs one instruction from the SaaS Super Admin assistant.
 *
 * This is a SEPARATE server action on purpose. The identity is re-verified
 * server-side (requireSuperAdmin), the scope carries `context: "saas"`, and
 * the engine's context partition refuses any organization tool — so neither a
 * hand-edited parameter nor a replayed organization request can reach platform
 * operations, and platform answers can never leak into an organization
 * conversation (their states are separate too).
 *
 * Reads run directly; the platform WRITE tool (suspend/reinstate an institution)
 * is sensitive and always lands in the human approval queue before anything
 * changes. Like the workspace assistant, an approval completes exactly one
 * execution (`approvalId`).
 */
export async function runSaaSAssistant(input: {
  instruction: string;
  mode: "preview" | "execute";
  approvalId?: string;
  requestId?: string;
  conversation?: SerializedConversation;
  attachments?: AttachmentInput[];
}): Promise<AssistantTurn> {
  const instruction = String(input?.instruction ?? "").trim().slice(0, 4000);
  const state: ConversationState = deserialiseConversation(input.conversation);
  const empty: AssistantTurn = {
    instruction,
    reply: "",
    strategy: "rules",
    executed: [],
    grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: ["saas"], notes: ["SaaS Super Admin console"] },
    conversation: serializeConversation(state),
  };
  // Any non-empty message counts ("Hi", "OK", "?"); a file alone counts too —
  // the three-character minimum never meant anything.
  if (!instruction && !input.attachments?.length) {
    return { ...empty, error: "Write an instruction first." };
  }

  // Server-side identity check FIRST — before anything platform-scoped runs.
  // This is a real rejection with an honest error turn (not a redirect, not a
  // UI-only guard): parameter tampering or a replayed request cannot pass it.
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") {
    return {
      ...empty,
      error:
        "The SaaS operations assistant is available only to platform super admins. Your request was not executed.",
    };
  }

  const admin = createAdminClient();
  const supabase = await createClient();
  const { data: platformOrg } = await admin
    .from("organizations")
    .select("id, name")
    .eq("slug", "evalora-platform")
    .maybeSingle();
  if (!platformOrg) {
    return { ...empty, error: "The platform organization was not found." };
  }

  let attachments: Awaited<ReturnType<typeof decodeAttachments>> = [];
  if (input.attachments?.length) {
    try {
      attachments = expandScannedPages(await decodeAttachments(input.attachments));
    } catch (err) {
      const message =
        err instanceof AttachmentError ? err.message : "The attached file could not be processed.";
      return {
        ...empty,
        error: message,
        errorKind: err instanceof AttachmentError ? err.kind : "corrupt",
      };
    }
  }

  const settings = await loadAiSettings(admin, platformOrg.id);
  const requestId =
    typeof input?.requestId === "string" && /^[0-9a-f-]{36}$/i.test(input.requestId)
      ? input.requestId
      : crypto.randomUUID();
  const actor = {
    kind: "human" as const,
    userId: ctx.user.id,
    userEmail: ctx.user.email,
    isPlatformSuperAdmin: true as const,
  };
  const scope = {
    surface: "native" as const,
    organizationId: platformOrg.id,
    context: "saas" as const,
    requestId,
  };
  const hasPermission = (permission: string) =>
    Promise.resolve(permission === "platform.view" || permission === "platform.manage");
  // Real execution progress for this submission (same engine, SaaS context):
  // written only at actual execution points, polled by the composer.
  const emit = progressWriter(admin, { id: requestId, organizationId: platformOrg.id, userId: ctx.user.id });
  // Cycle 11: same whole-turn deadline and self-healing as the org assistant.
  const deadlineAt = deadlineFrom(Date.now());
  await reconcileStaleExecutions(admin);

  let executed: AssistantTurn["executed"] = [];
  let reply = "";
  let strategy: AssistantTurn["strategy"] = "rules";
  let advanced: ConversationState | null = null;
  let failure: { message: string; kind: "provider" | "operation" } | null = null;

  try {
    await emit({ stage: "starting", detail: "Request received" });
    const turn = await runConversationTurn(
      state,
      instruction,
      {
        admin,
        supabase,
        actor,
        scope,
        settings,
        hasPermission,
        onProgress: emit,
        isCancelled: () => isCancelled(admin, requestId),
        subjectScope: subjectScopeGate(admin, platformOrg.id, ctx.user.id),
        deadlineAt,
        context:
          "You are in the SaaS Super Admin console of Evalora. You help with platform operations: registered institutions, subscriptions, plans, global usage, statistics and operational issues. Every fact must come from the platform tools\u2019 results, never from guesses. This console never touches organization content (classes, questions, examinations): those are the organization workspace\u2019s business.",
        catalog: { classes: [], subjects: [] },
        // Declared, never left to the provider manager's default: an
        // undeclared request is treated as carrying student data, and Arena AI
        // is then refused unless an operator has attested it for student data
        // (AI_CORE_ARENA_STUDENT_DATA). Observed live in run 50339598233: zero
        // model calls from this console, every turn answered by the
        // deterministic router. This prompt carries no student record: the
        // context above is static, the catalog is empty, there is no page
        // context, and the transcript's assistant side holds only tool
        // summaries (counts, institution names and statuses — see
        // composeTranscriptReply), never a platform tool's rows. What the super
        // admin types or attaches is their own message, exactly as in the
        // organization assistant, which declares the flag from its page context.
        containsStudentData: false,
        execute: input.mode === "execute",
        approvalId: input.approvalId,
        attachments,
      },
    );
    const plan = turn.run;
    advanced = turn.state;
    strategy = plan.plan.strategy;
    if (!plan.plan.steps.length && plan.plan.refusal) {
      reply = plan.plan.refusal;
    } else {
      executed = plan.outcomes.map((outcome) => ({
        tool: outcome.tool,
        title: TOOLS.find((t) => t.name === outcome.tool)?.title ?? outcome.tool,
        ok: outcome.ok,
        summary: outcome.summary,
        detail: outcome.detail,
        code: outcome.code,
        approvalId: outcome.approvalId,
        links: outcome.links,
        preview: outcome.preview,
        warnings: outcome.warnings,
      }));
      const lines = executed.map((e) => (e.ok ? e.summary ?? "" : e.detail ?? "")).filter(Boolean);
      if (input.mode !== "preview" && plan.summary) lines.push(plan.summary);
      reply = lines.join("\n\n") || "Done.";
    }
  } catch (err) {
    // A failed platform run is an ERROR, not a chatty reply: same honest
    // bubble and labelled chip as the organization surface.
    failure = {
      message: err instanceof Error ? err.message : "Something went wrong.",
      kind: errorKindOf(err),
    };
    await emit({ stage: "failed", detail: failure.message, status: "failed" });
  }

  if (!failure) {
    // Same truthful terminal state as the organization assistant: a failed
    // operation is reported as failed, never as "completed"; a user stop stays
    // `cancelled`.
    if (await isCancelled(admin, requestId)) {
      await emit({ stage: "failed", detail: "Stopped by the user.", status: "cancelled" });
    } else {
      await emit(terminalProgressFor(executed));
    }
  }

  return {
    instruction,
    reply: failure ? "" : reply || "Nothing to report.",
    ...(failure ? { error: failure.message, errorKind: failure.kind } : {}),
    strategy,
    executed,
    grounding: { classes: 0, subjects: 0, questions: 0, examinations: 0, modules: ["saas"], notes: ["SaaS Super Admin console"] },
    conversation: serializeConversation(advanced ?? state),
  };
}

/* ── Chat approvals: the "Approve and run for real" button ─────────────── */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Approve a pending sensitive operation FROM THE CHAT, then let the caller
 * re-run it with the approval id (the engine's claim step consumes it).
 *
 * Authority is checked here, before anything is written: the same
 * `ai.manage_agents` permission the Agents & approvals page requires. The
 * decision itself is the shared pending→approved transition with the same
 * audit event as that page — one Approver, three entrances.
 */
export async function approveAssistantAction(
  approvalId: string,
): Promise<{ ok: boolean; message?: string }> {
  if (!UUID_RE.test(String(approvalId ?? ""))) {
    return { ok: false, message: "That approval id is not valid." };
  }
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { ok: false, message: "Select a workspace first." };
  if (!(await canOperate(ctx, org.id, "ai.manage_agents"))) {
    return {
      ok: false,
      message:
        "You do not have permission to approve this operation. An administrator can approve it in Agents & approvals — nothing was executed.",
    };
  }
  const admin = createAdminClient();
  return decideApprovalForAssistant(admin, {
    approvalId,
    organizationId: org.id,
    decidedBy: ctx.user.id,
    note: "Approved from the assistant chat.",
    audit: async (tool) => {
      await audit(ctx, "ai.approval.approved", "ai_approval", approvalId, org.id, {
        tool,
        via: "assistant_chat",
      });
    },
  });
}

/**
 * The SaaS console twin: platform scope only (`super_admin` + the
 * `evalora-platform` organization), same decision, same audit event.
 * A refusal is a returned message, never a redirect — the chat must stay on
 * the thread and show what happened.
 */
export async function approveSaaSAssistantAction(
  approvalId: string,
): Promise<{ ok: boolean; message?: string }> {
  if (!UUID_RE.test(String(approvalId ?? ""))) {
    return { ok: false, message: "That approval id is not valid." };
  }
  const ctx = await requireUser();
  if (ctx.profile.platform_role !== "super_admin") {
    return {
      ok: false,
      message: "Only a platform super admin can approve platform operations — nothing was executed.",
    };
  }
  const admin = createAdminClient();
  const { data: platformOrg } = await admin
    .from("organizations")
    .select("id")
    .eq("slug", "evalora-platform")
    .maybeSingle();
  if (!platformOrg) return { ok: false, message: "The platform organization was not found." };
  return decideApprovalForAssistant(admin, {
    approvalId,
    organizationId: platformOrg.id,
    decidedBy: ctx.user.id,
    note: "Approved from the assistant chat.",
    audit: async (tool) => {
      await audit(ctx, "ai.approval.approved", "ai_approval", approvalId, platformOrg.id, {
        tool,
        via: "assistant_chat",
      });
    },
  });
}
