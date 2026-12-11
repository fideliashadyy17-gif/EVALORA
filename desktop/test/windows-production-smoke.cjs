"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const path = require("node:path");

const exe = process.env.EVALORA_INSTALLED_EXE;
const evidenceDir = process.env.EVIDENCE_DIR || process.cwd();
const expectedCommit = process.env.EXPECTED_PRODUCTION_COMMIT?.trim() || null;
const port = 19333;
if (!exe || !fs.existsSync(exe)) throw new Error("EVALORA_INSTALLED_EXE must name the installed Windows executable.");

async function waitForTarget(app, deadlineMs = 60000) {
  const deadline = Date.now() + deadlineMs;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/json/list`);
      if (response.ok) {
        const targets = await response.json();
        const target = targets.find(x => x.type === "page" && x.url.startsWith("https://evalora-edu.online/"));
        if (target) return target;
      }
    } catch (error) { lastError = error; }
    await new Promise(resolve => setTimeout(resolve, 500));
  }
  throw new Error(`No production page target appeared in ${deadlineMs}ms. ${lastError?.message || ""}`);
}

function cdpCall(ws, id, method, params = {}) {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error(`CDP ${method} timed out`)), 15000);
    const listener = event => {
      const packet = JSON.parse(String(event.data));
      if (packet.id !== id) return;
      clearTimeout(timeout);
      ws.removeEventListener("message", listener);
      if (packet.error) reject(new Error(`${method}: ${packet.error.message}`));
      else resolve(packet.result);
    };
    ws.addEventListener("message", listener);
    ws.send(JSON.stringify({ id, method, params }));
  });
}

(async () => {
  let app;
  let ws;
  try {
    const healthResponse = await fetch("https://evalora-edu.online/api/health", { signal: AbortSignal.timeout(15000) });
    assert.equal(healthResponse.status, 200, "production health endpoint must return HTTP 200");
    const health = await healthResponse.json();
    assert.equal(health.ok, true);
    assert.equal(health.status, "healthy");
    const productionCommit = String(health.build?.commit ?? "");
    assert.match(productionCommit, /^[a-f0-9]{12,40}$/i, "production health must report its deployed commit");
    if (expectedCommit) {
      assert.ok(
        productionCommit.startsWith(expectedCommit) || expectedCommit.startsWith(productionCommit),
        `production commit ${productionCommit} does not match expected ${expectedCommit}`,
      );
    }
    assert.equal(health.build?.ref, "main");
    assert.equal(health.build?.env, "production");
    console.log(`PASS: production health ${health.status}, commit ${health.build.commit}, ref ${health.build.ref}, env ${health.build.env}.`);

    app = spawn(exe, [`--remote-debugging-port=${port}`], {
      env: { ...process.env, EVALORA_HOST: "https://evalora-edu.online" },
      windowsHide: false,
      stdio: "ignore",
    });
    const target = await waitForTarget(app);
    ws = new WebSocket(target.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error("DevTools WebSocket connection timed out")), 10000);
      ws.addEventListener("open", () => { clearTimeout(timer); resolve(); }, { once: true });
      ws.addEventListener("error", error => { clearTimeout(timer); reject(error); }, { once: true });
    });
    await cdpCall(ws, 1, "Page.enable");
    await cdpCall(ws, 2, "Runtime.enable");

    let page;
    for (let i = 0; i < 30; i++) {
      const result = await cdpCall(ws, 3 + i, "Runtime.evaluate", {
        expression: "JSON.stringify({href:location.href,title:document.title,state:document.readyState,text:document.body?.innerText?.slice(0,1200) || '',appVersion:window.__EVALORA_SECURE_LOCKDOWN__?.appVersion})",
        returnByValue: true,
      });
      page = JSON.parse(result.result.value);
      if (page.state === "complete" && page.text.length > 20) break;
      await new Promise(resolve => setTimeout(resolve, 500));
    }
    assert.ok(page.href.startsWith("https://evalora-edu.online/exam-access"), `unexpected app URL: ${page.href}`);
    assert.match(page.text, /EVALORA|examination/i, "production entry page must render meaningful content");
    const expectedVersion = process.env.EXPECTED_APP_VERSION || require(path.join(__dirname, '..', 'package.json')).version;
    assert.equal(page.appVersion, expectedVersion, "production page must observe the packaged version from the preload bridge");
    const image = await cdpCall(ws, 50, "Page.captureScreenshot", { format: "png", captureBeyondViewport: false });
    fs.mkdirSync(evidenceDir, { recursive: true });
    fs.writeFileSync(path.join(evidenceDir, "production-entry.png"), Buffer.from(image.data, "base64"));
    const sanitized = { href: page.href, title: page.title, state: page.state, visibleText: page.text.slice(0, 500), appVersion: page.appVersion, productionCommit: health.build.commit };
    fs.writeFileSync(path.join(evidenceDir, "production-app.json"), JSON.stringify(sanitized, null, 2));
    console.log(`PASS: installed Secure Browser navigated to ${page.href}; title=${page.title}; state=${page.state}; screenshot saved.`);
  } finally {
    try { ws?.close(); } catch {}
    if (app && app.exitCode === null) {
      app.kill();
      await new Promise(resolve => setTimeout(resolve, 1500));
    }
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
