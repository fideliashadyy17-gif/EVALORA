import { connectionLostAnchor, isConnectionLost, pauseForConnectionLost, resumeConnectionPause } from "@/lib/connectionLost";
import { attemptRows, loadAttemptContext } from "@/lib/exam";
import { submissionWindow } from "@/lib/examDeadline";
import { authoritativeAttemptDeadline } from "@/lib/examSecurity";
import { hasConnectionPause, isManuallyPaused, manualPauseMs, pauseNoticeKind, parsePauseReasons } from "@/lib/examPause";
import { applyDeadlineSubmission } from "@/lib/examSubmission";
import { answerReveal, publicQuestion, releasedFeedback } from "@/lib/live";
import { buildExamResult } from "@/lib/examResults";
import { parseFormulaSheet } from "@/lib/examFormulas";
import { parseLockdownSettings } from "@/lib/lockdown";
import { loadPublishedHints } from "@/lib/examHintsServer";
import { getEntitlement } from "@/lib/entitlements";
import { examExperienceFromLimits } from "@/lib/examExperience";
import { detectExamLanguage } from "@/lib/examLanguage";
import { parseExamPaperTemplate, parsePaperSections, resolveExamPaperHeader } from "@/lib/examPaper";
import { createAdminClient } from "@/lib/supabase/server";
import { resolveExamCalculator } from "@/lib/calculatorPolicy";
import { resolveAssessmentConfig } from "@/lib/assessmentConfig";
import { resolveOrganizationIdentity } from "@/lib/orgIdentity";
import { integrityPolicyWithConfiguredDefaults, resolveProctoringConfig } from "@/lib/proctoringConfig";
import { passMarkFrom } from "@/lib/examFeedback";
import { NextResponse } from "next/server";

const STATE_STATIC_CACHE_TTL_MS = 30_000;
const STATE_STATIC_CACHE_MAX = 64;

interface StaticExamStateMeta {
  entitlement: Awaited<ReturnType<typeof getEntitlement>> | null;
  hintsByQuestion: Map<string, { level: number; text: string; doc: unknown | null }[]>;
  orgRow: { name?: string | null; logo_url?: string | null } | null;
  quizRow: { settings?: Record<string, unknown> | null } | null;
  tplRow: unknown;
}

const stateStaticCache = new Map<string, { value: StaticExamStateMeta; expiresAt: number }>();
const stateStaticInflight = new Map<string, Promise<StaticExamStateMeta>>();

function serviceRoleScope(admin: unknown): string | null {
  if (!admin || typeof admin !== "object") return null;
  const url = (admin as { supabaseUrl?: unknown }).supabaseUrl;
  const key = (admin as { supabaseKey?: unknown }).supabaseKey;
  const serviceKey = typeof process !== "undefined" ? process.env?.SUPABASE_SERVICE_ROLE_KEY : undefined;
  return typeof url === "string" && url.length > 0 && serviceKey && key === serviceKey ? url : null;
}

