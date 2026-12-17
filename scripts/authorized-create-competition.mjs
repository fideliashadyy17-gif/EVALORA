#!/usr/bin/env node
/**
 * ONE-SHOT driver for the single authorized production creation (Mission 6).
 *
 * WHAT THIS IS
 *
 * A genuine Model Context Protocol client that performs EXACTLY ONE creation on
 * the deployed EVALORA assistant execution path: the `create_competition` tool
 * of https://evalora-edu.online/api/mcp, called with the parameters the
 * authorization fixed, verbatim:
 *
 *   title       "Mathematics Challenge – Grade 4"   (en dash, exactly)
 *   category    "Mathematics"
 *   grade_label "CE2"          (must resolve to the real Oak class record)
 *   visibility  "private"
 *   phases      exactly one: title "Mathematics Challenge", max_questions 20
 *
 * The tool itself creates the draft status, the 20 generated questions, their
 * paper links and the closed registration — none of that is passed here, and
 * nothing else is created. Publishing and opening registration are never called.
 *
 * FAILURE POLICY (from the authorization)
 *
 * One attempt. No retries, ever — not with the same parameters and not with
 * alternative ones. If the creation fails, this process records what the server
 * said and exits non-zero. It never fabricates a success, never works around a
 * refusal, and never deletes or edits production data afterwards.
 *
 * BEFORE WRITING it verifies, through `get_org_context`, that the acting
 * organization's class catalogue contains "CE2" and records which organization
 * the credential acts for. AFTER the attempt it reads the result back through a
 * DIFFERENT tool (`list_competitions` / `get_competition`) and publishes the
 * identifiers so the rows can be checked independently against Postgres.
 *
 * WHERE THE CREDENTIAL COMES FROM
 *
 * `EVALORA_AGENT_TOKEN`, and nothing else. This process never mints one and
 * never prints one: every output passes through `redact()`, and a final sweep
 * aborts the run if the token appears anywhere in the report.
 */

import { writeFileSync } from "node:fs";

const BASE_URL = (process.env.EVALORA_BASE_URL || "https://evalora-edu.online").replace(/\/+$/, "");
const MCP_URL = `${BASE_URL}/api/mcp`;
const TOKEN = process.env.EVALORA_AGENT_TOKEN ?? "";
const REPORT_PATH = process.env.EVALORA_REPORT_PATH ?? "authorized-creation-report.json";

/** The one authorized creation. Fixed constants — no parameter is ever varied. */
const OAK_ORGANIZATION_ID = "0a400000-0000-4000-8000-000000000001";
const OAK_CE2_CLASS_ID = "0a400000-0000-4000-8000-000000000104";
const EXACT_TITLE = "Mathematics Challenge \u2013 Grade 4";
const SPEC_ARGS = {
  title: EXACT_TITLE,
  category: "Mathematics",
  grade_label: "CE2",
  visibility: "private",
  phases: [{ title: "Mathematics Challenge", max_questions: 20 }],
};

/* ── Secret hygiene: everything printed or written passes through redact(). ── */

const secrets = [];
function secret(value) {
  if (typeof value === "string" && value.length >= 8) secrets.push(value);
  return value;
}
if (TOKEN) secret(TOKEN);

function redact(text) {
  let out = String(text);
  for (const value of secrets) {
    if (value) out = out.split(value).join("<redacted>");
  }
  return out;
}

const log = [];
function say(line) {
  const safe = redact(line);
  log.push(safe);
  console.log(safe);
}

/* ── MCP transport (streamable HTTP, JSON-RPC 2.0, stateless) ── */

let sessionId = null;
let nextId = 1;

async function rpc(method, params, { notification = false, timeoutMs = 60_000 } = {}) {
  const body = notification
    ? { jsonrpc: "2.0", method, params }
    : { jsonrpc: "2.0", id: nextId++, method, params };
  const headers = {
    "content-type": "application/json",
    accept: "application/json, text/event-stream",
    "mcp-protocol-version": "2025-06-18",
  };
  if (TOKEN) headers.authorization = `Bearer ${TOKEN}`;
  if (sessionId) headers["mcp-session-id"] = sessionId;

  const response = await fetch(MCP_URL, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  const returnedSession = response.headers.get("mcp-session-id");
  if (returnedSession) sessionId = returnedSession;

  const text = await response.text();
  const contentType = response.headers.get("content-type") ?? "";
  let payload = null;
  if (text && contentType.includes("text/event-stream")) {
    const dataLine = text
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trim())
      .filter(Boolean)
      .pop();
    if (dataLine) {
      try {
        payload = JSON.parse(dataLine);
      } catch {
        payload = null;
      }
    }
  } else if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = null;
    }
  }
  return { status: response.status, payload, body: text };
}

