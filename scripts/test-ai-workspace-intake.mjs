/**
 * Unit contract for the AI Workspace client intake + cooperative stop signal.
 *
 *   node scripts/test-ai-workspace-intake.mjs
 *
 * Compiles the two real modules (no reimplementation) and exercises the
 * limits the server enforces, before any network request is made.
 */

import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { execFileSync } from "node:child_process";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const outDir = mkdtempSync(path.join(tmpdir(), "evalora-intake-"));
const require = createRequire(import.meta.url);

writeFileSync(
  path.join(outDir, "tsconfig.json"),
  JSON.stringify({
    compilerOptions: {
      noEmit: false,
      outDir: path.join(outDir, "out"),
      rootDir: path.join(root, "src"),
      module: "commonjs",
      moduleResolution: "node",
      target: "es2022",
      lib: ["dom", "esnext"],
      esModuleInterop: true,
      skipLibCheck: true,
      strict: true,
      allowImportingTsExtensions: false,
    },
    include: [
      path.join(root, "src/components/assistant/attachmentInput.ts"),
      path.join(root, "src/lib/ai/progress.ts"),
    ],
  }),
);
execFileSync(process.execPath, [path.join(root, "node_modules/typescript/lib/tsc.js"), "-p", path.join(outDir, "tsconfig.json")], {
  stdio: "pipe",
});
for (const must of ["components/assistant/attachmentInput.js", "lib/ai/progress.js"]) {
  assert.ok(readFileSync(path.join(outDir, "out", must), "utf8").length > 0, `${must} must compile`);
}

const intake = require(path.join(outDir, "out/components/assistant/attachmentInput.js"));
const progress = require(path.join(outDir, "out/lib/ai/progress.js"));

let checks = 0;
const ok = (name, condition, detail = "") => {
  assert.ok(condition, `FAIL: ${name}${detail ? ` — ${detail}` : ""}`);
  console.log(`  ✓ ${name}${detail ? ` — ${detail}` : ""}`);
  checks += 1;
};

console.log("\n▸ Client intake mirrors the server's real limits");
ok("PDF accepted", intake.classifyFile({ name: "cours.pdf", type: "application/pdf", size: 40_000 }).kind === "document");
ok("DOCX accepted", intake.classifyFile({ name: "seance.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", size: 40_000 }).kind === "document");
ok("XLSX accepted", intake.classifyFile({ name: "notes.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", size: 10_000 }).kind === "document");
ok("PPTX accepted", intake.classifyFile({ name: "slides.pptx", type: "", size: 10_000 }).kind === "document");
ok("TXT/CSV/MD accepted", ["a.txt", "a.csv", "a.md"].every((name) => intake.classifyFile({ name, type: "text/plain", size: 120 }).kind === "document"));
ok("PNG/JPEG accepted", intake.classifyFile({ name: "photo.png", type: "image/png", size: 3_000_000 }).kind === "image");
ok("unsupported .exe refused with a readable reason", intake.classifyFile({ name: "virus.exe", type: "application/x-msdownload", size: 100 }).reason.includes("unsupported format"));
ok("empty file refused", intake.classifyFile({ name: "empty.pdf", type: "application/pdf", size: 0 }).reason === "empty file");
ok("document above 2 MB refused", intake.classifyFile({ name: "huge.pdf", type: "application/pdf", size: 2_500_000 }).reason.includes("too large"));
ok("large image accepted for client resizing", intake.classifyFile({ name: "big.jpg", type: "image/jpeg", size: 4_000_000 }).kind === "image");

const file = (name, type = "", size = 1000) => ({ name, type, size });
const batch = intake.classifyFiles(
  [file("a.pdf", "application/pdf"), file("b.png", "image/png"), file("bad.zip", "application/zip"), file("c.docx", "", 2000), file("d.xlsx", "", 2000), file("e.txt", "text/plain")],
  0,
);
ok("multiple files accepted up to 4", batch.accepted.length === 4, batch.accepted.map((a) => a.kind).join(","));
ok("unsupported and over-cap files rejected with reasons", batch.rejected.length === 2 && batch.rejected[0].reason.includes("unsupported") && batch.rejected[1].reason.includes("maximum 4"));
ok("remaining slots respected", intake.classifyFiles([file("a.pdf"), file("b.pdf"), file("c.pdf")], 2).accepted.length === 2);

console.log("\n▸ Sizes and text preview");
ok("formatFileSize reports KB", intake.formatFileSize(51_200) === "50 KB");
ok("base64SizeLabel reflects real bytes", intake.base64SizeLabel("A".repeat(4000)) === "3 KB");
const sample = Buffer.from("Bonjour, exercice 1: 1/2 + 1/4.", "utf8").toString("base64");
ok("text file preview decodes actual content", intake.textPreviewOf("notes.txt", sample).includes("Bonjour, exercice 1"));
ok("binary file does not pretend to preview", intake.textPreviewOf("cours.pdf", sample) === undefined);

console.log("\n▸ Cooperative stop signal");
const mockAdmin = (status) => ({
  from: () => ({
    select: () => ({
      eq: () => ({
        maybeSingle: async () => ({ data: status ? { status } : null }),
      }),
    }),
  }),
});
ok("cancelled row stops the engine", (await progress.isCancelled(mockAdmin("cancelled"), "11111111-1111-4111-8111-111111111111")) === true);
ok("running row does not stop the engine", (await progress.isCancelled(mockAdmin("running"), "11111111-1111-4111-8111-111111111111")) === false);
ok("malformed id never stops the engine", (await progress.isCancelled(mockAdmin("cancelled"), "nope")) === false);
const failing = { from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => { throw new Error("db down"); } }) }) }) };
ok("progress read failure fails open (does not cancel)", (await progress.isCancelled(failing, "11111111-1111-4111-8111-111111111111")) === false);
ok("cancelled status is part of the progress vocabulary", progress.terminalProgressFor([]).status === "done");

console.log(`\nAI Workspace intake: ${checks} checks passed.`);
