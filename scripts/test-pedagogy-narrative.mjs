// ══════════════════════════════════════════════════════════════════════
// AI phrasing for remediation — the guards, not the prose.
//
// The model is allowed to re-word a plan that was already computed. It is not
// allowed to invent a finding, move a figure, or learn anything about a pupil.
// Every check here is a way that boundary could leak.
// ══════════════════════════════════════════════════════════════════════
import { installTypeScriptLoader } from "../scripts/_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";

const { phraseRemediations, parseSuggestions, buildNarrativePayload, NARRATIVE_SYSTEM_PROMPT } = await import(
  "../src/lib/pedagogyNarrative.ts"
);

let n = 0;
const check = (cond, msg) => {
  assert.ok(cond, msg);
  n += 1;
};
const eq = (a, b, msg) => {
  assert.deepEqual(a, b, msg);
  n += 1;
};

const weakness = (over = {}) => ({
  key: "topic:Fractions",
  kind: "topic_gap",
  statement: "15% correct across 2 questions on “Fractions” (3 of 20 answers).",
  rate: { percent: 15, of: 20 },
  questions: 2,
  topic: "Fractions",
  severity: "high",
  evidence: [
    { questionId: "q1", prompt: "Simplify 6/8", correct: 1, of: 10 },
    { questionId: "q2", prompt: "Add 1/2 + 1/3", correct: 2, of: 10 },
  ],
  ...over,
});

const plan = (over = {}) => ({
  key: "remediate:topic:Fractions",
  forWeakness: "topic:Fractions",
  topic: "Fractions",
  activity: "Re-teach “Fractions” from the questions the class actually got wrong.",
  check: "Set a short topic check (3 questions) and target 40% correct.",
  questionIds: ["q1", "q2"],
  ...over,
});

const reply = (plans) => JSON.stringify({ plans });

// ── 1. NO CREDENTIAL, NO CALL, NOTHING MISSING ───────────────────────────
{
  let called = false;
  const result = await phraseRemediations([weakness()], [plan()], {
    env: {},
    transport: async () => {
      called = true;
      return reply([]);
    },
  });
  eq(called, false, "without a credential the provider is never contacted");
  eq(result.available, false, "and the caller is told AI is unavailable");
  check(typeof result.reason === "string" && result.reason.length > 20, "with a reason an operator can act on");
  eq(result.suggestions, [], "and no text is invented");
}

// ── 2. THE PAYLOAD CARRIES NO PUPIL ──────────────────────────────────────
{
  const payload = buildNarrativePayload([weakness()], [plan()]);
  const serialized = JSON.stringify(payload);
  for (const forbidden of ["student", "pupil", "candidate", "name", "email", "st1"]) {
    check(!serialized.toLowerCase().includes(forbidden), `the payload never contains “${forbidden}”`);
  }
  eq(payload.plans[0].rate_percent, 15, "it does carry the computed rate, which the model may re-phrase");
  eq(payload.plans[0].answers_considered, 20, "and the denominator behind it");
  check(
    NARRATIVE_SYSTEM_PROMPT.includes("NOT add findings") && NARRATIVE_SYSTEM_PROMPT.includes("name or imply any student"),
    "and the instruction forbids new findings and any mention of a pupil",
  );
}

// ── 3. A GOOD REPLY IS ACCEPTED, UNDER ITS OWN KEY ───────────────────────
{
  const result = await phraseRemediations([weakness()], [plan()], {
    env: { AI_MARKING_PROVIDER: "openai", AI_MARKING_API_KEY: "test-key" },
    transport: async () => reply([{ key: "remediate:topic:Fractions", text: "Work through the three fractions questions the class missed, then re-ask 3 similar ones and aim for 40% correct." }]),
  });
  eq(result.available, true, "a configured provider is used");
  eq(result.suggestions.length, 1, "and the phrasing comes back");
  eq(result.suggestions[0].key, "remediate:topic:Fractions", "keyed to the computed plan it re-words");
}

