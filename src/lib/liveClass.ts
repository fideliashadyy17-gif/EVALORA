/**
 * EVALORA LIVE CLASS — server core.
 *
 * Every classroom operation is authorized HERE, server-side, before it can
 * touch the database. The database then re-enforces the same rules through
 * RLS (see supabase/migrations/20261217090000_live_class_module.sql): this
 * layer validates *inputs and intent*, RLS validates *visibility*. Neither
 * alone is the security boundary.
 *
 * Hard rules encoded in this file:
 *   • All writes go through the service-role client (clients have zero write
 *     grants on every Live Class table).
 *   • Live chat + whiteboard writes require an ADMITTED participant and a
 *     class whose status is exactly `live` (teachers: `waiting|live`).
 *   • Ending or cancelling a class flips remaining `admitted` participants
 *     to `left` so the approved historical read-only policy applies.
 *   • Recording playback URLs are minted here after an attendance/teacher
 *     check — storage paths, egress ids and internal errors never leave.
 *   • Guest join requires a valid, unexpired, unrevoked invitation token;
 *     possessing a room URL grants nothing.
 */
import "server-only";

import { randomUUID } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { AccessToken, EgressClient, EncodedFileOutput, EncodedFileType, S3Upload, WebhookConfig } from "livekit-server-sdk";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";
import { getLiveKitEnvStatus } from "@/lib/livekit";
import { runtimeEnv } from "@/lib/runtimeEnv";
import {
  CHAT_MAX_LENGTH,
  WB_MAX_PAGES,
  validateWhiteboardDocument,
  type ActionResult,
  type LiveClassParticipantRow,
  type LiveClassRecordingRow,
  type LiveClassRow,
} from "@/lib/liveClassShared";

export type Admin = SupabaseClient;

/** Private Supabase storage bucket for class recordings (created on demand). */
export const RECORDINGS_BUCKET = "live-class-recordings";
export const PLAYBACK_SIGNED_URL_TTL_SECONDS = 300;

/* ── Inputs (zod v4-safe: no .datetime()) ──────────────────────────────── */

const title = z.string().trim().min(1).max(200);
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v && v.length ? v : null));

export const CreateClassInput = z.object({
  organization_id: uuidSchema,
  title,
  description: optionalText(4000),
  format: z.enum(["tutoring", "group"]),
  subject: optionalText(120),
  scheduled_at: z
    .string()
    .trim()
    .max(64)
    .optional()
    .transform((v) => {
      if (!v) return null;
      const ms = Date.parse(v);
      return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
    }),
  duration_minutes: z.coerce.number().int().min(5).max(600).default(60),
});
export type CreateClassInputType = z.infer<typeof CreateClassInput>;

export const CreateInvitationInput = z.object({
  expires_in_hours: z.coerce.number().int().min(1).max(24 * 90).default(24 * 7),
  max_uses: z.coerce.number().int().min(1).max(1000).optional(),
  email: z
    .string()
    .trim()
    .max(320)
    .optional()
    .transform((v) => (v && v.includes("@") ? v : null)),
});

export const JoinClassInput = z.object({
  token: uuidSchema,
  display_name: z.string().trim().min(1).max(120).optional(),
  guest_name: z.string().trim().min(1).max(120).optional(),
});

export const ModerationInput = z.object({
  participant_id: uuidSchema,
  action: z.enum([
    "admit",
    "deny",
    "remove",
    "grant_speak",
    "revoke_speak",
    "grant_video",
    "revoke_video",
    "grant_whiteboard",
    "revoke_whiteboard",
    "lower_hand",
  ]),
});

export const SelfInput = z.object({
  action: z.enum(["hand", "leave"]),
  hand_raised: z.boolean().optional(),
});

export const ChatInput = z.object({
  body: z.string().trim().min(1).max(CHAT_MAX_LENGTH),
});

export const WhiteboardSaveInput = z.object({
  page: z.coerce.number().int().min(1).max(WB_MAX_PAGES),
  document: z.unknown(),
  // 0 is a legitimate base: an absent page row has current version 0, so the
  // first save of a fresh page legitimately carries expected_version 0.
  expected_version: z.coerce.number().int().min(0).optional(),
});

export const StatusInput = z.object({
  action: z.enum(["open", "start", "end", "cancel"]),
});

export const RecordingInput = z.object({
  action: z.enum(["start", "stop", "status"]),
  recording_id: uuidSchema.optional(),
  confirmed: z.boolean().optional(),
});

/* ── Small helpers ─────────────────────────────────────────────────────── */

const fail = <T>(status: number, error: string): ActionResult<T> => ({ ok: false, status, error });

// Host that LiveKit calls back for egress events. Vercel exposes its production host;
// Cloudflare Workers exposes none, so it must come from NEXT_PUBLIC_APP_URL. On Cloudflare the
// production domain is never used as a fallback: a test deploy must not send events to production.
function liveKitWebhookHost(): string {
  const vercelHost = (process.env.VERCEL_PROJECT_PRODUCTION_URL ?? "").trim();
  if (vercelHost) return vercelHost;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").trim();
  if (appUrl) {
    try {
      return new URL(appUrl).host;
    } catch {
      throw new Error("NEXT_PUBLIC_APP_URL is not a valid URL; the LiveKit webhook cannot be set.");
    }
  }
  if (process.env.EVALORA_HOSTING === "cloudflare") {
    throw new Error("NEXT_PUBLIC_APP_URL must be set on Cloudflare; the LiveKit webhook cannot be set.");
  }
  return "evalora-edu.online";
}

export async function loadClass(admin: Admin, classId: string): Promise<LiveClassRow | null> {
  const { data, error } = await admin
    .from("live_classes")
    .select("*")
    .eq("id", classId)
    .maybeSingle();
  if (error) return null;
  return (data as LiveClassRow | null) ?? null;
}

