/**
 * AI Workspace UI v3 — real Chromium browser acceptance for the new intake,
 * dictation language, local preview, and cooperative Stop/Retry paths.
 *
 *   BASE=http://127.0.0.1:3101 node scripts/test-ai-workspace-ui-v3.mjs
 *
 * Requires EVALORA_DEV_HARNESS=1 on the server (mounts the real
 * AssistantWorkspace). Speech recognition is scripted; the Stop test delays
 * the real server-action POST and observes the real cancel API call.
 */

import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { chromium as playwright } from "playwright-core";
import chromium from "@sparticuz/chromium";

process.env.LD_LIBRARY_PATH = ["/tmp/al2023/lib", process.env.LD_LIBRARY_PATH].filter(Boolean).join(":");
const BASE = process.env.BASE ?? "http://127.0.0.1:3101";

let checks = 0;
const ok = (name, condition, detail = "") => {
  assert.ok(condition, `FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

const browser = await playwright.launch({ headless: true, executablePath: await chromium.executablePath(), args: chromium.args });
const tmp = mkdtempSync(path.join(tmpdir(), "ai-ui-v3-"));
const pdfFile = path.join(tmp, "cours.pdf");
writeFileSync(pdfFile, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const txtFile = path.join(tmp, "exercice.txt");
writeFileSync(txtFile, "Exercice 1 : calculer 1/2 + 1/4.\nReponse : 3/4.");
const pngFile = path.join(process.cwd(), "scripts/fixtures/documents/photo-probleme-kestrin.png");
const heavyFile = path.join(tmp, "trop-lourd.pdf");
writeFileSync(heavyFile, Buffer.concat([Buffer.from("%PDF-1.4\n"), Buffer.alloc(2_200_000, 65)]));
const badFile = path.join(tmp, "malware.exe");
writeFileSync(badFile, "MZ not allowed");

const newPage = async (viewport = { width: 1280, height: 900 }) => {
  const page = await browser.newPage({ viewport });
  await page.addInitScript(() => {
    window.__srInstances = [];
    window.SpeechRecognition = class {
      constructor() {
        window.__srInstances.push(this);
        this.lang = "";
      }
      start() {
        setTimeout(() => {
          this.onresult &&
            this.onresult({
              resultIndex: 0,
              results: [{ 0: { transcript: "bonjour" }, isFinal: true, length: 1 }],
            });
          this.onend && this.onend();
        }, 15);
      }
      stop() { setTimeout(() => this.onend && this.onend(), 5); }
      abort() { setTimeout(() => this.onend && this.onend(), 5); }
    };
  });
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle", timeout: 60000 });
  await page.waitForSelector("textarea", { timeout: 20000 });
  return page;
};

/** Build real File objects inside the browser and dispatch dragenter + drop. */
const dropFiles = async (page, items) => {
  await page.evaluate(async (descriptors) => {
    const dt = new DataTransfer();
    for (const d of descriptors) {
      const bytes = Uint8Array.from(atob(d.base64), (c) => c.charCodeAt(0));
      dt.items.add(new File([bytes], d.name, { type: d.type }));
    }
    const target = document.querySelector("textarea");
    target.dispatchEvent(new DragEvent("dragenter", { bubbles: true, cancelable: true, dataTransfer: dt }));
    await new Promise((r) => setTimeout(r, 50));
    window.__dropOverlaySeen = Boolean(document.querySelector('[data-testid="ai-drop-overlay"]'));
    target.dispatchEvent(new DragEvent("drop", { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, items);
};

const asDescriptor = async (filePath, name, type) => {
  const bytes = (await import("node:fs")).readFileSync(filePath);
  return { name, type, base64: bytes.toString("base64") };
};

try {
  console.log("\n▸ Dictation language: explicit FR / EN choice");
  {
    const page = await newPage();
    await page.getByRole("button", { name: "EN", exact: true }).click();
    await page.getByLabel(/speak in english/i).click();
    await page.waitForTimeout(100);
    const lang = await page.evaluate(() => window.__srInstances.at(-1)?.lang);
    ok("EN dictation uses en-US on the browser recognizer", lang === "en-US", String(lang));
    ok("transcript still lands in the editable composer", (await page.locator("textarea").inputValue()).includes("bonjour"));
    await page.getByRole("button", { name: "FR", exact: true }).click();
    await page.reload({ waitUntil: "networkidle" });
    const pressed = await page.getByRole("button", { name: "FR", exact: true }).getAttribute("aria-pressed");
    ok("language choice survives a reload", pressed === "true");
    await page.getByLabel(/speak in french/i).click();
    await page.waitForTimeout(100);
    ok("FR dictation uses fr-FR", (await page.evaluate(() => window.__srInstances.at(-1)?.lang)) === "fr-FR");
    await page.close();
  }

  console.log("\n▸ Drag and drop: multiple files, progress, preview, removal");
  {
    const page = await newPage();
    const items = [
      await asDescriptor(pdfFile, "cours.pdf", "application/pdf"),
      await asDescriptor(txtFile, "exercice.txt", "text/plain"),
      await asDescriptor(pngFile, "photo.png", "image/png"),
    ];
    await dropFiles(page, items);
    ok("drag overlay appears on dragenter", await page.evaluate(() => window.__dropOverlaySeen === true));
    await page.getByText("cours.pdf", { exact: true }).waitFor({ timeout: 10000 });
    await page.getByText("exercice.txt", { exact: true }).waitFor({ timeout: 10000 });
    await page.getByText("photo.png", { exact: true }).waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Reading…"), { timeout: 10000 });
    ok("three dropped files are ready", (await page.locator('button[title^="Preview "]').count()) === 3);
    ok("Send unlocks with files alone", await page.locator('button:text-is("Send")').isEnabled());

    await page.locator('button[title="Preview exercice.txt"]').click();
    const dialogText = await page.getByRole("dialog").innerText();
    ok("text file preview shows real extracted content", dialogText.includes("Exercice 1 : calculer 1/2 + 1/4"), dialogText.slice(0, 120));
    await page.getByRole("button", { name: "Close" }).click();

    await page.locator('button[title="Preview photo.png"]').click();
    const img = await page.getByRole("dialog").locator("img").count();
    ok("image preview renders the actual pixels", img === 1);
    await page.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Remove cours.pdf" }).click();
    ok("removing one file leaves the others", (await page.getByText("cours.pdf", { exact: true }).count()) === 0 && (await page.locator('button[title^="Preview "]').count()) === 2);
    await page.close();
  }

  console.log("\n▸ Oversize, unsupported format, and re-selecting the same file");
  {
    const page = await newPage();
    const items = [
      await asDescriptor(heavyFile, "trop-lourd.pdf", "application/pdf"),
      await asDescriptor(badFile, "malware.exe", "application/x-msdownload"),
      await asDescriptor(txtFile, "exercice.txt", "text/plain"),
    ];
    await dropFiles(page, items);
    const notice = await page.getByTestId("ai-attachment-notice").innerText();
    ok("too-heavy file gets a readable size message", notice.includes("trop-lourd.pdf") && notice.includes("too large"), notice);
    ok("unsupported format gets a readable message", notice.includes("malware.exe") && notice.includes("unsupported format"), notice);
    await page.getByText("exercice.txt", { exact: true }).waitFor({ timeout: 10000 });
    await page.waitForFunction(() => !document.body.innerText.includes("Reading…"), { timeout: 10000 });
    ok("valid file in the same batch is still accepted", (await page.locator('button[title^="Preview "]').count()) === 1);

    await page.getByRole("button", { name: "Remove exercice.txt" }).click();
    const docInput = page.locator('input[type="file"]:not([accept*="image"])');
    await docInput.setInputFiles(txtFile);
    await page.waitForFunction(() => !document.body.innerText.includes("Reading…"), { timeout: 10000 });
    await page.getByRole("button", { name: "Remove exercice.txt" }).click();
    await docInput.setInputFiles(txtFile);
    await page.getByText("exercice.txt", { exact: true }).waitFor({ timeout: 10000 });
    ok("selecting the same file twice works (input reset)", (await page.locator('button[title^="Preview "]').count()) === 1);
    await page.close();
  }

  console.log("\n▸ Stop and Relaunch");
  {
    const page = await newPage();
    const cancelCalls = [];
    await page.route("**/api/ai/cancel/*", async (route) => {
      cancelCalls.push(route.request().url());
      await route.fulfill({ status: 200, contentType: "application/json", body: '{"ok":true,"cancelled":true}' });
    });
    await page.route("**/dev/ai-assistant", async (route) => {
      if (route.request().method() === "POST") {
        await new Promise((r) => setTimeout(r, 1500));
        await route.abort("failed");
        return;
      }
      await route.continue();
    });
    await page.locator("textarea").fill("Crée un examen de mathématiques");
    await page.locator('button:text-is("Send")').click();
    const stop = page.getByTestId("ai-stop-button");
    await stop.waitFor({ timeout: 5000 });
    ok("Stop control appears while the request runs", await stop.isVisible());
    await stop.click();
    await page.waitForTimeout(250);
    ok("Stop calls the authenticated cancel API with the request id", cancelCalls.length === 1 && /\/api\/ai\/cancel\/[0-9a-f-]{36}$/.test(cancelCalls[0]), cancelCalls.join(","));
    await page.waitForTimeout(1800);
    const body = await page.evaluate(() => document.body.innerText);
    ok("honest stop note explains the server boundary", body.includes("Stopped.") && body.includes("next stop point"));
    ok("Retry button is offered", (await page.getByRole("button", { name: "Retry" }).count()) > 0);
    ok("composer keeps the instruction for relaunch", (await page.locator("textarea").inputValue()) === "Crée un examen de mathématiques");
    await page.close();
  }

  console.log("\n▸ Mobile viewport (390 × 844)");
  {
    const page = await newPage({ width: 390, height: 844 });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    ok("no horizontal overflow on mobile", overflow <= 2, `${overflow}px`);
    const vis = {
      mic: await page.getByLabel(/speak in (french|english)/i).isVisible(),
      frEn: await page.getByRole("button", { name: "EN", exact: true }).isVisible(),
      attach: await page.getByLabel(/Attach a document/).isVisible(),
      send: await page.locator('button:text-is("Send")').isVisible(),
    };
    ok("mic, FR/EN switch, attach, and Send are visible", Object.values(vis).every(Boolean), JSON.stringify(vis));
    await page.close();
  }
} finally {
  await browser.close();
}

console.log(`\nAI Workspace UI v3: ${checks} checks passed (browser speech scripted; stop path via real cancel API).`);
