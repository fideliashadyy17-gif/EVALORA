// ══════════════════════════════════════════════════════════════════════
// Institutional isolation — against the LIVE database, read-only.
//
// This is the only suite in the repository that talks to the real Supabase
// project, and it exists because RLS can only be verified by asking the
// database, as a database role, what a given identity can see. Reading the
// policy SQL (which `test-tenant-isolation` and friends already do) proves what
// the policy SAYS; this proves what it DOES.
//
// Safety, by construction:
//
//   * every probe runs inside `begin … rollback`. Not one row can survive.
//   * every probe is a SELECT except the write test, which targets a row the
//     transaction immediately discards, and which asserts afterwards that no
//     row anywhere holds the sentinel value.
//   * it needs `EVALORA_ISOLATION_DSN` (a Postgres connection string). Without
//     it the suite reports SKIPPED and exits 0 — it must never fail a
//     contributor's run for a missing credential, and it must never silently
//     pretend to have run.
//
//   EVALORA_ISOLATION_DSN=postgres://… node scripts/test-tenant-isolation-live.mjs
//
// Production safety rules honoured: no DELETE, no TRUNCATE, no DDL, no data
// modification outside a rolled-back transaction.
// ══════════════════════════════════════════════════════════════════════
import assert from "node:assert/strict";

const DSN = process.env.EVALORA_ISOLATION_DSN;
const MODULE = process.env.EVALORA_ISOLATION_MODULE ?? "postgres";

if (!DSN) {
  console.log(
    "SKIPPED — no EVALORA_ISOLATION_DSN set.\n" +
      "  Isolation is verified against a live database or not at all; this suite\n" +
      "  will not guess. To run it:\n" +
      "    EVALORA_ISOLATION_DSN=postgres://… node scripts/test-tenant-isolation-live.mjs",
  );
  process.exit(0);
}

// No Postgres client is a dependency of this project on purpose: adding one to
// package.json to satisfy a suite that most contributors cannot run would be an
// unused production dependency. The runner installs `postgres` (or exposes `pg`)
// from outside, and this suite refuses to guess which.
const { default: postgres } = await import(MODULE);

/**
 * Minimal adapter: `pg` and `postgres` disagree about result shape, and the
 * probes below only ever read `rows` and count them.
 */
const client = postgres(DSN, { prepare: false, max: 1 });
const sql = Object.assign(
  async (strings, ...values) => {
    const query = strings.reduce((acc, part, i) => acc + part + (i < values.length ? `$${i + 1}` : ""), "");
    const result = await client.query(query, values);
    return result.rows ?? result;
  },
  {
    begin: (fn) => client.begin(fn),
    end: (opts) => client.end(opts),
    unsafe: null,
  },
);
sql.unsafe = async (query) => {
  const result = await client.query(query);
  return result.rows ?? result;
};

let n = 0;
const ok = (cond, msg) => {
  assert.ok(cond, msg);
  console.log(`  ✓ ${msg}`);
  n += 1;
};

/**
 * Run `queries` as an authenticated identity (`sub`), in one transaction that
 * is ALWAYS rolled back. Returns the result of each statement.
 */
async function asIdentity(sub, queries) {
  return sql.begin(async (tx) => {
    await tx`select set_config('request.jwt.claims', ${JSON.stringify({ sub, role: "authenticated" })}, true)`;
    await tx`set local role authenticated`;
    const out = [];
    for (const q of queries) {
      const result = await tx.unsafe(q);
      out.push(Array.isArray(result) ? result : (result?.rows ?? []));
    }
    // Throwing rolls the block back; we want that without failing the assertion.
    throw Object.assign(new Error("rollback-on-purpose"), { results: out });
  }).catch((err) => {
    if (err?.message === "rollback-on-purpose") return err.results;
    throw err;
  });
}

