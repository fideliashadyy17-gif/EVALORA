# Report templates (Phase 5, audit item 5.9) — 2026-11-28

A saved report is a **definition**, not a snapshot: a list of columns, filters, a
grouping, a sort and a window, stored in `report_templates` and re-run against
current rows every time somebody opens it. This document records what the feature
is, why each rule exists, and what it deliberately does not do.

---

## What was true before

`report_templates` shipped in Phase 2
(`supabase/migrations/20261126220000_platform_control_center_config.sql:287-312`)
with a name CHECK, an index on `(organization_id, report_key, is_active)`, four
row-level-security policies and a permission key, `reports.templates.manage`.

It had **zero rows and no reader**. There was no way to save a report, no way to
run one somebody else had saved, and no way to see what a saved report would do.
Meanwhile the product had three fixed report pages —
`/admin/examinations/reports` (18 columns, hard-coded),
`/admin/competitions/reports`, and `/dashboard/reports` plus its two per-record
pages — so a school that wanted "the same report without four columns, grouped by
class" had two options: ask for a code change, or export the fixed report and edit
the spreadsheet by hand every month.

The permission key was granted to no role, and stays that way. See
*Authorization* below: granting it would either do nothing or break something.

## What shipped

Five files, two consoles, one suite.

| File | What it is |
| --- | --- |
| `src/lib/reportFamilies.ts` | The registry and the engine. **Import-free**: five family definitions, the closed option lists quoted from the database's CHECK constraints, the admission-secret exclusions, `normalizeReportDefinition` (the whitelist), `zonedDayWindow` (day arithmetic in a tenant's zone), `applyReportDefinition` (filter → group → sort → cap), `reportCsvRows`, `formatReportValue`, `describeReportDefinition`. |
| `src/lib/reportQuery.ts` | The flat-parameter codec: `definitionFromParams`, `paramsFromDefinition`, `reportRunHref`, `saveParamsFromDefinition`, `paramGetterFromRecord`, `paramGetterFromFormData`. Imports only the registry, so a browser and a server parse the same URL identically. |
| `src/lib/reportData.ts` | The loaders. One per family, reading through the caller's own identity, with fetch ceilings and id chunking. `runReportDefinition` is the single entry point: validate → resolve the tenant → resolve the window → load → apply. |
| `src/lib/reportTemplateStore.ts` | The **only** module that writes `report_templates`. Save, list (per tenant / platform), get, pause, delete, and `storedDefinitionState` which re-validates a stored definition against the registry as it is now. |
| `src/lib/reportConsole.ts` | The shared server-state assembler both consoles call: families for this scope, filter values from the caller's own rows, saved templates, and the run the URL describes. |
| `src/components/reports/ReportTemplateWorkspace.tsx` | The client half: the builder, the save form, the saved-report list. |
| `src/components/reports/ReportResultTable.tsx` | The server half: the result grid, the CSV, export and print, the truncation notice, the caveats. Plus `ReportRefusal`. |
| `src/components/reports/ReportConsole.tsx` | The body both pages render. |
| `src/app/admin/control-center/reports/page.tsx` + `actions.ts` | The platform console: curated definitions offered to every organization, and the one place a report may cross tenants. |
| `src/app/dashboard/settings/reports/page.tsx` + `actions.ts` | The organization console: your own definitions, your own rows. |
| `scripts/test-report-templates.mjs` | 109 checks that execute the real registry, codec, engine, store, loaders and console state against an in-memory database. |

Registry as shipped: **5 families, 80 columns, 32 declared exclusions** — of which
six are the admission secrets shared across the families whose tables hold them.

| Family | Grain | Columns | Default sort | Window on | Cap |
| --- | --- | --- | --- | --- | --- |
| `exam_performance` | one examination | 21 | `starts_at desc` | `starts_at` | 5 000 |
| `exam_results` | one attempt | 20 | `percent desc` | `submitted_at` | 10 000 |
| `marking_progress` | one examination | 12 | `pending desc` | `starts_at` | 5 000 |
| `proctoring_incidents` | one incident | 14 | `created_at desc` | `created_at` | 10 000 |
| `quiz_sessions` | one session | 13 | `created_at desc` | `created_at` | 5 000 |

`exam_performance` is the same eighteen-metric view
`/admin/examinations/reports` renders, expressed as a definition a tenant can
copy, trim, group and save. The fixed page is unchanged: this is an addition, not
a replacement.

