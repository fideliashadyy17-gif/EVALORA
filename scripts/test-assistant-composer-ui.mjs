// ══════════════════════════════════════════════════════════════════════
// Composer UI contract — the Send gate and the microphone lifecycle.
//
// Real Chromium against the dev harness (EVALORA_DEV_HARNESS=1 on :3101),
// which mounts the REAL AssistantWorkspace. Speech recognition is the
// browser's own API — here it is SCRIPTED (window.SpeechRecognition mock) so
// every terminal state is deterministic. A physical microphone cannot be
// driven from CI: those paths are marked "simulated" in the output and the
// final report must not call them physically tested.
//
//   node scripts/test-assistant-composer-ui.mjs
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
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

const executablePath = await chromium.executablePath();
const browser = await playwright.launch({ headless: true, executablePath, args: chromium.args });

const newPage = async () => {
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(() => {
    window.__srMode = "happy";
    window.__srInstances = [];
    window.SpeechRecognition = class {
      constructor() {
        window.__srInstances.push(this);
        this.lang = "";
        this.continuous = false;
        this.interimResults = false;
      }
      start() {
        if (window.__srMode === "throw") throw new Error("mock: start refused");
        if (window.__srMode === "error:not-allowed") {
          setTimeout(() => this.onerror && this.onerror({ error: "not-allowed" }), 10);
          return;
        }
        if (window.__srMode === "error:service-not-allowed") {
          setTimeout(() => this.onerror && this.onerror({ error: "service-not-allowed" }), 10);
          return;
        }
        if (window.__srMode === "error:no-speech-end") {
          setTimeout(() => this.onend && this.onend(), 10);
          return;
        }
        setTimeout(() => {
          this.onresult &&
            this.onresult({
              resultIndex: 0,
              results: [{ 0: { transcript: "créer un examen de mathématiques" }, isFinal: true, length: 1 }],
            });
          if (window.__srMode !== "keep-open") this.onend && this.onend();
        }, 20);
      }
      stop() {
        setTimeout(() => this.onend && this.onend(), 5);
      }
      abort() {
        setTimeout(() => this.onend && this.onend(), 5);
      }
    };
  });
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForSelector("textarea", { timeout: 20000 });
  return page;
};

/* ── 1. Send gate ─────────────────────────────────────────────────────── */
console.log("\n▸ Send gate (short messages, whitespace, file-only)");
{
  const page = await newPage();
  const composer = page.locator("textarea").first();
  const send = page.locator('button:text-is("Send")').first();

  ok("S1 Send is disabled on an empty composer", await send.isDisabled());
  await composer.fill("   ");
  ok("S2 whitespace-only is empty — still disabled", await send.isDisabled());
  await composer.fill("Hi");
  ok("S3 'Hi' sends (no 3-character minimum)", await send.isEnabled());
  await composer.fill("OK");
  ok("S4 'OK' sends", await send.isEnabled());
  await composer.fill("?");
  ok("S5 '?' sends", await send.isEnabled());
  await composer.fill("Go");
  ok("S6 'Go' sends", await send.isEnabled());

  // A file alone must unlock Send (attachment-only message).
  await composer.fill("");
  ok("S7 empty text with no file stays disabled", await send.isDisabled());
  const tmp = mkdtempSync(path.join(tmpdir(), "composer-"));
  const txt = path.join(tmp, "notes.txt");
  writeFileSync(txt, "Exercise 1: 1/2 + 1/4");
  await page.setInputFiles('input[type="file"]:not([accept*="image"])', txt).catch(async () => {
    // Fallback: the doc input is the second hidden file input.
    const inputs = page.locator('input[type="file"]');
    await inputs.nth(1).setInputFiles(txt);
  });
  await page.waitForTimeout(400);
  ok("S8 a file alone unlocks Send", await send.isEnabled());

  // And a short message really sends: the server action accepts it — the
  // request must NOT come back with the old three-character gate. (The
  // harness has no session, so beyond the gate the real action may redirect
  // to login: the POST itself is the evidence under test.)
  await composer.fill("OK");
  const [resp] = await Promise.all([
    page
      .waitForResponse((r) => r.request().method() === "POST" && r.url().includes("/dev/ai-assistant"), { timeout: 30000 })
      .catch(() => null),
    send.click(),
  ]);
  const respText = resp ? await resp.text().catch(() => "") : "";
  const threadHasOk = await page.evaluate(() => document.body.innerText).then((t) => t.split("OK").length >= 2).catch(() => false);
  ok(
    "S9 'OK' is accepted by the server (no three-character gate)",
    resp !== null && !respText.includes("Write an instruction first"),
    `post=${resp?.status() ?? "none"} threadHasTurn=${threadHasOk}`,
  );
  await page.close();
}

