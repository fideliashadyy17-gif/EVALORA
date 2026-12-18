/**
 * A small, safe Markdown reader for assistant replies.
 *
 * WHY NOT AN HTML PIPELINE: reply text is model-authored and therefore
 * untrusted. Parsing into an AST of typed nodes means the presentation layer
 * can only ever emit React text children (auto-escaped) or the fixed elements
 * below — there is no node type that carries raw HTML, so `<img onerror=…>`
 * or `<script>` in a reply has nowhere to execute. The single HTML sink in
 * the whole pipeline is KaTeX output (trust: false), rendered from the `math`
 * nodes by the presentation component.
 *
 * SCOPE (deliberately small): headings, paragraphs, fenced code, flat lists,
 * pipe tables, blockquotes, horizontal rules, bold, italic, inline code,
 * links with an allowlisted protocol, and $…$ / $$…$$ / \(…\) / \[…\] math.
 * Anything not recognised stays literal text — a wrong parse must degrade to
 * visible characters, never to markup.
 */

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "strong"; content: InlineNode[] }
  | { type: "em"; content: InlineNode[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; content: InlineNode[] }
  | { type: "math"; tex: string; display: boolean };

export type BlockNode =
  | { type: "heading"; level: 1 | 2 | 3; content: InlineNode[] }
  | { type: "paragraph"; content: InlineNode[] }
  | { type: "codeBlock"; lang: string; text: string }
  | { type: "list"; ordered: boolean; items: InlineNode[][] }
  | { type: "table"; header: InlineNode[][]; rows: InlineNode[][][] }
  | { type: "quote"; content: InlineNode[] }
  | { type: "hr" };

/**
 * Only these URL shapes become real links. An allowlist, not a blocklist:
 * `javascript:`, `data:`, `vbscript:` and every other scheme the model could
 * type simply fail to match and stay literal text. Protocol-relative `//host`
 * is rejected too — it inherits whatever scheme the page runs on.
 */
export function safeHref(url: string): string | null {
  if (/^(https?:\/\/|mailto:)/i.test(url)) return url;
  if (/^(\/(?!\/)|#|\.\/|\.\.\/)/.test(url)) return url;
  return null;
}

/* ── Inline ──────────────────────────────────────────────────────────── */

/**
 * Emphasis scanner. Not a regex pass: `**a *b* c**` and `***x***` need the
 * closer to be found before the parser can decide what it is, and CommonMark's
 * flanking rules (no `* 3 *` multiplication read as italic) are what stop
 * ordinary arithmetic from being emphasised. Every failed attempt emits the
 * character literally and keeps scanning, so the worst case is a visible
 * asterisk.
 */
function parseEmphasis(s: string): InlineNode[] {
  const nodes: InlineNode[] = [];
  let i = 0;
  let buf = "";
  const flush = () => {
    if (buf) {
      nodes.push({ type: "text", text: buf });
      buf = "";
    }
  };
  const notSpace = (c: string | undefined): boolean =>
    typeof c === "string" && c.length > 0 && !/\s/.test(c);

  while (i < s.length) {
    // ***bold italic***: match the whole run first.
    if (s[i] === "*" && s[i + 1] === "*" && s[i + 2] === "*" && notSpace(s[i + 3])) {
      const j = s.indexOf("***", i + 3);
      const content = j === -1 ? null : s.slice(i + 3, j);
      if (content && !/\s$/.test(content)) {
        flush();
        nodes.push({ type: "strong", content: [{ type: "em", content: parseEmphasis(content) }] });
        i = j + 3;
        continue;
      }
    }
    // **strong**: prefer the last two stars of a run so `**a *b***` closes
    // where the inner italic ends.
    if (s[i] === "*" && s[i + 1] === "*" && notSpace(s[i + 2])) {
      let j = s.indexOf("**", i + 2);
      while (j !== -1 && s[j + 2] === "*") j += 1;
      const content = j === -1 ? null : s.slice(i + 2, j);
      if (content && !/\s$/.test(content)) {
        flush();
        nodes.push({ type: "strong", content: parseEmphasis(content) });
        i = j + 2;
        continue;
      }
    }
    // *italic*: the closer may not sit inside a star run (`a ** b **c**`).
    if (s[i] === "*" && notSpace(s[i + 1])) {
      let j = s.indexOf("*", i + 1);
      while (j !== -1 && (s[j + 1] === "*" || s[j - 1] === "*")) j = s.indexOf("*", j + 1);
      const content = j === -1 ? null : s.slice(i + 1, j);
      if (content && !/^\s|\s$/.test(content)) {
        flush();
        nodes.push({ type: "em", content: parseEmphasis(content) });
        i = j + 1;
        continue;
      }
    }
    buf += s[i];
    i += 1;
  }
  flush();
  return nodes;
}

const INLINE_RE = new RegExp(
  [
    "(`[^`\\n]+`)", // 1 — inline code (atomic: nothing inside is re-parsed)
    "(\\$\\$[\\s\\S]+?\\$\\$)", // 2 — display math $$…$$
    "(\\\\\\[[\\s\\S]+?\\\\\\])", // 3 — \[…\] display math
    "(\\\\\\([\\s\\S]+?\\\\\\))", // 4 — \(…\) inline math
    "(\\[[^\\]\\n]+\\]\\([^\\s)]+\\))", // 5 — [text](url)
    "(\\$[^$\\n]+?\\$(?!\\d))", // 6 — inline math $…$ (not "$10 and $20")
  ].join("|"),
  "g",
);

/**
 * Parses one line's worth (or one paragraph's worth) of inline content.
 * Atomic spans — code and math — are lifted first so their interiors never
 * reach the emphasis scanner; link TEXT is re-entered through this same
 * function, which is how `[**bold** link](…)` works. A FRESH /g/ regex per
 * call: the scan re-enters itself recursively, and one shared object would
 * have its lastIndex reset under the outer loop — an infinite match cycle
 * that allocates until the heap dies (observed, then fixed).
 */
export function parseInline(raw: string): InlineNode[] {
  const re = new RegExp(INLINE_RE.source, "g");
  const nodes: InlineNode[] = [];
  let last = 0;
  let match: RegExpExecArray | null;
  const pushLiteral = (text: string) => {
    if (text) nodes.push(...parseEmphasis(text));
  };
  while ((match = re.exec(raw)) !== null) {
    if (match.index > last) pushLiteral(raw.slice(last, match.index));
    last = match.index + match[0].length;
    if (match[1]) {
      nodes.push({ type: "code", text: match[1].slice(1, -1) });
    } else if (match[2]) {
      nodes.push({ type: "math", tex: match[2].slice(2, -2), display: true });
    } else if (match[3]) {
      nodes.push({ type: "math", tex: match[3].slice(2, -2), display: true });
    } else if (match[4]) {
      nodes.push({ type: "math", tex: match[4].slice(2, -2), display: false });
    } else if (match[5]) {
      const parts = match[5].match(/^\[([^\]\n]+)\]\(([^\s)]+)\)$/);
      const href = parts ? safeHref(parts[2]) : null;
      if (parts && href) {
        nodes.push({ type: "link", href, content: parseInline(parts[1]) });
      } else {
        // Unsafe protocol: the whole match stays visible text.
        pushLiteral(match[5]);
      }
    } else if (match[6]) {
      nodes.push({ type: "math", tex: match[6].slice(1, -1), display: false });
    }
  }
  if (last < raw.length) pushLiteral(raw.slice(last));
  return nodes;
}

/* ── Blocks ──────────────────────────────────────────────────────────── */

const RE_FENCE = /^```([\w+-]*)\s*$/;
const RE_HEADING = /^(#{1,6})\s+(.*)$/;
const RE_HR = /^\s*(-{3,}|\*{3,}|_{3,})\s*$/;
const RE_QUOTE = /^>\s?/;
const RE_LIST = /^(\s*)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const RE_TABLE_SEP =
  /^\s*\|?\s*:?-{1,}:?\s*(\|\s*:?-{1,}:?\s*)*\|?\s*$/;

function tableCells(line: string): string[] {
  let s = line.trim();
  if (s.startsWith("|")) s = s.slice(1);
  if (s.endsWith("|")) s = s.slice(0, -1);
  return s.split("|").map((c) => c.trim());
}

function startsBlock(line: string): boolean {
  return (
    RE_FENCE.test(line) ||
    RE_HEADING.test(line) ||
    RE_HR.test(line) ||
    RE_QUOTE.test(line) ||
    RE_LIST.test(line) ||
    (line.includes("|") && RE_TABLE_SEP.test(line))
  );
}

/**
 * Parses a whole reply into blocks. Line-based and deliberately forgiving:
 * a line the parser does not understand becomes part of the current
 * paragraph, and a blank line is the only thing that hard-closes one.
 */
export function parseMarkdown(text: string): BlockNode[] {
  const lines = String(text ?? "").replace(/\r\n?/g, "\n").split("\n");
  const blocks: BlockNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
      continue;
    }

    const fence = line.match(RE_FENCE);
    if (fence) {
      const lang = fence[1] ?? "";
      const body: string[] = [];
      i += 1;
      while (i < lines.length && !/^```\s*$/.test(lines[i])) {
        body.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1; // consume the closing fence (or EOF)
      blocks.push({ type: "codeBlock", lang, text: body.join("\n") });
      continue;
    }

    const heading = line.match(RE_HEADING);
    if (heading) {
      const level = Math.min(heading[1].length, 3) as 1 | 2 | 3;
      blocks.push({ type: "heading", level, content: parseInline(heading[2].trim()) });
      i += 1;
      continue;
    }

    if (RE_HR.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    if (RE_QUOTE.test(line)) {
      const body: string[] = [];
      while (i < lines.length && RE_QUOTE.test(lines[i])) {
        body.push(lines[i].replace(RE_QUOTE, ""));
        i += 1;
      }
      blocks.push({ type: "quote", content: parseInline(body.join("\n")) });
      continue;
    }

    const first = line.match(RE_LIST);
    if (first) {
      const ordered = /\d/.test(first[2]);
      const items: string[] = [first[3]];
      i += 1;
      while (i < lines.length) {
        const next = lines[i];
        if (!next.trim()) break; // a blank line closes the list
        const m = next.match(RE_LIST);
        if (m) {
          if (/\d/.test(m[2]) !== ordered) break; // marker type switched
          if (m[1].length === 0) {
            items.push(m[3]); // a fresh item
          } else {
            items[items.length - 1] += ` ${m[3].trim()}`; // indented continuation
          }
          i += 1;
          continue;
        }
        if (/^\s+\S/.test(next)) {
          items[items.length - 1] += ` ${next.trim()}`; // wrapped item text
          i += 1;
          continue;
        }
        break;
      }
      blocks.push({ type: "list", ordered, items: items.map((item) => parseInline(item)) });
      continue;
    }

    // A table needs a header, a separator, and matching column counts —
    // otherwise "a | b" over "---" is a paragraph followed by a rule.
    if (line.includes("|") && i + 1 < lines.length && RE_TABLE_SEP.test(lines[i + 1])) {
      const header = tableCells(line);
      const sep = tableCells(lines[i + 1]);
      if (header.length > 0 && header.length === sep.length) {
        i += 2;
        const rows: string[][] = [];
        while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
          const cells = tableCells(lines[i]);
          if (cells.length !== header.length) break;
          rows.push(cells);
          i += 1;
        }
        blocks.push({
          type: "table",
          header: header.map((cell) => parseInline(cell)),
          rows: rows.map((row) => row.map((cell) => parseInline(cell))),
        });
        continue;
      }
    }

    const paragraph: string[] = [line];
    i += 1;
    while (i < lines.length && lines[i].trim() && !startsBlock(lines[i])) {
      paragraph.push(lines[i]);
      i += 1;
    }
    blocks.push({ type: "paragraph", content: parseInline(paragraph.join("\n")) });
  }

  return blocks;
}