---

## A run is a URL

The builder is a **GET form**. It writes flat parameters — `report`, `fields`,
`f_<filter>`, `group`, `agg`, `sort`, `dir`, `from`, `to` — and the page reads the
same names back through `paramGetterFromRecord(searchParams)`. Three things follow,
and they are the reason the codec exists as its own module:

* a report can be bookmarked, linked from a dashboard, or pasted into a support
  ticket, and the recipient sees the same rows;
* running one works **without JavaScript**, because every saved report in the list
  is a real `<a href>` built by `reportRunHref`, not a click handler;
* there is one parse path, so a saved definition, a hand-edited link and a posted
  draft cannot mean three different things.

`paramsFromDefinition ∘ definitionFromParams` is asserted to be the identity for
all five families — the round trip is a test, not a hope.

Saving is the one POST. It returns a structured outcome
(`{ ok, message }` or `{ ok: false, code, message, field? }`) rendered next to the
field that caused it, because a redirect would throw away a definition somebody
spent a minute choosing. The same rule the notification consoles follow.

## The whitelist is the feature

A report builder that can select any column is a data-export tool with a friendly
face. So each family declares:

* **`fields`** — the columns it can produce, each with a type
  (`text | number | percent | datetime | boolean`), a label a reader understands,
  and whether it is `groupable` or `always` included. The `always` column is the
  subject of a row, so a report can never emit a number with nothing to attribute
  it to: ask for no columns and you get the subject, not an empty grid.
* **`filters`** — either a **closed list** quoted from the table's own CHECK
  constraint (`exams_status_check`, `exam_attempts_grading_status_check`,
  `proctoring_incidents_severity_check`, …) or an identifier the console
  enumerates from the caller's own rows. A value the database would reject is not
  an option, and posting one anyway is refused with `bad_filter_value`.
  `proctoring_incidents.type` is deliberately a *contains* text filter: the column
  has **no** CHECK constraint and holds twelve `integrity_*` values today, so a
  select would pretend the domain is closed and stop matching the day a new type
  lands.
* **`excluded`** — what the family refuses and *why*. 32 entries, printed under
  every builder inside a `<details>` so the refusal is legible rather than
  mysterious. Six are the admission secrets these tables actually hold
  (`ADMISSION_SECRETS`): `access_code`, `access_code_hash`, `access_token`,
  `invite_token`, `guest_key_hash`, `join_code`. A report is exported, so a column
  that admits somebody must not be in one — and the suite greps every literal
  `.select("…")` string in the loader for them.
* **`loaderKeys`** — row keys the loader emits that are deliberately not columns
  (`organization_id`, `exam_id`, `session_id`): they exist so a filter or a
  per-tenant pass mark can be resolved, and asking for one as a column is refused.
* **`caveats`** — three or four plain-language limits per family, printed next to
  the result and under the builder. A report that cannot answer the question it
  looks like it answers says so on the page.

`normalizeReportDefinition` applies all of it and returns either a normalized
definition or `{ ok: false, code, message, field? }`. Sixteen refusal codes:
`unknown_family`, `empty_fields`, `unknown_field`, `unknown_filter`,
`scope_filter_forbidden`, `bad_filter_value`, `unknown_group`, `too_many_groups`,
`unknown_aggregate`, `aggregate_not_numeric`, `aggregate_without_group`,
`unknown_sort`, `bad_sort_direction`, `bad_date`, `no_date_field`, `bad_scope`.

It is applied **twice**: once before a run, once before a write. So a stored
definition can never hold something the engine would refuse, and the console's
preview of a saved report is the report it produces.

Two refusals that are load-bearing rather than pedantic:

* **`scope_filter_forbidden`** — under an organization scope a posted
  `f_organization` is refused, *not stripped*. Silently dropping a filter would
  render a narrower report than the URL asked for and say nothing about it.
* **`unknown_sort` on an unprojected column** — sorting on a column the report
  does not show reorders rows by a value the reader cannot see, which looks like a
  defect. The family default is used only when its column *is* projected.

## Aggregates

