import { deflateRawSync } from "node:zlib";

/**
 * A small, dependency-free .xlsx writer.
 *
 * The platform's spreadsheet reader (@e965/xlsx) writes workbooks but silently
 * drops frozen panes, which institutional result sheets need so the header row
 * stays visible while a class of 40 scrolls. Rather than depend on a paid
 * writer, this module emits the OOXML package directly and is verified by the
 * test suite (read back with @e965/xlsx, and the sheet XML is checked for the
 * frozen pane, numeric cells and number formats).
 *
 * Guarantees that matter for school analysis:
 *  · numbers are written as <v> numeric cells — never as text;
 *  · percentages use the 0.0"%" format and stay sortable numbers;
 *  · dates use a real date serial with a yyyy-mm-dd format;
 *  · the header row carries an autofilter and is frozen;
 *  · column widths are set from the caller's plan;
 *  · worksheet names are sanitised and unique.
 */

export type XlsxCellStyle =
  | "text"
  | "number"
  | "integer"
  | "percent"
  | "fraction"
  | "date"
  | "bold"
  | "center"
  | "wrap"
  | "title"
  | "subtitle";

/** One chart series (cycle 9, A.4): name plus one value per category. */
export interface XlsxChartSeries {
  name: string;
  values: number[];
}

/** A native chart anchored under a sheet's data (bar/line/pie). */
export interface XlsxChart {
  type: "bar" | "line" | "pie";
  title?: string;
  categories: string[];
  series: XlsxChartSeries[];
}

export interface XlsxColumn {
  header: string;
  /** Excel column width in characters. */
  width?: number;
  style?: XlsxCellStyle;
}

export type XlsxCellValue = string | number | Date | null | undefined;

export interface XlsxSheet {
  name: string;
  title?: string;
  subtitle?: string;
  columns: XlsxColumn[];
  rows: XlsxCellValue[][];
  /** Freeze the header row (default true). */
  freezeHeader?: boolean;
  /** Add an autofilter over the header row (default true). */
  autofilter?: boolean;
  /**
   * Green→red colour scale over every numeric-style column with at least four
   * values (cycle 9 conditional formatting). Opt-in: sheets that do not ask
   * for it are byte-identical to before.
   */
  colorScale?: boolean;
  /** A native chart anchored below the data (cycle 9). */
  chart?: XlsxChart;
}

/* ── XML helpers ─────────────────────────────────────────────────────── */

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;")
    // Control characters are not legal in XML 1.0 and would corrupt the file.
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}

function columnName(index: number): string {
  let name = "";
  let n = index;
  while (n >= 0) {
    name = String.fromCharCode((n % 26) + 65) + name;
    n = Math.floor(n / 26) - 1;
  }
  return name;
}

/** Excel serial date (1900 system). */
export function excelDateSerial(date: Date): number {
  const utc = Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  return utc / 86400000 + 25569;
}

const STYLE_INDEX: Record<XlsxCellStyle, number> = {
  text: 2,
  number: 3,
  integer: 4,
  percent: 5,
  fraction: 12,
  date: 6,
  bold: 7,
  center: 10,
  wrap: 11,
  title: 8,
  subtitle: 9,
};

/** Styles whose cells are real numbers (auto-numeric conversion applies). */
const NUMERIC_STYLES: ReadonlySet<XlsxCellStyle> = new Set(["number", "integer", "percent", "fraction"]);

const COLUMN_STYLE_DEFAULT: XlsxCellStyle = "text";

/** Style indices that carry real numbers (formula cells allowed). */
const NUMERIC_STYLE_INDICES: ReadonlySet<number> = new Set([3, 4, 5, 12]);

