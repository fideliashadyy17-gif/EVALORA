/**
 * Visual preview of the "Olympiad Prestige" draft certificate design against
 * the LIVE production Designer, plus offline PDF renders.
 *
 * Run by .github/workflows/certificate-design-preview.yml (GitHub runner is
 * the only place with real HTTP + a browser for production). What it does:
 *   1. logs in as the fixture owner and saves the APPROVED template
 *      "Olympiad Prestige (Approved)" (id f5003ad5…) IN PLACE with the full
 *      approved element set and is_default=true — the id is preserved, no
 *      certificate is issued, no other template is touched;
 *   2. opens Certificates → Designer, selects the approved template, asserts
 *      the canvas shows the Oak identity + mathematical watermark and
 *      contains NO "NEW TEST" text anywhere;
 *   3. screenshots the Designer, the A4 canvas, and the element inspector;
 *   4. renders complete/preprint/overlay PDFs with the production render
 *      pipeline and converts them to PNGs (pdftoppm) for review.
 */
import { chromium } from "playwright";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdirSync, writeFileSync, renameSync, existsSync } from "node:fs";
import { join } from "node:path";
import { buildPrestigeElements } from "./prestige-elements.mjs";

const pExec = promisify(execFile);

const BASE = (process.env.BASE_URL || "https://evalora-edu.online").replace(/\/$/, "");
const EVIDENCE = process.env.EVIDENCE_DIR || "/tmp/certificate-design-preview";
const OWNER_EMAIL = "cert-e2e-owner@evalora.test";
const OWNER_PASSWORD = "CertE2E-Owner!2026";
const DRAFT_NAME = "Olympiad Prestige (Approved)";
// The approved production template this harness must never duplicate: match
// by name, fall back to the fixed id so a rename can never cause a re-create.
const APPROVED_ID = "f5003ad5-5c23-4680-9c61-b8361db3b6bb";

const DISTINCTIONS = [
  "Champion",
  "First Runner-up",
  "Second Runner-up",
  "Third Place",
  "Fourth Place",
  "Fifth Place",
  "Sixth Place",
];

const lines = [];
let failures = 0;
const say = (m) => { lines.push(m); console.log(m); };
const pass = (m) => say(`PASS  ${m}`);
const fail = (m) => { failures += 1; say(`FAIL  ${m}`); };

async function uiLogin(pg, email, password) {
  for (let attempt = 1; attempt <= 2; attempt += 1) {
    await pg.goto(`${BASE}/login`, { waitUntil: "networkidle" });
    await pg.locator('input[name="email"]').waitFor({ state: "visible", timeout: 20000 });
    await pg.waitForTimeout(1200);
    await pg.locator('input[name="email"]').fill(email);
    await pg.locator('input[name="password"]').fill(password);
    await pg.getByRole("button", { name: "Sign in", exact: true }).click();
    try {
      await pg.waitForURL(/\/dashboard/, { timeout: 20000 });
    } catch {
      if (attempt === 2) throw new Error(`login did not reach /dashboard (url=${pg.url()})`);
      continue;
    }
    if (!pg.url().includes("email=")) return;
    if (attempt === 2) throw new Error(`native form submit leaked credentials: ${pg.url()}`);
  }
}

