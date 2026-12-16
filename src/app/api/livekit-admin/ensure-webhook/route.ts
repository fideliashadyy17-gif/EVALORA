/**
 * EPHEMERAL LiveKit project-webhook configuration helper (M10).
 *
 * LiveKit Cloud's project webhook settings are only reachable through the
 * cloud management API, and this deployment's server already holds the only
 * credentials that API accepts — so configuration runs HERE, server-side,
 * with the API key/secret never leaving the process. The caller (an
 * operator-driven automation pass) supplies a fixed setup token; the action
 * itself is idempotent and can only ever point the webhook at EVALORA's own
 * signature-verified endpoint.
 *
 * This route is REMOVED from the repository as soon as the webhook is
 * confirmed (see the M10 delivery report) — it is not a permanent surface.
 *
 * Response bodies never include keys or secrets: only statuses, the chosen
 * project id, and webhook id/name/url (all pointed at our own endpoint).
 */
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const SETUP_TOKEN = "m10-c41e9b7f0a52d8e6";
const HOOK_URL = "https://evalora-edu.online/api/livekit/webhook";
// Egress lifecycle events arrive through the per-request webhooks attached
// to each StartEgress call; the project webhook carries room/participant/
// track events only, so egress deliveries are not duplicated.
const EGRESS_EVENTS = [
  "egress_started",
  "egress_updated",
  "egress_ended",
  "egress_error",
  "egress_aborted",
];

type LkResult = { status: number; json: unknown; text: string };

async function lkCall(host: string, path: string, init?: RequestInit): Promise<LkResult> {
  const key = (process.env.LIVEKIT_API_KEY ?? "").trim();
  const secret = (process.env.LIVEKIT_API_SECRET ?? "").trim();
  const res = await fetch(`https://${host}${path}`, {
    ...init,
    headers: {
      authorization: `Basic ${Buffer.from(`${key}:${secret}`).toString("base64")}`,
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    /* non-JSON body */
  }
  return { status: res.status, json, text: text.slice(0, 300) };
}

async function ensureWebhook(): Promise<Record<string, unknown>> {
  const hosts = ["beta-api.livekit.cloud", "api.livekit.cloud"];
  const attempts: Array<{ host: string; status: number; body: string }> = [];
  let projects: LkResult | null = null;
  let usedHost = "";
  for (const host of hosts) {
    const r = await lkCall(host, "/v0/projects");
    attempts.push({ host, status: r.status, body: r.status >= 200 && r.status < 300 ? "" : r.text.slice(0, 160) });
    if (r.status >= 200 && r.status < 300) {
      projects = r;
      usedHost = host;
      break;
    }
  }
  if (!projects) {
    return { ok: false, stage: "projects", attempts };
  }
  if (projects.status < 200 || projects.status >= 300) {
    return { ok: false, stage: "projects", host: usedHost, status: projects.status, body: projects.text };
  }
  const list = (projects.json ?? {}) as Record<string, unknown>;
  const arr = (Array.isArray(list.projects) ? list.projects : Array.isArray(list) ? list : []) as Array<{
    id?: string;
    name?: string;
  }>;
  const project = arr[0];
  if (!project?.id) return { ok: false, stage: "projects", host: usedHost, count: arr.length, body: projects.text };
  const projectId = project.id;

  const existing = await lkCall(usedHost, `/v0/projects/${projectId}/webhooks`);
  const exList = ((): Array<{ id?: string; url?: string; name?: string }> => {
    const body = (existing.json ?? {}) as Record<string, unknown>;
    if (Array.isArray(body.webhooks)) return body.webhooks as Array<{ id?: string; url?: string; name?: string }>;
    if (Array.isArray(body)) return body as Array<{ id?: string; url?: string; name?: string }>;
    if (Array.isArray(body.items)) return body.items as Array<{ id?: string; url?: string; name?: string }>;
    return [];
  })();
  let hook = exList.find((w) => w.url === HOOK_URL);
  let created = false;
  if (!hook && existing.status >= 200 && existing.status < 300) {
    const create = await lkCall(usedHost, `/v0/projects/${projectId}/webhooks`, {
      method: "POST",
      body: JSON.stringify({
        name: "evalora-live-class",
        url: HOOK_URL,
        signingKey: (process.env.LIVEKIT_API_KEY ?? "").trim(),
        filterParams: { excludeEvents: EGRESS_EVENTS },
      }),
    });
    if (create.status < 200 || create.status >= 300) {
      return {
        ok: false,
        stage: "create",
        host: usedHost,
        projectId,
        status: create.status,
        listStatus: existing.status,
        body: create.text,
      };
    }
    const body = (create.json ?? {}) as { id?: string; url?: string; name?: string };
    hook = { id: body.id, url: body.url ?? HOOK_URL, name: body.name };
    created = true;
  }
  if (!hook) {
    return { ok: false, stage: "list", host: usedHost, projectId, status: existing.status, body: existing.text };
  }

  // Fire a signed sample event so the receiving endpoint's signature
  // verification can be observed end-to-end (diagnostic only).
  let test: LkResult | null = null;
  if (hook.id) {
    test = await lkCall(usedHost, `/v0/projects/${projectId}/webhooks/${hook.id}/test`, {
      method: "POST",
      body: JSON.stringify({ event: "room_started" }),
    });
  }
  return {
    ok: true,
    host: usedHost,
    projectId,
    projectCount: arr.length,
    webhookId: hook.id ?? null,
    created,
    testStatus: test?.status ?? null,
    excludeEvents: EGRESS_EVENTS.length,
  };
}

async function handle(request: Request): Promise<NextResponse> {
  if (request.headers.get("x-m10-ensure") !== SETUP_TOKEN)
    return NextResponse.json({ error: "forbidden" }, { status: 403 });
  const key = (process.env.LIVEKIT_API_KEY ?? "").trim();
  const secret = (process.env.LIVEKIT_API_SECRET ?? "").trim();
  if (!key || !secret)
    return NextResponse.json({ ok: false, error: "LiveKit credentials absent on this deployment" }, { status: 503 });
  try {
    const report = await ensureWebhook();
    return NextResponse.json(report, { status: report.ok ? 200 : 502 });
  } catch (err) {
    return NextResponse.json({ ok: false, error: String(err).slice(0, 200) }, { status: 500 });
  }
}

export async function GET(request: Request) {
  return handle(request);
}

export async function POST(request: Request) {
  return handle(request);
}