Grouping is capped at three columns (`REPORT_GROUP_MAX`). A grouped report always
gets an injected `count` aggregate projected as `row_count`, because a total with
no row count beside it gets read as a fact about one row. An aggregate requires a
grouping (`aggregate_without_group`) and a numeric or percent column
(`aggregate_not_numeric`); the functions are `sum | avg | min | max`, projected as
`${field}_${fn}`, rounded to two decimals. An aggregate over no numbers is **empty,
not zero** — `avg` of an unmarked group is a blank cell, because 0% would be a
statement about candidates.

Group keys are joined with `\u0000`, so a value containing the separator cannot
forge a group. Grouping uses a single-pass loop for sum/min/max: a group can hold
tens of thousands of numbers, and `Math.min(...values)` would turn each into a
call-stack argument.

## Dates, times and numbers

A window is two **calendar days** (`from`, `to`), zone-free in the definition.
`zonedDayWindow` turns them into UTC instants using the tenant's configured
timezone (`localization.default_timezone`, resolved through Phase 4's
`requestFormatConfig`), with two-pass DST-converging arithmetic and a UTC fallback
for a zone the runtime does not know. The closing day is included whole
(`23:59:59.999`). The same two characters on a form read a different set of
attempts in `Africa/Porto-Novo` and in `Pacific/Kiritimati`, and the suite asserts
both.

Cells are rendered through `requestFormatter(scope)` — the same resolver the rest
of the product uses, so a report reads dates, times and numbers the way the tenant
configured them and never through a literal `toLocale*`. The CSV is built from the
**identical formatted grid** (`reportCsvRows`), which is why the export and the
screen cannot disagree; numbers stay numbers so a spreadsheet can still total a
column, and an empty cell exports empty rather than as the on-screen em dash. The
grid then goes through the existing `toCsv` in `src/lib/utils.ts`, which already
prefixes `'` on a leading `=+-@` — formula injection is guarded once, for every
export in the product.

`marking_progress` applies the window to the **examination** (`starts_at`), not to
answer rows. A paper that ran in March is still being marked in April, and hiding
its backlog is the one thing that report must not do.

## Loaders

One per family, in `src/lib/reportData.ts`, all reached through
`runReportDefinition(db, { family, definition, scope, timeZone })`:

* **Tenant first.** `tenantFilter` resolves the scope's own organization id, or
  the validated `organization` filter under a platform scope, and every query
  carries it. An organization scope that does not resolve to a UUID is refused with
  `bad_scope` **before any query runs**.
* **Soft deletes.** Every `exams` query adds `.is("deleted_at", null)` — the
  convention used 20× elsewhere in the codebase.
* **Ceilings, not timeouts.** `EXAM_LIMIT` 1 000, `ATTEMPT_LIMIT` 20 000,
  `ANSWER_LIMIT` 50 000, `INCIDENT_LIMIT` 20 000, `SESSION_LIMIT` 5 000,
  `PARTICIPANT_LIMIT` 20 000, `LOOKUP_LIMIT` 20 000. `.in()` is chunked at 400 ids
  so a large tenant cannot build an over-long query. A run that hits a family's
  `rowCap` sets `result.truncated`, and the page says so on screen and in the
  export rather than presenting a partial result as a complete one.
* **Pass marks are resolved per tenant.** `passMarkDefaults` batches
  `resolveAssessmentConfig` eight at a time and returns `{ byOrg, platform }`, so a
  cross-tenant report honours each tenant's override and
  `passMarkFrom(exam.settings, …)` still lets a paper override both. The platform
  value is resolved *first* so it is also the fallback for an organization whose
  own configuration could not be read: a report must not invent a pass mark.
* **Names, not identifiers.** `proctoring_incidents.reported_by` /
  `reviewed_by` both reference `profiles`, so an embed would be ambiguous; the ids
  are fetched and mapped from `profiles(id, full_name, email)` in memory. When
  neither a name nor an email is readable — row-level security, not missing data —
  the cell is **empty**. A profile id is never printed as though it were a fact
  about the incident, and the family's caveats say what an empty cell means.
* **A rejected join is not a participant.** `quiz_sessions` excludes
  `status === "rejected"` participants from the count, the average and the top
  score, and selects no join code or display token.
* **A failure is a refusal.** The load is wrapped: any throw becomes
    `{ ok: false, code: "load_failed", message: "…Nothing was rendered and nothing was exported." }`
  A stack trace in a server log and a blank table on screen is not a report.

## Storage: one write door

`reportTemplateStore.ts` is the only module that writes `report_templates`, and the
suite walks `src/` to assert it. Rules:

