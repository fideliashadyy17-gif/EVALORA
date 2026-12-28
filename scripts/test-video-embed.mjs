/**
 * Inline video embedding — URL allowlist, malicious input, stored-node safety
 * and the plain-text fallbacks.
 *
 * The security property under test is narrow and absolute: **nothing a teacher
 * pastes is ever used as a URL or as markup**. Only a provider id that matches a
 * strict pattern is kept, and every player URL is rebuilt from that id. So the
 * interesting cases here are the hostile ones — `javascript:`, `data:`, a
 * lookalike host, a credentials-bearing URL, an id with a path traversal in it.
 *
 * Run: node scripts/test-video-embed.mjs
 */
import { execSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";

const outDir = "/tmp/evalora-video-test";
const repo = process.cwd();
const config = {
  compilerOptions: {
    outDir,
    rootDir: resolve(repo, "src"),
    module: "commonjs",
    target: "es2022",
    strict: true,
    esModuleInterop: true,
    skipLibCheck: true,
    moduleResolution: "node",
    allowImportingTsExtensions: true,
    rewriteRelativeImportExtensions: true,
    baseUrl: repo,
    paths: { "@/*": ["src/*"] },
    typeRoots: [resolve(repo, "node_modules/@types")],
    types: ["node"],
  },
  include: [resolve(repo, "src/lib/videoEmbed.ts"), resolve(repo, "src/lib/content.ts")],
};
writeFileSync("/tmp/evalora-video-tsconfig.json", JSON.stringify(config, null, 2));
execSync("npx tsc -p /tmp/evalora-video-tsconfig.json", { stdio: "inherit" });
execSync(`ln -sfn "${resolve(repo, "node_modules")}" ${outDir}/node_modules`, { stdio: "inherit" });

const require = createRequire(import.meta.url);
const {
  normaliseVideoEmbed,
  parseStartOffset,
  parseVideoUrl,
  videoEmbedNode,
  videoEmbedSummary,
} = require(`${outDir}/lib/videoEmbed.js`);
const { docToPlainText } = require(`${outDir}/lib/content.js`);

let passed = 0;
const ok = (name, condition, detail) => {
  if (!condition) throw new Error(`FAIL: ${name}${detail ? `\n  ${detail}` : ""}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};
const eq = (name, actual, expected) => {
  const a = JSON.stringify(actual);
  const b = JSON.stringify(expected);
  if (a !== b) throw new Error(`FAIL: ${name}\n  expected ${b}\n  actual   ${a}`);
  passed += 1;
  console.log(`  ✓ ${name}`);
};

const VIDEO_ID = "dQw4w9WgXcQ";

/* ─── 1. Every YouTube form a teacher actually pastes ─────────────────────── */

console.log("\nYouTube link forms");
const youtubeForms = [
  ["watch page", `https://www.youtube.com/watch?v=${VIDEO_ID}`],
  ["watch page without www", `https://youtube.com/watch?v=${VIDEO_ID}`],
  ["mobile watch page", `https://m.youtube.com/watch?v=${VIDEO_ID}`],
  ["music watch page", `https://music.youtube.com/watch?v=${VIDEO_ID}`],
  ["short link", `https://youtu.be/${VIDEO_ID}`],
  ["short link without scheme", `youtu.be/${VIDEO_ID}`],
  ["embed path", `https://www.youtube.com/embed/${VIDEO_ID}`],
  ["shorts", `https://www.youtube.com/shorts/${VIDEO_ID}`],
  ["live", `https://www.youtube.com/live/${VIDEO_ID}`],
  ["legacy /v/ path", `https://www.youtube.com/v/${VIDEO_ID}`],
  ["extra query parameters", `https://www.youtube.com/watch?v=${VIDEO_ID}&list=PLabc&index=4&feature=share`],
  ["hash fragment", `https://youtu.be/${VIDEO_ID}#t=42`],
  ["trailing slash", `https://www.youtube.com/embed/${VIDEO_ID}/`],
  ["http (upgraded, not rejected)", `http://www.youtube.com/watch?v=${VIDEO_ID}`],
  ["uppercased host", `https://WWW.YOUTUBE.COM/watch?v=${VIDEO_ID}`],
  ["surrounding whitespace", `  https://youtu.be/${VIDEO_ID}  `],
];
for (const [label, url] of youtubeForms) {
  const result = parseVideoUrl(url);
  ok(`${label} is recognised`, result.ok && result.embed.provider === "youtube" && result.embed.videoId === VIDEO_ID,
    result.error);
  ok(`${label} gives a canonical player URL`,
    result.embed.embedUrl === `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1`,
    result.embed.embedUrl);
}
ok("a nocookie link keeps the privacy-enhanced player",
  parseVideoUrl(`https://www.youtube-nocookie.com/embed/${VIDEO_ID}`).embed.embedUrl.startsWith(
    "https://www.youtube-nocookie.com/embed/"));

console.log("\nStart offsets");
eq("t=90 becomes a 90-second start",
  parseVideoUrl(`https://youtu.be/${VIDEO_ID}?t=90`).embed.start, 90);
eq("t=1m30s becomes 90 seconds", parseStartOffset("1m30s"), 90);
eq("t=1h2m3s becomes 3723 seconds", parseStartOffset("1h2m3s"), 3723);
eq("start= is accepted too", parseVideoUrl(`https://www.youtube.com/watch?v=${VIDEO_ID}&start=15`).embed.start, 15);
ok("the offset travels into the player URL",
  parseVideoUrl(`https://youtu.be/${VIDEO_ID}?t=90`).embed.embedUrl.endsWith("&start=90"));
ok("a nonsense offset is ignored, not rejected",
  parseVideoUrl(`https://youtu.be/${VIDEO_ID}?t=nonsense`).embed.start === 0);
eq("an absurd offset is clamped to a day", parseStartOffset("999999999"), 86_400);

/* ─── 2. Vimeo ───────────────────────────────────────────────────────────── */

console.log("\nVimeo");
const vimeoForms = [
  ["canonical", "https://vimeo.com/123456789"],
  ["player path", "https://player.vimeo.com/video/123456789"],
  ["channel path", "https://vimeo.com/channels/staffpicks/123456789"],
  ["without www", "https://www.vimeo.com/123456789"],
];
for (const [label, url] of vimeoForms) {
  const result = parseVideoUrl(url);
  ok(`${label} is recognised`, result.ok && result.embed.provider === "vimeo", result.error);
  eq(`${label} gives the canonical player URL`, result.embed.embedUrl, "https://player.vimeo.com/video/123456789");
}
eq("a Vimeo offset becomes a fragment", parseVideoUrl("https://vimeo.com/123456789?t=45").embed.embedUrl,
  "https://player.vimeo.com/video/123456789#t=45s");

/* ─── 3. Hostile input ───────────────────────────────────────────────────── */

console.log("\nHostile and unusable input");
const refused = [
  ["javascript: URL", "javascript:alert(document.cookie)"],
  ["javascript: in a data position", `javascript:fetch('/api/exam/state')`],
  ["data: URL", "data:text/html,<script>alert(1)</script>"],
  ["vbscript: URL", "vbscript:msgbox(1)"],
  ["file: URL", "file:///etc/passwd"],
  ["a raw iframe", `<iframe src="https://www.youtube.com/embed/${VIDEO_ID}"></iframe>`],
  ["a script tag", `<script>alert(1)</script>`],
  ["an html event handler", `https://youtu.be/${VIDEO_ID}" onload="alert(1)`],
  ["a lookalike host", `https://youtube.com.evil.example/watch?v=${VIDEO_ID}`],
  ["a subdomain lookalike", `https://evilyoutube.com/watch?v=${VIDEO_ID}`],
  ["a hyphenated lookalike", `https://you-tube.com/watch?v=${VIDEO_ID}`],
  ["an unrelated provider", `https://videos.example.org/watch?v=${VIDEO_ID}`],
  ["a credentials-bearing URL", `https://user:pass@youtube.com/watch?v=${VIDEO_ID}`],
  ["an id with a path traversal", `https://www.youtube.com/embed/..%2F..%2Fapi`],
  ["a too-short id", "https://youtu.be/abc"],
  ["a too-long id", `https://youtu.be/${VIDEO_ID}extra`],
  ["an id with markup", `https://youtu.be/<script>`],
  ["an empty string", ""],
  ["whitespace only", "   "],
  ["a very long string", `https://youtu.be/${"a".repeat(3000)}`],
  ["a bare word", "not a link"],
];
for (const [label, input] of refused) {
  const result = parseVideoUrl(input);
  ok(`${label} is refused`, result.ok === false, JSON.stringify(result));
  ok(`${label} says why`, typeof result.error === "string" && result.error.length > 12, result.error);
}
for (const [label, input] of refused.slice(0, 10)) {
  const result = parseVideoUrl(input);
  ok(`${label} produces no player URL`, !result.embed);
}

// These carry rubbish *around* a valid id. Because only the id is kept and the
// player URL is rebuilt, the rubbish cannot reach the page — so they are
// accepted, but the URL must be exactly the canonical one.
console.log("\nRubbish around a valid id is discarded");
for (const [label, url] of [
  ["a trailing path segment", `https://www.youtube.com/embed/${VIDEO_ID}/extra`],
  ["a query injection attempt", `https://www.youtube.com/embed/${VIDEO_ID}?autoplay=1&onload=alert(1)`],
  ["a fragment injection attempt", `https://www.youtube.com/embed/${VIDEO_ID}#"><script>`],
]) {
  const result = parseVideoUrl(url);
  ok(`${label} still parses`, result.ok === true, result.error);
  eq(`${label} yields the canonical player URL only`, result.embed.embedUrl,
    `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1`);
}

console.log("\nUnembeddable pages are explained, not silently broken");
for (const [label, url] of [
  ["a channel page", "https://www.youtube.com/@somechannel"],
  ["a playlist", "https://www.youtube.com/playlist?list=PLabc"],
  ["the YouTube home page", "https://www.youtube.com/"],
  ["a search page", "https://www.youtube.com/results?search_query=algebra"],
  ["a Vimeo user page", "https://vimeo.com/staffpicks"],
]) {
  const result = parseVideoUrl(url);
  ok(`${label} is flagged unembeddable`, result.ok === false && result.unembeddable === true, JSON.stringify(result));
  ok(`${label} is not reported as an unsupported provider`,
    !/not a supported video provider/.test(result.error ?? ""), result.error);
}

/* ─── 4. The stored node is the only thing trusted ───────────────────────── */

console.log("\nStored node validation");
const node = videoEmbedNode(parseVideoUrl(`https://youtu.be/${VIDEO_ID}?t=30`).embed, "Solving quadratics");
eq("the node stores only provider, id, start, end and title",
  Object.keys(node.attrs).sort(), ["end", "provider", "start", "title", "videoId"]);
eq("the node carries no raw URL", /https?:/.test(JSON.stringify(node.attrs)), false);
ok("a stored node re-validates",
  normaliseVideoEmbed(node.attrs)?.embedUrl === `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1&start=30`);
const badAttrs = [
  ["a javascript: videoId", { provider: "youtube", videoId: "javascript:alert(1)" }],
  ["an unknown provider", { provider: "evil", videoId: VIDEO_ID }],
  ["a missing provider", { videoId: VIDEO_ID }],
  ["a null payload", null],
  ["an array", []],
  ["a string payload", "youtube"],
  ["an embed URL in the id field", { provider: "youtube", videoId: `https://evil.example/${VIDEO_ID}` }],
  ["an id with a quote", { provider: "youtube", videoId: `${VIDEO_ID}"` }],
];
for (const [label, attrs] of badAttrs) {
  ok(`${label} is rejected`, normaliseVideoEmbed(attrs) === null, JSON.stringify(attrs));
}
const tampered = { provider: "youtube", videoId: VIDEO_ID, embedUrl: "https://evil.example/x", watchUrl: "javascript:alert(1)" };
const rebuilt = normaliseVideoEmbed(tampered);
ok("a tampered embedUrl is ignored and rebuilt",
  rebuilt.embedUrl === `https://www.youtube-nocookie.com/embed/${VIDEO_ID}?rel=0&modestbranding=1&playsinline=1&iv_load_policy=3&disablekb=1`, rebuilt.embedUrl);
ok("a tampered watchUrl is ignored and rebuilt",
  rebuilt.watchUrl === `https://www.youtube.com/watch?v=${VIDEO_ID}`, rebuilt.watchUrl);
eq("an oversized title is bounded",
  normaliseVideoEmbed({ ...tampered, title: "x".repeat(500) }).title.length, 200);

/* ─── 5. Fallbacks: print, exports and screen readers ────────────────────── */

console.log("\nPlain-text and print fallbacks");
const summary = videoEmbedSummary(normaliseVideoEmbed(node.attrs));
ok("the summary names the title", summary.includes("Solving quadratics"), summary);
ok("the summary carries a watch URL", summary.includes(`https://www.youtube.com/watch?v=${VIDEO_ID}`), summary);
ok("the summary never carries a player URL", !summary.includes("/embed/"), summary);
const text = docToPlainText({ type: "doc", content: [node] });
ok("the document's plain text mentions the video", /Video/.test(text), text);
ok("the plain text names the video", text.includes("Solving quadratics"), text);
ok("the plain text carries no iframe markup", !/iframe|embedUrl/.test(text), text);

/* ─── 6. The component cannot navigate the page ──────────────────────────── */

console.log("\nNo external navigation from the candidate surface");
// Comments are stripped first: the component documents what it deliberately does
// *not* do, and naming `window.open` in a comment is not calling it.
const stripComments = (source) =>
  source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
const playerSource = stripComments(readFileSync(resolve(repo, "src/components/VideoEmbedPlayer.tsx"), "utf8"));
ok("the player has no <a> element", !/<a\s/.test(playerSource));
ok("the player does not call window.open", !/window\.open/.test(playerSource));
ok("the player has no target=_blank", !/target=\{?["']_blank/.test(playerSource));
ok("the iframe carries no allow-popups permission", !/allow=.*popups/.test(playerSource));
ok("the iframe has no referrer leak to the page", /referrerPolicy="strict-origin-when-cross-origin"/.test(playerSource));
ok("the player only renders after a click", /started \?/.test(playerSource) && /onClick=\{\(\) => setStarted\(true\)\}/.test(playerSource));
ok("the player re-validates its own attributes", /normaliseVideoEmbed\(attrs\)/.test(playerSource));
ok("an unusable video shows a message rather than an empty frame", /could not be embedded/.test(playerSource));

console.log("\nThe editor never injects raw markup");
const editorSource = stripComments(readFileSync(resolve(repo, "src/components/editor/RichContentEditor.tsx"), "utf8"));
ok("the editor parses pasted links through the allowlist", /parseVideoUrl\(/.test(editorSource));
ok("the editor reports a parse error instead of inserting", /videoError/.test(editorSource));
const nodeSource = stripComments(readFileSync(resolve(repo, "src/components/editor/videoNodes.tsx"), "utf8"));
ok("the editor node renders from validated attributes", /normaliseVideoEmbed\(/.test(nodeSource));
ok("the editor node stores no HTML string", !/innerHTML/.test(nodeSource));

const printSource = stripComments(readFileSync(resolve(repo, "src/lib/candidatePaperPdf.ts"), "utf8"));
ok("the PDF prints a summary, not a player", /videoEmbedSummary\(/.test(printSource));

console.log(`\n${passed} video-embedding checks passed.`);
