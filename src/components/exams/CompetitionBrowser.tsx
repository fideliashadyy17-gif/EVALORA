"use client";

import Link from "next/link";
import { Badge, Card } from "@/components/ui";
import { useFormatting } from "@/components/formatting/FormattingProvider";
import { useModuleSelection } from "@/components/ModuleSelectionContext";
import { relationCount } from "@/lib/requestUtils";
import { groupCompetitions, type GroupableExam } from "@/lib/examCompetitionGroups";
import { Trophy, Users, Layers, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

/**
 * The Competitions view.
 *
 * Selecting the Competitions category must show only real competition papers,
 * grouped the way the competition is actually built — event → edition → phase —
 * rather than as another flat list that happens to be titled "Competitions".
 *
 * Each paper is filed under the phase its own `competition_phase_classes` row
 * names, never the event's first round. A paper without a link is shown under
 * "Unstaged"; a paper with a contradictory link is shown under "Needs
 * attention" rather than being filed somewhere plausible. Both are counted, so
 * the event's total always equals what the reader can see.
 *
 * Nothing here is a synthetic grouping: every level comes from
 * `competition_events`, `academic_years` and the phase class chain as they are
 * stored. The component is read-only; managing a competition still happens in
 * the competition screens, which these links lead to.
 */

/** The columns this view needs from an examination row. */
export interface CompetitionRow extends GroupableExam {
  title: string;
  status: string;
  access_code?: string | null;
  created_at?: string | null;
  subject_id?: string | null;
  deleted_at?: string | null;
  classes?: { name: string | null } | { name: string | null }[] | null;
  subjects?: { name: string | null } | { name: string | null }[] | null;
  exam_candidates?: { count: number }[] | { count: number } | null;
  exam_attempts?: { id: string; status: string }[] | null;
}

function one<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null;
  return Array.isArray(value) ? (value[0] ?? null) : value;
}

const PHASE_TONE = ["green", "gold", "amber", "gray"] as const;

/** One paper. Shared by phased, unstaged and flagged sections. */
function Paper({
  exam,
  hrefBase,
  formatDate,
  grade,
  actions,
}: {
  exam: CompetitionRow;
  hrefBase: string;
  formatDate: (value: string | null | undefined) => string;
  grade?: string | null;
  actions?: ReactNode;
}) {
  const selection = useModuleSelection();
  const candidates = relationCount(exam.exam_candidates);
  const attempts = exam.exam_attempts ?? [];
  const submitted = attempts.filter((a) => a.status !== "in_progress").length;
  const gradeName = grade ?? one(exam.classes)?.name;
  const subject = one(exam.subjects)?.name;
  const isSelected = Boolean(selection?.selected.includes(exam.id));

  return (
    <li className={isSelected ? "rounded-lg bg-emerald-50/60" : ""}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {selection?.canDelete && (
          <input
            type="checkbox"
            checked={isSelected}
            disabled={selection.busy}
            onChange={() => selection.toggleOne(exam.id)}
            aria-label={`Sélectionner ${exam.title}`}
            className="h-4 w-4 shrink-0 accent-[#0b2b1e]"
          />
        )}
        <Link
          href={`${hrefBase}/${exam.id}`}
          className="group -mx-2 flex min-w-0 flex-1 flex-wrap items-baseline justify-between gap-x-3 gap-y-1 rounded-lg px-2 py-1.5 transition-colors hover:bg-[#f7faf7]"
        >
          <span className="min-w-0">
            <span className="block truncate text-sm font-medium text-[#062518] underline-offset-2 group-hover:underline">
              {exam.title}
            </span>
            <span className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-ink-soft">
              {subject && <span>{subject}</span>}
              {gradeName && <span>{gradeName}</span>}
              {exam.created_at && <span>{formatDate(exam.created_at)}</span>}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-2 text-[11px] tabular-nums text-ink-soft">
            <span>
              {candidates} candidate{candidates === 1 ? "" : "s"}
            </span>
            <span aria-hidden="true">·</span>
            <span>{submitted} submitted</span>
          </span>
        </Link>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-6 pb-1 text-xs font-medium">{actions}</div>}
    </li>
  );
}

