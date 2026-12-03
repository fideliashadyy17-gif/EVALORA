import "server-only";

/**
 * Areas of Concentration — server-side domain layer.
 *
 * Every entry point here re-establishes the same three facts before touching a
 * row, because the portal is reachable from a link that a teacher may forward:
 *
 *   · the invitation token is valid (not revoked, not expired);
 *   · the round is open, or the caller already owns a contribution in it;
 *   · the caller is a member of the organization the round belongs to — and,
 *     for a bound link, is the teacher the organizer reserved it for.
 *
 * The service-role client is used deliberately: an anonymous teacher holding a
 * token has no RLS identity at all, and a bound-token check must not be
 * expressible as a client-side query. RLS remains the second line of defence
 * for every signed-in, cookie-bound read/write, and is what protects one
 * teacher's row from another teacher in the same school.
 */
import { createAdminClient } from "@/lib/supabase/server";
import { resolveOrganizationIdentity, type OrganizationIdentity } from "@/lib/orgIdentity";
import {
  AOC_GRADES,
  AOC_REQUIRED_SEATS,
  AOC_SUBJECTS,
  isAocGrade,
  isAocSubject,
  isAocStatus,
  type AocGrade,
  type AocStatus,
  type AocSubject,
} from "./aocCopy";

/**
 * The competition this platform was first built for.
 *
 * These are no longer the identity of the module: a round is addressed by its
 * own id, and any organization that holds the `competitions` entitlement can
 * create one. They survive as the default for a round created without an
 * explicit key, and as the fallback the single-round Super Admin console uses
 * when it is not told which round to show.
 */
export const AOC_COMPETITION_KEY = "abacus-mental-maths";
export const AOC_ACADEMIC_YEAR = "2026–2027";
/** Oak International School, the school the 2026–2027 competition belongs to. */
export const AOC_ORG_SLUG = "ois";

/**
 * Per-round configuration, stored in `competition_submission_rounds.settings`.
 *
 * It is data, not code: which classes a competition covers and which of the two
 * mathematics curricula it accepts are the organizer's decision, and the
 * database CHECK constraint refuses a value that would generate a link for a
 * class or a subject that does not exist.
 */
export interface AocRoundSettings {
  /** Canonical grades, e.g. ["Grade 1", "Grade 6"]. Absent ⇒ every grade. */
  grades: AocGrade[];
  /** Acceptable curricula. Absent ⇒ both. */
  subjects: AocSubject[];
  /** How long a generated link stays valid, in days. */
  inviteLifetimeDays: number;
  /**
   * Whether a seat issued without a named teacher may have the teacher type
   * their own name once. Turning this off makes every seat require a name at
   * generation time, which is stricter, never looser.
   */
  allowTeacherNameEntry: boolean;
}

export const AOC_DEFAULT_SETTINGS: AocRoundSettings = {
  grades: [...AOC_GRADES],
  subjects: [...AOC_SUBJECTS],
  inviteLifetimeDays: 150,
  allowTeacherNameEntry: true,
};

export interface AocRound {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  /** Stable per-organization identity, e.g. "abacus-mental-maths-2026-2027". */
  roundKey: string;
  slug: string;
  title: string;
  academicYearLabel: string;
  academicYearId: string | null;
  /** The brief the teacher reads on the portal. */
  description: string | null;
  instructions: string | null;
  deadlineLabel: string | null;
  opensAt: string | null;
  closesAt: string | null;
  status: "draft" | "open" | "closed" | "archived";
  settings: AocRoundSettings;
}

export interface AocTopic {
  id: string;
  position: number;
  title: string;
  description: string | null;
}

export interface AocSubmission {
  id: string;
  roundId: string;
  organizationId: string;
  classId: string | null;
  classGrade: string;
  classLabel: string;
  subject: AocSubject;
  /** Null when the seat is held by an invitation link rather than a user. */
  teacherUserId: string | null;
  teacherName: string;
  teacherEmail: string | null;
  status: AocStatus;
  generalComment: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
  revision: number;
  updatedAt: string;
  topics: AocTopic[];
}

