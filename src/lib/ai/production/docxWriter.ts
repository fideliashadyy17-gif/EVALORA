/**
 * EVALORA AI CORE — DOCX renderer (cycle 2 format, premium upgrade cycle 9).
 *
 * Flows a validated `DocumentSpec` into a real .docx package with the `docx`
 * library: cover page, styled headings, running header, table of contents
 * (when the document has three or more sections, with Word's field update
 * enabled on open), paragraphs, bullet/numbered lists, bordered tables with a
 * branded header row, and a footer with "Page x of y". Headings keep with the
 * next paragraph and table rows never split across pages. The bytes are then
 * re-opened with mammoth (the platform's own DOCX reader) plus the equation
 * text by the validator — a document that cannot be read back is never
 * delivered.
 *
 * Maths (cycle 9, B.1): `$…$` spans become NATIVE OMML equations built from
 * the shared `pdfMath` parser — stacked fractions, radicals with degree,
 * super/subscripts — so Word shows real equations (selectable, editable,
 * re-typeset), not flat strings like "3/4". Prose runs keep `xml:space`
 * preservation, so "Compute $\\frac{3}{4}$" reads with its spaces intact.
 */

import {
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Math as OMath,
  MathComponent,
  MathFraction,
  MathRadical,
  MathRun,
  MathSubScript,
  MathSuperScript,
  PageNumber,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableOfContents,
  TableRow,
  TextRun,
  WidthType,
} from "docx";
import { chartRows, type DocumentSpec } from "./authoring";
import { splitProseMath } from "../../mathProse";
import { parseMathLatex, type MathNode } from "../../pdfMath";

const BRAND = "0A5C36";
const INK = "1A1F25";
const GRAY = "6B7280";
const HAIRLINE = "D5DED8";
const ZEBRA = "F3F7F4";

const soft = (text: string): string =>
  text
    .replace(/\*\*/g, "")
    .replace(/\u00a0|\u202f/g, " ");

interface RenderCtx {
  dateLabel: string;
  byline?: string;
}

interface RunStyle {
  size: number;
  color: string;
  bold?: boolean;
  italics?: boolean;
}

/* ── Native OMML maths (shared pdfMath AST → docx math components) ──────── */

function mathToOmml(nodes: MathNode[]): MathComponent[] {
  const out: MathComponent[] = [];
  for (const node of nodes) {
    if (node.kind === "text") {
      if (node.value) out.push(new MathRun(node.value));
    } else if (node.kind === "frac") {
      out.push(
        new MathFraction({
          numerator: mathToOmml(node.num),
          denominator: mathToOmml(node.den),
          type: "stacked",
        }),
      );
    } else if (node.kind === "sup") {
      if (node.base.length) {
        out.push(new MathSuperScript({ children: mathToOmml(node.base), superScript: mathToOmml(node.exp) }));
      } else {
        out.push(...mathToOmml(node.exp)); // degenerate `^2` with no base: show the exponent, never invent a base
      }
    } else if (node.kind === "sub") {
      if (node.base.length) {
        out.push(new MathSubScript({ children: mathToOmml(node.base), subScript: mathToOmml(node.index) }));
      } else {
        out.push(...mathToOmml(node.index));
      }
    } else if (node.kind === "sqrt") {
      out.push(
        new MathRadical({
          children: mathToOmml(node.body),
          ...(node.index && node.index.length ? { degree: mathToOmml(node.index) } : {}),
        }),
      );
    }
  }
  return out;
}

/**
 * Prose + maths as paragraph children: text runs for prose (spaces kept),
 * native `m:oMath` for every `$…$` span. Falls back to a plain run so an
 * empty paragraph still exists where the caller expects one.
 */
function richChildren(text: string, style: RunStyle): (TextRun | OMath)[] {
  const out: (TextRun | OMath)[] = [];
  for (const seg of splitProseMath(text)) {
    if (seg.kind === "math" || seg.kind === "displayMath") {
      const components = mathToOmml(parseMathLatex(seg.value));
      if (components.length) out.push(new OMath({ children: components }));
    } else {
      const value = soft(seg.value);
      if (value) out.push(new TextRun({ text: value, size: style.size, color: style.color, bold: style.bold, italics: style.italics }));
    }
  }
  if (!out.length) out.push(new TextRun({ text: soft(text) || " ", size: style.size, color: style.color, bold: style.bold, italics: style.italics }));
  return out;
}

