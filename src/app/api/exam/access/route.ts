import { attemptDeadline } from "@/lib/exam";
import { authoritativeAttemptDeadline } from "@/lib/examSecurity";
import { accessCodeMatches } from "@/lib/exam-access";
import { admissionTrack, paperForTrack, trackSelectionEnabled } from "@/lib/examTrack";
import { findUsableGrant, startRetakeAttempt, type RetakeCandidateRow } from "@/lib/examRetakeServer";
import { loadQuizQuestions, randomizeQuestionRows } from "@/lib/live";
import {
  buildLockdownLaunchUrl,
  parseLockdownSettings,
} from "@/lib/lockdown";
import { verifyAndConsumeLockdownChallenge } from "@/lib/lockdownAttestation";
import { createAdminClient } from "@/lib/supabase/server";
import {
  ABUSE_LIMITS,
  getClientIp,
  getUserAgent,
  isThrottled,
  noteProtocolRejection,
  protocolFloodCheck,
  recordAuthFailure,
  tooManyRequests,
} from "@/lib/security/rateLimit";
import { NextResponse } from "next/server";
import { z } from "zod";
import { requestFormatter } from "@/lib/formattingRequest";

const Body = z.object({
  // Generous length limits: a code pasted with spaces around its hyphens
  // (e.g. "MYP2 - FORM2 - 2026") must not be rejected before it is compared.
  exam_code: z.string().min(4).max(32),
  candidate_code: z.string().min(4).max(32),
  lockdown_attestation: z.record(z.string(), z.unknown()).optional(),
});

