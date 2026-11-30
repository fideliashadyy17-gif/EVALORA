/**
 * EVALORA — dev-only mock Supabase (GoTrue + PostgREST) for LOCAL browser
 * verification on 127.0.0.1:54399.
 *
 * This is NOT a Supabase implementation, NOT used in production, and NOT a
 * source of truth for the schema. It serves a fixed fixture (one test school,
 * one teacher, five subjects, one exam with a formula sheet, an empty
 * question bank) so that a locally built copy of the app can be driven
 * end-to-end in a real browser without touching any hosted project.
 *
 * Usage:
 *   node scripts/mock-supabase.mjs            # listens on 127.0.0.1:54399
 *
 * Credentials (fixed, throwaway):
 *   email:    teacher@evalora.dev
 *   password: evalora-mock-123
 *
 * Every mutating request (insert/update/delete/rpc) is appended as a JSON
 * line to /tmp/mock-supabase-writes.log so verification scripts can assert on
 * exactly what the application tried to persist. Mutations are also applied
 * to the in-memory fixture (inserts are pushed into the table, updates and
 * deletes are applied to matching rows), so a real write → read round trip
 * works in the browser — an empty bank is empty until something writes to it.
 * Unknown tables/RPCs get a loud 404 and are logged, never silently empty.
 */
import http from "node:http";
import { createHmac, randomUUID } from "node:crypto";
import { appendFileSync } from "node:fs";

const PORT = Number(process.env.MOCK_SUPABASE_PORT ?? 54399);
const WRITES_LOG = process.env.MOCK_SUPABASE_WRITES ?? "/tmp/mock-supabase-writes.log";

export const USER_ID = "11111111-1111-4111-8111-111111111111";
export const ORG_ID = "22222222-2222-4222-8222-222222222222";
export const MATH_SUBJECT_ID = "33333333-3333-4333-8333-333333333331";
export const EXAM_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
export const QUIZ_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

const b64url = (input) =>
  Buffer.from(typeof input === "string" ? input : JSON.stringify(input))
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

const MOCK_SECRET = "mock-secret-not-a-real-key";
const now = Math.floor(Date.now() / 1000);
const sign = (data) => createHmac("sha256", MOCK_SECRET).update(data).digest();
const header = b64url({ alg: "HS256", typ: "JWT", kid: "mock" });
const payload = b64url({
  sub: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "teacher@evalora.dev",
  iat: now,
  exp: now + 24 * 3600,
  session_id: "00000000-0000-4000-8000-000000000099",
});
const signature = b64url(sign(`${header}.${payload}`));
const ACCESS_TOKEN = `${header}.${payload}.${signature}`;
const REFRESH_TOKEN = "mock-refresh-token";

const userJson = () => ({
  id: USER_ID,
  aud: "authenticated",
  role: "authenticated",
  email: "teacher@evalora.dev",
  email_confirmed_at: "2026-01-01T00:00:00Z",
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { full_name: "Mock Teacher" },
  created_at: "2026-01-01T00:00:00Z",
  updated_at: "2026-01-01T00:00:00Z",
});

const MEMBERSHIP = {
  user_id: USER_ID,
  organization_id: ORG_ID,
  role: "owner",
  status: "active",
  organizations: {
    id: ORG_ID,
    name: "Test Secondary School",
    slug: "test-secondary",
    status: "active",
    is_demo: false,
  },
};

const SUBJECTS = [
  { id: MATH_SUBJECT_ID, organization_id: ORG_ID, name: "Mathematics" },
  { id: "33333333-3333-4333-8333-333333333332", organization_id: ORG_ID, name: "Physics" },
  { id: "33333333-3333-4333-8333-333333333333", organization_id: ORG_ID, name: "Chemistry" },
  { id: "33333333-3333-4333-8333-333333333334", organization_id: ORG_ID, name: "Biology" },
  { id: "33333333-3333-4333-8333-333333333335", organization_id: ORG_ID, name: "Geography" },
];

const FORMULA_LIBRARY = [
  { id: "44444444-4444-4444-8444-444444444441", organization_id: ORG_ID, topic: "Mechanics", chapter: "Kinematics", title: "Velocity", latex: "v=\\frac{d}{t}", note: "Velocity" },
  { id: "44444444-4444-4444-8444-444444444442", organization_id: ORG_ID, topic: "Mechanics", chapter: "Kinematics", title: "Newton's second law", latex: "F=ma", note: null },
];

const EXAM = {
  id: EXAM_ID,
  organization_id: ORG_ID,
  quiz_id: QUIZ_ID,
  title: "Final Examination — Mock",
  instructions: "Answer every question.",
  duration_minutes: 90,
  status: "draft",
  access_code: "MOCK-ACCESS-42",
  invite_token: "mock-invite-token-0001",
  access_link: "/exam/join/mock-invite-token-0001",
  shared_link_enabled: true,
  settings: {
    calculator: true,
    formula_sheet: {
      version: 1,
      exam_id: EXAM_ID,
      enabled: true,
      title: "Approved formulas",
      groups: [
        { title: "Mechanics", items: [{ latex: "v=\\frac{d}{t}", note: "Velocity" }] },
      ],
    },
  },
  quizzes: { title: "Final Examination" },
};