// ── 4. A SUGGESTION FOR A NON-EXISTENT PLAN IS DROPPED ───────────────────
{
  const suggestions = parseSuggestions(
    reply([
      { key: "remediate:topic:Algebra", text: "A plausible-sounding plan for a finding nobody computed." },
      { key: "remediate:topic:Fractions", text: "Re-teach the fractions questions the class missed, then re-ask 3 similar ones for 40% correct." },
    ]),
    [plan()],
  );
  eq(suggestions.length, 1, "only the known plan survives");
  eq(suggestions[0].key, "remediate:topic:Fractions", "the invented one is discarded");
}

// ── 5. A FABRICATED STATISTIC IS REJECTED ────────────────────────────────
{
  // 92% appears nowhere in the computed plan. Text like this is how a
  // hallucinated figure would reach a teacher, dressed as a finding.
  const suggestions = parseSuggestions(
    reply([{ key: "remediate:topic:Fractions", text: "Only 92% of the class understood fractions, so re-teach all of it." }]),
    [plan()],
  );
  eq(suggestions, [], "a sentence carrying a figure nobody computed is refused");
}

// ── 6. REMOVING A FIGURE IS ALLOWED ──────────────────────────────────────
{
  const suggestions = parseSuggestions(
    reply([{ key: "remediate:topic:Fractions", text: "Work through the fractions questions the class missed, then set a short check." }]),
    [plan()],
  );
  eq(suggestions.length, 1, "a re-wording that drops the numbers is still a re-wording");
}

// ── 7. MALFORMED REPLIES FAIL CLOSED ─────────────────────────────────────
{
  for (const bad of ["", "not json", "{}", '{"plans":{}}', '{"plans":[null]}', '{"plans":[{"key":1,"text":2}]}']) {
    eq(parseSuggestions(bad, [plan()]), [], `a malformed reply (${JSON.stringify(bad)}) yields nothing`);
  }
  const empty = parseSuggestions(reply([{ key: "remediate:topic:Fractions", text: "   " }]), [plan()]);
  eq(empty, [], "and an empty sentence is not a suggestion");
}

// ── 8. A PROVIDER FAILURE DOES NOT BECOME A PLAN ─────────────────────────
{
  const result = await phraseRemediations([weakness()], [plan()], {
    env: { AI_MARKING_PROVIDER: "openai", AI_MARKING_API_KEY: "test-key" },
    transport: async () => {
      throw new Error("The model provider refused the request (HTTP 429).");
    },
  });
  eq(result.available, false, "a provider error is reported as unavailable");
  eq(result.suggestions, [], "and produces no text");
  check(result.reason.includes("429"), "with the real reason, not a silent fallback");
}

// ── 9. NOTHING TO PHRASE MEANS NO CALL ───────────────────────────────────
{
  let called = false;
  const result = await phraseRemediations([], [], {
    env: { AI_MARKING_PROVIDER: "openai", AI_MARKING_API_KEY: "test-key" },
    transport: async () => {
      called = true;
      return reply([]);
    },
  });
  eq(called, false, "with no findings the model is not asked for prose");
  eq(result.suggestions, [], "and nothing is returned");
}

// ── 10. FENCED JSON IS TOLERATED, INJECTION IS NOT ───────────────────────
{
  const fenced = "```json\n" + reply([{ key: "remediate:topic:Fractions", text: "Re-teach the fractions questions, then re-ask 3 similar ones and target 40% correct." }]) + "\n```";
  eq(parseSuggestions(fenced, [plan()]).length, 1, "a fenced JSON reply is read normally");
  const long = "x".repeat(2000);
  eq(parseSuggestions(reply([{ key: "remediate:topic:Fractions", text: long }]), [plan()]), [], "an oversized sentence is refused");
}

console.log(`\n✓ pedagogy narrative guards — ${n} checks passed\n`);
