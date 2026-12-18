/**
 * EVALORA — assistant reply Markdown: structure, safety, and the failure
 * mode that matters (an untrusted reply must never become markup).
 *
 * Deterministic (no model, no network, no browser): compiles the PURE parser
 * `src/lib/ai/markdown.ts` and asserts on its AST. The KaTeX sink and the
 * actual DOM are covered by the browser suite
 * (scripts/screenshot-assistant-ui-v2.mjs), which renders a seeded reply
 * containing every hazard below and asserts the elements do not exist.
 */
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";
import assert from "node:assert";

const file = fileURLToPath(import.meta.url);
const root = path.dirname(path.dirname(file));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-md-"));
writeFileSync(
  path.join(outDir, "tsconfig.json"),
  JSON.stringify(
    {
      extends: path.join(root, "tsconfig.json"),
      compilerOptions: {
        noEmit: false,
        outDir: path.join(outDir, "out"),
        rootDir: path.join(root, "src"),
        module: "commonjs",
        moduleResolution: "node",
        target: "es2022",
        esModuleInterop: true,
        skipLibCheck: true,
        declaration: false,
        sourceMap: false,
        allowImportingTsExtensions: false,
        verbatimModuleSyntax: false,
      },
      include: [path.join(root, "src/lib/ai/markdown.ts")],
    },
    null,
    2,
  ),
);
try {
  execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", path.join(outDir, "tsconfig.json")], {
    stdio: "pipe",
    env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=6144" },
  });
} catch (err) {
  console.error(String(err.stdout ?? err.message));
  throw new Error("markdown.ts must compile cleanly — this file is the type gate for the parser");
}
assert.ok(
  readFileSync(path.join(outDir, "out/lib/ai/markdown.js"), "utf8").length > 0,
  "markdown.js must be emitted",
);

const requireCompiled = createRequire(import.meta.url);
const { parseMarkdown, parseInline, safeHref } = requireCompiled(
  path.join(outDir, "out/lib/ai/markdown.js"),
);