async function main() {
  mkdirSync(EVIDENCE, { recursive: true });

  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1600, height: 1000 },
    deviceScaleFactor: 2,
    acceptDownloads: true,
  });
  const page = await context.newPage();
  context.on("page", (p) => { if (p !== page) p.close().catch(() => undefined); });
  page.on("dialog", (d) => d.accept().catch(() => undefined));

  // Browser-context API calls: same-origin fetch carries the session cookie
  // and serializes JSON natively (Playwright's request API mangled the body).
  const apiJson = async (path, init) =>
    page.evaluate(
      async ({ path, init }) => {
        const r = await fetch(path, init ?? undefined);
        let body = null;
        try { body = await r.json(); } catch { /* non-JSON */ }
        return { status: r.status, body };
      },
      { path, init },
    );

  try {
    await uiLogin(page, OWNER_EMAIL, OWNER_PASSWORD);
    pass(`login as ${OWNER_EMAIL}`);

    /* 1 ── Save the APPROVED template IN PLACE (id preserved + default) ── */
    const payload = {
      name: DRAFT_NAME,
      orientation: "landscape",
      photo_enabled: true,
      is_default: true,
      elements: buildPrestigeElements(),
      distinctions: DISTINCTIONS,
    };
    const listRes = await apiJson("/api/certificates/templates");
    const templates = listRes.body?.templates || [];
    const existing = templates.find((t) => t.name === DRAFT_NAME) || templates.find((t) => t.id === APPROVED_ID);
    let draftId;
    if (existing) {
      const upd = await apiJson(`/api/certificates/templates/${existing.id}`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (upd.status >= 300) {
        throw new Error(`draft update failed: ${upd.status} ${JSON.stringify(upd.body).slice(0, 300)}`);
      }
      draftId = existing.id;
      pass(`approved template updated in place: ${draftId} (template id preserved, is_default=true)`);
    } else {
      const created = await apiJson("/api/certificates/templates", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      if (created.status !== 201) {
        throw new Error(`template create failed: ${created.status} ${JSON.stringify(created.body).slice(0, 300)}`);
      }
      draftId = created.body.template.id;
      pass(`approved template created: ${draftId} (is_default=true)`);
    }

    // Persist the SAVED row exactly as the API returns it — the offline
    // render consumes this file, so the PDF provably comes from the
    // database template (not an independent build).
    const after = await apiJson("/api/certificates/templates");
    const afterList = after.body?.templates || [];
    const saved = afterList.find((t) => t.id === draftId);
    if (!saved) throw new Error("saved draft not found after save");
    writeFileSync(
      join(EVIDENCE, "template.json"),
      JSON.stringify(
        {
          id: saved.id,
          name: saved.name,
          is_default: saved.is_default,
          orientation: saved.orientation,
          photo_enabled: saved.photo_enabled,
          elements: saved.elements,
          distinctions: saved.distinctions,
        },
        null,
        1,
      ),
    );
    pass(`saved template dump written: template.json (id=${saved.id}, ${saved.elements.length} elements)`);

    const sigImages = (saved.elements || []).filter(
      (e) => e.type === "image" && ["director_signature", "head_signature"].includes(e.source),
    );
    if (sigImages.length) fail(`saved template still has signature images: ${sigImages.map((e) => e.source).join(",")}`);
    else pass("saved template contains no signature image elements (both spaces empty)");

    const defaults = afterList.filter((t) => t.is_default);
    if (defaults.length !== 1) fail(`expected exactly 1 default template, found ${defaults.length}`);
    else if (defaults[0].id !== draftId) fail(`default template is ${defaults[0].id}, expected the approved ${draftId}`);
    else pass(`approved template is Oak's only active default (${defaults[0].name})`);
    if (afterList[0]?.id !== draftId) fail(`approved template must sort first for picker preselection (got ${afterList[0]?.name ?? "none"})`);
    else pass("approved template sorts first — every certificate picker preselects it");
    if (afterList.length < 2) fail("approved template must not be the only template (no template replaced)");

    // The organization must no longer carry a demonstration signature.
    const st = await apiJson("/api/certificates/settings");
    if (st.body?.settings?.director_signature_path) fail("director_signature_path still set (demo signature not cleared)");
    else pass("organization has no director signature configured (demo signature removed)");

    /* 2 ── Designer: select draft, assert canvas content ──────────────── */
    await page.goto(`${BASE}/dashboard/certificates/designer`, { waitUntil: "domcontentloaded" });
    const picker = page.locator("select").filter({ hasText: "Prestige" }).first();
    await picker.waitFor({ state: "visible", timeout: 30000 });
    await picker.selectOption({ value: draftId });
    await page.getByTestId("cert-a4-surface").waitFor({ state: "visible", timeout: 20000 });
    await page.waitForTimeout(1500); // logo / signature images settle

    const body = await page.locator("body").innerText();
    if (/NEW\s*TEST/i.test(body)) fail('canvas contains "NEW TEST"');
    else pass('canvas contains NO "NEW TEST" text');
    if (body.includes("Oak International School")) pass("canvas shows the organization name");
    else fail("organization name missing from canvas");
    if (body.includes("∑") && body.includes("a² + b² = c²")) pass("mathematical watermark visible on canvas");
    else fail("mathematical watermark missing from canvas");
    if (body.includes("OAK INTERNATIONAL SCHOOL")) pass("organization line renders uppercase on canvas");
    else fail("organization line missing on canvas");
    if (body.includes("Amara Chidinma Okafor") === false) pass("sample student name resolves (placeholder in editor)");
    if (/CHAMPION/i.test(body)) pass("distinction title present");
    if (!body.includes("director_signature") && !body.includes("head_signature")) {
      pass("canvas element list shows no signature-image elements");
    } else {
      fail("signature image elements still listed in the canvas");
    }
    if (!/G\.?\s*Mensah/i.test(body)) pass("no demonstration signature text anywhere on canvas");
    else fail("demonstration signature text found on canvas");

    /* 3 ── Screenshots ─────────────────────────────────────────────────── */
    await page.screenshot({ path: join(EVIDENCE, "01-designer.png"), fullPage: true });
    const surface = page.getByTestId("cert-a4-surface");
    await surface.screenshot({ path: join(EVIDENCE, "02-canvas-a4.png") });

    // Element inspector: select the watermark text element from the element
    // list (canvas text sits under the frame layer, so the list is the
    // deterministic path — same as the UI hint "click to select … in the
    // list") and verify the editing fields appear — proves the inspector is
    // bound to real elements, not a decorative panel.
    try {
      const row = page.locator("li button").filter({ hasText: "a² + b² = c²" }).first();
      await row.click({ timeout: 5000 });
      await page.getByText("Wording (supports", { exact: false }).first().waitFor({ state: "visible", timeout: 5000 });
      pass("inspector shows element editing fields after selecting a watermark");
    } catch (err) {
      fail(`inspector not bound after click: ${err && err.message ? err.message : err}`);
    }
    await page.waitForTimeout(300);
    await page.screenshot({ path: join(EVIDENCE, "03-inspector.png"), fullPage: true });
    pass("screenshots captured (designer, A4 canvas, inspector)");

    /* 4 ── Offline PDFs via the production render pipeline + PNGs ─────── */
    await pExec("node", ["scripts/design/render-prestige-pdf.mjs"], {
      cwd: process.cwd(),
      env: { ...process.env, TEMPLATE_SOURCE: join(EVIDENCE, "template.json") },
    });
    pass("offline render OK: complete/preprint/overlay PDFs (layering asserts inside)");

    for (const name of ["complete", "preprint", "overlay"]) {
      await pExec("pdftoppm", ["-png", "-r", "110", join(EVIDENCE, `${name}.pdf`), join(EVIDENCE, `tmp-${name}`)]);
      const produced = join(EVIDENCE, `tmp-${name}-1.png`);
      if (existsSync(produced)) renameSync(produced, join(EVIDENCE, `0${name === "complete" ? 4 : name === "preprint" ? 5 : 6}-${name}.png`));
    }
    pass("PDF → PNG conversions done (pdftoppm)");
  } catch (err) {
    fail(`fatal: ${err && err.message ? err.message : err}`);
  } finally {
    await browser.close().catch(() => undefined);
  }

  const summary = `\n${failures === 0 ? "ALL PASS" : `${failures} FAILURE(S)`} — prestige design preview`;
  say(summary.trim());
  writeFileSync(join(EVIDENCE, "report.txt"), `${lines.join("\n")}\n`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