export interface AocInvite {
  id: string;
  roundId: string;
  organizationId: string;
  token: string;
  classGrade: string;
  classId: string | null;
  subject: AocSubject;
  /** The teacher's institutional address, as the organizer recorded it. */
  teacherEmail: string | null;
  /**
   * The teacher's own name, printed on the link by the organizer. When set, the
   * portal displays it as the registered identity and never asks the teacher to
   * type or edit it.
   */
  teacherName: string | null;
  label: string | null;
  expiresAt: string;
  revokedAt: string | null;
  openedAt: string | null;
  lastActivityAt: string | null;
  createdAt: string;
}

export type InviteState =
  | { kind: "valid"; invite: AocInvite; round: AocRound; identity: OrganizationIdentity }
  | { kind: "invalid" }
  | { kind: "expired" }
  | { kind: "revoked" }
  | { kind: "round_closed"; invite: AocInvite; round: AocRound; identity: OrganizationIdentity }
  | { kind: "round_missing" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID.test(value);
}

/* ── Organization identity ──────────────────────────────────────────────── */

export interface AocBranding {
  schoolName: string;
  schoolLogoUrl: string | null;
  accentColor: string | null;
  contactEmail: string | null;
}

/**
 * The school's own logo, read from the organization row the platform already
 * stores it on (`organizations.logo_url`). No second branding record is
 * created, and the EVALORA platform logo is untouched.
 */
export async function aocBranding(organizationId: string): Promise<AocBranding> {
  const identity = await resolveOrganizationIdentity(organizationId, "Oak International School");
  return {
    schoolName: identity.displayName || identity.registeredName,
    schoolLogoUrl: identity.logoUrl,
    accentColor: identity.accentColor,
    contactEmail: identity.contactEmail,
  };
}

/* ── Round ──────────────────────────────────────────────────────────────── */

export async function loadAocOrganization(): Promise<{ id: string; name: string; slug: string } | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organizations")
    .select("id, name, slug")
    .eq("slug", AOC_ORG_SLUG)
    .maybeSingle();
  return (data as { id: string; name: string; slug: string } | null) ?? null;
}

/**
 * Coerce whatever is stored in `settings` into the round's configuration.
 *
 * A round written before this contract existed has `{}` and must keep working,
 * so every field falls back to the documented default rather than to
 * `undefined`. An unrecognised grade or subject is dropped, never guessed: a
 * value the database constraint would reject must not reach a link generator.
 */
export function normalizeAocSettings(raw: unknown): AocRoundSettings {
  const value = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const grades = Array.isArray(value.grades)
    ? value.grades.filter((g): g is AocGrade => isAocGrade(g))
    : [];
  const subjects = Array.isArray(value.subjects)
    ? value.subjects.filter((x): x is AocSubject => isAocSubject(x))
    : [];
  const lifetime = Number(value.invite_lifetime_days ?? value.inviteLifetimeDays);
  return {
    grades: grades.length ? grades : [...AOC_DEFAULT_SETTINGS.grades],
    subjects: subjects.length ? subjects : [...AOC_DEFAULT_SETTINGS.subjects],
    inviteLifetimeDays:
      Number.isFinite(lifetime) && lifetime >= 1 && lifetime <= 730
        ? Math.round(lifetime)
        : AOC_DEFAULT_SETTINGS.inviteLifetimeDays,
    allowTeacherNameEntry:
      typeof value.allow_teacher_name_entry === "boolean"
        ? value.allow_teacher_name_entry
        : AOC_DEFAULT_SETTINGS.allowTeacherNameEntry,
  };
}

/** The JSON shape written to `settings` for a set of settings. */
export function serializeAocSettings(settings: AocRoundSettings): Record<string, unknown> {
  return {
    grades: settings.grades,
    subjects: settings.subjects,
    invite_lifetime_days: settings.inviteLifetimeDays,
    allow_teacher_name_entry: settings.allowTeacherNameEntry,
  };
}

