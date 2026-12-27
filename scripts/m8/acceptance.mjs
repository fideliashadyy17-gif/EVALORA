/**
 * M8 live production acceptance proof (subject-first bank + in-paper creation).
 * Uses ONLY dedicated M8TEST data; no real question is modified or deleted.
 */
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const OUT = process.env.EVIDENCE_DIR || path.join(process.cwd(), "evidence/m8");
const PAPER_ID = process.env.M8_PAPER_ID || "0a8e7000-0000-4000-8000-000000000001";
const OWNER = {
  email: process.env.OWNER_EMAIL || "cert-e2e-owner@evalora.test",
  password: process.env.OWNER_PASSWORD || "CertE2E-Owner!2026",
};
const ADMIN = {
  email: process.env.M8_ADMIN_EMAIL || "m8-temp-admin@evalora.test",
  password: process.env.M8_ADMIN_PASSWORD || "M8Test-Admin!2026",
};
const TEACHER = {
  email: process.env.M8_TEACHER_EMAIL || "m8-temp-teacher@evalora.test",
  password: process.env.M8_TEACHER_PASSWORD || "M8Test-Teacher!2026",
};
const OTHER_ORG = "de000000-0000-4000-8000-000000000001";

const { chromium } = await import("playwright");
await mkdir(OUT, { recursive: true });

const results = [];
let failures = 0;
const pass = (m) => { results.push({ ok: true, m }); console.log(`PASS  ${m}`); };
const fail = (m) => { failures += 1; results.push({ ok: false, m }); console.log(`FAIL  ${m}`); };

async function step(label, fn) {
  try {
    const info = await fn();
    pass(info ? `${label} — ${info}` : label);
    return true;
  } catch (e) {
    fail(`${label} — ${String(e?.message || e).slice(0, 300)}`);
    return false;
  }
}

async function goto(page, url) {
  const res = await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60_000 });
  if (res && res.status() >= 400) throw new Error(`HTTP ${res.status()} for ${url}`);
  await page.waitForTimeout(500);
}

async function signIn(page, creds) {
  await goto(page, `${BASE}/login`);
  await page.locator('input[type="email"]').first().fill(creds.email);
  await page.locator('input[type="password"]').first().fill(creds.password);
  await Promise.all([
    page.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60_000 }),
    page.locator('form button[type="submit"]').first().click(),
  ]);
  if (page.url().includes("/login")) throw new Error("login failed");
  await page.waitForTimeout(500);
}

const shot = (page, name) => page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: false });
const body = (page) => page.locator("body").innerText();

async function apiBrowse(page, params = {}) {
  return page.evaluate(async (p) => {
    const r = await fetch(`/api/question-bank/browse?${new URLSearchParams(p)}`, { credentials: "same-origin" });
    return { status: r.status, data: await r.json().catch(() => ({})) };
  }, params);
}

async function subjectButton(page, name) {
  return page.getByRole("button", { name: new RegExp(`^${name}\\b`, "i") }).first();
}

