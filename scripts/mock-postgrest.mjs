#!/usr/bin/env node
/**
 * A tiny stand-in for PostgREST, for rendering the examination browser.
 *
 * WHY: the shipped pages are server components that query Supabase. The coding
 * sandbox has no route to Supabase and no real session, so the only way to see
 * them render is to point the app at a local origin that answers the handful of
 * requests those two pages make, with data shaped like the real rows (including
 * the competition → academic year → phase chain, and archived rows).
 *
 * This is a verification fixture, never a product path: it is started only by
 * scripts/screenshot-exam-browser.mjs, listens on 127.0.0.1, and the app it feeds
 * is a throwaway build.
 *
 * It answers:
 * Start it with:
 *   MOCK_PORT=54410 node scripts/mock-postgrest.mjs
 * and build the app against the same origin:
 *   NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54410 … next dev -p 3101
 *
 *   GET /rest/v1/exams                list, with count + range + embedded relations
 *   GET /rest/v1/subjects|classes|organizations|organization_members
 *   GET /rest/v1/profiles             the signed-in user
 *   any other /rest/v1/...            200 [] (so unrelated reads do not crash)
 *   /auth/v1/*                        a minimal user + token response
 */
import { createServer } from "node:http";

// 54399 is reserved by test-supabase-server-fail-fast as the address that must
// be REFUSED, so this fixture listens elsewhere by default. Override with
// MOCK_PORT when a build has been pointed at a different origin.
const PORT = Number(process.env.MOCK_PORT ?? 54410);

const ORG = { id: "0a400000-0000-4000-8000-000000000001", name: "Oak International School" };
const ORG2 = { id: "de000000-0000-4000-8000-000000000001", name: "EVALORA DEMO ACADEMY" };

const SUBJECTS = [
  { id: "5b000000-0000-4000-8000-000000000001", name: "Mathematics", organization_id: ORG.id },
  { id: "5b000000-0000-4000-8000-000000000002", name: "English", organization_id: ORG.id },
  { id: "5b000000-0000-4000-8000-000000000003", name: "Science", organization_id: ORG.id },
];

const CLASSES = [
  { id: "c1000000-0000-4000-8000-000000000001", name: "Grade 7 — MYP 2", organization_id: ORG.id },
  { id: "c1000000-0000-4000-8000-000000000002", name: "Grade 8 — MYP 3", organization_id: ORG.id },
  { id: "c1000000-0000-4000-8000-000000000003", name: "Grade 9 — MYP 4", organization_id: ORG.id },
  { id: "c1000000-0000-4000-8000-000000000004", name: "CE1", organization_id: ORG.id },
];

const EVENTS = [
  {
    id: "ev000000-0000-4000-8000-000000000001",
    name: "ABACUS MENTAL MATH COMPETITION",
    academic_years: { name: "2026/2027" },
    competition_event_phases: [
      { phase_key: "elimination", title: "Elimination Round", sort: 1 },
      { phase_key: "quarter_final", title: "Quarter-Final", sort: 2 },
      { phase_key: "semi_final", title: "Semi-Final", sort: 3 },
      { phase_key: "final", title: "Final", sort: 4 },
    ],
  },
  {
    id: "ev000000-0000-4000-8000-000000000002",
    name: "Oak International School Mental Math Competition",
    academic_years: { name: "2026/2027" },
    competition_event_phases: [{ phase_key: "elimination", title: "Elimination Round", sort: 1 }],
  },
];

/** Build a row in the shape the embedded select returns. */
function row({ id, title, status, org = ORG, subject, klass, event, phase, settings = {}, daysAgo, candidates, attempts, archived = false }) {
  return {
    id,
    title,
    status,
    access_code: `EXM-${id.slice(0, 4).toUpperCase()}`,
    duration_minutes: 60,
    starts_at: new Date(Date.now() - daysAgo * 86400000).toISOString(),
    ends_at: new Date(Date.now() - daysAgo * 86400000 + 3600000).toISOString(),
    created_at: new Date(Date.now() - daysAgo * 86400000).toISOString(),
    deleted_at: archived ? new Date(Date.now() - 86400000).toISOString() : null,
    event_id: event?.id ?? null,
    subject_id: subject?.id ?? null,
    class_id: klass?.id ?? null,
    organization_id: org.id,
    settings,
    quizzes: { title: `${title} — paper` },
    subjects: subject ? { name: subject.name } : null,
    classes: klass ? { name: klass.name } : null,
    exam_candidates: [{ count: candidates }],
    exam_attempts: Array.from({ length: attempts }, (_, i) => ({ id: `att-${id}-${i}`, status: "submitted" })),
    competition_events: event
      ? {
          name: event.name,
          academic_years: event.academic_years,
          competition_event_phases: phase,
        }
      : null,
    organizations: { id: org.id, name: org.name },
  };
}