* **What is stored is what runs.** The definition is normalized against its
  family's whitelist *before* the write, and the normalized form is what lands in
  the jsonb column.
* **A refusal keeps the draft.** Outcomes are structured, never thrown.
* **Scope is decided by the caller, never by the row.** An update re-reads the row
  and requires it to belong to the same scope; a tampered `id` answers `not_found`
  instead of quietly creating or overwriting a row in somebody else's scope, and
  the UPDATE carries the scope it was verified against so a row cannot move
  tenants. `.eq("organization_id", null)` matches nothing in PostgREST, so platform
  rows are addressed with `.is()`.
* **Names are bounded by the table's own CHECK** — 2–160 characters after trimming
  and collapsing whitespace, so two saved reports cannot differ only invisibly.
* **`is_shared` means two different things, and both are stated.** On a platform
  template it offers that definition to every organization as a read-only starting
  point. On an organization template it makes the report visible to every member of
  that tenant who can run reports, instead of only to the person who saved it.
  Unshared is a legitimate draft state on both sides.
* **Pausing is the reversible move.** `setReportTemplateActive` withdraws a
  platform offer without deleting it, because a definition every organization may
  have copied should stop being offered without being deleted out from under the
  copies. An organization is offered only rows that are shared *and* active; the
  platform console also sees drafts and paused rows, because a curator who cannot
  see their own draft saves a second copy of it instead of finishing it.
* **`storedDefinitionState`** re-validates a stored definition against the registry
  as it is *now*. A family that loses a column in a later release turns into a
  named reason on the page — "This saved report can no longer run: …" — instead of
  a report that silently changed meaning.

## Visibility

Row-level security on `report_templates`
(`…20261126220000…:477-491`): select is `is_super_admin() or (organization_id is
not null and is_org_member(organization_id))`; every write command is
`is_super_admin() or (organization_id is not null and
can_create_content(organization_id))`. So **platform-wide rows are Super-Admin-only
by policy**, and an organization console structurally cannot create one — it can
copy one.

On top of that, the store lists only what the caller should see: an organization
gets its own active rows, filtered to shared ones plus its own private ones; a
non-UUID organization id lists nothing rather than everything.

The organization console additionally reads platform rows through the service-role
client to *offer* them. That is a deliberate, bounded exception: a curated
definition contains no tenant data — it is a list of columns and filters — and it
is exactly what an organization is being offered. The rows it runs are still read
through the caller's own identity.

## Authorization

Two different capabilities gate two different acts, which is why a page can be open
to somebody who may not save:

| Act | Organization console | Platform console |
| --- | --- | --- |
| Open the page | `requireModule(entitlement, "org_settings")` | `requireSuperAdmin()` |
| Run a report (reads data) | `canOperate(…, "reports.export", "exam_reports")` | `canOperate(ctx, null, "reports.export")` |
| Save / delete a definition | `canOperate(…, "organizations.edit", "org_settings")` | `canOperate(ctx, null, "reports.templates.manage")` |
| Write the row | session client → RLS `can_create_content` | session client → RLS `is_super_admin()` |

Running a report reads tenant data, so it needs the same pair the existing
per-examination report pages check. Saving a definition is a settings act, so it
needs the module that owns the page and its sidebar entry.

**`org_settings`, not `platform`.** Gating an organization settings surface on the
`platform` module (true only on the Institution plan) is the mistake Phase 5 already
made once with notifications: it locks premium and free tenants out of their own
settings for no reason an administrator can see anywhere.

