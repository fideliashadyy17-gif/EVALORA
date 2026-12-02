import { requireSuperAdmin } from "@/lib/auth";
import { AOC_COPY } from "@/lib/competitions/aocCopy";
import {
  buildAocMatrix,
  gradeRank,
  listRoundSubmissions,
  loadAocRound,
  subjectRank,
  type AocSubmission,
} from "@/lib/competitions/areasOfConcentration";
import { buildXlsx } from "@/lib/xlsx";
import { createClient } from "@/lib/supabase/server";
import { toCsv } from "@/lib/utils";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Excel / CSV export of every Areas of Concentration contribution.
 *
 * Two sheets, because the two questions the Committee asks are different:
 *   · Matrix   — which of the 26 class+subject seats is covered, and by whom;
 *   · Topics   — one row per topic, in the teacher's own order and wording, so
 *                the next stage can work from a flat, sortable list.
 *
 * Authorization is re-established here even though the console page already
 * checked it: an export URL must not be a way around the console's scope.
 */

const SUBJECT_LABEL = (s: "english_maths" | "french_maths") => AOC_COPY.en.subject.options[s].short;

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under review",
  changes_requested: "Changes requested",
  approved: "Approved",
};

function safeName(value: string): string {
  return value.replace(/[^a-z0-9._-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
}

function buildRows(submissions: AocSubmission[]) {
  return [...submissions].sort(
    (a, b) =>
      gradeRank(a.classGrade) - gradeRank(b.classGrade) ||
      subjectRank(a.subject) - subjectRank(b.subject) ||
      a.teacherName.localeCompare(b.teacherName),
  );
}

export async function GET(request: Request) {
  // An export is an API endpoint: an anonymous caller gets a plain 401 rather
  // than an HTML login redirect (which would be saved as a broken download).
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return new Response("Sign in is required to export Areas of Concentration.", {
      status: 401,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  try {
    await requireSuperAdmin();
  } catch {
    return new Response("Only the Competition Organizing Committee may export this data.", {
      status: 403,
      headers: { "Cache-Control": "private, no-store" },
    });
  }

  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
  const round = await loadAocRound();
  if (!round) return new Response("No Areas of Concentration round exists for this year.", { status: 404 });

  const submissions = buildRows(await listRoundSubmissions(round.id));
  const matrix = buildAocMatrix(submissions);
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = safeName(`oak-abacus-areas-of-concentration-${round.academicYearLabel}-${stamp}`);

  if (format === "csv") {
    const header = [
      "Class",
      "Mathematics subject",
      "Teacher",
      "Institutional email",
      "Status",
      "Revision",
      "Topic #",
      "Chapter or topic",
      "Clarification",
      "General comment",
      "Submitted",
      "Approved",
    ];
    const rows: (string | number)[][] = [header];
    for (const s of submissions) {
      // A contribution with no topics still produces one row: otherwise a
      // started-but-empty seat would silently vanish from the export.
      const topics = s.topics.length ? s.topics : [{ position: 0, title: "", description: null }];
      for (const topic of topics) {
        rows.push([
          s.classGrade,
          SUBJECT_LABEL(s.subject),
          s.teacherName,
          s.teacherEmail ?? "",
          STATUS_LABEL[s.status] ?? s.status,
          s.revision,
          topic.position + 1,
          topic.title,
          topic.description ?? "",
          s.generalComment ?? "",
          s.submittedAt ? s.submittedAt.slice(0, 10) : "",
          s.approvedAt ? s.approvedAt.slice(0, 10) : "",
        ]);
      }
    }
    const csv = `\ufeff${toCsv(rows)}`; // BOM: Excel reads UTF-8 accents correctly
    return new Response(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  /* ── Excel: a matrix sheet and a topics sheet ─────────────────────────── */
  const matrixRows: (string | number)[][] = matrix.seats.map((seat) => {
    const first = seat.submissions[0];
    return [
      seat.grade,
      SUBJECT_LABEL(seat.subject),
      seat.missing ? "Not submitted" : seat.approved ? "Approved" : STATUS_LABEL[first?.status ?? "draft"],
      seat.submissions.length,
      seat.submissions.map((s) => s.teacherName).join("; "),
      seat.submissions.reduce((sum, s) => sum + s.topics.length, 0),
      seat.submissions.some((s) => s.approvedAt) ? (first?.approvedAt ?? "").slice(0, 10) : "",
    ];
  });

  const topicRows: (string | number)[][] = [];
  for (const s of submissions) {
    for (const topic of s.topics) {
      topicRows.push([
        s.classGrade,
        SUBJECT_LABEL(s.subject),
        s.teacherName,
        s.teacherEmail ?? "",
        STATUS_LABEL[s.status] ?? s.status,
        topic.position + 1,
        topic.title,
        topic.description ?? "",
        s.generalComment ?? "",
      ]);
    }
  }

  const workbook = buildXlsx([
    {
      name: "Submission matrix",
      title: `Areas of Concentration — ${round.title} ${round.academicYearLabel}`,
      subtitle: `${round.organizationName} · ${matrix.totals.seatsStarted} of ${matrix.totals.expected} seats started · ${matrix.totals.seatsApproved} approved`,
      columns: [
        { header: "Class", width: 14 },
        { header: "Mathematics subject", width: 26 },
        { header: "Status", width: 20 },
        { header: "Contributions", width: 14 },
        { header: "Teachers", width: 34 },
        { header: "Topics", width: 10 },
        { header: "Approved on", width: 14 },
      ],
      rows: matrixRows,
    },
    {
      name: "Areas of concentration",
      title: `Topics as submitted — ${round.academicYearLabel}`,
      subtitle: "The teacher's own wording and order. Nothing generated or normalised.",
      columns: [
        { header: "Class", width: 14 },
        { header: "Mathematics subject", width: 26 },
        { header: "Teacher", width: 26 },
        { header: "Institutional email", width: 32 },
        { header: "Status", width: 18 },
        { header: "Topic #", width: 9, style: "integer" },
        { header: "Chapter or topic", width: 52, style: "wrap" },
        { header: "Clarification", width: 52, style: "wrap" },
        { header: "General comment", width: 44, style: "wrap" },
      ],
      rows: topicRows,
    },
  ]);

  return new Response(new Uint8Array(workbook), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}
