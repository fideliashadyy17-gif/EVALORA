/**
 * EVALORA AI CORE — deterministic intent routing.
 *
 * This module is pure: no database, no model, no `server-only`. It exists so the
 * router can be tested exhaustively and so the fallback path is readable on its
 * own. `planner.ts` composes it with the registry, permissions and the model.
 */

/** What the current page already knows, so rules need not ask twice. */
export interface PageFacts {
  surface?: string;
  classId?: string | null;
  subjectId?: string | null;
  studentId?: string | null;
  teacherId?: string | null;
  academicYearId?: string | null;
  sessionDate?: string | null;
  sessionSlot?: string | null;
}

export interface PlanStep {
  tool: string;
  args: Record<string, unknown>;
  why: string;
}

export interface RulePlan {
  steps: PlanStep[];
  refusal?: string;
  note?: string;
}

/** Validates a model-authored plan against the registry and its schemas. */
import { getTool } from "./tools";

/**
 * Mirrors `isKnownPermission` in agents.ts. The intent router is deliberately
 * pure (no registry import), so it recognises the shape and the handler — which
 * does import the registry — is the authority on what is really granted.
 */
const PERMISSION_SHAPE = /^[a-z][a-z_]*\.[a-z][a-z_]*$/;
export const isKnownPermissionKey = (key: string): boolean => PERMISSION_SHAPE.test(key);

export const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i;

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20,
};

/**
 * The number of items an instruction asks for, or null when it names none.
 *
 * Tolerant of the words people actually insert, and of a spelled-out number
 * ("create ten questions"), which is how a large share of instructions are
 * phrased. Bounded to 1–60: a larger figure is a typo, and the handlers clamp
 * their own maxima anyway.
 */
export function countFrom(text: string, noun: string): number | null {
  // "10-question quiz" writes the count into a compound adjective, so the digit
  // may be joined to the noun by a hyphen instead of a space. Built from parts
  // rather than one nested template literal, where the backslashes silently
  // doubled and the pattern matched a literal backslash instead of whitespace.
  const spelled = Object.keys(NUMBER_WORDS).join("|");
  const numbers = "(?:\\d{1,2}|\\b(?:" + spelled + ")\\b)";
  const filler = "(?:\\s+[\\w-]+){0,6}?";
  const join = "[\\s-]+";
  const pattern = new RegExp("(" + numbers + ")" + filler + join + noun + "\\b", "i");
  const match = pattern.exec(text);
  if (!match) return null;
  const raw = match[1].toLowerCase();
  const value = /^\d+$/.test(raw) ? Number(raw) : NUMBER_WORDS[raw];
  if (!Number.isFinite(value) || value < 1 || value > 60) return null;
  return value;
}

/**
 * The duration an instruction asks for, in minutes.
 *
 * "20-minute", "20 minutes", "20 mins", "2 hours". The previous version tried the
 * minutes pattern first and fell through to an hours pattern when it missed —
 * but "20-minute" has a hyphen, so it missed and "hour" matched nothing while a
 * bare digit was still picked up elsewhere, producing a 1200-minute quiz that
 * claimed to be 20.
 */
export function durationMinutesFrom(text: string): number | undefined {
  const minutes = /\b(\d{1,4})\s*(?:-\s*)?(?:minutes?|mins?)\b/i.exec(text);
  if (minutes) {
    const value = Number(minutes[1]);
    if (value >= 1 && value <= 1440) return value;
  }
  const hours = /\b(\d{1,2})(?:\.(\d))?\s*(?:-\s*)?(?:hours?|hrs?)\b/i.exec(text);
  if (hours) {
    const value = Math.round((Number(hours[1]) + (hours[2] ? Number(`0.${hours[2]}`) : 0)) * 60);
    if (value >= 1 && value <= 1440) return value;
  }
  return undefined;
}

export function difficultyMixFrom(text: string): { easy: number; medium: number; hard: number } | undefined {
  if (!/\b(different|mixed|varying|varied|range of|spread of|all)\b[^.]{0,24}difficult/i.test(text) &&
      !/\bdifficulty (?:levels|mix|range)\b/i.test(text)) {
    return undefined;
  }
  return { easy: 0.3, medium: 0.4, hard: 0.3 };
}

/* ── Rule-based intent routing ──────────────────────────────────────── */


/**
 * Resolves a phrase to a REAL catalogue topic key, or null.
 *
 * Injected rather than imported so this module stays pure (no registry, no
 * server-only boundary). Without it the router cannot safely guess a topic: a
 * key that does not exist yields a paper with zero questions.
 */
export type TopicResolver = (text: string) => string | null;

export interface IntentRule {
  name: string;
  test: (text: string) => boolean;
  /**
   * Builds the step. `facts` carries what the current page already knows — the
   * selected class, subject, day — so an instruction like "take the register"
   * does not have to repeat what the user can already see.
   */
  build: (
    text: string,
    resolveTopic?: TopicResolver,
    facts?: PageFacts,
    /**
     * Asks the user a precise question instead of falling through to the
     * generic "could not map" reply. The rule returns null after deferring, so
     * a request whose subject cannot be resolved never silently becomes a
     * paper about the wrong subject.
     */
    defer?: (question: string, why: string) => void,
    /**
     * The WHOLE instruction. A clause builds its own step, but some facts live
     * in the next sentence: "Create a competition named X. Create exactly one
     * phase named Y containing 20 questions." states the phases outside the
     * clause that creates the competition.
     */
    full?: string,
  ) => PlanStep | null;
}