async function loadParticipant(
  admin: Admin,
  classId: string,
  participantId: string,
): Promise<LiveClassParticipantRow | null> {
  const { data } = await admin
    .from("live_class_participants")
    .select("*")
    .eq("id", participantId)
    .eq("class_id", classId)
    .maybeSingle();
  return (data as LiveClassParticipantRow | null) ?? null;
}

function isTeacherParticipant(p: LiveClassParticipantRow): boolean {
  return p.role === "teacher";
}

/** Room-open states where live media + interaction may happen. */
function classIsOpen(status: LiveClassRow["status"]): boolean {
  return status === "waiting" || status === "live";
}

async function appendClassEvent(
  admin: Admin,
  classId: string,
  event: string,
  detail: Record<string, unknown>,
  participantId: string | null = null,
): Promise<void> {
  await admin.from("live_class_events").insert({
    class_id: classId,
    participant_id: participantId,
    event: event.slice(0, 64),
    detail,
  });
}

/* ── Class lifecycle ───────────────────────────────────────────────────── */

export async function createLiveClass(
  admin: Admin,
  input: CreateClassInputType,
  creatorId: string,
): Promise<ActionResult<{ class: LiveClassRow }>> {
  const roomName = `class-${randomUUID()}`;
  const status = input.scheduled_at ? "scheduled" : "draft";
  const { data, error } = await admin
    .from("live_classes")
    .insert({
      organization_id: input.organization_id,
      created_by: creatorId,
      title: input.title,
      description: input.description,
      format: input.format,
      subject: input.subject,
      scheduled_at: input.scheduled_at,
      duration_minutes: input.duration_minutes,
      status,
      room_name: roomName,
      settings: {},
    })
    .select("*")
    .single();
  if (error || !data) return fail(500, "The class could not be created.");
  const row = data as LiveClassRow;

  // The creator is a room participant from birth: admitted, teacher role,
  // with a server-only credential. This is what later authorizes their
  // LiveKit token, chat and whiteboard writes without a separate path.
  const identity = `class-user-${creatorId}`;
  const { data: participant, error: pErr } = await admin
    .from("live_class_participants")
    .insert({
      class_id: row.id,
      user_id: creatorId,
      display_name: "Teacher",
      role: "teacher",
      status: "admitted",
      identity,
      can_speak: true,
      can_video: true,
      can_whiteboard: true,
    })
    .select("*")
    .single();
  if (pErr || !participant) {
    // Roll the class back so a half-created room can never be invited to.
    await admin.from("live_classes").delete().eq("id", row.id);
    return fail(500, "The class could not be created.");
  }
  await admin.from("live_class_participant_credentials").insert({
    participant_id: (participant as LiveClassParticipantRow).id,
    class_id: row.id,
  });
  await appendClassEvent(admin, row.id, "class_created", { format: row.format, status: row.status });
  return { ok: true, class: row };
}

export async function setClassStatus(
  admin: Admin,
  classId: string,
  action: "open" | "start" | "end" | "cancel",
): Promise<ActionResult<{ class: LiveClassRow }>> {
  const row = await loadClass(admin, classId);
  if (!row) return fail(404, "Class not found.");
  const from = row.status;
  const now = new Date().toISOString();

  const transition: Record<string, Partial<LiveClassRow>> = {
    open:
      from === "draft" || from === "scheduled"
        ? { status: "waiting", updated_at: now }
        : {},
    start: from === "waiting" ? { status: "live", started_at: row.started_at ?? now, updated_at: now } : {},
    end:
      from === "waiting" || from === "live"
        ? { status: "completed", ended_at: now, updated_at: now }
        : {},
    cancel:
      from === "draft" || from === "scheduled" || from === "waiting"
        ? { status: "cancelled", ended_at: now, updated_at: now }
        : {},
  };
  const patch = transition[action];
  if (!patch || !patch.status) {
    const allowed =
      action === "open"
        ? "draft or scheduled"
        : action === "start"
          ? "waiting"
          : action === "end"
            ? "waiting or live"
            : "draft, scheduled or waiting";
    return fail(409, `A class that is ${from} cannot be ${action === "end" ? "ended" : `${action}ed`} (allowed: ${allowed}).`);
  }

  const { data, error } = await admin
    .from("live_classes")
    .update(patch)
    .eq("id", classId)
    .select("*")
    .single();
  if (error || !data) return fail(500, "The class status could not be updated.");

  // End/cancel: remaining ADMITTED participants become `left`, which is the
  // exact precondition of can_read_live_class_history (left + completed/
  // cancelled → read-only history) and removes any possibility of continued
  // live interaction after the class is over.
  if (action === "end" || action === "cancel") {
    await admin
      .from("live_class_participants")
      .update({ status: "left", updated_at: now, hand_raised: false })
      .eq("class_id", classId)
      .eq("status", "admitted");
  }
  await appendClassEvent(admin, classId, `class_${action}`, { from, to: patch.status });
  return { ok: true, class: data as LiveClassRow };
}

export async function updateClassSettings(
  admin: Admin,
  classId: string,
  patch: { chat_disabled?: boolean },
): Promise<ActionResult<{ class: LiveClassRow }>> {
  const row = await loadClass(admin, classId);
  if (!row) return fail(404, "Class not found.");
  const settings = { ...(row.settings ?? {}), ...(patch.chat_disabled !== undefined ? { chat_disabled: patch.chat_disabled } : {}) };
  const { data, error } = await admin
    .from("live_classes")
    .update({ settings, updated_at: new Date().toISOString() })
    .eq("id", classId)
    .select("*")
    .single();
  if (error || !data) return fail(500, "Settings could not be saved.");
  return { ok: true, class: data as LiveClassRow };
}

