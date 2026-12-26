"use server";

import { duplicatePaperFromView, savePaperViewEdits, type SavePaperViewInput } from "@/lib/paperViewActions";
import { uploadQuestionImage } from "@/app/dashboard/questions/actions";
import type { UploadResult } from "@/components/editor/RichContentEditor";

export async function saveDashboardPaperView(raw: Omit<SavePaperViewInput, "scope">) {
  return savePaperViewEdits({ ...raw, scope: "dashboard" });
}

export async function duplicateDashboardPaperView(raw: { paper_id: string }) {
  return duplicatePaperFromView({ ...raw, scope: "dashboard" });
}

export async function uploadDashboardPaperImage(formData: FormData): Promise<UploadResult> {
  return uploadQuestionImage(formData);
}
