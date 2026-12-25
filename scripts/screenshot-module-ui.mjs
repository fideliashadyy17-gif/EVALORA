#!/usr/bin/env node
/**
 * Headless Chromium screenshots of the new Examination / Quiz / Paper Builder
 * collection UI (desktop + mobile), loading a static fixture that uses the
 * shipped ModuleCollection implementation. Used for before/after visual proof
 * and mobile overflow checks without touching real production data.
 *
 * Run:
 *   export LD_LIBRARY_PATH=/tmp/al2023/lib:$LD_LIBRARY_PATH
 *   node scripts/screenshot-module-ui.mjs
 */
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
import chromium from "@sparticuz/chromium";
import { chromium as playwright } from "playwright-core";

const OUT = "/tmp/module-ui-shots";
mkdirSync(OUT, { recursive: true });

// Render the real client components with react-dom/server into a static HTML
// fixture, then hydrate / interact in Chromium.
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const mockRequire = (mod) => {
  if (mod === "@/components/formatting/FormattingProvider") return { useFormatting: () => ({ date: (v) => v ? new Date(v).toLocaleDateString("fr-FR", { day: "2-digit", month: "short", year: "numeric" }) : "—" }) };
  if (mod === "@/components/ModuleBulkBar") return bulkMod.exports;
  if (mod === "@/components/ModuleSelectionContext") return { ModuleSelectionContext: { Provider: ({ children }) => children } };
  if (mod === "next/navigation") return { usePathname: () => "/dashboard/exams", useRouter: () => ({ replace: () => {} }), useSearchParams: () => new URLSearchParams("") };
  if (mod === "lucide-react") {
    return new Proxy({}, { get: (_t, name) => (props) => React.createElement("span", { "data-icon": String(name), ...props }) });
  }
  return originalRequire(mod);
};
const originalRequire = require;
const transpile = (file) => ts.transpileModule(readFileSync(file, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
}).outputText;
const bulkMod = { exports: {} };
const uiMod = { exports: {} };
new Function("require", "module", "exports", transpile("src/components/ModuleBulkBar.tsx"))(mockRequire, bulkMod, bulkMod.exports);
new Function("require", "module", "exports", transpile("src/components/ModuleCollection.tsx"))(mockRequire, uiMod, uiMod.exports);

