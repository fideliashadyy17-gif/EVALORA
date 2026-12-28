import { docIsEmpty, renderLatex, type RichDoc, type RichNode } from "@/lib/content";
import { normaliseGraphSpec } from "@/lib/graphSpec";
import { normaliseGeometrySpec } from "@/lib/geometrySpec";
import { normaliseStatsSpec } from "@/lib/statsSpec";
import { normaliseDataTableSpec } from "@/lib/dataTableSpec";
import { MathText } from "./MathText";
import { GraphView } from "./graph/GraphView";
import { GeometryView } from "./geometry/GeometryView";
import { StatsView } from "./stats/StatsView";
import { DataTableView } from "./stats/DataTableView";
import { normaliseAssessDiagram } from "@/lib/assessDiagram";
import { VideoEmbedPlayer } from "./VideoEmbedPlayer";
import { MathOpGrid } from "./editor/mathOpNode";
import { AssessDiagram } from "./AssessDiagram";
import { QuestionFigure } from "./QuestionFigure";
import { IbSlotField } from "./IbInteractiveContext";
import { docHasCorruptedMath, renderMathAndFormatting } from "@/lib/mathRender";

/**
 * Renders structured question content (rich document) identically everywhere:
 * admin previews, quiz play, live competitions, examinations, results and
 * explanations. Falls back to the legacy plain-text + $math$ renderer when a
 * question predates structured content or contains corrupted math nodes. Server-component safe.
 */
export function RichContent({
  doc,
  text,
  className,
  figureCaptions = true,
  candidateSafe = false,
}: {
  doc?: RichDoc | null;
  text?: string | null;
  className?: string;
  /** In an examination, external hyperlinks become plain text: the candidate
   *  cannot open YouTube, another site or a new tab from the question body. */
  candidateSafe?: boolean;
  /**
   * Whether a figure's authored `title` is shown as a caption.
   *
   * A caption is authored text that sits next to the figure a candidate is
   * being examined on, and in the competition bank it routinely restates the
   * result ("Seven hundreds, no tens, four ones", "4 x 3 x 2 = 24 cubes").
   * A live assessment therefore renders the figure WITHOUT its caption and
   * keeps the caption for every other surface — admin previews, results and
   * the post-submission review — where it is a teaching aid, not a leak.
   */
  figureCaptions?: boolean;
}) {
  if (doc && !docIsEmpty(doc) && !docHasCorruptedMath(doc)) {
    return <div className={`rich-content ${className ?? ""}`}>{renderNodes(doc.content ?? [], "", figureCaptions, candidateSafe)}</div>;
  }
  return <MathText text={text ?? ""} className={className} />;
}

function renderNodes(nodes: RichNode[], keyPrefix = "", figureCaptions = true, candidateSafe = false): React.ReactNode[] {
  return nodes.map((node, i) => renderNode(node, `${keyPrefix}${i}`, figureCaptions, candidateSafe));
}

function alignStyle(node: RichNode): React.CSSProperties | undefined {
  const align = node.attrs?.textAlign as string | undefined;
  return align ? { textAlign: align as React.CSSProperties["textAlign"] } : undefined;
}