let n = 0;
const ok = (cond, message) => {
  if (!cond) throw new Error(`FAIL: ${message}`);
  n += 1;
  console.log(`  ✓ ${message}`);
};
const eq = (actual, expected, message) => {
  if (actual !== expected) throw new Error(`FAIL: ${message} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  n += 1;
  console.log(`  ✓ ${message}`);
};

/* ── Structure ─────────────────────────────────────────────────────────── */

{
  const blocks = parseMarkdown("## Fractions recap\n\n- **Numerator** — parts taken\n- Denominator — parts in all");
  eq(blocks.length, 2, "heading + list parse as two blocks (blank lines carry nothing)");
  eq(blocks[0].type, "heading", "## becomes a heading");
  eq(blocks[0].level, 2, "level two");
  eq(blocks[1].type, "list", "- items become a list");
  eq(blocks[1].ordered, false, "dash list is unordered");
  eq(blocks[1].items.length, 2, "two items");
  eq(blocks[1].items[0][0].type, "strong", "bold inside the item is an inline node");
}

{
  const [p] = parseMarkdown("One\ntwo");
  eq(p.type, "paragraph", "soft line breaks stay in one paragraph");
  ok(
    JSON.stringify(p.content).includes("\\n"),
    "the newline survives for whitespace-pre-wrap to show",
  );
}

{
  const blocks = parseMarkdown("| Step | Action |\n| --- | --- |\n| 1 | Simplify |");
  eq(blocks[0].type, "table", "header + separator + row parse as a table");
  eq(blocks[0].header.length, 2, "two header cells");
  eq(blocks[0].rows.length, 1, "one body row");
}

{
  const blocks = parseMarkdown("1. first\n2. second");
  eq(blocks[0].type, "list", "numbered lines parse as a list");
  eq(blocks[0].ordered, true, "numbered list is ordered");
}

{
  const blocks = parseMarkdown("```\n**literal** $not-math$\n```");
  eq(blocks[0].type, "codeBlock", "fenced code is one block");
  ok(blocks[0].text.includes("**literal**"), "markdown inside code stays literal");
  ok(blocks[0].text.includes("$not-math$"), "math inside code stays literal");
}

{
  const blocks = parseMarkdown("> quoted line\n> second line");
  eq(blocks[0].type, "quote", "> lines become a quote");
  const [rule] = parseMarkdown("---");
  eq(rule.type, "hr", "--- becomes a rule");
}

{
  const [h] = parseMarkdown("###### deep");
  eq(h.level, 3, "heading levels cap at 3 (chat, not a document)");
}

/* ── Inline ───────────────────────────────────────────────────────────── */

{
  const nodes = parseInline("use **bold** and *it* and `code`");
  const types = nodes.map((x) => x.type).join(",");
  ok(types.includes("strong"), "strong node emitted");
  ok(types.includes("em"), "em node emitted");
  ok(types.includes("code"), "code node emitted");
  const [strong] = nodes.filter((x) => x.type === "strong");
  eq(strong.content[0].text, "bold", "strong carries its text");
}

{
  const nodes = parseInline("2 * 3 * 4 stays arithmetic");
  ok(
    nodes.every((x) => x.type === "text"),
    "spaced asterisks are never italic (multiplication stays literal)",
  );
}

{
  const nodes = parseInline("**a *b* c**");
  eq(nodes[0].type, "strong", "nested emphasis parses");
  ok(
    nodes[0].content.some((x) => x.type === "em"),
    "italic inside bold becomes an em node",
  );
}

{
  const nodes = parseInline("ratio $\\frac{a}{b}$ here");
  const math = nodes.find((x) => x.type === "math");
  ok(Boolean(math), "inline $…$ is a math node");
  eq(math.display, false, "inline math is not display");
  eq(math.tex, "\\frac{a}{b}", "the TeX survives untouched");
  const disp = parseInline("$$E = mc^2$$").find((x) => x.type === "math");
  eq(disp.display, true, "$$…$$ is display math");
}

{
  const nodes = parseInline("The fee is $10 and $20 total.");
  ok(
    nodes.every((x) => x.type === "text"),
    "paired currency amounts are never swallowed as math",
  );
  ok(
    JSON.stringify(nodes).includes("$10"),
    "the dollar amounts remain visible text",
  );
}

/* ── Safety: links ────────────────────────────────────────────────────── */

eq(safeHref("https://example.com/x"), "https://example.com/x", "https allowed");
eq(safeHref("mailto:a@b.c"), "mailto:a@b.c", "mailto allowed");
eq(safeHref("/dashboard/classes"), "/dashboard/classes", "site-relative allowed");
eq(safeHref("javascript:alert(1)"), null, "javascript: rejected");
eq(safeHref("JaVaScRiPt:alert(1)"), null, "mixed-case javascript: rejected");
eq(safeHref("data:text/html,<script>x</script>"), null, "data: rejected");
eq(safeHref("//evil.example"), null, "protocol-relative rejected");

{
  const [link] = parseInline("[open](https://example.com/a)");
  eq(link.type, "link", "https link becomes a link node");
  eq(link.href, "https://example.com/a", "href kept");
  const nodes = parseInline("[click](javascript:alert(1))");
  ok(
    nodes.every((x) => x.type === "text"),
    "a javascript: link stays literal text",
  );
  ok(
    JSON.stringify(nodes).includes("javascript:alert(1)"),
    "and the user can still SEE the url that was refused",
  );
}

/* ── Safety: no HTML ever enters the AST ──────────────────────────────── */

{
  const hazard = '<img src=x onerror=alert(1)> <script>steal()</script> <a href="javascript:x">y</a>';
  const blocks = parseMarkdown(hazard);
  eq(blocks.length, 1, "an HTML-looking reply is one paragraph");
  eq(blocks[0].type, "paragraph", "…of type paragraph");
  const flat = JSON.stringify(blocks);
  ok(!flat.includes('"type":"html"'), "no html node type exists in the output");
  ok(flat.includes("&") || flat.includes("<img"), "the payload is carried as plain text");
  const types = new Set();
  const walk = (ns) => ns.forEach((x) => {
    types.add(x.type);
    if (x.content) walk(x.content);
    if (x.items) x.items.forEach(walk);
  });
  walk(blocks);
  for (const t of types) {
    ok(
      ["text", "strong", "em", "code", "link", "math", "heading", "paragraph", "codeBlock", "list", "table", "quote", "hr"].includes(t),
      `node type "${t}" is on the safe list`,
    );
  }
}

{
  const [link] = parseInline("[**bold** text](https://example.com)");
  eq(link.type, "link", "link text is re-entered through the parser");
  ok(link.content.some((x) => x.type === "strong"), "…so bold inside a link works");
}

console.log(`\n  ${n} markdown parser checks passed.`);
rmSync(outDir, { recursive: true, force: true });
