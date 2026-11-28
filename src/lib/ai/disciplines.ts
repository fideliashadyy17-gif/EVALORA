/**
 * Discipline profiles: what "a good paper" means in each subject.
 *
 * The examination authoring prompt was Mathematics-shaped. It told the model
 * that "Mathematics uses LaTeX inside $$ ... $$", and said nothing at all about
 * how to assess History, Biology or English. Every rule was about numeric
 * answers, options and mark totals. The predictable result is the one the brief
 * complains about: a generic paper that ignores the subject, and a History exam
 * written as though it were a maths test.
 *
 * A profile is not a template of questions — that would replace one generic
 * paper with a canned one. It is what an experienced examiner of that subject
 * insists on: the question forms that are legitimate, the marks that must be
 * earned by argument rather than recall, the notation that must be correct, and
 * the mistakes that make an item unmarkable.
 *
 * Pure data and pure functions: no I/O, no model call. `model.ts` composes the
 * relevant profile into the prompt, and the syllabus check in
 * `examSyllabus.ts` uses the same vocabulary, so a paper cannot be written
 * against one definition of a subject and validated against another.
 */

export type DisciplineKey =
  | "mathematics"
  | "physics"
  | "chemistry"
  | "biology"
  | "english"
  | "french"
  | "history"
  | "geography"
  | "economics"
  | "computer_science"
  | "philosophy"
  | "general";

export interface DisciplineProfile {
  key: DisciplineKey;
  label: string;
  /**
   * Whether this subject's papers use mathematical notation at all. Stated
   * explicitly rather than sniffed from the notation strings: "No LaTeX" also
   * contains "LaTeX", and a substring test duly reported that History needs it.
   */
  usesMathNotation: boolean;
  /** Names and aliases that resolve to this profile. Lower case. */
  aliases: string[];
  /**
   * Notation rules the model must obey. Empty means "prose, no special
   * notation" — which is itself an instruction, not an absence.
   */
  notation: string[];
  /** Question forms an examiner of this subject actually uses. */
  questionForms: string[];
  /** What earns marks, phrased as a requirement on the model. */
  markRequirements: string[];
  /** Failure modes that make an item wrong or unmarkable in this subject. */
  hazards: string[];
}

const MATHEMATICS: DisciplineProfile = {
  key: "mathematics",
  label: "Mathematics",
  usesMathNotation: true,
  aliases: ["mathematics", "maths", "math", "mathématiques", "mathematiques", "algèbre", "algebra"],
  notation: [
    "Use LaTeX inside $$ ... $$ delimiters for every expression: fractions (\\frac), powers, indices, roots, integrals, derivatives, matrices and functions.",
    "Delimiters must be balanced; never use a single $ and never leave an unclosed $$.",
    "Write multiplication explicitly when it is ambiguous (3 \\times x, not 3x beside another term).",
  ],
  questionForms: [
    "Short computational items with an unambiguous single answer.",
    "Structured multi-part problems where later parts depend on earlier answers.",
    "Proof or justification items, where the reasoning carries the marks.",
    "Graph or table interpretation items that name the variables and units.",
  ],
  markRequirements: [
    "Every numeric answer must be verified by working it through, not estimated.",
    "State the expected working steps, and allocate method marks separately from accuracy marks.",
    "Numeric answers must carry a tolerance; 0 only when the answer is exactly determined.",
    "Total points must reflect difficulty: a two-line substitution is not worth the same as a proof.",
  ],
  hazards: [
    "An equation with more than one solution where only one is accepted.",
    "A diagram described in words that cannot be drawn unambiguously.",
    "Rounding instructions that conflict with the stated tolerance.",
  ],
};

const PHYSICS: DisciplineProfile = {
  key: "physics",
  label: "Physics",
  usesMathNotation: true,
  aliases: ["physics", "physique", "physique-chimie", "physical science"],
  notation: [
    "Use LaTeX inside $$ ... $$ for equations, and always attach SI units to physical quantities.",
    "Use the conventional symbols (v, a, F, \\lambda) and define any symbol not in a data table.",
    "Vector quantities must state direction, not only magnitude.",
  ],
  questionForms: [
    "Calculation items from a stated formula, with units carried through.",
    "Data-response items from a table or graph of measurements.",
    "Explanation items: why a quantity changes when another does.",
    "Experimental design or error-analysis items.",
  ],
  markRequirements: [
    "Recompute every numeric answer; a wrong constant or a dropped factor of ten makes the item unmarkable.",
    "Require units in the answer and say so in the marking criteria.",
    "Give method marks for a correct formula even when the arithmetic fails.",
    "Significant figures must be stated and consistent with the data given.",
  ],
  hazards: [
    "A calculation whose given values cannot produce a physically sensible answer (negative mass, speed above c).",
    "Using a formula before it has been taught at that level.",
    "Quoting a constant with more precision than the data supports.",
  ],
};