function renderNode(node: RichNode, key: string, figureCaptions = true, candidateSafe = false): React.ReactNode {
  const children = node.content ? renderNodes(node.content, `${key}-`, figureCaptions, candidateSafe) : null;
  switch (node.type) {
    case "text":
      return renderText(node, key, candidateSafe);
    case "ibBlank":
    case "ibDrop":
      return <IbSlotField key={key} attrs={node.attrs ?? {}} />;
    case "paragraph":
      return <p key={key} style={alignStyle(node)}>{children}</p>;
    case "heading": {
      const level = Number(node.attrs?.level ?? 2);
      const style = alignStyle(node);
      if (level <= 1) return <h3 key={key} style={style} className="text-xl">{children}</h3>;
      if (level === 2) return <h4 key={key} style={style} className="text-lg">{children}</h4>;
      return <h5 key={key} style={style} className="text-base">{children}</h5>;
    }
    case "bulletList":
      return <ul key={key}>{children}</ul>;
    case "orderedList":
      return <ol key={key}>{children}</ol>;
    case "listItem":
      return <li key={key}>{children}</li>;
    case "blockquote":
      return <blockquote key={key}>{children}</blockquote>;
    case "codeBlock":
      return <pre key={key}><code>{children}</code></pre>;
    case "horizontalRule":
      return <hr key={key} />;
    case "hardBreak":
      return <br key={key} />;
    case "mathInline":
      return (
        <span
          key={key}
          className="rich-math-inline"
          dangerouslySetInnerHTML={{ __html: renderLatex(String(node.attrs?.latex ?? ""), false) }}
        />
      );
    case "mathBlock":
      return (
        <div
          key={key}
          className="rich-math-block"
          dangerouslySetInnerHTML={{ __html: renderLatex(String(node.attrs?.latex ?? ""), true) }}
        />
      );
    case "graphBlock":
      return <GraphView key={key} spec={normaliseGraphSpec(node.attrs?.spec)} compact />;
    case "geometryBlock":
      return <GeometryView key={key} spec={normaliseGeometrySpec(node.attrs?.spec)} compact />;
    case "statsBlock":
      return <StatsView key={key} spec={normaliseStatsSpec(node.attrs?.spec)} compact />;
    case "dataTableBlock":
      return <DataTableView key={key} spec={normaliseDataTableSpec(node.attrs?.spec)} compact />;
    case "assessDiagramBlock": {
      const spec = normaliseAssessDiagram(node.attrs?.spec);
      return spec ? <AssessDiagram key={key} spec={spec} /> : null;
    }
    // A video inside a question body. Everywhere `RichContent` renders — the
    // candidate paper, an admin preview, a published result — the player is
    // click-to-load, so reading a question never contacts the provider.
    case "videoEmbed":
      return <VideoEmbedPlayer key={key} attrs={node.attrs} className="rich-video" />;
    // A traditional column calculation. Read-only everywhere it is rendered by
    // `RichContent` — the marked paper, an exported copy, a teacher's review —
    // using the same grid the candidate typed into.
    case "mathOp":
      return <MathOpGrid key={key} attrs={node.attrs} />;
    case "image": {
      const src = String(node.attrs?.src ?? "");
      if (!src) return null;
      const width = Number(node.attrs?.width ?? 100);
      const alt = String(node.attrs?.alt ?? "");
      const caption = figureCaptions ? String(node.attrs?.title ?? "") : "";
      // A missing figure must be visible, not silently absent: the shared
      // component reports the failure and names the asset.
      return (
        <QuestionFigure key={key} src={src} alt={alt} caption={caption} width={width} />
      );
    }
    case "table":
      return (
        <div key={key} className="rich-table-wrap">
          <table><tbody>{children}</tbody></table>
        </div>
      );
    case "tableRow":
      return <tr key={key}>{children}</tr>;
    case "tableHeader":
      return <th key={key} colSpan={Number(node.attrs?.colspan ?? 1)} rowSpan={Number(node.attrs?.rowspan ?? 1)}>{children}</th>;
    case "tableCell":
      return <td key={key} colSpan={Number(node.attrs?.colspan ?? 1)} rowSpan={Number(node.attrs?.rowspan ?? 1)}>{children}</td>;
    default:
      return <span key={key}>{children}</span>;
  }
}

function renderText(node: RichNode, key: string, candidateSafe = false): React.ReactNode {
  let html = renderMathAndFormatting(node.text ?? "");
  const marks = node.marks ?? [];
  for (const mark of marks) {
    switch (mark.type) {
      case "bold":
        html = `<strong>${html}</strong>`;
        break;
      case "italic":
        html = `<em>${html}</em>`;
        break;
      case "underline":
        html = `<u>${html}</u>`;
        break;
      case "strike":
        html = `<s>${html}</s>`;
        break;
      case "code":
        html = `<code>${html}</code>`;
        break;
      default:
        break;
    }
  }

  let element: React.ReactNode = <span key={key} dangerouslySetInnerHTML={{ __html: html }} />;

  for (const mark of marks) {
    if (mark.type === "link" && !candidateSafe) {
      const href = String(mark.attrs?.href ?? "");
      if (/^(https?:|mailto:)/.test(href)) {
        element = (
          <a key={key} href={href} target="_blank" rel="noreferrer noopener">
            {element}
          </a>
        );
      }
    } else if (mark.type === "textStyle") {
      const style: React.CSSProperties = {};
      if (mark.attrs?.color) style.color = String(mark.attrs.color);
      if (mark.attrs?.fontFamily) style.fontFamily = String(mark.attrs.fontFamily);
      if (mark.attrs?.fontSize) style.fontSize = String(mark.attrs.fontSize);
      if (Object.keys(style).length) element = <span key={key} style={style}>{element}</span>;
    } else if (mark.type === "highlight") {
      const color = mark.attrs?.color ? String(mark.attrs.color) : undefined;
      element = <mark key={key} style={color ? { backgroundColor: color } : undefined}>{element}</mark>;
    }
  }

  return element;
}
