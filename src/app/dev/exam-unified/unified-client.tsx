"use client";

/**
 * Hydrated harness mounting the SHIPPED unified Examination collection with
 * the real ExamBrowserFilters, CompetitionBrowser and ExamPagination, for both
 * the organisation and Super Admin scopes. Dev-only (see src/app/dev/layout.tsx).
 */

import { ModuleCollection, type CollectionRow, type TrashEntry } from "@/components/ModuleCollection";
import { ExamBrowserFilters } from "@/components/exams/ExamBrowserFilters";
import { ExamPagination } from "@/components/exams/ExamPagination";
import { CompetitionBrowser, type CompetitionRow } from "@/components/exams/CompetitionBrowser";
import { useState } from "react";

const COUNTS = { all: 1284, regular: 1032, competitions: 148, assessments: 104, archived: 0 };
const SUBJECTS = [{ value: "s1", label: "Mathematics" }, { value: "s2", label: "English" }];
const CLASSES = [{ value: "c1", label: "Grade 7 — MYP 2" }];
const ORGS = [{ value: "o1", label: "Oak International School" }, { value: "o2", label: "EVALORA DEMO ACADEMY" }];

const TRASH: TrashEntry[] = [{
  id: "t1", organization_id: "o1", item_type: "exam", item_id: "00000000-0000-4000-8000-000000000001",
  title: "Sujet archivé 2025", previous_status: "closed", results_count: 3, references_count: 1,
  deleted_at: "2026-12-10T10:00:00Z", purge_after: "2027-01-09T10:00:00Z",
}];

const actionLink = (label: string) => (
  <a href="#detail" className="font-medium text-evergreen-700 underline-offset-2 hover:underline">{label}</a>
);
const statusForm = (label: string, status: string) => (
  <form action="#status" className="inline">
    <input type="hidden" name="status" value={status} />
    <button type="submit" className="font-medium text-evergreen-800 underline-offset-2 hover:underline">{label}</button>
  </form>
);

const ORG_ROWS: CollectionRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000001", title: "MYP 4 · Mathematics · Paper 2",
    subtitle: "Paper: Algebra Final · Code EXM-2026-A", status: "open", statusNote: "2 sitting now",
    meta: "60 min · 18/24 rendus · 12 déc. 2026", progress: 75, badges: ["Proctored", "Lockdown"],
    href: "#detail",
    actions: <>{actionLink("Gérer")}{actionLink("Monitor")}{statusForm("Close", "closed")}{actionLink("Rapport")}{actionLink("Insights")}</>,
  },
  {
    id: "00000000-0000-4000-8000-000000000002", title: "Grade 8 · English · Mid-Term",
    subtitle: "Paper: Grammar & Essay · Code EXM-2026-B", status: "paused",
    meta: "45 min · 4/28 rendus · 11 déc. 2026", progress: 14, badges: ["Regular"],
    href: "#detail",
    actions: <>{actionLink("Gérer")}{statusForm("Resume", "resume")}{actionLink("Rapport")}{actionLink("Insights")}</>,
  },
  {
    id: "00000000-0000-4000-8000-000000000003", title: "Science Continuous Assessment",
    subtitle: "Paper: Lab Safety · Code EXM-2026-C", status: "draft",
    meta: "30 min · 0/30 rendus · 10 déc. 2026", progress: 0, badges: ["Assessments"],
    href: "#detail",
    actions: <>{actionLink("Gérer")}{statusForm("Open", "open")}{actionLink("Rapport")}{actionLink("Insights")}</>,
  },
  {
    id: "00000000-0000-4000-8000-000000000004", title: "Mathematics Mock Examination",
    subtitle: "Paper: Mock Paper 1 · Code EXM-2026-D", status: "closed",
    meta: "90 min · 44/44 rendus · 9 déc. 2026", progress: 100, badges: ["Assessments"],
    href: "#detail",
    actions: <>{actionLink("Inspecter")}{actionLink("Rapport")}{actionLink("Insights")}</>,
  },
];

