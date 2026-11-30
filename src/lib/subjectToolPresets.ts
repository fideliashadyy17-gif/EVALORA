/**
 * EVALORA — discipline-aware authoring presets.
 *
 * The question workspace is universal, but a Physics author and an English
 * author should not meet the same wall of buttons. This module maps a
 * subject name (the catalogue is per-organization, so matching is by keyword,
 * not id) to:
 *
 *   · the question formats that fit the discipline,
 *   · the candidate workspace tools the discipline typically needs, and
 *   · one honest line of guidance for the author.
 *
 * Nothing here changes saved data by itself — the workspace offers these as
 * one-click choices. Presets never hide a tool the author explicitly enables.
 */
import type { ResponseToolId } from "./responseTools";

export interface SubjectPreset {
  id: string;
  label: string;
  match: RegExp;
  /** Question types surfaced as first-class choices for this discipline. */
  formats: string[];
  /** Candidate workspace tools this discipline usually wants. */
  tools: ResponseToolId[];
  note: string;
}

export const SUBJECT_PRESETS: SubjectPreset[] = [
  {
    id: "mathematics",
    label: "Mathematics",
    match: /\b(math|mathematics|algebra|geometry|calculus|statistics|further)\b/i,
    formats: ["numeric", "short_answer", "single_choice", "ordering", "matching", "assess_parts", "graph_based", "table_completion"],
    tools: ["rich_text", "math", "graph", "geometry", "statistics", "data_table"],
    note: "Fractions, powers, integrals, matrices and geometry constructions are one tap away; the graph workspace marks plotted points automatically.",
  },
  {
    id: "physics",
    label: "Physics",
    match: /\b(physics|phy\.?|mechanics|electro|optics|thermodynamics)\b/i,
    formats: ["numeric", "short_answer", "single_choice", "multiple_select", "graph_based", "assess_parts", "table_completion", "drag_and_drop"],
    tools: ["rich_text", "math", "science", "graph", "geometry", "data_table"],
    note: "Equations with units, velocity–time graphs, circuit diagrams and data tables. Use the science palette for constants and unit symbols.",
  },
  {
    id: "chemistry",
    label: "Chemistry",
    match: /\b(chemistry|chem\.?|organic|inorganic|biochem)\b/i,
    formats: ["multiple_select", "short_answer", "numeric", "matching", "table_completion", "drag_and_drop", "image_labeling", "assess_parts"],
    tools: ["rich_text", "math", "science", "data_table", "graph"],
    note: "Chemical equations and state symbols via the science palette; titration tables, molar calculations and diagram labeling for apparatus.",
  },
  {
    id: "biology",
    label: "Biology",
    match: /\b(biology|bio\.?|botany|zoology|anatomy|genetics|ecology)\b/i,
    formats: ["image_labeling", "matching", "multiple_select", "table_completion", "short_answer", "open_ended", "drag_and_drop"],
    tools: ["rich_text", "table", "data_table", "science"],
    note: "Label cells, organs and food webs on images; classify with matching and drag-and-drop; tabulate results from experiments.",
  },
  {
    id: "geography",
    label: "Geography (map)",
    match: /\b(geography|geo\.?|maps?|cartography)\b/i,
    formats: ["hotspot", "image_labeling", "table_completion", "graph_based", "single_choice", "open_ended", "document_based"],
    tools: ["rich_text", "table", "data_table", "graph", "statistics"],
    note: "Map work: paste a map image and place hotspots (capitals, rivers, plate boundaries) or label it; climate graphs and population data go in tables and the graph workspace.",
  },
  {
    id: "individuals-societies",
    label: "Individuals & Societies (History / Civics)",
    match: /\b(individual|societ|history|histor|civics|civic|politic|social stud|economics? dev|geography of|anthropology)\b/i,
    formats: ["document_based", "open_ended", "matching", "ordering", "single_choice", "multiple_select", "hotspot"],
    tools: ["rich_text", "table"],
    note: "Source-based analysis: paste the source, then ask about provenance, purpose and perspective. Timelines fit ordering; extended responses build the essay.",
  },
  {
    id: "language-literature",
    label: "Language & Literature (comprehension)",
    match: /\b(language|literature|english|french|spanish|portuguese|arabic|memoir|reading|comprehension|lettres)\b/i,
    formats: ["document_based", "open_ended", "matching", "single_choice", "multiple_select", "ordering"],
    tools: ["rich_text", "table"],
    note: "Comprehension: paste the extract as the source, then ask about meaning, language choices and structure. Pair with extended responses for essays.",
  },
  {
    id: "economics",
    label: "Economics (graphs & tables)",
    match: /\b(economics?|micro|macro|finance|business)\b/i,
    formats: ["graph_based", "table_completion", "numeric", "multiple_select", "single_choice", "document_based", "open_ended"],
    tools: ["rich_text", "math", "graph", "table", "data_table", "statistics"],
    note: "Supply–demand and cost curves on the graph workspace (auto-marked on plotted points); data response in tables; calculations with units.",
  },
  {
    id: "psychology",
    label: "Psychology (study tools)",
    match: /\b(psycholog|psy\.?|behaviour|behavior|cognitive|developmental)\b/i,
    formats: ["multiple_select", "matching", "document_based", "open_ended", "single_choice", "table_completion"],
    tools: ["rich_text", "table", "data_table", "statistics"],
    note: "Stimulus questions from studies (document-based), research-methods statistics and data interpretation, evaluation in extended responses.",
  },
  {
    id: "other",
    label: "Other disciplines",
    match: /.*/i,
    formats: ["single_choice", "open_ended", "short_answer", "matching", "drag_and_drop", "document_based"],
    tools: ["rich_text", "math", "table"],
    note: "The universal toolkit: structured writing with mathematics, tables, and every interactive format. Enable what the question needs.",
  },
];

/** Presets in display order — 'other' is the catch-all and sorts last. */
export function presetForSubject(name: string | null | undefined): SubjectPreset {
  const text = (name ?? "").trim();
  if (text) {
    for (const preset of SUBJECT_PRESETS) {
      if (preset.id !== "other" && preset.match.test(text)) return preset;
    }
  }
  return SUBJECT_PRESETS[SUBJECT_PRESETS.length - 1];
}
