"use client";

/**
 * Visual harness for the examination browser.
 *
 * Mounts the SHIPPING components — the category filters, the competition
 * grouping, the pagination footer — with realistic data, so a headless browser
 * can screenshot and measure them. The pages themselves are server components
 * that need a database connection and a session; this is the same UI without
 * either, which is the only way to look at it in a sandbox with no egress.
 *
 * Reachable only when EVALORA_DEV_HARNESS=1 (see ../layout.tsx), so it can never
 * appear on a deployment.
 */

import { CompetitionBrowser } from "@/components/exams/CompetitionBrowser";
import { ExamBrowserFilters } from "@/components/exams/ExamBrowserFilters";
import { ExamCategoryBadge } from "@/components/exams/ExamCategoryBadge";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { Badge, Card } from "@/components/ui";
import { useState } from "react";

const COUNTS = { all: 1284, regular: 1032, competitions: 148, assessments: 104, archived: 0 };

const SUBJECTS = [
  { value: "s1", label: "Mathematics" },
  { value: "s2", label: "English" },
  { value: "s3", label: "Science" },
];
const CLASSES = [
  { value: "c1", label: "Grade 7 — MYP 2" },
  { value: "c2", label: "Grade 8 — MYP 3" },
  { value: "c3", label: "CE1" },
];
const ORGS = [
  { value: "o1", label: "Oak International School" },
  { value: "o2", label: "EVALORA DEMO ACADEMY" },
];

const PHASES = [
  { id: "ph-elim", phase_key: "elimination", title: "Elimination Round", sort: 1 },
  { id: "ph-qf", phase_key: "quarter_final", title: "Quarter-Final", sort: 2 },
  { id: "ph-sf", phase_key: "semi_final", title: "Semi-Final", sort: 3 },
  { id: "ph-fin", phase_key: "final", title: "Final", sort: 4 },
];

/**
 * One competition paper, shaped the way the real query returns it.
 *
 * The phase arrives through `competition_phase_classes` — the paper's own link
 * to a round — NOT through the event. That is the whole point of the fixture:
 * both events below carry several rounds and several grades, which is the shape
 * that used to collapse every paper into Elimination.
 */
function comp(
  id: string,
  title: string,
  eventName: string,
  phaseIndex: number,
  grade: string,
  candidates: number,
  submitted: number,
  opts: { unstaged?: boolean; ambiguous?: boolean } = {},
) {
  const eventId = `ev-${eventName}`;
  const phase = PHASES[phaseIndex];
  const correctLink = opts.unstaged
    ? []
    : [
        {
          phase_id: phase.id,
          class_id: `cls-${grade}`,
          classes: { name: grade },
          competition_event_phases: { ...phase, event_id: eventId },
        },
      ];
  const link = opts.ambiguous
    ? [
        { ...correctLink[0] },
        {
          phase_id: PHASES[3].id,
          class_id: `cls-${grade}`,
          classes: { name: grade },
          competition_event_phases: { ...PHASES[3], event_id: eventId },
        },
      ]
    : correctLink;

  return {
    id,
    title,
    status: "draft",
    access_code: `EXM-${id.toUpperCase()}`,
    created_at: "2026-12-01T10:00:00.000Z",
    event_id: eventId,
    class_id: `cls-${grade}`,
    settings: {},
    classes: { name: grade },
    subjects: { name: "Mathematics" },
    exam_candidates: [{ count: candidates }],
    exam_attempts: Array.from({ length: submitted }, (_, i) => ({ id: `a${i}`, status: "submitted" })),
    competition_events: { name: eventName, academic_years: { name: "2026/2027" } },
    competition_phase_classes: link,
  };
}

const ABACUS = "ABACUS MENTAL MATH COMPETITION";
const OAK_COMP = "Oak International School Mental Math Competition";

const COMPETITION_ROWS = [
  // ABACUS: two grades across four rounds — the multi-grade, multi-phase case.
  comp("k1", "ABACUS — Grade 7 — Elimination Round", ABACUS, 0, "Grade 7 — MYP 2", 14, 0),
  comp("k2", "ABACUS — Grade 8 — Elimination Round", ABACUS, 0, "Grade 8 — MYP 3", 16, 0),
  comp("k3", "ABACUS — Grade 7 — Quarter-Final", ABACUS, 1, "Grade 7 — MYP 2", 9, 0),
  comp("k4", "ABACUS — Grade 8 — Quarter-Final", ABACUS, 1, "Grade 8 — MYP 3", 10, 0),
  comp("k5", "ABACUS — Grade 7 — Semi-Final", ABACUS, 2, "Grade 7 — MYP 2", 5, 0),
  comp("k6", "ABACUS — Grade 7 — Final", ABACUS, 3, "Grade 7 — MYP 2", 2, 0),
  // Oak: one grade, sequential rounds.
  comp("k7", "Oak Mental Math — CE1 — Elimination Round", OAK_COMP, 0, "CE1", 18, 0),
  comp("k8", "Oak Mental Math — CE1 — Quarter-Final", OAK_COMP, 1, "CE1", 12, 0),
  comp("k9", "Oak Mental Math — CE1 — Semi-Final", OAK_COMP, 2, "CE1", 6, 0),
  comp("k10", "Oak Mental Math — CE1 — Final", OAK_COMP, 3, "CE1", 3, 0),
  // A paper that has not been staged yet, and one whose link disagrees.
  comp("k11", "ABACUS — Grade 2 — not yet staged", ABACUS, 0, "CP", 11, 0, { unstaged: true }),
  comp("k12", "ABACUS — Grade 9 — link needs attention", ABACUS, 0, "Grade 9 — MYP 4", 7, 0, { ambiguous: true }),
];