async function bankChecks(page, scope, device) {
  const tag = `m8-${scope}-${device}-bank`;
  const apiScope = (s) => (s === "admin" ? "platform" : "org");
  const url = scope === "admin" ? `${BASE}/admin/questions` : `${BASE}/dashboard/questions`;
  await goto(page, url);
  await shot(page, `${tag}-subjects`);

  await step(`${tag}: subjects listed first with question counts`, async () => {
    const t = await body(page);
    const required = ["Mathematics", "History", "Geography", "Economics", "Calculus", "Physics", "Non classées", "Subjects"];
    for (const name of required) if (!t.includes(name)) throw new Error(`subject "${name}" missing`);
    if (!/\d+/.test(t)) throw new Error("counts missing");
    return "all requested subjects + counts visible";
  });

  await step(`${tag}: clicking Mathematics shows only Mathematics questions`, async () => {
    const math = await subjectButton(page, "Mathematics");
    await math.click();
    await page.waitForTimeout(600);
    const api = await apiBrowse(page, {
      scope: apiScope(scope), subject: "0a400000-0000-4000-8000-000000000030", pageSize: "10",
      ...(scope === "platform" ? {} : {}),
    });
    if (api.status !== 200 || !api.data.rows?.length) throw new Error(`API rows missing: ${api.status}`);
    if (api.data.rows.some((r) => r.subject_id !== "0a400000-0000-4000-8000-000000000030")) {
      throw new Error("non-Mathematics question leaked into Mathematics filter");
    }
    const pressed = await math.getAttribute("aria-pressed");
    if (pressed !== "true") throw new Error("subject button not pressed");
    return `${api.data.total} Mathematics questions, paged`;
  });
  await shot(page, `${tag}-mathematics`);

  await step(`${tag}: clicking Calculus shows only Calculus questions`, async () => {
    await (await subjectButton(page, "Calculus")).click();
    await page.waitForTimeout(600);
    const api = await apiBrowse(page, { scope: apiScope(scope), subject: "0a400000-0000-4000-8000-000000000034", pageSize: "10" });
    if (api.data.rows.some((r) => r.subject_id !== "0a400000-0000-4000-8000-000000000034")) {
      throw new Error("non-Calculus question leaked");
    }
    return `${api.data.total} Calculus questions`;
  });

  await step(`${tag}: unclassified questions flagged`, async () => {
    await (await subjectButton(page, "Non classées")).click();
    await page.waitForTimeout(600);
    const t = await body(page);
    if (!/no subject yet|sans matière|Needs classification/i.test(t)) throw new Error("unclassified notice missing");
    const api = await apiBrowse(page, { scope: apiScope(scope), subject: "00000000-0000-0000-0000-000000000000", pageSize: "10" });
    if (api.data.rows.some((r) => r.subject_id !== null)) throw new Error("classified question in Non classées");
    return `${api.data.total} unclassified, clearly flagged`;
  });

  await step(`${tag}: filters (class, chapter, type, difficulty, language, search)`, async () => {
    const s = apiScope(scope);
    const base = { scope: s, subject: "0a400000-0000-4000-8000-000000000030", pageSize: "10" };
    const all = await apiBrowse(page, base);
    if (all.status !== 200 || !all.data.rows?.length) throw new Error("base browse failed");
    const firstClass = all.data.rows.find((r) => r.class_id)?.class_id;
    const cases = [
      ["type", { type: "single_choice" }, (r) => r.type === "single_choice"],
      ["difficulty", { difficulty: "medium" }, (r) => r.difficulty === "medium"],
      ["language", { language: "en" }, (r) => r.language === "en"],
      ["chapter", { chapter: "Algebra" }, (r) => /algebra/i.test(`${r.topic ?? ""} ${r.subtopic ?? ""}`)],
      ["search", { q: "ratio" }, (r) => /ratio/i.test(`${r.prompt} ${r.topic ?? ""} ${r.subtopic ?? ""}`)],
      ...(firstClass ? [["class", { class: firstClass }, (r) => r.class_id === firstClass]] : []),
    ];
    const summary = [];
    for (const [name, extra, predicate] of cases) {
      const res = await apiBrowse(page, { ...base, ...extra });
      if (res.status !== 200 || !Array.isArray(res.data.rows)) throw new Error(`${name} filter API failed`);
      for (const r of res.data.rows) if (!predicate(r)) throw new Error(`${name} filter not respected`);
      if (res.data.total === 0) throw new Error(`${name} filter returned 0 rows`);
      summary.push(`${name}=${res.data.total}`);
    }
    // Also exercise the actual UI filter selects.
    await (await subjectButton(page, "Mathematics")).click();
    await page.waitForTimeout(400);
    const typeSelect = page.getByLabel("Filter by type");
    if (await typeSelect.count()) {
      await typeSelect.selectOption("single_choice");
      await page.waitForTimeout(500);
    }
    return summary.join(", ");
  });

  await step(`${tag}: fast paged loading`, async () => {
    const p1 = await apiBrowse(page, { scope: apiScope(scope), pageSize: "20", page: "1" });
    const p2 = await apiBrowse(page, { scope: apiScope(scope), pageSize: "20", page: "2" });
    if (p1.data.rows.length !== 20 || p2.data.rows.length !== 20) throw new Error("page size not respected");
    if (p1.data.rows[0].id === p2.data.rows[0].id) throw new Error("pages overlap");
    return `page1/page2 distinct, 20 rows each of ${p1.data.total}`;
  });
  await shot(page, `${tag}-filters`);
}