const CHEMISTRY: DisciplineProfile = {
  key: "chemistry",
  label: "Chemistry",
  usesMathNotation: true,
  aliases: ["chemistry", "chimie", "chemical science"],
  notation: [
    "Chemical formulae and equations must be written with correct subscripts, charges and state symbols.",
    "Use LaTeX inside $$ ... $$ for formulae and for equilibrium arrows.",
    "Balanced equations are mandatory wherever a reaction is written.",
  ],
  questionForms: [
    "Equation-writing and balancing items.",
    "Stoichiometric calculation items from a stated equation.",
    "Structure or mechanism items that can be described unambiguously in text.",
    "Practical and observation items: what is seen, and why.",
  ],
  markRequirements: [
    "Check every equation balances, atom by atom, before accepting it.",
    "Check mole calculations against the balanced equation actually given.",
    "Marks for observations must specify what is observed, not what is inferred.",
    "State whether units (mol, g, dm^3) are required in the answer.",
  ],
  hazards: [
    "An unbalanced equation used as the basis of a stoichiometry question.",
    "A reaction quoted at a level where it is not taught.",
    "Asking for a structure that cannot be rendered unambiguously in text.",
  ],
};

const BIOLOGY: DisciplineProfile = {
  key: "biology",
  label: "Biology",
  usesMathNotation: true,
  aliases: ["biology", "biologie", "life science", "life sciences"],
  notation: [
    "Use standard biological terminology and correct gene/protein notation (italics for genes where marked).",
    "Use LaTeX inside $$ ... $$ only for chemical equations, not for prose.",
    "Always give units for measurements (mm, cm^3, mmol dm^{-3}).",
  ],
  questionForms: [
    "Data-interpretation items from a table or graph of biological measurements.",
    "Explanation items: describe the process, then explain the consequence.",
    "Practical items: variables, controls and expected result.",
    "Extended-response items on a process or a system.",
  ],
  markRequirements: [
    "Marking criteria must credit the causal chain, not a single keyword.",
    "Distinguish 'state', 'describe' and 'explain' and allocate marks accordingly.",
    "Any numerical answer must be recomputed from the data given.",
    "Accept correct alternative terminology in the accepted answers.",
  ],
  hazards: [
    "A graph-reading item whose data does not actually support the asked conclusion.",
    "Asking for a labelled drawing that cannot be produced from the prompt.",
    "A genetics problem with an unstated dominance relationship.",
  ],
};

const ENGLISH: DisciplineProfile = {
  key: "english",
  label: "English",
  usesMathNotation: false,
  aliases: ["english", "anglais", "english language", "english literature"],
  notation: [
    "No LaTeX. Quotations must be exact and attributed to the passage or text named.",
    "Punctuation inside quotations must match the source.",
  ],
  questionForms: [
    "Comprehension items tied to a passage supplied in the paper.",
    "Close-reading items on a short extract, with the lines identified.",
    "Directed-writing items with an explicit purpose, audience and length.",
    "Grammar, punctuation and vocabulary items with one defensible answer.",
  ],
  markRequirements: [
    "For writing, give a banded mark scheme: content, organisation, accuracy.",
    "For comprehension, the accepted answer must be derivable from the passage.",
    "Quote the evidence a top-band answer would use.",
    "State a word count for any extended writing.",
  ],
  hazards: [
    "A comprehension item whose answer is not in the passage.",
    "A closed grammar item with two defensible answers.",
    "Asking for a 'creative' response while marking only accuracy.",
  ],
};

const FRENCH: DisciplineProfile = {
  key: "french",
  label: "French",
  usesMathNotation: false,
  aliases: ["french", "français", "francais", "français langue", "french literature"],
  notation: [
    "No LaTeX. Accents are mandatory and must be correct (é, è, ê, ç, à, ù).",
    "Quotations must be exact and attributed.",
  ],
  questionForms: [
    "Compréhension de texte items tied to a passage in the paper.",
    "Grammaire et conjugaison items with one defensible answer.",
    "Expression écrite with an explicit purpose, audience and length.",
    "Analyse littéraire items on a named extract.",
  ],
  markRequirements: [
    "For written production, give a banded mark scheme: fond, organisation, langue.",
    "Accepted answers must be orthographically correct; do not accept an unaccented variant silently.",
    "Quote the textual evidence a top-band answer would use.",
    "State a word count for extended writing.",
  ],
  hazards: [
    "An item requiring a tense not yet taught at that level.",
    "A comprehension answer not present in the text.",
    "Accepting an answer that is right in meaning but wrong in agreement.",
  ],
};

