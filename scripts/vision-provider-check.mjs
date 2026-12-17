#!/usr/bin/env node
/* eslint-disable no-console */
/**
 * vision-provider-check.mjs — does the configured AI provider REALLY see?
 *
 * The assistant's image upload is only honest if the model receives the
 * pixels. This check sends a solid-colour PNG through the SAME request body
 * the assistant uses (OpenAI-style `image_url` content parts, built in
 * providerManager.bodyFor) and asks the model what colour it sees. A model
 * that answers with the colour saw the image; anything else means the vision
 * path is broken and the feature must not be claimed.
 *
 * Exit codes match the rest of the harness: 0 verified, 1 assertions failed,
 * 2 no key (unavailable — the honest state, not a silence).
 */

import { createRequire } from "node:module";
import Module from "node:module";
import path from "node:path";
import zlib from "node:zlib";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/* ── A real PNG, built here so the check is self-contained ───────────── */

function crc32(buf) {
  let c = ~0;
  for (let i = 0; i < buf.length; i += 1) {
    c ^= buf[i];
    for (let k = 0; k < 8; k += 1) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function solidPng(hex, size = 64) {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = Buffer.alloc(size * (1 + size * 3));
  for (let y = 0; y < size; y += 1) {
    const row = y * (1 + size * 3);
    raw[row] = 0; // filter none
    for (let x = 0; x < size; x += 1) {
      raw[row + 1 + x * 3] = r;
      raw[row + 2 + x * 3] = g;
      raw[row + 3 + x * 3] = b;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", zlib.deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const GREEN_PNG = solidPng("16a34a", 64);
const GREEN_DATA_URI = `data:image/png;base64,${GREEN_PNG.toString("base64")}`;

/* ── Load the REAL provider manager (same loader style as live-provider-check) ── */

const original = Module._load;
Module._load = function (request) {
  if (request === "server-only" || request === "next/cache" || request === "next/headers") return {};
  return original.apply(this, arguments);
};
function load(file) {
  const resolved = path.resolve(REPO_ROOT, file);
  const m = new Module(resolved);
  m.filename = resolved;
  m.paths = Module._nodeModulePaths(path.dirname(resolved));
  m._compile(
    ts.transpileModule(readFileSync(resolved, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    resolved,
  );
  return m.exports;
}
const providersMod = load("src/lib/ai/providers.ts");
// The manager also imports ./agents/roles for the privacy filter — load the
// real module (same sequence as live-provider-check) so this probe exercises
// the shipping request path, not a lookalike.
Module._load = function (request, parent) {
  if (request === "./providers") return providersMod;
  return original.apply(this, arguments);
};
const rolesMod = load("src/lib/ai/agents/roles.ts");
Module._load = function (request, parent) {
  if (request === "./providers") return providersMod;
  if (request === "./agents/roles") return rolesMod;
  return original.apply(this, arguments);
};
const manager = load("src/lib/ai/providerManager.ts");
Module._load = original;
const { generateWithProviders } = manager;

const out = { suite: "vision-provider-check", checks: [], summary: {} };
const record = (name, passed, detail) => {
  out.checks.push({ name, passed, detail });
  console.log(`  ${passed ? "✓" : "✗"} ${name}${detail ? ` — ${detail}` : ""}`);
};

// Key presence — the same env vocabulary the live provider check uses
// (presence only; never the value).
const KEY_NAMES = ["AI_CORE_ARENA_API_KEY", "ARENA_API_KEY"];
const configured = KEY_NAMES.filter((n) => process.env[n] && process.env[n].trim());

if (!configured.length) {
  out.summary = { conclusion: "unavailable", reason: "no provider key configured in this job" };
  console.log("vision-provider-check: UNAVAILABLE — no provider key. This is the honest state.");
  console.log(JSON.stringify(out.summary));
  process.exit(2);
}

console.log("Vision probe (real provider, real image_url wire):");
record("provider", true, `key present: ${configured.join(", ")}`);

let reply = "";
let errorDetail = "";
try {
  const result = await generateWithProviders(
    {
      system: "You are a careful visual assistant. Answer with exactly one word.",
      user: "What colour is this image? Answer with one word.",
      images: [GREEN_DATA_URI],
      purpose: "planner",
      timeoutMs: 45_000,
      retries: 1,
      containsStudentData: false,
    },
    process.env,
  );
  reply = String(result?.text ?? result?.content ?? result ?? "").trim();
} catch (err) {
  errorDetail = err instanceof Error ? err.message : String(err);
}

const sawColour = /\b(green|vert|verde)\b/i.test(reply);
record(
  "vision: the model describes the pixels it received",
  sawColour,
  reply ? `reply: ${JSON.stringify(reply.slice(0, 120))}` : `no reply — ${errorDetail}`,
);

out.summary = {
  conclusion: sawColour ? "verified" : "failed",
  configured,
  reply: reply.slice(0, 200),
  checks: out.checks.map((c) => ({ name: c.name, passed: c.passed })),
};
console.log(`\nvision-provider-check: ${out.checks.filter((c) => c.passed).length}/${out.checks.length} checks passed.`);
console.log(JSON.stringify(out.summary));
process.exit(sawColour ? 0 : 1);