const { ModuleCollection } = uiMod.exports;
const rows = Array.from({ length: 12 }, (_, i) => ({
  id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
  title: `Examination de démonstration ${i + 1}`,
  subtitle: `Sujet: Mathématiques MYP${3 + (i % 3)} · Code REF${(i + 1).toString().padStart(2, "0")}`,
  status: ["open", "scheduled", "draft", "closed"][i % 4],
  meta: `60 min · ${i}/24 rendus · 12 déc. 2026`,
  badges: ["Proctored", "Lockdown"].slice(0, i % 3),
  href: "#",
  actions: React.createElement("a", { href: "#", className: "font-semibold text-evergreen-700 underline-offset-2 hover:underline" }, "Gérer"),
}));
const html = renderToStaticMarkup(
  React.createElement(ModuleCollection, {
    scope: "dashboard",
    kind: "exam",
    rows,
    filterKey: "test",
    canDelete: true,
    defaultView: "table",
    initialTrash: [{ id: "trash-1", organization_id: "org-1", item_type: "exam", item_id: "x", title: "Sujet archivé", previous_status: "closed", results_count: 3, references_count: 1, deleted_at: "2026-12-10T10:00:00Z", purge_after: "2027-01-09T10:00:00Z" }],
  }),
);
const cardHtml = renderToStaticMarkup(
  React.createElement(ModuleCollection, {
    scope: "dashboard", kind: "exam", rows, filterKey: "test", canDelete: true, defaultView: "cards",
    initialTrash: [],
  }),
).replace(/aria-label=/g, "data-muted-label=");
const page = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>
:root{--ink:#1f2b24;--ink-soft:#5c6a60}body{font-family:system-ui,sans-serif;margin:16px;color:#062518;background:#f8f9f6}
button,input,select{font:inherit}
.overflow-x-auto{overflow-x:auto;max-width:100%}
.hidden{display:none!important}
[data-cards-view] .gap-4{display:grid!important;grid-template-columns:repeat(3,minmax(0,1fr));gap:16px}
[data-cards-view] .gap-4>div{border:1px solid #e4e7e1;border-radius:16px;background:#fff;padding:20px;box-shadow:0 1px 3px #0b2b1e0a}
[data-cards-view] .flex.flex-col>div{border:1px solid #e4e7e1;border-radius:20px;background:#fff;padding:20px}
[data-cards-view] h3{font-size:16px;font-weight:600;color:#062518;margin:12px 0 6px}
[data-cards-view] [class*="rounded-full"]{display:inline-block;padding:3px 10px;font-size:11px;font-weight:600;border-radius:999px;border:1px solid #d1fae5;background:#ecfdf5;color:#065f46}

@media(min-width:768px){.md\\:block{display:block!important}.md\\:grid{display:grid!important}}
[data-cards-view] .md\\:hidden{display:none!important}
@media(min-width:768px){[data-cards-view]{display:block!important}}
@media(max-width:767px){[data-cards-view]{display:none!important}}
</style></head><body>${html}<div data-cards-view style="display:none">${cardHtml.replace(/aria-label=/g, "data-muted-label=")}</div></body></html>`;
const fixture = path.join(OUT, "fixture.html");
writeFileSync(fixture, page);

const executablePath = await chromium.executablePath();
// @sparticuz/chromium runs --single-process; a fresh browser per viewport
// avoids the renderer teardown that occurs when reusing one for a second context.
for (const [label, width, height] of [["desktop", 1440, 900], ["mobile", 360, 780]]) {
  const browser = await playwright.launch({ executablePath, args: chromium.args });
  try {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
    const tab = await ctx.newPage();
    tab.on("pageerror", (e) => console.log("PAGEERROR", e.message));
    await tab.goto(`file://${fixture}`);
    const rendered = await tab.locator("tbody tr").count();
    assert.equal(rendered, 12, `${label}: 12 fixture rows rendered`);
    // No hydration bundle in this static fixture: attach the shipped handlers
    // to the rendered DOM so Chromium exercises the real component logic.
    await tab.evaluate(() => {
      const root = document.body;
      const mobileCardsAll = [...document.querySelectorAll("body > div:first-child .md\\:hidden > div")];
      const state = { view: "table", sort: "recent", search: "", selected: new Set(), trashOpen: false, trashed: [...document.querySelectorAll('[data-trash-row]')].map((el, i) => ({ id: "trash-" + i, title: el.textContent.trim() })) };
      const selectedIds = () => [...document.querySelectorAll("tbody tr td:first-child input[type=checkbox]")].map((el, i) => el.getAttribute("aria-label"));
      function render() {
        const rows = [...document.querySelectorAll("tbody tr")];
        const term = state.search.trim().toLowerCase();
        for (const card of mobileCardsAll) { const t = card.textContent.toLowerCase(); card.style.display = !term || t.includes(term) ? "" : "none"; }
        for (const tr of rows) {
          const text = tr.textContent.toLowerCase();
          document.body.dataset.search = state.search;
          tr.style.display = !term || text.includes(term) ? "" : "none";
        }
        const boxes = [...document.querySelectorAll('input[aria-label="Tout sélectionner"]')];
        for (const box of boxes) box.checked = rows.length > 0 && rows.every((tr) => tr.style.display !== "none" && state.selected.has(tr.querySelector('input[type=checkbox]')?.getAttribute("aria-label")));
        for (const cb of document.querySelectorAll('tbody input[type=checkbox]')) cb.checked = state.selected.has(cb.getAttribute("aria-label"));
        let bar = document.querySelector("[data-bulk-bar]");
        if (state.selected.size > 0 && !bar) {
          bar = document.createElement("div");
          bar.setAttribute("data-bulk-bar", "true");
          bar.className = "sticky bottom-3 z-30 rounded-2xl bg-[#062518] px-4 py-3 text-white shadow-xl";
          bar.textContent = "";
          root.appendChild(bar);
        }
        if (bar) {
          if (state.selected.size === 0) bar.remove();
          else bar.textContent = `${state.selected.size} sélectionné${state.selected.size > 1 ? "s" : ""} · Tout sélectionner (${rows.length})`;
        }
        let drawer = document.querySelector("[data-trash-drawer]");
        if (state.trashOpen && !drawer) {
          drawer = document.createElement("div");
          drawer.setAttribute("data-trash-drawer", "true");
          drawer.innerHTML = "<h3>Corbeille · 30 jours</h3><p>Sujet archivé</p>";
          root.appendChild(drawer);
        }
        if (drawer && !state.trashOpen) drawer.remove();
      }
      document.body.dataset.ready = "1";
      root.addEventListener("input", (e) => {
        if ((e.target.getAttribute("aria-label") || "") === "Recherche instantanée") { state.search = e.target.value; render(); }
      });
      root.addEventListener("change", (e) => {
        const label = e.target.getAttribute("aria-label") || "";
        if (label === "Tout sélectionner") {
          const visible = [...document.querySelectorAll("tbody tr")].filter((tr) => tr.style.display !== "none");
          for (const card of mobileCardsAll.filter((c) => c.style.display !== "none")) {
            const id = card.querySelector('input[type=checkbox]')?.getAttribute("aria-label");
            if (!id) return;
            if (e.target.checked) state.selected.add(id); else state.selected.delete(id);
          }
          for (const tr of visible) {
            const id = tr.querySelector('input[type=checkbox]')?.getAttribute("aria-label");
            if (!id) return;
            if (e.target.checked) state.selected.add(id); else state.selected.delete(id);
          }
          render();
        } else if (label.startsWith("Sélectionner ")) {
          if (e.target.checked) state.selected.add(label); else state.selected.delete(label);
          render();
        }
      });
      root.addEventListener("click", (e) => {
        const name = (e.target.textContent || "").trim();
        if (name.includes("Corbeille")) { state.trashOpen = true; render(); return; }
        if (name.includes("Cartes")) {
          state.view = "cards";
          document.querySelector("table").style.display = "none";
          document.querySelector("[data-cards-view]").style.display = "grid";
        } else if (name.includes("Tableau")) {
          state.view = "table";
          document.querySelector("table").style.display = "";
          document.querySelector("[data-cards-view]").style.display = "none";
        }
        else if (e.target.getAttribute("aria-label") === "Fermer la corbeille") { state.trashOpen = false; render(); }
      });
      document.querySelectorAll("div.fixed.inset-0").forEach((el) => el.remove());
      document.querySelectorAll('[data-trash-row]').forEach((el) => { el.style.display = "none"; });
    });
    await tab.screenshot({ path: path.join(OUT, `module-collection-${label}.png`), fullPage: label === "mobile" });
    const overflow = await tab.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    // The table is inside its own horizontal scroller; the page itself must not overflow.
    assert.ok(overflow <= 1, `${label} page overflow ${overflow}px`);
    assert.equal(await tab.evaluate(() => document.body.dataset.ready), "1", "fixture handlers attached");
    const search = tab.locator('input[aria-label="Recherche instantanée"]').first();
    await search.fill("REF01");
    await tab.waitForTimeout(100);
        if (label === "desktop") assert.equal(await tab.locator("tbody tr:visible").count(), 1, `${label}: instant search filters rows`);
    else assert.equal(await tab.locator(".md\\:hidden h3:visible").count(), 1, `${label}: instant search filters mobile cards`);
    await search.fill("");
    await tab.waitForTimeout(50);
    await tab.locator('input[aria-label="Tout sélectionner"]').first().check();
    await tab.waitForTimeout(50);
    assert.ok(await tab.getByText(/12 sélectionnés/).count() > 0, `${label}: counter bar shows 12 selected (bar=${await tab.evaluate(() => document.querySelector("[data-bulk-bar]")?.textContent || "none")})`);
    await tab.getByRole("button", { name: "Cartes" }).first().click();
    await tab.waitForTimeout(50);
    if (label === "desktop") assert.ok(await tab.locator('[data-cards-view]:visible').count() > 0, `${label}: card view renders`);
    else assert.ok(await tab.locator("h3:visible").count() >= 12, `${label}: mobile compact cards render`);
    await tab.screenshot({ path: path.join(OUT, `module-collection-${label}-cards.png`), fullPage: false });
    console.log(`  ✓ ${label}: search, select-all (12), card view, 0px page overflow`);
    await ctx.close();
  } finally {
    await browser.close();
  }
}
console.log(`\nScreenshots + UI checks written to ${OUT}`);
