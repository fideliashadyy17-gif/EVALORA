// Execute the REAL Areas of Concentration submit route against a REAL
// PostgreSQL (PGlite) built by the REAL migrations.
//
// Nothing in the write path is stubbed. Resolving the invitation token,
// deriving the seat from it, upserting the submission, replacing the topics and
// appending a revision all run as SQL against the same DDL production uses.
// Only two boundaries are substituted:
//
//   · the Supabase client becomes a small explicit SQL adapter over PGlite,
//     because this suite must run with no network and no credentials;
//   · nothing else — `resolveInvite` and `touchInviteActivity` are the real
//     library functions, and the route's guards are the guards under test.
//
// What this proves that grepping the source cannot: a teacher who has no
// EVALORA account saves a draft, submits, reopens the same link and updates
// that same contribution — one row, two revisions, never a duplicate — and a
// forged payload cannot move the write into another class or subject.
//
// Run: node scripts/test-areas-of-concentration-submit-route.mjs
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire, Module } from "node:module";
import path from "node:path";
import ts from "typescript";
import { PGlite } from "@electric-sql/pglite";

const require = createRequire(import.meta.url);

let checks = 0;
let failures = 0;
function check(label, fn) {
  return Promise.resolve()
    .then(fn)
    .then(() => {
      console.log(`  ✓ ${label}`);
      checks += 1;
    })
    .catch((err) => {
      failures += 1;
      console.log(`  ✗ ${label}\n    ${err.message}`);
    });
}

/* ── 1. A real database, built by the real migrations ───────────────────── */

const ORG = "0a400000-0000-4000-8000-000000000001";
const ROUND = "072b75ec-6c6a-4545-8d6f-be18a23a1ff2";
const SEAT = {
  token: "11111111-1111-4111-8111-111111111111",
  grade: "Grade 4",
  subject: "english_maths",
};

const db = new PGlite();

// Supabase's auth schema is not in a bare PostgreSQL. Shim it exactly as the
// migration suite does so the migration text itself stays verbatim.
await db.exec(`
  create schema if not exists auth;
  create role anon;
  create role authenticated;
  create or replace function auth.uid() returns uuid language sql stable as $$ select null::uuid $$;
  create or replace function auth.role() returns text language sql stable as $$ select 'authenticated'::text $$;
`);
// The surrounding tables must exist BEFORE the migration: the AOC tables carry
// foreign keys to organizations, so a blank database fails the DDL exactly as
// the migration suite already documents. Their real shapes are reproduced so a
// wrong column name fails loudly here rather than in production.
await db.exec(`
  create table if not exists organizations (id uuid primary key, slug text, name text);
  create table if not exists academic_years (id uuid primary key, organization_id uuid, label text);
  create table if not exists profiles (id uuid primary key, email text, full_name text);
  create table if not exists classes (
    id uuid primary key,
    organization_id uuid,
    name text,
    grade_order integer,
    status text
  );
  create table if not exists organization_members (
    id uuid primary key default gen_random_uuid(),
    organization_id uuid not null,
    user_id uuid,
    role text not null,
    status text not null default 'active'
  );
  alter table profiles add column if not exists platform_role text;
  alter table profiles add column if not exists status text default 'active';
  create function public.is_super_admin() returns boolean language sql security definer stable as $$
    select exists (select 1 from public.profiles where id = auth.uid() and platform_role = 'super_admin' and status = 'active');
  $$;
  create function public.org_role(p_org uuid) returns text language sql security definer stable as $$
    select role from public.organization_members
     where organization_id = p_org and user_id = auth.uid() and status = 'active' limit 1;
  $$;
  create function public.is_org_member(p_org uuid) returns boolean language sql security definer stable as $$
    select public.org_role(p_org) is not null;
  $$;
  create function public.can_manage_org(p_org uuid) returns boolean language sql security definer stable as $$
    select coalesce(public.org_role(p_org) in ('owner','admin'), false);
  $$;
  insert into organizations (id, slug, name) values ('${ORG}', 'ois', 'Oak International School');
`);

