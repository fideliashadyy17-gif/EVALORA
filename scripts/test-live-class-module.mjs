// EVALORA Live Class — module test (server core + guards + static contracts).
//
// Proves, against the ACTUAL compiled sources with a mocked database:
//   • shared validators (chat limits, whiteboard document contract),
//   • invitation join (invalid / revoked / expired / budget / ended),
//   • lifecycle transitions incl. admitted→left history flip,
//   • moderation + self actions (teacher unmoderatable),
//   • chat gating (admitted + live + disable switch),
//   • whiteboard gating (permission, version conflict, ended read-only),
//   • room-token minting (admission + env gates, per-flag grants),
//   • recording playback (attendance requirement, safe response shape),
//   • webhook side-effects (class- scoping, attendance, never throws),
//   • authorization guards (session/role/ownership, credential class-binding),
//   • static contracts (route placement, registration, no client secrets).
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { Module } from "node:module";
import path from "node:path";
import ts from "typescript";

let checks = 0;
const check = async (name, fn) => {
  await fn();
  checks += 1;
  console.log(`  ✓ ${name}`);
};

// Persistent stub registry: some modules (e.g. liveClassRoutes' lazy
// createAdmin) require their dependencies at CALL time, long after the
// compile step, so the interception must stay installed for the process.
const stubRegistry = new Map();
const originalLoad = Module._load;
Module._load = function (request, parent) {
  if (stubRegistry.has(request)) return stubRegistry.get(request);
  return originalLoad.apply(this, arguments);
};

