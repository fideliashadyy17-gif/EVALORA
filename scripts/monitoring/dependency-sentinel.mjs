#!/usr/bin/env node
// EVALORA weekly dependency vulnerability sentinel.
//
// Policy (deliberate, documented — not a blind `npm audit fix --force`):
//   * PRODUCTION dependencies (`npm audit --omit=dev`): any HIGH or CRITICAL
//     advisory FAILS the gate (these packages ship to Vercel / the browser).
//     MODERATE/LOW are reported as WARN for triage.
//   * DEVELOPMENT-ONLY dependencies (lint, test, build tooling): HIGH/CRITICAL
//     advisories are WARN, listed with their fix availability, because they do
//     not execute on user data in production — but they are never hidden.
//   * An audit that cannot run or parse is a FAIL, never a silent pass.
//
// Every finding must still be triaged for real exploitability before a major
// upgrade is forced (see docs/SECURITY_MONITORING.md).
import { spawnSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export function parseAuditJson(stdout, { stderr = "", status = 0, omitDev = false } = {}) {
  const label = `npm audit ${omitDev ? "--omit=dev " : ""}`;
  let report = null;
  try { report = JSON.parse(stdout ?? ""); } catch { /* handled below */ }
  // `npm audit` can exit non-zero with a VALID JSON error envelope (registry
  // unreachable, auth failure). Without metadata that must never count as 0.
  if (!report || typeof report !== "object" || !report.metadata || typeof report.metadata.vulnerabilities !== "object" || typeof report.vulnerabilities !== "object") {
    return { report: null, error: `${label}did not return a usable audit report (exit ${status}): ${(stderr || stdout || "").slice(0, 300)}` };
  }
  return { report, error: null };
}

export function runNpmAudit(omitDev = false) {
  const args = ["audit", "--json"];
  if (omitDev) args.push("--omit=dev");
  const proc = spawnSync("npm", args, { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
  // npm audit exits 1 when vulnerabilities exist; that is data, not a crash.
  return parseAuditJson(proc.stdout, { stderr: proc.stderr ?? "", status: proc.status, omitDev });
}

const SEVERITIES = ["critical", "high", "moderate", "low", "info"];

export function evaluateAudit({ prod, all, prodError = null, allError = null }) {
  const findings = [];
  if (prodError) findings.push({ severity: "FAIL", message: `production audit unavailable: ${prodError}` });
  if (allError) findings.push({ severity: "FAIL", message: `full audit unavailable: ${allError}` });
  const prodCounts = Object.fromEntries(SEVERITIES.map((s) => [s, prod?.metadata?.vulnerabilities?.[s] ?? 0]));
  const allCounts = Object.fromEntries(SEVERITIES.map((s) => [s, all?.metadata?.vulnerabilities?.[s] ?? 0]));
  const devCounts = Object.fromEntries(SEVERITIES.map((s) => [s, Math.max(0, allCounts[s] - prodCounts[s])]));

  if (prodCounts.critical > 0 || prodCounts.high > 0) {
    findings.push({ severity: "FAIL", message: `PRODUCTION dependency vulnerabilities: critical=${prodCounts.critical}, high=${prodCounts.high}` });
  }
  if (prodCounts.moderate > 0 || prodCounts.low > 0) {
    findings.push({ severity: "WARN", message: `production moderate/low advisories: moderate=${prodCounts.moderate}, low=${prodCounts.low}` });
  }
  if (devCounts.critical > 0 || devCounts.high > 0 || devCounts.moderate > 0) {
    findings.push({ severity: "WARN", message: `development-only advisories: critical=${devCounts.critical}, high=${devCounts.high}, moderate=${devCounts.moderate}` });
  }

  const packages = [];
  for (const [scope, report] of [["production", prod], ["development/all", all]]) {
    for (const [name, vuln] of Object.entries(report?.vulnerabilities ?? {})) {
      if (!["critical", "high", "moderate"].includes(vuln.severity)) continue;
      const advisories = (vuln.via ?? []).filter((v) => typeof v === "object").map((v) => ({ title: v.title, url: v.url, severity: v.severity, range: v.range }));
      const fix = vuln.fixAvailable === true ? "npm audit fix" : vuln.fixAvailable ? `targeted upgrade: ${vuln.fixAvailable.name}@${vuln.fixAvailable.version}${vuln.fixAvailable.isSemVerMajor ? " (SEMVER-MAJOR — triage required)" : ""}` : "no upstream fix yet";
      packages.push({ scope, name, severity: vuln.severity, direct: vuln.isDirect, range: vuln.range, fix, advisories });
    }
  }
  const failed = findings.some((f) => f.severity === "FAIL");
  return {
    failed,
    prodCounts,
    devCounts,
    findings: findings.length ? findings : [{ severity: "PASS", message: "0 known vulnerability in production and development dependencies" }],
    packages,
  };
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const outIndex = process.argv.indexOf("--out");
  const out = outIndex >= 0 ? process.argv[outIndex + 1] : null;
  const { report: prod, error: prodError } = runNpmAudit(true);
  const { report: all, error: allError } = runNpmAudit(false);
  const result = evaluateAudit({ prod, all, prodError, allError });
  for (const f of result.findings) console.log(`${f.severity} ${f.message}`);
  for (const p of result.packages) {
    console.log(`  · [${p.scope}] ${p.name} (${p.severity}${p.direct ? ", direct" : ", transitive"}) ${p.range} → ${p.fix}`);
    for (const a of p.advisories) console.log(`      ${a.title} — ${a.url}`);
  }
  const md = [
    "## Weekly dependency security audit",
    "",
    `- Production: ${SEVERITIES.map((s) => `${s}=${result.prodCounts[s]}`).join(", ")}`,
    `- Development-only: ${SEVERITIES.map((s) => `${s}=${result.devCounts[s]}`).join(", ")}`,
    `- Verdict: **${result.failed ? "FAIL" : "PASS"}**`,
    "",
    ...result.findings.map((f) => `- **${f.severity}** ${f.message}`),
    "",
    ...(result.packages.length ? ["| Scope | Package | Severity | Range | Remediation |", "|---|---|---|---|---|", ...result.packages.map((p) => `| ${p.scope} | \`${p.name}\` | ${p.severity} | \`${p.range}\` | ${p.fix} |`)] : []),
    "",
  ].join("\n");
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, JSON.stringify(result, null, 2));
    writeFileSync(out.replace(/\.json$/, ".md"), md);
  }
  if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, md, { flag: "a" });
  console.log(`DEPENDENCY SENTINEL: ${result.failed ? "FAIL" : "PASS"}`);
  if (result.failed) process.exitCode = 1;
}
