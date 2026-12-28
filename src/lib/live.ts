import type { SupabaseClient } from "@supabase/supabase-js";
import { responseWorkspaceFor } from "./responseTools";
import { assessPartsFromConfig, assessPartSummary, publicAssessParts } from "./assessParts";
import { publicDragDrop, type PublicDragDrop } from "./dragDrop";
import { normaliseMathWorkspace, type MathWorkspaceDefinition } from "./mathWorkspace";
import { publicIbInteractive } from "./ibInteractive";
import { normaliseCriterionShares } from "./criterionShares";
import { criterionTitle } from "./examResults";

export type LivePhase =
  | "waiting"
  | "countdown"
  | "question"
  | "time_expired"
  | "answer_reveal"
  | "leaderboard"
  | "podium"
  | "completed";

export interface LiveSessionTiming {
  status: string;
  mode?: string | null;
  phase?: string | null;
  current_question_index?: number | null;
  question_started_at?: string | null;
  question_deadline_at?: string | null;
}

export interface LiveAudioSettings {
  enabled: boolean;
  volume: number; // 0..1
  theme: "evergreen" | "focus" | "celebration" | "off";
  sound_effects: boolean;
  /**
   * Host switch for the soundtrack. `false` silences the public screen too and
   * keeps participant devices silent; `true` (default) lets the screen play.
   */
  music_enabled: boolean;
  /** Host switch for musical cues (correct, incorrect, transitions…). */
  sfx_enabled: boolean;
}

export interface LivePresentationSettings {
  animations_enabled: boolean;
  show_join_code_on_screen: boolean;
}

export interface ParsedLiveSettings {
  show_leaderboard: boolean;
  projector_enabled: boolean;
  max_participants: number;
  audio: LiveAudioSettings;
  presentation: LivePresentationSettings;
}

export function defaultLiveSessionSettings(
  maxParticipants: number,
  opts: { showLeaderboard?: boolean } = {},
): Record<string, unknown> {
  return {
    show_leaderboard: Boolean(opts.showLeaderboard),
    projector_enabled: true,
    max_participants: maxParticipants,
    audio: {
      enabled: true,
      volume: 0.6,
      theme: "evergreen",
      sound_effects: true,
      music_enabled: true,
      sfx_enabled: true,
    },
    presentation: {
      animations_enabled: true,
      show_join_code_on_screen: true,
    },
  };
}

export function parseLiveSettings(raw: unknown): ParsedLiveSettings {
  const settings = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const audio = (settings.audio && typeof settings.audio === "object" ? settings.audio : {}) as Record<string, unknown>;
  const presentation = (
    settings.presentation && typeof settings.presentation === "object" ? settings.presentation : {}
  ) as Record<string, unknown>;
  const theme = ["evergreen", "focus", "celebration", "off"].includes(String(audio.theme))
    ? (String(audio.theme) as LiveAudioSettings["theme"])
    : "evergreen";
  const volumeRaw = Number(audio.volume ?? 0.6);
  return {
    // Legacy sessions defaulted show_leaderboard to true. New sessions
    // explicitly write false unless the organizer authorizes a reveal.
    show_leaderboard: settings.show_leaderboard !== false,
    projector_enabled: settings.projector_enabled !== false,
    max_participants: Math.max(1, Number(settings.max_participants ?? 200) || 200),
    audio: {
      enabled: audio.enabled !== false,
      volume: Number.isFinite(volumeRaw) ? Math.min(1, Math.max(0, volumeRaw)) : 0.6,
      theme,
      sound_effects: audio.sound_effects !== false,
      // Sessions created before this switch existed keep their music: absence
      // is treated as "allowed", never as an opt-out.
      music_enabled: audio.music_enabled !== false,
      sfx_enabled: audio.sfx_enabled !== false && audio.sound_effects !== false,
    },
    presentation: {
      animations_enabled: presentation.animations_enabled !== false,
      show_join_code_on_screen: presentation.show_join_code_on_screen !== false,
    },
  };
}

export function questionDurationSeconds(
  row: SessionQuestionRow | null | undefined,
  quizSettings: Record<string, unknown> | null | undefined,
): number {
  return Math.max(5, Number(row?.time_limit_seconds ?? quizSettings?.time_per_question_seconds ?? 30) || 30);
}

