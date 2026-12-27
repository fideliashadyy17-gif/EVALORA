"use server";

import { loadQuizPreviewAnswer, type PreviewScope, type QuizPreviewAnswer } from "./quizPreview";

/**
 * Explicit answer reveal for "View quiz". Re-checks authorization on every
 * call and never creates a session, a participant or a result.
 */
export async function getQuizPreviewAnswer(
  quizId: string,
  questionId: string,
  scope: PreviewScope,
): Promise<QuizPreviewAnswer | null> {
  if (!quizId || !questionId || (scope !== "dashboard" && scope !== "admin")) return null;
  return loadQuizPreviewAnswer(quizId, questionId, scope);
}
