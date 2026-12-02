// A Supabase-shaped PostgREST client that executes REAL SQL against PGlite.
//
// Test-only. It exists so the Areas of Concentration suites can run the real
// library functions and the real routes with no network and no credentials,
// while still failing loudly if the production code names a column that does
// not exist.
//
// The four traps this adapter has already paid for:
//   1. honour `select("a, rel(x)")` — a projection that silently returns every
//      column hides a wrong column name;
//   2. `*` inside a mixed projection keeps the base row (dropping it makes the
//      caller read `undefined` for the ids it needs);
//   3. awaiting a builder yields `{ data, error }`, never a bare array;
//   4. repeated `.order()` accumulates — PostgREST composes, it does not replace.
//
// Extracted from the submit-route suite so a second suite exercises the same
// adapter instead of a copy that could drift from it.
export function makePgliteClient(db, log) {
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