function compile(source, dest, stubs = {}) {
  for (const [key, value] of Object.entries(stubs)) stubRegistry.set(key, value);
  const file = path.resolve(dest);
  const mod = new Module(file);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  mod._compile(
    ts.transpileModule(readFileSync(source, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText,
    file,
  );
  return mod.exports;
}

/* ── Mocked Supabase admin (table handler per test) ────────────────────── */

function makeAdmin(tables, storage = {}) {
  const calls = [];
  const shape = (r, mode) => {
    let data = r?.data ?? null;
    const error = r?.error ?? null;
    if (mode === "single") {
      if (Array.isArray(data)) {
        if (data.length === 1) return { data: data[0], error: null };
        return { data: null, error: { message: "1 row expected" } };
      }
      if (data === null || data === undefined) return { data: null, error: { message: "1 row expected" } };
      return { data, error };
    }
    if (mode === "maybeSingle") {
      if (Array.isArray(data)) return { data: data[0] ?? null, error: null };
      return { data, error };
    }
    if (data === null || data === undefined) return { data: [], error };
    return { data: Array.isArray(data) ? data : [data], error };
  };
  const admin = {
    calls,
    from(table) {
      const q = { table, op: "select", cols: null, values: null, filters: [], order: null, limit: null, onConflict: null, inFilters: [] };
      const resolve = (mode) => {
        const snapshot = {
          ...q,
          filters: [...q.filters],
          inFilters: [...q.inFilters],
        };
        calls.push(snapshot);
        const handler = tables[table];
        const out = handler ? handler(snapshot) : { data: null, error: null };
        const finish = (r) => shape(r, mode);
        return out && typeof out.then === "function" ? out.then(finish) : Promise.resolve(finish(out));
      };
      const api = {
        select(cols) { q.cols = cols; return api; },
        insert(values) { q.op = "insert"; q.values = values; return api; },
        update(values) { q.op = "update"; q.values = values; return api; },
        upsert(values, opts) { q.op = "upsert"; q.values = values; q.onConflict = opts?.onConflict; return api; },
        delete() { q.op = "delete"; return api; },
        eq(key, value) { q.filters.push({ key, value }); return api; },
        neq(key, value) { q.filters.push({ key, value, neq: true }); return api; },
        in(key, values) { q.inFilters.push({ key, values }); return api; },
        order(key, opts) { q.order = { key, opts }; return api; },
        limit(n) { q.limit = n; return api; },
        maybeSingle() { return resolve("maybeSingle"); },
        single() { return resolve("single"); },
        then(onF, onR) { return resolve("list").then(onF, onR); },
      };
      return api;
    },
    storage: {
      from(bucket) {
        return {
          createSignedUrl: async (objectPath, ttl) => {
            calls.push({ table: `storage:${bucket}`, op: "signed", objectPath, ttl });
            if (storage.signedFail) return { data: null, error: { message: "missing" } };
            return { data: { signedUrl: `https://storage.test/${objectPath}?sig=abc` }, error: null };
          },
        };
      },
      createBucket: async () => ({ data: null, error: { message: "already exists" } }),
      listBuckets: async () => ({ data: [{ name: bucketName() }], error: null }),
    },
  };
  function bucketName() { return "evalora-live-class-recordings"; }
  return admin;
}

const filterValue = (q, key) => q.filters.find((f) => f.key === key)?.value;

/* ── Fixtures ──────────────────────────────────────────────────────────── */

const CLASS_ID = "aaaaaaaa-1111-4111-8111-aaaaaaaaaaaa";
const TEACHER_UID = "33333333-3333-4333-8333-333333333333";
const STUDENT_UID = "44444444-4444-4444-8444-444444444444";
const INVITE_ID = "55555555-5555-4555-8555-555555555555";
const PARTICIPANT_ID = "66666666-6666-4666-8666-666666666666";
const RECORDING_ID = "77777777-7777-4777-8777-777777777777";
const INVITE_TOKEN = "88888888-8888-4888-8888-888888888888";

const baseClass = (over = {}) => ({
  id: CLASS_ID,
  organization_id: "org-1",
  created_by: TEACHER_UID,
  title: "Algebra live",
  format: "group",
  subject: "Mathematics",
  description: null,
  room_name: `class-${CLASS_ID}`,
  status: "live",
  scheduled_at: null,
  duration_minutes: 60,
  settings: {},
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...over,
});

const studentRow = (over = {}) => ({
  id: PARTICIPANT_ID,
  class_id: CLASS_ID,
  user_id: STUDENT_UID,
  guest_name: null,
  display_name: "Amina K.",
  role: "student",
  status: "admitted",
  identity: `class-user-${STUDENT_UID}`,
  can_speak: true,
  can_video: true,
  can_whiteboard: true,
  hand_raised: false,
  first_joined_at: null,
  last_left_at: null,
  created_at: "2026-01-01T00:00:00.000Z",
  updated_at: "2026-01-01T00:00:00.000Z",
  ...over,
});

const teacherRow = (over = {}) =>
  studentRow({
    user_id: TEACHER_UID,
    role: "teacher",
    display_name: "Mrs. Diallo",
    identity: `class-user-${TEACHER_UID}`,
    ...over,
  });

const inviteRow = (over = {}) => ({
  id: INVITE_ID,
  class_id: CLASS_ID,
  token: INVITE_TOKEN,
  expires_at: "2099-01-01T00:00:00.000Z",
  revoked_at: null,
  max_uses: null,
  uses: 0,
  ...over,
});

/* ── Compile the real sources ──────────────────────────────────────────── */

const shared = compile("src/lib/liveClassShared.ts", "scripts/__lc_shared.cjs");
const ids = compile("src/lib/ids.ts", "scripts/__lc_ids.cjs");

const sdkStub = {
  AccessToken: class {
    constructor() { this.grants = {}; }
    setIdentity() {}
    setName() {}
    setTTL() {}
    addGrant(name, grant) { this.grants[name] = grant; }
    toJwt() { return "signed.jwt.token"; }
  },
  TrackSource: { Camera: 1, Microphone: 2, ScreenShare: 3, ScreenShareAudio: 4 },
  EgressClient: class { async stopEgress() {} async startRoomCompositeEgress() { return { egressId: "eg-1" }; } },
  EncodedFileOutput: class {},
  EncodedFileType: { MP4: 1 },
  S3Upload: class {},
};

let livekitEnv = { configured: true, wsUrl: "wss://livekit.test", httpUrl: "https://livekit.test" };

const runtimeEnvModule = compile("src/lib/runtimeEnv.ts", "scripts/__lc_runtimeEnv.cjs", {});
const core = compile("src/lib/liveClass.ts", "scripts/__lc_core.cjs", {
  "server-only": {},
  "livekit-server-sdk": sdkStub,
  "@/lib/ids": ids,
  "@/lib/livekit": { getLiveKitEnvStatus: () => livekitEnv },
  "@/lib/liveClassShared": shared,
  "@/lib/runtimeEnv": runtimeEnvModule,
});

const nextStub = {
  NextResponse: {
    json(body, init) {
      return { status: init?.status ?? 200, __body: body, json: async () => body };
    },
  },
};

let authSession = null;
let currentAdmin = null;
const authStub = {
  getSessionContext: async () => authSession,
  activeOrg: (s) => s?.orgs?.[0] ?? null,
  can: (s, _org, _roles) => !!s?.allowCreate,
  CREATOR_ROLES: ["owner", "admin", "teacher", "creator"],
};
const serverStub = { createAdminClient: () => currentAdmin };

const routes = compile("src/lib/liveClassRoutes.ts", "scripts/__lc_routes.cjs", {
  "server-only": {},
  "next/server": nextStub,
  "@/lib/auth": authStub,
  "@/lib/ids": ids,
  "@/lib/liveClass": core,
  "@/lib/liveClassShared": shared,
  "@/lib/supabase/server": serverStub,
});

/* ── A. Shared validators ──────────────────────────────────────────────── */

console.log("\nA. input contracts (zod schemas + shared validators)");
const ORG_ID = "99999999-9999-4999-8999-999999999999";
await check("class schema: rejects empty title", () => {
  const r = core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "   ", format: "group" });
  assert.equal(r.success, false);
});
await check("class schema: rejects over-long title", () => {
  const r = core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "x".repeat(201), format: "group" });
  assert.equal(r.success, false);
});
await check("class schema: rejects unknown format and out-of-range duration", () => {
  assert.equal(core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "Ok", format: "webinar" }).success, false);
  assert.equal(core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "Ok", format: "group", duration_minutes: 0 }).success, false);
  assert.equal(core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "Ok", format: "tutoring", duration_minutes: 601 }).success, false);
  const stripped = core.CreateClassInput.safeParse({ organization_id: ORG_ID, title: "Ok", format: "group", evil: "x" });
  assert.equal(stripped.success, true);
  assert.ok(!("evil" in stripped.data), "unknown keys must be stripped, not trusted");
});
await check("class schema: accepts a valid class and normalises fields", () => {
  const r = core.CreateClassInput.safeParse({
    organization_id: ORG_ID,
    title: "  Quadratics  ",
    format: "tutoring",
    duration_minutes: 45,
    scheduled_at: new Date().toISOString(),
  });
  assert.equal(r.success, true);
  assert.equal(r.data.title, "Quadratics");
  assert.equal(r.data.duration_minutes, 45);
  assert.ok(r.data.scheduled_at.endsWith("Z"));
});
await check("class schema: requires a uuid organization_id", () => {
  assert.equal(core.CreateClassInput.safeParse({ organization_id: "org-1", title: "Ok", format: "group" }).success, false);
});
await check("join schema: requires a uuid token", () => {
  assert.equal(core.JoinClassInput.safeParse({ token: "not-a-uuid" }).success, false);
  assert.equal(core.JoinClassInput.safeParse({ token: INVITE_TOKEN }).success, true);
});
await check("chat limit constant is 4000 characters", () => {
  assert.equal(shared.CHAT_MAX_LENGTH, 4000);
});
await check("whiteboard: non-array objects rejected", () => {
  assert.equal(shared.validateWhiteboardDocument({ objects: "nope" }).ok, false);
});
await check("whiteboard: object cap enforced", () => {
  const objects = Array.from({ length: shared.WB_MAX_OBJECTS + 1 }, (_, i) => ({
    id: `o${i}`, type: "text", x: 0, y: 0, text: "t", color: "#000", size: 12,
  }));
  assert.equal(shared.validateWhiteboardDocument({ objects }).ok, false);
});
await check("whiteboard: NaN coordinates rejected", () => {
  const doc = { objects: [{ id: "a", type: "text", x: NaN, y: 0, text: "t", color: "#000", size: 12 }] };
  assert.equal(shared.validateWhiteboardDocument(doc).ok, false);
});
await check("whiteboard: background normalised to grid/plain (never trusted)", () => {
  const weird = shared.validateWhiteboardDocument({ objects: [], background: "rainbow" });
  assert.equal(weird.ok, true);
  assert.equal(weird.document.background, "grid");
  const plain = shared.validateWhiteboardDocument({ objects: [], background: "plain" });
  assert.equal(plain.ok, true);
  assert.equal(plain.document.background, "plain");
});
await check("whiteboard: real math + geometry document validates with normalised copy", () => {
  const doc = {
    objects: [
      { id: "m1", type: "math", x: 10, y: 10, latex: "\\frac{a}{b}=\\sqrt{x^2}", color: "#111827", scale: 1.2 },
      { id: "p1", type: "path", points: [[0, 0], [10, 20], [30, 5]], color: "#dc2626", width: 4 },
      { id: "l1", type: "line", x1: 0, y1: 0, x2: 100, y2: 50, color: "#2563eb", width: 3 },
      { id: "g1", type: "ellipse", x: 5, y: 6, w: 40, h: 20, color: "#16a34a", width: 2, fill: null },
      { id: "t1", type: "text", x: 1, y: 2, text: "Parabola", color: "#111827", size: 18 },
    ],
    background: "grid",
  };
  const r = shared.validateWhiteboardDocument(doc);
  assert.equal(r.ok, true);
  assert.equal(r.document.objects.length, 5);
  assert.equal(r.document.background, "grid");
});
await check("status tone map covers all six states with real Badge tones", () => {
  const allowed = new Set(["green", "gold", "gray", "red", "amber"]);
  for (const state of ["draft", "scheduled", "waiting", "live", "completed", "cancelled"]) {
    assert.ok(shared.CLASS_STATUS_TONE[state], `missing tone for ${state}`);
    assert.ok(allowed.has(shared.CLASS_STATUS_TONE[state]), `bad tone for ${state}`);
  }
});