function cellXml(ref: string, value: XlsxCellValue, styleIndex: number, cachedFormula?: number | null): string {
  if (value === null || value === undefined || value === "") {
    return `<c r="${ref}" s="${styleIndex}"/>`;
  }
  // A string starting with "=" in a NUMERIC column is a REAL formula (cycle 9,
  // A.4): written as <f> so Excel/Sheets recompute it, with a JS-evaluated
  // cached <v> when the writer could evaluate it (single-range aggregates) so
  // readers see a value even before the first recalculation (fullCalcOnLoad
  // covers the rest). Text columns keep "=…" as literal text — a student's
  // answer "=x+2" must never become a broken formula.
  if (typeof value === "string" && value.length > 1 && value.startsWith("=") && NUMERIC_STYLE_INDICES.has(styleIndex)) {
    const formula = value.slice(1);
    const cached =
      cachedFormula !== null && cachedFormula !== undefined && Number.isFinite(cachedFormula)
        ? `<v>${cachedFormula}</v>`
        : "";
    return `<c r="${ref}" s="${styleIndex}"><f>${escapeXml(formula)}</f>${cached}</c>`;
  }
  if (value instanceof Date) {
    return `<c r="${ref}" s="${styleIndex}"><v>${excelDateSerial(value)}</v></c>`;
  }
  if (typeof value === "number") {
    if (!Number.isFinite(value)) return `<c r="${ref}" s="${styleIndex}"/>`;
    return `<c r="${ref}" s="${styleIndex}"><v>${value}</v></c>`;
  }
  return `<c r="${ref}" s="${styleIndex}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(value)}</t></is></c>`;
}

/* ── Cycle 9: numeric coercion + formula evaluation ─────────────────────── */

/** Column letter → 0-based index ("A" → 0). */
function columnIndex(letter: string): number {
  let n = 0;
  for (const ch of letter.toUpperCase()) n = n * 26 + (ch.charCodeAt(0) - 64);
  return n - 1;
}

/**
 * Coerce a text cell to a real number when the column is numeric-styled.
 * Leading-zero identifiers ("007") and >15-digit strings stay text — a school
 * must never lose a student number to float rounding.
 */
function autoNumeric(value: XlsxCellValue, style: XlsxCellStyle): XlsxCellValue {
  if (typeof value !== "string" || !NUMERIC_STYLES.has(style)) return value;
  const trimmed = value.trim();
  if (!trimmed) return value;
  if (style === "fraction") {
    const frac = /^(-?\d+)\s*\/\s*(\d+)$/.exec(trimmed);
    if (frac) {
      const denominator = Number(frac[2]);
      if (denominator !== 0) return Number(frac[1]) / denominator;
    }
  }
  if (style === "percent") {
    const pct = /^(-?\d+(?:\.\d+)?)\s*%$/.exec(trimmed);
    if (pct) return Number(pct[1]);
  }
  if (/^0\d/.test(trimmed)) return value; // leading-zero identifier
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return value;
}