/* ── Invitations ───────────────────────────────────────────────────────── */

export async function createInvitation(
  admin: Admin,
  classId: string,
  creatorId: string,
  input: z.infer<typeof CreateInvitationInput>,
): Promise<ActionResult<{ token: string; expires_at: string; url: string }>> {
  const row = await loadClass(admin, classId);
  if (!row) return fail(404, "Class not found.");
  const expires_at = new Date(Date.now() + input.expires_in_hours * 3600_000).toISOString();
  const { data, error } = await admin
    .from("live_class_invitations")
    .insert({
      class_id: classId,
      expires_at,
      max_uses: input.max_uses ?? null,
      email: input.email,
      created_by: creatorId,
    })
    .select("token, expires_at")
    .single();
  if (error || !data) return fail(500, "The invitation could not be created.");
  const token = (data as { token: string }).token;
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/+$/, "");
  return { ok: true, token, expires_at, url: `${appUrl}/live-class/join/${token}` };
}

export async function revokeInvitation(
  admin: Admin,
  classId: string,
  invitationId: string,
): Promise<ActionResult> {
  const { data, error } = await admin
    .from("live_class_invitations")
    .update({ revoked_at: new Date().toISOString() })
    .eq("id", invitationId)
    .eq("class_id", classId)
    .is("revoked_at", null)
    .select("id")
    .maybeSingle();
  if (error) return fail(500, "The invitation could not be revoked.");
  if (!data) return fail(404, "Invitation not found or already revoked.");
  return { ok: true };
}

/* ── Join (server-side invitation validation) ──────────────────────────── */

export async function joinLiveClass(
  admin: Admin,
  input: z.infer<typeof JoinClassInput>,
  userId: string | null,
  profileName: string | null,
): Promise<
  ActionResult<{ class: LiveClassRow; participant: LiveClassParticipantRow; access_token: string }>
> {
  const { data: invite, error: invErr } = await admin
    .from("live_class_invitations")
    .select("id, class_id, token, expires_at, revoked_at, max_uses, uses")
    .eq("token", input.token)
    .maybeSingle();
  if (invErr || !invite) return fail(404, "This invitation link is not valid.");
  const inv = invite as {
    id: string;
    class_id: string;
    expires_at: string | null;
    revoked_at: string | null;
    max_uses: number | null;
    uses: number;
  };
  if (inv.revoked_at) return fail(410, "This invitation has been revoked.");
  if (inv.expires_at && Date.parse(inv.expires_at) < Date.now())
    return fail(410, "This invitation has expired.");
  if (inv.max_uses !== null && inv.uses >= inv.max_uses)
    return fail(410, "This invitation has already been used the maximum number of times.");

  const row = await loadClass(admin, inv.class_id);
  if (!row) return fail(404, "Class not found.");
  if (row.status === "completed" || row.status === "cancelled")
    return fail(409, "This class has ended.");

  const identity = userId ? `class-user-${userId}` : `class-guest-${randomUUID()}`;
  const displayName =
    input.display_name?.trim() ||
    (userId ? profileName?.trim() || null : null) ||
    input.guest_name?.trim() ||
    null;
  if (!displayName) return fail(400, "A display name is required.");

  const { data: existing } = await admin
    .from("live_class_participants")
    .select("*")
    .eq("class_id", row.id)
    .eq("identity", identity)
    .maybeSingle();
  const current = existing as LiveClassParticipantRow | null;

  if (current && (current.status === "denied" || current.status === "removed"))
    return fail(403, "You are not allowed to join this class.");

  // Target status: admitted stays admitted; waiting stays waiting; a `left`
  // participant rejoining an open class goes back through the waiting room
  // (teacher admission is required again); pre-open joins register as
  // `invited`. A `left` participant of an ended class never reaches here
  // (status check above).
  const open = classIsOpen(row.status);
  let target: LiveClassParticipantRow["status"];
  if (current?.status === "admitted") target = "admitted";
  else if (current?.status === "waiting") target = "waiting";
  else if (current?.status === "left") target = "waiting";
  else target = open ? "waiting" : "invited";

  let participant: LiveClassParticipantRow;
  if (current) {
    const { data: updated, error: uErr } = await admin
      .from("live_class_participants")
      .update({
        status: target,
        display_name: displayName,
        guest_name: userId ? current.guest_name : input.guest_name?.trim() || current.guest_name,
        updated_at: new Date().toISOString(),
      })
      .eq("id", current.id)
      .select("*")
      .single();
    if (uErr || !updated) return fail(500, "Join failed.");
    participant = updated as LiveClassParticipantRow;
  } else {
    const { data: created, error: cErr } = await admin
      .from("live_class_participants")
      .insert({
        class_id: row.id,
        user_id: userId,
        guest_name: userId ? null : input.guest_name?.trim() || displayName,
        display_name: displayName,
        role: "student",
        status: target,
        identity,
      })
      .select("*")
      .single();
    if (cErr || !created) {
      // Unique (class_id, identity) race: re-read and continue.
      const { data: again } = await admin
        .from("live_class_participants")
        .select("*")
        .eq("class_id", row.id)
        .eq("identity", identity)
        .maybeSingle();
      if (!again) return fail(500, "Join failed.");
      participant = again as LiveClassParticipantRow;
    } else {
      participant = created as LiveClassParticipantRow;
    }
  }

  // Single-use accounting (read-then-write; the composite uniqueness of the
  // participant row makes double-join idempotent).
  await admin
    .from("live_class_invitations")
    .update({ uses: inv.uses + 1 })
    .eq("id", inv.id)
    .eq("uses", inv.uses);

  // Server-only credential: the classroom API identity for this participant.
  const { data: cred } = await admin
    .from("live_class_participant_credentials")
    .select("access_token")
    .eq("participant_id", participant.id)
    .maybeSingle();
  let accessToken: string;
  if (cred) {
    accessToken = (cred as { access_token: string }).access_token;
  } else {
    const { data: createdCred, error: credErr } = await admin
      .from("live_class_participant_credentials")
      .insert({ participant_id: participant.id, class_id: row.id })
      .select("access_token")
      .single();
    if (credErr || !createdCred) return fail(500, "Join failed.");
    accessToken = (createdCred as { access_token: string }).access_token;
  }

  await appendClassEvent(
    admin,
    row.id,
    participant.status === "invited" ? "invited_registered" : "participant_joined_lobby",
    { role: participant.role, guest: !userId },
    participant.id,
  );
  return { ok: true, class: row, participant, access_token: accessToken };
}