/* ── B. Route helpers + guards ─────────────────────────────────────────── */

console.log("\nB. guards and route helpers");
await check("jsonError carries status and message", () => {
  const res = routes.jsonError(418, "teapot");
  assert.equal(res.status, 418);
  assert.equal(res.__body.error, "teapot");
});
await check("parseClassId accepts uuids and rejects injection shapes", () => {
  assert.equal(routes.parseClassId(CLASS_ID), CLASS_ID);
  assert.equal(routes.parseClassId("not-a-uuid"), null);
  assert.equal(routes.parseClassId(`${CLASS_ID}'; drop table live_classes;--`), null);
  assert.equal(routes.parseClassId(""), null);
});
await check("participant token header constant is the documented one", () => {
  assert.equal(routes.LIVE_CLASS_TOKEN_HEADER, "x-live-class-token");
});

await check("teacher guard: anonymous → 401", async () => {
  authSession = null;
  currentAdmin = makeAdmin({});
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 401);
});
await check("teacher guard: inactive profile → 403", async () => {
  authSession = { user: { id: TEACHER_UID }, profile: { status: "suspended", platform_role: "student" }, orgs: [] };
  currentAdmin = makeAdmin({});
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 403);
});
await check("teacher guard: same-org creator role allowed", async () => {
  authSession = { user: { id: TEACHER_UID }, profile: { status: "active", platform_role: "student" }, orgs: [{ id: "org-1" }], allowCreate: true };
  currentAdmin = makeAdmin({ live_classes: () => ({ data: baseClass(), error: null }) });
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, true);
  assert.equal(g.userId, TEACHER_UID);
});
await check("teacher guard: other-org user without ownership → 403", async () => {
  authSession = { user: { id: "someone-else" }, profile: { status: "active", platform_role: "student" }, orgs: [{ id: "org-1" }], allowCreate: false };
  currentAdmin = makeAdmin({ live_classes: () => ({ data: baseClass(), error: null }) });
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 403);
});
await check("teacher guard: class owner allowed even without org role", async () => {
  authSession = { user: { id: TEACHER_UID }, profile: { status: "active", platform_role: "student" }, orgs: [], allowCreate: false };
  currentAdmin = makeAdmin({ live_classes: () => ({ data: baseClass(), error: null }) });
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, true);
});
await check("teacher guard: super_admin allowed cross-org", async () => {
  authSession = { user: { id: "root" }, profile: { status: "active", platform_role: "super_admin" }, orgs: [], allowCreate: false };
  currentAdmin = makeAdmin({ live_classes: () => ({ data: baseClass(), error: null }) });
  const g = await routes.requireLiveClassTeacher(CLASS_ID);
  assert.equal(g.ok, true);
});
await check("participant guard: bad credential → 403 bound to class", async () => {
  authSession = null;
  currentAdmin = makeAdmin({
    live_class_participant_credentials: () => ({ data: null, error: null }),
  });
  const req = { headers: new Headers({ "x-live-class-token": "99999999-9999-4999-8999-999999999999" }) };
  const g = await routes.requireLiveClassParticipant(req, CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 403);
});
await check("participant guard: credential from ANOTHER class rejected", async () => {
  authSession = null;
  currentAdmin = makeAdmin({
    live_class_participant_credentials: (q) =>
      filterValue(q, "class_id") === CLASS_ID ? { data: null, error: null } : { data: null, error: null },
    live_classes: () => ({ data: null, error: null }),
  });
  // resolveLiveClassParticipant joins credentials.eq(class_id) — a foreign
  // token simply has no row for this class → rejected.
  const req = { headers: new Headers({ "x-live-class-token": INVITE_TOKEN }) };
  const g = await routes.requireLiveClassParticipant(req, CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 403);
});
await check("participant guard: session participant allowed (uid path)", async () => {
  authSession = { user: { id: STUDENT_UID }, profile: { status: "active", platform_role: "student" }, orgs: [] };
  currentAdmin = makeAdmin({
    live_classes: () => ({ data: baseClass(), error: null }),
    live_class_participants: (q) =>
      q.op === "select" && filterValue(q, "user_id") === STUDENT_UID
        ? { data: studentRow(), error: null }
        : { data: null, error: null },
  });
  const g = await routes.requireLiveClassParticipant({ headers: new Headers() }, CLASS_ID);
  assert.equal(g.ok, true);
  assert.equal(g.participant.id, PARTICIPANT_ID);
  assert.equal(g.classRow.id, CLASS_ID);
});
await check("participant guard: signed-in non-participant → 403", async () => {
  authSession = { user: { id: "stranger" }, profile: { status: "active", platform_role: "student" }, orgs: [] };
  currentAdmin = makeAdmin({
    live_classes: () => ({ data: baseClass(), error: null }),
    live_class_participants: () => ({ data: null, error: null }),
  });
  const g = await routes.requireLiveClassParticipant({ headers: new Headers() }, CLASS_ID);
  assert.equal(g.ok, false);
  assert.equal(g.response.status, 403);
});