export const text = (instruction: string): string => instruction.trim();

/**
 * The competition name the sentence STATES, or null when it names none.
 *
 * "named X", "appelée X", "nommée X", "called X", "titled X" or «X» — but never
 * the name of a PHASE ("one phase named X" names the phase, not the
 * competition). The planner's refusal guard uses the same rule: a request with
 * no stated name must be asked about, not filled in from the instruction text.
 */
export function competitionNameIn(instruction: string): string | null {
  const verbs = /(?:appel[ée]e?|nomm[ée]e?|named|called|titled)\s+[«"'\u201c]?([^»"'\u201d.,;]{2,120})/gi;
  let match: RegExpExecArray | null;
  while ((match = verbs.exec(instruction))) {
    const before = instruction.slice(Math.max(0, match.index - 24), match.index).toLowerCase();
    if (/\b(phases?|\u00e9tapes?|rounds?)\s*$/.test(before)) continue; // a phase name, not the competition
    return match[1].trim();
  }
  return /[«"'\u201c]([^»"'\u201d]{2,120})[»"'\u201d]/.exec(instruction)?.[1]?.trim() ?? null;
}

export const INTENT_RULES: IntentRule[] = [
  {
    name: "register_agent",
    // Registration is a distinct verb from revocation; "set up"/"configure" are
    // how people actually phrase it.
    test: (t) =>
      /\b(register|create|add|configure|set up|setup|connect|provision|onboard)\b/i.test(t) &&
      /\b(agent|credential|integration)\b/i.test(t) &&
      !/\b(revoke|disconnect|remove|delete)\b/i.test(t),
    build: (t) => {
      const client =
        /\bchatgpt\b/i.test(t) ? "chatgpt"
        : /\bclaude\b/i.test(t) ? "claude"
        : /\b(gemini|bard)\b/i.test(t) ? "gemini"
        : /\b(mcp|model context protocol)\b/i.test(t) ? "mcp"
        : /\b(rest|api)\b/i.test(t) ? "api"
        : "mcp";
      // The named permissions, if the teacher listed any.
      const named = (t.match(/\b[a-z_]+\.[a-z_]+\b/g) ?? []).filter((key) => isKnownPermissionKey(key));
      const name =
        /(?:called|named)\s+["“']?([^"”'.,;]{2,60})/i.exec(t)?.[1]?.trim() ??
        `EVALORA ${client} agent`;
      return {
        tool: "register_ai_agent",
        args: {
          name: name.slice(0, 120),
          client,
          description: text(t).slice(0, 500),
          ...(named.length ? { allowed_permissions: named.join(",") } : {}),
        },
        why: "The instruction asks for an agent credential to be set up.",
      };
    },
  },
  {
    name: "revoke_agent",
    test: (t) => /\b(revoke|disconnect)\b.*\b(agent|chatgpt|claude|gemini|mcp)\b/i.test(t) && UUID_RE.test(t),
    build: (t) => ({
      tool: "revoke_ai_agent",
      args: { agent_id: UUID_RE.exec(t)![0], reason: text(t).slice(0, 400), confirm: true },
      why: "The instruction names an agent credential and a revocation.",
    }),
  },
  {
    name: "publish_results",
    test: (t) => /\b(publish|release|withdraw|unpublish)\b/i.test(t) && /\b(result|mark)s?\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (!id) return null;
      return {
        tool: "publish_results",
        args: { examination_id: id, publish: !/unpublish|withdraw/i.test(t), confirm: true },
        why: "The instruction publishes or withdraws results for a named examination.",
      };
    },
  },
  {
    name: "publish_examination",
    test: (t) => /\b(publish|open|release)\b/i.test(t) && /\b(exam|examination|paper)\b/i.test(t) && !/\bresult/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (!id) return null;
      return {
        tool: "publish_examination",
        args: { examination_id: id, status: /\bopen\b/i.test(t) ? "open" : "scheduled", confirm: true },
        why: "The instruction publishes a named examination.",
      };
    },
  },
  {
    name: "grade_adjustment",
    test: (t) => /\b(adjust|add|bonus)\b[\s\S]*\b(marks?|points?|grade)\b/i.test(t) && UUID_RE.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)![0];
      const points = Number(/([0-9]+(?:\.[0-9]+)?)\s*(?:marks?|points?)/i.exec(t)?.[1] ?? "");
      if (!Number.isFinite(points) || points <= 0) return null;
      return {
        tool: "apply_grade_adjustment",
        args: { examination_id: id, points, reason: text(t).slice(0, 400), confirm: true },
        why: "The instruction asks for a score adjustment on a named examination.",
      };
    },
  },
  {
    name: "update_examination",
    // Editing an existing examination is an everyday teacher action and needs no
    // UUID: "the last one", "my Grade 9 exam", "the draft". The handler resolves
    // the reference through a real query and refuses if it is ambiguous.
    test: (t) =>
      /\b(update|change|modify|edit|amend|adjust|extend|shorten|replace|swap|correct|fix|tidy|improve)\b/i.test(t) &&
      /\b(exam|examination|paper)\b/i.test(t) &&
      !/\b(create|make|build|generate|new)\b[^.]{0,20}\b(exam|examination|paper)\b/i.test(t) &&
      !/\b(duplicate|copy|clone)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      // Only the parameters the sentence actually states; anything else would be
      // the assistant inventing a change the teacher did not ask for.
      const args: Record<string, unknown> = {};
      const duration = durationMinutesFrom(t);
      if (duration) args.duration_minutes = duration;
      const passMark = /\bpass\s*mark[^0-9]{0,12}(\d{1,3})\s*%?/i.exec(t)?.[1];
      if (passMark) args.pass_mark_percent = Number(passMark);
      const title = /\b(?:retitle|rename|call it)\s+["“']([^"”']{2,120})/i.exec(t)?.[1];
      if (title) args.title = title;
      if (!id && !Object.keys(args).length) return null;
      return {
        tool: "update_examination",
        args: {
          ...(id ? { examination_id: id } : { reference: text(t) }),
          ...args,
        },
        why: "The instruction asks to change an existing examination.",
      };
    },
  },
  {
    name: "refine_examination",
    // "improve it / fix the wrong answers" is a validation-and-report request.
    // It must NOT be answered by silently rewriting questions.
    test: (t) =>
      /\b(improve|fix|correct|check|review|tidy|proofread)\b/i.test(t) &&
      /\b(exam|examination|paper|questions?)\b/i.test(t) &&
      !/\b(create|make|build|generate|update|change|modify|edit)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      return {
        tool: "validate_examination",
        args: id ? { examination_id: id } : { reference: text(t) },
        why: "The instruction asks for the examination to be checked for problems.",
      };
    },
  },
  {
    name: "create_competition",
    // A competition is its own action: "Crée une compétition" must reach the
    // competition tool, never the examination family and never the generic
    // "could not map it to a specific action" reply.
    test: (t) =>
      /\b(create|build|make|start|launch|organize|organise|set\s*up|prepare|pr[ée]parer?|draft|cr[ée]er?|fais|faire|organiser?|lancer?)\b/i.test(t) &&
      /\b(?:comp[ée]titions?|concours|tournois?|tournaments?)\b/i.test(t),
    build: (t, _resolveTopic, _facts, _defer, full = t) => {
      // A name the sentence states is the name the draft gets. Without one the
      // instruction itself becomes the title (the create_quiz precedent) — a
      // draft an administrator renames on the Competitions page, not a name the
      // router invented.
      const named = competitionNameIn(t);
      // "appelée Maths Sprint pour la Grade 9" names the competition "Maths
      // Sprint"; the tail states the level, which travels as grade_label.
      const title = named
        ? named.replace(/\s+(?:pour|for|dans|in|sur|on|à|au)\b.*$/i, "").trim() || named
        : text(t).slice(0, 160);
      // "for CE2 students" names the CLASS; "Grade 4" inside a competition
      // name is a level word, not the class. Class-shaped labels after
      // for/pour/dans/in win; the bare label scan is bounded by word edges so
      // "mathematics" can never leak a "CI" out of its middle.
      const level =
        /(?:for|pour|dans|in)\s+(AP1\s*\((?:AB|BC)\)|CE[12]|CP|CM1|CI|KG|Grade\s*\d{1,2})\s+(?:students?|\u00e9l\u00e8ves?|pupils?|class)/i.exec(t)?.[1] ??
        /\b(AP1\s*\((?:AB|BC)\)|CE[12]|CP|CM1|CI|KG|myp\s*[1-5]|grade\s*\d{1,2}|classe\s*\d{1,2})\b/i.exec(t)?.[0] ??
        /(?:level|niveau)\s+([A-Za-z]{1,5}\s?\d{0,2})/i.exec(t)?.[1];
      const category = /(?:category|cat[ée]gorie)\s+([A-Za-z]{3,40})/i.exec(t)?.[1];
      // "one phase named Calculus Competition ... 20 questions": the phases the
      // sentence names are planned with their exact counts. The model path
      // handles richer structures; this keeps the deterministic fallback honest
      // for the common single-phase request.
      // The phases may be stated in another sentence of the request, so they
      // are read from the whole instruction, not just this clause.
      const phaseMatch = /(\d{1,2}|one|two|three|four|five)\s+phases?\s+(?:named|called|appel[ée]e?|nomm[ée]e?)\s+[«"'“]?([^»"'”.,;]{2,60}?)(?=\s+and\b|\s+(?:containing|with|comprising)\b|[,.;]|$)/i.exec(full);
      const phaseCount = phaseMatch ? (/^\d{1,2}$/.test(phaseMatch[1]) ? Number(phaseMatch[1]) : { one: 1, two: 2, three: 3, four: 4, five: 5 }[phaseMatch[1].toLowerCase()] ?? 1) : 0;
      // "containing exactly 20 mathematics questions" states the count just as
      // plainly as "20 questions": the words in between name the subject.
      const phaseQuestionCount = Number(/(\d{1,3})\s+(?:[a-zà-ÿ]+\s+)?questions?\b/i.exec(full)?.[1] ?? "");
      const phases = phaseCount === 1 && phaseMatch
        ? [{
            title: phaseMatch[2].trim(),
            ...(Number.isFinite(phaseQuestionCount) && phaseQuestionCount >= 1 ? { max_questions: phaseQuestionCount } : {}),
          }]
        : undefined;
      return {
        tool: "create_competition",
        args: {
          title,
          ...(level ? { grade_label: level.replace(/\b([a-z])/, (m) => m.toUpperCase()) } : {}),
          ...(category ? { category } : {}),
          ...(phases ? { phases } : {}),
        },
        why: "The instruction asks for a new competition; it is created as a draft.",
      };
    },
  },
  {
    name: "create_examination",
    // English and French: "Prépare un examen" is as everyday as "prepare an
    // exam", and both must reach this rule rather than the generic refusal.
    test: (t) =>
      /\b(create|build|make|generate|prepare|pr[ée]parer?|draft|write|cr[ée]er?|fais|faire|r[ée]diger?|[ée]cris|ecrire)\b/i.test(t) &&
      /\b(exam|examination|paper|test|assessment|examens?|(?:[ée]preuve|epreuve)s?)\b/i.test(t),
    build: (t) => ({
      tool: "create_examination",
      args: { instruction: text(t), source: "auto" },
      why: "The instruction asks for a new examination.",
    }),
  },
  {
    name: "create_quiz",
    test: (t) => /\b(create|build|make|generate|prepare|pr[ée]parer?|cr[ée]er?|fais|faire)\b/i.test(t) && /\bquiz\b/i.test(t),
    build: (t, resolveTopic, _facts, defer) => {
      const count = countFrom(t, "questions?");
      // The topic MUST be forwarded when the sentence names one: "a fractions
      // quiz" filled with the grade's default algebra material is a plausible
      // object about the wrong subject, which is worse than a refusal. A NAMED
      // subject the catalogue cannot resolve therefore becomes a precise
      // question instead of the generic "could not map" reply. When NO subject
      // is named ("a quiz for my class"), the handler's grade-default topics
      // are the designed answer and the plan proceeds.
      const topic = resolveTopic?.(t) ?? null;
      const named = /(?:\bsur\b|\bon\b|\babout\b)\s+([^.;,]{3,80})/i.exec(t)?.[1]?.trim() ?? null;
      if (named && !topic) {
        defer?.(
          `Which topic should the quiz cover? “${named.slice(0, 60)}” is not one EVALORA can generate from.`,
          "The instruction names a subject the question generator cannot produce.",
        );
        return null;
      }
      const duration = durationMinutesFrom(t);
      // "four options per question" is as common as "4 options".
      const optionsWord = /\b(\d|one|two|three|four|five|six|seven|eight)\s*(?:answer\s+)?(?:options|choices)\b/i.exec(t)?.[1];
      const SPELLED: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8 };
      const options = optionsWord
        ? String(/^\d$/.test(optionsWord) ? Number(optionsWord) : SPELLED[optionsWord.toLowerCase()])
        : undefined;
      const gradeLabel = /(myp\s*[1-5]|grade\s*\d{1,2})/i.exec(t)?.[0];
      return {
        tool: "create_quiz",
        args: {
          title: text(t).slice(0, 150) || "New quiz",
          grade_label: gradeLabel ? gradeLabel.replace(/\b([a-z])/, (m) => m.toUpperCase()) : undefined,
          ...(duration ? { duration_minutes: duration } : {}),
          ...(options ? { options_per_question: Number(options) } : {}),
          generate: { question_count: count ?? 8, ...(topic ? { topics: [topic] } : {}) },
        },
        why: topic
          ? "The instruction asks for a quiz on a named topic."
          : "The instruction asks for a quiz; its grade's default topics fill it.",
      };
    },
  },
  {
    name: "generate_question",
    // "Create 10 questions on fractions" is a request for questions, not a
    // request EVALORA cannot understand. The count becomes `count`, and the
    // questions are saved when the teacher asked for them to exist.
    test: (t) =>
      /\b(generate|author|create|make|build|give me|add|write|produce|prepare|pr[ée]parer?|cr[ée]er?|fais|faire|draft)\b/i.test(t) &&
      /\bquestions?\b/i.test(t) &&
      !/\b(exam|examination|paper|test|assessment|quiz)\b/i.test(t),
    build: (t, resolveTopic, _facts, defer) => {
      // The topic MUST come from the catalogue. The previous hand-written list
      // named topics that do not exist ("fractions", "trigonometry"), so those
      // instructions generated zero questions. With a sink bound, the miss asks
      // the teacher precisely which topic is meant instead of declaring that
      // the request could not be mapped.
      const topic = resolveTopic?.(t) ?? null;
      if (!topic) {
        defer?.(
          "Which topic should the questions cover? Name one I can generate from.",
          "The question generator only produces topics in the catalogue.",
        );
        return null;
      }
      // One extractor for every rule: tolerant of the words a teacher inserts
      // between the number and the noun, and of a spelled-out number.
      const asked = countFrom(t, "questions?");
      const mix = difficultyMixFrom(t);
      const gradeLabel = /(myp\s*[1-5]|grade\s*\d{1,2})/i.exec(t)?.[0];
      return {
        tool: "generate_question",
        args: {
          topic,
          difficulty: /\b(hard|challenging)\b/i.test(t) ? "hard" : /\beasy\b/i.test(t) ? "easy" : "medium",
          count: asked ?? 1,
          // A request for a spread of difficulties is a requirement, not a hint.
          // Without this the whole batch came out uniformly medium.
          ...(mix ? { difficulty_mix: mix } : {}),
          ...(gradeLabel ? { grade_label: gradeLabel.replace(/\b([a-z])/, (m) => m.toUpperCase()) } : {}),
          // A verb that means "put these in the bank" saves them. Asking to
          // "generate"/"draft"/"show" does not, and the reply says so.
          save: /\b(save|add|create|write|produce|put)\b/i.test(t),
        },
        why: "The instruction asks for practice questions on a named topic.",
      };
    },
  },
  {
    name: "mark_responses",
    test: (t) => /\b(mark|propose|grade)\b/i.test(t) && /\b(response|answer|script|submission)\b/i.test(t),
    build: (t) => {
      const ids = t.match(new RegExp(UUID_RE.source, "gi")) ?? [];
      if (ids.length < 3) return null;
      return {
        tool: "mark_responses",
        args: { examination_id: ids[0], attempt_id: ids[1], question_id: ids[2] },
        why: "The instruction names an examination, attempt and question to mark.",
      };
    },
  },
  {
    name: "attendance_summary",
    // Absence/lateness questions over a PERIOD are analytics, not a day's
    // register: "absences this week" must reach get_attendance_summary, never
    // the analyze rule's examination performance path.
    test: (t) =>
      /\b(absences?|absent|retard|late(?:ness)?|attendance|pr[ée]sence|presence)\b/i.test(t) &&
      /\b(semaine|week|mois|month|period|p[ée]riode|january|february|march|april|may|june|july|august|september|october|november|december|janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[ûu]t|septembre|octobre|novembre|d[ée]cembre|depuis|since|during|last|this|ces? jours|derni[èe]re?)\b/i.test(t) &&
      !/\b(register|registre|feuille|sheet|today|aujourd|hier|yesterday|take|appel)\b/i.test(t) &&
      !UUID_RE.test(t) &&
      !/\b(exam|examination|comp[ée]tition|certificate|quiz)\b/i.test(t),
    build: (t, _resolveTopic, facts) => {
      const args: Record<string, unknown> = {};
      const explicitFrom = /(?:depuis|since|from|starting)\s+(\d{4}-\d{2}-\d{2})/i.exec(t)?.[1];
      const explicitTo = /(?:jusqu'?au?|until|to|ending)\s+(\d{4}-\d{2}-\d{2})/i.exec(t)?.[1];
      const day = (d: Date) => d.toISOString().slice(0, 10);
      const now = new Date();
      if (explicitFrom) args.from = explicitFrom;
      if (explicitTo) args.to = explicitTo;
      if (!explicitFrom && !explicitTo) {
        if (/\b(cette semaine|this week)\b/i.test(t)) {
          const dow = now.getUTCDay() || 7;
          const monday = new Date(now.getTime() - (dow - 1) * 24 * 60 * 60 * 1000);
          args.from = day(monday);
          args.to = day(new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000));
        } else if (/\b(last week|semaine derni[èe]re)\b/i.test(t)) {
          const dow = now.getUTCDay() || 7;
          const monday = new Date(now.getTime() - (dow - 1 + 7) * 24 * 60 * 60 * 1000);
          args.from = day(monday);
          args.to = day(new Date(monday.getTime() + 6 * 24 * 60 * 60 * 1000));
        } else if (/\b(this month|ce mois)\b/i.test(t)) {
          args.from = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)));
          args.to = day(now);
        } else if (/\b(last month|mois dernier|mois pr[ée]c[ée]dent)\b/i.test(t)) {
          args.from = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1)));
          args.to = day(new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 0)));
        }
      }
      const classId = facts && "class_id" in facts ? (facts as { class_id?: string | null }).class_id : null;
      if (classId) args.class_id = classId;
      return {
        tool: "get_attendance_summary",
        args,
        why: "The instruction asks about absences or lateness over a period.",
      };
    },
  },
  {
    name: "list_certificates",
    // Certificate TRACKING (counts, status, lists) — never issuance, printing
    // or downloading, which stay with their own tools.
    test: (t) =>
      /\b(certificat\w*|attestation\w*|diplomas?|dipl[ôo]mes?)\b/i.test(t) &&
      /\b(liste|list|combien|how many|count|statut|status|suivi|track|issued|[ée]mis?|generat|g[ée]n[ée]r|show|display|which ones?|quelles?|statistics|stats|follow)\b/i.test(t) &&
      !/\b(create|make|generate|prepare|pr[ée]parer?|sign|revoke|t[ée]l[ée]charger|download|print|imprimer|batch|groupe|eligib)\b/i.test(t),
    build: (t) => {
      const args: Record<string, unknown> = {};
      const statusWord = /\b(prepared|awaiting_results|generated|issued|printed|publicly_downloaded|reissued|revoked|[ée]mis|g[ée]n[ée]r[ée]s?|r[ée]voqu[ée]s?)\b/i.exec(t)?.[1];
      if (statusWord) {
        const map: Record<string, string> = {
          "émis": "issued", "générés": "generated", "généré": "generated",
          "révoqués": "revoked", "révoqué": "revoked",
        };
        const key = statusWord.toLowerCase();
        const resolved = map[key] ?? key;
        const allowed = ["prepared", "awaiting_results", "generated", "issued", "printed", "publicly_downloaded", "reissued", "revoked"];
        // Only a real status reaches the handler; an unrecognised word is left
        // out rather than producing a query that can only return nothing.
        if (allowed.includes(resolved)) args.status = resolved;
      }
      const competitionId = UUID_RE.exec(t)?.[0];
      if (competitionId) args.competition_id = competitionId;
      return {
        tool: "list_certificates",
        args,
        why: "The instruction asks to track or count certificates.",
      };
    },
  },
  {
    name: "list_competition_registrations",
    // Registration LISTS and counts — never registering, admitting or removing
    // participants, which stay with register_competition.
    test: (t) =>
      /\b(registrations?|inscriptions?|registered|inscrits?|participants?|entrants?)\b/i.test(t) &&
      /\b(liste|list|combien|how many|count|who|show|display|statut|status|suivi|track|statistics|stats)\b/i.test(t) &&
      !/\b(create|add|register|inscrire|inscris|admit|admettre|remove|remover|cancel|annuler|delete)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      // Without a named competition there is nothing honest to query — the
      // model planner resolves the phrase through the registry instead.
      if (!id) return null;
      const statusWord = /\b(admitted|removed|registered|admis|retir[ée]s?|inscrits?)\b/i.exec(t)?.[1];
      const map: Record<string, string> = {
        admis: "admitted", "retiré": "removed", "retirés": "removed", inscrits: "registered",
      };
      const key = statusWord?.toLowerCase() ?? "";
      const status = map[key] ?? (["admitted", "removed", "registered"].includes(key) ? key : undefined);
      return {
        tool: "list_competition_registrations",
        args: { competition_id: id, ...(status ? { status } : {}) },
        why: "The instruction asks for the registration list of a named competition.",
      };
    },
  },
  {
    name: "marking_progress",
    // "How much marking is left" is progress reporting, not mark_responses
    // (which needs three ids) and not an examination analysis.
    test: (t) =>
      /\b(marking|marquage|correction)s?\b/i.test(t) &&
      /\b(left|remaining|rest|encore|reste|progress|avancement|how much|combien|unmarked|not marked|pas marqu[ée]s?|still|encours?)\b/i.test(t) &&
      !/\b(response|answer|script|submission|question)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (!id) return null;
      return {
        tool: "get_marking_progress",
        args: { examination_id: id },
        why: "The instruction asks how much marking remains on a named examination.",
      };
    },
  },
  {
    name: "student_progress",
    // A named student followed over time — not one examination's results.
    test: (t) =>
      /\b(student|pupil|[ée]l[èe]ve|learner)\b/i.test(t) &&
      /\b(progress|perform|doing|suivi|follow|over time|history|historique|tendance|trend|evolution)\b/i.test(t) &&
      !/\b(create|add|enrol|register|remove|delete)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (!id) return null;
      return {
        tool: "get_student_progress",
        args: { student_id: id },
        why: "The instruction follows a named student across time.",
      };
    },
  },
  {
    name: "assessment_results",
    // Scores of ONE assessment go through the gradebook service — never
    // analyze_exam_performance (examinations only) or get_exam_results.
    test: (t) =>
      /\b(assessment|contr[ôo]le|évaluation|evaluation|eval|devoir|scorecard)\b/i.test(t) &&
      /\b(results?|scores?|notes?|marks?|how did|performance|roster|missing|moyenne|average|list|liste|show)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (!id) return null;
      return {
        tool: "get_assessment_results",
        args: { assessment_id: id },
        why: "The instruction asks for the scores of a named assessment.",
      };
    },
  },
  {
    name: "analyze",
    test: (t) => /\b(analyse|analyze|how did|performance|results?|statistics|average|hardest|weakest|difficult)\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      // "the last Grade 9 examination" is a real question and names no id. The
      // handler resolves the phrase through a real query and refuses if it is
      // ambiguous, rather than the router deciding it cannot understand at all.
      if (!id) {
        if (/\bclass\b/i.test(t)) return null; // a class genuinely needs an id
        return {
          tool: "analyze_exam_performance",
          args: { reference: text(t) },
          why: "The instruction asks how a named or most recent examination performed.",
        };
      }
      if (/\bclass\b/i.test(t)) return { tool: "get_class_statistics", args: { class_id: id }, why: "The instruction asks about a class." };
      if (/\bresults?\b/i.test(t) && !/\banalyse|analyze|performance|hardest\b/i.test(t)) {
        return { tool: "get_exam_results", args: { examination_id: id }, why: "The instruction asks for results." };
      }
      return { tool: "analyze_exam_performance", args: { examination_id: id }, why: "The instruction asks how an examination performed." };
    },
  },
  {
    name: "validate",
    test: (t) => /\b(validate|check|review|verify)\b/i.test(t) && /\b(exam|examination|paper)\b/i.test(t) && UUID_RE.test(t),
    build: (t) => ({ tool: "validate_examination", args: { examination_id: UUID_RE.exec(t)![0] }, why: "The instruction asks for a validation pass." }),
  },
  {
    name: "duplicate",
    test: (t) => /\b(duplicate|copy|clone|version)\b/i.test(t) && /\b(exam|examination|paper)\b/i.test(t) && UUID_RE.test(t),
    build: (t) => ({ tool: "duplicate_examination", args: { examination_id: UUID_RE.exec(t)![0] }, why: "The instruction asks for a copy." }),
  },
  {
    name: "inspect",
    test: (t) => /\b(open|show|list|find|what|which|how many|summar)\w*\b/i.test(t),
    build: (t) => {
      const id = UUID_RE.exec(t)?.[0];
      if (id && /\bexam/i.test(t)) return { tool: "get_examination", args: { examination_id: id }, why: "The instruction names an examination." };
      if (id && /\bquiz|paper/i.test(t)) return { tool: "get_quiz", args: { quiz_id: id }, why: "The instruction names a paper." };
      if (/\bclasses\b/i.test(t) || /\bsubjects\b/i.test(t) || /\bworkspace|context\b/i.test(t)) {
        return { tool: "get_org_context", args: {}, why: "The instruction asks about the workspace itself." };
      }
      if (/\bquestion/i.test(t) && !/\bexam|paper\b/i.test(t)) return { tool: "get_question_bank", args: {}, why: "The instruction asks about questions." };
      if (/\bquiz|paper/i.test(t)) return { tool: "list_quizzes", args: {}, why: "The instruction asks about papers." };
      if (/\bagents?\b/i.test(t)) return { tool: "list_ai_agents", args: {}, why: "The instruction asks about external agents." };
      if (/\bexam/i.test(t)) return { tool: "list_examinations", args: {}, why: "The instruction asks about examinations." };
      return { tool: "get_org_context", args: {}, why: "A read-only overview is the safest useful answer." };
    },
  },
];