const HISTORY: DisciplineProfile = {
  key: "history",
  label: "History",
  usesMathNotation: false,
  aliases: ["history", "histoire", "histoire-géographie", "history and geography"],
  notation: [
    "No LaTeX. Dates must be exact and consistent (1914–1918, not 'early 1900s' where a date is asked).",
    "Name people, places and documents precisely; a vague reference cannot be marked.",
  ],
  questionForms: [
    "Source-analysis items on a document quoted in the paper.",
    "Causation items: explain why an event occurred, with more than one factor.",
    "Chronology and significance items.",
    "Extended-response essays with an explicit argumentative task.",
  ],
  markRequirements: [
    "Every factual claim in the mark scheme must be checkable and must be the accepted historical position.",
    "Marks for analysis must require use of the source, not recall alone.",
    "Essays need a level-based scheme: knowledge, analysis, judgement.",
    "Say what a top-band answer argues, not only what it mentions.",
  ],
  hazards: [
    "A date or attribution that is wrong.",
    "Asking students to analyse a source that is not quoted in the paper.",
    "A question that presumes one contested interpretation is settled fact.",
  ],
};

const GEOGRAPHY: DisciplineProfile = {
  key: "geography",
  label: "Geography",
  usesMathNotation: false,
  aliases: ["geography", "géographie", "geographie", "social studies"],
  notation: [
    "No LaTeX. Give units and scales explicitly (km, mm, °C, per 1000).",
    "Locations must be named precisely; use real, current place names.",
  ],
  questionForms: [
    "Map, graph or photograph interpretation from data supplied in the paper.",
    "Process-explanation items: how and why a landform or pattern occurs.",
    "Data-response items comparing two places or periods.",
    "Extended-response items on human–environment interaction.",
  ],
  markRequirements: [
    "Any data read from a supplied figure must be supported by that figure.",
    "Explanations require the process chain, not a definition.",
    "Case-study answers must name a real case study consistent with the level.",
    "Recompute any derived figure (density, rate, percentage change).",
  ],
  hazards: [
    "A figure described but not supplied, which students cannot read.",
    "Outdated place names or borders.",
    "Asking for a case study the curriculum does not cover.",
  ],
};

const ECONOMICS: DisciplineProfile = {
  key: "economics",
  label: "Economics",
  usesMathNotation: true,
  aliases: ["economics", "économie", "economie", "economic science", "business studies"],
  notation: [
    "Use LaTeX inside $$ ... $$ for equations and for elasticity or multiplier formulae.",
    "Currency, units and time periods must be stated with every figure.",
    "Label axes of any described diagram, and state the direction of change.",
  ],
  questionForms: [
    "Diagram-based items: draw or interpret a demand/supply or cost curve.",
    "Calculation items: elasticity, multipliers, profit, GDP components.",
    "Data-response items on a supplied table or extract.",
    "Evaluative essays requiring a justified judgement.",
  ],
  markRequirements: [
    "Recompute every calculation from the figures actually given.",
    "Evaluation marks must require a judgement, not a list of points.",
    "The mark scheme must state the accepted direction of an effect and why.",
    "Distinguish 'explain' from 'evaluate' and allocate marks accordingly.",
  ],
  hazards: [
    "A calculation using figures not stated in the question.",
    "An elasticity item where the sign convention is not stated.",
    "A policy question whose answer depends on an unstated assumption.",
  ],
};

const COMPUTER_SCIENCE: DisciplineProfile = {
  key: "computer_science",
  label: "Computer Science",
  usesMathNotation: true,
  aliases: ["computer science", "informatique", "computing", "ict", "programming", "computer studies"],
  notation: [
    "Code must be in a monospaced block and syntactically valid in the language named.",
    "Binary, hexadecimal and denary values must be explicitly labelled.",
    "Use LaTeX inside $$ ... $$ only for formal expressions, not for code.",
  ],
  questionForms: [
    "Trace-table items: what does this code output, step by step.",
    "Algorithm-design items with stated constraints and input format.",
    "Data-representation items: conversion, storage size, overflow.",
    "Explanation items on a system or a network.",
  ],
  markRequirements: [
    "Every code listing must be run mentally line by line; the stated output must be what it actually produces.",
    "Algorithm items must accept any correct approach and say so.",
    "Trace tables need the variable states, not only the final answer.",
    "State the language and any assumed library explicitly.",
  ],
  hazards: [
    "Pseudocode presented as a specific language, or vice versa.",
    "An off-by-one that makes the stated output wrong.",
    "Asking for complexity without stating the variable to measure.",
  ],
};

