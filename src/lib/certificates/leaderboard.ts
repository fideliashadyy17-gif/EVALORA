/**
 * Authoritative competition leaderboard access for certificates.
 *
 * Certificates are NEVER produced from provisional results. A leaderboard is
 * final only when its Live Quiz session has ended; the official final ranking
 * snapshot (`live_ranking_snapshots.is_final`) is preferred, and the same
 * ranking rules the live screen uses (score desc, total response time asc,
 * joined_at asc) recompute it when a snapshot row is absent. Ranking ties and
 * ordering therefore match the competition engine exactly — no second
 * ranking system is introduced.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { rankedParticipants, type RankableParticipant } from "@/lib/live";
import { parseRankingEntries, snapshotFromRanked, type RankingEntry } from "@/lib/liveRanking";

export interface ResolvedLeaderboardEntry {
  participant_id: string;
  display_name: string;
  student_name: string;
  student_id: string | null;
  score: number;
  rank: number;
}

export interface FinalizedLeaderboard {
  sessionId: string;
  organizationId: string;
  entries: ResolvedLeaderboardEntry[];
  source: "snapshot" | "recomputed";
  finalizedAt: string;
}

export type LeaderboardResult =
  | { ok: true; leaderboard: FinalizedLeaderboard }
  | { ok: false; error: "not_found" | "not_finalized" | "no_participants" | "database" };

interface ParticipantRow {
  id: string;
  display_name: string;
  user_id: string | null;
  participant_ref: string | null;
}

/** Load the official finalized leaderboard for a session. */
export async function loadFinalizedLeaderboard(
  admin: SupabaseClient,
  sessionId: string,
  organizationId: string,
): Promise<LeaderboardResult> {
  const { data: session, error: sessionError } = await admin
    .from("quiz_sessions")
    .select("id, organization_id, status, ended_at, created_at")
    .eq("id", sessionId)
    .maybeSingle();

  if (sessionError) return { ok: false, error: "database" };
  if (!session || session.organization_id !== organizationId) return { ok: false, error: "not_found" };
  if (session.status !== "ended") return { ok: false, error: "not_finalized" };

  // 1) Official final snapshot when the organizer revealed final standings.
  const { data: snapshot, error: snapshotError } = await admin
    .from("live_ranking_snapshots")
    .select("entries, computed_at, is_final")
    .eq("session_id", sessionId)
    .eq("is_final", true)
    .order("question_index", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (snapshotError) return { ok: false, error: "database" };

  let entries: RankingEntry[];
  let source: "snapshot" | "recomputed";
  let finalizedAt: string;

  if (snapshot) {
    entries = parseRankingEntries(snapshot.entries);
    source = "snapshot";
    finalizedAt = String(snapshot.computed_at ?? new Date().toISOString());
  } else {
    // 2) Same authoritative rules as the live screen, read-only.
    const [{ data: participants, error: pErr }, { data: answers, error: aErr }] = await Promise.all([
      admin
        .from("session_participants")
        .select("id, display_name, avatar_key, score, joined_at")
        .eq("session_id", sessionId)
        .in("status", ["admitted", "finished"])
        .limit(5000),
      admin
        .from("participant_answers")
        .select("participant_id, response_ms")
        .eq("session_id", sessionId)
        .limit(50000),
    ]);
    if (pErr || aErr) return { ok: false, error: "database" };
    const ranked = rankedParticipants((participants ?? []) as RankableParticipant[], answers ?? []);
    entries = snapshotFromRanked(ranked);
    source = "recomputed";
    finalizedAt = String(session.ended_at ?? session.created_at ?? new Date().toISOString());
  }

  if (!entries.length) return { ok: false, error: "no_participants" };

  const resolved = await resolveIdentities(admin, organizationId, sessionId, entries);
  return {
    ok: true,
    leaderboard: { sessionId, organizationId, entries: resolved, source, finalizedAt },
  };
}

/** Map official ranking entries onto real student identities where possible. */
async function resolveIdentities(
  admin: SupabaseClient,
  organizationId: string,
  sessionId: string,
  entries: RankingEntry[],
): Promise<ResolvedLeaderboardEntry[]> {
  const participantIds = entries.map((e) => e.participant_id);

  const [{ data: participants }, { data: registrations }] = await Promise.all([
    admin
      .from("session_participants")
      .select("id, display_name, user_id, participant_ref")
      .eq("session_id", sessionId)
      .in("id", participantIds)
      .limit(5000),
    admin
      .from("competition_registrations")
      .select("participant_id, student_id, full_name, class_id")
      .eq("organization_id", organizationId)
      .in("participant_id", participantIds)
      .limit(5000),
  ]);

  const participantById = new Map<string, ParticipantRow>(
    ((participants ?? []) as ParticipantRow[]).map((p) => [p.id, p]),
  );
  const registrationByParticipant = new Map<
    string,
    { student_id: string | null; full_name: string | null; class_id: string | null }
  >(
    ((registrations ?? []) as Array<{
      participant_id: string;
      student_id: string | null;
      full_name: string | null;
      class_id: string | null;
    }>).map((r) => [r.participant_id, r]),
  );

  // Students linked by user account (guest participants have none).
  const userIds = [...participantById.values()].map((p) => p.user_id).filter((v): v is string => !!v);
  let studentsByUser = new Map<string, { id: string; full_name: string }>();
  if (userIds.length) {
    const { data: students } = await admin
      .from("students")
      .select("id, user_id, full_name")
      .eq("organization_id", organizationId)
      .in("user_id", userIds)
      .limit(5000);
    studentsByUser = new Map(
      ((students ?? []) as Array<{ id: string; user_id: string | null; full_name: string }>)
        .filter((s) => s.user_id)
        .map((s) => [s.user_id as string, { id: s.id, full_name: s.full_name }]),
    );
  }

  return entries.map((entry) => {
    const participant = participantById.get(entry.participant_id) ?? null;
    const registration = registrationByParticipant.get(entry.participant_id) ?? null;
    const linkedStudent =
      (participant?.user_id ? studentsByUser.get(participant.user_id) : undefined) ?? null;
    const studentId = registration?.student_id ?? linkedStudent?.id ?? null;
    const studentName =
      (registration?.full_name ?? "").trim() ||
      linkedStudent?.full_name?.trim() ||
      entry.display_name.trim() ||
      participant?.display_name.trim() ||
      "Participant";
    return {
      participant_id: entry.participant_id,
      display_name: entry.display_name,
      student_name: studentName,
      student_id: studentId,
      score: Number(entry.score ?? 0),
      rank: Number(entry.rank) || 0,
    };
  });
}

// ─── Source enumeration (competition → phase → grade pickers) ────────────

export type CertificateSourceKind = "phase_class" | "competition";

export interface CertificateSource {
  id: string;
  kind: CertificateSourceKind;
  label: string;
  competition_name: string;
  phase_title: string | null;
  phase_key: string | null;
  season: string | null;
  class_id: string | null;
  class_name: string | null;
  session_id: string | null;
  competition_id: string | null;
  event_id: string | null;
  phase_id: string | null;
  session_status: string | null;
  finalized: boolean;
}

/**
 * The competition edition year stored in Evalora: an academic year name such
 * as "2026/2027" or "2026–2027" resolves to its concluding year ("2027") —
 * the year the edition is named after. A bare year resolves to itself.
 * Never reads the server clock.
 */
export function editionYearFromAcademicYear(name: string | null | undefined): string | null {
  if (!name) return null;
  const pair = name.match(/\b(\d{4})\s*[/–—-]\s*(\d{4})\b/);
  if (pair) return pair[2];
  const shortPair = name.match(/\b(\d{4})\s*[/–—-]\s*(\d{2})\b/);
  if (shortPair) return String(2000 + Number(shortPair[2]));
  const single = name.match(/\b(19|20)\d{2}\b/);
  return single ? single[0] : null;
}

/** Parse a stored season/edition string into a four-digit year when possible. */
export function seasonToYear(season: string | null | undefined): number | null {
  const year = season ? editionYearFromAcademicYear(season) : null;
  return year ? Number(year) : null;
}

/**
 * The edition displayed on a certificate, resolved only from data stored in
 * Evalora: an explicit `settings.season`, then the event's linked academic
 * year, then a year embedded in the event name. Returns null when no official
 * edition exists — the issue-time date is only a last resort in
 * `buildCertificateData`, never used while an official edition is present.
 */
export function seasonFromEvent(
  event: {
    name?: string | null;
    settings?: unknown;
    academic_year?: { name: string | null } | null;
  } | null,
): string | null {
  if (!event) return null;
  const settings = (event.settings ?? {}) as Record<string, unknown>;
  const explicit = typeof settings.season === "string" ? settings.season.trim() : "";
  if (explicit) return explicit;
  const fromAcademicYear = editionYearFromAcademicYear(event.academic_year?.name ?? null);
  if (fromAcademicYear) return fromAcademicYear;
  const match = String(event.name ?? "").match(/\b(19|20)\d{2}\b/);
  return match ? match[0] : null;
}

/** List every certificate-capable competition source in an organization. */
export async function listCertificateSources(
  admin: SupabaseClient,
  organizationId: string,
): Promise<CertificateSource[]> {
  const [{ data: phaseRows, error: phaseError }, { data: compRows, error: compError }] = await Promise.all([
    admin
      .from("competition_phase_classes")
      .select(`
        id, class_id, session_id, competition_id,
        phase:competition_event_phases!inner(
          id, phase_key, title, sort,
          event:competition_events!inner(id, name, settings, organization_id, academic_year:academic_years(name))
        ),
        class:classes(id, name, organization_id, academic_year:academic_years(name))
      `)
      .eq("phase.event.organization_id", organizationId)
      .limit(500),
    admin
      .from("competitions")
      .select("id, title, session_id, event_id, status, organization_id")
      .eq("organization_id", organizationId)
      .not("session_id", "is", null)
      .order("created_at", { ascending: false })
      .limit(500),
  ]);

  if (phaseError || compError) return [];

  type PhaseRow = {
    id: string;
    class_id: string | null;
    session_id: string | null;
    competition_id: string | null;
    phase: {
      id: string;
      phase_key: string;
      title: string;
      sort: number;
      event: {
        id: string;
        name: string;
        settings: unknown;
        organization_id: string;
        academic_year?: { name: string | null } | null;
      };
    } | null;
    class: {
      id: string;
      name: string;
      organization_id: string;
      academic_year?: { name: string | null } | null;
    } | null;
  };

  const phaseTyped = (phaseRows ?? []) as unknown as PhaseRow[];
  const sessionIds = [
    ...new Set(phaseTyped.map((r) => r.session_id).filter((v): v is string => !!v)),
  ];
  const compSessionIds = [
    ...new Set(((compRows ?? []) as Array<{ session_id: string | null }>).map((r) => r.session_id).filter((v): v is string => !!v)),
  ];
  const allSessionIds = [...new Set([...sessionIds, ...compSessionIds])];

  const statusBySession = new Map<string, string>();
  if (allSessionIds.length) {
    const { data: sessions } = await admin
      .from("quiz_sessions")
      .select("id, status")
      .in("id", allSessionIds)
      .limit(1000);
    for (const s of (sessions ?? []) as Array<{ id: string; status: string }>) {
      statusBySession.set(s.id, s.status);
    }
  }

  const sources: CertificateSource[] = [];

  for (const row of phaseTyped) {
    if (!row.phase?.event || row.phase.event.organization_id !== organizationId) continue;
    if (row.class && row.class.organization_id !== organizationId) continue;
    const status = row.session_id ? statusBySession.get(row.session_id) ?? null : null;
    // Official edition: event settings → event academic year → year in name →
    // class academic year. Server date is never consulted here.
    const season =
      seasonFromEvent(row.phase.event) ??
      editionYearFromAcademicYear(row.class?.academic_year?.name ?? null);
    const parts = [row.phase.event.name, row.phase.title, row.class?.name].filter(Boolean);
    sources.push({
      id: `pc:${row.id}`,
      kind: "phase_class",
      label: parts.join(" · "),
      competition_name: row.phase.event.name,
      phase_title: row.phase.title,
      phase_key: row.phase.phase_key,
      season,
      class_id: row.class_id,
      class_name: row.class?.name ?? null,
      session_id: row.session_id,
      competition_id: row.competition_id,
      event_id: row.phase.event.id,
      phase_id: row.phase.id,
      session_status: status,
      finalized: status === "ended",
    });
  }

  const compList = ((compRows ?? []) as Array<{
    id: string;
    title: string;
    session_id: string | null;
    event_id: string | null;
    status: string;
    organization_id: string;
  }>).filter((comp) => comp.organization_id === organizationId && comp.session_id);

  // Resolve the stored edition for competition rows through their event too.
  const compEventIds = [...new Set(compList.map((c) => c.event_id).filter((v): v is string => !!v))];
  const compEventsById = new Map<string, { name: string; settings: unknown; academic_year?: { name: string | null } | null }>();
  if (compEventIds.length) {
    const { data: evRows } = await admin
      .from("competition_events")
      .select("id, name, settings, academic_year:academic_years(name)")
      .in("id", compEventIds)
      .limit(500);
    for (const ev of ((evRows ?? []) as unknown as Array<{ id: string; name: string; settings: unknown; academic_year?: { name: string | null } | null }>)) {
      compEventsById.set(ev.id, ev);
    }
  }

  for (const comp of compList) {
    // Avoid duplicating a competition already represented by a phase class row.
    if (sources.some((s) => s.competition_id === comp.id)) continue;
    const status = statusBySession.get(comp.session_id!) ?? null;
    const season = comp.event_id ? seasonFromEvent(compEventsById.get(comp.event_id) ?? null) : null;
    sources.push({
      id: `c:${comp.id}`,
      kind: "competition",
      label: comp.title,
      competition_name: comp.title,
      phase_title: null,
      phase_key: null,
      season,
      class_id: null,
      class_name: null,
      session_id: comp.session_id,
      competition_id: comp.id,
      event_id: comp.event_id,
      phase_id: null,
      session_status: status,
      finalized: status === "ended",
    });
  }

  // Business rule — competition certificates are Final-Quiz only. Elimination,
  // preliminary (quarter-final), semi-final and tie-breaker phases must never
  // be offered as certificate sources, so they can neither be prepared
  // (Option A) nor issued (Option B). Standalone competitions that carry no
  // phase remain eligible. Both the pickers and the prepare/issue endpoints
  // resolve sources through this list, so this is the single enforcement
  // point. The E2E fixture (a standalone competition) is unaffected.
  const CERTIFICATE_PHASE_KEYS = new Set(["final", "grand_final"]);
  const eligible = sources.filter(
    (s) => s.kind === "competition" || CERTIFICATE_PHASE_KEYS.has(s.phase_key ?? ""),
  );

  eligible.sort((a, b) => Number(b.finalized) - Number(a.finalized) || a.label.localeCompare(b.label));
  return eligible;
}