const EXAMS = [
  // Regular examinations
  row({ id: "e1000000-0000-4000-8000-000000000001", title: "End of Term Mathematics Examination", status: "closed", subject: SUBJECTS[0], klass: CLASSES[0], daysAgo: 60, candidates: 34, attempts: 34 }),
  row({ id: "e1000000-0000-4000-8000-000000000002", title: "Mid-Term English Paper", status: "open", subject: SUBJECTS[1], klass: CLASSES[1], daysAgo: 5, candidates: 28, attempts: 12 }),
  row({ id: "e1000000-0000-4000-8000-000000000003", title: "Science Continuous Assessment", status: "scheduled", subject: SUBJECTS[2], klass: CLASSES[1], daysAgo: 2, candidates: 30, attempts: 0 }),
  row({ id: "e1000000-0000-4000-8000-000000000004", title: "Mathematics Weekly Quiz", status: "draft", subject: SUBJECTS[0], klass: CLASSES[2], daysAgo: 1, candidates: 0, attempts: 0 }),

  // Assessments (formative / mock) — the settings-driven category
  row({ id: "e2000000-0000-4000-8000-000000000001", title: "Formative Check — Fractions", status: "closed", subject: SUBJECTS[0], klass: CLASSES[0], daysAgo: 20, candidates: 31, attempts: 31, settings: { assessment_kind: "formative" } }),
  row({ id: "e2000000-0000-4000-8000-000000000002", title: "Mock Examination — Mathematics", status: "closed", subject: SUBJECTS[0], klass: CLASSES[2], daysAgo: 14, candidates: 44, attempts: 44, settings: { assessment_kind: "mock" } }),
  row({ id: "e2000000-0000-4000-8000-000000000003", title: "Formative Check — Grammar", status: "open", subject: SUBJECTS[1], klass: CLASSES[1], daysAgo: 3, candidates: 26, attempts: 9, settings: { assessment_kind: "formative" } }),

  // Competitions — grouped by event, edition, phase
  row({ id: "e3000000-0000-4000-8000-000000000001", title: "ABACUS — Grade 7 — Elimination Round", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[0], klass: CLASSES[0], daysAgo: 9, candidates: 12, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000002", title: "ABACUS — Grade 8 — Elimination Round", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[0], klass: CLASSES[1], daysAgo: 9, candidates: 14, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000003", title: "ABACUS — Grade 7 — Quarter-Final", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[1], klass: CLASSES[0], daysAgo: 8, candidates: 8, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000004", title: "ABACUS — Grade 8 — Quarter-Final", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[1], klass: CLASSES[1], daysAgo: 8, candidates: 9, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000005", title: "ABACUS — Grade 7 — Semi-Final", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[2], klass: CLASSES[0], daysAgo: 7, candidates: 4, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000006", title: "ABACUS — Grade 7 — Final", status: "draft", event: EVENTS[0], phase: EVENTS[0].competition_event_phases[3], klass: CLASSES[0], daysAgo: 6, candidates: 2, attempts: 0 }),
  row({ id: "e3000000-0000-4000-8000-000000000007", title: "Oak Mental Math — Elimination — CE1", status: "draft", event: EVENTS[1], phase: EVENTS[1].competition_event_phases[0], klass: CLASSES[3], daysAgo: 4, candidates: 18, attempts: 0 }),

  // Archived
  row({ id: "e4000000-0000-4000-8000-000000000001", title: "Archived Geography Examination", status: "closed", subject: SUBJECTS[2], klass: CLASSES[1], daysAgo: 90, candidates: 22, attempts: 22, archived: true }),

  // A second tenant's examination, which an Oak user must never see
  row({ id: "e9000000-0000-4000-8000-000000000001", title: "DEMO ACADEMY Internal Test", status: "open", org: ORG2, daysAgo: 3, candidates: 5, attempts: 2 }),
];

const USER_ID = "aa000000-0000-4000-8000-000000000001";

function json(res, status, body, headers = {}) {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Content-Range": headers["Content-Range"] ?? `0-${Math.max(0, body.length - 1)}/${body.length}`,
    ...headers,
  });
  res.end(payload);
}

/** Read one query param, including the `col=op.value` filter form. */
function parseFilters(url) {
  const out = { select: url.searchParams.get("select") ?? "", limit: null, offset: 0, order: url.searchParams.get("order") ?? "" };
  for (const [key, value] of url.searchParams) {
    if (key === "select" || key === "order" || key === "limit" || key === "offset" || key === "apikey") continue;
    out[key] = value;
  }
  if (url.searchParams.get("limit")) out.limit = Number(url.searchParams.get("limit"));
  if (url.searchParams.get("offset")) out.offset = Number(url.searchParams.get("offset"));
  return out;
}