for (const file of [
  "supabase/migrations/20261202120000_areas_of_concentration.sql",
  "supabase/migrations/20261202130000_aoc_token_access.sql",
]) {
  await db.exec(readFileSync(file, "utf8"));
}

await db.exec(`
  insert into public.competition_submission_rounds
    (id, organization_id, competition_key, title, academic_year_label, status, opens_at, closes_at)
  values ('${ROUND}', '${ORG}', 'abacus-mental-maths', 'Abacus Mental Maths', '2026–2027', 'open',
          now() - interval '1 day', now() + interval '30 days');
`);
await db.query(
  `insert into public.competition_submission_invites
     (round_id, organization_id, token, class_grade, subject, expires_at)
   values ($1, $2, $3, $4, $5, now() + interval '30 days')`,
  [ROUND, ORG, SEAT.token, SEAT.grade, SEAT.subject],
);

/* ── 2. A Supabase-shaped client that executes real SQL ─────────────────── */

function makeClient(log) {
  function builder(table) {
    let action = "select";
    let payload = null;
    let columns = null;
    const orderClauses = [];
    let maxRows = null;
    const filters = []; // {col, op, value}

    // `select("a, b, rel(x, y)")` is PostgREST's projection syntax. A plain
    // `select *` would silently satisfy the route while hiding a wrong column
    // name, so the projection is honoured: requested columns are checked
    // against the real table, and an embedded resource is resolved by its
    // foreign key.
    async function project(rows) {
      if (!columns || columns.trim() === "*") return rows;
      const specs = [];
      let depth = 0;
      let buf = "";
      for (const ch of columns) {
        if (ch === "(") depth += 1;
        if (ch === ")") depth -= 1;
        if (ch === "," && depth === 0) {
          specs.push(buf.trim());
          buf = "";
        } else buf += ch;
      }
      if (buf.trim()) specs.push(buf.trim());

      const embedded = specs.filter((s) => s.includes("("));
      // `*` inside a mixed projection means "every base column", which is what
      // the adapter already returns, so it contributes nothing to narrow.
      const flat = specs.filter((s) => !s.includes("(") && s !== "*");
      if (!rows.length) return rows;

      const out = [];
      for (const row of rows) {
        // `*` means "every base column": keep the row, then add or replace the
        // embedded resources. Dropping the base columns here would make the
        // route read `undefined` for the very ids it needs.
        const projected = specs.includes("*") ? { ...row } : {};
        for (const col of flat) {
          if (!(col in row)) {
            throw new Error(`column "${col}" does not exist on ${table}`);
          }
          projected[col] = row[col];
        }
        for (const spec of embedded) {
          const [, rel, inner] = spec.match(/^([a-z_]+)\((.+)\)$/i) ?? [];
          if (!rel) throw new Error(`cannot parse embed ${spec}`);
          // PostgREST infers the join column from the relationship. The
          // practical rule is the last segment of the table name, singularised:
          // `organizations → organization_id`,
          // `competition_submission_rounds → round_id`.
          const lastToken = rel.split("_").pop().replace(/s$/, "");
          const fk = [ `${rel}_id`, `${lastToken}_id` ].find((c) => c in row);
          if (!fk) throw new Error(`no join column for embed ${rel} on ${table}`);
          const cols = inner.split(",").map((c) => c.trim());
          const target = (await db.query(`select ${cols.join(", ")} from ${rel} where id = $1`, [row[fk]])).rows[0];
          projected[rel] = target ?? null;
        }
        out.push(projected);
      }
      return out;
    }

    function where() {
      if (!filters.length) return { clause: "", binds: [] };
      const binds = [];
      const parts = filters.map((f) => {
        if (f.op === "is") return `${f.col} is null`;
        if (f.op === "in") {
          const placeholders = f.value.map((v) => {
            binds.push(v);
            return `$${binds.length}`;
          });
          return `${f.col} in (${placeholders.join(", ")})`;
        }
        if (f.op === "not null") return `${f.col} is not null`;
        binds.push(f.value);
        return `${f.col} ${f.op} $${binds.length}`;
      });
      return { clause: ` where ${parts.join(" and ")}`, binds };
    }

    async function execute() {
      const w = where();
      const tail = `${orderClauses.length ? ` order by ${orderClauses.join(", ")}` : ""}${maxRows ? ` limit ${maxRows}` : ""}`;

      if (action === "select") {
        const res = await db.query(`select * from public.${table}${w.clause}${tail}`, w.binds);
        return project(res.rows);
      }
      if (action === "insert") {
        const rows = Array.isArray(payload) ? payload : [payload];
        const out = [];
        for (const row of rows) {
          const cols = Object.keys(row);
          const binds = cols.map((c) => row[c]);
          const placeholders = cols.map((_, i) => `$${i + 1}`);
          const res = await db.query(
            `insert into public.${table} (${cols.join(", ")}) values (${placeholders.join(", ")}) returning *`,
            binds,
          );
          out.push(...res.rows);
        }
        log?.push({ action, table, rows: out.length });
        return out;
      }
      if (action === "update") {
        const cols = Object.keys(payload);
        const binds = cols.map((c) => payload[c]);
        const sets = cols.map((c, i) => `${c} = $${i + 1}`);
        const whereBinds = [];
        const whereParts = filters.map((f) => {
          if (f.op === "is") return `${f.col} is null`;
          whereBinds.push(f.value);
          return `${f.col} ${f.op} $${sets.length + whereBinds.length}`;
        });
        const clause = whereParts.length ? ` where ${whereParts.join(" and ")}` : "";
        const res = await db.query(
          `update public.${table} set ${sets.join(", ")}${clause} returning *`,
          [...binds, ...whereBinds],
        );
        log?.push({ action, table, rows: res.rows.length });
        return res.rows;
      }
      if (action === "delete") {
        const res = await db.query(`delete from public.${table}${w.clause} returning *`, w.binds);
        log?.push({ action, table, rows: res.rows.length });
        return res.rows;
      }
      throw new Error(`unsupported action: ${action}`);
    }

    const api = {
      select(cols) {
        if (action === "select" && typeof cols === "string") columns = cols;
        return api;
      },
      insert(data) {
        action = "insert";
        payload = data;
        return api;
      },
      update(data) {
        action = "update";
        payload = data;
        return api;
      },
      delete() {
        action = "delete";
        return api;
      },
      order(col) {
        orderClauses.push(col);
        return api;
      },
      limit(n) {
        maxRows = n;
        return api;
      },
      eq(col, value) {
        filters.push({ col, op: "=", value });
        return api;
      },
      in(col, values) {
        filters.push({ col, op: "in", value: values });
        return api;
      },
      neq(col, value) {
        filters.push({ col, op: "<>", value });
        return api;
      },
      is(col, value) {
        filters.push({ col, op: value === null ? "is" : "=", value });
        return api;
      },
      not(col, op, value) {
        filters.push({ col, op: op === "is" && value === null ? "not null" : op, value });
        return api;
      },
      async maybeSingle() {
        const rows = await execute();
        return { data: rows[0] ?? null, error: null };
      },
      async single() {
        const rows = await execute();
        if (!rows.length) return { data: null, error: { message: "no rows" } };
        return { data: rows[0], error: null };
      },
      // `returning` is a PostgREST convention: `.insert(...).select()` yields
      // the inserted rows. Awaiting the builder directly yields them too.
      // Awaiting a PostgREST builder yields `{ data, error }` — never a bare
      // array. Returning the rows directly here would make every caller's
      // `const { data }` destructure to undefined and look like an empty table.
      then(resolve, reject) {
        return execute().then((rows) => resolve({ data: rows, error: null }), reject);
      },
    };
    return api;
  }
  return { from: builder };
}