const PHILOSOPHY: DisciplineProfile = {
  key: "philosophy",
  label: "Philosophy",
  usesMathNotation: false,
  aliases: ["philosophy", "philosophie", "ethics", "religious studies", "civic education"],
  notation: ["No LaTeX. Attribute arguments to named thinkers or positions precisely."],
  questionForms: [
    "Argument-analysis items on a passage quoted in the paper.",
    "Concept-distinction items ('what is the difference between X and Y').",
    "Evaluative essays requiring a defended position.",
    "Applied-ethics scenarios with a stated dilemma.",
  ],
  markRequirements: [
    "Marks must reward reasons and objections, not name-dropping.",
    "The mark scheme must state both a strong and a weak response, so examiners can place an answer.",
    "No position may be marked correct merely because it was taught.",
    "Quote the passage a top-band answer would engage.",
  ],
  hazards: [
    "A question that presumes one contested position is the only reasonable one.",
    "Asking students to evaluate a view that is not stated.",
    "An attribution to the wrong thinker.",
  ],
};

/**
 * The fallback when the subject is not recognised.
 *
 * It is deliberately explicit about its own limits rather than pretending to a
 * discipline it does not have: it tells the model to derive the subject's
 * conventions and forbids inventing notation, which is what a generic paper
 * does silently.
 */
const GENERAL: DisciplineProfile = {
  key: "general",
  label: "General",
  usesMathNotation: false,
  aliases: [],
  notation: [
    "Use notation only where the subject requires it, and never introduce a symbol you have not defined.",
    "If the subject uses mathematical notation, use LaTeX inside $$ ... $$ and keep delimiters balanced.",
  ],
  questionForms: [
    "Use the question forms this subject actually uses at this level, rather than a default multiple-choice format.",
    "Include at least one item that requires extended reasoning or production, not recall alone.",
  ],
  markRequirements: [
    "Every mark must be attributable to something in the answer that a marker could point to.",
    "The mark scheme must be precise enough that two markers would agree.",
    "State whether units, spelling or notation carry marks.",
  ],
  hazards: [
    "A question that can be answered by guessing.",
    "A mark scheme that awards marks for a keyword rather than an idea.",
  ],
};

export const DISCIPLINE_PROFILES: readonly DisciplineProfile[] = [
  MATHEMATICS,
  PHYSICS,
  CHEMISTRY,
  BIOLOGY,
  ENGLISH,
  FRENCH,
  HISTORY,
  GEOGRAPHY,
  ECONOMICS,
  COMPUTER_SCIENCE,
  PHILOSOPHY,
];

/**
 * Resolve a free-text subject ("Maths", "Mathématiques", "Physics & Chemistry")
 * to a profile. Longest alias wins, so "computer science" is not captured by
 * "science", and accented forms are matched.
 */
export function resolveDiscipline(subject: string | null | undefined): DisciplineProfile {
  const raw = (subject ?? "").trim().toLowerCase();
  if (!raw) return GENERAL;

  let best: { profile: DisciplineProfile; length: number } | null = null;
  for (const profile of DISCIPLINE_PROFILES) {
    for (const alias of profile.aliases) {
      if (raw === alias || raw.includes(alias)) {
        if (!best || alias.length > best.length) best = { profile, length: alias.length };
      }
    }
  }
  return best?.profile ?? GENERAL;
}

/** True when this subject's papers use mathematical notation. */
export function disciplinaUsesLatex(profile: DisciplineProfile): boolean {
  return profile.usesMathNotation;
}

/**
 * Compose the discipline block for the authoring prompt.
 *
 * Every line is imperative and addressed to the model, because a description of
 * the subject ("History examines sources") does not constrain a generated paper
 * — a requirement ("every factual claim in the mark scheme must be checkable")
 * does.
 */
export function disciplinePromptBlock(profile: DisciplineProfile): string {
  const lines: string[] = [`SUBJECT: ${profile.label}`];

  lines.push("Notation rules for this subject:");
  for (const rule of profile.notation) lines.push(`- ${rule}`);

  lines.push("Use the question forms this subject actually uses:");
  for (const form of profile.questionForms) lines.push(`- ${form}`);

  lines.push("What earns marks in this subject:");
  for (const rule of profile.markRequirements) lines.push(`- ${rule}`);

  lines.push("Avoid these, which make an item wrong or unmarkable:");
  for (const hazard of profile.hazards) lines.push(`- ${hazard}`);

  return lines.join("\n");
}

/**
 * The teacher's own brief, forwarded verbatim when present.
 *
 * The brief is the highest-priority instruction in the prompt: the teacher
 * knows their chapter, their notions and their class. Silently generalising it
 * is the failure the brief calls out by name.
 */
export function teacherBriefBlock(brief: string | null | undefined): string {
  const trimmed = (brief ?? "").trim();
  if (!trimmed) return "";
  return [
    "THE TEACHER'S BRIEF — this overrides generic guidance below:",
    trimmed.slice(0, 4000),
    "Every question must serve this brief. If the brief names chapters, notions or constraints, the paper must cover them and must not substitute a broader topic.",
  ].join("\n");
}