/* ── 2. Microphone lifecycle (simulated recognition) ─────────────────── */
console.log("\n▸ Microphone (simulated browser speech recognition)");
{
  // Happy path: start → transcript → explicit stop keeps it.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "keep-open"));
  const composer = page.locator("textarea").first();
  const mic = page.locator('button[title*="Speak"], button[title*="Stop listening"]').first();
  await mic.click();
  await page.waitForTimeout(150);
  ok("M1 first click starts listening (placeholder + stop/cancel offered)", (await composer.getAttribute("placeholder") ?? "").includes("Listening") && (await page.locator('button:has-text("Stop & keep")').count()) === 1 && (await page.locator('button:has-text("Cancel")').count()) === 1);
  await page.waitForFunction(() => (document.querySelector("textarea")?.value ?? "").includes("créer un examen"), { timeout: 5000 }).catch(() => {});
  ok("M2 the transcript lands in the composer", (await composer.inputValue()).includes("créer un examen"), await composer.inputValue());
  await page.locator('button:has-text("Stop & keep")').click();
  await page.waitForTimeout(300);
  ok("M3 stopping ends the session and keeps the transcript", !( (await composer.getAttribute("placeholder") ?? "").includes("Listening") ) && (await composer.inputValue()).includes("créer un examen"));
  await composer.press("End");
  await composer.type(" !");
  ok("M4 the transcript is editable", (await composer.inputValue()).endsWith(" !"));
  await page.close();
}
{
  // Second click stops.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "keep-open"));
  const composer = page.locator("textarea").first();
  const mic = page.locator('button[title*="Speak"], button[title*="Stop listening"]').first();
  await mic.click();
  await page.waitForTimeout(120);
  ok("M5 listening state is active", (await composer.getAttribute("placeholder") ?? "").includes("Listening"));
  await mic.click();
  await page.waitForTimeout(300);
  ok("M6 the second click stops the session — 'Listening…' is gone", !( (await composer.getAttribute("placeholder") ?? "").includes("Listening") ));
  await page.close();
}
{
  // Cancel discards the dictation.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "keep-open"));
  const composer = page.locator("textarea").first();
  await composer.fill("existing text");
  await page.locator('button[title*="Speak"], button[title*="Stop listening"]').first().click();
  await page.waitForFunction(() => (document.querySelector("textarea")?.value ?? "").includes("créer un examen"), { timeout: 5000 }).catch(() => {});
  await page.locator('button:has-text("Cancel")').click();
  await page.waitForTimeout(300);
  const value = await composer.inputValue();
  ok("M7 Cancel discards the dictation and restores what was typed", value === "existing text", JSON.stringify(value));
  ok("M8 Cancel ends the listening state and says so", !( (await composer.getAttribute("placeholder") ?? "").includes("Listening") ) && (await page.locator("text=Listening cancelled").count()) >= 1);
  await page.close();
}
{
  // Permission denied → the exact help message.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "error:not-allowed"));
  await page.locator('button[title*="Speak"], button[title*="Stop listening"]').first().click();
  await page.waitForTimeout(400);
  ok("M9 a blocked microphone explains how to allow it", (await page.locator("text=Microphone access was blocked").count()) >= 1);
  ok("M10 a blocked microphone never leaves 'Listening…' stuck", !( (await page.locator("textarea").first().getAttribute("placeholder") ?? "").includes("Listening") ));
  await page.close();
}
{
  // No speech → explicit note, state restored.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "error:no-speech-end"));
  await page.locator('button[title*="Speak"], button[title*="Stop listening"]').first().click();
  await page.waitForTimeout(400);
  ok("M11 no speech is explained, not silent", (await page.locator("text=No speech was detected").count()) >= 1);
  ok("M12 no-speech restores the normal state", !( (await page.locator("textarea").first().getAttribute("placeholder") ?? "").includes("Listening") ));
  await page.close();
}
{
  // start() throws → state reset with the cause.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "throw"));
  await page.locator('button[title*="Speak"], button[title*="Stop listening"]').first().click();
  await page.waitForTimeout(300);
  ok("M13 a start failure resets the state and names the cause", (await page.locator("text=Listening could not start").count()) >= 1 && !( (await page.locator("textarea").first().getAttribute("placeholder") ?? "").includes("Listening") ));
  await page.close();
}
{
  // Speech SERVICE refused (Safari with Siri/Dictation off) — microphone
  // allowed. Its own message; never the "allow the microphone" one.
  const page = await newPage();
  await page.evaluate(() => (window.__srMode = "error:service-not-allowed"));
  await page.locator('button[title*="Speak"], button[title*="Stop listening"]').first().click();
  await page.waitForTimeout(400);
  ok(
    "M15 a refused speech service names Siri and Dictation, not the microphone permission",
    (await page.locator("text=turn on Siri and Dictation in Settings").count()) >= 1 &&
      (await page.locator("text=Microphone access was blocked").count()) === 0 &&
      !((await page.locator("textarea").first().getAttribute("placeholder")) ?? "").includes("Listening"),
  );
  await page.close();
}
{
  // Unsupported browser: the limitation is stated.
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await page.addInitScript(() => {
    // No SpeechRecognition on this page at all.
    Object.defineProperty(window, "SpeechRecognition", { get: () => undefined, configurable: true });
    Object.defineProperty(window, "webkitSpeechRecognition", { get: () => undefined, configurable: true });
  });
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForSelector("textarea", { timeout: 20000 });
  await page.locator('button[title*="Speech input is not available"], button[title*="Speak"]').first().click();
  await page.waitForTimeout(300);
  // Safari ships the recognizer since iOS 14.5: the note must give the fix
  // (open in Safari) and never repeat the old claim that it does not exist.
  ok(
    "M14 an unsupported browser is told clearly, with the iPhone/iPad fix (Safari, iOS 14.5+)",
    (await page.locator("text=open this page in Safari (iOS 14.5 or later)").count()) >= 1 &&
      (await page.locator("text=does not provide it").count()) === 0,
  );
  await page.close();
}