const ADMIN_ROWS: CollectionRow[] = [
  {
    id: "00000000-0000-4000-8000-000000000011", title: "ABACUS · Elimination Round · Grade 5",
    subtitle: "Oak International School · Owning institution · Code ABC-001 · 40 min",
    status: "open", meta: "12 déc. 2026 → 12 déc. 2026 · 24 candidats / 18 tentatives",
    badges: ["Proctored", "Competitions"], href: "#detail",
    actions: <>{actionLink("Manage / candidates / marking →")}{actionLink("Results & Candidate Links →")}
      <form action="#status" className="inline-flex items-center gap-1">
        <select name="status" defaultValue="open" aria-label="Change status" className="h-7 rounded border border-evergreen-900/15 bg-white px-1 text-[11px]">
          <option value="draft">draft</option><option value="scheduled">scheduled</option><option value="open">open</option><option value="closed">closed</option>
        </select>
        <button className="text-evergreen-700 underline-offset-2 hover:underline">Apply</button>
      </form></>,
    menuActions: <>{actionLink("Access link & code")}{actionLink("Print paper")}{actionLink("Download paper")}{actionLink("Results")}{actionLink("Register class as candidates")}</>,
  },
  {
    id: "00000000-0000-4000-8000-000000000012", title: "MYP 5 · Physics · Final",
    subtitle: "EVALORA DEMO ACADEMY · Owning institution · Code PHY-002 · 75 min",
    status: "scheduled", meta: "15 déc. 2026 → 15 déc. 2026 · 31 candidats / 0 tentatives",
    badges: ["Standard Web", "Regular"], href: "#detail",
    actions: <>{actionLink("Manage / candidates / marking →")}{actionLink("Results & Candidate Links →")}</>,
    menuActions: <>{actionLink("Access link & code")}{actionLink("Print paper")}{actionLink("Results")}{actionLink("Register class as candidates")}</>,
  },
];

const COMP_ROWS = [{
  id: "00000000-0000-4000-8000-000000000011", title: "ABACUS · Elimination Round · Grade 5",
  status: "open", created_at: "2026-12-10T10:00:00Z", event_id: "ev1", organization_id: "o1",
  competition_phase_classes: [{ phase_id: "p1", class_id: "c1", classes: { name: "Grade 5" }, competition_event_phases: { id: "p1", title: "Elimination Round", sort: 1, phase_key: "elimination", event_id: "ev1" } }],
  competition_events: { id: "ev1", name: "ABACUS MENTAL MATH COMPETITION", academic_years: { name: "2026/2027" }, competition_event_phases: [] },
  exam_candidates: [{ count: 24 }], exam_attempts: [{ id: "a1", status: "submitted" }],
}] as unknown as CompetitionRow[];

export function UnifiedHarnessClient() {
  const [scope, setScope] = useState<"dashboard" | "admin">("dashboard");
  const [category, setCategory] = useState<"all" | "competitions">("all");
  const isAdmin = scope === "admin";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-evergreen-900/10 bg-white px-3 py-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-ink-soft">Unified harness</span>
        {(["dashboard", "admin"] as const).map((s) => (
          <button key={s} type="button" onClick={() => setScope(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${scope === s ? "bg-[#0b2b1e] text-white" : "bg-white text-ink-soft ring-1 ring-evergreen-950/10"}`}>
            {s === "dashboard" ? "Organisation" : "Super Admin"}
          </button>
        ))}
        <button type="button" onClick={() => setCategory(category === "all" ? "competitions" : "all")}
          className="rounded-lg px-3 py-1.5 text-xs font-semibold bg-white text-ink-soft ring-1 ring-evergreen-950/10">
          {category === "all" ? "Voir competitions" : "Voir liste"}
        </button>
      </div>

      <ModuleCollection
        scope={scope}
        kind="exam"
        rows={isAdmin ? ADMIN_ROWS : ORG_ROWS}
        serverSearch
        filterKey={`harness-${scope}`}
        canDelete
        defaultView="table"
        initialTrash={TRASH}
        filterSlots={
          <ExamBrowserFilters
            counts={COUNTS}
            category={category}
            pageSize={20}
            subjects={SUBJECTS}
            classes={CLASSES}
            organizations={isAdmin ? ORGS : undefined}
            showOrgFilter={isAdmin}
          />
        }
        customRows={category === "competitions" ? <CompetitionBrowser rows={COMP_ROWS} hrefBase={isAdmin ? "/admin/examinations" : "/dashboard/exams"} rowActions={{ [COMP_ROWS[0].id]: <>{actionLink("Manage / candidates / marking →")}</> }} /> : undefined}
        footer={<ExamPagination page={2} pageSize={20} total={1284} pathname={isAdmin ? "/admin/examinations" : "/dashboard/exams"} params={{}} />}
      />
    </div>
  );
}