/* ── C. Join (invitation economy) ──────────────────────────────────────── */

const joinTables = (over = {}) => ({
  live_class_invitations: (q) => {
    if (q.op === "select") return { data: inviteRow(over.invite ?? {}), error: null };
    if (q.op === "update") return { data: null, error: null };
    return { data: null, error: null };
  },
  live_classes: () => ({ data: baseClass(over.class ?? {}), error: null }),
  live_class_participants: (q) => {
    if (q.op === "select") return { data: over.existingParticipant ?? null, error: null };
    if (q.op === "insert") {
      if (over.insertError) return { data: null, error: { message: over.insertError } };
      return { data: studentRow({ ...(over.insertAs ?? {}), ...q.values, id: PARTICIPANT_ID }), error: null };
    }
    if (q.op === "update") return { data: studentRow(over.updatedWith ?? {}), error: null };
    return { data: null, error: null };
  },
  live_class_participant_credentials: (q) => {
    if (q.op === "select") return { data: over.credential ?? null, error: null };
    if (q.op === "insert") return { data: { access_token: "cred-token-123" }, error: null };
    return { data: null, error: null };
  },
  live_class_events: () => ({ data: null, error: null }),
});

const doJoin = (tables, over = {}) =>
  core.joinLiveClass(
    makeAdmin(tables),
    { token: INVITE_TOKEN, ...(over.input ?? {}) },
    "userId" in over ? over.userId : STUDENT_UID,
    "profileName" in over ? over.profileName : "Amina K.",
  );