export function questionDeadlineAt(
  session: LiveSessionTiming,
  row: SessionQuestionRow | null | undefined,
  quizSettings: Record<string, unknown> | null | undefined,
): string | null {
  if (session.question_deadline_at) return session.question_deadline_at;
  if (!session.question_started_at) return null;
  return new Date(
    new Date(session.question_started_at).getTime() + questionDurationSeconds(row, quizSettings) * 1000,
  ).toISOString();
}

/* ── Per-participant extra time ─────────────────────────────────────────
 * A shared countdown is right for the room, but a participant can lose time
 * to a dropped connection, a slow device or an accessibility need. The host
 * may grant that one participant a personal allowance (migration 0107) which
 * extends only when THEY may still answer. The session deadline, the room's
 * phase and every projected countdown are untouched, so nobody else's round
 * changes and the speed scoring of other participants is unaffected.
 */

/** Upper bound on one participant's allowance: 30 minutes. */
export const MAX_PARTICIPANT_EXTRA_TIME_MS = 30 * 60 * 1000;

/** Clamp a requested allowance to 0..MAX. Unreadable values mean "no extra time". */
export function normalizeExtraTimeMs(value: unknown): number {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.min(MAX_PARTICIPANT_EXTRA_TIME_MS, n);
}

/**
 * This participant's own deadline: the room's deadline plus their allowance.
 * Null when the room has no open question, in which case extra time has
 * nothing to extend.
 */
export function participantDeadlineAt(
  session: LiveSessionTiming,
  row: SessionQuestionRow | null | undefined,
  quizSettings: Record<string, unknown> | null | undefined,
  extraTimeMs: unknown = 0,
): string | null {
  const base = questionDeadlineAt(session, row, quizSettings);
  if (!base) return null;
  const extra = normalizeExtraTimeMs(extraTimeMs);
  const ms = new Date(base).getTime();
  if (!extra || !Number.isFinite(ms)) return base;
  return new Date(ms + extra).toISOString();
}

/**
 * Whether this participant may still submit an answer, honouring their own
 * allowance.
 *
 * Deliberately narrow: it only reopens the window that has already closed for
 * the room ("time_expired"). Every other phase rule is unchanged, so extra
 * time never lets anyone answer a question that has not opened, that has been
 * closed by the organizer, or that the room has moved past.
 */
export function answerWindowOpenFor(
  session: LiveSessionTiming,
  row: SessionQuestionRow | null | undefined,
  quizSettings: Record<string, unknown> | null | undefined,
  extraTimeMs: unknown = 0,
  now = new Date(),
): boolean {
  const phase = effectivePhase(session, row, quizSettings, now);
  if (phase === "question") return true;
  if (phase !== "time_expired") return false;
  const deadline = participantDeadlineAt(session, row, quizSettings, extraTimeMs);
  if (!deadline) return false;
  const ms = new Date(deadline).getTime();
  return Number.isFinite(ms) && now.getTime() <= ms;
}

/**
 * Derives the one effective presentation phase from authoritative DB
 * fields. Browser clocks only render the countdown; this server-side
 * derivation decides what data may be released.
 */
export function effectivePhase(
  session: LiveSessionTiming,
  row: SessionQuestionRow | null | undefined,
  quizSettings: Record<string, unknown> | null | undefined,
  now = new Date(),
): LivePhase {
  if (session.status === "ended") return session.phase === "podium" ? "podium" : "completed";
  if (session.status === "lobby") return "waiting";
  if (session.mode === "self_paced") {
    if (session.phase === "leaderboard") return "leaderboard";
    return session.status === "paused" ? "waiting" : "question";
  }
  if (session.phase === "answer_reveal") return "answer_reveal";
  if (session.phase === "leaderboard") return "leaderboard";
  if (session.phase === "podium") return "podium";
  if (!session.question_started_at || (session.current_question_index ?? -1) < 0) return "waiting";
  const starts = new Date(session.question_started_at).getTime();
  if (now.getTime() < starts) return "countdown";
  const deadline = questionDeadlineAt(session, row, quizSettings);
  if (deadline && now.getTime() > new Date(deadline).getTime()) return "time_expired";
  return "question";
}

