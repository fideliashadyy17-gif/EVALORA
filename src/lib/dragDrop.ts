/**
 * Native drag-and-drop question model (`type: "dragdrop"`).
 *
 * EVALORA already ships `matching` (one choice per row, or tiles into groups)
 * and `ordering` (a shuffled list). Those are kept exactly as they are — they
 * are printed on live papers. This module adds the general interaction the
 * brief asks for: **many items distributed into many drop targets**, with an
 * optional pool of distractors, optional reuse and configurable partial credit.
 *
 * Everything here is data + pure functions, so the same rules drive the
 * teacher's authoring preview, the candidate's paper and the server scorer.
 * The answer key never leaves the server: `publicDragDrop()` is the only shape
 * a browser receives, and it carries no key at all.
 *
 * Stored configuration — `questions.config.dragdrop`:
 *
 *   {
 *     version: 1,
 *     mode: "zones" | "categories" | "match" | "order",
 *     instructions: "…",
 *     items:   [{ id, label }],                // the bank
 *     targets: [{ id, label, capacity? }],     // zones / groups / rows / positions
 *     key:     { <targetId>: <itemId[]> },     // NEVER sent to candidates
 *     settings:{ scoring, partialCredit, reuseItems, distractors }
 *   }
 *
 * Candidate answer — the examination's existing JSON answer column:
 *
 *     { placements: [{ target: <targetId>, item: <itemId> }] }
 *
 * That is a new key inside the payload the save route already validates and
 * stores, so no migration, no new RPC and no change to the save queue,
 * presence checks, deadline enforcement or review screens is required.
 */

export const DRAGDROP_MODES = ["zones", "categories", "match", "order"] as const;
export type DragDropMode = (typeof DRAGDROP_MODES)[number];

export const DRAGDROP_SCORINGS = ["all_or_nothing", "per_item", "per_target"] as const;
export type DragDropScoring = (typeof DRAGDROP_SCORINGS)[number];

export const DRAGDROP_LIMITS = {
  items: 24,
  targets: 12,
  label: 240,
  instructions: 1200,
  capacity: 12,
} as const;

export interface DragDropItem {
  id: string;
  label: string;
}

export interface DragDropTarget {
  id: string;
  label: string;
  /** How many items this target may hold. undefined = unlimited. */
  capacity?: number;
}

export interface DragDropSettings {
  scoring: DragDropScoring;
  partialCredit: boolean;
  reuseItems: boolean;
  /** True when the bank deliberately contains items that belong nowhere. */
  distractors: boolean;
}

export interface DragDropKey {
  /** target id → the item ids it must hold. */
  [targetId: string]: string[];
}

export interface DragDropQuestion {
  version: 1;
  mode: DragDropMode;
  instructions: string;
  items: DragDropItem[];
  targets: DragDropTarget[];
  key: DragDropKey;
  settings: DragDropSettings;
}

export interface DragDropProblem {
  code:
    | "no_items"
    | "no_targets"
    | "empty_label"
    | "item_keyed_twice"
    | "target_over_capacity"
    | "unkeyed_item"
    | "too_many_items"
    | "too_many_targets"
    | "empty_key"
    | "stale_key_target"
    | "stale_key_item";
  message: string;
}

