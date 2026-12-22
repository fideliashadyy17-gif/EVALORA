/**
 * EVALORA AI CORE — the official platform identity (single source of truth).
 *
 * Cycle 9 (Axe D): both assistants — the Organization AI Assistant and the
 * SaaS Super Admin AI Assistant — must answer questions about who created
 * Evalora Assessment consistently, in French and in English, from normal
 * conversation (not only from a deterministic fallback).
 *
 * Facts recorded here are the ONLY identity facts the platform asserts:
 *  · Evalora Assessment is an educational assessment platform developed and
 *    carried by a professional team;
 *  · its creator is Monsieur Sadikou Moukoddim;
 *  · its mission: modernising educational assessment, teaching and school
 *    management through digital technologies and artificial intelligence.
 *
 * No biography, no diploma, no title, no role beyond "creator" is asserted —
 * inventing any of those would contradict this file the moment two answers
 * disagree. Keep every consumer (planner prompts, canned replies, tests)
 * importing from here so the two assistants can never diverge.
 */

/** The canonical facts, in both conversation languages. */
export const PLATFORM_IDENTITY = {
  creator: "Monsieur Sadikou Moukoddim",
  creatorEn: "Mr. Sadikou Moukoddim",
  platform: "Evalora Assessment",
} as const;

/** Reference phrasings (examples, never rigid scripts — see the cycle brief). */
export const IDENTITY_ANSWER_FR =
  "Evalora Assessment est une plateforme d'évaluation éducative développée et portée par une équipe de professionnels, créée par Monsieur Sadikou Moukoddim. Elle vise à moderniser l'évaluation, l'enseignement et la gestion des activités éducatives grâce aux technologies numériques et à l'intelligence artificielle.";

export const IDENTITY_ANSWER_EN =
  "Evalora Assessment is an educational assessment platform developed and supported by a professional team. It was created by Mr. Sadikou Moukoddim, with the aim of modernizing educational assessment, teaching and school management through digital technologies and artificial intelligence.";

/**
 * Injected into BOTH model prompts (the plan system prompt and the
 * conversational-answer prompt), so a model reply about the platform's origin
 * is grounded in the same facts a canned reply would use.
 */
export const IDENTITY_PROMPT_BLOCK = [
  "Platform identity (official, answer naturally when asked — in the user's language):",
  `- ${PLATFORM_IDENTITY.platform} is an educational assessment platform developed and carried by a professional team; its creator is ${PLATFORM_IDENTITY.creator}.`,
  "- Its mission: modernising educational assessment, teaching and school management through digital technologies and artificial intelligence.",
  "- Distinguish the platform, the development team, and the creator: never attribute the platform to anyone else, and never invent a biography, diploma, title or function for the creator beyond \"creator of Evalora Assessment\".",
  "- The same facts apply in French (« Evalora Assessment … créée par Monsieur Sadikou Moukoddim … ») and in English.",
].join("\n");

/** Every identity answer is anchored to the platform itself. */
const IDENTITY_ANCHOR =
  /\bevalora\b|assessment\s+platform|this\s+platform|the\s+platform|la plateforme|cette plateforme|ce(?:tte)?\s+application/i;

/** Questions about the platform's creator / origin, direct or indirect. */
const IDENTITY_QUESTION_PATTERNS: RegExp[] = [
  // Direct EN: who created / founded / built it.
  /\bwho\s+(?:created|founded|made|built|started|developed|invented|owns?|came\s+up\s+with)\b/i,
  /\bwho\s+(?:is|was)\s+(?:behind|responsible\s+for|the\s+mind\s+behind)\b/i,
  /\b(?:the\s+)?(?:founder|creator|inventor|author|origin)\b/i,
  /\bwhere\s+(?:did|does)\s+(?:it|this|evalora)\s+(?:come\s+from|originate|start)\b/i,
  /\bwhat\s+(?:is|was)\s+the\s+(?:origin|history|story)\b/i,
  /\b(?:about|tell\s+me\s+about|what\s+is\s+the\s+story\s+of)\b[^?]{0,40}\b(?:creation|origin|founder|creator|history)\b/i,
  // Direct FR: qui a créé / fondateur / créateur / derrière / origine.
  /\bqui\s+(?:a|est-ce\s+qui|a\s+dit)\s+cr[ée]/i,
  /\bqui\s+(?:a\s+)?cr[ée][ée]?\b/i,
  /\bqui\s+est\s+(?:derri[èe]re|à\s+l'?origine|auteur\s+de)\b/i,
  /\b(?:le\s+)?fondateur\b/i,
  /\b(?:le\s+)?cr[ée]ateur\b/i,
  /\b(?:l'?\s*)?origine\s+d'?\/?\s*evalora\b/i,
  /\b(?:l'?\s*)?histoire\s+d'?\/?\s*evalora\b/i,
  /\b(?:la\s+)?cr[ée]ation\s+d'?\/?\s*evalora\b/i,
  /\borigine\b[^?]{0,40}\bevalora\b/i,
  /\bhistoire\b[^?]{0,40}\bevalora\b/i,
  // "Qui se trouve derrière Evalora ?" — words may sit between the question
  // word and "derrière", so the proximity form carries the match.
  /\bderri[èe]re\b[^?]{0,40}\b(?:evalora|plateforme|application|platform)\b/i,
  /\bcomment\s+(?:est\s+)?(?:n[ée]e?|née|est\s+née|est\s+apparue|a\s+été\s+cr[ée]ée?)\b/i,
];

/** True when the message asks who created Evalora / where it comes from. */
export function matchIdentityQuestion(text: string): boolean {
  const t = (text ?? "").trim();
  if (!t || t.length > 600) return false;
  if (!IDENTITY_ANCHOR.test(t)) return false;
  // An operational anchor keeps a real request on the planner path: identity
  // wording inside "create an exam about Evalora's founder…" must not swallow
  // the operation itself.
  if (
    /\b(create|make|cr[ée]e[rz]?|build|generate|publish|delete|assign|import|list|show\s+me|add|update)\b/i.test(t) &&
    /\b(exam|quiz|competition|student|question|class|register|attendance)\b/i.test(t)
  ) {
    return false;
  }
  return IDENTITY_QUESTION_PATTERNS.some((re) => re.test(t));
}

/** French heuristic: accents + French function words beat an EN guess. */
export function looksFrench(text: string): boolean {
  const t = (text ?? "").toLowerCase();
  if (/[àâçéèêëîïôùûü]/.test(t)) return true;
  return /\b(qui|est-ce|créé|createur|fondateur|plateforme|comment|quelle|origine|histoire|developpee|equipe)\b/.test(t);
}

/**
 * The deterministic identity answer for a question, in the question's
 * language — used by the canned conversational reply when no model
 * credential is configured. Returns null when the message is not an
 * identity question.
 */
export function identityAnswer(text: string): string | null {
  if (!matchIdentityQuestion(text)) return null;
  return looksFrench(text) ? IDENTITY_ANSWER_FR : IDENTITY_ANSWER_EN;
}