const REGULAR_ROWS = [
  { id: "r1", title: "End of Term Mathematics Examination", status: "closed", settings: {}, candidates: 34, attempts: 34, grade: "Grade 7 — MYP 2", subject: "Mathematics" },
  { id: "r2", title: "Mid-Term English Paper", status: "open", settings: {}, candidates: 28, attempts: 12, grade: "Grade 8 — MYP 3", subject: "English" },
  { id: "r3", title: "Science Continuous Assessment", status: "scheduled", settings: {}, candidates: 30, attempts: 0, grade: "Grade 8 — MYP 3", subject: "Science" },
  { id: "r4", title: "Formative Check — Fractions", status: "closed", settings: { assessment_kind: "formative" }, candidates: 31, attempts: 31, grade: "Grade 7 — MYP 2", subject: "Mathematics" },
  { id: "r5", title: "Mock Examination — Mathematics", status: "closed", settings: { assessment_kind: "mock" }, candidates: 44, attempts: 44, grade: "CE1", subject: "Mathematics" },
];

const fmt = (value: string | null | undefined) =>
  value ? new Date(value).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "—";

function statusTone(status: string) {
  if (status === "open") return "green" as const;
  if (status === "scheduled" || status === "paused") return "amber" as const;
  return "gray" as const;
}

export function ExamBrowserHarness() {
  const [category, setCategory] = useState<"all" | "competitions">("all");

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Harness view</span>
        {(["all", "competitions"] as const).map((key) => (
          <button
            key={key}
            type="button"
            onClick={() => setCategory(key)}
            className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
              category === key ? "bg-[#0b2b1e] text-white" : "bg-white text-ink-soft ring-1 ring-evergreen-950/10"
            }`}
          >
            {key === "all" ? "List" : "Competitions"}
          </button>
        ))}
      </div>

      <ExamBrowserFilters
        counts={COUNTS}
        category={category === "competitions" ? "competitions" : "all"}
        pageSize={20}
        subjects={SUBJECTS}
        classes={CLASSES}
        organizations={ORGS}
        showOrgFilter
        dateFilterTimezone="UTC"
      />

      {category === "competitions" ? (
        <CompetitionBrowser rows={COMPETITION_ROWS} hrefBase="/dashboard/exams" formatDate={fmt} />
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="flex items-baseline justify-between gap-2 border-b border-evergreen-950/[0.07] px-5 py-3">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-ink-soft">All examinations</h2>
            <p className="text-[11px] tabular-nums text-ink-soft">5 on this page · 1,284 matching</p>
          </div>
          <ul className="divide-y divide-evergreen-950/[0.05]">
            {REGULAR_ROWS.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-display text-[15px] font-semibold text-[#062518]">{row.title}</span>
                    <ExamCategoryBadge row={{ settings: row.settings }} />
                  </div>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px] text-ink-soft">
                    <span>{row.subject}</span>
                    <span>{row.grade}</span>
                    <span className="font-mono">EXM-{row.id.toUpperCase()}</span>
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-3">
                  <Badge tone={statusTone(row.status)}>{row.status}</Badge>
                  <span className="text-[11px] tabular-nums text-ink-soft">
                    {row.attempts}/{row.candidates} submitted
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <ExamPagination
        page={2}
        pageSize={20}
        total={COUNTS.all}
        pathname="/dashboard/exams"
        params={{ category: category === "competitions" ? "competitions" : undefined }}
      />
    </div>
  );
}

/** The empty state, which must say something useful rather than nothing. */
export function ExamBrowserEmptyHarness() {
  return (
    <Card className="px-6 py-12 text-center">
      <p className="font-display text-base font-semibold text-[#062518]">No examinations match these filters</p>
      <p className="mx-auto mt-1 max-w-sm text-sm text-ink-soft">
        Try a different search or clear the filters. Existing examination records are unchanged.
      </p>
    </Card>
  );
}