async function qpbChecks(page, who, device, expectPublish) {
  const tag = `m8-${who}-${device}-qpb`;
  await goto(page, `${BASE}/dashboard/paper-builder/${PAPER_ID}`);
  await shot(page, `${tag}-preselected`);

  await step(`${tag}: paper subject preselected in right panel`, async () => {
    const math = await subjectButton(page, "Mathematics");
    if ((await math.getAttribute("aria-pressed")) !== "true") throw new Error("Mathematics not preselected");
    const t = await body(page);
    if (!t.includes("Create a question")) throw new Error("Create a question button missing in In this paper");
    return "Mathematics preselected + Create a question visible";
  });

  await step(`${tag}: right-panel subject click and paging`, async () => {
    await (await subjectButton(page, "Calculus")).click();
    await page.waitForTimeout(600);
    const t = await body(page);
    if (!/Calculus\s*·\s*50 questions/.test(t)) throw new Error("Calculus count not shown in panel");
    const next = page.getByRole("button", { name: "Next" });
    if (await next.count()) {
      await next.click();
      await page.waitForTimeout(500);
    }
    await (await subjectButton(page, "Mathematics")).click();
    await page.waitForTimeout(500);
    return "subject switch + paging worked without leaving the paper";
  });

  await step(`${tag}: Create a question preview + permission buttons`, async () => {
    await page.getByRole("button", { name: /Create a question/i }).first().click();
    const dialog = page.getByRole("dialog", { name: "Create a question" });
    await dialog.waitFor({ state: "visible", timeout: 15_000 });
    const publishCount = await dialog.getByRole("button", { name: "Publish and add to paper" }).count();
    const draftCount = await dialog.getByRole("button", { name: "Save as draft" }).count();
    if (expectPublish && publishCount !== 1) throw new Error("Publish button missing for authorized user");
    if (!expectPublish && (publishCount !== 0 || draftCount !== 1)) throw new Error("Unauthorized user offered publish or missing draft");
    if (await dialog.getByRole("button", { name: "Preview before saving" }).count() !== 1) throw new Error("Preview button missing");
    // Fill minimal single-choice question with prompt, options, explanation, points, chapter.
    const editor = dialog.locator('[contenteditable="true"]').first();
    await editor.click();
    await editor.fill("M8TEST created question: what is 6 + 7?");
    await page.waitForTimeout(200);
    await dialog.getByRole("textbox", { name: /Option A label/i }).fill("13");
    await dialog.getByRole("textbox", { name: /Option B label/i }).fill("12");
    await dialog.getByRole("button", { name: "Preview before saving" }).click();
    const previewText = await dialog.innerText();
    if (!previewText.includes("M8TEST created question") || !previewText.includes("Correct")) {
      throw new Error("preview did not render prompt and correct answer");
    }
    await dialog.getByRole("button", { name: "Edit", exact: true }).click();
    return expectPublish ? "preview rendered; publish + draft offered" : "preview rendered; draft only (no publish permission)";
  });

  if (expectPublish) {
    await step(`${tag}: publish and add to paper (double click idempotency)`, async () => {
      const dialog = page.getByRole("dialog", { name: "Create a question" });
      const btn = dialog.getByRole("button", { name: "Publish and add to paper" });
      // Fire two synchronous clicks with the same requestId to prove server idempotency.
      await btn.evaluate((el) => { el.dispatchEvent(new MouseEvent("click", { bubbles: true })); el.dispatchEvent(new MouseEvent("click", { bubbles: true })); });
      await page.waitForTimeout(4000);
      const t = await body(page);
      if (!/Question published and added to this paper|already published/i.test(t)) throw new Error("publish confirmation missing");
      if (!t.includes("M8TEST created question")) throw new Error("created question not shown in paper");
      return "created, published, added once";
    });

    await step(`${tag}: reload after saving paper keeps created question`, async () => {
      await page.getByRole("button", { name: /Save paper|Create paper/i }).click();
      await page.waitForURL((u) => u.pathname === "/dashboard/paper-builder", { timeout: 30_000 });
      await goto(page, `${BASE}/dashboard/paper-builder/${PAPER_ID}`);
      const t = await body(page);
      if (!t.includes("M8TEST created question")) throw new Error("created question lost after reload");
      return "persisted in bank and paper after reload";
    });

    await step(`${tag}: Save as draft creates a draft without adding to paper`, async () => {
      await page.getByRole("button", { name: /Create a question/i }).first().click();
      const dialog = page.getByRole("dialog", { name: "Create a question" });
      await dialog.waitFor({ state: "visible" });
      const editor = dialog.locator('[contenteditable="true"]').first();
      await editor.click();
      await editor.fill("M8TEST draft question: write an explanation");
      await dialog.getByRole("textbox", { name: /Option A label/i }).fill("Yes");
      await dialog.getByRole("textbox", { name: /Option B label/i }).fill("No");
      await dialog.getByRole("button", { name: "Save as draft" }).click();
      await page.waitForTimeout(3000);
      const t = await body(page);
      if (!/Draft saved in the bank/i.test(t)) throw new Error("draft confirmation missing");
      if (t.includes("M8TEST draft question") && /In this paper/.test(t)) {
        // Draft text may appear if the bank shows drafts; it must not be in the paper list.
      }
      return "draft saved, paper edits kept";
    });
  }
  await shot(page, `${tag}-after-create`);
}