function coverParagraphs(spec: DocumentSpec, ctx: RenderCtx): Paragraph[] {
  const children: Paragraph[] = [
    new Paragraph({
      spacing: { before: 1800, after: 200 },
      children: [new TextRun({ text: "EVALORA", bold: true, size: 28, color: BRAND })],
    }),
    new Paragraph({
      spacing: { after: 600 },
      children: [new TextRun({ text: spec.title, bold: true, size: 64, color: INK })],
    }),
  ];
  if (spec.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 400 },
        children: [new TextRun({ text: soft(spec.subtitle), italics: true, size: 32, color: GRAY })],
      }),
    );
  }
  if (ctx.byline) {
    children.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: soft(ctx.byline), size: 24, color: INK })],
      }),
    );
  }
  children.push(
    new Paragraph({
      spacing: { after: 200 },
      children: [new TextRun({ text: ctx.dateLabel, size: 24, color: GRAY })],
    }),
    new Paragraph({
      spacing: { before: 1200 },
      children: [new TextRun({ text: "Produced with EVALORA", size: 20, color: GRAY })],
    }),
  );
  return children;
}

function tableBlock(rows: string[][]): Table {
  const header = rows[0];
  const body = rows.slice(1);
  const cell = (text: string, opts: { header?: boolean; zebra?: boolean }): TableCell =>
    new TableCell({
      shading: opts.header
        ? { fill: BRAND }
        : opts.zebra
          ? { fill: ZEBRA }
          : undefined,
      margins: { top: 60, bottom: 60, left: 100, right: 100 },
      children: [
        new Paragraph({
          children: richChildren(text ?? "", {
            size: 19,
            color: opts.header ? "FFFFFF" : INK,
            bold: Boolean(opts.header),
          }),
        }),
      ],
    });

  const maxCols = Math.max(...rows.map((r) => r.length));
  const pad = (row: string[]): string[] => [
    ...row.map((c) => soft(c ?? "")),
    ...Array.from({ length: Math.max(0, maxCols - row.length) }, () => ""),
  ];

  return new Table({
    width: { size: 100, type: WidthType.PERCENTAGE },
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
      left: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
      right: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
      insideHorizontal: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
      insideVertical: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE },
    },
    rows: [
      new TableRow({
        tableHeader: true,
        cantSplit: true,
        children: pad(header).map((t) => cell(t, { header: true })),
      }),
      ...body.map(
        (row, i) =>
          new TableRow({
            cantSplit: true,
            children: pad(row).map((t) => cell(t, { zebra: i % 2 === 1 })),
          }),
      ),
    ],
  });
}

/**
 * Render a validated spec to DOCX bytes. Pure with respect to the platform:
 * nothing is stored here — the pipeline validates the bytes before saving.
 */
