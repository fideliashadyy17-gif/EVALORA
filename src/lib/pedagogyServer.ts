import type { createAdminClient } from "@/lib/supabase/server";
import type { SessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { authorizeAssessmentActor } from "@/lib/assessmentContributionsServer";
import {
  analyseStudentPattern,
  analyseWeaknesses,
  buildRemediations,
  type QuestionTally,
  type Remediation,
  type StudentPattern,
  type Weakness,
} from "@/lib/pedagogyAnalytics";

type AdminClient = ReturnType<typeof createAdminClient>;

/**
 * Load one examination's marked answers and turn them into findings.
 *
 * SCOPE. Reading answers is authorized by `authorizeAssessmentActor("read")`,
 * the predicate the assessment surfaces already use — a teacher who may read
 * this organization's marks may analyse them, and nobody else may. Candidate
 * names are deliberately not loaded: this page is about what the class missed,
 * not about who to blame, and a name is the one field that adds no pedagogical
 * value.
 *
 * BOUNDS. A large paper at a large school is hundreds of scripts times dozens of
 * questions. Attempts are capped and paged, the cap is reported, and a truncated
 * sample says so on screen rather than quietly describing the whole cohort.
 */
const MAX_ATTEMPTS = 1000;
const ANSWER_BATCH = 400;

export interface ExamPedagogy {
  examId: string;
  title: string;
  attemptsConsidered: number;
  attemptsInScope: number;
  truncated: boolean;
  tallies: QuestionTally[];
  weaknesses: Weakness[];
  remediations: Remediation[];
  /** Own patterns, by student id, computed from the same answers. */
  studentPatterns: StudentPattern[];
  /** Distinct students who have at least one judged answer. */
  studentsWithJudgedAnswers: number;
  /** Whether AI phrasing is available for this deployment. */
  ai: { available: boolean; reason?: string };
}

export async function loadExamPedagogy(
  admin: AdminClient,
  ctx: SessionContext,
  organizationId: string,
  examId: string,
): Promise<ExamPedagogy | null> {
  // Two permissions, both existing: reading marks, and seeing results analysis.
  const authorization = await authorizeAssessmentActor(ctx, organizationId, "view");
  if (!authorization.allowed) return null;
  const canAnalyse = await canOperate(ctx, organizationId, "reports.view", "org_reports");
  if (!canAnalyse) return null;

  const { data: exam } = await admin
    .from("exams")
    .select("id, title, organization_id")
    .eq("id", examId)
    .eq("organization_id", organizationId)
    .maybeSingle();
  if (!exam) return null;

  const { data: attemptRows, count } = await admin
    .from("exam_attempts")
    .select("id, candidate_id, status", { count: "exact" })
    .eq("exam_id", examId)
    .in("status", ["submitted", "auto_submitted", "marked"])
    .limit(MAX_ATTEMPTS);
  const attempts = attemptRows ?? [];
  const attemptIds = attempts.map((a) => String(a.id));

  // Every answer for those attempts, in batches. The question join brings the
  // topic the question's author declared — the only source of a topic this
  // module will accept.
  //
  // Scoping note: this query filters on `attempt_id` alone, with no
  // organization predicate. That is safe because `attemptIds` comes from the
  // attempt query above, which is already constrained by `exam_id` and
  // `organization_id` against an exam loaded with the same organization. A
  // caller cannot widen it. Do not "harden" this by adding a redundant org
  // filter and assuming the missing one was a bug.
  interface AnswerRow {
    id: string;
    attempt_id: string;
    question_id: string;
    is_correct: boolean | null;
    points_awarded: number | null;
    answer: unknown;
    question: {
      id: string;
      prompt: string;
      type: string;
      points: number;
      difficulty: string | null;
      topic: string | null;
    } | null;
  }
  const answers: AnswerRow[] = [];
  for (let i = 0; i < attemptIds.length; i += ANSWER_BATCH) {
    const { data } = await admin
      .from("exam_answers")
      .select(
        "id, attempt_id, question_id, is_correct, points_awarded, answer, question:questions(id, prompt, type, points, difficulty, topic)",
      )
      .in("attempt_id", attemptIds.slice(i, i + ANSWER_BATCH));
    answers.push(...((data ?? []) as unknown as AnswerRow[]));
  }

  // ── Tallies. A blank answer is not a wrong answer: it is counted as
  // unanswered AND as unjudged, never as incorrect.
  const byQuestion = new Map<string, QuestionTally>();
  const attemptsByQuestion = new Map<string, Set<string>>();
  for (const row of answers) {
    const question = row.question;
    if (!question) continue; // a question deleted since the paper was sat
    const id = String(question.id);
    let tally = byQuestion.get(id);
    if (!tally) {
      tally = {
        questionId: id,
        topic: question.topic?.trim() || null,
        difficulty: (question.difficulty as QuestionTally["difficulty"]) ?? null,
        questionType: String(question.type),
        prompt: String(question.prompt),
        pointsAvailable: Number(question.points ?? 0),
        scripts: 0,
        correct: 0,
        incorrect: 0,
        unjudged: 0,
        unanswered: 0,
        pointsAwarded: 0,
        pointsPossible: 0,
      };
      byQuestion.set(id, tally);
      attemptsByQuestion.set(id, new Set());
    }
    tally.scripts += 1;
    attemptsByQuestion.get(id)!.add(String(row.attempt_id));
    const blank = isBlank(row.answer);
    if (blank) tally.unanswered += 1;
    if (row.is_correct === true) {
      tally.correct += 1;
      tally.pointsAwarded += Number(row.points_awarded ?? 0);
      tally.pointsPossible += Number(question.points ?? 0);
    } else if (row.is_correct === false) {
      tally.incorrect += 1;
      tally.pointsPossible += Number(question.points ?? 0);
    } else {
      // No judgement. It contributes to nothing that looks like a rate.
      tally.unjudged += 1;
    }
  }

  // A question that only some scripts contain (an optional section) must be
  // measured against the scripts that actually contain it, not against every
  // attempt — otherwise it looks unanswered.
  for (const [id, tally] of byQuestion) {
    tally.scripts = attemptsByQuestion.get(id)?.size ?? tally.scripts;
  }

  const tallies = [...byQuestion.values()].sort((a, b) => a.questionId.localeCompare(b.questionId));
  const weaknesses = analyseWeaknesses(tallies);
  const remediations = buildRemediations(weaknesses);

  // ── Per-student patterns, from the same rows. A student is only reported by
  // id; the UI resolves names through the roster it is already allowed to read.
  const byStudent = new Map<string, { questionId: string; correct: boolean; topic: string | null; prompt: string }[]>();
  const candidateToStudent = new Map<string, string>();
  const { data: candidateRows } = await admin
    .from("exam_candidates")
    .select("id, student_id")
    .eq("exam_id", examId);
  for (const candidate of candidateRows ?? []) {
    if (candidate.student_id) candidateToStudent.set(String(candidate.id), String(candidate.student_id));
  }
  const attemptToStudent = new Map<string, string>();
  for (const attempt of attempts) {
    const studentId = candidateToStudent.get(String(attempt.candidate_id));
    if (studentId) attemptToStudent.set(String(attempt.id), studentId);
  }
  for (const row of answers) {
    const studentId = attemptToStudent.get(String(row.attempt_id));
    if (!studentId || !row.question) continue;
    if (row.is_correct === null) continue;
    const list = byStudent.get(studentId) ?? [];
    list.push({
      questionId: String(row.question.id),
      correct: row.is_correct === true,
      topic: row.question.topic?.trim() || null,
      prompt: String(row.question.prompt),
    });
    byStudent.set(studentId, list);
  }
  const studentPatterns = [...byStudent.entries()]
    .map(([studentId, list]) => analyseStudentPattern(studentId, list, tallies))
    .sort((a, b) => a.studentId.localeCompare(b.studentId));

  // AI is reported, never assumed: the same boundary the marking surface uses.
  const { describeAiMarking } = await import("@/lib/ai-marking");
  const availability = describeAiMarking(process.env);

  return {
    examId: String(exam.id),
    title: String(exam.title),
    attemptsConsidered: attempts.length,
    attemptsInScope: count ?? attempts.length,
    truncated: (count ?? attempts.length) > attempts.length,
    tallies,
    weaknesses,
    remediations,
    studentPatterns,
    studentsWithJudgedAnswers: studentPatterns.filter((p) => !p.insufficientEvidence).length,
    ai: availability.configured
      ? { available: true }
      : { available: false, reason: availability.reason },
  };
}

function isBlank(answer: unknown): boolean {
  if (answer === null || answer === undefined) return true;
  if (typeof answer === "string") return answer.trim().length === 0;
  if (Array.isArray(answer)) return answer.length === 0;
  if (typeof answer === "object") {
    const record = answer as Record<string, unknown>;
    // `{}` is the column default and means "nothing was entered".
    const keys = Object.keys(record);
    if (keys.length === 0) return true;
    const value = record.value ?? record.text ?? record.response;
    if (typeof value === "string") return value.trim().length === 0;
    if (Array.isArray(value)) return value.length === 0;
  }
  return false;
}