async function loadStaticExamStateMeta(
  admin: ReturnType<typeof createAdminClient>,
  exam: { id: string; organization_id: string; quiz_id: string | null },
  settings: Record<string, unknown>,
  questionIds: string[],
): Promise<StaticExamStateMeta> {
  const loader = async (): Promise<StaticExamStateMeta> => {
    const templateId = typeof settings.exam_paper_template_id === "string" && settings.exam_paper_template_id
      ? settings.exam_paper_template_id
      : null;
    const safeQuery = async <T,>(fn: () => PromiseLike<{ data?: T | null }>): Promise<{ data: T | null }> => {
      try {
        const res = await fn();
        return { data: (res?.data ?? null) as T | null };
      } catch {
        return { data: null };
      }
    };
    const [entitlement, hintsByQuestion, orgRes, quizRes, tplRes] = await Promise.all([
      getEntitlement(admin, exam.organization_id).catch(() => null),
      loadPublishedHints(admin, { id: exam.id, organization_id: exam.organization_id }, questionIds).catch(
        () => new Map<string, { level: number; text: string; doc: unknown | null }[]>(),
      ),
      safeQuery<{ name?: string | null; logo_url?: string | null }>(() =>
        admin.from("organizations").select("name, logo_url").eq("id", exam.organization_id).maybeSingle(),
      ),
      exam.quiz_id
        ? safeQuery<{ settings?: Record<string, unknown> | null }>(() =>
            admin.from("quizzes").select("settings").eq("id", exam.quiz_id).maybeSingle(),
          )
        : Promise.resolve({ data: null }),
      templateId
        ? safeQuery<unknown>(() =>
            admin
              .from("exam_paper_templates")
              .select("*")
              .eq("id", templateId)
              .eq("organization_id", exam.organization_id)
              .maybeSingle(),
          )
        : Promise.resolve({ data: null }),
    ]);
    return {
      entitlement,
      hintsByQuestion,
      orgRow: (orgRes?.data as StaticExamStateMeta["orgRow"]) ?? null,
      quizRow: (quizRes?.data as StaticExamStateMeta["quizRow"]) ?? null,
      tplRow: tplRes?.data ?? null,
    };
  };

  const scope = serviceRoleScope(admin);
  if (!scope) return loader();
  const templateKey = typeof settings.exam_paper_template_id === "string" ? settings.exam_paper_template_id : "";
  const cacheKey = `${scope}::${exam.id}::${exam.organization_id}::${exam.quiz_id ?? ""}::${templateKey}`;
  const cached = stateStaticCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) return cached.value;

  const existing = stateStaticInflight.get(cacheKey);
  if (existing) return existing;

  const promise = loader()
    .then((value) => {
      if (stateStaticCache.size >= STATE_STATIC_CACHE_MAX && !stateStaticCache.has(cacheKey)) {
        const oldest = stateStaticCache.keys().next().value;
        if (oldest !== undefined) stateStaticCache.delete(oldest);
      }
      stateStaticCache.set(cacheKey, { value, expiresAt: Date.now() + STATE_STATIC_CACHE_TTL_MS });
      return value;
    })
    .finally(() => {
      stateStaticInflight.delete(cacheKey);
    });
  stateStaticInflight.set(cacheKey, promise);
  return promise;
}