// M16 — a PNG photo travels as the JPEG the canvas made of it. The composer
// re-encodes every image to JPEG; it used to keep the PNG type, and the server
// refused the bytes as "not a valid PNG" (found by the live UI demo).
{
  const page = await newPage();
  await page.goto(`${BASE}/dev/ai-assistant`, { waitUntil: "networkidle", timeout: 60000 }).catch(() => {});
  await page.waitForSelector("textarea", { timeout: 20000 });
  const png = path.join(process.cwd(), "scripts/fixtures/documents/photo-probleme-kestrin.png");
  await page.setInputFiles('input[type="file"][accept*="image"]', png);
  await page.getByText("photo-probleme-kestrin.png", { exact: false }).first().waitFor({ timeout: 15000 });
  await page.waitForFunction(() => !document.body.innerText.includes("Reading"), { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(500);
  const chip = await page.evaluate(() => document.body.innerText);
  ok("M16a the image chip shows the real size sent (never \"0 KB\")", !/photo-probleme-kestri[^\n]*\n?\s*0 KB/.test(chip) && !chip.includes("\n0 KB"));
  await page.locator("textarea").first().fill("Lis ce problème.");
  const [request] = await Promise.all([
    page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/dev/ai-assistant"), { timeout: 30000 }).catch(() => null),
    page.locator('button:text-is("Send")').first().click(),
  ]);
  const body = request?.postData() ?? "";
  const entry = /\{[^{}]*"name":"photo-probleme-kestrin\.png"[^{}]*\}/.exec(body)?.[0] ?? "";
  ok(
    "M16b the photo is sent with the type of the bytes it carries (image/jpeg + data:image/jpeg)",
    entry.includes('"mime":"image/jpeg"') && entry.includes("data:image/jpeg;base64,"),
    entry ? entry.replace(/base64,[A-Za-z0-9+/=]+/, "base64,…").slice(0, 160) : "no attachment in the request",
  );
  await page.close();
}

await browser.close();
console.log(`\nAssistant composer UI: ${checks} checks passed (speech paths simulated — no physical microphone in CI).`);