export function isParticipantConnected(lastSeenAt: string | null | undefined, now = Date.now(), thresholdMs = 10_000) {
  if (!lastSeenAt) return false;
  const seen = new Date(lastSeenAt).getTime();
  return Number.isFinite(seen) && now - seen <= thresholdMs;
}

export interface RankableParticipant {
  id: string;
  display_name: string;
  avatar_key?: string | null;
  score: number | string;
  joined_at?: string | null;
}

export function rankedParticipants<T extends RankableParticipant>(
  participants: T[],
  answers: { participant_id: string; response_ms: number | null }[],
) {
  const responseByParticipant = new Map<string, number>();
  for (const a of answers) {
    responseByParticipant.set(
      a.participant_id,
      (responseByParticipant.get(a.participant_id) ?? 0) + Math.max(0, a.response_ms ?? 0),
    );
  }
  return [...participants]
    .map((p) => ({ ...p, total_response_ms: responseByParticipant.get(p.id) ?? Number.MAX_SAFE_INTEGER }))
    .sort((a, b) => {
      const score = Number(b.score) - Number(a.score);
      if (score !== 0) return score;
      if (a.total_response_ms !== b.total_response_ms) return a.total_response_ms - b.total_response_ms;
      return String(a.joined_at ?? "").localeCompare(String(b.joined_at ?? ""));
    });
}