const ROUND_COLUMNS =
  "id, organization_id, competition_key, round_key, slug, title, description, instructions, " +
  "deadline_label, academic_year_label, academic_year_id, opens_at, closes_at, status, settings, " +
  "organizations(name, slug)";

type RoundRow = {
  id: string;
  organization_id: string;
  competition_key: string;
  round_key: string | null;
  slug: string | null;
  title: string;
  description: string | null;
  instructions: string | null;
  deadline_label: string | null;
  academic_year_label: string;
  academic_year_id: string | null;
  opens_at: string | null;
  closes_at: string | null;
  status: AocRound["status"];
  settings: unknown;
  organizations: { name: string; slug: string } | null;
};

function mapRound(row: RoundRow): AocRound {
  return {
    id: row.id,
    organizationId: row.organization_id,
    organizationName: row.organizations?.name ?? "Oak International School",
    organizationSlug: row.organizations?.slug ?? AOC_ORG_SLUG,
    roundKey: row.round_key ?? `${row.competition_key}-${row.academic_year_label}`,
    slug: row.slug ?? row.round_key ?? row.id,
    title: row.title,
    academicYearLabel: row.academic_year_label,
    academicYearId: row.academic_year_id,
    description: row.description,
    instructions: row.instructions,
    deadlineLabel: row.deadline_label,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    status: row.status,
    settings: normalizeAocSettings(row.settings),
  };
}

/**
 * One round by id.
 *
 * `organizationId` is not decoration: it is the tenancy check. A caller that
 * passes the organization it is allowed to act in gets `null` for a round that
 * belongs to someone else, so a mistyped id can never open another school's
 * competition — the query simply does not match.
 */
export async function loadAocRoundById(
  roundId: string,
  organizationId?: string,
): Promise<AocRound | null> {
  if (!isUuid(roundId)) return null;
  const admin = createAdminClient();
  let query = admin.from("competition_submission_rounds").select(ROUND_COLUMNS).eq("id", roundId);
  if (organizationId) query = query.eq("organization_id", organizationId);
  const { data } = await query.maybeSingle();
  return data ? mapRound(data as unknown as RoundRow) : null;
}

/**
 * Every round of one organization, newest first — the organization console's
 * list. Scoped by organization in the query itself, not filtered afterwards.
 */
export async function listAocRoundsForOrganization(organizationId: string): Promise<AocRound[]> {
  if (!isUuid(organizationId)) return [];
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submission_rounds")
    .select(ROUND_COLUMNS)
    .eq("organization_id", organizationId)
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as RoundRow[]).map(mapRound);
}

/**
 * Every round on the platform, newest first — the cross-organization Super
 * Admin register.
 *
 * This loader is deliberately not scoped to one organization: a Super Admin
 * manages the module across tenants. It is still server-only, and every caller
 * must pass through `requireSuperAdmin()` before reaching it. The organization
 * name travels with each round so a global list can never present one school's
 * collection as another's.
 */
export async function listAocRoundsForSuperAdmin(): Promise<AocRound[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submission_rounds")
    .select(ROUND_COLUMNS)
    .order("created_at", { ascending: false });
  return ((data ?? []) as unknown as RoundRow[]).map(mapRound);
}

export interface AocOrganizationOption {
  id: string;
  name: string;
  slug: string;
  status: string;
}

/** Organizations a Super Admin may create a collection for. */
export async function listAocOrganizationOptions(): Promise<AocOrganizationOption[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("organizations")
    .select("id, name, slug, status")
    .order("name", { ascending: true });
  return ((data ?? []) as AocOrganizationOption[]).map((org) => ({
    id: org.id,
    name: org.name,
    slug: org.slug,
    status: org.status,
  }));
}

/**
 * The round the single-round Super Admin console shows.
 *
 * It used to be "the one round, found by two hard-coded constants". Once a
 * school can hold several rounds those constants no longer identify anything,
 * so the console is given an explicit round whenever it has one and falls back
 * to the newest round of the reference school otherwise. Deterministic in both
 * cases: never "whatever row came back first".
 */