/* ── 3. Load the real library and the real route ────────────────────────── */

const compiledDir = path.resolve("scripts/.aoc-route-build");
const compile = (file, out) => {
  const target = path.resolve(compiledDir, out);
  return { target, code: ts.transpileModule(readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText };
};

const aocCopy = compile("src/lib/competitions/aocCopy.ts", "aocCopy.cjs");
const aocLib = compile("src/lib/competitions/areasOfConcentration.ts", "areasOfConcentration.cjs");
const route = compile("src/app/api/competitions/areas-of-concentration/submit/route.ts", "submit.cjs");

function loadModule({ target, code }, deps) {
  const mod = new Module(target);
  mod.filename = target;
  mod.paths = Module._nodeModulePaths(path.dirname(target));
  mod.require = (id) => {
    if (id in deps) return deps[id];
    if (id === "server-only" || id === "next/cache" || id === "next/headers") return {};
    return require(id);
  };
  mod._compile(code, target);
  return mod.exports;
}

const copyModule = loadModule(aocCopy, {});
// The org branding helper reads the organization row to render the letterhead.
// Only its I/O boundary is replaced; the row it needs really is in the database.
const orgIdentity = {
  async resolveOrganizationIdentity() {
    const row = (await db.query("select id, slug, name from organizations where slug = 'ois'")).rows[0];
    return { id: row.id, slug: row.slug, name: row.name, logoUrl: null };
  },
};

const libModule = loadModule(aocLib, {
  "@/lib/supabase/server": { createAdminClient: () => makeClient(clientLog) },
  "@/lib/competitions/aocCopy": copyModule,
  "./aocCopy": copyModule,
  "@/lib/orgIdentity": orgIdentity,
});
const routeModule = loadModule(route, {
  "@/lib/competitions/areasOfConcentration": libModule,
  "@/lib/competitions/aocCopy": copyModule,
  "@/lib/supabase/server": { createAdminClient: () => makeClient(clientLog) },
  "@/lib/orgIdentity": orgIdentity,
});

const POST = routeModule.POST;
let clientLog = [];

function post(body) {
  return POST(
    new Request("http://test.local/api/competitions/areas-of-concentration/submit", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    }),
  );
}
async function json(response) {
  return { status: response.status, body: await response.json().catch(() => null) };
}
async function counts() {
  const [subs, topics, revs] = await Promise.all([
    db.query("select count(*)::int as n from public.competition_submissions"),
    db.query("select count(*)::int as n from public.competition_submission_topics"),
    db.query("select count(*)::int as n from public.competition_submission_revisions"),
  ]);
  return { subs: subs.rows[0].n, topics: topics.rows[0].n, revs: revs.rows[0].n };
}