/** Resolve a classroom access token (server-only credential) to its row. */
export async function resolveLiveClassParticipant(
  admin: Admin,
  accessToken: string,
  classId: string,
): Promise<{ class: LiveClassRow; participant: LiveClassParticipantRow } | null> {
  if (!/^[0-9a-fA-F-]{36}$/.test(accessToken)) return null;
  const { data: cred } = await admin
    .from("live_class_participant_credentials")
    .select("participant_id, class_id, access_token")
    .eq("access_token", accessToken)
    .eq("class_id", classId)
    .maybeSingle();
  if (!cred) return null;
  const participant = await loadParticipant(admin, classId, (cred as { participant_id: string }).participant_id);
  if (!participant) return null;
  const row = await loadClass(admin, classId);
  if (!row) return null;
  return { class: row, participant };
}

/** The creator's teacher participant row (identity `class-user-<uid>`). */
export async function getTeacherParticipant(
  admin: Admin,
  classId: string,
  userId: string,
): Promise<LiveClassParticipantRow | null> {
  const { data } = await admin
    .from("live_class_participants")
    .select("*")
    .eq("class_id", classId)
    .eq("identity", `class-user-${userId}`)
    .maybeSingle();
  return (data as LiveClassParticipantRow | null) ?? null;
}

/* ── Moderation (teacher) ──────────────────────────────────────────────── */

export async function moderateParticipant(
  admin: Admin,
  classId: string,
  input: z.infer<typeof ModerationInput>,
): Promise<ActionResult<{ participant: LiveClassParticipantRow }>> {
  const target = await loadParticipant(admin, classId, input.participant_id);
  if (!target) return fail(404, "Participant not found.");
  if (isTeacherParticipant(target) && input.action !== "lower_hand")
    return fail(400, "Teacher participants cannot be moderated.");
  const now = new Date().toISOString();

  const patch: Partial<LiveClassParticipantRow> = { updated_at: now };
  switch (input.action) {
    case "admit":
      if (target.status !== "waiting" && target.status !== "invited" && target.status !== "denied")
        return fail(409, "Only invited, waiting or denied participants can be admitted.");
      patch.status = "admitted";
      break;
    case "deny":
      if (target.status !== "waiting" && target.status !== "invited")
        return fail(409, "Only invited or waiting participants can be denied.");
      patch.status = "denied";
      break;
    case "remove":
      if (target.status === "left") return fail(409, "Participant already left.");
      patch.status = "removed";
      patch.hand_raised = false;
      break;
    case "grant_speak":
      patch.can_speak = true;
      break;
    case "revoke_speak":
      patch.can_speak = false;
      break;
    case "grant_video":
      patch.can_video = true;
      break;
    case "revoke_video":
      patch.can_video = false;
      break;
    case "grant_whiteboard":
      patch.can_whiteboard = true;
      break;
    case "revoke_whiteboard":
      patch.can_whiteboard = false;
      break;
    case "lower_hand":
      patch.hand_raised = false;
      break;
  }

  const { data, error } = await admin
    .from("live_class_participants")
    .update(patch)
    .eq("id", target.id)
    .eq("class_id", classId)
    .select("*")
    .single();
  if (error || !data) return fail(500, "The participant could not be updated.");
  await appendClassEvent(admin, classId, `moderation_${input.action}`, { participant: target.display_name }, target.id);
  return { ok: true, participant: data as LiveClassParticipantRow };
}

/** Self actions: hand raise / explicit leave (participant token required). */
export async function selfParticipantAction(
  admin: Admin,
  classId: string,
  participant: LiveClassParticipantRow,
  input: z.infer<typeof SelfInput>,
): Promise<ActionResult<{ participant: LiveClassParticipantRow }>> {
  const now = new Date().toISOString();
  if (input.action === "leave") {
    const { data, error } = await admin
      .from("live_class_participants")
      .update({ status: "left", hand_raised: false, last_left_at: now, updated_at: now })
      .eq("id", participant.id)
      .eq("class_id", classId)
      .select("*")
      .single();
    if (error || !data) return fail(500, "Could not leave the class.");
    return { ok: true, participant: data as LiveClassParticipantRow };
  }
  if (participant.status !== "admitted")
    return fail(403, "Only admitted participants can raise a hand.");
  const raised = input.hand_raised ?? !participant.hand_raised;
  const { data, error } = await admin
    .from("live_class_participants")
    .update({ hand_raised: raised, updated_at: now })
    .eq("id", participant.id)
    .eq("class_id", classId)
    .select("*")
    .single();
  if (error || !data) return fail(500, "Could not update hand state.");
  return { ok: true, participant: data as LiveClassParticipantRow };
}

/* ── Chat (server-side admitted + live gate, mirrors lcm_select) ───────── */

