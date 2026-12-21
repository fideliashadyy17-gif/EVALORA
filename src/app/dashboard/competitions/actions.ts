"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { COMPETITION_FORMATS, COMPETITION_STATUSES } from "@/lib/brand";
import { ORG_PHASE_KEY, PHASE_TYPES } from "@/lib/competitions/phases";
import { audit } from "@/lib/admin";
import { getCapabilities, requireModule } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { createAdminClient } from "@/lib/supabase/server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

const FORMATS = COMPETITION_FORMATS.map((f) => f.value) as readonly string[];
const STATUSES = COMPETITION_STATUSES as readonly string[];

const text = (fd: FormData, key: string, max = 200) => String(fd.get(key) ?? "").trim().slice(0, max) || null;

async function accessCode(): Promise<string> {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = crypto.getRandomValues(new Uint8Array(6));
  for (const byte of bytes) code += alphabet[byte % alphabet.length];
  return code;
}

/**
 * Create a competition inside the active organization.
 *
 * Organization-scoped: the row is always written with the caller's verified
 * organization id (never a value from the form), the optional quiz must belong
 * to the same organization, and the action requires a creator role in that
 * organization. The platform-wide admin version of this action stays separate.
 */
export async function createOrgCompetition(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");
  if (!(await canOperate(ctx, org.id, "competitions.create", "competitions"))) redirect("/dashboard/competitions?e=forbidden");

  const admin = createAdminClient();
  // Resolve the entitlement BEFORE any write: creating a competition is the
  // competition_config module's surface and minting admission codes is the
  // competition_code module's — both enforced with the same map the sidebar
  // and pages resolve (one source of truth, no menu-only gating).
  const { entitlement } = await getCapabilities(admin, ctx, org.id);
  requireModule(entitlement, "competition_config", "/dashboard?e=module");
  const title = text(formData, "title", 160);
  if (!title) redirect("/dashboard/competitions?e=title");

  const formatRaw = String(formData.get("format") ?? "live_synchronous");
  const format = FORMATS.includes(formatRaw) ? formatRaw : "live_synchronous";
  const quizId = text(formData, "quiz_id", 60);
  if (quizId) {
    const { data: quiz } = await admin.from("quizzes").select("id, organization_id").eq("id", quizId).maybeSingle();
    if (!quiz || quiz.organization_id !== org.id) redirect("/dashboard/competitions?e=quiz");
  }

  const statusRaw = String(formData.get("status") ?? "draft");
  const status = STATUSES.includes(statusRaw) && statusRaw !== "live" ? statusRaw : "draft";
  const maxParticipants = parseInt(String(formData.get("max_participants") ?? ""), 10);
  const cappedParticipants =
    Number.isFinite(maxParticipants) && maxParticipants >= 2 ? Math.min(maxParticipants, 10000) : null;

  const { data, error } = await admin
    .from("competitions")
    .insert({
      organization_id: org.id,
      quiz_id: quizId,
      title,
      description: text(formData, "description", 1000),
      format,
      status,
      max_participants: cappedParticipants,
      created_by: ctx.user.id,
      scoring: { points_per_correct: 100, show_leaderboard: true },
      updated_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error || !data) redirect("/dashboard/competitions?e=failed");

  // Every competition starts with one shareable admission code — only while
  // the Assessment Code module is enabled for this organization (same
  // entitlement the navigation and pages resolve).
  if (moduleEnabled(entitlement.modules, "competition_code")) {
    for (let attempt = 0; attempt < 6; attempt++) {
      const { error: codeError } = await admin
        .from("competition_access_codes")
        .insert({ competition_id: data!.id, code: await accessCode(), label: "General admission", created_by: ctx.user.id });
      if (!codeError) break;
    }
  }

  await audit(ctx, "competition.created", "competitions", data!.id, org.id, { title, format, source: "organization_dashboard" });
  revalidatePath("/dashboard/competitions");
  redirect("/dashboard/competitions?ok=created");
}

/** Publish / schedule / close / archive a competition in this organization. */
export async function setOrgCompetitionStatus(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");
  if (!(await canOperate(ctx, org.id, "competitions.edit", "competitions"))) redirect("/dashboard/competitions?e=forbidden");

  const id = String(formData.get("id") ?? "");
  const status = String(formData.get("status") ?? "");
  // Live/paused transitions belong to the host console, not this list action.
  const allowed = ["draft", "published", "scheduled", "ended", "cancelled", "archived"] as const;
  if (!id || !allowed.includes(status as (typeof allowed)[number])) {
    redirect("/dashboard/competitions?e=status");
  }

  const admin = createAdminClient();
  const { data: comp } = await admin
    .from("competitions")
    .select("id, organization_id, status, session_id")
    .eq("id", id)
    .maybeSingle();
  if (!comp || comp.organization_id !== org.id) redirect("/dashboard/competitions?e=missing");

  // Closing a competition also closes its live session, exactly like the
  // platform console does — but never touches an unrelated session.
  if (comp.session_id && ["ended", "cancelled", "archived"].includes(status)) {
    await admin
      .from("quiz_sessions")
      .update({
        status: "ended",
        phase: "completed",
        phase_started_at: new Date().toISOString(),
        question_deadline_at: null,
        ended_at: new Date().toISOString(),
      })
      .eq("id", comp.session_id)
      .neq("status", "ended");
  }
  await admin.from("competitions").update({ status, updated_at: new Date().toISOString() }).eq("id", id).eq("organization_id", org.id);
  await audit(ctx, `competition.status_${status}`, "competitions", id, org.id, { source: "organization_dashboard" });
  revalidatePath("/dashboard/competitions");
  redirect(`/dashboard/competitions?ok=${status}`);
}

/** Remove a draft competition that was created by mistake. */
export async function deleteDraftCompetition(formData: FormData) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");
  if (!(await canOperate(ctx, org.id, "competitions.delete", "competitions"))) redirect("/dashboard/competitions?e=forbidden");

  const id = String(formData.get("id") ?? "");
  const admin = createAdminClient();
  const { data: comp } = await admin
    .from("competitions")
    .select("id, organization_id, status")
    .eq("id", id)
    .maybeSingle();
  if (!comp || comp.organization_id !== org.id) redirect("/dashboard/competitions?e=missing");
  if (comp.status !== "draft") redirect("/dashboard/competitions?e=not_draft");

  await admin.from("competition_access_codes").delete().eq("competition_id", id);
  await admin.from("competitions").delete().eq("id", id).eq("organization_id", org.id);
  await audit(ctx, "competition.deleted", "competitions", id, org.id, { source: "organization_dashboard" });
  revalidatePath("/dashboard/competitions");
  redirect("/dashboard/competitions?ok=deleted");
}