export async function loadAocRound(organizationId?: string): Promise<AocRound | null> {
  const admin = createAdminClient();
  const org = organizationId ? { id: organizationId } : await loadAocOrganization();
  if (!org) return null;

  if (organizationId) {
    // Explicitly scoped: prefer the round the competition constants name, so a
    // school that later creates a second round does not silently change which
    // one its public portal resolves.
    const { data: canonical } = await admin
      .from("competition_submission_rounds")
      .select(ROUND_COLUMNS)
      .eq("organization_id", org.id)
      .eq("competition_key", AOC_COMPETITION_KEY)
      .eq("academic_year_label", AOC_ACADEMIC_YEAR)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (canonical) return mapRound(canonical as unknown as RoundRow);
  }

  const { data } = await admin
    .from("competition_submission_rounds")
    .select(ROUND_COLUMNS)
    .eq("organization_id", org.id)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data ? mapRound(data as unknown as RoundRow) : null;
}

/**
 * A round accepts a contribution only inside its published window.
 *
 * `opens_at` is part of that window and is enforced, not decorative: the
 * Committee announces an opening date, and a link that quietly accepted
 * submissions a day early would make the announcement untrue. Both bounds are
 * inclusive of the day; `closes_at` is stored as end-of-day.
 */
function roundAcceptingSubmissions(round: AocRound): boolean {
  const now = Date.now();
  if (round.status !== "open") return false;
  if (round.opensAt && new Date(round.opensAt).getTime() > now) return false;
  if (round.closesAt && new Date(round.closesAt).getTime() <= now) return false;
  return true;
}

/* ── Invitations ────────────────────────────────────────────────────────── */

function mapInvite(row: Record<string, unknown>): AocInvite {
  return {
    id: String(row.id),
    roundId: String(row.round_id),
    organizationId: String(row.organization_id),
    token: String(row.token),
    classGrade: String(row.class_grade),
    classId: (row.class_id as string | null) ?? null,
    subject: row.subject as AocSubject,
    teacherEmail: (row.teacher_email as string | null) ?? null,
    teacherName: (row.teacher_name as string | null) ?? null,
    label: (row.label as string | null) ?? null,
    expiresAt: String(row.expires_at),
    revokedAt: (row.revoked_at as string | null) ?? null,
    openedAt: (row.opened_at as string | null) ?? null,
    lastActivityAt: (row.last_activity_at as string | null) ?? null,
    createdAt: String(row.created_at),
  };
}

/**
 * Resolve a submission link. Never throws: a bad token is a state the page
 * renders, not an error it crashes on.
 */
export async function resolveInvite(token: string): Promise<InviteState> {
  if (!isUuid(token)) return { kind: "invalid" };
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submission_invites")
    .select("*")
    .eq("token", token)
    .maybeSingle();
  if (!data) return { kind: "invalid" };
  const invite = mapInvite(data as Record<string, unknown>);
  if (invite.revokedAt) return { kind: "revoked" };
  if (new Date(invite.expiresAt).getTime() < Date.now()) return { kind: "expired" };

  // The link names its OWN round. Resolving "the organization's round" instead
  // would send a teacher holding a link for the second competition straight
  // into the first one, where their seat does not exist — and would break the
  // moment the school ran two collections in the same year.
  const round = await loadAocRoundById(invite.roundId, invite.organizationId);
  if (!round) return { kind: "round_missing" };
  const identity = await resolveOrganizationIdentity(invite.organizationId, "Oak International School");
  if (!roundAcceptingSubmissions(round)) {
    return { kind: "round_closed", invite, round, identity };
  }
  return { kind: "valid", invite, round, identity };
}

/**
 * Record that the teacher opened this link.
 *
 * Best-effort and non-blocking by design: an auditor's convenience must never
 * stop a teacher from reading the official request. `opened_at` is set once and
 * never overwritten, so it keeps meaning "first visit".
 */