export async function sendClassMessage(
  admin: Admin,
  classId: string,
  participant: LiveClassParticipantRow,
  body: string,
): Promise<ActionResult<{ id: string; created_at: string }>> {
  const row = await loadClass(admin, classId);
  if (!row) return fail(404, "Class not found.");
  const trimmed = body.trim();
  if (!trimmed || trimmed.length > CHAT_MAX_LENGTH) return fail(400, "Message length is invalid.");

  if (isTeacherParticipant(participant)) {
    if (!classIsOpen(row.status))
      return fail(409, "Chat is only available while the class is open.");
  } else {
    if (participant.status !== "admitted") return fail(403, "You must be admitted to use chat.");
    if (row.status !== "live") return fail(403, "Chat is only available while the class is live.");
    if ((row.settings as Record<string, unknown>)?.chat_disabled === true)
      return fail(403, "The teacher has disabled chat for this class.");
  }

  const { data, error } = await admin
    .from("live_class_messages")
    .insert({ class_id: classId, participant_id: participant.id, body: trimmed })
    .select("id, created_at")
    .single();
  if (error || !data) return fail(500, "The message could not be sent.");
  return { ok: true, ...(data as { id: string; created_at: string }) };
}

/* ── Whiteboard (server-side permission + versioned persistence) ───────── */

export async function saveWhiteboardPage(
  admin: Admin,
  classId: string,
  participant: LiveClassParticipantRow,
  page: number,
  rawDocument: unknown,
  expectedVersion?: number,
): Promise<ActionResult<{ version: number; updated_at: string }>> {
  const row = await loadClass(admin, classId);
  if (!row) return fail(404, "Class not found.");

  if (isTeacherParticipant(participant)) {
    if (row.status === "completed" || row.status === "cancelled")
      return fail(409, "The class has ended; the whiteboard is read-only.");
  } else {
    if (participant.status !== "admitted")
      return fail(403, "You must be admitted to use the whiteboard.");
    if (row.status !== "live")
      return fail(403, "The whiteboard is only available while the class is live.");
    if (!participant.can_whiteboard)
      return fail(403, "The teacher has not granted you whiteboard access.");
  }

  const validated = validateWhiteboardDocument(rawDocument);
  if (!validated.ok) return fail(400, validated.error);

  const { data: existing } = await admin
    .from("live_class_whiteboard_documents")
    .select("version")
    .eq("class_id", classId)
    .eq("page", page)
    .maybeSingle();
  const currentVersion = (existing as { version: number } | null)?.version ?? 0;
  if (expectedVersion !== undefined && expectedVersion !== currentVersion)
    return fail(409, "The whiteboard changed since you loaded it.");

  const nextVersion = currentVersion + 1;
  const now = new Date().toISOString();
  const { error } = await admin.from("live_class_whiteboard_documents").upsert(
    {
      class_id: classId,
      page,
      document: validated.document,
      version: nextVersion,
      updated_by: participant.user_id,
      updated_at: now,
    },
    { onConflict: "class_id,page" },
  );
  if (error) return fail(500, "The whiteboard could not be saved.");
  return { ok: true, version: nextVersion, updated_at: now };
}

/* ── LiveKit room token (grants follow moderation flags) ───────────────── */

export async function mintLiveClassRoomToken(input: {
  classRow: LiveClassRow;
  participant: LiveClassParticipantRow;
}): Promise<
  ActionResult<{ token: string; serverUrl: string; roomName: string; identity: string; canPublish: boolean }>
> {
  const env = getLiveKitEnvStatus();
  if (!env.configured || !env.wsUrl)
    return fail(503, "Live Class audio/video is not configured on this deployment.");
  const { classRow, participant } = input;

  if (!classIsOpen(classRow.status))
    return fail(409, "This class is not open for joining right now.");
  if (!isTeacherParticipant(participant) && participant.status !== "admitted")
    return fail(403, "You must be admitted before entering the room.");

  const creds = readCredentialsOrUndefined();
  if (!creds) return fail(503, "Live Class audio/video is not configured on this deployment.");

  const isTeacher = isTeacherParticipant(participant);
  const canPublish = isTeacher || participant.can_speak || participant.can_video;
  const sources: number[] = [];
  // TrackSource proto numbering: 1=camera, 2=microphone, 3=screen share,
  // 4=screen-share audio.
  if (isTeacher || participant.can_video) sources.push(1, 3, 4);
  if (isTeacher || participant.can_speak) sources.push(2);

  const ttlSeconds = Math.min(4 * 3600, Math.max(600, classRow.duration_minutes * 60 + 1800));
  const at = new AccessToken(creds.apiKey, creds.apiSecret, {
    identity: participant.identity,
    name: participant.display_name,
    ttl: ttlSeconds,
  });
  at.addGrant({
    roomJoin: true,
    roomCreate: false,
    room: classRow.room_name,
    canPublish,
    canPublishSources: sources,
    canSubscribe: true,
    canPublishData: true,
  });
  const token = await at.toJwt();
  return {
    ok: true,
    token,
    serverUrl: env.wsUrl,
    roomName: classRow.room_name,
    identity: participant.identity,
    canPublish,
  };
}

function readCredentialsOrUndefined(): { apiKey: string; apiSecret: string } | null {
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim();
  if (!apiKey || !apiSecret) return null;
  return { apiKey, apiSecret };
}

/* ── Recording (full Egress integration + honest degrade) ──────────────── */

export interface EgressEnvReport {
  configured: boolean;
  missing: string[];
  setup: string[];
  /** Which storage-auth path this deployment will use for Egress uploads. */
  mode: "s3-env" | "supabase-session" | "none";
}

/**
 * Supabase Storage's S3 gateway accepts AWS session-token credentials where
 * access_key_id = project ref, secret_access_key = the (public) anon key and
 * session_token = any valid project JWT. The service-role JWT already present
 * on this deployment never expires and bypasses RLS, so recordings upload
 * into the private bucket with ZERO additional stored secrets: everything is
 * derived from credentials the app already runs with.
 */