export function CompetitionBrowser({
  rows,
  hrefBase,
  formatDate,
  rowActions,
}: {
  rows: CompetitionRow[];
  /** Where an individual examination lives, e.g. "/dashboard/exams" or "/admin/examinations". */
  hrefBase: string;
  /** Workspace-configured date formatter; defaults to the provider's locale. */
  formatDate?: (value: string | null | undefined) => string;
  /** Per-examination actions (status, links, downloads …) rendered inside each group. */
  rowActions?: Record<string, ReactNode>;
}) {
  const { date: fmtDate } = useFormatting();
  const fmt = formatDate ?? ((v) => (v ? fmtDate(v) : "—"));
  const groups = groupCompetitions(rows);

  if (groups.length === 0) return null;

  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <Card key={group.key} className="overflow-hidden p-0">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-evergreen-950/[0.07] px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-evergreen-50 text-evergreen-800 ring-1 ring-evergreen-950/[0.06]">
                  <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <h3 className="truncate font-display text-[15px] font-semibold text-[#062518]">{group.name}</h3>
                {group.edition && <Badge tone="gold">{group.edition}</Badge>}
                {group.unnamed && (
                  <Badge tone="gray" className="text-[11px]">
                    Event link unresolved
                  </Badge>
                )}
              </div>
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-soft">
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Layers className="h-3 w-3" aria-hidden="true" />
                  {group.phases.length} phase{group.phases.length === 1 ? "" : "s"}
                </span>
                <span className="inline-flex items-center gap-1 tabular-nums">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  {group.total} paper{group.total === 1 ? "" : "s"}
                </span>
                {group.unstaged.length > 0 && (
                  <span className="tabular-nums text-amber-800">{group.unstaged.length} unstaged</span>
                )}
              </p>
            </div>
          </div>

          <div className="divide-y divide-evergreen-950/[0.05]">
            {group.phases.map((phase, index) => (
              <div key={`${group.key}:${phase.key}`} className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={PHASE_TONE[index % PHASE_TONE.length]} className="text-[11px]">
                    {phase.title}
                  </Badge>
                  {phase.grade && (
                    <span className="rounded-md bg-evergreen-950/[0.05] px-1.5 py-0.5 text-[11px] font-medium text-evergreen-900">
                      {phase.grade}
                    </span>
                  )}
                  <span className="text-[11px] font-medium tabular-nums text-ink-soft">
                    {phase.exams.length} paper{phase.exams.length === 1 ? "" : "s"}
                  </span>
                </div>

                <ul className="mt-2 space-y-1.5">
                  {(phase.exams as CompetitionRow[]).map((exam) => (
                    <Paper
                      key={exam.id}
                      exam={exam}
                      hrefBase={hrefBase}
                      formatDate={fmt}
                      grade={phase.grade}
                      actions={rowActions?.[exam.id]}
                    />
                  ))}
                </ul>
              </div>
            ))}

            {group.unstaged.length > 0 && (
              <div className="px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="gray" className="text-[11px]">
                    Unstaged
                  </Badge>
                  <span className="text-[11px] font-medium tabular-nums text-ink-soft">
                    {group.unstaged.length} paper{group.unstaged.length === 1 ? "" : "s"}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-ink-soft">
                  Not yet placed in a round, so there is no phase to show. Stage them from the competition screens.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {(group.unstaged as CompetitionRow[]).map((exam) => (
                    <Paper key={exam.id} exam={exam} hrefBase={hrefBase} formatDate={fmt} actions={rowActions?.[exam.id]} />
                  ))}
                </ul>
              </div>
            )}

            {group.ambiguous.length > 0 && (
              <div className="bg-amber-50/40 px-5 py-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="amber" className="text-[11px]">
                    <TriangleAlert className="mr-1 h-3 w-3" aria-hidden="true" />
                    Needs attention
                  </Badge>
                  <span className="text-[11px] font-medium tabular-nums text-amber-900">
                    {group.ambiguous.length} paper{group.ambiguous.length === 1 ? "" : "s"}
                  </span>
                </div>
                {/* Deliberately not guessed. A figure filed under the wrong round
                    is worse than one filed under none: it reads as a fact. */}
                <p className="mt-1 text-[11px] text-amber-900">
                  The phase link for these papers is contradictory, so no round is shown. Their attempts and
                  scores are untouched; fix the link in the competition screens.
                </p>
                <ul className="mt-2 space-y-1.5">
                  {(group.ambiguous as CompetitionRow[]).map((exam) => (
                    <Paper key={exam.id} exam={exam} hrefBase={hrefBase} formatDate={fmt} actions={rowActions?.[exam.id]} />
                  ))}
                </ul>
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}
