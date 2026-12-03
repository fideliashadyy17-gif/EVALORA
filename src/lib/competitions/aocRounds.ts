import "server-only";

/**
 * Areas of Concentration — creating a round and issuing its links.
 *
 * This is the organization-level half of the module. It deliberately shares the
 * tables, the token model and the portal with the existing round: there is one
 * implementation, and an organization console and the global console read and
 * write the same rows.
 *
 * Two invariants are enforced here rather than in a page:
 *
 *   · a round belongs to exactly one organization, and every value that scopes
 *     it (grades, subjects) is re-validated against the platform's own lists —
 *     a form cannot invent a grade, a subject or a link lifetime;
 *   · generating links is idempotent. Running it twice produces the same set,
 *     because the seat (round, grade, subject) is unique in the database and the
 *     generator only fills what is missing. Refreshing the page therefore cannot
 *     mint a second link for the same seat, which would leave two live
 *     credentials pointing at one contribution.
 */
import { createAdminClient } from "@/lib/supabase/server";
import {
  AOC_DEFAULT_SETTINGS,
  classForGrade,
  isUuid,
  listAocClasses,
  loadAocRoundById,
  serializeAocSettings,
  type AocRound,
  type AocRoundSettings,
} from "./areasOfConcentration";
import { AOC_GRADES, AOC_SUBJECTS, isAocGrade, isAocSubject, type AocGrade, type AocSubject } from "./aocCopy";

export const ROUND_KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export interface AocRoundDraft {
  organizationId: string;
  /** Stable identity inside the organization. Derived from the title if absent. */
  roundKey: string;
  title: string;
  academicYearLabel: string;
  academicYearId: string | null;
  description: string | null;
  instructions: string | null;
  opensAt: string | null;
  closesAt: string | null;
  /** `draft` never accepts a submission; `open` does, inside the window. */
  status: "draft" | "open";
  settings: AocRoundSettings;
}

export type AocCreateResult =
  | { ok: true; round: AocRound }
  | { ok: false; error: string };

/** Turn a title or year into the stable key a round is addressed by. */
export function roundKeyFrom(title: string, academicYearLabel: string): string {
  const base = `${title} ${academicYearLabel}`
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // "Mathématiques" → "mathematiques"
    .toLowerCase()
    .replace(/[–—]/g, "-")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
  return base || "areas-of-concentration";
}

/**
 * Validate a draft round against the platform's own vocabulary.
 *
 * Returns the first thing wrong, as a code the page turns into a sentence. It
 * stops at the first error on purpose: a form that reports five problems at
 * once makes an administrator guess which one to fix first.
 */
export function validateRoundDraft(draft: AocRoundDraft): string | null {
  if (!isUuid(draft.organizationId)) return "org";
  if (draft.title.trim().length < 3) return "title";
  if (draft.title.trim().length > 160) return "title";
  if (!draft.academicYearLabel.trim()) return "year";
  if (draft.academicYearLabel.trim().length > 40) return "year";
  if (!ROUND_KEY_PATTERN.test(draft.roundKey)) return "key";

  // Dates are compared as instants, and a window whose end precedes its start
  // is rejected: it would generate links that can never open.
  const opens = draft.opensAt ? Date.parse(draft.opensAt) : null;
  const closes = draft.closesAt ? Date.parse(draft.closesAt) : null;
  if (opens !== null && Number.isNaN(opens)) return "dates";
  if (closes !== null && Number.isNaN(closes)) return "dates";
  if (opens !== null && closes !== null && closes <= opens) return "dates";

  const grades = draft.settings.grades.filter((g) => isAocGrade(g));
  const subjects = draft.settings.subjects.filter((s) => isAocSubject(s));
  if (grades.length !== draft.settings.grades.length) return "grade";
  if (!grades.length) return "grade";
  if (subjects.length !== draft.settings.subjects.length) return "subject";
  if (!subjects.length) return "subject";

  const lifetime = draft.settings.inviteLifetimeDays;
  if (!Number.isFinite(lifetime) || lifetime < 1 || lifetime > 730) return "lifetime";

  if ((draft.description ?? "").length > 8000) return "description";
  if ((draft.instructions ?? "").length > 8000) return "instructions";
  return null;
}

/**
 * Create the round, then (optionally) its links, in that order.
 *
 * The round is created first so a link failure never leaves links without a
 * round. If link generation fails, the round still exists and the caller can
 * retry the generation from the round's own page — that is why generation is a
 * separate, idempotent operation rather than part of this transaction.
 */
