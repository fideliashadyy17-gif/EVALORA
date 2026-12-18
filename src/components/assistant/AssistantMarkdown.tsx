"use client";

/**
 * Renders one assistant reply as safe Markdown.
 *
 * The parse happens in `@/lib/ai/markdown` (a typed AST with no raw-HTML
 * node); this file only maps that AST onto fixed React elements, so reply
 * text is either an auto-escaped React child or KaTeX output produced with
 * `trust: false` — the same contract `src/lib/mathRender.ts` documents for
 * the exam surfaces. One product identity: the full workspace, the embedded
 * panel and the SaaS console all render replies through this component.
 */

import { useMemo, type ReactNode } from "react";
import katex from "katex";
import { parseMarkdown, type BlockNode, type InlineNode } from "@/lib/ai/markdown";

function MathSpan({ tex, display }: { tex: string; display: boolean }) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        displayMode: display,
        throwOnError: false,
        trust: false, // blocks \href, \url and friends — no link can be injected
        strict: false,
        maxExpand: 500, // bound macro expansion against crafted TeX
      });
    } catch {
      return "";
    }
  }, [tex, display]);
  if (!html) {
    // KaTeX could not render it: the TeX itself, as plain escaped text.
    return <code className="text-[13px]">{tex}</code>;
  }
  return (
    <span
      className={display ? "block my-1 overflow-x-auto" : "inline"}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

function renderInline(nodes: InlineNode[], key: string): ReactNode[] {
  return nodes.map((node, index) => {
    const k = `${key}-${index}`;
    switch (node.type) {
      case "text":
        return node.text;
      case "strong":
        return <strong key={k}>{renderInline(node.content, k)}</strong>;
      case "em":
        return <em key={k}>{renderInline(node.content, k)}</em>;
      case "code":
        return (
          <code key={k} className="rounded bg-evergreen-100/70 px-1 py-0.5 text-[13px]">
            {node.text}
          </code>
        );
      case "link":
        return (
          <a
            key={k}
            href={node.href}
            target="_blank"
            rel="noreferrer noopener"
            className="text-evergreen-700 underline underline-offset-2"
          >
            {renderInline(node.content, k)}
          </a>
        );
      case "math":
        return <MathSpan key={k} tex={node.tex} display={node.display} />;
    }
  });
}

function renderBlock(node: BlockNode, index: number): ReactNode {
  const key = `b${index}`;
  switch (node.type) {
    case "heading": {
      const Tag = node.level === 1 ? "h3" : node.level === 2 ? "h4" : "h5";
      const size =
        node.level === 1 ? "text-[17px]" : node.level === 2 ? "text-[15px]" : "text-sm";
      return (
        <Tag key={key} className={`${size} font-semibold text-evergreen-950`}>
          {renderInline(node.content, key)}
        </Tag>
      );
    }
    case "paragraph":
      // pre-wrap keeps the line structure plain replies always had.
      return (
        <p key={key} className="whitespace-pre-wrap">
          {renderInline(node.content, key)}
        </p>
      );
    case "codeBlock":
      return (
        <pre
          key={key}
          className="overflow-x-auto rounded-lg bg-evergreen-50 px-3 py-2 text-[13px] leading-snug"
        >
          <code>{node.text}</code>
        </pre>
      );
    case "list": {
      const items = node.items.map((item, itemIndex) => (
        <li key={itemIndex}>{renderInline(item, `${key}-${itemIndex}`)}</li>
      ));
      return node.ordered ? (
        <ol key={key} className="list-decimal space-y-0.5 pl-5">
          {items}
        </ol>
      ) : (
        <ul key={key} className="list-disc space-y-0.5 pl-5">
          {items}
        </ul>
      );
    }
    case "table":
      return (
        <div key={key} className="overflow-x-auto">
          <table className="min-w-[50%] border-collapse text-sm">
            <thead>
              <tr>
                {node.header.map((cell, cellIndex) => (
                  <th
                    key={cellIndex}
                    className="border border-evergreen-200 bg-evergreen-50 px-2 py-1 text-left font-semibold"
                  >
                    {renderInline(cell, `${key}-h${cellIndex}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {node.rows.map((row, rowIndex) => (
                <tr key={rowIndex}>
                  {row.map((cell, cellIndex) => (
                    <td key={cellIndex} className="border border-evergreen-200 px-2 py-1">
                      {renderInline(cell, `${key}-${rowIndex}-${cellIndex}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "quote":
      return (
        <blockquote
          key={key}
          className="whitespace-pre-wrap border-l-2 border-evergreen-300 pl-2 text-evergreen-800"
        >
          {renderInline(node.content, key)}
        </blockquote>
      );
    case "hr":
      return <hr key={key} className="border-evergreen-200" />;
  }
}

export function AssistantMarkdown({ text, className }: { text: string; className?: string }) {
  const blocks = useMemo(() => parseMarkdown(text ?? ""), [text]);
  if (!blocks.length) return null;
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>{blocks.map(renderBlock)}</div>
  );
}
