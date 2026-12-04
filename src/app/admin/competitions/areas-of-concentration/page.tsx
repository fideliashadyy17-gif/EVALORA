import { AdminBreadcrumbs } from "@/components/admin/AdminPage";
import { DataTable, StatCard } from "@/components/ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { requireSuperAdmin } from "@/lib/auth";
import { AOC_COPY, AOC_GRADES, AOC_SUBJECTS, type AocStatus } from "@/lib/competitions/aocCopy";
import {
  aocBranding,
  buildAocMatrix,
  listInvites,
  listRoundSubmissions,
  loadAocRound,
  type AocSubmission,
} from "@/lib/competitions/areasOfConcentration";
import { CheckCircle2, ClipboardList, Clock3, FileWarning, Layers, Link2, ListChecks, Plus, Send, XCircle } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { PageTitle } from "@/components/ui";
import { Notice, Section } from "../../ui";
import { setRoundStatus } from "./actions";

export const metadata: Metadata = { title: "Areas of Concentration" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

const COPY = AOC_COPY.en;

const MESSAGES: Record<string, string> = {
  round_open: "The submission window is open. Teacher links now accept submissions.",
  round_closed: "The submission window is closed. Links open read-only.",
  round_archived: "The submission window has been archived.",
};

const ERRORS: Record<string, string> = {
  status: "Unknown round status.",
  missing: "The competition round could not be loaded.",
};

export default async function AreasOfConcentrationConsole({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string; grade?: string; subject?: string; status?: string; teacher?: string; year?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;

  // The Super Admin console passes null: its tables mix tenants, so one
  // school's date format must never be applied to another school's rows.
  const { date: fmtDate } = await requestFormatter(null);

  const round = await loadAocRound();
  if (!round) {
    return (
      <>
        <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Competitions", href: "/admin/competitions" }, { label: "Areas of concentration" }]} />
        <PageTitle eyebrow="Competitions · Academic preparation" title="Areas of Concentration" />
        <div className="mt-6 rounded-xl border border-gold-600/40 bg-gold-50 p-5 text-sm text-ink">
          No Areas of Concentration round exists for the 2026–2027 competition. Apply
          <code className="mx-1 rounded bg-white px-1.5 py-0.5 text-[0.78rem]">supabase/migrations/20261202120000_areas_of_concentration.sql</code>
          and the round row is created with the school&apos;s own classes.
        </div>
      </>
    );
  }

  const [submissions, invites, branding] = await Promise.all([
    listRoundSubmissions(round.id),
    listInvites(round.id),
    aocBranding(round.organizationId),
  ]);

  const matrix = buildAocMatrix(submissions);

  /* ── Filters ──────────────────────────────────────────────────────────── */
  const filtered = submissions.filter((s) => {
    if (sp.grade && s.classGrade !== sp.grade) return false;
    if (sp.subject && s.subject !== sp.subject) return false;
    if (sp.status && s.status !== sp.status) return false;
    if (sp.teacher) {
      const q = sp.teacher.toLowerCase();
      if (
        !s.teacherName.toLowerCase().includes(q) &&
        !(s.teacherEmail ?? "").toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    return true;
  });

  const activeInvites = invites.filter((i) => !i.revokedAt && new Date(i.expiresAt).getTime() > Date.now());

  return (
    <>
      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Competitions", href: "/admin/competitions" }, { label: "Areas of concentration" }]} />
      <PageTitle
        eyebrow={`Competitions · ${COPY.header.portalName}`}
        title="Areas of Concentration"
        subtitle={`${round.organizationName} · ${round.title} · Academic year ${round.academicYearLabel}. Mathematics teachers propose the chapters and topics that will guide the competition questions. English Mathematics and Mathématiques en français are tracked as separate requirements for every class.`}
        action={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/admin/competitions/areas-of-concentration/rounds"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 py-2 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50"
            >
              <ListChecks aria-hidden className="h-4 w-4" /> All rounds
            </Link>
            <Link
              href="/admin/competitions/areas-of-concentration/rounds/new"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-evergreen-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-evergreen-800"
            >
              <Plus aria-hidden className="h-4 w-4" /> Create round
            </Link>
            <Link
              href="/admin/competitions/areas-of-concentration/links"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 py-2 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50"
            >
              <Link2 aria-hidden className="h-4 w-4" /> Submission links
            </Link>
            <Link
              href="/api/admin/competitions/areas-of-concentration/export?format=xlsx"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-evergreen-900/15 bg-white px-3.5 py-2 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50"
            >
              <Layers aria-hidden className="h-4 w-4" /> Export Excel
            </Link>
            <Link
              href="/api/admin/competitions/areas-of-concentration/export?format=csv"
              className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-evergreen-700 px-3.5 py-2 text-sm font-semibold text-white hover:bg-evergreen-800"
            >
              <Layers aria-hidden className="h-4 w-4" /> Export CSV
            </Link>
          </div>
        }
      />

      <Notice ok={sp.ok} e={sp.e} messages={{ ...MESSAGES, ...ERRORS }} />

      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-evergreen-900/10 bg-white px-4 py-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Submission window</span>
        <span className="rounded-full bg-evergreen-50 px-2.5 py-1 text-xs font-bold uppercase tracking-wide text-evergreen-800">
          {round.status}
        </span>
        {round.closesAt && (
          <span className="text-xs text-ink-soft">
            closes {fmtDate(round.closesAt)}
          </span>
        )}
        <span className="text-xs text-ink-soft">
          {activeInvites.length} of {invites.length} links active
        </span>
        <form action={setRoundStatus} className="ml-auto flex gap-2">
          <button
            type="submit"
            name="status"
            value={round.status === "open" ? "closed" : "open"}
            className="inline-flex min-h-9 items-center rounded-lg border border-evergreen-900/15 bg-white px-3 text-xs font-bold text-evergreen-900 hover:bg-evergreen-50"
          >
            {round.status === "open" ? "Close submissions" : "Open submissions"}
          </button>
        </form>
      </div>

      {/* ── Overview ───────────────────────────────────────────────────── */}
      <div className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={<ClipboardList aria-hidden className="h-5 w-5" />} label="Expected seats" value={matrix.totals.expected} hint="13 grades × 2 mathematics subjects" />
        <StatCard icon={<Send aria-hidden className="h-5 w-5" />} label="Seats started" value={matrix.totals.seatsStarted} hint={`${matrix.totals.submissions} contribution(s) received`} />
        <StatCard icon={<CheckCircle2 aria-hidden className="h-5 w-5" />} label="Seats approved" value={matrix.totals.seatsApproved} hint="A seat counts only when that exact grade AND subject is approved" />
        <StatCard icon={<XCircle aria-hidden className="h-5 w-5" />} label="Seats missing" value={matrix.totals.seatsMissing} hint="No teacher has started these seats" />
      </div>

      <div className="mt-3 grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {(
          [
            ["draft", "Drafts", ClipboardList],
            ["submitted", "Submitted", Send],
            ["under_review", "Under review", Clock3],
            ["changes_requested", "Changes requested", FileWarning],
            ["approved", "Approved", CheckCircle2],
            ["missing", "Missing seats", XCircle],
          ] as [AocStatus | "missing", string, typeof ClipboardList][]
        ).map(([key, label, Icon]) => (
          <div key={key} className="rounded-lg border border-evergreen-900/10 bg-white px-3.5 py-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink-soft">
              <Icon aria-hidden className="h-3.5 w-3.5" />
              {label}
            </div>
            <p className="mt-1 font-display text-xl font-semibold text-evergreen-950">{matrix.totals.byStatus[key] ?? 0}</p>
          </div>
        ))}
      </div>

      {/* ── The completeness matrix ────────────────────────────────────── */}
      <Section
        title="Submission matrix — by class and mathematics subject"
        hint="Every class must be counted twice: English Mathematics and Mathématiques en français are separate requirements. A class with only one of the two is not complete."
      >
        <DataTable
          label="Areas of Concentration submission matrix, by class and mathematics subject"
          head={["Class / Grade", ...AOC_SUBJECTS.map((subject) => COPY.subject.options[subject].short)]}
        >
          {AOC_GRADES.map((grade) => (
            <tr key={grade} className="align-top">
              <th scope="row" className="whitespace-nowrap text-left font-display text-sm font-semibold text-evergreen-950">
                {grade}
              </th>
              {AOC_SUBJECTS.map((subject) => {
                const cell = matrix.seats.find((s) => s.grade === grade && s.subject === subject)!;
                const tone = cell.approved
                  ? "approved"
                  : cell.needsTeacher
                    ? "changes_requested"
                    : cell.awaitingReview
                      ? "under_review"
                      : cell.missing
                        ? "missing"
                        : "draft";
                const label = cell.approved
                  ? "Approved"
                  : cell.needsTeacher
                    ? "Changes requested"
                    : cell.awaitingReview
                      ? "Awaiting review"
                      : cell.missing
                        ? "Not submitted"
                        : "Draft";
                return (
                  <td key={subject}>
                    <Link
                      href={`/admin/competitions/areas-of-concentration?grade=${encodeURIComponent(grade)}&subject=${subject}`}
                      className="flex flex-col gap-1 rounded-md py-0.5 hover:underline"
                    >
                      <span className="aoc-status" data-status={tone}>
                        {label}
                      </span>
                      {cell.submissions.length > 0 && (
                        <span className="text-[0.7rem] text-ink-soft">
                          {cell.submissions.length === 1
                            ? cell.submissions[0].teacherName
                            : `${cell.submissions.length} teachers`}
                        </span>
                      )}
                    </Link>
                  </td>
                );
              })}
            </tr>
          ))}
        </DataTable>
      </Section>

      {/* ── Filters ────────────────────────────────────────────────────── */}
      <Section title="Contributions received" hint={`${filtered.length} of ${submissions.length} shown.`}>
        <form method="get" className="mb-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
          <label className="text-xs font-semibold text-ink-soft">
            Class / Grade
            <select name="grade" defaultValue={sp.grade ?? ""} className="mt-1 block w-full rounded-lg border border-evergreen-900/15 bg-white px-2.5 py-2 text-sm text-ink">
              <option value="">All grades</option>
              {AOC_GRADES.map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-soft">
            Mathematics subject
            <select name="subject" defaultValue={sp.subject ?? ""} className="mt-1 block w-full rounded-lg border border-evergreen-900/15 bg-white px-2.5 py-2 text-sm text-ink">
              <option value="">Both subjects</option>
              {AOC_SUBJECTS.map((s) => (
                <option key={s} value={s}>{COPY.subject.options[s].short}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-soft">
            Status
            <select name="status" defaultValue={sp.status ?? ""} className="mt-1 block w-full rounded-lg border border-evergreen-900/15 bg-white px-2.5 py-2 text-sm text-ink">
              <option value="">All statuses</option>
              {(Object.keys(COPY.status).filter((k) => k !== "title" && k !== "descriptions") as AocStatus[]).map((s) => (
                <option key={s} value={s}>{COPY.status[s]}</option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-ink-soft">
            Teacher
            <input
              name="teacher"
              defaultValue={sp.teacher ?? ""}
              placeholder="Name or email"
              className="mt-1 block w-full rounded-lg border border-evergreen-900/15 bg-white px-2.5 py-2 text-sm text-ink"
            />
          </label>
          <div className="flex items-end gap-2">
            <button type="submit" className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg bg-evergreen-700 px-3 text-sm font-semibold text-white hover:bg-evergreen-800">
              Apply
            </button>
            <Link href="/admin/competitions/areas-of-concentration" className="inline-flex min-h-10 items-center rounded-lg border border-evergreen-900/15 bg-white px-3 text-sm font-semibold text-evergreen-950 hover:bg-evergreen-50">
              Reset
            </Link>
          </div>
        </form>

        {filtered.length === 0 ? (
          <p className="rounded-lg border border-dashed border-evergreen-900/20 bg-white px-4 py-8 text-center text-sm text-ink-soft">
            No contribution matches these filters yet.
          </p>
        ) : (
          <DataTable
            label="Areas of Concentration contributions received"
            head={["Teacher", "Class", "Subject", "Topics", "Status", "Revision", "Updated", ""]}
          >
            {filtered.map((s: AocSubmission) => (
              <tr key={s.id} className="align-top">
                <td>
                  <span className="font-medium text-evergreen-950">{s.teacherName}</span>
                  {s.teacherEmail && <span className="block text-xs text-ink-soft">{s.teacherEmail}</span>}
                </td>
                <td>{s.classLabel}</td>
                <td lang={s.subject === "french_maths" ? "fr" : "en"}>{COPY.subject.options[s.subject].short}</td>
                <td className="tabular-nums">{s.topics.length}</td>
                <td>
                  <span className="aoc-status" data-status={s.status}>{COPY.status[s.status]}</span>
                </td>
                <td className="tabular-nums">{s.revision}</td>
                <td className="text-xs text-ink-soft">{fmtDate(s.updatedAt)}</td>
                <td className="text-right">
                  <Link
                    href={`/admin/competitions/areas-of-concentration/${s.id}`}
                    className="inline-flex min-h-8 items-center rounded-lg border border-evergreen-900/15 bg-white px-2.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
                  >
                    Review
                  </Link>
                </td>
              </tr>
            ))}
          </DataTable>
        )}
      </Section>

      <p className="mt-8 text-xs text-ink-soft">
        Branding: the school logo shown on the teacher portal is the one stored on the organization
        ({branding.schoolLogoUrl ?? "no logo configured"}). This console never creates a second branding record.
      </p>
    </>
  );
}