function supabaseSessionS3Config():
  | { accessKey: string; secret: string; sessionToken: string; region: string; endpoint: string; bucket: string }
  | null {
  const url = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim();
  const anon = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  const service = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (!url || !anon || !service) return null;
  let ref = "";
  try {
    ref = new URL(url).hostname.split(".")[0];
  } catch {
    return null;
  }
  if (!ref) return null;
  return {
    accessKey: ref,
    secret: anon,
    sessionToken: service,
    region: (process.env.LIVEKIT_EGRESS_S3_REGION ?? "").trim() || "eu-west-3",
    endpoint: `https://${ref}.storage.supabase.co/storage/v1/s3`,
    bucket: (process.env.LIVEKIT_EGRESS_S3_BUCKET ?? "").trim() || RECORDINGS_BUCKET,
  };
}

/**
 * Honest Egress/storage configuration probe. Nothing is claimed as working
 * until these exist; the exact setup steps are surfaced to the teacher and
 * repeated in the delivery report. Two supported paths: explicit S3 keys in
 * the environment, or the Supabase session-token derivation above.
 */
export function egressEnvStatus(): EgressEnvReport {
  const required: Record<string, string> = {
    LIVEKIT_EGRESS_S3_ENDPOINT: "S3-compatible endpoint (Supabase: https://<ref>.supabase.co/storage/v1/s3)",
    LIVEKIT_EGRESS_S3_BUCKET: `destination bucket (Supabase storage bucket "${RECORDINGS_BUCKET}")`,
    LIVEKIT_EGRESS_S3_ACCESS_KEY_ID: "S3 access key id",
    LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY: "S3 secret access key",
  };
  const env = runtimeEnv();
  const legacyMissing = Object.keys(required).filter((k) => !(env[k] ?? "").trim());
  if (legacyMissing.length === 0) {
    return {
      configured: true,
      missing: [],
      mode: "s3-env",
      setup: [`Egress uploads use the explicit ${RECORDINGS_BUCKET} S3 credentials from the server environment.`],
    };
  }
  if (supabaseSessionS3Config()) {
    return {
      configured: true,
      missing: [],
      mode: "supabase-session",
      setup: [
        `Egress uploads use Supabase Storage S3 session-token auth derived from this project's existing Supabase credentials (bucket "${RECORDINGS_BUCKET}", no extra storage secrets).`,
      ],
    };
  }
  const sessionMissing = ["NEXT_PUBLIC_SUPABASE_URL", "NEXT_PUBLIC_SUPABASE_ANON_KEY", "SUPABASE_SERVICE_ROLE_KEY"].filter(
    (k) => !(env[k] ?? "").trim(),
  );
  const setup = Object.entries(required)
    .map(([k, why]) => `${k} — ${why}`)
    .concat([
      `Alternatively, keep NEXT_PUBLIC_SUPABASE_URL / NEXT_PUBLIC_SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY present so storage auth is derived automatically (Supabase session-token mode).`,
      `The private Supabase storage bucket "${RECORDINGS_BUCKET}" must exist (created automatically on first recording start).`,
      "Re-deploy so the server environment picks up the configuration.",
    ]);
  return { configured: false, missing: [...legacyMissing, ...sessionMissing], mode: "none", setup };
}

async function ensureRecordingsBucket(admin: Admin): Promise<void> {
  try {
    await admin.storage.createBucket(RECORDINGS_BUCKET, { public: false });
  } catch {
    // Already exists — idempotent.
  }
}

export type StartRecordingResult =
  | { ok: true; recording: LiveClassRecordingRow }
  | { ok: false; status: number; error: string; setup?: string[] };

export async function startClassRecording(
  admin: Admin,
  classId: string,
  teacherId: string,
  confirmed: boolean,
): Promise<StartRecordingResult> {
  if (!confirmed)
    return { ok: false, status: 400, error: "Recording requires explicit consent confirmation: participants must be notified before recording starts." };
  const row = await loadClass(admin, classId);
  if (!row) return { ok: false, status: 404, error: "Class not found." };
  if (row.status !== "live")
    return { ok: false, status: 409, error: "Recording only starts while the class is live." };

  const env = egressEnvStatus();
  if (!env.configured)
    return {
      ok: false,
      status: 503,
      error: "Recording requires external configuration (LiveKit Egress + storage credentials are not present on this deployment).",
      setup: env.setup,
    };

  const { data: existing } = await admin
    .from("live_class_recordings")
    .select("id, status")
    .eq("class_id", classId)
    .in("status", ["starting", "active"])
    .maybeSingle();
  if (existing) return fail(409, "This class is already being recorded.");

  await ensureRecordingsBucket(admin);

  const egressId = randomUUID();
  const filepath = `${classId}/${egressId}.mp4`;
  const httpUrl = getLiveKitEnvStatus().httpUrl;
  if (!httpUrl) return fail(503, "LiveKit server URL configuration is invalid.");

  try {
    const egress = new EgressClient(
      httpUrl,
      process.env.LIVEKIT_API_KEY!,
      process.env.LIVEKIT_API_SECRET!,
    );
    const explicitS3 =
      (process.env.LIVEKIT_EGRESS_S3_ENDPOINT ?? "").trim() &&
      (process.env.LIVEKIT_EGRESS_S3_ACCESS_KEY_ID ?? "").trim() &&
      (process.env.LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY ?? "").trim()
        ? {
            accessKey: process.env.LIVEKIT_EGRESS_S3_ACCESS_KEY_ID!,
            secret: process.env.LIVEKIT_EGRESS_S3_SECRET_ACCESS_KEY!,
            region: (process.env.LIVEKIT_EGRESS_S3_REGION ?? "").trim() || "us-east-1",
            endpoint: (process.env.LIVEKIT_EGRESS_S3_ENDPOINT ?? "").trim(),
            bucket: (process.env.LIVEKIT_EGRESS_S3_BUCKET ?? "").trim() || RECORDINGS_BUCKET,
          }
        : null;
    const s3cfg = explicitS3 ?? supabaseSessionS3Config();
    if (!s3cfg) return fail(503, "Storage credentials for Egress are not configured.");
    const output = new EncodedFileOutput({
      fileType: EncodedFileType.MP4,
      filepath,
      disableManifest: false,
      output: {
        case: "s3",
        value: new S3Upload({
          ...s3cfg,
          forcePathStyle: true,
          metadata: {},
          tagging: "",
          contentDisposition: "",
        }),
      },
    });
    // Egress lifecycle events (egress_started / egress_ended / egress_error)
    // are delivered to this request's own webhook — signed with this
    // project's API key — so recording state advances even when no
    // project-level webhook is configured in LiveKit Cloud.
    const webhookUrl = `https://${liveKitWebhookHost()}/api/livekit/webhook`;
    const info = await egress.startRoomCompositeEgress(row.room_name, output, {
      webhooks: [new WebhookConfig({ url: webhookUrl, signingKey: (process.env.LIVEKIT_API_KEY ?? "").trim() })],
    });
    const realEgressId = info.egressId || egressId;
    const { data, error } = await admin
      .from("live_class_recordings")
      .insert({
        class_id: classId,
        egress_id: realEgressId,
        status: "starting",
        storage_path: filepath,
        created_by: teacherId,
        started_at: new Date().toISOString(),
      })
      .select("*")
      .single();
    if (error || !data) return fail(500, "The recording could not be registered.");
    await appendClassEvent(admin, classId, "recording_started", { consent_confirmed: true }, null);
    return { ok: true, recording: data as LiveClassRecordingRow };
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 500) : "Egress failed to start.";
    await admin.from("live_class_recordings").insert({
      class_id: classId,
      egress_id: null,
      status: "failed",
      error: message,
      created_by: teacherId,
    });
    await appendClassEvent(admin, classId, "recording_failed", { error: message }, null);
    return fail(502, `The recording could not start: ${message}`);
  }
}