async function callTool(name, args = {}, timeoutMs = 60_000) {
  const response = await rpc("tools/call", { name, arguments: args }, { timeoutMs });
  const result = response.payload?.result;
  const isError = Boolean(result?.isError) || Boolean(response.payload?.error);
  const text = (result?.content ?? [])
    .filter((part) => part.type === "text")
    .map((part) => part.text)
    .join("\n");
  const structured = result?.structuredContent ?? response.payload?.error ?? null;
  return { isError, text, structured, status: response.status };
}

function parseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/* ── The run ── */

const report = {
  run: {
    base_url: BASE_URL,
    utc: new Date().toISOString(),
    exact_title: EXACT_TITLE,
    spec_arguments: SPEC_ARGS,
  },
  preflight: {},
  creation: null,
  readback: null,
  outcome: "not-run",
};

function finish(outcome, exitCode) {
  report.outcome = outcome;
  const json = redact(JSON.stringify(report, null, 2));
  if (json.includes("evalora_") && secrets.some((s) => json.includes(s))) {
    console.error("ABORT: a secret reached the report; refusing to write it.");
    process.exit(3);
  }
  writeFileSync(REPORT_PATH, json + "\n");
  say(`OUTCOME ${outcome} — report written to ${REPORT_PATH}`);
  // GitHub check annotation + step summary: the outcome stays readable from the
  // Actions API and the run page even where log hosts are unreachable.
  console.log(`${exitCode === 0 ? "::notice" : "::error"}::authorized-creation outcome=${outcome} (full report in the run artifact)`);
  if (process.env.GITHUB_STEP_SUMMARY) {
    try {
      writeFileSync(process.env.GITHUB_STEP_SUMMARY, `## Authorized creation — ${outcome}\n\n\`\`\`json\n${json}\n\`\`\`\n`);
    } catch {
      /* summary is best-effort */
    }
  }
  process.exit(exitCode);
}

