// Premium IB MYP e-assessment layer — real modules, no stubs.
//   · inline blanks / drop boxes / image zones / connections: key isolation,
//     answer validation, auto and manual scoring
//   · video link validation, clip range, safe player URL, thumbnail preview
//   · lockdown subframe policy (Windows + Android) never opens YouTube
//   · floating tool geometry on phone, tablet and desktop, plus space reservation
// Run: node scripts/test-ib-premium.mjs
import { installTypeScriptLoader } from "./_harness-modules.mjs";
await installTypeScriptLoader();
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const ib = await import("../src/lib/ibInteractive.ts");
const video = await import("../src/lib/videoEmbed.ts");
const { scoreAnswer } = await import("../src/lib/scoring.ts");
const { validateAnswerPayload, answerHasWork, describeAnswerComponents } = await import("../src/lib/responseTools.ts");
const { clampPanelRect, PANEL_BOUNDS } = await import("../src/components/FloatingToolPanel.ts");

let checks = 0;
const check = (name, fn) => { fn(); checks += 1; console.log(`✓ ${name}`); };

const CONFIG = {
  version: 1,
  instructions: "Fill the boxes and place the tiles.",
  criterion: "C",
  autoMark: true,
  backgroundUrl: "/exam-figures/sample.png",
  tokens: [
    { id: "t1", label: "3", kind: "number" },
    { id: "t2", label: "−", kind: "dash" },
    { id: "t3", label: "x²", kind: "symbol" },
    { id: "t4", label: "7", kind: "number" }, // distractor
  ],
  slots: [
    { id: "b1", kind: "blank", label: "Result", width: 8, capacity: 1, answer: "12", accept: ["twelve"] },
    { id: "d1", kind: "drop", label: "First", width: 8, capacity: 1, token: "t1" },
    { id: "d2", kind: "drop", label: "Second", width: 8, capacity: 1, token: "t2" },
  ],
  hotspots: [
    { id: "h1", label: "Acute", shape: "rect", x: 10, y: 10, w: 25, h: 30, answer: "required" },
    { id: "h2", label: "Obtuse", shape: "circle", x: 60, y: 20, w: 25, h: 30 },
  ],
  connections: [
    { id: "c1", left: "A", right: "1", answer: "required" },
    { id: "c2", left: "B", right: "2", answer: "required" },
  ],
  settings: { allowReuse: false, distractors: true, partialCredit: true, showUndo: true, showReset: true },
};

// ── Candidate-safe projection ──────────────────────────────────────────────
check("publicIbInteractive strips every answer field from slots, hotspots and connections", () => {
  const pub = ib.publicIbInteractive(CONFIG);
  const serialised = JSON.stringify(pub);
  assert.ok(!serialised.includes('"answer"') && !serialised.includes('"required"'));
  for (const slot of pub.slots) {
    for (const key of ["answer", "accept", "token", "tokens"]) assert.ok(!(key in slot), `leaked ${key}`);
  }
  for (const h of pub.hotspots) assert.ok(!("answer" in h));
  for (const c of pub.connections) assert.ok(!("answer" in c));
  assert.equal(pub.slots.length, 3);
  assert.equal(pub.tokens.length, 4);
  assert.equal(pub.hotspots.length, 2);
  assert.equal(pub.connections.length, 2);
  assert.equal(pub.backgroundUrl, "/exam-figures/sample.png");
  assert.equal(pub.criterion, "C");
});
check("stored config survives normalisation without losing keys", () => {
  const norm = ib.normaliseIbInteractive(CONFIG);
  assert.equal(norm.slots[0].answer, "12");
  assert.equal(norm.slots[1].token, "t1");
  assert.equal(norm.hotspots[0].answer, "required");
  assert.equal(norm.connections[0].answer, "required");
});
check("image URL accepts only local paths and https", () => {
  assert.equal(ib.safeIbImageUrl("/exam-figures/a.png"), "/exam-figures/a.png");
  assert.equal(ib.safeIbImageUrl("https://example.org/a.png"), "https://example.org/a.png");
  assert.equal(ib.safeIbImageUrl("http://example.org/a.png"), "");
  assert.equal(ib.safeIbImageUrl("//evil.example/a.png"), "");
});
check("inline slot ids are detected inside nested rich documents", () => {
  const doc = { type: "doc", content: [
    { type: "paragraph", content: [{ type: "ibBlank", attrs: { id: "b1" } }, { type: "text", text: "x" }] },
    { type: "table", content: [{ type: "tableRow", content: [{ type: "tableCell", content: [{ type: "ibDrop", attrs: { id: "d1" } }] }] }] },
  ] };
  assert.deepEqual(ib.ibSlotIdsInDoc(doc).sort(), ["b1", "d1"]);
});