console.log("AOC submit route — real route, real SQL, no account");
console.log(`  database : PGlite built from migrations 20261202120000 + 20261202130000`);
console.log(`  seat     : ${SEAT.grade} / ${SEAT.subject} — token only, no session, no user row`);
console.log("");

/* ── 4. The journey ─────────────────────────────────────────────────────── */

await check("a teacher with no account saves a draft", async () => {
  const { status, body } = await json(await post({
    token: SEAT.token,
    mode: "draft",
    fullName: "Awa Test Teacher",
    topics: [{ title: "Fractions", description: "Equivalent fractions" }],
    generalComment: "Class is comfortable with fractions.",
  }));
  assert.equal(status, 200, JSON.stringify(body));
  assert.equal(body.ok, true);
  const c = await counts();
  assert.deepEqual(c, { subs: 1, topics: 1, revs: 1 });
});

await check("the seat is taken from the invitation, not the payload", async () => {
  const row = (await db.query("select class_grade, subject, teacher_name, teacher_user_id from public.competition_submissions")).rows[0];
  assert.equal(row.class_grade, SEAT.grade);
  assert.equal(row.subject, SEAT.subject);
  assert.equal(row.teacher_user_id, null);
  assert.equal(row.teacher_name, "Awa Test Teacher");
});

await check("a payload cannot move the write to another grade or subject", async () => {
  const wrongSubject = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher",
    subject: "french_maths", topics: [],
  }));
  assert.equal(wrongSubject.status, 400);
  assert.equal(wrongSubject.body.error, "subject_mismatch");
  const wrongGrade = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher",
    grade: "Grade 9", topics: [],
  }));
  assert.equal(wrongGrade.status, 400);
  assert.equal(wrongGrade.body.error, "grade_mismatch");
  const c = await counts();
  assert.deepEqual(c, { subs: 1, topics: 1, revs: 1 }, "a rejected payload wrote nothing");
});