/** Fixture rows per table. Anything not listed returns 404 (loud, never
 *  silently empty) so gaps in the fixture surface during verification. */
const TABLES = {
  profiles: [
    {
      id: USER_ID,
      email: "teacher@evalora.dev",
      full_name: "Mock Teacher",
      platform_role: "member",
      is_primary: true,
      status: "active",
    },
  ],
  organization_members: [MEMBERSHIP],
  organizations: [{ id: ORG_ID, name: "Test Secondary School", slug: "test-secondary", status: "active", logo_url: null }],
  subjects: SUBJECTS,
  teacher_subjects: [{ subject_id: MATH_SUBJECT_ID, organization_id: ORG_ID, profile_id: USER_ID }],
  question_categories: [],
  classes: [],
  curriculum_programmes: [],
  question_templates: [],
  subscriptions: [],
  plans: [
    { id: "33333333-3333-4333-8333-333333333399", slug: "free", name: "Free", modules: {}, limits: {} },
  ],
  platform_config_values: [],
  exam_paper_templates: [],
  formula_library: FORMULA_LIBRARY,
  grading_systems: [],
  exams: [EXAM],
  exam_candidates: [],
  exam_attempts: [],
  proctoring_incidents: [],
  quiz_questions: [],
  exam_answers: [],
  exam_rubric_links: [],
  grading_rubric_criteria: [],
  answer_rubric_scores: [],
  ai_marking_proposals: [],
  questions: [],
  notifications: [],
};

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET,HEAD,POST,PATCH,PUT,DELETE,OPTIONS",
  "access-control-allow-headers":
    "authorization,content-type,apikey,x-client-info,x-supabase-api-version,prefer,accept,accept-profile,content-profile,range",
  "access-control-expose-headers": "content-range, range",
};

const send = (res, status, body, headers = {}) => {
  const payloadBody = body === undefined || body === null ? "" : typeof body === "string" ? body : JSON.stringify(body);
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", ...CORS, ...headers });
  res.end(payloadBody);
};

const logWrite = (entry) => {
  try {
    appendFileSync(WRITES_LOG, JSON.stringify({ at: new Date().toISOString(), ...entry }) + "\n");
  } catch {
    // The log is a debugging aid; never fail a request over it.
  }
};

const wantsSingle = (req) => (req.headers.accept ?? "").includes("vnd.pgrst.object+json");

/**
 * Minimal PostgREST filter support: `col=eq.value`, `col=neq.value`,
 * `col=in.(a,b,c)`, `col=is.null`/`col=is.true`/`col=is.false`. Enough for
 * the equality lookups the app performs; anything more exotic is ignored
 * (the fixture only ever holds this one organization's rows anyway).
 */
function applyFilters(rows, searchParams) {
  let filtered = rows;
  for (const [key, raw] of searchParams.entries()) {
    if (!/^[a-z_][a-z0-9_]*$/i.test(key)) continue; // select=, order=, limit= …
    if (key.startsWith("select") || key.startsWith("order") || key.startsWith("limit") || key.startsWith("offset")) continue;
    const eq = raw.match(/^eq\.(.*)$/);
    if (eq) {
      const want = eq[1];
      filtered = filtered.filter((row) => String(row[key] ?? "") === want);
      continue;
    }
    const neq = raw.match(/^neq\.(.*)$/);
    if (neq) {
      const want = neq[1];
      filtered = filtered.filter((row) => String(row[key] ?? "") !== want);
      continue;
    }
    const inList = raw.match(/^in\.\((.*)\)$/);
    if (inList) {
      const wanted = new Set(inList[1].split(",").map((value) => value.replace(/^"|"$/g, "")));
      filtered = filtered.filter((row) => wanted.has(String(row[key] ?? "")));
      continue;
    }
    const isMatch = raw.match(/^is\.(null|true|false)$/);
    if (isMatch) {
      const want = isMatch[1] === "null" ? null : isMatch[1] === "true";
      filtered = filtered.filter((row) => (row[key] ?? null) === want);
    }
  }
  return filtered;
}