/** The numeric reading of a cell for formula evaluation (percent aware). */
function numericValue(value: XlsxCellValue): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  const pct = /^(-?\d+(?:\.\d+)?)\s*%$/.exec(trimmed);
  if (pct) return Number(pct[1]);
  const frac = /^(-?\d+)\s*\/\s*(\d+)$/.exec(trimmed);
  if (frac) {
    const denominator = Number(frac[2]);
    return denominator !== 0 ? Number(frac[1]) / denominator : null;
  }
  if (/^-?(0|[1-9]\d{0,14})(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  return null;
}

/**
 * Rebind the model's row numbers to the real sheet. The authoring prompt tells
 * the model that the table's HEADER is row 1; the produced sheet carries the
 * document title and subtitle above it, so every `A1`-style reference shifts
 * by `headerRow - 1` (0 when there are no title rows). Constants and function
 * names are untouched — only `<letters><digits>` references move.
 */
function shiftFormulaRows(formula: string, delta: number): string {
  if (!delta) return formula;
  return formula.replace(/([A-Za-z]{1,3})(\d+)/g, (_m, col: string, row: string) => {
    const shifted = Math.max(1, Number(row) + delta);
    return `${col}${shifted}`;
  });
}

/**
 * Evaluate the aggregates the writer can honestly recompute itself:
 * `SUM|AVERAGE|MEDIAN|MIN|MAX|COUNT|STDEV` over ONE rectangular range (any
 * columns — a row average like `AVERAGE(B2:C2)` counts). Anything else
 * returns null — the cell keeps its <f> without a cached value and Excel
 * computes it on load (fullCalcOnLoad="1").
 */
function cachedFormulaValue(
  formula: string,
  rows: XlsxCellValue[][],
  headerRow: number,
): number | null {
  const match = /^(SUM|AVERAGE|MEDIAN|MIN|MAX|COUNT|STDEV(?:\.S|\.P)?)\(([A-Z]{1,3})(\d+):([A-Z]{1,3})(\d+)\)$/i.exec(
    formula.trim(),
  );
  if (!match) return null;
  const fromRow = Math.min(Number(match[3]), Number(match[5]));
  const toRow = Math.max(Number(match[3]), Number(match[5]));
  const fromCol = Math.min(columnIndex(match[2]), columnIndex(match[4]));
  const toCol = Math.max(columnIndex(match[2]), columnIndex(match[4]));
  const numbers: number[] = [];
  for (let rowNumber = fromRow; rowNumber <= toRow; rowNumber += 1) {
    const dataIndex = rowNumber - headerRow - 1;
    if (dataIndex < 0 || dataIndex >= rows.length) continue;
    for (let col = fromCol; col <= toCol; col += 1) {
      const n = numericValue(rows[dataIndex][col] ?? null);
      if (n !== null) numbers.push(n);
    }
  }
  if (!numbers.length) return null;
  switch (match[1].toUpperCase()) {
    case "SUM":
      return numbers.reduce((a, b) => a + b, 0);
    case "AVERAGE":
      return numbers.reduce((a, b) => a + b, 0) / numbers.length;
    case "MIN":
      return Math.min(...numbers);
    case "MAX":
      return Math.max(...numbers);
    case "COUNT":
      return numbers.length;
    case "MEDIAN": {
      const sorted = [...numbers].sort((a, b) => a - b);
      const mid = sorted.length >> 1;
      return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
    }
    default: {
      if (numbers.length < 2) return null;
      const mean = numbers.reduce((a, b) => a + b, 0) / numbers.length;
      const variance = numbers.reduce((a, b) => a + (b - mean) ** 2, 0) / (numbers.length - 1);
      return Math.sqrt(variance);
    }
  }
}

/* ── Package parts ───────────────────────────────────────────────────── */

const CONTENT_TYPES = (sheetCount: number, chartCount: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
<Default Extension="xml" ContentType="application/xml"/>
<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
${Array.from({ length: sheetCount }, (_, index) => `<Override PartName="/xl/worksheets/sheet${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("\n")}
${Array.from({ length: chartCount }, (_, index) => `<Override PartName="/xl/charts/chart${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawingml.chart+xml"/>
<Override PartName="/xl/drawings/drawing${index + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.drawing+xml"/>`).join("\n")}
</Types>`;

const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

const WORKBOOK_RELS = (sheetCount: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${Array.from({ length: sheetCount }, (_, index) => `<Relationship Id="rId${index + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet${index + 1}.xml"/>`).join("\n")}
<Relationship Id="rId${sheetCount + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="4">
<numFmt numFmtId="164" formatCode="0.00"/>
<numFmt numFmtId="165" formatCode="0.0&quot;%&quot;"/>
<numFmt numFmtId="166" formatCode="yyyy-mm-dd"/>
<numFmt numFmtId="167" formatCode="# ?/?"/>
</numFmts>
<fonts count="5">
<font><sz val="10"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FFFFFFFF"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="14"/><color rgb="FF0A5C36"/><name val="Calibri"/><family val="2"/></font>
<font><i/><sz val="9"/><color rgb="FF55665C"/><name val="Calibri"/><family val="2"/></font>
<font><b/><sz val="10"/><color rgb="FF06351F"/><name val="Calibri"/><family val="2"/></font>
</fonts>
<fills count="4">
<fill><patternFill patternType="none"/></fill>
<fill><patternFill patternType="gray125"/></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FF0A5C36"/><bgColor indexed="64"/></patternFill></fill>
<fill><patternFill patternType="solid"><fgColor rgb="FFF3F7F4"/><bgColor indexed="64"/></patternFill></fill>
</fills>
<borders count="2">
<border><left/><right/><top/><bottom/><diagonal/></border>
<border><left style="thin"><color rgb="FFD5DED8"/></left><right style="thin"><color rgb="FFD5DED8"/></right><top style="thin"><color rgb="FFD5DED8"/></top><bottom style="thin"><color rgb="FFD5DED8"/></bottom><diagonal/></border>
</borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="13">
<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
<xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
<xf numFmtId="166" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf>
<xf numFmtId="0" fontId="4" fillId="0" borderId="1" xfId="0" applyFont="1" applyBorder="1"/>
<xf numFmtId="0" fontId="2" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="3" fillId="0" borderId="0" xfId="0" applyFont="1"/>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top" wrapText="1"/></xf>
<xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf>
<xf numFmtId="167" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="right" vertical="top"/></xf>
</cellXfs>
<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
</styleSheet>`;

/* ── Native chart parts (cycle 9, A.4) ──────────────────────────────────── */

const CHART_NS = 'xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"';
const DRAWING_NS = 'xmlns:xdr="http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing"';
const A_NS = 'xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"';
const R_NS = 'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

/**
 * A real chart part with literal caches (no sheet formulas): Excel, LibreOffice
 * and Sheets all render it, and readers that ignore drawings still see the
 * data grid the chart was built from.
 */
function chartPartXml(chart: XlsxChart): string {
  const categoryPoints = chart.categories
    .map((category, index) => `<c:pt idx="${index}"><c:v>${escapeXml(String(category))}</c:v></c:pt>`)
    .join("");
  const seriesXml = chart.series
    .map((series, index) => {
      const valuePoints = series.values
        .map((value, i) => `<c:pt idx="${i}"><c:v>${Number.isFinite(value) ? value : 0}</c:v></c:pt>`)
        .join("");
      return (
        `<c:ser><c:idx val="${index}"/><c:order val="${index}"/>` +
        `<c:tx><c:v>${escapeXml(series.name)}</c:v></c:tx>` +
        `<c:cat><c:strLit><c:ptCount val="${chart.categories.length}"/>${categoryPoints}</c:strLit></c:cat>` +
        `<c:val><c:numLit><c:ptCount val="${series.values.length}"/>${valuePoints}</c:numLit></c:val></c:ser>`
      );
    })
    .join("");
  const title = chart.title
    ? `<c:title><c:tx><c:rich><a:bodyPr/><a:lstStyle/><a:p><a:pPr><a:defRPr b="1" sz="1100"/></a:pPr>` +
      `<a:r><a:rPr lang="en-US" b="1" sz="1100"/><a:t>${escapeXml(chart.title)}</a:t></a:r></a:p></c:rich></c:tx>` +
      `<c:overlay val="0"/></c:title><c:autoTitleDeleted val="0"/>`
    : `<c:autoTitleDeleted val="1"/>`;
  const axes =
    chart.type === "pie"
      ? ""
      : `<c:catAx><c:axId val="111111111"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>` +
        `<c:axPos val="b"/><c:tickLblPos val="nextTo"/><c:crossAx val="222222222"/><c:crosses val="autoZero"/></c:catAx>` +
        `<c:valAx><c:axId val="222222222"/><c:scaling><c:orientation val="minMax"/></c:scaling><c:delete val="0"/>` +
        `<c:axPos val="l"/><c:majorGridlines/><c:tickLblPos val="nextTo"/><c:crossAx val="111111111"/><c:crosses val="autoZero"/></c:valAx>`;
  const plot =
    chart.type === "pie"
      ? `<c:pieChart><c:varyColors val="1"/>${seriesXml}<c:firstSliceAng val="0"/></c:pieChart>`
      : chart.type === "line"
        ? `<c:lineChart><c:grouping val="standard"/><c:varyColors val="0"/>${seriesXml}<c:marker val="1"/><c:axId val="111111111"/><c:axId val="222222222"/></c:lineChart>`
        : `<c:barChart><c:barDir val="col"/><c:grouping val="clustered"/><c:varyColors val="0"/>${seriesXml}<c:gapWidth val="60"/><c:axId val="111111111"/><c:axId val="222222222"/></c:barChart>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<c:chartSpace ${CHART_NS} ${A_NS} ${R_NS}>
<c:chart>${title}<c:plotArea><c:layout/>${plot}${axes}</c:plotArea><c:plotVisOnly val="1"/><c:dispBlanksAs val="gap"/></c:chart>
</c:chartSpace>`;
}

/** One graphicFrame anchored below the sheet's data rows. */
function drawingPartXml(chartNumber: number, startRow: number): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<xdr:wsDr ${DRAWING_NS} ${A_NS} ${R_NS}>
<xdr:twoCellAnchor>
<xdr:from><xdr:col>0</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:from>
<xdr:to><xdr:col>9</xdr:col><xdr:colOff>0</xdr:colOff><xdr:row>${startRow + 16}</xdr:row><xdr:rowOff>0</xdr:rowOff></xdr:to>
<xdr:graphicFrame macro=""><xdr:nvGraphicFramePr><xdr:cNvPr id="${chartNumber + 1}" name="Chart ${chartNumber}"/><xdr:cNvGraphicFramePr/></xdr:nvGraphicFramePr>
<xdr:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/></xdr:xfrm>
<a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:chart ${CHART_NS} r:id="rId1"/></a:graphicData></a:graphic>
</xdr:graphicFrame><xdr:clientData/></xdr:twoCellAnchor>
</xdr:wsDr>`;
}

const sheetDrawingRels = (chartNumber: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/drawing" Target="../drawings/drawing${chartNumber}.xml"/>
</Relationships>`;

const drawingChartRels = (chartNumber: number) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/chart" Target="../charts/chart${chartNumber}.xml"/>
</Relationships>`;

function sanitizeSheetName(name: string, used: Set<string>): string {
  const base = (name || "Sheet").replace(/[[\]:*?/\\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 31) || "Sheet";
  let candidate = base;
  let counter = 2;
  while (used.has(candidate.toLowerCase())) {
    const suffix = ` (${counter++})`;
    candidate = `${base.slice(0, 31 - suffix.length)}${suffix}`;
  }
  used.add(candidate.toLowerCase());
  return candidate;
}

function sheetXml(sheet: XlsxSheet, chartNumber: number | null): string {
  const columns = sheet.columns;
  const titleRows = sheet.title ? 1 : 0;
  const subtitleRows = sheet.subtitle ? 1 : 0;
  const headerRow = titleRows + subtitleRows + 1;
  const lastColumn = columnName(Math.max(0, columns.length - 1));
  const rowsXml: string[] = [];

  // Pass 1 — coerce numeric text per column style and pre-evaluate the
  // aggregates the writer can honestly recompute, so each emitted cell
  // carries its final value where one is known.
  const prepared: { value: XlsxCellValue; cached: number | null }[][] = sheet.rows.map((row) =>
    columns.map((column, colIndex) => {
      const value = autoNumeric(row[colIndex], column.style ?? COLUMN_STYLE_DEFAULT);
      const numericColumn = NUMERIC_STYLES.has(column.style ?? COLUMN_STYLE_DEFAULT);
      if (numericColumn && typeof value === "string" && value.length > 1 && value.startsWith("=")) {
        // Rebind the model's rows (header = row 1) to this sheet's real rows,
        // then evaluate the REBOUND formula — the emitted <f> is the rebound
        // one too, so Excel recomputes exactly what the cache shows.
        const rebound = shiftFormulaRows(value.slice(1), headerRow - 1);
        return { value: `=${rebound}`, cached: cachedFormulaValue(rebound, sheet.rows, headerRow) };
      }
      return { value, cached: null };
    }),
  );

  if (sheet.title) {
    rowsXml.push(
      `<row r="1">${cellXml("A1", sheet.title, STYLE_INDEX.title)}${columns
        .slice(1)
        .map((_, index) => `<c r="${columnName(index + 1)}1" s="${STYLE_INDEX.title}"/>`)
        .join("")}</row>`,
    );
  }
  if (sheet.subtitle) {
    const row = titleRows + 1;
    rowsXml.push(
      `<row r="${row}">${cellXml(`A${row}`, sheet.subtitle, STYLE_INDEX.subtitle)}${columns
        .slice(1)
        .map((_, index) => `<c r="${columnName(index + 1)}${row}" s="${STYLE_INDEX.subtitle}"/>`)
        .join("")}</row>`,
    );
  }

  rowsXml.push(
    `<row r="${headerRow}">${columns
      .map((column, index) => cellXml(`${columnName(index)}${headerRow}`, column.header, 1))
      .join("")}</row>`,
  );

  prepared.forEach((row, rowIndex) => {
    const rowNumber = headerRow + rowIndex + 1;
    const cells = columns.map((column, colIndex) => {
      const style = STYLE_INDEX[column.style ?? COLUMN_STYLE_DEFAULT];
      return cellXml(`${columnName(colIndex)}${rowNumber}`, row[colIndex].value, style, row[colIndex].cached);
    });
    rowsXml.push(`<row r="${rowNumber}">${cells.join("")}</row>`);
  });

  const lastRow = headerRow + sheet.rows.length;
  const cols = columns
    .map((column, index) => {
      const width = Math.min(Math.max(column.width ?? Math.max(12, column.header.length + 2), 8), 60);
      return `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;
    })
    .join("");

  const merges: string[] = [];
  if (columns.length > 1) {
    if (sheet.title) merges.push("A1:" + `${lastColumn}1`);
    if (sheet.subtitle) merges.push(`A${titleRows + 1}:${lastColumn}${titleRows + 1}`);
  }
  const mergeXml = merges.length
    ? `<mergeCells count="${merges.length}">${merges.map((ref) => `<mergeCell ref="${ref}"/>`).join("")}</mergeCells>`
    : "";

  const pane = sheet.freezeHeader === false
    ? ""
    : `<pane ySplit="${headerRow}" topLeftCell="A${headerRow + 1}" activePane="bottomLeft" state="frozen"/>`;
  const autofilter =
    sheet.autofilter === false || columns.length === 0
      ? ""
      : `<autoFilter ref="A${headerRow}:${lastColumn}${Math.max(headerRow, lastRow)}"/>`;

  // Conditional formatting (cycle 9): opt-in green→red scale over every
  // numeric-style column that actually holds at least four values.
  const conditional: string[] = [];
  if (sheet.colorScale) {
    columns.forEach((column, colIndex) => {
      if (!NUMERIC_STYLES.has(column.style ?? COLUMN_STYLE_DEFAULT)) return;
      let values = 0;
      for (const row of prepared) {
        if (numericValue(row[colIndex]?.value ?? null) !== null) values += 1;
      }
      if (values < 4) return;
      const letter = columnName(colIndex);
      conditional.push(
        `<conditionalFormatting sqref="${letter}${headerRow + 1}:${letter}${lastRow}"><colorScale>` +
          `<cfvo type="min"/><cfvo type="percentile" val="50"/><cfvo type="max"/>` +
          `<color rgb="FFF8696B"/><color rgb="FFFFEB84"/><color rgb="FF63BE7B"/>` +
          `</colorScale></conditionalFormatting>`,
      );
    });
  }
  const conditionalXml = conditional.join("");

  // The chart's drawing anchor sits under the data (cycle 9, A.4).
  const drawingXml = chartNumber
    ? `<drawing r:id="rId1"/>`
    : "";

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr>
<dimension ref="A1:${lastColumn}${Math.max(headerRow, lastRow)}"/>
<sheetViews><sheetView workbookViewId="0">${pane}</sheetView></sheetViews>
<sheetFormatPr defaultRowHeight="15"/>
<cols>${cols}</cols>
<sheetData>${rowsXml.join("")}</sheetData>
${autofilter}
${mergeXml}
${conditionalXml}
<pageMargins left="0.4" right="0.4" top="0.5" bottom="0.5" header="0.3" footer="0.3"/>
<pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>
${drawingXml}
</worksheet>`;
}

const WORKBOOK = (sheetNames: string[]) => `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
<sheets>
${sheetNames.map((name, index) => `<sheet name="${escapeXml(name)}" sheetId="${index + 1}" r:id="rId${index + 1}"/>`).join("\n")}
</sheets>
<calcPr calcId="171027" fullCalcOnLoad="1"/>
</workbook>`;

/* ── ZIP writer (deflate, no external dependency) ────────────────────── */

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer: Buffer): number {
  let crc = 0xffffffff;
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

interface ZipEntry {
  name: string;
  data: Buffer;
}

export function zipFiles(entries: ZipEntry[]): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  const now = new Date();
  const dosTime =
    (now.getHours() << 11) | (now.getMinutes() << 5) | Math.floor(now.getSeconds() / 2);
  const dosDate =
    (((now.getFullYear() - 1980) & 0x7f) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const crc = crc32(entry.data);
    const compressed = deflateRawSync(entry.data, { level: 9 });
    const useDeflate = compressed.length < entry.data.length;
    const payload = useDeflate ? compressed : entry.data;

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(useDeflate ? 8 : 0, 8);
    local.writeUInt16LE(dosTime, 10);
    local.writeUInt16LE(dosDate, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(payload.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, name, payload);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0, 8);
    central.writeUInt16LE(useDeflate ? 8 : 0, 10);
    central.writeUInt16LE(dosTime, 12);
    central.writeUInt16LE(dosDate, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(payload.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, name);

    offset += local.length + name.length + payload.length;
  }

  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralDirectory.length, 12);
  end.writeUInt32LE(offset, 16);
  end.writeUInt16LE(0, 20);

  return Buffer.concat([...localParts, centralDirectory, end]);
}

/** Build an .xlsx workbook from plain sheets. */
export function buildXlsx(sheets: XlsxSheet[]): Buffer {
  if (!sheets.length) throw new Error("A workbook needs at least one worksheet.");
  const used = new Set<string>();
  const names = sheets.map((sheet) => sanitizeSheetName(sheet.name, used));

  // Chart parts are numbered in sheet order; each chart gets its own drawing.
  const chartNumbers = new Map<number, number>();
  let chartCount = 0;
  sheets.forEach((sheet, index) => {
    if (sheet.chart && sheet.chart.series.length && sheet.chart.categories.length) {
      chartCount += 1;
      chartNumbers.set(index, chartCount);
    }
  });

  const entries: ZipEntry[] = [
    { name: "[Content_Types].xml", data: Buffer.from(CONTENT_TYPES(sheets.length, chartCount), "utf8") },
    { name: "_rels/.rels", data: Buffer.from(ROOT_RELS, "utf8") },
    { name: "xl/workbook.xml", data: Buffer.from(WORKBOOK(names), "utf8") },
    { name: "xl/_rels/workbook.xml.rels", data: Buffer.from(WORKBOOK_RELS(sheets.length), "utf8") },
    { name: "xl/styles.xml", data: Buffer.from(STYLES, "utf8") },
    ...sheets.map((sheet, index) => {
      const chartNumber = chartNumbers.get(index) ?? null;
      return {
        name: `xl/worksheets/sheet${index + 1}.xml`,
        data: Buffer.from(sheetXml(sheet, chartNumber), "utf8"),
      };
    }),
  ];

  for (const [sheetIndex, chartNumber] of chartNumbers) {
    const sheet = sheets[sheetIndex];
    const chart = sheet.chart!;
    const titleRows = (sheet.title ? 1 : 0) + (sheet.subtitle ? 1 : 0);
    const startRow = titleRows + 1 + sheet.rows.length; // one row under the data
    entries.push(
      { name: `xl/charts/chart${chartNumber}.xml`, data: Buffer.from(chartPartXml(chart), "utf8") },
      { name: `xl/drawings/drawing${chartNumber}.xml`, data: Buffer.from(drawingPartXml(chartNumber, startRow), "utf8") },
      { name: `xl/worksheets/_rels/sheet${sheetIndex + 1}.xml.rels`, data: Buffer.from(sheetDrawingRels(chartNumber), "utf8") },
      { name: `xl/drawings/_rels/drawing${chartNumber}.xml.rels`, data: Buffer.from(drawingChartRels(chartNumber), "utf8") },
    );
  }

  return zipFiles(entries);
}