async function main() {
  if (!TOKEN) {
    report.preflight.token_present = false;
    say("EVALORA_AGENT_TOKEN is not set; nothing can be authorized.");
    return finish("aborted-no-token", 2);
  }
  report.preflight.token_present = true;
  say(`agent token loaded (${TOKEN.length} characters, prefix ${TOKEN.slice(0, 12)}…)`);

  // Deployment sanity (read-only).
  try {
    const health = await fetch(`${BASE_URL}/api/health`, { signal: AbortSignal.timeout(15_000) }).then((r) => r.json());
    report.preflight.deployment_commit = health?.build?.commit ?? null;
    say(`deployment healthy, commit ${report.preflight.deployment_commit}`);
  } catch (error) {
    say(`health check skipped: ${error.message}`);
  }

  // MCP handshake.
  const init = await rpc("initialize", {
    protocolVersion: "2025-06-18",
    capabilities: {},
    clientInfo: { name: "authorized-competition-creation", version: "1.0.0" },
  });
  if (init.status !== 200 || !init.payload?.result?.serverInfo) {
    say(`MCP initialize failed: HTTP ${init.status}`);
    return finish("aborted-handshake", 2);
  }
  await rpc("notifications/initialized", undefined, { notification: true });
  say(`MCP handshake ok: ${init.payload.result.serverInfo.name} v${init.payload.result.serverInfo.version}`);

  const list = await rpc("tools/list");
  const toolNames = (list.payload?.result?.tools ?? []).map((tool) => tool.name);
  report.preflight.create_competition_offered = toolNames.includes("create_competition");
  say(`tools/list: ${toolNames.length} tools; create_competition offered = ${report.preflight.create_competition_offered}`);

  // Permission-surface probe. tools/list is filtered by exactly the two checks
  // the creation will meet — the agent allowlist and the owner's RBAC — so the
  // offered tools prove the credential can complete the WHOLE operation,
  // including the handler's inner authoring (paper + 20 questions):
  //   get_org_context  -> dashboard.view
  //   list/get_competition -> competitions.view   (the read-backs)
  //   create_competition   -> competitions.create (the tool gate)
  //   create_quiz          -> quizzes.create       (paper authoring inside)
  //   create_question/generate_question -> questions.create (the 20 questions)
  // Anything missing means the handler would fail mid-creation, so the run
  // stops BEFORE the one authorized write rather than burning it.
  const requiredTools = ["get_org_context", "list_competitions", "get_competition", "create_competition", "create_quiz"];
  const missingTools = requiredTools.filter((name) => !toolNames.includes(name));
  const questionsTool = toolNames.includes("create_question")
    ? "create_question"
    : toolNames.includes("generate_question")
      ? "generate_question"
      : null;
  if (!questionsTool) missingTools.push("create_question|generate_question (questions.create)");
  report.preflight.permission_tools_missing = missingTools;
  say(`permission surface via tools/list: ${missingTools.length ? `MISSING ${missingTools.join(", ")}` : "complete"}`);
  if (missingTools.length) {
    say("ABORT: this credential's granted permissions cannot complete the creation end to end (it must also author the paper and the 20 questions); no write is attempted.");
    return finish("aborted-precondition-permissions", 2);
  }

  // BEFORE WRITING: which organization does this credential act for, and does
  // its class catalogue contain a class literally named "CE2"?
  const context = await callTool("get_org_context", {});
  const contextJson = parseJson(context.text);
  const actingOrgId = contextJson?.organization?.id ?? null;
  const classEntries = (contextJson?.classes ?? []).map((c) => ({
    id: c.id ?? null,
    name: c.name ?? c.label ?? String(c),
  }));
  const ce2Entry = classEntries.find((c) => c.name === "CE2") ?? null;
  report.preflight.acting_organization_id = actingOrgId;
  report.preflight.acting_organization_name = contextJson?.organization?.name ?? null;
  report.preflight.acting_class_labels = classEntries.map((c) => c.name);
  report.preflight.ce2_entry = ce2Entry;
  report.preflight.ce2_in_acting_catalogue = Boolean(ce2Entry);
  report.preflight.acting_org_is_oak = actingOrgId === OAK_ORGANIZATION_ID;
  report.preflight.oak_expected_class_id = OAK_CE2_CLASS_ID;
  // The authorization's precondition, enforced rather than merely recorded:
  // "Before writing, verify that CE2 resolves to the actual Oak class record."
  // If it does not, there is nothing legitimate to write against, and the run
  // stops here WITHOUT attempting the creation — a wrong-org or wrong-class
  // attempt must never be the one authorized write.
  report.preflight.ce2_resolves_to_oak_record =
    Boolean(ce2Entry) &&
    actingOrgId === OAK_ORGANIZATION_ID &&
    (ce2Entry.id === null || ce2Entry.id === OAK_CE2_CLASS_ID);
  say(
    `acting organization ${report.preflight.acting_organization_name} (${actingOrgId}); ` +
      `CE2 entry = ${JSON.stringify(ce2Entry)}; resolves to Oak record = ${report.preflight.ce2_resolves_to_oak_record}`,
  );
  if (!report.preflight.ce2_resolves_to_oak_record) {
    say("ABORT: the precondition 'CE2 resolves to the actual Oak class record' is not met on this credential; no write is attempted.");
    return finish("aborted-precondition-ce2", 2);
  }

  // Duplicate guard: the authorization is for EXACTLY ONE competition. If one
  // with the exact title already exists anywhere in the acting organization,
  // creating another would be a duplicate — so this run stops without writing.
  const before = await callTool("list_competitions", {});
  const beforeJson = parseJson(before.text);
  const existing = (beforeJson?.competitions ?? beforeJson ?? []).filter?.(
    (c) => c.title === EXACT_TITLE,
  ) ?? [];
  report.preflight.duplicate_title_already_present = existing.length > 0;
  if (existing.length > 0) {
    say(`ABORT: a competition titled "${EXACT_TITLE}" already exists (${existing.map((c) => c.id).join(", ")}); creating another would duplicate it.`);
    return finish("aborted-would-duplicate", 2);
  }

  // ── THE one authorized creation. Exactly one attempt, no retry below. ──
  say(`create_competition attempt 1/1 with: ${JSON.stringify(SPEC_ARGS)}`);
  const created = await callTool("create_competition", SPEC_ARGS, 600_000);
  report.creation = {
    attempted: true,
    arguments: SPEC_ARGS,
    is_error: created.isError,
    http_status: created.status,
    result_text: created.text,
    structured: created.structured,
  };
  say(`create_competition -> isError=${created.isError} :: ${redact(created.text).slice(0, 2000)}`);

  const createdJson = parseJson(created.text);
  const competitionId = createdJson?.id ?? createdJson?.competition?.id ?? created.structured?.id ?? null;

  // AFTER THE ATTEMPT: read back through DIFFERENT tools, whatever happened.
  const after = await callTool("list_competitions", {});
  const afterJson = parseJson(after.text);
  const found = (afterJson?.competitions ?? afterJson ?? []).filter?.((c) => c.title === EXACT_TITLE) ?? [];
  report.readback = {
    tool: "list_competitions",
    competitions_with_exact_title: found,
  };
  if (competitionId) {
    const one = await callTool("get_competition", { id: competitionId });
    report.readback.get_competition = { is_error: one.isError, text: one.text, structured: one.structured };
  }
  say(`read-back: ${found.length} competition(s) titled "${EXACT_TITLE}" now listed.`);

  if (created.isError) return finish("failed", 1);
  if (found.length !== 1) return finish("failed-readback-mismatch", 1);
  return finish("created", 0);
}

main().catch((error) => {
  say(`driver error: ${error?.message ?? error}`);
  finish("failed-exception", 1);
});