export async function renderDocumentDocx(
  spec: DocumentSpec,
  opts: { byline?: string; dateLabel?: string } = {},
): Promise<{ bytes: Uint8Array; pages: number }> {
  const ctx: RenderCtx = { dateLabel: opts.dateLabel ?? "", byline: opts.byline };
  const withCover = spec.cover !== false;

  const body: (Paragraph | Table | TableOfContents)[] = [];

  if (withCover) {
    body.push(...coverParagraphs(spec, ctx));
    // A page break after the cover: the next paragraph starts page 2.
    body.push(new Paragraph({ children: [], pageBreakBefore: true }));
  } else {
    body.push(
      new Paragraph({
        spacing: { after: 120 },
        children: [new TextRun({ text: spec.title, bold: true, size: 44, color: INK })],
      }),
    );
    if (spec.subtitle) {
      body.push(
        new Paragraph({
          spacing: { after: 240 },
          children: [new TextRun({ text: soft(spec.subtitle), italics: true, size: 26, color: GRAY })],
        }),
      );
    }
  }

  // Table of contents for real documents (≥3 sections). Word fills the field
  // on open (features.updateFields); LibreOffice refreshes on F9.
  if (spec.sections.length >= 3) {
    body.push(
      new Paragraph({
        spacing: { before: 120, after: 120 },
        children: [new TextRun({ text: "Contents", bold: true, size: 26, color: BRAND })],
      }),
      new TableOfContents("Table of contents", { hyperlink: true, headingStyleRange: "1-1" }),
      new Paragraph({ children: [], pageBreakBefore: true }),
    );
  }

  for (const section of spec.sections) {
    body.push(
      new Paragraph({
        heading: HeadingLevel.HEADING_1,
        keepNext: true,
        spacing: { before: 320, after: 160 },
        children: [new TextRun({ text: soft(section.heading), bold: true, size: 30, color: BRAND })],
      }),
    );
    for (const block of section.blocks) {
      if (block.kind === "paragraph") {
        body.push(
          new Paragraph({
            spacing: { after: 160, line: 300 },
            children: richChildren(block.text, { size: 22, color: INK }),
          }),
        );
      } else if (block.kind === "subheading") {
        body.push(
          new Paragraph({
            keepNext: true,
            spacing: { before: 200, after: 100 },
            children: richChildren(block.text, { size: 24, color: INK, bold: true }),
          }),
        );
      } else if (block.kind === "bullets") {
        for (const item of block.items) {
          body.push(
            new Paragraph({
              bullet: { level: 0 },
              spacing: { after: 80 },
              children: richChildren(item, { size: 22, color: INK }),
            }),
          );
        }
      } else if (block.kind === "numbered") {
        for (const item of block.items) {
          body.push(
            new Paragraph({
              numbering: { reference: "evalora-numbered", level: 0 },
              spacing: { after: 80 },
              children: richChildren(item, { size: 22, color: INK }),
            }),
          );
        }
      } else if (block.kind === "table") {
        body.push(tableBlock(block.rows));
        body.push(new Paragraph({ children: [], spacing: { after: 160 } }));
      } else if (block.kind === "chart") {
        // Text formats show the chart's data as its table — the numbers reach
        // the reader even where a native chart cannot exist.
        body.push(tableBlock(chartRows(block)));
        body.push(new Paragraph({ children: [], spacing: { after: 160 } }));
      }
    }
  }

  const doc = new Document({
    creator: "EVALORA",
    title: spec.title,
    description: "Produced with EVALORA document production",
    // Word refreshes the TOC/page fields when the reader opens the file.
    features: { updateFields: true },
    numbering: {
      config: [
        {
          reference: "evalora-numbered",
          levels: [
            {
              level: 0,
              format: "decimal",
              text: "%1.",
              alignment: "left",
              style: { paragraph: { indent: { left: 480, hanging: 300 } } },
            },
          ],
        },
      ],
    },
    sections: [
      {
        properties: { titlePage: true },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE } },
                alignment: "right",
                spacing: { after: 60 },
                children: [
                  new TextRun({ text: `EVALORA  ·  ${spec.title.slice(0, 60)}`, size: 16, color: GRAY }),
                ],
              }),
            ],
          }),
          first: new Header({ children: [] }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                border: { top: { style: BorderStyle.SINGLE, size: 4, color: HAIRLINE } },
                spacing: { before: 80 },
                children: [
                  new TextRun({ text: `${spec.title.slice(0, 70)}    `, size: 16, color: GRAY }),
                  new TextRun({ text: "Page ", size: 16, color: GRAY }),
                  new TextRun({ children: [PageNumber.CURRENT], size: 16, color: GRAY }),
                  new TextRun({ text: " of ", size: 16, color: GRAY }),
                  new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: GRAY }),
                ],
              }),
            ],
          }),
          first: new Footer({ children: [] }),
        },
        children: body,
      },
    ],
  });

  const buffer = await Packer.toBuffer(doc);
  return { bytes: new Uint8Array(buffer), pages: 0 };
}