/**
 * Candidate admission. Verifies both codes, the exam window and status,
 * verifies lockdown environment if required, then starts (or resumes)
 * the single attempt. The official clock is started_at + duration on the
 * server — resuming never gains time.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const flood = protocolFloodCheck("exam.access", ip);
  if (flood.exceeded) return tooManyRequests(flood.retryAfter);

  const rawJson = await request.json().catch(() => null);
  const parsed = Body.safeParse(rawJson);
  if (!parsed.success) {
    noteProtocolRejection("exam.access", ip);
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const examCode = parsed.data.exam_code.trim().toUpperCase();
  const candidateCode = parsed.data.candidate_code.trim().toUpperCase();

  const admin = createAdminClient();
  // Formatting-independent scope so dropping hyphens/spaces cannot multiply an
  // attacker's failure budget. Only a SHA-256 digest of this value is stored.
  const abuseCtx = {
    route: "exam.access",
    ip,
    scope: examCode.replace(/[^A-Z0-9]/g, ""),
    userAgent: getUserAgent(request),
  };
  const gate = await isThrottled(admin, abuseCtx, ABUSE_LIMITS.examAccess);
  if (gate.throttled) return tooManyRequests(gate.retryAfter);

  const { data: exactExam } = await admin.from("exams").select("*").eq("access_code", examCode).maybeSingle();
  let exam = exactExam;
  if (!exam) {
    // Forgiving fallback: hyphens/spaces or O/0, I/1 transcription slips.
    const { data: codedExams } = await admin.from("exams").select("*").not("access_code", "is", null);
    exam = (codedExams ?? []).find((row) => accessCodeMatches(examCode, row.access_code as string | null)) ?? null;
  }
  if (!exam) {
    await recordAuthFailure(admin, abuseCtx, ABUSE_LIMITS.examAccess);
    return NextResponse.json({ error: "Examination not found. Check the exam code." }, { status: 404 });
  }

  // Canonical exam scope: O/0, I/1 and hyphen/space variants all resolve to
  // this one budget, so transcription ambiguity cannot multiply guesses.
  const canonicalAbuseCtx = {
    ...abuseCtx,
    scope: String(exam.access_code ?? examCode).toUpperCase().replace(/[^A-Z0-9]/g, ""),
    organizationId: (exam as { organization_id?: string | null }).organization_id ?? null,
  };
  if (canonicalAbuseCtx.scope !== abuseCtx.scope) {
    const canonicalGate = await isThrottled(admin, canonicalAbuseCtx, ABUSE_LIMITS.examAccess);
    if (canonicalGate.throttled) return tooManyRequests(canonicalGate.retryAfter);
  }

  // Guard against accessing archived or deleted examinations
  if (exam.deleted_at || (exam.settings as Record<string, unknown> | null)?.archived)
    return NextResponse.json({ error: "This examination has been archived or removed and is no longer accessible." }, { status: 410 });

  // A paused examination admits ONLY candidates resuming an existing active
  // attempt (checked below); every other non-open status refuses everyone.
  if (exam.status !== "open" && exam.status !== "paused")
    return NextResponse.json({ error: "This examination is not open yet. Please check with your institution." }, { status: 403 });

  const now = new Date();
  if (exam.starts_at && new Date(exam.starts_at) > now) {
    // Quoted in the examination's own configured timezone, so a candidate reads
    // the opening time the institution set — not the server's.
    const { dateTime } = await requestFormatter((exam as { organization_id?: string | null }).organization_id ?? null);
    return NextResponse.json({ error: `This examination opens at ${dateTime(exam.starts_at)}.` }, { status: 403 });
  }
  if (exam.ends_at && new Date(exam.ends_at) < now)
    return NextResponse.json({ error: "This examination window has closed." }, { status: 403 });

  const settings = (exam.settings ?? {}) as Record<string, unknown>;
  const lockdown = parseLockdownSettings(settings.lockdown);

  // Secure Environment Verification
  let lockdownVerified = false;
  let lockdownPlatform: string | null = null;
  let lockdownAppVersion: string | null = null;

  if (lockdown.enabled && lockdown.require_app) {
    // Browser headers, query parameters and persisted UI markers are never proof.
    const verification = await verifyAndConsumeLockdownChallenge(
      admin,
      parsed.data.lockdown_attestation,
      {
        examId: String(exam.id),
        examCode,
        candidateContext: { candidate_code: candidateCode },
        minVersion: lockdown.min_app_version,
      },
    );

    if (!verification.verified) {
      return NextResponse.json(
        {
          error: "This examination requires the EVALORA Secure Exam Application. Standard web browsers are not permitted.",
          lockdown_required: true,
          lockdown_reason: verification.reason,
          exam_id: exam.id,
          exam_title: exam.title,
          download_url: "/download/secure-browser",
          launch_url: buildLockdownLaunchUrl(examCode, candidateCode),
        },
        { status: 403 },
      );
    }

    lockdownVerified = true;
    lockdownPlatform = verification.platform ?? null;
    lockdownAppVersion = verification.app_version ?? null;
  }

  const { data: exactCandidate } = await admin
    .from("exam_candidates")
    .select("*")
    .eq("exam_id", exam.id)
    .eq("access_code", candidateCode)
    .maybeSingle();
  let candidate = exactCandidate;
  if (!candidate) {
    const { data: examCandidates } = await admin.from("exam_candidates").select("*").eq("exam_id", exam.id);
    candidate =
      (examCandidates ?? []).find((row) => accessCodeMatches(candidateCode, row.access_code as string | null)) ?? null;
  }
  if (!candidate) {
    await recordAuthFailure(admin, canonicalAbuseCtx, ABUSE_LIMITS.examAccess);
    return NextResponse.json({ error: "Candidate code not recognized for this examination." }, { status: 404 });
  }

  // A candidate may own several attempts: the first one, then one per approved
  // retake. Resume the active attempt; a submitted paper is only followed by a
  // NEW attempt when an approval authorizes it.
  const { data: attemptRows } = await admin
    .from("exam_attempts")
    .select("*")
    .eq("exam_id", exam.id)
    .eq("candidate_id", candidate.id)
    .order("attempt_number", { ascending: false });

  const attemptPolicy = typeof settings.attempt_policy === "string" ? settings.attempt_policy : "single_resume";
  const rowsForCandidate = (attemptRows ?? []) as Record<string, unknown>[];
  const latestAttempt = rowsForCandidate[0] ?? null;
  let attempt: Record<string, unknown> | null = rowsForCandidate.find((row) => row.status === "in_progress") ?? null;

  // Paused examination gate: resuming the active attempt is allowed (the
  // attempt routes freeze composition and the countdown while paused); new
  // attempts and retakes wait for the organizer to resume.
  if (exam.status === "paused" && !attempt)
    return NextResponse.json(
      { error: "This examination has been paused by the organizer and is not accepting entries right now. If you already started it, sign in again with the same details to return to your saved attempt." },
      { status: 409 },
    );

  if (!attempt && latestAttempt) {
    const grant = await findUsableGrant(admin, exam.id, candidate.id);
    if (!grant) {
      if (attemptPolicy !== "read_only_reentry")
        return NextResponse.json(
          { error: "This attempt has already been submitted. Duplicate attempts are not permitted. Request a retake from your submitted examination page; only a Super Admin approval authorizes another attempt." },
          { status: 409 },
        );
      const deadline = authoritativeAttemptDeadline(exam, latestAttempt, Date.now());
      return NextResponse.json({
        attempt_id: latestAttempt.id,
        access_token: latestAttempt.access_token,
        exam_id: exam.id,
        entry_href: "/exam-access",
        title: exam.title,
        candidate_name: candidate.full_name,
        status: latestAttempt.status,
        attempt_number: Number(latestAttempt.attempt_number ?? 1),
        track: latestAttempt.track ?? null,
        deadline: deadline.toISOString(),
        proctoring: Boolean(settings.proctoring),
        lockdown_required: lockdown.enabled && lockdown.require_app,
        lockdown_verified: Boolean(latestAttempt.lockdown_verified),
      });
    }
    if (exam.status !== "open" || (exam.ends_at && Date.parse(exam.ends_at) < Date.now()))
      return NextResponse.json(
        { error: "Your retake is approved, but the examination window is closed. Ask your institution to reopen or extend it." },
        { status: 403 },
      );
    const started = await startRetakeAttempt(admin, {
      exam,
      candidate: candidate as unknown as RetakeCandidateRow,
      grant,
    });
    if (!started.ok) return NextResponse.json({ error: started.error }, { status: 409 });
    const retakeDeadline = attemptDeadline(exam, started.attempt.started_at, Number((started.attempt as { extension_minutes?: number }).extension_minutes ?? 0));
    return NextResponse.json({
      attempt_id: started.attempt.id,
      access_token: started.attempt.access_token,
      exam_id: exam.id,
      entry_href: "/exam-access",
      title: exam.title,
      candidate_name: candidate.full_name,
      status: started.attempt.status,
      attempt_number: started.attemptNumber,
      track: started.attempt.track ?? null,
      deadline: retakeDeadline.toISOString(),
      proctoring: Boolean(settings.proctoring),
      lockdown_required: lockdown.enabled && lockdown.require_app,
      lockdown_verified: lockdownVerified,
    });
  }

  if (!attempt) {
    // The track comes from the candidate's class in the database, never from the browser.
    const { data: candidateClass } = candidate.class_id
      ? await admin.from("classes").select("id,curriculum_track").eq("id", candidate.class_id).maybeSingle()
      : { data: null };
    const decision = admissionTrack(trackSelectionEnabled(settings), candidateClass);
    if (!decision.ok) return NextResponse.json({ error: decision.error }, { status: 409 });
    const track = decision.track;
    const rows0 = exam.quiz_id ? await loadQuizQuestions(admin, exam.quiz_id) : [];
    const rows = track ? paperForTrack(rows0, track) : rows0;
    const ordered = settings.randomize_questions
      ? randomizeQuestionRows(rows, `${exam.id}:${candidate.id}`, settings.sections)
      : rows;
    const { data, error } = await admin
      .from("exam_attempts")
      .insert({
        exam_id: exam.id,
        candidate_id: candidate.id,
        question_order: ordered.map((r) => r.id),
        // Only sent for track-selection examinations, so examinations without it
        // never reference the exam_attempts.track column.
        ...(track ? { track } : {}),
        ...(lockdownVerified
          ? {
              lockdown_verified: true,
              lockdown_platform: lockdownPlatform,
              lockdown_app_version: lockdownAppVersion,
              lockdown_verified_at: new Date().toISOString(),
            }
          : {}),
      })
      .select()
      .single();
    if (error || !data) return NextResponse.json({ error: "Could not start your attempt." }, { status: 500 });
    attempt = data;
    await admin.from("exam_candidates").update({ status: "in_progress" }).eq("id", candidate.id);
  } else if (lockdownVerified && !attempt.lockdown_verified) {
    // Record verified status on resumed attempt
    await admin
      .from("exam_attempts")
      .update({
        lockdown_verified: true,
        lockdown_platform: lockdownPlatform,
        lockdown_app_version: lockdownAppVersion,
        lockdown_verified_at: new Date().toISOString(),
      })
      .eq("id", attempt.id);
    attempt.lockdown_verified = true;
  }

  const finalAttempt = attempt;
  if (!finalAttempt) return NextResponse.json({ error: "Could not start your attempt." }, { status: 500 });
  // A resumed attempt carrying an open manual pause echoes the pause-aware
  // deadline so the countdown never shows time the freeze already preserved.
  const deadline = authoritativeAttemptDeadline(
    exam,
    finalAttempt as { started_at?: string | null; extension_minutes?: number | null; pause_reasons?: string[] | null; paused_at?: string | null; security_deadline_at?: string | null },
    Date.now(),
  );
  return NextResponse.json({
    attempt_id: finalAttempt.id,
    access_token: finalAttempt.access_token,
    exam_id: exam.id,
    entry_href: "/exam-access",
    title: exam.title,
    candidate_name: candidate.full_name,
    status: finalAttempt.status,
    attempt_number: Number(finalAttempt.attempt_number ?? 1),
    track: finalAttempt.track ?? null,
    deadline: deadline.toISOString(),
    proctoring: Boolean((exam.settings as Record<string, unknown>)?.proctoring),
    lockdown_required: lockdown.enabled && lockdown.require_app,
    lockdown_verified: Boolean(finalAttempt.lockdown_verified),
  });
}
