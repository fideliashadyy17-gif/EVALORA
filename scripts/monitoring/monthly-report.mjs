#!/usr/bin/env node
// Monthly monitoring evidence report — summarises the ACTUAL GitHub Actions
// history of the daily/weekly/monthly security workflows over a window.
//
// It deliberately labels the daily sentinel success ratio as a *probe success
// ratio*, never as a contractual uptime SLA. Runs that never executed are
// reported as NOT RUN so a missing schedule can never look like a green month.
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pathToFileURL } from "node:url";

export const MONITORED_WORKFLOWS = [
  { file: "security-daily.yml", label: "Daily production & application security" },
  { file: "security-weekly.yml", label: "Weekly dependencies & full regression" },
  { file: "security-monthly.yml", label: "Monthly Supabase/RLS/MFA/access review" },
];

export function buildMonthlyReport({ runsByWorkflow, days = 30, now = new Date(), repository = "fideliashadyy17-gif/EVALORA" }) {
  const start = new Date(now.getTime() - days * 86_400_000);
  const sections = [];
  let totalRuns = 0;
  let totalFailures = 0;
  for (const wf of MONITORED_WORKFLOWS) {
    const runs = (runsByWorkflow[wf.file] ?? []).filter((r) => Date.parse(r.created_at) >= start.getTime());
    const scheduled = runs.filter((r) => r.event === "schedule");
    const failed = runs.filter((r) => r.status === "completed" && !["success", "skipped", "neutral"].includes(r.conclusion));
    const succeeded = runs.filter((r) => r.conclusion === "success");
    // Only scheduled executions measure the recurring probe. PR/push validation
    // runs are reported separately and can never masquerade as uptime (or downtime).
    const scheduledSucceeded = scheduled.filter((r) => r.conclusion === "success").length;
    totalRuns += runs.length;
    totalFailures += failed.length;
    sections.push({
      ...wf,
      runs: runs.length,
      scheduledRuns: scheduled.length,
      scheduledSucceeded,
      succeeded: succeeded.length,
      failed: failed.length,
      probeRatio: scheduled.length ? `${Math.round((scheduledSucceeded / scheduled.length) * 100)}%` : "NOT RUN",
      lastRun: runs[0] ? { at: runs[0].created_at, conclusion: runs[0].conclusion, url: runs[0].html_url } : null,
      lastScheduledRun: scheduled[0] ? { at: scheduled[0].created_at, conclusion: scheduled[0].conclusion, url: scheduled[0].html_url } : null,
      failures: failed.slice(0, 10).map((r) => ({ at: r.created_at, conclusion: r.conclusion, url: r.html_url, event: r.event })),
    });
  }
  const md = [
    `# EVALORA — Monthly security monitoring report (${start.toISOString().slice(0, 10)} → ${now.toISOString().slice(0, 10)})`,
    "",
    `Repository: \`${repository}\` · Generated: ${now.toISOString()} · Window: ${days} days`,
    "",
    "> The ratios below are CI probe success ratios from real workflow runs, not a contractual uptime SLA. `NOT RUN` means no execution was recorded in the window.",
    "",
    "| Workflow | Runs all events (scheduled) | Success | Failures | Scheduled probe success ratio | Last scheduled run |",
    "|---|---:|---:|---:|---:|---|",
    ...sections.map((s) => `| ${s.label} (\`${s.file}\`) | ${s.runs} (${s.scheduledRuns}) | ${s.succeeded} | ${s.failed} | ${s.probeRatio} | ${s.lastScheduledRun ? `[${s.lastScheduledRun.conclusion} — ${s.lastScheduledRun.at.slice(0, 16)}](${s.lastScheduledRun.url})` : "NOT RUN"} |`),
    "",
    "## Failures to review (evidence links)",
    "",
    ...(totalFailures === 0 ? ["- None recorded in this window."] : sections.flatMap((s) => s.failures.map((f) => `- **${s.file}** — ${f.at} (${f.event}, ${f.conclusion}) : ${f.url}`))),
    "",
    "## Operator checklist for this month",
    "",
    "- [ ] Review the Supabase drift report (`supabase-drift` artifact) or complete the manual SQL baseline procedure if the Management API credential is not configured.",
    "- [ ] Re-verify privileged TOTP enrollment for every Super Admin and organisation owner (mandatory since the grace deadline).",
    "- [ ] Review RLS policy / RPC / bucket diffs and re-baseline only intended changes through a PR.",
    "- [ ] Review storage security: private buckets still private, MIME/size ceilings, public-media versioned URLs and CDN cache behaviour after deletion.",
    "- [ ] Review GitHub Dependabot / secret-scanning posture and Vercel deployment settings for unexpected changes.",
    "",
  ].join("\n");
  return { markdown: md, sections, totalRuns, totalFailures };
}

export async function fetchRuns({ repository, file, sinceIso, token, fetchImpl = fetch, maxPages = 5 }) {
  const runs = [];
  for (let page = 1; page <= maxPages; page += 1) {
    const url = `https://api.github.com/repos/${repository}/actions/workflows/${file}/runs?created=${encodeURIComponent(`>=${sinceIso}`)}&per_page=100&page=${page}`;
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(30_000), headers: { Authorization: `Bearer ${token}`, Accept: "application/vnd.github+json" } });
    if (!res.ok) throw new Error(`GitHub runs API failed for ${file}: HTTP ${res.status}`);
    const batch = (await res.json()).workflow_runs ?? [];
    runs.push(...batch);
    if (batch.length < 100) break;
  }
  return runs;
}

const isMain = process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const arg = (flag, fallback) => { const i = argv.indexOf(flag); return i >= 0 ? argv[i + 1] : fallback; };
  const days = Number(arg("--days", "30"));
  const out = arg("--out", "logs/monthly-security-report.md");
  const repository = arg("--repo", process.env.GITHUB_REPOSITORY ?? "fideliashadyy17-gif/EVALORA");
  const token = process.env.GITHUB_TOKEN ?? "";
  if (!token) {
    console.error("::error::GITHUB_TOKEN is required to read the workflow run history.");
    process.exit(1);
  }
  try {
    const now = new Date();
    const sinceIso = new Date(now.getTime() - days * 86_400_000).toISOString();
    const entries = await Promise.all(MONITORED_WORKFLOWS.map(async (wf) => [wf.file, await fetchRuns({ repository, file: wf.file, sinceIso, token })]));
    const report = buildMonthlyReport({ runsByWorkflow: Object.fromEntries(entries), days, now, repository });
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, report.markdown);
    if (process.env.GITHUB_STEP_SUMMARY) writeFileSync(process.env.GITHUB_STEP_SUMMARY, report.markdown, { flag: "a" });
    console.log(`MONTHLY SECURITY REPORT written to ${out} (${report.totalRuns} runs, ${report.totalFailures} failures in ${days}d)`);
  } catch (error) {
    console.error(`::error::${error?.message ?? error}`);
    process.exit(1);
  }
}