await check("reopening the same link edits that contribution, not a new one", async () => {
  const { status } = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher",
    topics: [{ title: "Fractions" }, { title: "Decimals" }],
  }));
  assert.equal(status, 200);
  const c = await counts();
  assert.equal(c.subs, 1, "still exactly one submission");
  assert.equal(c.topics, 2, "topics were replaced, not appended");
  assert.equal(c.revs, 2, "each save appends one revision");
});

await check("an empty submission is refused before it touches the table", async () => {
  const { status, body } = await json(await post({
    token: SEAT.token, mode: "submit", fullName: "Awa Test Teacher", topics: [],
  }));
  assert.equal(status, 400);
  assert.equal(body.error, "topics_required");
});

await check("submitting moves the same row to submitted", async () => {
  const { status, body } = await json(await post({
    token: SEAT.token, mode: "submit", fullName: "Awa Test Teacher",
    topics: [{ title: "Fractions" }, { title: "Decimals" }, { title: "Geometry" }],
    generalComment: "Ready for the Committee.",
  }));
  assert.equal(status, 200, JSON.stringify(body));
  const row = (await db.query("select status, submitted_at, revision from public.competition_submissions")).rows[0];
  assert.equal(row.status, "submitted");
  assert.ok(row.submitted_at, "submitted_at is stamped");
  const c = await counts();
  assert.deepEqual(c, { subs: 1, topics: 3, revs: 3 });
});

await check("the organizer's view reads back exactly what was submitted", async () => {
  const submissions = await libModule.listRoundSubmissions(ROUND);
  assert.equal(submissions.length, 1);
  assert.equal(submissions[0].teacherName, "Awa Test Teacher");
  const revisions = await libModule.listRevisions(submissions[0].id);
  assert.equal(revisions.length, 3, "three revisions: two drafts, one submission");
});

await check("a name shorter than two characters is refused", async () => {
  const { status, body } = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "A", topics: [],
  }));
  assert.equal(status, 400);
  assert.equal(body.error, "name_required");
});

await check("an unknown token is a 404 and writes nothing", async () => {
  const { status } = await json(await post({
    token: "99999999-9999-4999-8999-999999999999", mode: "draft",
    fullName: "Nobody", topics: [{ title: "x" }],
  }));
  assert.equal(status, 404);
  assert.equal((await counts()).subs, 1);
});

await check("a revoked link is refused with 410 and writes nothing", async () => {
  await db.query("update public.competition_submission_invites set revoked_at = now() where token = $1", [SEAT.token]);
  const { status, body } = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher", topics: [{ title: "x" }],
  }));
  assert.equal(status, 410);
  assert.equal(body.error, "invite_revoked");
  assert.equal((await counts()).topics, 3, "the stored contribution was left untouched");
});

await check("reinstating the link restores access without losing the work", async () => {
  await db.query("update public.competition_submission_invites set revoked_at = null where token = $1", [SEAT.token]);
  const { status } = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher",
    topics: [{ title: "Fractions" }, { title: "Decimals" }, { title: "Geometry" }],
  }));
  assert.equal(status, 200);
  const c = await counts();
  assert.deepEqual(c, { subs: 1, topics: 3, revs: 4 });
});

await check("a round that closes refuses writes but keeps the record", async () => {
  await db.query("update public.competition_submission_rounds set closes_at = now() - interval '1 minute' where id = $1", [ROUND]);
  const { status, body } = await json(await post({
    token: SEAT.token, mode: "draft", fullName: "Awa Test Teacher", topics: [{ title: "Late" }],
  }));
  assert.equal(status, 409);
  assert.equal(body.error, "round_closed");
  const row = (await db.query("select status from public.competition_submissions")).rows[0];
  assert.equal(row.status, "submitted", "the submitted contribution survives the deadline");
});

await db.close();

console.log("");
if (failures) {
  console.log(`${failures} failure(s), ${checks} passed.`);
  process.exit(1);
}
console.log(`${checks} checks passed — the token really is the credential.`);