// ── Answer validation ──────────────────────────────────────────────────────
const GOOD_IB = {
  blanks: { b1: "12" },
  placements: [{ target: "d1", item: "t1" }, { target: "d2", item: "t2" }],
  hotspots: ["h1"],
  connections: [{ left: "A", right: "1" }, { left: "B", right: "2" }],
};
check("validateAnswerPayload accepts a complete IB answer on objective and written types", () => {
  for (const type of ["single_choice", "assess_parts", "open_ended", "numeric"]) {
    const res = validateAnswerPayload(type, { ib: GOOD_IB });
    assert.equal(res.ok, true, `${type}: ${res.error}`);
    assert.deepEqual(res.answer.ib, GOOD_IB);
  }
});
check("validateAnswerPayload rejects oversized or malformed IB payloads", () => {
  assert.equal(validateAnswerPayload("single_choice", { ib: { blanks: { b1: 42 } } }).ok, false);
  assert.equal(validateAnswerPayload("single_choice", { ib: { placements: [{ target: "d1", item: "../../etc" }] } }).ok, false);
  assert.equal(validateAnswerPayload("single_choice", { ib: { hotspots: Array(50).fill("h1") } }).ok, false);
  assert.equal(validateAnswerPayload("single_choice", { ib: "not-an-object" }).ok, false);
});
check("answerHasWork and describeAnswerComponents recognise IB responses", () => {
  assert.equal(answerHasWork({ ib: GOOD_IB }), true);
  assert.equal(answerHasWork({ ib: {} }), false);
  assert.ok(describeAnswerComponents({ ib: GOOD_IB }).includes("interactive IB response"));
});

// ── Scoring ────────────────────────────────────────────────────────────────
check("scoreIbInteractive awards full marks for a fully correct response", () => {
  const result = ib.scoreIbInteractive(CONFIG, GOOD_IB, 10);
  assert.equal(result.isCorrect, true);
  assert.equal(result.points, 10);
  assert.equal(result.components.length, 5); // 3 slots + 1 hotspot group + 1 connection group
});
check("scoreIbInteractive gives partial credit and ignores distractor penalties", () => {
  const partial = ib.scoreIbInteractive(CONFIG, {
    blanks: { b1: "twelve" },
    placements: [{ target: "d1", item: "t1" }, { target: "d2", item: "t4" }], // t4 is distractor
    hotspots: ["h1", "h2"],
    connections: [{ left: "A", right: "1" }],
  }, 10);
  assert.equal(partial.isCorrect, false);
  assert.ok(partial.points > 0 && partial.points < 10);
  assert.equal(partial.components.find((c) => c.id === "b1").earned, 1);
  assert.equal(partial.components.find((c) => c.id === "hotspots").earned, 0);
});
check("scoreAnswer uses the IB key on any question type", () => {
  const q = { type: "single_choice", points: 6, config: { ib: CONFIG } };
  const opts = [{ id: "o1", label: "A", is_correct: true }];
  // IB key drives marking; base type options are not needed.
  assert.equal(scoreAnswer(q, opts, { option_id: "o1", ib: GOOD_IB }).points, 6);
  assert.equal(scoreAnswer(q, opts, { option_id: "o1", ib: { blanks: { b1: "wrong" } } }).points < 6, true);
});
check("unkeyed interactive layer falls back to manual / base-type marking", () => {
  const unkeyed = { ...CONFIG, autoMark: false };
  assert.equal(ib.scoreIbInteractive(unkeyed, GOOD_IB, 10).isCorrect, null);
  const q = { type: "open_ended", points: 5, config: { ib: unkeyed } };
  assert.equal(scoreAnswer(q, [], { text: "student solution", ib: GOOD_IB }).isCorrect, null);
  const normalChoice = { type: "single_choice", points: 2, config: {} };
  assert.equal(scoreAnswer(normalChoice, [{ id: "o1", label: "A", is_correct: true }], { option_id: "o1" }).points, 2);
});

// ── Video ──────────────────────────────────────────────────────────────────
check("YouTube link validation accepts watch, youtu.be, shorts and nocookie links", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=dQw4w9WgXcQ",
    "https://youtu.be/dQw4w9WgXcQ?t=90&end=150",
    "https://www.youtube.com/shorts/dQw4w9WgXcQ",
    "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ",
  ]) {
    const p = video.parseVideoUrl(url);
    assert.equal(p.ok, true, `${url}: ${p.error}`);
    assert.equal(p.embed.provider, "youtube");
    assert.equal(p.embed.videoId, "dQw4w9WgXcQ");
  }
});
check("clip start and end are reflected in the privacy-enhanced player URL", () => {
  const p = video.parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30&end=90");
  const embed = video.withVideoRange(p.embed, 30, 90);
  assert.equal(embed.start, 30);
  assert.equal(embed.end, 90);
  assert.ok(embed.embedUrl.startsWith("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?"));
  assert.ok(embed.embedUrl.includes("start=30") && embed.embedUrl.includes("end=90"));
  assert.ok(embed.embedUrl.includes("rel=0") && embed.embedUrl.includes("iv_load_policy=3"));
  assert.equal(video.normaliseVideoEmbed(video.videoEmbedNode(embed).attrs).end, 90);
  assert.ok(video.videoThumbnailUrl(embed).includes("dQw4w9WgXcQ"));
  assert.equal(video.formatVideoTime(90), "1:30");
});
check("unsupported, invalid or playlist links are refused with a reason", () => {
  assert.equal(video.parseVideoUrl("https://evil.example/watch?v=dQw4w9WgXcQ").ok, false);
  assert.equal(video.parseVideoUrl("https://www.youtube.com/playlist?list=PL1234").ok, false);
  assert.equal(video.parseVideoUrl("https://www.youtube.com/watch?v=bad").ok, false);
  assert.equal(video.normaliseVideoEmbed({ provider: "youtube", videoId: "bad" }), null);
});