/** Deterministic shuffle seeded by a string (stable across requests). */
export function seededShuffle<T>(arr: T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export interface ExamSectionMeta {
  id?: string;
  title?: string;
  randomize?: boolean;
  randomize_questions?: boolean;
  instructions?: string;
}

function sectionDisablesRandomization(sec: string, sections?: unknown): boolean {
  if (!Array.isArray(sections)) return false;
  const target = sec.trim().toUpperCase();
  const meta = (sections as ExamSectionMeta[]).find(
    (entry) => typeof entry?.id === "string" && entry.id.trim().toUpperCase() === target,
  );
  if (!meta) return false;
  if (meta.randomize === false || meta.randomize_questions === false) return true;
  if (typeof meta.instructions === "string" && /randomization\s+is\s+disabled/i.test(meta.instructions)) {
    return true;
  }
  return false;
}

/**
 * Randomize question rows deterministically for an attempt.
 * Preserves sections (e.g. Part A questions stay within Part A, Part B within Part B)
 * and keeps sections whose settings disable randomization in their authored order.
 * Guarantees no duplicate or missing questions.
 */
export function randomizeQuestionRows<T extends { questions?: { config?: unknown } | null }>(
  rows: T[],
  seed: string,
  sections?: unknown,
): T[] {
  if (!rows || rows.length <= 1) return rows ? [...rows] : [];
  const hasSections = rows.some((r) => {
    const cfg = r.questions?.config as Record<string, unknown> | null | undefined;
    return typeof cfg?.paper_section === "string";
  });
  if (!hasSections) {
    return seededShuffle(rows, seed);
  }

  // Preserve the order of sections while shuffling within each section
  const sectionOrder: string[] = [];
  const sectionGroups = new Map<string, T[]>();
  for (const row of rows) {
    const cfg = row.questions?.config as Record<string, unknown> | null | undefined;
    const sec = typeof cfg?.paper_section === "string" ? cfg.paper_section : "__default__";
    if (!sectionGroups.has(sec)) {
      sectionGroups.set(sec, []);
      sectionOrder.push(sec);
    }
    sectionGroups.get(sec)!.push(row);
  }

  const out: T[] = [];
  for (const sec of sectionOrder) {
    const group = sectionGroups.get(sec) ?? [];
    if (sectionDisablesRandomization(sec, sections)) {
      out.push(...group);
    } else {
      out.push(...seededShuffle(group, `${seed}:${sec}`));
    }
  }
  return out;
}

export interface SessionQuestionRow {
  id: string; // quiz_question id
  question_id: string;
  position: number;
  points: number | null;
  time_limit_seconds: number | null;
  questions: {
    id: string;
    type: string;
    prompt: string;
    prompt_doc: import("./content").RichDoc | null;
    explanation: string | null;
    explanation_doc: import("./content").RichDoc | null;
    points: number;
    topic?: string | null;
    difficulty?: string | null;
    config: Record<string, unknown> | null;
    question_options: { id: string; label: string; content_doc: import("./content").RichDoc | null; is_correct: boolean; position: number }[];
  };
}

export type QuizQuestionRow = SessionQuestionRow;

const QUIZ_CACHE_TTL_MS = 30_000;
const QUIZ_CACHE_MAX = 64;
const quizQuestionCache = new Map<string, { rows: SessionQuestionRow[]; expiresAt: number }>();
const quizQuestionInflight = new Map<string, Promise<SessionQuestionRow[]>>();

function serviceRoleQuizCacheKey(supabase: unknown, quizId: string): string | null {
  if (!supabase || typeof supabase !== "object") return null;
  const url = (supabase as { supabaseUrl?: unknown }).supabaseUrl;
  const key = (supabase as { supabaseKey?: unknown }).supabaseKey;
  const serviceKey = typeof process !== "undefined" ? process.env?.SUPABASE_SERVICE_ROLE_KEY : undefined;
  if (typeof url === "string" && url.length > 0 && serviceKey && key === serviceKey) {
    return `${url}::${quizId}`;
  }
  return null;
}

async function fetchQuizQuestionsUncached(
  supabase: SupabaseClient,
  quizId: string,
  options: { failOnError?: boolean } = {},
): Promise<SessionQuestionRow[]> {
  const { data, error } = await supabase
    .from("quiz_questions")
    .select("*, questions(*, question_options(*))")
    .eq("quiz_id", quizId)
    .order("position");
  if (options.failOnError && (error || !data)) throw new Error("Could not load examination paper.");
  return (data ?? []).map((r) => ({
    ...r,
    questions: {
      ...r.questions,
      points: Number(r.questions.points),
      question_options: [...(r.questions.question_options ?? [])].sort(
        (a: { position: number }, b: { position: number }) => a.position - b.position,
      ),
    },
  })) as SessionQuestionRow[];
}

export async function loadQuizQuestions(
  supabase: SupabaseClient,
  quizId: string,
  options: { failOnError?: boolean } = {},
): Promise<SessionQuestionRow[]> {
  const cacheKey = serviceRoleQuizCacheKey(supabase, quizId);
  if (!cacheKey) return fetchQuizQuestionsUncached(supabase, quizId, options);

  const cached = quizQuestionCache.get(cacheKey);
  if (cached && Date.now() < cached.expiresAt) return cached.rows;

  const existing = quizQuestionInflight.get(cacheKey);
  if (existing) return existing;

  const promise = fetchQuizQuestionsUncached(supabase, quizId, options)
    .then((rows) => {
      if (rows.length > 0) {
        if (quizQuestionCache.size >= QUIZ_CACHE_MAX && !quizQuestionCache.has(cacheKey)) {
          const oldest = quizQuestionCache.keys().next().value;
          if (oldest !== undefined) quizQuestionCache.delete(oldest);
        }
        quizQuestionCache.set(cacheKey, { rows, expiresAt: Date.now() + QUIZ_CACHE_TTL_MS });
      }
      return rows;
    })
    .finally(() => {
      quizQuestionInflight.delete(cacheKey);
    });

  quizQuestionInflight.set(cacheKey, promise);
  return promise;
}

/**
 * The question as a participant/candidate may see it.
 * Correctness, accepted answers, numeric solutions and pair mappings
 * are stripped — they never leave the server before grading.
 */
export type PublicQuestionView = Record<string, unknown> & {
  quiz_question_id: string;
  question_id: string;
  type: string;
  prompt: string;
  points: number;
  options: { id: string; label: string; content_doc?: unknown }[];
  /**
   * Candidate-safe drag-and-drop view: labels, capacities, mode and guidance.
   * The marking key has no field to travel in — see `publicDragDrop`.
   */
  dragdrop?: PublicDragDrop | null;
  /**
   * The response sheet: section headings, hints, sizes and which tools the
   * candidate may use. Carries no answer and no marking key — a problem-solving
   * question has neither, which is why it is marked by a teacher.
   */
  math_workspace?: MathWorkspaceDefinition | null;
  /** Candidate-safe IB interactive layer (inline blanks, tiles, zones, links). */
  ib?: import("./ibInteractive").PublicIbInteractive | null;
};

export function publicQuestion(
  row: SessionQuestionRow,
  opts: { randomizeOptions?: boolean; seed?: string; calculatorByDefault?: boolean; calculatorKind?: import("./calculatorPolicy").CalculatorKind } = {},
) {
  const q = row.questions;
  const cfg = (q.config ?? {}) as Record<string, unknown>;
  const baseOptions = q.question_options.map((o) => ({ id: o.id, label: o.label, content_doc: o.content_doc ?? null }));
  let options = baseOptions;
  if (opts.randomizeOptions && ["single_choice", "multiple_select", "poll"].includes(q.type)) {
    const hasFixedOption = baseOptions.some((o) => {
      const txt = (o.label ?? "").toLowerCase();
      return txt.includes("all of the above") || txt.includes("none of the above") || txt.includes("toutes les réponses");
    });
    const allowShuffle = cfg.randomize_options !== false && !hasFixedOption;
    if (allowShuffle) {
      options = seededShuffle(baseOptions, `${opts.seed ?? ""}:${q.id}`);
    }
  }
  const optionBackedTypes = ["single_choice", "multiple_select", "true_false", "poll", "ordering"];
  // The composition environment is derived from the question itself. Only the
  // tool description travels: never marking criteria, never an answer key.
  const workspace = responseWorkspaceFor({ ...q, config: cfg }, { calculatorByDefault: opts.calculatorByDefault });
  const out: PublicQuestionView = {
    quiz_question_id: row.id,
    question_id: q.id,
    type: q.type,
    // A calculator rides along with every question that permits one,
    // including objective questions with a native interface and no
    // composition workspace at all.
    calculator: workspace.calculator.enabled,
    calculatorKind: opts.calculatorKind ?? "scientific",
    prompt: q.prompt,
    prompt_doc: q.prompt_doc ?? null,
    points: Number(row.points ?? q.points),
    media_url: (cfg.media_url as string) ?? null,
    media_type: (cfg.media_type as string) ?? null,
    // Short-answer question_options contain accepted answers. They must
    // never be serialized before an authorized reveal.
    options: optionBackedTypes.includes(q.type) ? options : [],
    // Send the complete candidate-safe workspace. The editor reads the starter
    // and constraints for every enabled construction (not only graph/geometry);
    // omitting a configured Venn/tree/stem-leaf/statistics/table block leaves a
    // typed assess-parts question with a broken working tab after refresh.
    response_workspace: workspace.tools.length || workspace.graph.enabled || workspace.geometry.enabled ||
      workspace.statistics?.enabled || workspace.dataTable?.enabled || workspace.venn?.enabled ||
      workspace.probabilityTree?.enabled || workspace.stemLeaf?.enabled
      ? {
          tools: workspace.tools,
          graph: workspace.graph,
          geometry: workspace.geometry,
          statistics: workspace.statistics,
          dataTable: workspace.dataTable,
          venn: workspace.venn,
          probabilityTree: workspace.probabilityTree,
          stemLeaf: workspace.stemLeaf,
          guidance: workspace.guidance,
          requirement: workspace.requirement,
          defaultTool: workspace.defaultTool,
          // `source` is an authoring diagnostic, not candidate information.
          source: "configured",
        }
      : null,
  };
  // Topic + MYP criterion power the formative feedback summary; they are
  // curriculum metadata, never answer information.
  out.topic = q.topic ?? null;
  // A question may span criteria (the printed matching exercise carries two
  // Criterion A and two Criterion C marks). Send the split so the result
  // engine can keep the paper's totals exact; when there is no valid split the
  // single printed criterion is used exactly as before.
  const criterionShares = normaliseCriterionShares(cfg.criterion_shares, Number(row.points ?? q.points));
  out.criterion_shares = criterionShares;
  out.criterion = criterionShares
    ? null
    : typeof cfg.myp_criterion === "string" ? cfg.myp_criterion : null;
  out.strand = typeof cfg.strand === "string" ? cfg.strand : null;
  // The MYP criterion is part of the paper the candidate is answering, not
  // hidden metadata: the source paper prints it beside every question number,
  // so the candidate and the marker see the same label, level and mark value.
  out.question_meta = {
    question_number: typeof cfg.question_number === "number"
      ? cfg.question_number
      : Number.isFinite(Number(cfg.question_number)) ? Number(cfg.question_number) : null,
    // One record may stand for a printed group such as Q15–18. The label and
    // span keep the paper numbering intact in the navigator and the "of N".
    question_label: typeof cfg.question_label === "string" && cfg.question_label.trim()
      ? cfg.question_label.trim()
      : null,
    question_span: Number.isFinite(Number(cfg.question_span)) && Number(cfg.question_span) > 0
      ? Math.min(20, Math.floor(Number(cfg.question_span)))
      : null,
    paper_section: typeof cfg.paper_section === "string" ? cfg.paper_section : null,
    criterion: criterionShares ? null : typeof cfg.myp_criterion === "string" ? cfg.myp_criterion : null,
    criterion_label: typeof cfg.criterion_label === "string"
      ? cfg.criterion_label
      : (typeof cfg.myp_criterion === "string" ? `Criterion ${cfg.myp_criterion}` : null),
    // The paper may name the criterion itself; when it does not, the shared
    // MYP vocabulary supplies the official title so the screen, the printed
    // paper and every report call the same criterion the same thing.
    criterion_title: typeof cfg.criterion_title === "string"
      ? cfg.criterion_title
      : criterionTitle(typeof cfg.myp_criterion === "string" ? cfg.myp_criterion : null),
    difficulty_level: typeof cfg.difficulty_level === "string" ? cfg.difficulty_level : null,
    marks: Number.isFinite(Number(cfg.marks)) ? Number(cfg.marks) : Number(row.points ?? q.points),
  };
  if (q.type === "assess_parts") {
    out.assess_parts = publicAssessParts(assessPartsFromConfig(cfg));
  }
  if (q.type === "ordering") {
    out.options = seededShuffle(baseOptions, `${opts.seed ?? ""}:${q.id}:ord`);
  }
  if (q.type === "dragdrop") {
    // Candidate-safe: labels, capacities, mode and guidance. The key stays on
    // the server — `publicDragDrop` has no field to carry it.
    out.dragdrop = publicDragDrop(cfg.dragdrop, opts.seed ?? "");
    // Marking-scheme text may name answers; it is release-gated elsewhere and
    // is deliberately not sent with the question.
  }
  if (q.type === "math_workspace") {
    // Candidate-safe by construction: the definition holds section headings,
    // sizes and tool switches. There is no field for an expected answer.
    out.math_workspace = normaliseMathWorkspace(cfg.math_workspace);
  }
  // Additive IB interactive layer — publicIbInteractive strips every answer
  // key before anything leaves the server.
  const ibPublic = publicIbInteractive(cfg.ib as Parameters<typeof publicIbInteractive>[0]);
  if (ibPublic) out.ib = ibPublic;
  if (q.type === "matching") {
    const pairs = (cfg.pairs as { left: string; right: string }[]) ?? [];
    const mode = cfg.match_mode === "sort"
      ? "sort"
      : cfg.match_mode === "letters" ? "letters" : "match";
    out.match_mode = mode;
    if (mode === "sort") {
      // Tiles are dragged into categories: shuffle the tiles, list each category once.
      out.matching_lefts = seededShuffle(pairs.map((p) => p.left), `${opts.seed ?? ""}:${q.id}:tiles`);
      out.matching_rights = [...new Set(pairs.map((p) => p.right))];
    } else if (mode === "letters") {
      // The formula bank is in prompt_doc; only the rows the candidate must
      // label travel here. `right` never leaves the server.
      const storedRows = Array.isArray(cfg.rows) ? (cfg.rows as Record<string, unknown>[]) : [];
      const metaByLeft = new Map(
        storedRows
          .filter((row) => typeof row.left === "string")
          .map((row) => [String(row.left), row]),
      );
      out.matching_lefts = pairs.map((p) => p.left);
      out.matching_rights = [];
      out.matching_rows = pairs.map((pair, index) => {
        const meta = metaByLeft.get(pair.left) ?? {};
        const printed = Number(meta.number);
        return {
          label: Number.isFinite(printed) ? String(printed) : String(index + 15),
          criterion: typeof meta.criterion === "string" && meta.criterion.trim()
            ? meta.criterion.trim().toUpperCase().slice(0, 2)
            : null,
          left: pair.left,
        };
      });
    } else {
      out.matching_lefts = pairs.map((p) => p.left);
      out.matching_rights = seededShuffle(pairs.map((p) => p.right), `${opts.seed ?? ""}:${q.id}:mat`);
    }
  }
  return out;
}

export interface AnswerReveal {
  correct_option_ids: string[];
  accepted_answers: string[];
  numeric_answer: number | null;
  tolerance: number | null;
  correct_order: string[];
  matching_pairs: { left: string; right: string }[];
  summary: string[];
  /** Marking scheme / guidance — populated only by the released feedback path. */
  marking_criteria?: string | null;
  next_time_hint?: string | null;
}

/**
 * The pedagogical block a candidate sees *after* their result is released:
 * what the question assessed, the marking scheme, and how to approach the same
 * idea next time. It deliberately contains no answer key — the key travels in
 * `summary`, which the release path already gated — so appending this to a
 * released reveal cannot leak anything earlier than it is due.
 *
 * Never call this before submission + publication: `/api/exam/state` is the
 * single place that decides, and it only builds a reveal inside that gate.
 */
export function releasedFeedback(row: SessionQuestionRow): { marking_criteria: string | null; next_time_hint: string | null } {
  const cfg = (row.questions.config ?? {}) as Record<string, unknown>;
  const text = (value: unknown, max: number) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, max) : null;
  return {
    marking_criteria: text(cfg.marking_criteria, 2400),
    next_time_hint: text(cfg.next_time_hint, 800),
  };
}