/**
 * Full candidate view of an attempt (answers restored for recovery).
 *
 * Reading the paper also performs the one legitimate automatic closure: when the
 * server clock has passed the official deadline (plus the clock margin), the
 * attempt is closed as `auto_submitted` at the deadline instant and the response
 * reports it. That decision is made only by `submissionWindow`/
 * `applyDeadlineSubmission` — never by a timer, an incident or a browser event —
 * and it can only ever happen *after* the deadline, never before it.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const attemptId = searchParams.get("attempt_id");
  // Prefer the header so the current client does not put attempt tokens in
  // URLs, logs or browser history. The query parameter remains supported for
  // already-deployed clients until a coordinated deprecation is possible.
  const authorization = request.headers.get("authorization");
  const token = authorization === null
    ? searchParams.get("token")
    : /^Bearer\s+([^\s]+)$/i.exec(authorization)?.[1] ?? null;
  const headers = { "Cache-Control": "private, no-store" };
  if (!attemptId || !token) return NextResponse.json({ error: "Missing credentials." }, { status: 400, headers });

  const admin = createAdminClient();
  const ctx = await loadAttemptContext(admin, attemptId, token);
  if (!ctx) return NextResponse.json({ error: "Attempt not found." }, { status: 404, headers });
  const { attempt, exam, candidate } = ctx;
  if (!exam || !candidate) return NextResponse.json({ error: "Examination data is unavailable." }, { status: 500, headers });
  if (exam.deleted_at || (exam.settings as Record<string, unknown> | null)?.archived)
    return NextResponse.json({ error: "This examination has been archived or removed and is no longer accessible." }, { status: 410, headers });
  const settings = (exam.settings ?? {}) as Record<string, unknown>;
  const nowMs = Date.now();
  // An open organizer pause freezes the countdown: the paused duration joins
  // the deadline exactly like an extension, and on resume the database folds
  // it into extension_minutes with no discontinuity (src/lib/examPause.ts).
  let pausedNow = isManuallyPaused(attempt);
  let window = submissionWindow(exam, attempt, nowMs, attempt.extension_minutes, manualPauseMs(attempt, nowMs), attempt.security_deadline_at);

  // ── Returning-candidate recovery (CONNECTION_LOST, migration 0099) ─────
  // Reaching this route with a valid attempt token IS the server-confirmed
  // proof the candidate is back. Two cases, one rule — their remaining time
  // continues from the moment of disconnection and the paper is never closed
  // on the strength of a silent device:
  //   1. a connection pause is already open (a sweep noticed the outage):
  //      clear it; the RPC folds the paused window into extension_minutes;
  //   2. no pause is open but the window shows reached AND the presence
  //      record proves the device was silent (the candidate was disconnected
  //      across the deadline): pause anchored at the last confirmed heartbeat
  //      and immediately resume — the credited outage reopens the window.
  // An organizer pause is never touched here: reasons are independent and a
  // reconnection can only ever clear 'connection'.
  if (attempt.status === "in_progress" && (hasConnectionPause(attempt) || (window.reached && !pausedNow))) {
    const { data: presenceRow } = await admin
      .from("exam_presence")
      .select("last_seen_at")
      .eq("attempt_id", attempt.id)
      .maybeSingle();
    const lastSeen = (presenceRow as { last_seen_at?: string | null } | null)?.last_seen_at ?? null;
    let recovered = false;
    if (hasConnectionPause(attempt)) {
      const resumed = await resumeConnectionPause(admin, attempt, exam.organization_id);
      if (resumed) {
        attempt.pause_reasons = resumed.reasons;
        attempt.paused_at = null;
        if (resumed.extension_minutes !== null) {
          if (Number(resumed.extension_minutes) !== Number(attempt.extension_minutes ?? 0)) attempt.security_deadline_at = null;
          attempt.extension_minutes = resumed.extension_minutes;
        }
        recovered = true;
      }
    } else if (isConnectionLost(attempt, lastSeen, nowMs)) {
      const anchor = connectionLostAnchor(attempt, lastSeen, nowMs);
      const paused = anchor ? await pauseForConnectionLost(admin, attempt, exam.organization_id, anchor.anchorIso) : null;
      if (paused) {
        attempt.pause_reasons = paused.reasons;
        attempt.paused_at = paused.paused_at ?? anchor?.anchorIso ?? null;
        const resumed = await resumeConnectionPause(admin, attempt, exam.organization_id);
        if (resumed) {
          attempt.pause_reasons = resumed.reasons;
          attempt.paused_at = null;
          if (resumed.extension_minutes !== null) {
            if (Number(resumed.extension_minutes) !== Number(attempt.extension_minutes ?? 0)) attempt.security_deadline_at = null;
            attempt.extension_minutes = resumed.extension_minutes;
          }
          recovered = true;
        }
      }
    }
    if (recovered) {
      const refreshed = await admin.from("exam_attempts").select("*").eq("id", attempt.id).maybeSingle();
      if (refreshed.data) Object.assign(attempt, refreshed.data);
      pausedNow = isManuallyPaused(attempt);
      window = submissionWindow(exam, attempt, Date.now(), attempt.extension_minutes, manualPauseMs(attempt, Date.now()), attempt.security_deadline_at);
    }
  }
  // The client renders its countdown against this instant. It is display-only:
  // a wrong device clock or a stalled countdown cannot change the decision below.
  // A record that cannot produce a deadline reports the largest representable
  // instant, which the client renders as "no countdown" rather than as an expiry.
  const deadlineIso = window.deadline ?? new Date(8.64e15).toISOString();

  let rows: Awaited<ReturnType<typeof attemptRows>>;
  try {
    rows = await attemptRows(admin, exam, attempt);
  } catch {
    return NextResponse.json({ error: "Examination data or grading is unavailable. Reload or contact your invigilator." }, { status: 500, headers });
  }

  // Automatic closure — only ever after the official deadline. The whole rule,
  // including grading the answers saved before that instant, lives in one place.
  // A manually paused attempt is NEVER auto-closed, and if the candidate browser
  // explicitly signals unconfirmed local pre-deadline saves (`X-Exam-Pending-Saves`),
  // defer deadline closure on this read so queued answers flush before grading locks the attempt.
  const rawPendingHeader = request.headers.get("x-exam-pending-saves");
  const clientPendingSaves = rawPendingHeader !== null && /^\d+$/.test(rawPendingHeader)
    ? Math.min(200, Number(rawPendingHeader))
    : 0;
  const deferDeadlineClose = attempt.status === "in_progress" && window.reached && clientPendingSaves > 0;

  if (attempt.status === "in_progress" && window.reached && !pausedNow && !deferDeadlineClose) {
    const closed = await applyDeadlineSubmission(admin, attempt, exam, { reason: "deadline", nowMs });
    if (closed.outcome === "closed" || closed.outcome === "already_closed") {
      attempt.status = closed.status;
      attempt.score = closed.score;
      attempt.max_score = closed.max;
      attempt.submitted_at = closed.submittedAt;
    } else if (closed.outcome === "candidate_status_failed") {
      return NextResponse.json({ error: "The examination closed but its status could not be fully confirmed. Reload or contact your invigilator." }, { status: 500, headers });
    } else {
      return NextResponse.json({ error: "Could not confirm the examination submission. Reload or contact your invigilator." }, { status: 500, headers });
    }
  }

  // Load candidate-specific saved answers + hint usage in parallel with the
  // cached exam-level static metadata (entitlement, published hints, header rows).
  const [savedRes, hintUsageRes, presenceRes, staticMeta, assessmentConfig, orgIdentity, proctoringCfg] = await Promise.all([
    admin.from("exam_answers").select("*").eq("attempt_id", attempt.id),
    (async () => {
      try {
        return await admin
          .from("exam_presence")
          .select("current_question")
          .eq("attempt_id", attempt.id)
          .maybeSingle();
      } catch {
        return { data: null };
      }
    })(),
    (async () => {
      try {
        return await admin
          .from("exam_hint_usage")
          .select("question_id, part_id, level, times_opened")
          .eq("attempt_id", attempt.id);
      } catch {
        return { data: [] as { question_id: string; part_id: string; level: number; times_opened: number }[] };
      }
    })(),
    loadStaticExamStateMeta(
      admin,
      { id: exam.id, organization_id: exam.organization_id, quiz_id: exam.quiz_id },
      settings,
      rows.map((row) => row.questions.id),
    ),
    // Configured assessment defaults (15s cached; degrades to the shipped
    // values if configuration storage is unreachable, so this can never fail
    // a candidate's state load).
    resolveAssessmentConfig(exam.organization_id),
    // The organization's configured identity: display name, logo default,
    // paper footer and accent colour. Scoped to THIS examination's
    // organization, so branding can never leak across tenants.
    resolveOrganizationIdentity(exam.organization_id, "EVALORA").catch(() => null),
    // Configured proctoring thresholds. They supply the defaults an examination
    // did not set; anything the paper authored in settings.integrity wins, so a
    // candidate already sitting a published examination sees unchanged rules.
    resolveProctoringConfig(exam.organization_id),
  ]);

  const presenceQuestion = Number((presenceRes?.data as { current_question?: unknown } | null)?.current_question);
  const resumeQuestion = Number.isInteger(attempt.security_resume_question)
    ? Number(attempt.security_resume_question)
    : Number.isInteger(presenceQuestion) && presenceQuestion >= 1 && presenceQuestion <= 1000
      ? presenceQuestion
      : null;
  const { data: saved, error: savedError } = savedRes;
  if (savedError || !saved) return NextResponse.json({ error: "Saved answers could not be loaded. Reload or contact your invigilator." }, { status: 500, headers });
  const savedByQ = new Map((saved ?? []).map((a) => [a.question_id, a]));
  const hintsByQuestion = staticMeta.hintsByQuestion;
  const hintUsage = (hintUsageRes?.data ?? []) as { question_id: string; part_id: string; level: number; times_opened: number }[];

  const submitted = attempt.status !== "in_progress";
  const resultsPublished = Boolean(settings.results_published);
  const rawInviteToken =
    (typeof (attempt as { invite_token?: unknown }).invite_token === "string" &&
      (attempt as { invite_token?: string }).invite_token) ||
    (typeof (candidate as { invite_token?: unknown }).invite_token === "string" &&
      (candidate as { invite_token?: string }).invite_token) ||
    null;
  const entryHref = rawInviteToken ? `/exam/join/${rawInviteToken}` : "/exam-access";
  const entitlement = staticMeta.entitlement;
  const experience = examExperienceFromLimits(entitlement?.limits);
  const language = detectExamLanguage(
    settings.language,
    [exam.title, exam.instructions, ...rows.map((row) => row.questions.prompt ?? "")]
      .filter(Boolean)
      .join("\n"),
  );

  // Official paper header: organization identity + template + exam settings.
  // The organization row is read with the service client scoped to THIS
  // exam's organization, so branding can never leak across tenants.
  let paperHeader = null;
  try {
    const totalMarks = rows.reduce((sum, row) => sum + Number(row.points ?? row.questions.points ?? 0), 0);
    paperHeader = resolveExamPaperHeader({
      organizationName: (staticMeta.orgRow?.name as string | null) ?? "EVALORA",
      organizationLogoUrl: (staticMeta.orgRow?.logo_url as string | null) ?? null,
      identity: orgIdentity,
      examTitle: exam.title,
      examInstructions: exam.instructions ?? null,
      examDurationMinutes: exam.duration_minutes ?? null,
      examSettings: settings,
      quizSettings: ((staticMeta.quizRow?.settings as Record<string, unknown> | null) ?? {}),
      template: parseExamPaperTemplate(staticMeta.tplRow),
      totalMarks,
      candidateName: candidate.full_name ?? null,
      candidateRef: candidate.candidate_ref ?? null,
    });
    paperHeader = { ...paperHeader, sections: parsePaperSections(settings.sections) };
  } catch {
    paperHeader = null;
  }

  return NextResponse.json({
    server_now: new Date(nowMs).toISOString(),
    exam: {
      id: exam.id,
      access_code: (exam.access_code as string | null) ?? null,
      entry_href: entryHref,
      title: exam.title,
      description: exam.description,
      instructions: exam.instructions,
      proctoring: Boolean(settings.proctoring),
      require_screen_share: Boolean(settings.require_screen_share),
      // The examination's own pass mark, or the configured platform/organization
      // default from assessment.default_pass_percent. Audit finding 3.1: this was
      // a literal 50 here and in thirteen other places while the setting an
      // administrator edited (platform_settings.exam_pass_threshold) was read by
      // nothing. One resolver, one source.
      pass_mark_percent: passMarkFrom(settings, assessmentConfig.defaultPassPercent),
      // Exam-specific formula sheet. It is validated against THIS examination
      // (settings.formula_sheet.exam_id) and is null when absent, malformed or
      // copied from another paper, so no button is shown for an empty sheet.
      formula_sheet: parseFormulaSheet(settings.formula_sheet, exam.id),
      // The candidate client needs the assessment's integrity policy to know
      // which browser events to report and when to warn. Only thresholds and
      // switches travel here — never an answer, never another candidate.
      integrity: integrityPolicyWithConfiguredDefaults(settings.integrity, proctoringCfg),
      lockdown: parseLockdownSettings(settings.lockdown),
      // The paper's authored language and the premium capability set travel
      // together so the shell can protect the paper and present only tools the
      // organization is entitled to use.
      language,
      experience,
      calculator_mode: settings.calculator_mode === "basic" ? "basic" : "scientific",
      calculator_kind: resolveExamCalculator(settings).kind,
      calculator_angle_mode: settings.calculator_angle_mode === "rad" ? "rad" : "deg",
      paper_header: paperHeader,
    },
    candidate: {
      name: candidate.full_name,
      ref: candidate.candidate_ref,
      first_name: candidate.first_name ?? null,
      last_name: candidate.last_name ?? null,
      class_id: candidate.class_id ?? null,
    },
    attempt: {
      id: attempt.id,
      status: attempt.status,
      lockdown_verified: Boolean(attempt.lockdown_verified),
      lockdown_platform: (attempt.lockdown_platform as string | null) ?? null,
      lockdown_app_version: (attempt.lockdown_app_version as string | null) ?? null,
      // Manual pause state (organizer). The connection pause is reported by
      // the presence heartbeat instead; both freeze the countdown, but only
      // this one blocks composition.
      paused: pausedNow,
      pause_reasons: parsePauseReasons(attempt.pause_reasons),
      paused_at: pausedNow && typeof attempt.paused_at === "string" ? attempt.paused_at : null,
      pause_notice: pauseNoticeKind(attempt),
      attempt_number: Number(attempt.attempt_number ?? 1),
      previous_attempt_id: (attempt.previous_attempt_id as string | null | undefined) ?? null,
      started_at: attempt.started_at,
      deadline: deadlineIso,
      resume_question: resumeQuestion,
      security_reason: (attempt.security_reason as string | null | undefined) ?? null,
      security_remaining_seconds:
        attempt.security_remaining_seconds === null || attempt.security_remaining_seconds === undefined
          ? null
          : Number(attempt.security_remaining_seconds),
      security_resume_count: Number(attempt.security_resume_count ?? 0),
      security_deadline_at: (attempt.security_deadline_at as string | null | undefined) ?? null,
      authoritative_deadline: authoritativeAttemptDeadline(exam, attempt, nowMs).toISOString(),
      flagged: attempt.flagged ?? [],
      score: submitted && resultsPublished ? (attempt.score !== null ? Number(attempt.score) : null) : null,
      max_score: submitted && resultsPublished ? (attempt.max_score !== null ? Number(attempt.max_score) : null) : null,
      results_published: resultsPublished,
      track: (attempt.track as "AB" | "BC" | null | undefined) ?? null,
      access_token: attempt.access_token,
      result_url: `/exam/result/${attempt.access_token}`,
      confirmation_code: String(attempt.access_token).slice(0, 8).toUpperCase(),
    },
    hint_usage: hintUsage,
    questions: rows.map((row) => {
      const pub = publicQuestion(row, {
        randomizeOptions: Boolean(settings.randomize_options),
        seed: attempt.id,
        // A paper that permits a calculator permits it on every question in it
        // unless the question itself opts out with config.calculator = false.
        calculatorByDefault: settings.calculator === true,
        calculatorKind: resolveExamCalculator(settings).kind,
      });
      // Free plans keep the answer fields and any tool a question genuinely
      // requires, so a paper is never impossible to answer. Optional premium
      // workspaces are withheld with a clear notice instead of appearing as a
      // broken control.
      if (!experience.interactiveMathTools) {
        const workspace = pub.response_workspace as Record<string, unknown> | null | undefined;
        if (workspace) {
          const required = typeof workspace.requirement === "string" && workspace.requirement !== "any"
            ? workspace.requirement
            : null;
          const premiumTools = new Set(["graph", "geometry", "statistics", "data_table", "venn", "probability_tree", "stem_leaf"]);
          const rawTools = Array.isArray(workspace.tools) ? workspace.tools.filter((tool): tool is string => typeof tool === "string") : [];
          const kept = rawTools.filter((tool) => !premiumTools.has(tool) || tool === required);
          const keptSet = new Set(kept);
          const withheld = kept.length < rawTools.length;
          pub.response_workspace = {
            ...workspace,
            tools: kept,
            graph: { ...(workspace.graph as Record<string, unknown> | null), enabled: keptSet.has("graph") },
            geometry: { ...(workspace.geometry as Record<string, unknown> | null), enabled: keptSet.has("geometry") },
            statistics: { ...(workspace.statistics as Record<string, unknown> | null), enabled: keptSet.has("statistics") },
            dataTable: { ...(workspace.dataTable as Record<string, unknown> | null), enabled: keptSet.has("data_table") },
            venn: { ...(workspace.venn as Record<string, unknown> | null), enabled: keptSet.has("venn") },
            probabilityTree: { ...(workspace.probabilityTree as Record<string, unknown> | null), enabled: keptSet.has("probability_tree") },
            stemLeaf: { ...(workspace.stemLeaf as Record<string, unknown> | null), enabled: keptSet.has("stem_leaf") },
          };
          pub.premium_tools_limited = withheld;
        }
      }
      const s = savedByQ.get(row.questions.id);
      // Correctness is only revealed after submission AND publication. Once it
      // is, the paper is marked in full: every question carries its result and
      // its worked solution, including the ones the candidate left blank, so a
      // candidate can revise from a complete marking scheme instead of only the
      // questions they happened to answer.
      const reveal = submitted && resultsPublished ? answerReveal(row) : null;
      // The marking scheme and the "next time" line join the released reveal
      // only here, inside the very same gate — never on a live paper. When the
      // paper authored neither, the reveal is byte-for-byte what it was before.
      const released = reveal ? releasedFeedback(row) : null;
      return {
        ...pub,
        // Candidate-safe projection: level + text only. Published hints remain
        // available on a submitted paper for revision, but the on-demand route
        // refuses new reads once the attempt is closed.
        hints: hintsByQuestion.get(row.questions.id) ?? [],
        ...(reveal ? { reveal: released ? { ...reveal, ...released } : reveal } : {}),
        saved_answer: s?.answer ?? null,
        result: reveal
          ? buildExamResult({
              saved: s ?? null,
              correctOptionIds: reveal.correct_option_ids,
              explanation: row.questions.explanation ?? null,
              explanationDoc: row.questions.explanation_doc ?? null,
            })
          : null,
      };
    }),
  }, { headers });
}
