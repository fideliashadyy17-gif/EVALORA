import { Badge } from "@/components/ui";
import { assessmentKindLabel, classifyExam, isCompetitionRow, parseAssessmentKind } from "@/lib/examTaxonomy";
import type { ExamCategoryKey } from "@/lib/examTaxonomy";

/**
 * The row-level category marker.
 *
 * Deliberately restrained: one small badge naming the group a reader is already
 * looking at, plus the specific sub-kind when the metadata actually carries one
 * ("Formative", "Mock", and the competition edition). It never guesses from the
 * title — if the metadata is absent the badge says only what is provable.
 */

const TONE: Record<ExamCategoryKey, "gray" | "green" | "gold" | "amber"> = {
  all: "gray",
  regular: "gray",
  competitions: "gold",
  assessments: "amber",
  archived: "gray",
};

const SUBTITLE: Record<ExamCategoryKey, string> = {
  all: "Examination",
  regular: "Examination",
  competitions: "Competition",
  assessments: "Assessment",
  archived: "Archived",
};

export function ExamCategoryBadge({
  row,
  showArchived = true,
}: {
  /** The minimal shape the classifier needs. Extra columns are ignored. */
  row: {
    deleted_at?: string | null;
    event_id?: string | null;
    settings?: Record<string, unknown> | null;
  };
  showArchived?: boolean;
}) {
  const category = classifyExam(row);
  if (category === "archived" && !showArchived) return null;

  const kind = parseAssessmentKind(row.settings);
  const detail =
    category === "assessments" ? (assessmentKindLabel(kind) ?? "Assessment") : SUBTITLE[category];

  return (
    <Badge tone={TONE[category]} className="text-[11px] font-medium">
      {detail}
    </Badge>
  );
}

/**
 * The competition a row belongs to, as a readable label.
 *
 * `competition_events` is the source of truth; a row without a joined event but
 * with the `abacus` flag is still a competition, so it falls back rather than
 * silently reading as an ordinary examination.
 */
export function competitionLabel(
  row: { event_id?: string | null; settings?: Record<string, unknown> | null },
  eventName?: string | null,
): string | null {
  if (!isCompetitionRow(row)) return null;
  if (eventName) return eventName;
  const settings = (row.settings ?? {}) as Record<string, unknown>;
  const platform = typeof settings.competition === "string" ? settings.competition : null;
  if (platform) return platform;
  return settings.abacus ? "Abacus competition" : "Competition";
}
