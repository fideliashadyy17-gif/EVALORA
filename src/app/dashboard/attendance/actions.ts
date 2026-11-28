"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { saveRegister, type MarkEntry, type SessionSlot } from "@/lib/services/attendance";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * The form posts one pair of fields per student (`status_<id>`, `reason_<id>`).
 * Parsing them here keeps the service free of HTML form concerns, and means the
 * AI tool can call the same service with a clean array.
 */
export async function saveAttendance(formData: FormData): Promise<void> {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const classId = String(formData.get("class_id") ?? "");
  const sessionDate = String(formData.get("session_date") ?? "");
  const slotRaw = String(formData.get("session_slot") ?? "morning");
  const slot: SessionSlot = slotRaw === "afternoon" ? "afternoon" : "morning";
  const academicYearId = String(formData.get("academic_year_id") ?? "") || null;

  const back = `/dashboard/attendance?year=${encodeURIComponent(academicYearId ?? "")}&class=${encodeURIComponent(classId)}&date=${encodeURIComponent(sessionDate)}&slot=${slot}`;

  if (!UUID.test(classId)) redirect(`${back}&e=class`);

  const allowed = await canOperate(ctx, org.id, "classes.edit", "attendance");
  if (!allowed) redirect(`${back}&e=forbidden`);

  const entries: MarkEntry[] = [];
  const present = new Set<string>();
  // Student ids arrive only as form field names, so collect them from the
  // submitted keys rather than trusting a separate hidden list.
  for (const key of formData.keys()) {
    if (!key.startsWith("status_")) continue;
    const studentId = key.slice("status_".length);
    if (!UUID.test(studentId)) continue;
    present.add(studentId);
    const status = String(formData.get(key) ?? "");
    // An unmarked row is not an assertion: the teacher simply did not decide.
    // Submitting it must not silently record "present" or "absent".
    if (!status) continue;
    const reason = String(formData.get(`reason_${studentId}`) ?? "").trim();
    entries.push({
      student_id: studentId,
      status: status as MarkEntry["status"],
      reason: reason || null,
    });
  }

  if (entries.length === 0) {
    redirect(`${back}&e=nothing&detail=${encodeURIComponent("No status was selected, so nothing was saved.")}`);
  }

  const supabase = await createClient();
  const result = await saveRegister(supabase, {
    organizationId: org.id,
    classId,
    sessionDate,
    sessionSlot: slot,
    subjectId: null,
    academicYearId,
    entries,
    actorId: ctx.user.id,
    allowed,
  });

  revalidatePath("/dashboard/attendance");

  if (!result.ok) {
    redirect(`${back}&e=${result.failure ?? "failed"}&detail=${encodeURIComponent(result.detail ?? "The register could not be saved.")}`);
  }
  redirect(`${back}&ok=${encodeURIComponent(`Saved ${result.saved} mark(s) for ${result.className ?? "the class"}.`)}`);
}