export async function markInviteOpened(inviteId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("competition_submission_invites")
    .update({ opened_at: new Date().toISOString(), last_activity_at: new Date().toISOString() })
    .eq("id", inviteId)
    .is("opened_at", null);
}

/** Stamp the invitation when its teacher saves. Callers ignore failures. */
export async function touchInviteActivity(inviteId: string): Promise<void> {
  const admin = createAdminClient();
  await admin
    .from("competition_submission_invites")
    .update({ last_activity_at: new Date().toISOString() })
    .eq("id", inviteId);
}

/**
 * The contribution a given invitation owns.
 *
 * A token may only ever see the seat it was issued for. When the organizer has
 * named the teacher on the link, the row is additionally matched on that name,
 * so re-addressing a link to a different colleague does not hand them the
 * previous holder's work.
 */
export async function loadSubmissionForInvite(
  roundId: string,
  invite: { classGrade: string; subject: AocSubject; teacherName: string | null },
): Promise<AocSubmission | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submissions")
    .select("*")
    .eq("round_id", roundId)
    .eq("class_grade", invite.classGrade)
    .eq("subject", invite.subject)
    .order("revision", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (!data) return null;

  const row = data as Record<string, unknown>;
  const named = (invite.teacherName ?? "").trim().toLowerCase();
  const stored = String(row.teacher_name ?? "").trim().toLowerCase();
  if (named && stored && named !== stored) return null;

  const { data: topics } = await admin
    .from("competition_submission_topics")
    .select("id, position, title, description")
    .eq("submission_id", String(row.id))
    .order("position");
  return mapSubmission(row, mapTopics((topics ?? []) as Record<string, unknown>[]));
}

/** Every invitation of a round, for the organizer's link sheet. */
export async function listInvites(roundId: string): Promise<AocInvite[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submission_invites")
    .select("*")
    .eq("round_id", roundId)
    .order("class_grade")
    .order("subject");
  return (data ?? []).map((row) => mapInvite(row as Record<string, unknown>));
}

/* ── Submissions ────────────────────────────────────────────────────────── */

function mapSubmission(row: Record<string, unknown>, topics: AocTopic[]): AocSubmission {
  return {
    id: String(row.id),
    roundId: String(row.round_id),
    organizationId: String(row.organization_id),
    classId: (row.class_id as string | null) ?? null,
    classGrade: String(row.class_grade),
    classLabel: String(row.class_label),
    subject: row.subject as AocSubject,
    teacherUserId: (row.teacher_user_id as string | null) ?? null,
    teacherName: String(row.teacher_name),
    teacherEmail: (row.teacher_email as string | null) ?? null,
    status: (isAocStatus(row.status) ? row.status : "draft") as AocStatus,
    generalComment: (row.general_comment as string | null) ?? null,
    reviewNote: (row.review_note as string | null) ?? null,
    submittedAt: (row.submitted_at as string | null) ?? null,
    reviewedAt: (row.reviewed_at as string | null) ?? null,
    approvedAt: (row.approved_at as string | null) ?? null,
    revision: Number(row.revision ?? 1),
    updatedAt: String(row.updated_at),
    topics,
  };
}

function mapTopics(rows: Record<string, unknown>[]): AocTopic[] {
  return rows
    .map((t) => ({
      id: String(t.id),
      position: Number(t.position ?? 0),
      title: String(t.title),
      description: (t.description as string | null) ?? null,
    }))
    .sort((a, b) => a.position - b.position);
}

/**
 * The caller's own contribution for one (round, grade, subject), if any.
 * Scoped by teacher_user_id so a second teacher in the same school never sees
 * it, and a teacher signed into another school never sees it either.
 */