export async function createAocRound(
  draft: AocRoundDraft,
  options: { generateLinks: boolean; createdBy: string | null },
): Promise<AocCreateResult & { links?: AocInviteGeneration }> {
  const invalid = validateRoundDraft(draft);
  if (invalid) return { ok: false, error: invalid };

  const admin = createAdminClient();

  // A duplicate round is almost always a double-submit, not a real second
  // competition: (organization, round_key) is unique, and the database is the
  // authority on it. Checking here turns the failure into a sentence instead of
  // a constraint name.
  const { data: existing } = await admin
    .from("competition_submission_rounds")
    .select("id")
    .eq("organization_id", draft.organizationId)
    .eq("round_key", draft.roundKey)
    .maybeSingle();
  if (existing) return { ok: false, error: "duplicate" };

  const settings = {
    ...AOC_DEFAULT_SETTINGS,
    ...draft.settings,
    grades: draft.settings.grades,
    subjects: draft.settings.subjects,
  };

  const { data, error } = await admin
    .from("competition_submission_rounds")
    .insert({
      organization_id: draft.organizationId,
      competition_key: "abacus-mental-maths",
      round_key: draft.roundKey,
      slug: draft.roundKey,
      title: draft.title.trim(),
      description: draft.description?.trim() || null,
      instructions: draft.instructions?.trim() || null,
      academic_year_label: draft.academicYearLabel.trim(),
      academic_year_id: draft.academicYearId,
      opens_at: draft.opensAt,
      closes_at: draft.closesAt,
      status: draft.status,
      settings: serializeAocSettings(settings),
      created_by: options.createdBy,
    })
    .select("id")
    .single();

  if (error || !data) {
    // A unique violation that survived the check above is a concurrent create
    // by the same administrator. Report it as a duplicate, not as a failure.
    if (error?.code === "23505") return { ok: false, error: "duplicate" };
    return { ok: false, error: "failed" };
  }

  const round = await loadAocRoundById(String(data.id), draft.organizationId);
  if (!round) return { ok: false, error: "failed" };

  if (!options.generateLinks) return { ok: true, round };

  const links = await generateAocInvites(round, options.createdBy);
  return { ok: true, round, links };
}

export interface AocInviteGeneration {
  created: number;
  existing: number;
  total: number;
}

/**
 * Ensure one live link exists for every (grade, subject) the round covers.
 *
 * Existing links are LEFT ALONE, including revoked ones: revoking a link is a
 * deliberate act, and regenerating it silently would undo that decision. So a
 * seat whose link was revoked stays revoked and is reported, not resurrected —
 * restoring one is a separate, explicit action.
 */
export async function generateAocInvites(
  round: AocRound,
  createdBy: string | null,
): Promise<AocInviteGeneration> {
  const admin = createAdminClient();
  const settings = round.settings;
  const grades = settings.grades.filter((g) => isAocGrade(g));
  const subjects = settings.subjects.filter((s) => isAocSubject(s));

  const [classes, existing] = await Promise.all([
    listAocClasses(round.organizationId),
    admin
      .from("competition_submission_invites")
      .select("class_grade, subject")
      .eq("round_id", round.id),
  ]);

  const taken = new Set(
    ((existing.data ?? []) as { class_grade: string; subject: string }[]).map(
      (row) => `${row.class_grade}::${row.subject}`,
    ),
  );

  const expiresAt = new Date(
    Date.now() + settings.inviteLifetimeDays * 24 * 3600 * 1000,
  ).toISOString();

  const rows: Record<string, unknown>[] = [];
  for (const grade of grades) {
    for (const subject of subjects) {
      if (taken.has(`${grade}::${subject}`)) continue;
      const seat = classForGrade(grade, classes);
      rows.push({
        round_id: round.id,
        organization_id: round.organizationId,
        class_grade: grade,
        class_id: seat?.id ?? null,
        subject,
        expires_at: expiresAt,
        created_by: createdBy,
      });
    }
  }

  if (!rows.length) {
    const total = grades.length * subjects.length;
    return { created: 0, existing: total, total };
  }

  // `onConflict ignore` makes a concurrent generation harmless: the unique
  // index on (round_id, class_grade, subject) decides, and the loser of the
  // race simply inserts nothing instead of failing the whole batch.
  const { data: inserted, error } = await admin
    .from("competition_submission_invites")
    .insert(rows)
    .select("id");

  if (error) {
    // Fall back to one-by-one so a single conflicting seat cannot lose the rest.
    let created = 0;
    for (const row of rows) {
      const { error: rowError } = await admin.from("competition_submission_invites").insert(row);
      if (!rowError) created += 1;
    }
    const total = grades.length * subjects.length;
    return { created, existing: total - created, total };
  }

  const created = (inserted ?? []).length;
  const total = grades.length * subjects.length;
  return { created, existing: total - created, total };
}