function handleRest(req, res, url, body) {
  const segments = url.pathname.split("/").filter(Boolean); // ["rest","v1",...]
  // RPC: /rest/v1/rpc/<fn>
  if (segments[2] === "rpc") {
    const fn = segments[3];
    const input = body && typeof body === "object" ? body : {};
    if (fn === "access_has_permission") return send(res, 200, true);
    if (fn === "access_check_permissions") {
      const keys = Array.isArray(input.p_permission_keys) ? input.p_permission_keys : [];
      return send(res, 200, Object.fromEntries(keys.map((key) => [key, true])));
    }
    console.warn(`[mock-supabase] unknown RPC: ${fn}`);
    return send(res, 404, { message: `mock-supabase: unknown rpc ${fn}` });
  }

  const table = segments[2];
  if (!table || !(table in TABLES)) {
    console.warn(`[mock-supabase] unknown table: ${table ?? "(none)"} (${req.method})`);
    return send(res, 404, { message: `mock-supabase: unknown table ${table ?? "(none)"}` });
  }
  const rows = TABLES[table];

  if (req.method === "GET" || req.method === "HEAD") {
    const filtered = applyFilters(rows, url.searchParams);
    const headCount = req.method === "HEAD" || (req.headers.prefer ?? "").includes("count=exact");
    if (req.method === "HEAD") {
      res.writeHead(200, { ...CORS, "content-range": `0-0/${filtered.length}` });
      return res.end();
    }
    if (wantsSingle(req)) {
      if (filtered.length === 0) {
        res.writeHead(406, { "content-type": "application/json; charset=utf-8", ...CORS });
        return res.end(JSON.stringify({ message: "JSON object requested, no rows returned" }));
      }
      return send(res, 200, filtered[0]);
    }
    return send(res, 200, filtered, headCount ? { "content-range": `0-${Math.max(filtered.length - 1, 0)}/${filtered.length}` } : {});
  }

  if (req.method === "POST") {
    logWrite({ op: "insert", table, body });
    const items = Array.isArray(body) ? body : [body];
    const inserted = items.map((item) => ({
      id: item && typeof item === "object" && item.id ? item.id : randomUUID(),
      created_at: new Date().toISOString(),
      ...item,
    }));
    // In-memory persistence: the next read of this table sees the new rows.
    for (const row of inserted) rows.push(row);
    const prefer = req.headers.prefer ?? "";
    if (prefer.includes("return=representation")) {
      return wantsSingle(req) || !Array.isArray(body) ? send(res, 201, inserted[0]) : send(res, 201, inserted);
    }
    return send(res, 201, "");
  }
  if (req.method === "PATCH") {
    logWrite({ op: "update", table, body });
    const targets = applyFilters(rows, url.searchParams);
    for (const row of targets) if (body && typeof body === "object") Object.assign(row, body);
    return send(res, 200, (req.headers.prefer ?? "").includes("return=representation") ? targets : "");
  }
  if (req.method === "DELETE") {
    logWrite({ op: "delete", table });
    const drop = new Set(applyFilters(rows, url.searchParams));
    if (drop.size) {
      const kept = rows.filter((row) => !drop.has(row));
      rows.splice(0, rows.length, ...kept);
    }
    return send(res, 204, "");
  }
  return send(res, 405, { message: "method not allowed in mock" });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${PORT}`);
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS);
    return res.end();
  }
  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const raw = Buffer.concat(chunks).toString("utf8");
    let body = null;
    try {
      body = raw ? JSON.parse(raw) : null;
    } catch {
      body = null;
    }

    if (url.pathname.startsWith("/auth/v1/")) {
      // GoTrue
      if (url.pathname === "/auth/v1/token" && req.method === "POST") {
        const grant = url.searchParams.get("grant_type");
        if (grant === "password" || grant === "refresh_token") {
          if (grant === "password") {
            const email = body?.email;
            const password = body?.password;
            if (email !== "teacher@evalora.dev" || password !== "evalora-mock-123") {
              return send(res, 400, { error: "invalid_grant", error_description: "Invalid login credentials" });
            }
          }
          return send(res, 200, {
            access_token: ACCESS_TOKEN,
            token_type: "bearer",
            expires_in: 3600,
            expires_at: now + 3600,
            refresh_token: REFRESH_TOKEN,
            user: userJson(),
          });
        }
        return send(res, 400, { error: "unsupported_grant_type" });
      }
      if (url.pathname === "/auth/v1/user" && req.method === "GET") {
        if ((req.headers.authorization ?? "") === `Bearer ${ACCESS_TOKEN}`) return send(res, 200, userJson());
        return send(res, 401, { message: "invalid JWT" });
      }
      if (url.pathname === "/auth/v1/logout" && req.method === "POST") {
        return send(res, 204, "");
      }
      if (url.pathname === "/auth/v1/.well-known/jwks.json") {
        return send(res, 200, { keys: [] });
      }
      console.warn(`[mock-supabase] unhandled auth route: ${req.method} ${url.pathname}`);
      return send(res, 404, { message: `mock-supabase: unhandled auth route ${url.pathname}` });
    }

    if (url.pathname.startsWith("/rest/v1/")) {
      return handleRest(req, res, url, body);
    }

    console.warn(`[mock-supabase] unhandled route: ${req.method} ${url.pathname}`);
    return send(res, 404, { message: `mock-supabase: unhandled route ${url.pathname}` });
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[mock-supabase] dev fixture listening on http://127.0.0.1:${PORT}`);
  console.log(`[mock-supabase] mutating requests logged to ${WRITES_LOG}`);
});