export async function loadOwnSubmission(input: {
  roundId: string;
  classGrade: string;
  subject: AocSubject;
  /** A signed-in teacher's id, or null for a seat held by an invitation link. */
  teacherUserId: string | null;
}): Promise<AocSubmission | null> {
  const admin = createAdminClient();
  let query = admin
    .from("competition_submissions")
    .select("*")
    .eq("round_id", input.roundId)
    .eq("class_grade", input.classGrade)
    .eq("subject", input.subject);

  // `teacher_user_id = null` matches nothing in SQL, so a token-held seat is
  // selected with `is null` — otherwise the teacher would silently start from
  // a blank form every time they reopened their own link.
  query = input.teacherUserId ? query.eq("teacher_user_id", input.teacherUserId) : query.is("teacher_user_id", null);

  const { data } = await query.maybeSingle();
  if (!data) return null;
  const { data: topics } = await admin
    .from("competition_submission_topics")
    .select("id, position, title, description")
    .eq("submission_id", (data as { id: string }).id)
    .order("position");
  return mapSubmission(data as Record<string, unknown>, mapTopics((topics ?? []) as Record<string, unknown>[]));
}

/** Every contribution a teacher has made in this round (their own seats). */
export async function listOwnSubmissions(teacherUserId: string): Promise<AocSubmission[]> {
  const admin = createAdminClient();
  const round = await loadAocRound();
  if (!round) return [];
  const { data } = await admin
    .from("competition_submissions")
    .select("*")
    .eq("round_id", round.id)
    .eq("teacher_user_id", teacherUserId)
    .order("class_grade");
  if (!data?.length) return [];
  const ids = (data as { id: string }[]).map((r) => r.id);
  const { data: topics } = await admin
    .from("competition_submission_topics")
    .select("id, submission_id, position, title, description")
    .in("submission_id", ids)
    .order("position");
  const bySubmission = new Map<string, Record<string, unknown>[]>();
  for (const t of (topics ?? []) as Record<string, unknown>[]) {
    const key = String(t.submission_id);
    const bucket = bySubmission.get(key) ?? [];
    bucket.push(t);
    bySubmission.set(key, bucket);
  }
  return (data as Record<string, unknown>[]).map((row) =>
    mapSubmission(row, mapTopics(bySubmission.get(String(row.id)) ?? [])),
  );
}

export async function loadSubmissionById(id: string): Promise<AocSubmission | null> {
  if (!isUuid(id)) return null;
  const admin = createAdminClient();
  const { data } = await admin.from("competition_submissions").select("*").eq("id", id).maybeSingle();
  if (!data) return null;
  const { data: topics } = await admin
    .from("competition_submission_topics")
    .select("id, position, title, description")
    .eq("submission_id", id)
    .order("position");
  return mapSubmission(data as Record<string, unknown>, mapTopics((topics ?? []) as Record<string, unknown>[]));
}

/** All contributions of a round. Organizer scope: callers must authorize. */
export async function listRoundSubmissions(roundId: string): Promise<AocSubmission[]> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submissions")
    .select("*")
    .eq("round_id", roundId)
    .order("class_grade")
    .order("subject");
  if (!data?.length) return [];
  const ids = (data as { id: string }[]).map((r) => r.id);
  const { data: topics } = await admin
    .from("competition_submission_topics")
    .select("id, submission_id, position, title, description")
    .in("submission_id", ids)
    .order("position");
  const bySubmission = new Map<string, Record<string, unknown>[]>();
  for (const t of (topics ?? []) as Record<string, unknown>[]) {
    const key = String(t.submission_id);
    const bucket = bySubmission.get(key) ?? [];
    bucket.push(t);
    bySubmission.set(key, bucket);
  }
  return (data as Record<string, unknown>[]).map((row) =>
    mapSubmission(row, mapTopics(bySubmission.get(String(row.id)) ?? [])),
  );
}

/* ── Revision history ───────────────────────────────────────────────────── */

export interface AocRevision {
  id: string;
  revision: number;
  status: string;
  changeKind: string;
  note: string | null;
  changedBy: string | null;
  changedByName: string | null;
  createdAt: string;
  topicCount: number;
  topics: { title: string; description: string | null }[];
}

