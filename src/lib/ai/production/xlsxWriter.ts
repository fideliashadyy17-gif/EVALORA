/**
 * EVALORA AI CORE — XLSX renderer (cycle 2 format).
 *
 * Maps a validated `DocumentSpec` onto the platform's own verified workbook
 * writer (`@/lib/xlsx` — the same dependency-free OOXML package builder the
 * competition exports and MYP reports use): a cover sheet with the document
 * metadata, then one sheet per section. Tables become real grids (header row
 * frozen with an autofilter); prose and lists become rows in the sheet's
 * content column. The bytes are re-opened with @e965/xlsx by the validator —
 * a workbook that cannot be read back is never delivered.
 */

import { buildXlsx, type XlsxCellStyle, type XlsxColumn, type XlsxSheet } from "../../xlsx";
import { chartRows, type DocumentSpec, type DocumentSection } from "./authoring";

const PROSE_WIDTH = 110;

/**
 * Column style from the data itself (cycle 9, A.4): a column that is mostly
 * numbers becomes a real numeric column (auto-coerced, sortable, conditional
 * formatting eligible); percentages, fractions and dates get their own number
 * formats so "3/4" reaches Excel as 0.75 displayed with `# ?/?`.
 */
function inferColumnStyle(values: unknown[]): XlsxCellStyle {
  const nonEmpty = values.filter((v) => v !== null && v !== undefined && String(v).trim() !== "");
  if (nonEmpty.length < 1) return "text";
  let numbers = 0;
  let percents = 0;
  let fractions = 0;
  let dates = 0;
  for (const value of nonEmpty) {
    const text = String(value).trim();
    if (value instanceof Date) {
      dates += 1;
    } else if (/^-?\d+(?:\.\d+)?\s*%$/.test(text)) {
      percents += 1;
    } else if (/^-?\d+\s*\/\s*\d+$/.test(text)) {
      fractions += 1;
    } else if (text.startsWith("=")) {
      numbers += 1; // a formula cell computes a number — treat the column as numeric
    } else if (/^-?(0|[1-9]\d*)(\.\d+)?$/.test(text) && !/^0\d/.test(text) && text.replace(/\D/g, "").length <= 15) {
      numbers += 1;
    }
  }
  const total = nonEmpty.length;
  if (fractions / total >= 0.6) return "fraction";
  if (percents / total >= 0.6) return "percent";
  if (dates / total >= 0.6) return "date";
  if (numbers / total >= 0.6) return "number";
  return "text";
}

/** One sheet for one section: table grid when it has tables, prose column otherwise. */
function sectionSheet(section: DocumentSection, docTitle: string): XlsxSheet {
  const grid = section.blocks.find((b) => b.kind === "table" || b.kind === "chart");
  const tableRows = grid?.kind === "table" ? grid.rows : grid?.kind === "chart" ? chartRows(grid) : null;
  const chartBlock = section.blocks.find((b) => b.kind === "chart");

  const dataRows: (string | number | Date | null)[][] = [];
  for (const block of section.blocks) {
    if (block.kind === "table") {
      for (const row of block.rows.slice(1)) dataRows.push(row.map((c) => c ?? ""));
    } else if (block.kind === "chart") {
      for (const row of chartRows(block).slice(1)) dataRows.push(row.map((c) => c ?? ""));
    }
  }

  const columns: XlsxColumn[] = tableRows
    ? tableRows[0].map((header, i) => ({
        header: header || `Column ${i + 1}`,
        width: i === 0 ? 34 : 22,
        style: i === 0 ? "text" : inferColumnStyle(dataRows.map((row) => row[i])),
      }))
    : [{ header: "Content", width: PROSE_WIDTH, style: "wrap" }];

  const rows: (string | number | Date | null)[][] = [];
  for (const block of section.blocks) {
    if (block.kind === "table") {
      // Header row already became the sheet's header; data rows follow in order.
      for (const row of block.rows.slice(1)) {
        rows.push(columns.map((_, i) => row[i] ?? ""));
      }
    } else if (block.kind === "chart") {
      // The chart's data table — the same grid treatment as a real table.
      for (const row of chartRows(block).slice(1)) {
        rows.push(columns.map((_, i) => row[i] ?? ""));
      }
    } else if (block.kind === "paragraph") {
      rows.push([block.text, ...columns.slice(1).map(() => "")]);
    } else if (block.kind === "subheading") {
      rows.push([block.text, ...columns.slice(1).map(() => "")]);
    } else if (block.kind === "bullets") {
      for (const item of block.items) rows.push([`• ${item}`, ...columns.slice(1).map(() => "")]);
    } else if (block.kind === "numbered") {
      block.items.forEach((item, i) => rows.push([`${i + 1}. ${item}`, ...columns.slice(1).map(() => "")]));
    }
  }
  if (!rows.length) rows.push([""]);

  // Conditional formatting: any real numeric column earns the colour scale.
  const hasNumericColumn = columns.some((c) => c.style && ["number", "integer", "percent", "fraction"].includes(c.style));

  return {
    name: section.heading,
    title: section.heading,
    subtitle: docTitle,
    columns,
    rows,
    ...(hasNumericColumn ? { colorScale: true } : {}),
    ...(chartBlock && chartBlock.kind === "chart"
      ? {
          chart: {
            type: chartBlock.chart,
            ...(chartBlock.title ? { title: chartBlock.title } : {}),
            categories: chartBlock.labels,
            series: chartBlock.series,
          },
        }
      : {}),
  };
}

function coverSheet(spec: DocumentSpec, dateLabel: string, documentType: string): XlsxSheet {
  const rows: (string | number | Date | null)[][] = [["Title", spec.title]];
  if (spec.subtitle) rows.push(["Subtitle", spec.subtitle]);
  rows.push(["Produced", dateLabel]);
  rows.push(["Document type", documentType]);
  rows.push(["Sections", String(spec.sections.length)]);

  return {
    name: spec.title,
    title: spec.title,
    subtitle: spec.subtitle ?? "Produced with EVALORA",
    columns: [
      { header: "Item", width: 22, style: "text" },
      { header: "Details", width: 90, style: "wrap" },
    ],
    rows,
  };
}

/**
 * Render a validated spec to XLSX bytes. Pure with respect to the platform:
 * nothing is stored here — the pipeline validates the bytes before saving.
 */
export function renderDocumentXlsx(
  spec: DocumentSpec,
  opts: { dateLabel?: string; documentType?: string } = {},
): { bytes: Uint8Array; pages: number } {
  const sheets: XlsxSheet[] = [
    coverSheet(spec, opts.dateLabel ?? "", opts.documentType ?? "report"),
    ...spec.sections.map((section) => sectionSheet(section, spec.title)),
  ];
  const buffer = buildXlsx(sheets);
  return { bytes: new Uint8Array(buffer), pages: sheets.length };
}