/** Builds the answer key for an organizer-authorized reveal. Server only. */
export function answerReveal(row: SessionQuestionRow): AnswerReveal {
  const q = row.questions;
  const cfg = (q.config ?? {}) as Record<string, unknown>;
  const correctOptions = q.question_options.filter((o) => o.is_correct);
  const reveal: AnswerReveal = {
    correct_option_ids: correctOptions.map((o) => o.id),
    accepted_answers: q.type === "short_answer" ? correctOptions.map((o) => o.label) : [],
    numeric_answer: q.type === "numeric" && Number.isFinite(Number(cfg.numeric_answer)) ? Number(cfg.numeric_answer) : null,
    tolerance: q.type === "numeric" ? Number(cfg.tolerance ?? 0) : null,
    correct_order: q.type === "ordering" ? q.question_options.map((o) => o.label) : [],
    matching_pairs:
      q.type === "matching" ? ((cfg.pairs as { left: string; right: string }[]) ?? []) : [],
    summary: [],
  };

  if (["single_choice", "multiple_select", "true_false"].includes(q.type)) {
    reveal.summary = correctOptions.map((o) => o.label);
  } else if (q.type === "short_answer") {
    reveal.summary = reveal.accepted_answers;
  } else if (q.type === "numeric" && reveal.numeric_answer !== null) {
    reveal.summary = [
      `${reveal.numeric_answer}${reveal.tolerance ? ` (± ${reveal.tolerance})` : ""}`,
    ];
  } else if (q.type === "ordering") {
    reveal.summary = reveal.correct_order;
  } else if (q.type === "matching") {
    reveal.summary = reveal.matching_pairs.map((p) => `${p.left} → ${p.right}`);
  } else if (q.type === "assess_parts") {
    reveal.summary = assessPartSummary(assessPartsFromConfig(cfg));
  } else if (q.type === "poll") {
    reveal.summary = ["Poll question — no correct answer."];
  } else if (q.type === "open_ended") {
    reveal.summary = ["Written response — marked by the organizer."];
  }
  return reveal;
}

export function revealedQuestion(
  row: SessionQuestionRow,
  opts: { randomizeOptions?: boolean; seed?: string } = {},
) {
  return {
    ...publicQuestion(row, opts),
    reveal: answerReveal(row),
    explanation: row.questions.explanation ?? null,
    explanation_doc: row.questions.explanation_doc ?? null,
  };
}