**No grant migration for `reports.templates.manage`.** The key exists and is granted
to no role, and that is correct. `access_founder_permission_allowed`
(`20261125150000_rbac_ui_and_founder_dashboard_access.sql`) admits only keys ending
`.view | .analytics | .monitor` outside `users|roles|permissions|system|security|
billing`, so `reports.templates.manage` is **denied** to `school_founder` and
`access_guard_founder_permissions` raises on any attempt to grant it. Granting it to
organization roles instead would lock founder-only administrators out of their own
console. The suite asserts no migration grants it. (Note for a reader who is a Super
Admin: `access_has_permission` early-returns for any active Super Admin, so this
console works for you regardless — and the page never tells you your account "has
been denied" a key when that is not what happened.)

## Discovery

Adding a `/dashboard/...` page is never one line, and `scripts/test-module-sync.mjs`
§H asserts both directions. Everything that had to move together:

* `src/lib/modules.ts` — `org_settings.surface.hrefs` gains
  `/dashboard/settings/reports` (the catalog owns the sidebar).
* `src/components/dashboard/DashboardChrome.tsx` — nav entry, `TableProperties`,
  `audience: "managers"`, label key `nav.orgSavedReports`.
* `src/app/admin/AdminShell.tsx` — nav entry, label key `admin.reportTemplatesNav`.
* `src/lib/i18n/dictionaries/{en,fr,es}.ts` — both label keys in all three locales.
* `src/app/dashboard/settings/page.tsx` and `src/app/admin/control-center/page.tsx` —
  the index pages link to the new consoles.
* **The route census in four places at once**: `src/lib/landing.ts`
  (`Product routes` 196 → **198**, `Verified in /admin` 96 → **97**,
  `Verified in /dashboard` 63 → **64**, plus the comment that states the split),
  and `scripts/test-platform-redesign-audit.mjs` (the check name, both
  `assert.equal` counts, the total, and the summary string). That suite reads
  `landing.ts` and asserts the advertised figures equal the census it just walked,
  so adding a page fails CI until the marketing copy moves with it.
  Worth recording: main's summary string said "195-route audit" while its own
  census asserted 196 — the ratchet catches the three *figures* and not the
  prose around them, so that one had drifted by hand. It now says 198.

## Verification

```
node scripts/test-report-templates.mjs   # 109 checks
npx tsc --noEmit                         # 0 errors
npm test                                 # full suite
```

The suite executes the real registry, codec, engine, store, loaders and console
state against an in-memory database whose builder is **chainable and thenable**
(the loaders both `await` a query and chain `.limit()` onto one; the store chains
`.insert(…).select("*").maybeSingle()`), and which resolves embedded resources from
the same foreign-key census the loaders were written against. Two details that cost
time and are recorded so they are not paid again:

* embedded resources must be projected **before** filtering, because a condition on
  `questions.type` is applied to the embedded row PostgREST resolved — against an
  unprojected row it matches nothing, and "one answer awaits marking" becomes "this
  examination has no answers";
* an embed name in a select string can carry a hint
  (`exam_attempts!inner(exam_id, status)`), so a bare `\w+\(` captures `inner`.

It also asserts the things a unit test cannot: that both consoles exist and are
linked from a navigation a human uses, that the catalog href and the page's
`requireModule` name the same module, that the store is the only writer, that the
DDL and its policies are still there, that the builder is a GET form and the client
never calls `fetch`, and that `reportFamilies.ts` remains import-free so the
bare-`tsc` suites can still compile it.

## Not done

* **No scheduled or emailed reports.** A saved report runs when somebody opens it.
  Delivery would need an email provider, and this deployment has none
  (`email_delivery_available.writableScopes: []`).
* **No per-question or per-rubric family.** `exam_answers` is read for marking
  counts only; a question-level analysis is a different report with a different
  grain, and the existing per-examination pages already cover the fixed views.
* **The three fixed report pages are unchanged.** They keep their own columns. When
  a tenant asks for a variant, the answer is now "save a definition" rather than
  "open an issue".
* **`/admin/competitions/reports` has no family.** Competition results are a
  different table set; adding a sixth family is the extension point below.
* **No dashboard widget renders a saved report.** That is audit item 5.10
  (dashboard layouts), and it should consume `runReportDefinition` rather than
  re-implement a loader.

## Adding a family

1. Declare it in `REPORT_FAMILIES`: `key`, `label`, `grain`, `source`,
   `description`, `scope`, `fields` (with `type`, `label`, and `groupable` /
   `always` where they apply), `defaultFields`, `defaultSort`, `dateField`,
   `filters`, `rowCap`, `loaderKeys`, `caveats`, `excluded`.
2. Read the CHECK domains out of `pg_constraint` for every closed list. **Do not
   build a whitelist from the values that happen to exist today** — `exams.status`
   has five legal values and four in data.
3. Write the loader in `reportData.ts`, add its `case` to `loadFamilyRows`, cap
   every fetch and chunk every `.in()`.
4. Nothing else. The codec, the engine, the store, both consoles, the sidebar and
   the CSV pick it up from the registry — and `scripts/test-report-templates.mjs`
   section A fails until the new family declares a subject column, a grain, a
   source, at least three caveats and its exclusions with reasons.
