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

import { buildXlsx, type XlsxColumn, type XlsxSheet } from "../../xlsx";
import { chartRows, type DocumentSpec, type DocumentSection } from "./authoring";

const PROSE_WIDTH = 110;

/** One sheet for one section: table grid when it has tables, prose column otherwise. */
function sectionSheet(section: DocumentSection, docTitle: string): XlsxSheet {
  const grid = section.blocks.find((b) => b.kind === "table" || b.kind === "chart");
  const tableRows = grid?.kind === "table" ? grid.rows : grid?.kind === "chart" ? chartRows(grid) : null;

  const columns: XlsxColumn[] = tableRows
    ? tableRows[0].map((header, i) => ({
        header: header || `Column ${i + 1}`,
        width: i === 0 ? 34 : 22,
        style: "text",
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

  return {
    name: section.heading,
    title: section.heading,
    subtitle: docTitle,
    columns,
    rows,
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