export async function stopClassRecording(
  admin: Admin,
  classId: string,
  recordingId: string,
): Promise<ActionResult<{ recording: LiveClassRecordingRow }>> {
  const { data } = await admin
    .from("live_class_recordings")
    .select("*")
    .eq("id", recordingId)
    .eq("class_id", classId)
    .maybeSingle();
  const row = data as LiveClassRecordingRow | null;
  if (!row) return fail(404, "Recording not found.");
  if (row.status !== "starting" && row.status !== "active")
    return fail(409, "This recording is not active.");
  if (!row.egress_id) return fail(409, "This recording has no active egress.");

  const httpUrl = getLiveKitEnvStatus().httpUrl;
  const creds = readCredentialsOrUndefined();
  if (!httpUrl || !creds) return fail(503, "LiveKit is not configured on this deployment.");
  try {
    const egress = new EgressClient(httpUrl, creds.apiKey, creds.apiSecret);
    await egress.stopEgress(row.egress_id);
  } catch (err) {
    const message = err instanceof Error ? err.message.slice(0, 300) : "stop failed";
    return fail(502, `The recording could not be stopped: ${message}`);
  }
  const { data: updated, error } = await admin
    .from("live_class_recordings")
    .update({ status: "processing", updated_at: new Date().toISOString() })
    .eq("id", row.id)
    .select("*")
    .single();
  if (error || !updated) return fail(500, "The recording state could not be updated.");
  await appendClassEvent(admin, classId, "recording_stopped", { recording_id: row.id }, null);
  return { ok: true, recording: updated as LiveClassRecordingRow };
}

/* ── Playback authorization (attendance OR teacher) ────────────────────── */

export async function getClassPlaybackUrl(
  admin: Admin,
  classId: string,
  recordingId: string,
  requester: { userId: string | null; canTeach: boolean; participantId?: string | null },
): Promise<ActionResult<{ url: string; expires_in_seconds: number; recording_id: string; status: string }>> {
  if (requester.canTeach) {
    // Teachers/admins manage recordings — fall through to the signed URL.
  } else {
    // Verified attendance required: same semantics as has_attended_live_class.
    // Identity comes from the session (signed-in student) or the participant
    // credential (guest) — both are resolved SERVER-side, never from the body.
    let p: { id: string; status: string } | null = null;
    if (requester.participantId) {
      const { data } = await admin
        .from("live_class_participants")
        .select("id, status")
        .eq("class_id", classId)
        .eq("id", requester.participantId)
        .maybeSingle();
      p = (data as { id: string; status: string } | null) ?? null;
    } else if (requester.userId) {
      const { data } = await admin
        .from("live_class_participants")
        .select("id, status")
        .eq("class_id", classId)
        .eq("user_id", requester.userId)
        .maybeSingle();
      p = (data as { id: string; status: string } | null) ?? null;
    } else {
      return fail(401, "Sign in required.");
    }
    if (!p || (p.status !== "admitted" && p.status !== "left"))
      return fail(403, "Playback requires verified attendance in this class.");
    const { data: att } = await admin
      .from("live_class_attendance")
      .select("joins, first_joined_at, last_left_at")
      .eq("participant_id", p.id)
      .maybeSingle();
    const a = att as { joins: number; first_joined_at: string | null; last_left_at: string | null } | null;
    if (!a || a.joins < 1 || !(a.first_joined_at || a.last_left_at))
      return fail(403, "Playback requires verified attendance in this class.");
  }

  const { data } = await admin
    .from("live_class_recordings")
    .select("id, class_id, status, storage_path")
    .eq("id", recordingId)
    .eq("class_id", classId)
    .maybeSingle();
  const rec = data as { id: string; class_id: string; status: string; storage_path: string | null } | null;
  if (!rec) return fail(404, "Recording not found.");
  if (rec.status !== "completed") return fail(409, "This recording is not ready yet.");
  if (!rec.storage_path) return fail(404, "This recording has no stored media.");

  await ensureRecordingsBucket(admin);
  const { data: signed, error } = await admin.storage
    .from(RECORDINGS_BUCKET)
    .createSignedUrl(rec.storage_path, PLAYBACK_SIGNED_URL_TTL_SECONDS);
  if (error || !signed?.signedUrl)
    return fail(404, "The recording file is not available.");
  // Deliberately returns ONLY the short-lived URL — never storage_path,
  // egress_id, error, bucket names or signing internals.
  return {
    ok: true,
    url: signed.signedUrl,
    expires_in_seconds: PLAYBACK_SIGNED_URL_TTL_SECONDS,
    recording_id: rec.id,
    status: rec.status,
  };
}

