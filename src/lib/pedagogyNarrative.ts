import { AiMarkingError, describeAiMarking, modelJsonTransport, type MarkingTransport } from "@/lib/ai-marking";
import type { Remediation, Weakness } from "@/lib/pedagogyAnalytics";

/**
 * Optional AI *phrasing* for remediation plans.
 *
 * The boundary is deliberate and narrow. The model is never asked what is weak,
 * who is weak, or what a mark should be: the findings are already computed from
 * the marks, and a generated claim about a pupil's ability would be both
 * unverifiable and unaccountable. It is asked only to re-word a plan that a
 * deterministic function already produced, from figures it is given.
 *
 * Three properties follow from that:
 *   • No student identity is ever sent. The payload is a topic name, a rate and
 *     a question count.
 *   • Every returned sentence is labelled as AI-written in the UI, and is
 *     returned *beside* the computed plan, never in place of it.
 *   • Without a credential nothing is generated and nothing is missing: the
 *     page simply shows the computed plans.
 */

export interface NarrativeSuggestion {
  key: string;
  /** AI-written text. Never presented as a finding. */
  text: string;
}

export const NARRATIVE_SYSTEM_PROMPT = [
  "You are helping a teacher phrase a short remediation plan.",
  "You will receive findings that have ALREADY been computed from marked exam answers.",
  "You must NOT add findings, change any figure, name or imply any student, or estimate ability.",
  "Rewrite each activity in at most 60 words, concrete and classroom-ready, keeping every number exactly as given.",
  'Reply with JSON only: {"plans":[{"key":"...","text":"..."}]}',
].join(" ");

export interface NarrativeResult {
  available: boolean;
  reason?: string;
  suggestions: NarrativeSuggestion[];
}

/** The payload handed to the model: aggregates only, no identity. */
export function buildNarrativePayload(weaknesses: Weakness[], remediations: Remediation[]) {
  const byKey = new Map(weaknesses.map((w) => [w.key, w]));
  return {
    plans: remediations.map((plan) => {
      const weakness = byKey.get(plan.forWeakness);
      return {
        key: plan.key,
        // Topic, rate and question count — nothing that identifies a pupil.
        topic: plan.topic,
        rate_percent: weakness?.rate?.percent ?? null,
        answers_considered: weakness?.rate?.of ?? null,
        questions: weakness?.questions ?? plan.questionIds.length,
        activity: plan.activity,
        check: plan.check,
      };
    }),
  };
}

export async function phraseRemediations(
  weaknesses: Weakness[],
  remediations: Remediation[],
  options: { env?: NodeJS.ProcessEnv; transport?: MarkingTransport } = {},
): Promise<NarrativeResult> {
  const availability = describeAiMarking(options.env ?? process.env);
  if (!availability.configured) {
    return { available: false, reason: availability.reason, suggestions: [] };
  }
  if (remediations.length === 0) {
    return { available: true, suggestions: [] };
  }

  const payload = buildNarrativePayload(weaknesses, remediations);
  const transport = options.transport ?? modelJsonTransport;
  let raw: string;
  try {
    raw = await transport({
      provider: availability.provider,
      model: availability.model,
      apiKey: (options.env ?? process.env).AI_MARKING_API_KEY ?? "",
      system: NARRATIVE_SYSTEM_PROMPT,
      user: JSON.stringify(payload),
    });
  } catch (error) {
    // A provider failure is reported as "no phrasing", never as a substitute
    // plan and never as a change to the findings.
    return {
      available: false,
      reason: error instanceof Error ? error.message : "The model could not be reached.",
      suggestions: [],
    };
  }

  const suggestions = parseSuggestions(raw, remediations);
  if (suggestions.length === 0) {
    return { available: false, reason: "The model reply contained no usable phrasing.", suggestions: [] };
  }
  return { available: true, suggestions };
}

/**
 * Accept only a re-wording of a plan that already exists. A suggestion for an
 * unknown key is dropped; text carrying a figure the computed plan did not
 * contain is dropped, because that is the shape of a hallucinated statistic.
 */
export function parseSuggestions(raw: string, remediations: Remediation[]): NarrativeSuggestion[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw.replace(/^```(?:json)?/i, "").replace(/```$/, "").trim());
  } catch {
    return [];
  }
  const plans = (parsed as { plans?: unknown })?.plans;
  if (!Array.isArray(plans)) return [];

  const known = new Map(remediations.map((plan) => [plan.key, plan]));
  const out: NarrativeSuggestion[] = [];
  for (const item of plans) {
    if (!item || typeof item !== "object") continue;
    const { key, text } = item as { key?: unknown; text?: unknown };
    if (typeof key !== "string" || typeof text !== "string") continue;
    const plan = known.get(key);
    if (!plan) continue; // never accept a new finding
    const clean = text.replace(/\s+/g, " ").trim();
    if (clean.length < 20 || clean.length > 1200) continue;
    const numbers = clean.match(/\d+(?:\.\d+)?/g) ?? [];
    const allowed = new Set((`${plan.activity} ${plan.check}`.match(/\d+(?:\.\d+)?/g) ?? []));
    if (numbers.some((value) => !allowed.has(value))) continue; // a figure nobody computed
    out.push({ key, text: clean });
  }
  return out;
}

export { AiMarkingError };