export const DEFAULT_DRAGDROP_SETTINGS: DragDropSettings = {
  scoring: "per_item",
  partialCredit: true,
  reuseItems: false,
  distractors: false,
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === "object" && !Array.isArray(value);

const asMode = (value: unknown): DragDropMode =>
  (DRAGDROP_MODES as readonly string[]).includes(String(value)) ? (String(value) as DragDropMode) : "zones";

const asScoring = (value: unknown): DragDropScoring =>
  (DRAGDROP_SCORINGS as readonly string[]).includes(String(value)) ? (String(value) as DragDropScoring) : "per_item";

const cleanText = (value: unknown, max: number): string => {
  if (typeof value !== "string") return "";
  // Labels are text/math identities, so only control characters and repeated
  // whitespace are normalised. The authored content itself is never rewritten.
  return value
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
};

function uniqueId(raw: unknown, fallback: string, taken: Set<string>): string {
  const base = cleanText(raw, 24) || fallback;
  let id = base;
  let suffix = 2;
  while (taken.has(id)) id = `${base}-${suffix++}`;
  taken.add(id);
  return id;
}

/**
 * Turn whatever is stored into a usable question.
 *
 * Deliberately forgiving: an older or hand-edited payload is repaired into the
 * closest valid shape rather than discarded, because a question that cannot be
 * read is a question a teacher cannot fix. `dragDropProblems()` supplies the
 * strict verdict that gates publication.
 */
export function normaliseDragDrop(raw: unknown): DragDropQuestion | null {
  if (!isRecord(raw)) return null;
  const rawItems = Array.isArray(raw.items) ? raw.items : [];
  const rawTargets = Array.isArray(raw.targets) ? raw.targets : [];

  const itemIds = new Set<string>();
  const items: DragDropItem[] = rawItems
    .slice(0, DRAGDROP_LIMITS.items)
    .map((entry, index) => {
      const record = isRecord(entry) ? entry : {};
      return {
        id: uniqueId(record.id, `i${index + 1}`, itemIds),
        label: cleanText(record.label, DRAGDROP_LIMITS.label),
      };
    });

  const targetIds = new Set<string>();
  const targets: DragDropTarget[] = rawTargets
    .slice(0, DRAGDROP_LIMITS.targets)
    .map((entry, index) => {
      const record = isRecord(entry) ? entry : {};
      const capacity = Number(record.capacity);
      return {
        id: uniqueId(record.id, `t${index + 1}`, targetIds),
        label: cleanText(record.label, DRAGDROP_LIMITS.label),
        ...(Number.isFinite(capacity) && capacity > 0
          ? { capacity: Math.min(DRAGDROP_LIMITS.capacity, Math.floor(capacity)) }
          : {}),
      };
    });

  const knownItems = new Set(items.map((item) => item.id));
  const rawKey = isRecord(raw.key) ? raw.key : {};
  const key: DragDropKey = {};
  for (const target of targets) {
    const list = Array.isArray(rawKey[target.id]) ? rawKey[target.id] as unknown[] : [];
    const seen = new Set<string>();
    const ids: string[] = [];
    for (const entry of list) {
      const id = typeof entry === "string" ? entry.trim() : "";
      if (!id || !knownItems.has(id) || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
    }
    key[target.id] = target.capacity ? ids.slice(0, target.capacity) : ids;
  }

  const rawSettings = isRecord(raw.settings) ? raw.settings : {};
  const settings: DragDropSettings = {
    scoring: asScoring(rawSettings.scoring),
    partialCredit: rawSettings.partialCredit !== false,
    reuseItems: rawSettings.reuseItems === true,
    distractors: rawSettings.distractors === true,
  };

  return {
    version: 1,
    mode: asMode(raw.mode),
    instructions: cleanText(raw.instructions, DRAGDROP_LIMITS.instructions),
    items,
    targets,
    key,
    settings,
  };
}

/** True when the payload has enough shape to be treated as a drag-and-drop question. */
export function isDragDropConfig(raw: unknown): boolean {
  const question = normaliseDragDrop(raw);
  return Boolean(question && question.items.length && question.targets.length);
}

/** Every item id that appears in the key. */
export function keyedItemIds(question: DragDropQuestion): Set<string> {
  const ids = new Set<string>();
  for (const target of question.targets) {
    for (const item of question.key[target.id] ?? []) ids.add(item);
  }
  return ids;
}

/**
 * What the teacher must fix before this question can be published.
 *
 * Publication is where a broken interaction becomes a candidate's problem, so
 * this is strict: every item in the bank must be keyed to a target unless the
 * question explicitly declares distractors.
 */
export function dragDropProblems(raw: unknown): DragDropProblem[] {
  const problems: DragDropProblem[] = [];
  const question = normaliseDragDrop(raw);
  const add = (code: DragDropProblem["code"], message: string) => {
    if (!problems.some((problem) => problem.code === code && problem.message === message)) {
      problems.push({ code, message });
    }
  };
  if (!question) return [{ code: "no_items", message: "The drag-and-drop data is missing." }];

  const rawItems = isRecord(raw) && Array.isArray(raw.items) ? raw.items : [];
  const rawTargets = isRecord(raw) && Array.isArray(raw.targets) ? raw.targets : [];
  if (rawItems.length > DRAGDROP_LIMITS.items) {
    add("too_many_items", `At most ${DRAGDROP_LIMITS.items} draggable items are supported.`);
  }
  if (rawTargets.length > DRAGDROP_LIMITS.targets) {
    add("too_many_targets", `At most ${DRAGDROP_LIMITS.targets} drop targets are supported.`);
  }
  if (question.items.length < 1) add("no_items", "Add at least one draggable item.");
  if (question.targets.length < 1) add("no_targets", "Add at least one drop target.");
  question.items.forEach((item) => {
    if (!item.label) add("empty_label", "Every draggable item needs text or a formula.");
  });
  question.targets.forEach((target) => {
    if (!target.label) add("empty_label", "Every drop target needs a label.");
  });

  const seenItem = new Map<string, string>();
  for (const target of question.targets) {
    const list = question.key[target.id] ?? [];
    for (const itemId of list) {
      const previous = seenItem.get(itemId);
      if (previous && !question.settings.reuseItems) {
        add("item_keyed_twice", "An item is the answer on two targets; allow reuse or keep one answer.");
      }
      seenItem.set(itemId, target.id);
    }
    if (target.capacity && list.length > target.capacity) {
      add("target_over_capacity", `A target holds ${target.capacity}, but the key places ${list.length}.`);
    }
  }

  // A key that still names a deleted item, or a deleted target, is stale: the
  // teacher believes something is marked that no longer exists. Report it rather
  // than silently dropping the reference.
  if (isRecord(raw) && isRecord(raw.key)) {
    const knownTargets = new Set(question.targets.map((target) => target.id));
    const knownItems = new Set(question.items.map((item) => item.id));
    for (const [targetId, list] of Object.entries(raw.key)) {
      if (!knownTargets.has(targetId)) {
        add("stale_key_target", "The answer key names a drop target that no longer exists.");
        continue;
      }
      if (!Array.isArray(list)) continue;
      for (const entry of list) {
        if (typeof entry === "string" && entry.trim() && !knownItems.has(entry.trim())) {
          add("stale_key_item", "The answer key names an item that no longer exists.");
        }
      }
    }
  }

  const keyed = keyedItemIds(question);
  if (keyed.size === 0) {
    add("empty_key", "No item is placed on any target, so the question has no answer.");
  } else if (!question.settings.distractors) {
    for (const item of question.items) {
      if (!keyed.has(item.id)) add("unkeyed_item", `"${item.label || item.id}" has no correct target.`);
    }
  }

  return problems;
}

/* ─────────────────────────── public (candidate) view ─────────────────────── */

export interface PublicDragDropTarget {
  id: string;
  label: string;
  capacity: number | null;
}

export interface PublicDragDrop {
  mode: DragDropMode;
  instructions: string;
  /** Seeded shuffle, so two candidates cannot copy a position. */
  items: DragDropItem[];
  targets: PublicDragDropTarget[];
  settings: DragDropSettings;
  /** What the candidate should do, derived from the mode. */
  guidance: string;
}

function seededShuffle<T>(list: T[], seed: string): T[] {
  let h = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    h ^= seed.charCodeAt(index);
    h = Math.imul(h, 16777619);
  }
  const next = () => {
    h ^= h << 13; h >>>= 0;
    h ^= h >>> 17;
    h ^= h << 5; h >>>= 0;
    return h;
  };
  const copy = [...list];
  for (let index = copy.length - 1; index > 0; index--) {
    const j = next() % (index + 1);
    [copy[index], copy[j]] = [copy[j], copy[index]];
  }
  return copy;
}

export function dragDropGuidance(mode: DragDropMode, settings: DragDropSettings): string {
  switch (mode) {
    case "match":
      return "Drag each item onto the target it belongs with. On a touch screen, tap an item and then tap its target.";
    case "order":
      return "Drag the items into the correct order. On a touch screen, tap an item and then tap the position it belongs in.";
    case "categories":
      return settings.reuseItems
        ? "Drag each item into the correct group. An item may belong to more than one group."
        : "Drag each item into the correct group. On a touch screen, tap an item and then tap a group.";
    case "zones":
    default:
      return settings.reuseItems
        ? "Drag each item into the correct place. An item may be used more than once."
        : "Drag each item into the correct place. On a touch screen, tap an item and then tap a place.";
  }
}

/**
 * The candidate-safe projection: labels, capacities and the mode — never the
 * key. A leaked or inspected payload therefore cannot reveal an answer.
 */
export function publicDragDrop(raw: unknown, seed = ""): PublicDragDrop | null {
  const question = normaliseDragDrop(raw);
  if (!question) return null;
  return {
    mode: question.mode,
    instructions: question.instructions,
    items: seededShuffle(question.items, `${seed}:${question.items.map((item) => item.id).join(",")}`),
    targets: question.targets.map((target) => ({
      id: target.id,
      label: target.label,
      capacity: target.capacity ?? null,
    })),
    settings: question.settings,
    guidance: dragDropGuidance(question.mode, question.settings),
  };
}

/* ─────────────────────────── candidate placement state ───────────────────── */

export interface DragDropPlacement {
  target: string;
  item: string;
}

export interface DragDropAnswer {
  placements: DragDropPlacement[];
  /**
   * Index signature so the payload can be handed straight to the examination
   * save queue, which takes `Record<string, unknown>` for every answer type.
   */
  [field: string]: unknown;
}

/** target id → the item ids it currently holds, in the order placed. */
export type DragDropState = Record<string, string[]>;

const isPlacement = (value: unknown): value is DragDropPlacement =>
  isRecord(value) && typeof value.target === "string" && typeof value.item === "string";

export function normaliseDragDropAnswer(
  answer: unknown,
  knownTargets?: Set<string>,
  knownItems?: Set<string>,
): DragDropState {
  const state: DragDropState = {};
  if (!isRecord(answer) || !Array.isArray(answer.placements)) return state;
  const seen = new Set<string>();
  for (const entry of answer.placements) {
    if (!isPlacement(entry)) continue;
    if (knownTargets && !knownTargets.has(entry.target)) continue;
    if (knownItems && !knownItems.has(entry.item)) continue;
    const key = `${entry.target}\u0000${entry.item}`;
    if (seen.has(key)) continue;
    seen.add(key);
    (state[entry.target] ??= []).push(entry.item);
  }
  return state;
}

export function dragDropStateToAnswer(state: DragDropState, targetIds: string[]): DragDropAnswer {
  const placements: DragDropPlacement[] = [];
  for (const target of targetIds) {
    for (const item of state[target] ?? []) placements.push({ target, item });
  }
  return { placements };
}

/**
 * Place `item` on `target`.
 *
 * - reuse off (default): the item leaves every other target, so an item sits in
 *   exactly one place — the constraint a "label the diagram" question needs.
 * - reuse on: the item may sit in several targets; placing it again moves it
 *   only if it was already on that target (no duplicates within one target).
 * - capacity: a target that is full refuses the drop and says why, rather than
 *   silently swapping an item the candidate already placed.
 */
export function placeItem(
  state: DragDropState,
  target: string,
  item: string,
  options: { capacity?: number | null; reuse?: boolean } = {},
): { state: DragDropState; refused: "full" | "duplicate" | null } {
  const reuse = options.reuse === true;
  const capacity = options.capacity ?? null;
  const next: DragDropState = {};
  for (const [key, list] of Object.entries(state)) next[key] = [...list];

  if (reuse) {
    const current = next[target] ?? [];
    if (current.includes(item)) return { state, refused: "duplicate" };
    if (capacity && current.length >= capacity) return { state, refused: "full" };
    next[target] = [...current, item];
    return { state: next, refused: null };
  }

  for (const key of Object.keys(next)) {
    next[key] = next[key].filter((entry) => entry !== item);
    if (!next[key].length) delete next[key];
  }
  const current = next[target] ?? [];
  if (capacity && current.length >= capacity) return { state, refused: "full" };
  next[target] = [...current, item];
  return { state: next, refused: null };
}

/** Take one item off `target` and return it to the bank. */
export function removeItem(state: DragDropState, target: string, item: string): DragDropState {
  const next: DragDropState = {};
  for (const [key, list] of Object.entries(state)) {
    const kept = key === target ? list.filter((entry) => entry !== item) : [...list];
    if (kept.length) next[key] = kept;
  }
  return next;
}

/** Take one item off whatever target holds it (dragging it back to the bank). */
export function returnItemToBank(state: DragDropState, item: string): DragDropState {
  const next: DragDropState = {};
  for (const [key, list] of Object.entries(state)) {
    const kept = list.filter((entry) => entry !== item);
    if (kept.length) next[key] = kept;
  }
  return next;
}

export function clearTarget(state: DragDropState, target: string): DragDropState {
  const next: DragDropState = { ...state };
  delete next[target];
  return next;
}

/** Items still waiting in the bank. In reuse mode every item stays available. */
export function bankItems(state: DragDropState, items: DragDropItem[], reuse: boolean): DragDropItem[] {
  if (reuse) return [...items];
  const used = new Set(Object.values(state).flat());
  return items.filter((item) => !used.has(item.id));
}

/** Which target currently holds `item` (the first one, for keyboard/tap hints). */
export function targetOfItem(state: DragDropState, item: string): string | null {
  for (const [target, list] of Object.entries(state)) if (list.includes(item)) return target;
  return null;
}

/** True when a saved payload has any placement at all. */
export function dragDropAnswerHasWork(answer: unknown): boolean {
  return Object.values(normaliseDragDropAnswer(answer)).some((list) => list.length > 0);
}

/* ─────────────────────────────── scoring ─────────────────────────────────── */

export interface DragDropScorePart {
  targetId: string;
  label: string;
  expected: string[];
  given: string[];
  /** Items that are in the right place here. */
  hits: string[];
  /** Items placed here that do not belong. */
  wrong: string[];
  earned: number;
  max: number;
  correct: boolean;
}

export interface DragDropScore {
  points: number;
  max: number;
  /** 0..1 */
  ratio: number;
  correct: boolean;
  parts: DragDropScorePart[];
}

const sameSet = (a: string[], b: string[]): boolean =>
  a.length === b.length && a.every((entry) => b.includes(entry));

/**
 * Score a response against the key, on the server.
 *
 * - `per_item` (default): each keyed item in the right target is worth an equal
 *   share of the marks. Intuitive for "label the diagram" and it rewards real
 *   partial knowledge.
 * - `per_target`: every target that must hold something is worth an equal
 *   share; a target is full credit only when its contents match exactly.
 * - `all_or_nothing`: the full mark only when every target matches exactly.
 * - `partialCredit: false` zeroes any imperfect response in every mode.
 *
 * A misplaced item never earns marks; it simply is not a hit. `correct` is true
 * only for an exact match everywhere, so a review screen can rely on it.
 */
export function scoreDragDrop(raw: unknown, answer: unknown, maxPoints: number): DragDropScore {
  const question = normaliseDragDrop(raw);
  if (!question) throw new Error("The drag-and-drop marking key cannot be read.");
  const max = Number.isFinite(maxPoints) && maxPoints > 0 ? maxPoints : 0;
  const targetIds = question.targets.map((target) => target.id);
  const knownItems = new Set(question.items.map((item) => item.id));
  const state = normaliseDragDropAnswer(answer, new Set(targetIds), knownItems);

  const parts: DragDropScorePart[] = question.targets.map((target) => {
    const expected = question.key[target.id] ?? [];
    const given = state[target.id] ?? [];
    const hits = given.filter((item) => expected.includes(item));
    const wrong = given.filter((item) => !expected.includes(item));
    const exact = sameSet(expected, given);
    return {
      targetId: target.id,
      label: target.label,
      expected,
      given,
      hits,
      wrong,
      earned: exact ? 1 : 0,
      max: 1,
      correct: exact,
    };
  });

  const scoredTargets = parts.filter((part) => part.expected.length > 0);
  const expectedTotal = scoredTargets.reduce((sum, part) => sum + part.expected.length, 0);
  if (expectedTotal === 0) {
    return { points: 0, max, ratio: 0, correct: false, parts };
  }

  let ratio: number;
  if (question.settings.scoring === "all_or_nothing") {
    // Every target must match exactly, and no stray item may sit on a target
    // the key leaves empty.
    const stray = parts.some((part) => part.expected.length === 0 && part.given.length > 0);
    ratio = !stray && parts.every((part) => part.correct) ? 1 : 0;
  } else if (question.settings.scoring === "per_target") {
    ratio = parts.reduce((sum, part) => sum + part.earned, 0) / parts.length;
    if (parts.some((part) => part.expected.length === 0 && part.given.length > 0)) {
      ratio = Math.max(0, ratio - 1 / parts.length);
    }
  } else {
    const hits = scoredTargets.reduce((sum, part) => sum + part.hits.length, 0);
    const extras = parts.reduce((sum, part) => sum + part.wrong.length, 0);
    ratio = Math.max(0, (hits - extras) / expectedTotal);
  }

  if (!question.settings.partialCredit && ratio < 1) ratio = 0;
  ratio = Math.min(1, Math.max(0, ratio));
  const points = Math.round(ratio * max * 100) / 100;
  return { points, max, ratio, correct: ratio >= 1 - 1e-9, parts };
}

/** Human-readable key, for the marking script and teacher review. */
export function dragDropKeySummary(raw: unknown): string[] {
  const question = normaliseDragDrop(raw);
  if (!question) return [];
  const labelOf = new Map(question.items.map((item) => [item.id, item.label || item.id]));
  return question.targets
    .map((target) => {
      const list = question.key[target.id] ?? [];
      if (!list.length) return null;
      return `${target.label || target.id}: ${list.map((id) => labelOf.get(id) ?? id).join(", ")}`;
    })
    .filter((line): line is string => Boolean(line));
}