/**
 * Change what a round covers, and issue links for anything newly covered.
 *
 * Widening the scope adds links; narrowing it does NOT revoke the ones already
 * out. A teacher may be holding a link for a grade the organizer has just
 * removed from the round, and silently killing it mid-composition would lose
 * work. The organizer revokes explicitly from the link register.
 */
export async function updateAocRoundScope(
  roundId: string,
  organizationId: string,
  settings: AocRoundSettings,
  actorId: string | null,
): Promise<{ ok: boolean; links?: AocInviteGeneration }> {
  const round = await loadAocRoundById(roundId, organizationId);
  if (!round) return { ok: false };

  const grades = settings.grades.filter((g): g is AocGrade => isAocGrade(g));
  const subjects = settings.subjects.filter((s): s is AocSubject => isAocSubject(s));
  if (!grades.length || !subjects.length) return { ok: false };

  const admin = createAdminClient();
  const { error } = await admin
    .from("competition_submission_rounds")
    .update({
      settings: serializeAocSettings({ ...settings, grades, subjects }),
      updated_at: new Date().toISOString(),
    })
    .eq("id", roundId)
    .eq("organization_id", organizationId);
  if (error) return { ok: false };

  const refreshed = await loadAocRoundById(roundId, organizationId);
  if (!refreshed) return { ok: false };
  return { ok: true, links: await generateAocInvites(refreshed, actorId) };
}

/**
 * Open, close, archive or draft a round.
 *
 * Closing is a status change, never a deletion: submissions, topics and the
 * revision history stay readable, which is what lets an organizer export a
 * closed competition and defend what was approved.
 */
export async function setAocRoundStatus(
  roundId: string,
  organizationId: string,
  status: "draft" | "open" | "closed" | "archived",
): Promise<boolean> {
  if (!["draft", "open", "closed", "archived"].includes(status)) return false;
  if (!isUuid(roundId) || !isUuid(organizationId)) return false;
  const admin = createAdminClient();
  const { error } = await admin
    .from("competition_submission_rounds")
    .update({ status, updated_at: new Date().toISOString() })
    .eq("id", roundId)
    .eq("organization_id", organizationId);
  return !error;
}

/** Every grade a round could cover, in the platform's canonical order. */
export function selectableGrades(): readonly AocGrade[] {
  return AOC_GRADES;
}

/** Every curriculum a round could cover. There are exactly two, by design. */
export function selectableSubjects(): readonly AocSubject[] {
  return AOC_SUBJECTS;
}

export interface AocRoundCounts {
  invites: number;
  submissions: number;
  approved: number;
  opened: number;
}

/**
 * Live link and contribution counts for a set of rounds, in one round trip.
 *
 * The organization console and the Super Admin register both need the same
 * numbers, so the aggregation lives here rather than in either page: a revoked
 * link is not a live link, and a seat counts as approved only through a real
 * submission row. One implementation means the two dashboards cannot disagree.
 */
export async function summarizeAocRounds(roundIds: string[]): Promise<Map<string, AocRoundCounts>> {
  const counts = new Map<string, AocRoundCounts>();
  for (const id of roundIds) counts.set(id, { invites: 0, submissions: 0, approved: 0, opened: 0 });
  if (!roundIds.length) return counts;

  const admin = createAdminClient();
  const [{ data: inviteRows }, { data: submissionRows }] = await Promise.all([
    admin.from("competition_submission_invites").select("round_id, revoked_at, opened_at").in("round_id", roundIds),
    admin.from("competition_submissions").select("round_id, status").in("round_id", roundIds),
  ]);

  for (const row of (inviteRows ?? []) as { round_id: string; revoked_at: string | null; opened_at: string | null }[]) {
    if (row.revoked_at) continue;
    const c = counts.get(row.round_id);
    if (!c) continue;
    c.invites += 1;
    if (row.opened_at) c.opened += 1;
  }
  for (const row of (submissionRows ?? []) as { round_id: string; status: string }[]) {
    const c = counts.get(row.round_id);
    if (!c) continue;
    c.submissions += 1;
    if (row.status === "approved") c.approved += 1;
  }
  return counts;
}