/**
 * Splits a compound instruction into its clauses so more than one intent can be
 * carried out. "Create 10 questions on fractions and then make a quiz from them"
 * is two jobs, and doing only the second one silently loses the first.
 */
function clauses(instruction: string): string[] {
  const parts = instruction
    .split(/\s*(?:\band then\b|\bthen\b|\bafter that\b|;|\balso\b|\.\s+)/i)
    .map((part) => part.trim())
    .filter((part) => part.length >= 3);
  return parts.length ? parts : [instruction.trim()];
}

/**
 * Routes an instruction with no model available.
 *
 * The examination rules were the whole router for a long time, which made the
 * assistant look like an exam-only tool: everything else the platform can do was
 * registered, permissioned, handled, and unreachable. The operational rules are
 * tried first when an instruction names an operational noun, so a school request
 * cannot be swallowed by a broader examination rule.
 */
export function planFromRules(
  instruction: string,
  resolveTopic?: TopicResolver,
  facts?: PageFacts,
  /** Rules supplied by the caller, tried before the examination rules. */
  extraRules?: IntentRule[],
  /** Questions raised by a rule that understood the request but lacked a fact. */
  deferrals?: { question: string; why: string }[],
): RulePlan {
  const t = text(instruction);
  if (t.length < 3) return { steps: [], refusal: "Write an instruction describing what you want EVALORA to do." };

  // A compound request runs its clauses in the order they were written, bounded
  // to the same three steps the model planner is allowed. A clause with no
  // matching tool is not silently dropped: it is reported so the reply can say
  // what was and was not done.
  const parts = clauses(t);
  const steps: PlanStep[] = [];
  const uncovered: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    if (steps.length >= 3) break;
    let matched = false;
    // Operational rules first: "create a class test" must reach the assessment
    // rule, not the class-creation rule, and "create an examination" must still
    // reach the examination rule because none of these match it.
    for (const rule of [...(extraRules ?? []), ...INTENT_RULES]) {
      if (!rule.test(part)) continue;
      const step = rule.build(part, resolveTopic, facts, (question, why) => {
        deferrals?.push({ question, why });
      }, t);
      if (!step) continue;
      const signature = `${step.tool}:${JSON.stringify(step.args)}`;
      if (seen.has(signature)) { matched = true; break; }
      seen.add(signature);
      steps.push(step);
      matched = true;
      break;
    }
    if (!matched && parts.length > 1) uncovered.push(part);
  }

  if (steps.length) {
    // A clause that only defined the phases of a competition another clause
    // created WAS actioned: its phases are in the step. Do not report it as
    // "not actioned".
    const comp = steps.find((s) => s.tool === "create_competition");
    const phaseTitles = (
      ((comp?.args ?? {}) as { phases?: { title?: unknown }[] }).phases ?? []
    ).map((p) => String(p?.title ?? "").toLowerCase());
    const still = uncovered.filter((part) => !phaseTitles.some((title) => title && part.toLowerCase().includes(title)));
    const note = steps.map((s) => s.why).filter(Boolean).join(" ");
    return { steps, note: still.length ? `${note} Not actioned: ${still.join(" / ")}.` : note };
  }
  // A rule that understood the request but lacked a fact it must not invent
  // leaves a question here. Asking is the correct behaviour: guessing which
  // class a register belongs to would write to the wrong one.
  if (deferrals?.length) {
    return { steps: [], refusal: deferrals[0].question };
  }

  // The old text here listed the five examination actions and read as a
  // statement of the assistant's whole ability. It was really a description of
  // this file's rule list. Say what is actually true instead.
  return {
    steps: [],
    refusal:
      "I understood that as a request, but I could not map it to a specific action. " +
      "Tell me what to do and to whom — for example \"show the students in JSS 2B\", " +
      "\"create a homework on fractions for this class\", \"who was absent today?\", " +
      "\"assign this teacher to this class\", or \"run a school health check\".",
  };
}