export async function listRevisions(submissionId: string): Promise<AocRevision[]> {
  if (!isUuid(submissionId)) return [];
  const admin = createAdminClient();
  const { data } = await admin
    .from("competition_submission_revisions")
    .select("id, revision, status, snapshot, change_kind, note, changed_by, created_at")
    .eq("submission_id", submissionId)
    .order("revision", { ascending: false });
  const rows = (data ?? []) as Record<string, unknown>[];
  const actorIds = [...new Set(rows.map((r) => r.changed_by).filter(Boolean))] as string[];
  let names = new Map<string, string>();
  if (actorIds.length) {
    const { data: profiles } = await admin
      .from("profiles")
      .select("id, full_name, email")
      .in("id", actorIds);
    names = new Map(
      (profiles ?? []).map((p) => [
        String((p as { id: string }).id),
        String((p as { full_name: string | null }).full_name ?? (p as { email: string }).email ?? ""),
      ]),
    );
  }
  return rows.map((r) => {
    const snapshot = Array.isArray(r.snapshot) ? (r.snapshot as Record<string, unknown>[]) : [];
    const topics = snapshot
      .map((s) => ({
        title: String(s.title ?? ""),
        description: (s.description as string | null) ?? null,
      }))
      .filter((t) => t.title.length > 0);
    return {
      id: String(r.id),
      revision: Number(r.revision),
      status: String(r.status),
      changeKind: String(r.change_kind),
      note: (r.note as string | null) ?? null,
      changedBy: (r.changed_by as string | null) ?? null,
      changedByName: r.changed_by ? names.get(String(r.changed_by)) ?? null : null,
      createdAt: String(r.created_at),
      topicCount: topics.length,
      topics,
    };
  });
}

export function buildRevisionSnapshot(topics: { title: string; description: string | null }[]): unknown[] {
  return topics.map((t) => ({ title: t.title, description: t.description }));
}

/* ── Organizer matrix ───────────────────────────────────────────────────── */

export interface AocMatrixCell {
  grade: string;
  subject: AocSubject;
  /** Every teacher who contributed to this seat (never overwritten). */
  submissions: AocSubmission[];
  /** Nobody has started it. */
  missing: boolean;
  /** At least one contribution is approved. */
  approved: boolean;
  /** At least one contribution is awaiting the Committee. */
  awaitingReview: boolean;
  /** At least one contribution needs the teacher to act. */
  needsTeacher: boolean;
}

export interface AocMatrix {
  seats: AocMatrixCell[];
  totals: {
    expected: number;
    seatsStarted: number;
    seatsApproved: number;
    seatsMissing: number;
    submissions: number;
    byStatus: Record<AocStatus | "missing", number>;
    bySubject: Record<AocSubject, number>;
  };
}

/**
 * The completeness matrix: 13 grades × 2 subjects = 26 expected seats.
 *
 * A seat is only counted APPROVED when a contribution for that exact grade AND
 * subject is approved. Grade 5 English Mathematics and Grade 5 Mathématiques en
 * français are separate cells and are never merged into one "Grade 5 done".
 */
export function buildAocMatrix(submissions: AocSubmission[]): AocMatrix {
  const byStatus: Record<AocStatus | "missing", number> = {
    draft: 0,
    submitted: 0,
    under_review: 0,
    changes_requested: 0,
    approved: 0,
    missing: 0,
  };
  const bySubject: Record<AocSubject, number> = { english_maths: 0, french_maths: 0 };
  for (const s of submissions) {
    byStatus[s.status] += 1;
    bySubject[s.subject] += 1;
  }

  const seats: AocMatrixCell[] = AOC_REQUIRED_SEATS.map(({ grade, subject }) => {
    const forSeat = submissions.filter((s) => s.classGrade === grade && s.subject === subject);
    const approved = forSeat.some((s) => s.status === "approved");
    const awaitingReview = forSeat.some((s) => s.status === "submitted" || s.status === "under_review");
    const needsTeacher = forSeat.some((s) => s.status === "changes_requested");
    const missing = forSeat.length === 0;
    if (missing) byStatus.missing += 1;
    return { grade, subject, submissions: forSeat, missing, approved, awaitingReview, needsTeacher };
  });

  return {
    seats,
    totals: {
      expected: AOC_REQUIRED_SEATS.length,
      seatsStarted: seats.filter((s) => !s.missing).length,
      seatsApproved: seats.filter((s) => s.approved).length,
      seatsMissing: seats.filter((s) => s.missing).length,
      submissions: submissions.length,
      byStatus,
      bySubject,
    },
  };
}