/** Apply the filters the browser actually sends. Good enough to be honest. */
function applyFilters(rows, filters) {
  let out = [...rows];
  for (const [key, value] of Object.entries(filters)) {
    if (["select", "order", "limit", "offset"].includes(key)) continue;
    if (key === "or") {
      // (a.eq.x,b.eq.y) style — enough for the assessment term and the search.
      const inner = value.replace(/^\(/, "").replace(/\)$/, "");
      const terms = inner.split(",").map((t) => t.trim());
      out = out.filter((r) =>
        terms.some((term) => {
          const m = term.match(/^(.+?)\.(eq|in|is|not)\.(.*)$/);
          if (!m) return false;
          const [, col, op, rest] = m;
          const v = readColumn(r, col);
          if (op === "eq") return String(v) === rest;
          if (op === "is") return rest === "null" ? v === null : v !== null;
          if (op === "not") {
            if (rest.startsWith("in.")) {
              const list = rest.slice(4).replace(/^\(|\)$/g, "").split(",");
              return !list.includes(String(v));
            }
          }
          return false;
        }),
      );
      continue;
    }
    if (key === "organization_id") {
      out = out.filter((r) => r.organization_id === value.replace(/^eq\./, ""));
      continue;
    }
    const m = value.match(/^(eq|is|not|in)\.(.*)$/);
    if (!m) continue;
    const [, op, rest] = m;
    out = out.filter((r) => {
      const v = readColumn(r, key);
      if (op === "eq") return String(v) === rest;
      if (op === "is") return rest === "null" ? v === null : v !== null;
      if (op === "not") {
        if (rest.startsWith("is.null")) return v !== null;
        if (rest.startsWith("in.")) {
          const list = rest.slice(4).replace(/^\(|\)$/g, "").split(",");
          return !list.includes(String(v));
        }
      }
      if (op === "in") {
        const list = rest.replace(/^\(|\)$/g, "").split(",");
        return list.includes(String(v));
      }
      return true;
    });
  }
  return out;
}

function readColumn(row, col) {
  if (col === "settings->>assessment_kind") return row.settings?.assessment_kind ?? null;
  if (col === "settings->>archived") return row.settings?.archived ?? null;
  return row[col] ?? null;
}

const server = createServer((req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") return json(res, 204, {});

  if (path.startsWith("/auth/v1/")) {
    if (path.endsWith("/user")) {
      return json(res, 200, {
        id: USER_ID,
        aud: "authenticated",
        role: "authenticated",
        email: "head@oak.example",
        app_metadata: {},
        user_metadata: { full_name: "Ama Owusu" },
        created_at: new Date().toISOString(),
      });
    }
    return json(res, 200, {
      access_token: "mock-access-token",
      token_type: "bearer",
      expires_in: 3600,
      refresh_token: "mock-refresh",
      user: { id: USER_ID, aud: "authenticated", role: "authenticated", email: "head@oak.example" },
    });
  }

  if (path === "/rest/v1/exams") {
    const filters = parseFilters(url);
    let rows = applyFilters(EXAMS, filters);
    rows.sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : 0));
    const total = rows.length;
    const start = filters.offset ?? 0;
    const end = filters.limit ? start + filters.limit : rows.length;
    const page = rows.slice(start, end);
    const isHead = req.method === "HEAD";
    return json(res, 200, isHead ? [] : page, {
      "Content-Range": `${total === 0 ? 0 : start}-${Math.max(0, Math.min(end, total) - 1)}/${total}`,
    });
  }

  if (path === "/rest/v1/subjects") return json(res, 200, SUBJECTS);
  if (path === "/rest/v1/classes") return json(res, 200, CLASSES);
  if (path === "/rest/v1/organizations") return json(res, 200, [ORG, ORG2]);
  if (path === "/rest/v1/profiles") {
    return json(res, 200, [{ id: USER_ID, full_name: "Ama Owusu", email: "head@oak.example", status: "active", is_super_admin: false }]);
  }
  if (path === "/rest/v1/organization_members") {
    return json(res, 200, [{ id: "m1", user_id: USER_ID, organization_id: ORG.id, role: "owner", status: "active", organizations: ORG }]);
  }

  // Anything else: an empty result, not a 500, so unrelated page reads degrade.
  if (path.startsWith("/rest/v1/")) return json(res, 200, []);
  return json(res, 404, { message: "not found" });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`mock PostgREST on http://127.0.0.1:${PORT} — ${EXAMS.length} examinations`);
});

// Release the port on the signals a test runner sends, so a leftover fixture
// cannot make an unrelated suite fail on "port already in use".
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