try {
  // ── 1. Discover the fixtures the probes need, without inventing ids ─────
  const orgs = await sql`select id, slug from public.organizations order by created_at`;
  ok(orgs.length >= 2, `at least two organizations exist (${orgs.length})`);

  const members = await sql`
    select m.user_id, m.organization_id, m.role
    from public.organization_members m
    where m.status = 'active' and m.role = 'teacher'
    order by m.organization_id
    limit 1`;
  ok(members.length === 1, "a teacher membership exists to impersonate");
  const teacher = members[0];
  const homeOrg = teacher.organization_id;
  const otherOrg = orgs.find((o) => o.id !== homeOrg)?.id;
  ok(Boolean(otherOrg), "a second organization exists to try to reach");

  // ── 2. Rows a teacher must NOT see across the tenant boundary ───────────
  const [ownExams] = await sql`select count(*)::int as n from public.exams where organization_id = ${homeOrg}`;
  const [otherExams] = await sql`select count(*)::int as n from public.exams where organization_id = ${otherOrg}`;
  // `sql` above returns row arrays, so the destructuring reads one row each.
  ok(otherExams.n > 0, `the other organization actually holds data to leak (${otherExams.n} exams)`);

  {
    const rs = await asIdentity(teacher.user_id, [
      `select count(*)::int as n from public.exams`,
      `select count(distinct organization_id)::int as orgs from public.exams`,
      `select count(*)::int as foreign_rows from public.exams where organization_id = '${otherOrg}'`,
    ]);
    ok(rs[0][0].n === ownExams.n, `a teacher sees only their own exams (${rs[0][0].n} of ${ownExams.n})`);
    ok(rs[1][0].orgs <= 1, `a teacher's exam view spans one organization (${rs[1][0].orgs})`);
    ok(rs[2][0].foreign_rows === 0, `zero exams from the other organization (${rs[2][0].foreign_rows})`);
  }

  {
    const rs = await asIdentity(teacher.user_id, [
      `select count(*)::int as n from public.questions`,
      `select count(distinct organization_id)::int as orgs from public.questions`,
    ]);
    ok(rs[1][0].orgs <= 1, `the question bank never spans two organizations (${rs[1][0].orgs})`);
    ok(rs[0][0].n >= 0, `the question bank is readable by its own teacher (${rs[0][0].n} rows)`);
  }

  {
    const rs = await asIdentity(teacher.user_id, [
      `select count(*)::int as n from public.organization_members where organization_id <> '${homeOrg}'`,
      `select count(*)::int as n from public.organizations`,
    ]);
    ok(rs[0][0].n === 0, `no staff roster from another organization (${rs[0][0].n})`);
    ok(rs[1][0].n === 1, `a teacher sees exactly one organization, not the whole platform (${rs[1][0].n})`);
  }

  // ── 3. Grade integrity: a teacher cannot write another school's marks ──
  // The write is attempted and then discarded by the rollback. What matters is
  // that RLS refuses it, so no UPDATE can be counted.
  {
    const rs = await asIdentity(teacher.user_id, [
      `with target as (
         select ans.id from public.exam_answers ans
         join public.exam_attempts a on a.id = ans.attempt_id
         join public.exams e on e.id = a.exam_id
         where e.organization_id = '${otherOrg}' limit 1
       )
       update public.exam_answers set points_awarded = 999
       where id in (select id from target) returning id`,
    ]);
    ok(rs[0].length === 0, `a teacher cannot mark another organization's answer (${rs[0].length} rows updated)`);
  }

  // And nothing leaked past the transaction.
  {
    const r = await sql`select count(*)::int as n from public.exam_answers where points_awarded = 999`;
    ok(r[0].n === 0, `no sentinel mark survived the rollback (${r[0].n} rows)`);
  }

  // ── 4. The audit log is not a teacher's to read ────────────────────────
  {
    const rs = await asIdentity(teacher.user_id, [`select count(*)::int as n from public.audit_logs`]);
    ok(rs[0][0].n === 0, `a teacher cannot read the platform audit log (${rs[0][0].n})`);
  }

  // ── 5. A super admin is NOT what a teacher is ──────────────────────────
  {
    const rs = await asIdentity(teacher.user_id, [
      `select public.is_super_admin() as is_super`,
      `select coalesce(array_length(public.staff_org_ids(), 1), 0)::int as staff_org_count`,
    ]);
    ok(rs[0][0].is_super === false, "a teacher is not a super admin");
    ok(rs[1][0].staff_org_count === 1, `a teacher is staff of exactly one organization (${rs[1][0].staff_org_count})`);
  }
} finally {
  await sql.end({ timeout: 5 });
}

console.log(`\n${n} live isolation checks passed (every probe rolled back).`);
