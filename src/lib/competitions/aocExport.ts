import { AOC_COPY } from "@/lib/competitions/aocCopy";
import {
  buildAocMatrix,
  gradeRank,
  listRoundSubmissions,
  subjectRank,
  type AocRound,
  type AocSubmission,
} from "@/lib/competitions/areasOfConcentration";
import { buildXlsx } from "@/lib/xlsx";
import { toCsv } from "@/lib/utils";

/**
 * The organizer's export of one collection, in Excel or CSV.
 *
 * Extracted from the global console's route so both consoles produce a
 * byte-for-byte comparable file. Two copies of this logic would eventually
 * disagree on a column, and the school would receive two "official" exports of
 * the same competition that do not reconcile — so there is one builder, and each
 * console only decides who may call it.
 *
 * Authorization is NOT done here: this module takes an already-authorized round.
 */

const SUBJECT_LABEL = (s: "english_maths" | "french_maths") => AOC_COPY.en.subject.options[s].short;

const STATUS_LABEL: Record<string, string> = {
  draft: "Draft",
  submitted: "Submitted",
  under_review: "Under review",
  changes_requested: "Changes requested",
  approved: "Approved",
};

export function safeExportName(value: string): string {
  return value
    .replace(/[^a-z0-9._-]+/gi, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase();
}

function buildRows(submissions: AocSubmission[]): AocSubmission[] {
  return [...submissions].sort(
    (a, b) =>
      gradeRank(a.classGrade) - gradeRank(b.classGrade) ||
      subjectRank(a.subject) - subjectRank(b.subject) ||
      a.teacherName.localeCompare(b.teacherName),
  );
}

export function aocExportFilename(round: AocRound, format: "csv" | "xlsx"): string {
  const stamp = new Date().toISOString().slice(0, 10);
  return safeExportName(`${round.slug}-${round.academicYearLabel}-${stamp}`) + `.${format}`;
}

export async function buildAocExport(
  round: AocRound,
  format: "csv" | "xlsx",
): Promise<{ body: string | Uint8Array; contentType: string; filename: string }> {
  const submissions = buildRows(await listRoundSubmissions(round.id));
  const filename = aocExportFilename(round, format);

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
    return {
      body: `\ufeff${toCsv(rows)}`, // BOM so Excel reads UTF-8 accents correctly
      contentType: "text/csv; charset=utf-8",
      filename,
    };
  }

  const matrix = buildAocMatrix(submissions);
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

  return {
    body: new Uint8Array(workbook),
    contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    filename,
  };
}

/** Wrap an export in the download headers every console uses. */
export function exportResponse(result: { body: string | Uint8Array; contentType: string; filename: string }): Response {
  // A Uint8Array is not a BodyInit in this TypeScript DOM lib; the underlying
  // ArrayBuffer is, and it copies nothing when the view spans the whole buffer.
  const body: BodyInit =
    typeof result.body === "string"
      ? result.body
      : (result.body.buffer.slice(
          result.body.byteOffset,
          result.body.byteOffset + result.body.byteLength,
        ) as ArrayBuffer);
  return new Response(body, {
    headers: {
      "Content-Type": result.contentType,
      "Content-Disposition": `attachment; filename="${result.filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