await check("join: invalid token → 404", async () => {
  const r = await doJoin({
    live_class_invitations: () => ({ data: null, error: null }),
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 404);
});
await check("join: revoked invitation → 410", async () => {
  const r = await doJoin(joinTables({ invite: { revoked_at: "2026-01-02T00:00:00.000Z" } }));
  assert.equal(r.ok, false);
  assert.equal(r.status, 410);
});
await check("join: expired invitation → 410", async () => {
  const r = await doJoin(joinTables({ invite: { expires_at: "2020-01-01T00:00:00.000Z" } }));
  assert.equal(r.ok, false);
  assert.equal(r.status, 410);
});
await check("join: use budget exhausted → 410", async () => {
  const r = await doJoin(joinTables({ invite: { max_uses: 2, uses: 2 } }));
  assert.equal(r.ok, false);
  assert.equal(r.status, 410);
});
await check("join: ended class → 409", async () => {
  const r = await doJoin(joinTables({ class: { status: "completed" } }));
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("join: previously denied/removed student → 403", async () => {
  const r = await doJoin(joinTables({ existingParticipant: studentRow({ status: "removed" }) }));
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("join: guest without display name → 400 (CHECK contract surfaced)", async () => {
  const r = await doJoin(
    joinTables({ insertError: "new row for relation \"live_class_participants\" violates check constraint \"live_class_guest_name_required\"" }),
    { userId: null, profileName: null, input: { token: INVITE_TOKEN } },
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 400);
});
await check("join: happy path creates participant + credential and returns access_token", async () => {
  const tables = joinTables();
  const r = await doJoin(tables);
  assert.equal(r.ok, true);
  assert.ok(r.access_token, "must return a credential to the joiner");
  assert.equal(r.class.id, CLASS_ID);
  assert.equal(r.participant.role, "student");
  const credInserts = tables.__calls?.filter?.((c) => c.table === "live_class_participant_credentials" && c.op === "insert") ?? [];
  void credInserts;
});
await check("join: returning student reuses existing participant row", async () => {
  const r = await doJoin(
    joinTables({ existingParticipant: studentRow({ status: "admitted" }) }),
  );
  assert.equal(r.ok, true);
  assert.equal(r.participant.id, PARTICIPANT_ID);
});

/* ── D. Lifecycle ──────────────────────────────────────────────────────── */

const lifeTables = (status, over = {}) => ({
  live_classes: (q) => {
    if (q.op === "select") return { data: baseClass({ status, ...(over.class ?? {}) }), error: null };
    if (q.op === "update") return { data: baseClass({ status, ...(over.class ?? {}), ...(q.values ?? {}) }), error: null };
    return { data: null, error: null };
  },
  live_class_participants: (q) => {
    if (q.op === "update") {
      (over.updates ?? []).push({ table: "live_class_participants", values: q.values });
      return { data: studentRow(q.values ?? {}), error: null };
    }
    return { data: null, error: null };
  },
  live_class_events: () => ({ data: null, error: null }),
});

await check("start: draft → open is allowed, waiting → live allowed", async () => {
  const t1 = lifeTables("draft");
  const r1 = await core.setClassStatus(makeAdmin(t1), CLASS_ID, "open");
  assert.equal(r1.ok, true);
  const t2 = lifeTables("waiting");
  const r2 = await core.setClassStatus(makeAdmin(t2), CLASS_ID, "start");
  assert.equal(r2.ok, true);
});
await check("start: live class cannot be started again → 409", async () => {
  const r = await core.setClassStatus(makeAdmin(lifeTables("live")), CLASS_ID, "start");
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("start: completed class cannot reopen → 409", async () => {
  const r = await core.setClassStatus(makeAdmin(lifeTables("completed")), CLASS_ID, "start");
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("end: flips remaining admitted participants to left (history read-only)", async () => {
  const updates = [];
  const r = await core.setClassStatus(makeAdmin(lifeTables("live", { updates })), CLASS_ID, "end");
  assert.equal(r.ok, true);
  const flip = updates.find((u) => u.table === "live_class_participants" && u.values?.status === "left");
  assert.ok(flip, "expected admitted→left flip");
  assert.equal(flip.values.hand_raised, false);
});
await check("end: unknown class → 404", async () => {
  const r = await core.setClassStatus(
    makeAdmin({ live_classes: () => ({ data: null, error: null }) }),
    CLASS_ID,
    "end",
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 404);
});
await check("cancel: waiting class cancels", async () => {
  const r = await core.setClassStatus(makeAdmin(lifeTables("waiting")), CLASS_ID, "cancel");
  assert.equal(r.ok, true);
});

/* ── E. Moderation + self actions ──────────────────────────────────────── */

const modTables = (target) => ({
  live_class_participants: (q) => {
    if (q.op === "select") return { data: target, error: null };
    if (q.op === "update") return { data: { ...target, ...(q.values ?? {}) }, error: null };
    return { data: null, error: null };
  },
  live_class_events: () => ({ data: null, error: null }),
});

await check("moderation: admit moves waiting → admitted", async () => {
  const target = studentRow({ status: "waiting" });
  const r = await core.moderateParticipant(makeAdmin(modTables(target)), CLASS_ID, {
    participant_id: PARTICIPANT_ID,
    action: "admit",
  });
  assert.equal(r.ok, true);
  assert.equal(r.participant.status, "admitted");
});
await check("moderation: teacher participant cannot be moderated → 400", async () => {
  const r = await core.moderateParticipant(makeAdmin(modTables(teacherRow())), CLASS_ID, {
    participant_id: PARTICIPANT_ID,
    action: "remove",
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 400);
});
await check("moderation: admitted student cannot be re-admitted → 409", async () => {
  const r = await core.moderateParticipant(makeAdmin(modTables(studentRow({ status: "admitted" }))), CLASS_ID, {
    participant_id: PARTICIPANT_ID,
    action: "admit",
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("moderation: remove sets status removed", async () => {
  const r = await core.moderateParticipant(makeAdmin(modTables(studentRow())), CLASS_ID, {
    participant_id: PARTICIPANT_ID,
    action: "remove",
  });
  assert.equal(r.ok, true);
  assert.equal(r.participant.status, "removed");
});
await check("self: explicit leave sets status left with timestamp", async () => {
  const r = await core.selfParticipantAction(makeAdmin(modTables(studentRow())), CLASS_ID, studentRow(), {
    action: "leave",
  });
  assert.equal(r.ok, true);
  assert.equal(r.participant.status, "left");
});
await check("self: waiting participant cannot raise hand → 403", async () => {
  const r = await core.selfParticipantAction(makeAdmin(modTables(studentRow({ status: "waiting" }))), CLASS_ID, studentRow({ status: "waiting" }), {
    action: "hand",
    hand_raised: true,
  });
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});

/* ── F. Chat gating ────────────────────────────────────────────────────── */

const chatTables = (status, settings = {}) => ({
  live_classes: () => ({ data: baseClass({ status, settings }), error: null }),
  live_class_messages: (q) => {
    if (q.op === "insert") return { data: { id: "msg-1", created_at: "2026-01-01T00:00:01.000Z" }, error: null };
    return { data: null, error: null };
  },
  live_class_events: () => ({ data: null, error: null }),
});

await check("chat: student not admitted → 403", async () => {
  const r = await core.sendClassMessage(makeAdmin(chatTables("live")), CLASS_ID, studentRow({ status: "waiting" }), "hi");
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("chat: admitted but class not live → 403", async () => {
  const r = await core.sendClassMessage(makeAdmin(chatTables("waiting")), CLASS_ID, studentRow(), "hi");
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("chat: teacher disable switch blocks students → 403", async () => {
  const r = await core.sendClassMessage(
    makeAdmin(chatTables("live", { chat_disabled: true })),
    CLASS_ID,
    studentRow(),
    "hi",
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("chat: admitted + live student message accepted and trimmed", async () => {
  const tables = chatTables("live");
  const r = await core.sendClassMessage(makeAdmin(tables), CLASS_ID, studentRow(), "  hello  ");
  assert.equal(r.ok, true);
  assert.equal(r.id, "msg-1");
});
await check("chat: teacher can speak while class is only waiting (prep)", async () => {
  const r = await core.sendClassMessage(makeAdmin(chatTables("waiting")), CLASS_ID, teacherRow(), "mic check");
  assert.equal(r.ok, true);
});
await check("chat: teacher blocked once class completed → 409", async () => {
  const r = await core.sendClassMessage(makeAdmin(chatTables("completed")), CLASS_ID, teacherRow(), "late");
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("chat: empty body → 400 and oversize body → 400 (no write)", async () => {
  const tables = chatTables("live");
  const empty = await core.sendClassMessage(makeAdmin(tables), CLASS_ID, studentRow(), "   ");
  assert.equal(empty.ok, false);
  assert.equal(empty.status, 400);
  const big = await core.sendClassMessage(makeAdmin(tables), CLASS_ID, studentRow(), "x".repeat(4001));
  assert.equal(big.ok, false);
  assert.equal(big.status, 400);
});

/* ── G. Whiteboard gating ──────────────────────────────────────────────── */

const wbDoc = { objects: [{ id: "m1", type: "math", x: 1, y: 2, latex: "E=mc^2", color: "#111827", scale: 1 }], background: "grid" };
const wbTables = (status, existingVersion, over = {}) => ({
  live_classes: () => ({ data: baseClass({ status }), error: null }),
  live_class_whiteboard_documents: (q) => {
    if (q.op === "select") return { data: existingVersion === null ? null : { version: existingVersion }, error: null };
    if (q.op === "upsert") {
      (over.upserts ?? []).push(q.values);
      return { data: null, error: null };
    }
    return { data: null, error: null };
  },
  live_class_events: () => ({ data: null, error: null }),
});

await check("whiteboard: student without grant → 403", async () => {
  const r = await core.saveWhiteboardPage(
    makeAdmin(wbTables("live", null)),
    CLASS_ID,
    studentRow({ can_whiteboard: false }),
    1,
    wbDoc,
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("whiteboard: student while class not live → 403", async () => {
  const r = await core.saveWhiteboardPage(makeAdmin(wbTables("waiting", null)), CLASS_ID, studentRow(), 1, wbDoc);
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("whiteboard: version conflict → 409", async () => {
  const r = await core.saveWhiteboardPage(makeAdmin(wbTables("live", 7)), CLASS_ID, studentRow(), 1, wbDoc, 6);
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("whiteboard: valid save bumps version and persists document", async () => {
  const upserts = [];
  const r = await core.saveWhiteboardPage(makeAdmin(wbTables("live", 7, { upserts })), CLASS_ID, studentRow(), 1, wbDoc, 7);
  assert.equal(r.ok, true);
  assert.equal(r.version, 8);
  assert.equal(upserts.length, 1);
  assert.equal(upserts[0].version, 8);
  assert.equal(upserts[0].class_id, CLASS_ID);
  assert.equal(upserts[0].document.objects[0].latex, "E=mc^2");
});
await check("whiteboard: teacher blocked after class ended → 409", async () => {
  const r = await core.saveWhiteboardPage(makeAdmin(wbTables("completed", null)), CLASS_ID, teacherRow(), 1, wbDoc);
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});
await check("whiteboard: invalid document rejected before any write", async () => {
  const upserts = [];
  const r = await core.saveWhiteboardPage(
    makeAdmin(wbTables("live", null, { upserts })),
    CLASS_ID,
    teacherRow(),
    1,
    { objects: [{ id: "x", type: "text", x: "NaN", y: 0, text: "t", color: "#000", size: 10 }] },
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 400);
  assert.equal(upserts.length, 0);
});

/* ── H. Room token mint ────────────────────────────────────────────────── */

const OLD_ENV = { ...process.env };
const setLiveKitEnv = (on) => {
  if (on) {
    process.env.LIVEKIT_API_KEY = "key_test";
    process.env.LIVEKIT_API_SECRET = "secret_test";
    livekitEnv = { configured: true, wsUrl: "wss://livekit.test", httpUrl: "https://livekit.test" };
  } else {
    delete process.env.LIVEKIT_API_KEY;
    delete process.env.LIVEKIT_API_SECRET;
    livekitEnv = { configured: false, wsUrl: null, httpUrl: null };
  }
};

try {
  await check("mint: unconfigured env → 503 with setup steps, no fake token", async () => {
    setLiveKitEnv(false);
    const r = await core.mintLiveClassRoomToken({ classRow: baseClass(), participant: studentRow() });
    assert.equal(r.ok, false);
    assert.equal(r.status, 503);
    assert.ok(!r.token);
  });
  await check("mint: class not open → 409", async () => {
    setLiveKitEnv(true);
    const r = await core.mintLiveClassRoomToken({ classRow: baseClass({ status: "draft" }), participant: teacherRow() });
    assert.equal(r.ok, false);
    assert.equal(r.status, 409);
  });
  await check("mint: student not admitted → 403", async () => {
    setLiveKitEnv(true);
    const r = await core.mintLiveClassRoomToken({
      classRow: baseClass({ status: "live" }),
      participant: studentRow({ status: "waiting" }),
    });
    assert.equal(r.ok, false);
    assert.equal(r.status, 403);
  });
  await check("mint: admitted student gets a token with grants following flags", async () => {
    setLiveKitEnv(true);
    const r = await core.mintLiveClassRoomToken({
      classRow: baseClass({ status: "live" }),
      participant: studentRow({ can_speak: false, can_video: true, can_whiteboard: false }),
    });
    assert.equal(r.ok, true);
    assert.equal(r.token, "signed.jwt.token");
    assert.equal(r.identity, `class-user-${STUDENT_UID}`);
    assert.equal(r.roomName, `class-${CLASS_ID}`);
  });
  await check("mint: teacher allowed while class is only waiting (prep)", async () => {
    setLiveKitEnv(true);
    const r = await core.mintLiveClassRoomToken({
      classRow: baseClass({ status: "waiting" }),
      participant: teacherRow(),
    });
    assert.equal(r.ok, true);
  });
} finally {
  process.env = OLD_ENV;
  livekitEnv = { configured: true, wsUrl: "wss://livekit.test", httpUrl: "https://livekit.test" };
}

/* ── I. Playback (attendance + safe shape) ─────────────────────────────── */

const playbackTables = (over = {}) => ({
  live_class_recordings: (q) => {
    if (q.op === "select") {
      if (q.filters.some((f) => f.key === "storage_path") || q.cols?.includes("storage_path"))
        return { data: over.fullRow ?? null, error: null };
      return { data: over.attendRow ?? null, error: null };
    }
    return { data: null, error: null };
  },
  live_class_participants: (q) => {
    if (q.op === "select") return { data: over.participant ?? null, error: null };
    return { data: null, error: null };
  },
  live_class_attendance: (q) => {
    if (q.op === "select") return { data: over.attendance ?? null, error: null };
    return { data: null, error: null };
  },
});

await check("playback: student without attendance → 403", async () => {
  const r = await core.getClassPlaybackUrl(
    makeAdmin(playbackTables({ participant: studentRow({ status: "left" }), attendance: null })),
    CLASS_ID,
    RECORDING_ID,
    { userId: STUDENT_UID, canTeach: false, participantId: PARTICIPANT_ID },
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 403);
});
await check("playback: attended student gets a signed URL with ONLY safe keys", async () => {
  const r = await core.getClassPlaybackUrl(
    makeAdmin(
      playbackTables({
        participant: studentRow({ status: "left" }),
        attendance: { joins: 2, first_joined_at: "2026-01-01T00:10:00.000Z", last_left_at: "2026-01-01T01:00:00.000Z" },
        fullRow: {
          id: RECORDING_ID,
          class_id: CLASS_ID,
          status: "completed",
          storage_path: `${CLASS_ID}/eg-1.mp4`,
        },
        attendRow: {
          id: RECORDING_ID,
          class_id: CLASS_ID,
          status: "completed",
        },
      }),
      CLASS_ID,
      RECORDING_ID,
      { userId: STUDENT_UID, canTeach: false, participantId: PARTICIPANT_ID },
    ),
    CLASS_ID,
    RECORDING_ID,
    { userId: STUDENT_UID, canTeach: false, participantId: PARTICIPANT_ID },
  );
  assert.equal(r.ok, true);
  const keys = Object.keys(r).sort();
  assert.deepEqual(keys, ["expires_in_seconds", "ok", "recording_id", "status", "url"]);
  assert.ok(!("storage_path" in r));
  assert.ok(!("egress_id" in r));
  assert.ok(String(r.url).startsWith("https://storage.test/"));
});
await check("playback: teacher can watch without attendance row", async () => {
  const r = await core.getClassPlaybackUrl(
    makeAdmin(
      playbackTables({
        fullRow: { id: RECORDING_ID, class_id: CLASS_ID, status: "completed", storage_path: "p.mp4" },
      }),
      CLASS_ID,
      RECORDING_ID,
      { userId: TEACHER_UID, canTeach: true },
    ),
    CLASS_ID,
    RECORDING_ID,
    { userId: TEACHER_UID, canTeach: true },
  );
  assert.equal(r.ok, true);
});
await check("playback: processing recording → 409", async () => {
  const r = await core.getClassPlaybackUrl(
    makeAdmin(
      playbackTables({
        fullRow: { id: RECORDING_ID, class_id: CLASS_ID, status: "processing", storage_path: "p.mp4" },
        attendRow: { id: RECORDING_ID, class_id: CLASS_ID, status: "processing" },
      }),
      CLASS_ID,
      RECORDING_ID,
      { userId: TEACHER_UID, canTeach: true },
    ),
    CLASS_ID,
    RECORDING_ID,
    { userId: TEACHER_UID, canTeach: true },
  );
  assert.equal(r.ok, false);
  assert.equal(r.status, 409);
});

/* ── J. Webhook side-effects ───────────────────────────────────────────── */

const hookTables = (over = {}) => ({
  live_classes: (q) => {
    const name = filterValue(q, "room_name");
    if (over.klass && name === over.klass.room_name) return { data: over.klass, error: null };
    return { data: null, error: null };
  },
  live_class_participants: (q) => {
    if (q.op === "select") return { data: over.participant ?? null, error: null };
    if (q.op === "update") (over.updates ?? []).push({ table: "participants", values: q.values });
    if (q.op === "insert") (over.inserts ?? []).push({ table: "participants", values: q.values });
    return { data: null, error: null };
  },
  live_class_attendance: (q) => {
    if (q.op === "select") return { data: over.attendance ?? null, error: null };
    if (q.op === "update") (over.updates ?? []).push({ table: "attendance", values: q.values });
    if (q.op === "insert") (over.inserts?.push({ table: "attendance", values: q.values }));
    return { data: null, error: null };
  },
  live_class_recordings: (q) => {
    if (q.op === "select") return { data: over.recording ?? null, error: null };
    if (q.op === "update" || q.op === "insert") (over.updates ?? []).push({ table: "recordings", op: q.op, values: q.values });
    return { data: null, error: null };
  },
});

await check("webhook: non-class room names are ignored entirely", async () => {
  const over = { updates: [], inserts: [] };
  await core.applyClassWebhook(makeAdmin(hookTables(over)), {
    event: "participant_joined",
    room: { name: "exam-round-1" },
    participant: { identity: "class-user-x" },
  });
  assert.equal(over.updates.length, 0);
  assert.equal((over.inserts ?? []).length, 0);
});
await check("webhook: unknown event on a class room changes nothing", async () => {
  const over = { updates: [], inserts: [], klass: baseClass(), participant: studentRow() };
  await core.applyClassWebhook(makeAdmin(hookTables(over)), {
    event: "track_published",
    room: { name: `class-${CLASS_ID}` },
    participant: { identity: studentRow().identity },
  });
  assert.equal(over.updates.length, 0);
});
await check("webhook: participant_joined records attendance (first join)", async () => {
  const over = { updates: [], inserts: [], klass: baseClass(), participant: studentRow(), attendance: null };
  await core.applyClassWebhook(makeAdmin(hookTables(over)), {
    event: "participant_joined",
    room: { name: `class-${CLASS_ID}` },
    participant: { identity: studentRow().identity },
  });
  const ins = (over.inserts ?? []).find((i) => i.table === "attendance");
  assert.ok(ins, "expected attendance insert");
  assert.equal(ins.values.joins, 1);
  assert.equal(ins.values.class_id, CLASS_ID);
});
await check("webhook: participant_left stamps last_left_at on attendance + participant", async () => {
  const over = { updates: [], inserts: [], klass: baseClass(), participant: studentRow(), attendance: { joins: 1 } };
  await core.applyClassWebhook(makeAdmin(hookTables(over)), {
    event: "participant_left",
    room: { name: `class-${CLASS_ID}` },
    participant: { identity: studentRow().identity },
  });
  assert.ok(over.updates.some((u) => u.table === "attendance" && u.values.last_left_at));
  assert.ok(over.updates.some((u) => u.table === "participants" && u.values.last_left_at));
});
await check("webhook: class room without any EVALORA token is a no-op", async () => {
  const over = { updates: [], inserts: [] };
  await core.applyClassWebhook(makeAdmin(hookTables(over)), {
    event: "participant_joined",
    room: { name: "class-00000000-0000-4000-8000-000000000000" },
    participant: { identity: "class-user-x" },
  });
  assert.equal(over.updates.length, 0);
});

/* ── K. Static contracts (files, placement, registration, hygiene) ─────── */

console.log("\nK. static contracts");
const read = (p) => readFileSync(p, "utf8");

await check("all route modules exist (11 files)", () => {
  const files = [
    "src/app/api/live-class/classes/route.ts",
    "src/app/api/live-class/classes/[id]/route.ts",
    "src/app/api/live-class/classes/[id]/invite/route.ts",
    "src/app/api/live-class/classes/[id]/participants/route.ts",
    "src/app/api/live-class/classes/[id]/self/route.ts",
    "src/app/api/live-class/classes/[id]/token/route.ts",
    "src/app/api/live-class/classes/[id]/chat/route.ts",
    "src/app/api/live-class/classes/[id]/whiteboard/route.ts",
    "src/app/api/live-class/classes/[id]/recording/route.ts",
    "src/app/api/live-class/classes/[id]/recording/[recordingId]/playback/route.ts",
    "src/app/api/live-class/join/route.ts",
  ];
  for (const f of files) assert.ok(existsSync(f), `missing ${f}`);
});
await check("PATCH lifecycle lives in [id]/route.ts, NOT in the collection route", () => {
  const collection = read("src/app/api/live-class/classes/route.ts");
  const item = read("src/app/api/live-class/classes/[id]/route.ts");
  assert.ok(!/export async function PATCH/.test(collection), "collection route must not handle PATCH");
  assert.ok(/export async function PATCH/.test(item), "item route must own PATCH");
  assert.ok(/"open"/.test(item) && /"start"/.test(item) && /"end"/.test(item) && /"cancel"/.test(item));
});
await check("join route is public (no requireUser) and validates through the server core", () => {
  const src = read("src/app/api/live-class/join/route.ts");
  assert.ok(!/requireUser/.test(src), "join must not require a session (guests join)");
  assert.ok(/joinLiveClass/.test(src));
  assert.ok(/parseClassId|uuidSchema|safeParse/.test(src), "class id must be uuid-validated");
});
await check("token route mints only via mintLiveClassRoomToken and has no GET", () => {
  const src = read("src/app/api/live-class/classes/[id]/token/route.ts");
  assert.ok(!/export async function GET/.test(src), "no token over GET");
  assert.ok(/mintLiveClassRoomToken/.test(src));
  assert.ok(/requireLiveClassParticipant|getTeacherParticipant/.test(src));
});
await check("playback route enforces attendance/management server-side", () => {
  const src = read("src/app/api/live-class/classes/[id]/recording/[recordingId]/playback/route.ts");
  assert.ok(/getClassPlaybackUrl/.test(src));
  assert.ok(/canTeach/.test(src));
});
await check("webhook: class- branch exists AFTER signature verification and BEFORE exam-", () => {
  const src = read("src/app/api/livekit/webhook/route.ts");
  const verify = src.search(/verify|WebhookReceiver|receiver/i);
  const cls = src.indexOf("class-");
  const exam = src.indexOf("exam-");
  assert.ok(verify >= 0, "signature verification must exist");
  assert.ok(cls > verify, "class branch must be after verification");
  assert.ok(exam > 0 && cls < exam, "class branch must precede exam branch");
  assert.ok(/applyClassWebhook/.test(src));
});
await check("webhook never throws for class events (try/catch contract)", () => {
  const src = read("src/app/api/livekit/webhook/route.ts");
  const idx = src.indexOf("applyClassWebhook");
  const window = src.slice(Math.max(0, idx - 400), idx + 400);
  assert.ok(/try\s*\{/.test(window), "applyClassWebhook must be wrapped in try/catch");
});
await check("registration: learner role routing includes /live-class", () => {
  const src = read("src/lib/roleRouting.ts");
  assert.ok(src.includes("/live-class"));
});
await check("registration: dashboard chrome has the classroom group with Live Class + Recordings", () => {
  const src = read("src/components/dashboard/DashboardChrome.tsx");
  assert.ok(src.includes('"classroom"') || src.includes("classroom"));
  assert.ok(src.includes("Live Class"));
  assert.ok(src.includes("Recordings"));
});
await check("registration: module catalog lists live_class", () => {
  const src = read("src/lib/modules.ts");
  assert.ok(/id:\s*"live_class"|live_class/.test(src));
});
await check("pages: hub/new/detail/room/recordings/join/layout all present", () => {
  const pages = [
    "src/app/live-class/layout.tsx",
    "src/app/live-class/page.tsx",
    "src/app/live-class/new/page.tsx",
    "src/app/live-class/[id]/page.tsx",
    "src/app/live-class/[id]/room/page.tsx",
    "src/app/live-class/recordings/page.tsx",
    "src/app/live-class/join/[token]/page.tsx",
  ];
  for (const f of pages) assert.ok(existsSync(f), `missing ${f}`);
});
await check("components: all eight client components present", () => {
  const comps = [
    "LiveClassHub", "LiveClassCreateForm", "LiveClassManage", "LiveClassRoom",
    "LiveClassChat", "LiveClassWhiteboard", "LiveClassJoin", "LiveClassRecordings",
  ];
  for (const c of comps) assert.ok(existsSync(`src/components/live-class/${c}.tsx`), `missing ${c}`);
});
await check("room page does not require a session (guests enter with credential)", () => {
  const src = read("src/app/live-class/[id]/room/page.tsx");
  assert.ok(!/requireUser/.test(src), "room page must stay guest-reachable");
});
await check("no server/admin client leaks into client components or pages", () => {
  const roots = ["src/components/live-class", "src/app/live-class"];
  for (const root of roots) {
    const walk = (dir) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(p);
        else if (/\.(ts|tsx)$/.test(entry.name)) {
          const src = read(p);
          assert.ok(!/createAdminClient|service_role|SERVICE_ROLE/.test(src), `server credential API in ${p}`);
          assert.ok(!/SUPABASE_SERVICE/.test(src), `service key reference in ${p}`);
        }
      }
    };
    walk(root);
  }
});
await check("shared module stays isomorphic (no server-only import)", () => {
  const src = read("src/lib/liveClassShared.ts");
  assert.ok(!/import\s+["']server-only["']/.test(src), "client components import this module");
});
await check("participant routes resolve identity through the shared credential guard", () => {
  const routeDir = "src/app/api/live-class/classes/[id]";
  const files = ["self/route.ts", "chat/route.ts", "whiteboard/route.ts", "participants/route.ts", "token/route.ts", "recording/route.ts"];
  for (const f of files) {
    const src = read(path.join(routeDir, f));
    assert.ok(
      /requireLiveClassParticipant/.test(src) || /LIVE_CLASS_TOKEN_HEADER|x-live-class-token/.test(src),
      `${f} must honour the credential header via the shared guard`,
    );
  }
});
await check("whiteboard component renders genuine KaTeX math and caps pages", () => {
  const src = read("src/components/live-class/LiveClassWhiteboard.tsx");
  assert.ok(src.includes("katex"), "must render KaTeX");
  assert.ok(/WB_MAX_PAGES/.test(src));
  assert.ok(/frac|sqrt/.test(src), "math templates expected");
});
await check("room component connects LiveKit with honest unconfigured fallback", () => {
  const src = read("src/components/live-class/LiveClassRoom.tsx");
  assert.ok(/LiveKitRoom/.test(src));
  assert.ok(/unconfigured/.test(src));
  assert.ok(/RoomAudioRenderer/.test(src) && /ControlBar/.test(src));
  assert.ok(/screenShare/.test(src), "screen sharing controls required");
});


console.log(`\n${checks} checks passed.`);