// ── Lockdown policy (single source for Windows + Android) ──────────────────
const policy = require("../lockdown/policy.json");
const desktop = require("../desktop/src/policy.js");
check("top-level lockdown allowlist still excludes every video provider", () => {
  assert.equal(desktop.isPolicyAllowedHost("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ"), false);
  assert.equal(desktop.isPolicyAllowedHost("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), false);
  assert.equal(desktop.isPolicyAllowedHost("https://evalora-edu.online/take-exam/x"), true);
});
check("Windows media frame allowlist admits only canonical player URLs", () => {
  const url = video.parseVideoUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30&end=90").embed.embedUrl;
  assert.equal(desktop.isAllowedMediaFrame(url), true);
  assert.equal(desktop.isAllowedMediaFrame("https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?url=https://evil.example"), false);
  assert.equal(desktop.isAllowedMediaFrame("https://www.youtube.com/embed/dQw4w9WgXcQ"), false);
  assert.equal(desktop.isAllowedMediaFrame("https://evil.example/embed/dQw4w9WgXcQ"), false);
  assert.equal(desktop.isAllowedMediaAsset("https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg"), true);
  assert.equal(desktop.isAllowedMediaAsset("https://rr1---sn.googlevideo.com/videoplayback?x=1"), true);
  assert.equal(desktop.isAllowedMediaAsset("https://evil.example/script.js"), false);
});
check("policy JSON carries the Android media fields with the same hosts", () => {
  assert.deepEqual(policy.window.media_frame_hosts, ["www.youtube-nocookie.com", "player.vimeo.com"]);
  assert.deepEqual(policy.window.media_frame_path_prefixes, ["/embed/", "/video/"]);
  assert.ok(policy.window.media_asset_hosts.includes("i.ytimg.com"));
  assert.ok(policy.window.media_asset_host_suffixes.includes(".googlevideo.com"));
  assert.ok(!policy.window.allowed_hosts.some((h) => h.includes("youtube")));
  // Kotlin parser expects these exact keys; verify every one exists.
  for (const key of ["allowed_hosts", "allowed_host_suffixes", "media_frame_hosts", "media_frame_path_prefixes", "media_asset_hosts", "media_asset_host_suffixes"]) {
    assert.ok(Array.isArray(policy.window[key]), `missing ${key}`);
  }
});

// ── Floating panels and reserved workspace ─────────────────────────────────
check("floating panel clamps inside phone, tablet and desktop viewports", () => {
  for (const vp of [{ w: 390, h: 844 }, { w: 768, h: 1024 }, { w: 1440, h: 900 }]) {
    globalThis.window = { innerWidth: vp.w, innerHeight: vp.h };
    const r = clampPanelRect({ x: 900, y: 900, w: 336, h: 520 });
    assert.ok(r.x >= PANEL_BOUNDS.edge && r.x + r.w <= vp.w - PANEL_BOUNDS.edge + 0.001, `x out of ${vp.w}`);
    assert.ok(r.y >= PANEL_BOUNDS.edge && r.y + r.h <= vp.h - PANEL_BOUNDS.edge + 0.001, `y out of ${vp.h}`);
    assert.ok(r.w >= PANEL_BOUNDS.minW && r.h >= PANEL_BOUNDS.minH);
  }
  delete globalThis.window;
});
check("exam workspace reserves space for open floating tools on desktop and tablet", () => {
  const css = readFileSync("src/app/globals.css", "utf8");
  assert.ok(css.includes(".exam-tools-open .exam-question-card"));
  assert.ok(css.includes("padding-right: min(24rem, 35vw)"));
  assert.ok(css.includes("padding-bottom: min(52vh, 26rem)"));
  const client = readFileSync("src/app/take-exam/[attemptId]/TakeExamClient.tsx", "utf8");
  assert.ok(client.includes("exam-tools-open"));
  assert.ok(client.includes("onVisibilityChange={setCalculatorOpen}"));
  assert.ok(client.includes("onVisibilityChange={setFormulasVisible}"));
});

console.log(`\nPremium IB suite: ${checks} checks passed.`);
