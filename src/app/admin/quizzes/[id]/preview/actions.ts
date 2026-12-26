"use server";

import {
  duplicateQuizFromPreview,
  launchQuizLiveFromPreview,
  saveQuizPreviewSettings,
  type QuizManageScope,
} from "@/lib/quizPreviewManage";

const scope: QuizManageScope = "admin";

export async function adminPreviewSaveSettings(raw: {
  quiz_id: string;
  title: string;
  status: "draft" | "published" | "archived";
  time_per_question_seconds: number;
  randomize_questions: boolean;
  randomize_options: boolean;
  question_ids: string[];
  points?: Record<string, number>;
}) {
  return saveQuizPreviewSettings({ ...raw, scope });
}

export async function adminPreviewLaunchLive(quizId: string) {
  return launchQuizLiveFromPreview(quizId, scope);
}

export async function adminPreviewDuplicateQuiz(quizId: string) {
  return duplicateQuizFromPreview(quizId, scope);
}