type JsonSchemaLike = {
  type?: string;
  properties?: Record<string, JsonSchemaLike>;
  required?: string[];
  items?: JsonSchemaLike;
  description?: string;
};

/**
 * Renames a model argument to the declared property it unambiguously means.
 * Runs BEFORE the undeclared-drop, so a model that answers `name` for `title`
 * is corrected instead of silently emptied. Mappings are only applied when the
 * target property exists, is not already set, and the mapping cannot collide
 * with another declared property — `level` is resolved by its value because it
 * can mean either an education level or a class label.
 */
export function normalizeDeclaredArgs(
  args: Record<string, unknown>,
  properties: Record<string, JsonSchemaLike>,
): Record<string, unknown> {
  const declared = Object.keys(properties);
  const out: Record<string, unknown> = { ...args };
  const rename = (source: string, target: string) => {
    if (declared.includes(target) && !declared.includes(source) && out[target] === undefined && out[source] !== undefined) {
      out[target] = out[source];
      delete out[source];
    }
  };
  rename("name", "title");
  if (declared.includes("education_level") || declared.includes("grade_label")) {
    const value = typeof out.level === "string" ? out.level.trim().toLowerCase() : null;
    if (value && ["primary", "secondary", "tertiary", "mixed"].includes(value)) rename("level", "education_level");
    else rename("level", "grade_label");
  }
  // Nested entries of array-of-object arguments: phase definitions in
  // particular. `name` means `title`, `questions`/`question_count` mean the
  // declared count property — valid nested data is preserved, never guessed.
  for (const key of declared) {
    const schema = properties[key];
    if (schema?.type !== "array" || !schema.items?.properties) continue;
    const items = schema.items;
    const entryList = Array.isArray(out[key]) ? (out[key] as unknown[]) : null;
    if (!entryList) continue;
    out[key] = entryList.map((entry) => {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return entry;
      const row = entry as Record<string, unknown>;
      const nested: Record<string, unknown> = { ...row };
      const nestedRename = (source: string, target: string) => {
        if (items.properties![target] && !items.properties![source] && nested[target] === undefined && nested[source] !== undefined) {
          nested[target] = nested[source];
          delete nested[source];
        }
      };
      nestedRename("name", "title");
      nestedRename("questions", "max_questions");
      nestedRename("question_count", "max_questions");
      return nested;
    });
  }
  return out;
}

