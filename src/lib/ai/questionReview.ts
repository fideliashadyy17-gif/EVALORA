/**
 * EVALORA AI CORE — confirmed-error review for stored questions.
 *
 * Pure: no database, no model, no `server-only`. The checker reports only
 * facts that are wrong by the platform's own authoring rules — a choice
 * question with no answer key, duplicate options, a numeric question with no
 * numeric key — never stylistic opinions. Every issue it returns is therefore
 * safe to act on with `update_question`, and an issue it does not return is
 * not claimed to exist.
 */

export interface ReviewableOption {
  label: string;
  is_correct: boolean;
}

export interface ReviewableQuestion {
  id: string;
  type: string;
  prompt: string | null;
  points: unknown;
  config?: Record<string, unknown> | null;
}

export interface QuestionIssue {
  /** Stable machine code: `no_correct_option`, `duplicate_option_labels`, … */
  code: string;
  /** One human sentence, safe to show a teacher. */
  message: string;
}

const CHOICE_TYPES = new Set(["single_choice", "multiple_select"]);

/** Returns the confirmed structural errors of one stored question. */
export function reviewQuestion(row: ReviewableQuestion, options: ReviewableOption[]): QuestionIssue[] {
  const issues: QuestionIssue[] = [];

  const prompt = typeof row.prompt === "string" ? row.prompt.trim() : "";
  if (!prompt) issues.push({ code: "empty_prompt", message: "The question has no prompt text." });

  const points = Number(row.points);
  if (!Number.isFinite(points) || points < 0 || points > 1000) {
    issues.push({
      code: "invalid_points",
      message: `Marks must be a number between 0 and 1000 (found ${String(row.points)}).`,
    });
  }

  const usable = options.filter((o) => o && typeof o.label === "string");
  const correct = usable.filter((o) => o.is_correct).length;

  if (CHOICE_TYPES.has(row.type)) {
    if (usable.length < 2) {
      issues.push({ code: "no_options", message: "A choice question needs at least two options." });
    }
    if (correct < 1) {
      issues.push({ code: "no_correct_option", message: "No option is marked as part of the answer key." });
    }
    if (row.type === "single_choice" && correct > 1) {
      issues.push({
        code: "multiple_correct_single",
        message: "A single-choice question has more than one option in the answer key.",
      });
    }
    const seen = new Set<string>();
    for (const option of usable) {
      const label = option.label.trim().toLowerCase();
      if (!label) continue;
      if (seen.has(label)) {
        issues.push({ code: "duplicate_option_labels", message: `The option «${option.label.trim()}» appears more than once.` });
        break;
      }
      seen.add(label);
    }
  }

  // True/false stores its key as exactly one keyed option when options exist;
  // a question with no options at all is left to the marking rules, not guessed.
  if (row.type === "true_false" && usable.length > 0 && correct !== 1) {
    issues.push({ code: "true_false_key", message: "A true/false question must have exactly one keyed option." });
  }

  if (row.type === "numeric") {
    const config = row.config ?? {};
    const answer = config.numeric_answer;
    if (answer === undefined || answer === null || !Number.isFinite(Number(answer))) {
      issues.push({ code: "numeric_missing_key", message: "A numeric question has no numeric answer key." });
    }
  }

  if (row.type === "assess_parts") {
    const parts = row.config?.parts;
    if (!Array.isArray(parts) || parts.length === 0) {
      issues.push({ code: "parts_missing", message: "An assess-parts question has no parts to mark." });
    }
  }

  return issues;
}