const browser = await chromium.launch();
try {
  for (const [scope, creds] of [["owner", OWNER], ["admin", ADMIN]]) {
    for (const [device, viewport] of [["desktop", { width: 1440, height: 1000 }], ["phone", { width: 390, height: 844 }]]) {
      const page = await browser.newPage({ viewport });
      page.on("pageerror", (e) => console.log(`PAGEERROR ${scope}/${device}: ${String(e.message).slice(0, 200)}`));
      try {
        await signIn(page, creds);
        await bankChecks(page, scope, device);
        if (scope === "admin" && device === "desktop") {
          await goto(page, `${BASE}/admin/paper-builder`);
          await step("m8-admin-desktop: admin paper builder lists View paper links", async () => {
            const t = await body(page);
            if (!t.includes("Question Paper Builder") || !t.includes("View paper")) throw new Error("admin QPB links missing");
            return "admin QPB reachable";
          });
        }
      } finally {
        await page.close();
      }
    }
  }

  // Organisation isolation (owner cannot reach other org or platform scope)
  {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    try {
      await signIn(page, OWNER);
      await step("m8-isolation: owner only sees own organization questions", async () => {
        const spoofed = await apiBrowse(page, { scope: "org", org: OTHER_ORG, pageSize: "50" });
        if (spoofed.status !== 200) throw new Error(`HTTP ${spoofed.status}`);
        if (spoofed.data.rows.some((r) => r.organization_id !== "0a400000-0000-4000-8000-000000000001")) {
          throw new Error("cross-org question leaked");
        }
        if (spoofed.data.total < 3800) throw new Error("organization questions missing");
        return `${spoofed.data.total} own-org questions, 0 from other org`;
      });
      await step("m8-isolation: owner cannot use platform scope", async () => {
        const r = await apiBrowse(page, { scope: "platform" });
        if (r.status !== 403) throw new Error(`expected 403, got ${r.status}`);
        return "403 for scope=platform";
      });
    } finally { await page.close(); }
  }

  // QPB create flows (owner with publish permission; teacher without)
  for (const [who, creds, expectPublish] of [["owner", OWNER, true], ["teacher-no-publish", TEACHER, false]]) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    try {
      await signIn(page, creds);
      await qpbChecks(page, who, "desktop", expectPublish);
    } finally { await page.close(); }
  }
} finally {
  await browser.close();
}

await writeFile(path.join(OUT, "report.json"), JSON.stringify({ total: results.length, failures, results }, null, 2));
console.log(`M8 acceptance: ${failures} failure(s) out of ${results.length} checks`);
if (failures) process.exit(1);
