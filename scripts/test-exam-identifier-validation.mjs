/**
 * Regression guard for the identifier validation that broke production.
 *
 * On 2026-12-06 a real candidate could not have a single answer confirmed by
 * the server: every `POST /api/exam/save` returned `400 Invalid request.` The
 * cause was not the database (the save RPC returns `ok: true` when called
 * directly) and not the network (the presence heartbeat kept writing), but the
 * request-body schema: Zod 4's `.uuid()` rejects any id whose RFC 4122 version
 * and variant bits are not valid, while PostgreSQL's `uuid` type — and this
 * database — happily store ids without them. The ABACUS competition paper was
 * built from ids of exactly that kind, so every question id failed validation
 * before the route ever reached the database. The same check rejected the
 * competition's `exam_id` on `POST /api/livekit/token`, which is why video
 * supervision could not connect either.
 *
 * This suite asserts the shipped rule, not a copy of it: `src/lib/ids.ts` is
 * transpiled and loaded exactly as the application loads it.
 */
import { execSync } from "node:child_process";
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import ts from "typescript";

const outDir = "/tmp/evalora-ids-test";
execSync(`rm -rf ${outDir} && mkdir -p ${outDir}`);
execSync(`ln -sfn "$(pwd)/node_modules" ${outDir}/node_modules`);

const source = readFileSync("src/lib/ids.ts", "utf8");
const emitted = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const modulePath = path.join(outDir, "ids.cjs");
writeFileSync(modulePath, emitted);
const require = createRequire(import.meta.url);
const { uuidSchema, isUuidShape } = require(modulePath);

let failures = 0;
function check(name, condition) {
  if (condition) {
    console.log(`  ok   ${name}`);
  } else {
    failures += 1;
    console.error(`  FAIL ${name}`);
  }
}

/** Ids that exist in the production database and must keep working. */
const STORED_IDS = [
  // ABACUS competition examination and its paper (version/variant bits absent)
  "526855ba-0a0e-747b-2bb5-a1690be88fc7",
  "f45bd42e-4785-c3f1-fc9d-011718483bfe",
  "ef44042a-8c5c-eb33-346f-ff911ec806f9",
  "00eeabe8-4283-a76b-d88a-1e33479683fd",
  "2d2ac340-9585-466b-4b1c-e4d4553f77e0",
  // ids minted by gen_random_uuid() (version 4)
  "66537ff9-64b2-44ca-96a3-8a337be7cea4",
  "754b2171-caa1-4954-97e8-c772f32cf929",
];

const REJECTED = [
  "",
  "   ",
  "not-a-uuid",
  "123",
  "00000000-0000-0000-0000-00000000000", // 11 hex in the last group
  "00000000000000000000000000000000", // no dashes
  "526855ba-0a0e-747b-2bb5-a1690be88fc7' or '1'='1",
  "526855ba-0a0e-747b-2bb5-a1690be88fcg", // non-hex digit
  null,
  undefined,
  42,
];

console.log("Stored identifiers are accepted");
for (const id of STORED_IDS) {
  check(`${id} parses`, uuidSchema.safeParse(id).success && isUuidShape(id));
}

console.log("Malformed identifiers are still rejected");
for (const value of REJECTED) {
  check(`${JSON.stringify(value)} rejected`, !uuidSchema.safeParse(value).success && !isUuidShape(value));
}

// A silently reintroduced strict check anywhere in the application is the exact
// regression this file exists to catch.
console.log("No route reintroduces the strict Zod uuid check");
const offenders = [];
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(ts|tsx)$/.test(entry.name) && entry.name !== "ids.ts") {
      const text = readFileSync(full, "utf8");
      if (/\.uuid\(\s*\)|z\.uuid\(/.test(text)) offenders.push(full);
    }
  }
}
walk("src");
check(`no strict uuid() call sites in src (found ${offenders.length})`, offenders.length === 0);

if (failures) {
  console.error(`\n${failures} identifier-validation check(s) failed.`);
  process.exit(1);
}
console.log("\nAll identifier-validation checks passed.");