/**
 * Add an event phase to an organization competition (`competition_phases`).
 * Automatically attaches an org-scoped `competition_events` record if the
 * competition does not yet belong to one.
 */
export async function createOrgCompetitionPhase(formData: FormData) {
  const competitionId = String(formData.get("competition_id") ?? "");
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) redirect("/dashboard");

  const admin = createAdminClient();
  const { entitlement } = await getCapabilities(admin, ctx, org.id);
  requireModule(entitlement, "competitions", "/dashboard?e=module");
  requireModule(entitlement, "competition_phases", `/dashboard/competitions/${competitionId}?e=module`);
  if (!(await canOperate(ctx, org.id, "competitions.edit", "competition_phases"))) {
    redirect(`/dashboard/competitions/${competitionId}?e=forbidden`);
  }

  const { data: comp } = await admin
    .from("competitions")
    .select("id, organization_id, title, event_id")
    .eq("id", competitionId)
    .eq("organization_id", org.id)
    .maybeSingle();
  if (!comp) redirect("/dashboard/competitions?e=missing");

  const title = text(formData, "title", 140);
  if (!title) redirect(`/dashboard/competitions/${competitionId}?e=phase_title`);
  // The select's values (qualifier, round, …) are not the database vocabulary.
  // Translate through the canonical table so the row carries a phase_key and a
  // phase_type the CHECK constraints accept — never free text, never a made-up
  // key. An unknown value is refused rather than coerced into a phase the
  // teacher did not ask for.
  const phaseKey = ORG_PHASE_KEY[String(formData.get("phase_type") ?? "")];
  if (!phaseKey) redirect(`/dashboard/competitions/${competitionId}?e=phase_type`);
  const phaseType = PHASE_TYPES[phaseKey];
  const maxQ = Number.parseInt(String(formData.get("max_questions") ?? ""), 10);
  // `max_questions` is NOT NULL > 0 in the schema; an empty field means the
  // canonical default of 20, not a null the constraint would reject.
  const maxQuestions = Number.isFinite(maxQ) && maxQ > 0 ? Math.min(maxQ, 500) : 20;
  const qualificationRule = text(formData, "qualification_rule", 300);

  let eventId = comp.event_id as string | null;
  if (!eventId) {
    const { data: createdEvent, error: evErr } = await admin
      .from("competition_events")
      .insert({
        organization_id: org.id,
        name: comp.title as string,
        // The canonical status vocabulary (see competition_events' CHECK):
        // draft, scheduled, open, completed, archived — "active" was never a
        // valid value, which made this insert fail before the phase was even
        // reached.
        status: "draft",
        created_by: ctx.user.id,
        updated_at: new Date().toISOString(),
      })
      .select("id")
      .single();
    if (evErr || !createdEvent) redirect(`/dashboard/competitions/${competitionId}?e=phase_failed`);
    eventId = createdEvent.id as string;
    await admin
      .from("competitions")
      .update({ event_id: eventId, updated_at: new Date().toISOString() })
      .eq("id", competitionId)
      .eq("organization_id", org.id);
  }

  // Ordering: the next sort position is the highest existing sort + 1 (the
  // same rule the admin tie-breaker action uses), so a deleted phase cannot
  // make the count-based position collide with a row that is still there.
  const { data: lastPhase } = await admin
    .from("competition_event_phases")
    .select("sort")
    .eq("event_id", eventId)
    .order("sort", { ascending: false })
    .limit(1)
    .maybeSingle();
  const sort = Number(lastPhase?.sort ?? 0) + 1;

  // One phase key per event (unique constraint): a second phase of the same
  // kind is refused honestly instead of failing on the insert.
  const { data: existingPhase } = await admin
    .from("competition_event_phases")
    .select("id")
    .eq("event_id", eventId)
    .eq("phase_key", phaseKey)
    .maybeSingle();
  if (existingPhase) redirect(`/dashboard/competitions/${competitionId}?e=phase_exists`);

  const { data: phase, error } = await admin
    .from("competition_event_phases")
    .insert({
      event_id: eventId,
      phase_key: phaseKey,
      phase_type: phaseType,
      title,
      status: "draft",
      max_questions: maxQuestions,
      // NOT NULL in the schema: an empty summary is an empty object, never null.
      qualification_rule: qualificationRule ? { summary: qualificationRule } : {},
      sort,
    })
    .select("id, phase_key, phase_type, sort")
    .single();
  if (error || !phase) redirect(`/dashboard/competitions/${competitionId}?e=phase_failed`);

  await audit(ctx, "competition.phase_created", "competition_event_phases", phase.id as string, org.id, {
    competition_id: competitionId,
    event_id: eventId,
    title,
    phase_type: phaseType,
    source: "organization_dashboard",
  });
  revalidatePath(`/dashboard/competitions/${competitionId}`);
  redirect(`/dashboard/competitions/${competitionId}?ok=phase_created`);
}

