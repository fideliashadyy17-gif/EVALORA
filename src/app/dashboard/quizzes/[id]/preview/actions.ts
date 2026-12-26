"use server";

import {
  duplicateQuizFromPreview,
  launchQuizLiveFromPreview,
  saveQuizPreviewSettings,
  type QuizManageScope,
} from "@/lib/quizPreviewManage";

const scope: QuizManageScope = "dashboard";

export async function previewSaveSettings(raw: {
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

export async function previewLaunchLive(quizId: string) {
  return launchQuizLiveFromPreview(quizId, scope);
}

export async function previewDuplicateQuiz(quizId: string) {
  return duplicateQuizFromPreview(quizId, scope);
}