function missingDetailQuestion(toolName: string, missing: Array<{ key: string; description?: string }>): string {
  const detail = missing
    .map(({ key, description }) => {
      const why = (description ?? "").trim().replace(/\.$/, "");
      return why ? `${key} — ${why}` : key;
    })
    .join(", ");
  return `Before I can run \"${toolName}\", I still need one detail: ${detail}. What should I use?`;
}

/**
 * Cleans and checks a model-produced plan.
 *
 * Steps are only returned when every declared REQUIRED argument is present
 * (top level and inside nested structures such as phases). An incomplete step
 * becomes a clarification question in `needsInfo` — the caller must ask instead
 * of executing a call that cannot satisfy the request.
 */
export function validateModelPlan(
  raw: unknown,
  allowedNames: Set<string>,
): { steps: PlanStep[]; dropped: string[]; needsInfo: string[] } {
  const body = raw as Record<string, unknown>;
  const list = Array.isArray(body?.steps) ? body.steps : [];
  const steps: PlanStep[] = [];
  const dropped: string[] = [];
  const needsInfo: string[] = [];
  for (const entry of list.slice(0, 3)) {
    const row = (entry ?? {}) as Record<string, unknown>;
    const name = typeof row.tool === "string" ? row.tool : "";
    if (!allowedNames.has(name)) {
      dropped.push(name || "an unnamed tool");
      continue;
    }
    const definition = getTool(name)!;
    const args = row.args && typeof row.args === "object" && !Array.isArray(row.args) ? (row.args as Record<string, unknown>) : {};
    const schema = definition.input as JsonSchemaLike;
    const properties = schema.properties ?? {};
    const normalized = normalizeDeclaredArgs(args, properties);
    // Only declared properties survive: an undeclared argument is dropped, not
    // forwarded to a handler that might read it.
    const declared = Object.keys(properties);
    const cleaned: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(normalized)) {
      if (declared.length === 0 || declared.includes(key)) cleaned[key] = value;
    }
    // Required arguments must be present: ask instead of executing.
    const blank = (v: unknown) => v === undefined || v === null || v === "";
    const missing: Array<{ key: string; description?: string }> = [];
    for (const key of schema.required ?? []) {
      if (blank(cleaned[key])) missing.push({ key, description: properties[key]?.description });
    }
    // Nested required (e.g. each declared phase needs its name and count).
    for (const key of declared) {
      const prop = properties[key];
      if (prop?.type !== "array" || !prop.items?.required?.length || !Array.isArray(cleaned[key])) continue;
      const items = prop.items;
      cleaned[key] = (cleaned[key] as unknown[]).map((entry, index) => {
        const nestedRow = (entry ?? {}) as Record<string, unknown>;
        for (const nestedKey of items.required ?? []) {
          if (blank(nestedRow[nestedKey])) {
            missing.push({ key: `${key}[${index}].${nestedKey}`, description: items.properties?.[nestedKey]?.description });
          }
        }
        return entry;
      });
    }
    if (missing.length) {
      needsInfo.push(missingDetailQuestion(definition.title || name, missing));
      continue;
    }
    steps.push({ tool: name, args: cleaned, why: typeof row.why === "string" ? row.why.slice(0, 300) : "" });
  }
  return { steps, dropped, needsInfo };
}