/* ── Webhook side-effects (attendance, egress lifecycle, auto-end) ─────── */

export interface ClassWebhookPayload {
  event: string;
  room?: { name?: string } | null;
  participant?: { identity?: string; name?: string } | null;
  egressId?: string;
  startedAt?: number | string;
  endedAt?: number | string;
  fileResults?: { filename?: string; duration?: number | string }[];
  error?: string;
}

/**
 * Applied ONLY after WebhookReceiver signature verification (route layer).
 * Failure to record never fails the webhook (LiveKit would retry and
 * duplicate joins) — matches the existing exam-room webhook contract.
 */
export async function applyClassWebhook(admin: Admin, payload: ClassWebhookPayload): Promise<void> {
  const roomName = payload.room?.name ?? "";
  if (!roomName.startsWith("class-")) return;
  const { data: classRow } = await admin
    .from("live_classes")
    .select("*")
    .eq("room_name", roomName)
    .maybeSingle();
  const row = classRow as LiveClassRow | null;
  if (!row) return; // No token was ever issued through EVALORA for this room.
  const now = new Date().toISOString();

  const identity = payload.participant?.identity ?? "";
  let participant: LiveClassParticipantRow | null = null;
  if (identity.startsWith("class-")) {
    const { data } = await admin
      .from("live_class_participants")
      .select("*")
      .eq("class_id", row.id)
      .eq("identity", identity)
      .maybeSingle();
    participant = (data as LiveClassParticipantRow | null) ?? null;
  }

  if (payload.event === "participant_joined" && participant) {
    const { data: att } = await admin
      .from("live_class_attendance")
      .select("*")
      .eq("participant_id", participant.id)
      .maybeSingle();
    if (att) {
      await admin
        .from("live_class_attendance")
        .update({
          joins: (att as { joins: number }).joins + 1,
          last_left_at: null,
          updated_at: now,
        })
        .eq("participant_id", participant.id);
    } else {
      await admin.from("live_class_attendance").insert({
        class_id: row.id,
        participant_id: participant.id,
        joins: 1,
        first_joined_at: now,
      });
    }
    if (!participant.first_joined_at) {
      await admin
        .from("live_class_participants")
        .update({ first_joined_at: now, updated_at: now })
        .eq("id", participant.id);
    }
  }

  if (payload.event === "participant_left" && participant) {
    await admin
      .from("live_class_attendance")
      .update({ last_left_at: now, updated_at: now })
      .eq("participant_id", participant.id);
    await admin
      .from("live_class_participants")
      .update({ last_left_at: now, updated_at: now })
      .eq("id", participant.id);
  }

  // Egress lifecycle → recording rows (internal fields stay server-side).
  if (payload.event.startsWith("egress_") && payload.egressId) {
    const { data: rec } = await admin
      .from("live_class_recordings")
      .select("*")
      .eq("egress_id", payload.egressId)
      .maybeSingle();
    const recording = rec as LiveClassRecordingRow | null;
    if (recording) {
      if (payload.event === "egress_started") {
        await admin
          .from("live_class_recordings")
          .update({ status: "active", started_at: recording.started_at ?? now, updated_at: now })
          .eq("id", recording.id);
      } else if (payload.event === "egress_ended") {
        const durationRaw = payload.fileResults?.[0]?.duration;
        const duration =
          durationRaw !== undefined && durationRaw !== null && Number.isFinite(Number(durationRaw))
            ? Math.max(0, Math.round(Number(durationRaw)))
            : recording.started_at
              ? Math.max(0, Math.round((Date.now() - Date.parse(recording.started_at)) / 1000))
              : null;
        await admin
          .from("live_class_recordings")
          .update({
            status: "completed",
            completed_at: now,
            duration_seconds: duration,
            error: null,
            updated_at: now,
          })
          .eq("id", recording.id);
      } else if (payload.event === "egress_error" || payload.event === "egress_aborted") {
        await admin
          .from("live_class_recordings")
          .update({ status: "failed", error: (payload.error ?? "Egress failed.").slice(0, 500), updated_at: now })
          .eq("id", recording.id);
      }
    }
  }

  if (payload.event === "room_finished" && row.status === "live") {
    // The room is gone: close the class for everyone. Flips admitted → left
    // so historical read-only access applies exactly as if the teacher had
    // pressed End.
    await admin
      .from("live_classes")
      .update({ status: "completed", ended_at: now, updated_at: now })
      .eq("id", row.id)
      .eq("status", "live");
    await admin
      .from("live_class_participants")
      .update({ status: "left", hand_raised: false, updated_at: now })
      .eq("class_id", row.id)
      .eq("status", "admitted");
  }

  await admin.from("live_class_events").insert({
    class_id: row.id,
    participant_id: participant?.id ?? null,
    event: payload.event.slice(0, 64),
    detail: { source: "livekit_webhook", egress_id: payload.egressId ?? null },
  });
}
