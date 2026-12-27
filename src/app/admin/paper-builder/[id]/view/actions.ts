"use server";

import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { duplicatePaperFromView, savePaperViewEdits, type SavePaperViewInput } from "@/lib/paperViewActions";
import type { UploadResult } from "@/components/editor/RichContentEditor";

export async function saveAdminPaperView(raw: Omit<SavePaperViewInput, "scope">) {
  return savePaperViewEdits({ ...raw, scope: "admin" });
}

export async function duplicateAdminPaperView(raw: { paper_id: string }) {
  return duplicatePaperFromView({ ...raw, scope: "admin" });
}

export async function uploadAdminPaperImage(formData: FormData): Promise<UploadResult> {
  const ctx = await requireSuperAdmin();
  if (ctx.profile.status !== "active") return { error: "Forbidden." };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "Choose an image file first." };
  const okTypes: Record<string, string> = {
    "image/png": "png", "image/jpeg": "jpg", "image/webp": "webp", "image/gif": "gif",
  };
  const ext = okTypes[file.type];
  if (!ext) return { error: "Use a PNG, JPEG, WebP or GIF image." };
  if (file.size > 5 * 1024 * 1024) return { error: "Images must be 5 MB or smaller." };
  const orgId = String(formData.get("organization_id") ?? "");
  if (!/^[0-9a-f-]{36}$/i.test(orgId)) return { error: "Organization is required." };
  const admin = createAdminClient();
  const path = `${orgId}/${crypto.randomUUID()}.${ext}`;
  const { error } = await admin.storage.from("question-media").upload(path, file, { contentType: file.type, upsert: false });
  if (error) return { error: error.message };
  const { data } = admin.storage.from("question-media").getPublicUrl(path);
  return { url: data.publicUrl };
}