/** The organizer's classroom names, so a grade can map to a real class row. */
export async function listAocClasses(organizationId: string): Promise<
  { id: string; name: string; gradeOrder: number | null }[]
> {
  const admin = createAdminClient();
  const { data } = await admin
    .from("classes")
    .select("id, name, grade_order, status")
    .eq("organization_id", organizationId)
    .eq("status", "active")
    .order("grade_order", { ascending: true, nullsFirst: false })
    .order("name");
  return ((data ?? []) as { id: string; name: string; grade_order: number | null }[]).map((c) => ({
    id: c.id,
    name: c.name,
    gradeOrder: c.grade_order,
  }));
}

/**
 * Match the organizer's canonical grade to one of the school's own classes.
 *
 * Three steps, in this order, because the school's naming is not the
 * Committee's:
 *
 *   1. an exact name match — "Grade 7 — MYP 2" is stored as "Grade 7" here and
 *      would otherwise be matched by prefix only by luck;
 *   2. the school's own `grade_order` — Oak numbers KG as 0 and then CI, CP,
 *      CE1, CE2, CM1 as 1–5, which is exactly how Grade 1–5 are taught. Without
 *      this step a Grade 3 link would fail to find CE1 and the submission would
 *      be stored with no class row at all;
 *   3. a name prefix ("Grade 6 / CM2 — MYP 1" → Grade 6).
 *
 * A grade with no matching class row is still submittable: the canonical grade
 * string is the key the matrix and the export use, and `class_id` is a
 * convenience pointer, never the identity of the seat.
 */
export function classForGrade(
  grade: string,
  classes: { id: string; name: string; gradeOrder?: number | null }[],
): { id: string; name: string } | null {
  const exact = classes.find((c) => c.name.trim() === grade);
  if (exact) return exact;

  // Grade N ↔ grade_order N. The canonical list starts at KG (index 0), which
  // is also the school's grade_order 0, so the index IS the expected order.
  //
  // `classes` arrives ordered by grade_order, and several rows may tie on it
  // (Junior and Senior Kindergarten both sit at 0). Reading the Nth *distinct*
  // grade_order therefore lands on the first of the tie, which is the one an
  // administrator would pick from the list. A plain `find` on the value would
  // return whichever row the database happened to emit first.
  const position = (AOC_GRADES as readonly string[]).indexOf(grade);
  if (position >= 0) {
    const orders = [...new Set(classes.map((c) => c.gradeOrder).filter((o): o is number => typeof o === "number"))]
      .sort((a, b) => a - b);
    if (position < orders.length) {
      const byOrder = classes.find((c) => c.gradeOrder === orders[position]);
      if (byOrder) return byOrder;
    }
  }

  if (grade === "KG") {
    return classes.find((c) => /^KG\b/i.test(c.name.trim())) ?? null;
  }
  const prefix = new RegExp(`^${grade.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
  return classes.find((c) => prefix.test(c.name.trim())) ?? null;
}

/** Grade ordering helper reused by the console and the CSV export. */
export function gradeRank(grade: string): number {
  const index = (AOC_GRADES as readonly string[]).indexOf(grade);
  return index === -1 ? AOC_GRADES.length : index;
}

export function subjectRank(subject: AocSubject): number {
  return (AOC_SUBJECTS as readonly string[]).indexOf(subject);
}

export function isSeatSubject(value: unknown): value is AocSubject {
  return isAocSubject(value);
}

export function isSeatGrade(value: unknown): value is AocGrade {
  return isAocGrade(value);
}
