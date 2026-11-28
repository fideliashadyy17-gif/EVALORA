import "server-only";

/**
 * Shared server state for both report consoles.
 *
 * `/admin/control-center/reports` and `/dashboard/settings/reports` are the same
 * product in two scopes, so everything a console needs — the families this scope
 * may offer, the values its filters can choose from, the saved templates and the
 * result of the run the URL describes — is assembled here once. Neither page
 * reaches for the loader or the store directly, which is what keeps them from
 * drifting about what "run this report" means.
 *
 * Two rules are enforced by construction rather than by comment:
 *
 *  • **Scope comes from the session.** The caller passes `organizationId`
 *    resolved from `activeOrg(ctx)` or from Super Admin status; a parameter never
 *    sets it. Under an organization scope a posted `f_organization` is not
 *    stripped — `normalizeReportDefinition` refuses it with
 *    `scope_filter_forbidden`, because silently ignoring a filter would render a
 *    narrower report than the URL asked for and say nothing about it.
 *  • **Only the active family costs a query.** Filter options are real ids from
 *    the caller's own rows, so they are fetched for the family being built and
 *    for nothing else.
 */
import { createAdminClient } from "@/lib/supabase/server";
import { requestFormatter } from "@/lib/formattingRequest";
import { getLocalizationConfig } from "@/lib/config/service";
import {
  describeReportDefinition,
  normalizeReportDefinition,
  reportFamily,
  REPORT_FAMILIES,
  type NormalizedReportDefinition,
  type ReportDefinitionInput,
  type ReportFamilyDef,
} from "@/lib/reportFamilies";
import { runReportDefinition, type ReportRunOutcome, type ReportScope } from "@/lib/reportData";
import { definitionFromParams, reportRunHref, type ParamGetter } from "@/lib/reportQuery";
import {
  listPlatformReportTemplates,
  listReportTemplates,
  storedDefinitionState,
  type ReportTemplateDb,
  type ReportTemplateRow,
} from "@/lib/reportTemplateStore";
import type { SavedReportTemplate, ReportFilterOptions } from "@/components/reports/ReportTemplateWorkspace";
import type { Formatter } from "@/lib/formatting";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ReportConsoleScope = "organization" | "platform";

export interface ReportConsoleRequest {
  scopeKind: ReportConsoleScope;
  /** The tenant this console is reading for. Null on the platform console means "all of them". */
  organizationId: string | null;
  /** The caller's profile id, used to tell a shared template from somebody else's private one. */
  actorId: string;
  get: ParamGetter;
  pathname: string;
  canRun: boolean;
}

export interface ReportConsoleState {
  families: readonly ReportFamilyDef[];
  filterOptions: ReportFilterOptions[];
  templates: SavedReportTemplate[];
  activeFamily: ReportFamilyDef | null;
  /** Null when the URL asked for nothing, or asked for something the whitelist refuses. */
  activeDefinition: NormalizedReportDefinition | null;
  /** Why the URL's definition was not run. Rendered where the result would be. */
  refusal: { message: string; field?: string } | null;
  run: ReportRunOutcome | null;
  /** The canonical link for the definition now in the builder. */
  runHref: string | null;
  fmt: Formatter;
  timeZone: string;
  scopeLabel: string;
  /** The run's own filename, built from the family and the window so two exports do not collide. */
  filename: string | null;
}

/** What a console may offer. Every family is available in both scopes; the scope is what narrows the rows. */
function familiesForScope(scopeKind: ReportConsoleScope): readonly ReportFamilyDef[] {
  return REPORT_FAMILIES.filter((family) => family.scope === "both" || family.scope === scopeKind);
}

/**
 * Real ids for the filters that need them, read from the caller's own rows.
 *
 * `exam_performance`/`marking_progress`/`proctoring_incidents`/`quiz_sessions`
 * filter examinations by id, and `exam_results` also filters classes by name;
 * those are the only dynamic options. Everything else is a closed list taken from
 * the table's CHECK constraint, which is why it lives in the registry rather than
 * here: a value the database would reject is not an option.
 */
async function filterOptionsFor(
  db: ReportTemplateDb,
  scope: ReportScope,
  family: ReportFamilyDef,
): Promise<ReportFilterOptions[]> {
  const wants = new Set(family.filters.filter((filter) => !filter.options).map((filter) => filter.key));
  if (!wants.size) return [];

  const tenantId = scope.kind === "organization" ? scope.organizationId : null;
  const [organizations, examinations, classes] = await Promise.all([
    scope.kind === "platform" && wants.has("organization")
      ? db.from("organizations").select("id, name").eq("status", "active").order("name").limit(200)
      : Promise.resolve(null),
    wants.has("examination") || wants.has("organization")
      ? (() => {
          let query = db
            .from("exams")
            .select("id, title, organization_id")
            // A deleted examination is in no report, so it is offered to no filter.
            .is("deleted_at", null)
            .order("starts_at", { ascending: false })
            .limit(300);
          if (tenantId) query = query.eq("organization_id", tenantId);
          return query;
        })()
      : Promise.resolve(null),
    scope.kind === "organization" && wants.has("class_name")
      ? db.from("exam_attempts").select("classes(name)").eq("organization_id", tenantId ?? "").limit(500)
      : Promise.resolve(null),
  ]);

  const options: ReportFilterOptions[] = [];

  if (scope.kind === "platform" && wants.has("organization")) {
    const rows = ((organizations?.data ?? []) as unknown as { id?: string; name?: string }[]).filter(
      (row) => typeof row.id === "string",
    );
    options.push({
      key: "organization",
      values: rows.map((row) => ({ value: String(row.id), label: String(row.name ?? row.id).slice(0, 80) })),
    });
  }

  if (wants.has("examination")) {
    const rows = ((examinations?.data ?? []) as unknown as { id?: string; title?: string; organization_id?: string }[]).filter(
      (row) => typeof row.id === "string",
    );
    const visible = tenantId ? rows.filter((row) => row.organization_id === tenantId) : rows;
    options.push({
      key: "examination",
      values: visible.map((row) => ({ value: String(row.id), label: String(row.title ?? row.id).slice(0, 120) })),
    });
  }

  if (scope.kind === "organization" && wants.has("class_name")) {
    const names = new Set<string>();
    for (const row of (classes?.data ?? []) as unknown as { classes?: unknown }[]) {
      const relation = row.classes;
      const first = Array.isArray(relation) ? relation[0] : relation;
      const name = (first as { name?: unknown } | null | undefined)?.name;
      if (typeof name === "string" && name.trim()) names.add(name.trim());
    }
    options.push({
      key: "class_name",
      values: [...names].sort((a, b) => a.localeCompare(b)).map((name) => ({ value: name, label: name })),
    });
  }

  return options;
}

function summarize(row: ReportTemplateRow, scopeKind: ReportConsoleScope): SavedReportTemplate {
  const family = reportFamily(row.report_key);
  const state = storedDefinitionState(row, scopeKind);
  const common = {
    id: row.id,
    name: row.name,
    reportKey: row.report_key,
    familyLabel: family?.label ?? row.report_key,
    isShared: row.is_shared,
    isActive: row.is_active,
    updatedAt: row.updated_at,
  };
  if (!family || !state.ok) {
    // Named, not dropped: a definition that no longer validates is still a
    // record somebody saved, and the console says what happened to it.
    return {
      ...common,
      summary: null,
      problem: state.ok
        ? `The ${row.report_key} report family no longer exists.`
        : `This saved report can no longer run: ${state.message}`,
      origin: row.organization_id === null ? "platform" : "own",
      actorOwns: false,
      runHref: null,
    };
  }
  return {
    ...common,
    summary: describeReportDefinition(family, state.definition).slice(0, 6),
    origin: row.organization_id === null ? "platform" : "own",
    actorOwns: row.created_by !== null,
    runHref: reportRunHref("", family, state.definition),
  };
}

/** Assemble everything both consoles render. */
export async function reportConsoleState(request: ReportConsoleRequest): Promise<ReportConsoleState> {
  const db = createAdminClient();
  const scopeKind = request.scopeKind;
  const scope: ReportScope =
    scopeKind === "organization"
      ? { kind: "organization", organizationId: String(request.organizationId ?? "") }
      : { kind: "platform", organizationId: UUID_RE.test(String(request.organizationId ?? "")) ? String(request.organizationId) : null };

  const tenantId = scope.kind === "organization" ? scope.organizationId : (scope.organizationId ?? null);

  const families = familiesForScope(scopeKind);
  const requestedFamily = reportFamily(request.get("report"));
  const activeFamily = requestedFamily && families.includes(requestedFamily) ? requestedFamily : null;

  // Both consoles format in the scope they read: an organization in its own
  // configured timezone and locale, the platform console in the profile resolved
  // for the tenant it is currently filtered to (else the platform default).
  const formatScope = tenantId;

  const [fmt, localization, savedRows, platformRows] = await Promise.all([
    requestFormatter(formatScope),
    getLocalizationConfig(formatScope),
    scopeKind === "organization" && tenantId !== null && UUID_RE.test(tenantId)
      ? listReportTemplates(db, { organizationId: tenantId, actorId: request.actorId })
      : Promise.resolve([] as ReportTemplateRow[]),
    scopeKind === "platform"
      // A curator sees drafts and paused rows; an organization sees only offers.
      ? listPlatformReportTemplates(db, { includeInactive: true, includeUnshared: true })
      : listPlatformReportTemplates(db),
  ]);

  const own = savedRows.map((row) => summarize(row, scopeKind));
  const offered = platformRows.map((row) => ({ ...summarize(row, "platform"), origin: "platform" as const }));

  // A definition to normalize: the URL's own, or the saved template it points at.
  // No `report` parameter means nothing has been asked for yet: the builder shows
  // a family's defaults and no rows are read. The console never runs a report the
  // URL did not request.
  const definitionInput: ReportDefinitionInput = activeFamily
    ? definitionFromParams(activeFamily, request.get)
    : {};
  // No family in the URL = nothing asked for. Otherwise the definition is
  // normalized once, and every consumer below reads the same normalized value.
  const validated = activeFamily === null ? null : normalizeForConsole(activeFamily, definitionInput, scopeKind);
  const normalized = validated && !isRefusal(validated) ? validated : null;
  const refusal = validated && isRefusal(validated) ? { message: validated.message, field: validated.field } : null;

  // Filter values are tenant rows too — examination titles, class names — so a
  // caller who may not export report data is not offered them either. The closed
  // lists (a status, a severity) come from the registry and cost no query, so the
  // builder still works; it just has nothing to pick an examination from.
  const filterOptions = activeFamily && request.canRun ? await filterOptionsFor(db, scope, activeFamily) : [];

  const run =
    activeFamily && normalized && request.canRun
      ? await runReportDefinition(db, {
          family: activeFamily.key,
          definition: normalized,
          scope,
          timeZone: localization.default_timezone,
        })
      : null;

  const templates = [...own, ...offered].map((template) => ({
    ...template,
    // `reportRunHref` is built with an empty pathname so a template's link is the
    // same on both consoles: it resolves against the page the list is on.
    runHref: template.runHref ? `${request.pathname}${template.runHref}` : null,
    // On the platform console every listed row IS a platform template, so
    // "Edit"/"Delete" apply to it; on an organization console a platform row is
    // offered read-only and can only be copied.
    origin: scopeKind === "platform" ? ("platform" as const) : template.origin,
    actorOwns: scopeKind === "platform" ? true : template.actorOwns,
  }));

  return {
    families,
    filterOptions,
    templates,
    activeFamily,
    activeDefinition: normalized,
    refusal,
    run,
    runHref: activeFamily && normalized ? reportRunHref(request.pathname, activeFamily, normalized) : null,
    fmt,
    timeZone: localization.default_timezone,
    scopeLabel:
      scopeKind === "organization"
        ? "your organization"
        : tenantId
          ? `organization ${tenantId}`
          : "every organization",
    filename: activeFamily && normalized ? reportFilename(activeFamily, normalized) : null,
  };
}

/**
 * Validate the URL's definition. `runReportDefinition` validates again against the
 * same whitelist — this pass exists so the builder is seeded from the URL and so
 * a definition the engine would refuse is refused here, with its reason, instead
 * of after a query. Returns either the normalized definition or the refusal.
 */
function normalizeForConsole(
  family: ReportFamilyDef,
  definition: ReportDefinitionInput,
  scopeKind: ReportConsoleScope,
): NormalizedReportDefinition | ReportRefusalReason {
  const validation = normalizeReportDefinition(family, definition, scopeKind);
  return validation.ok
    ? validation.definition
    : { ok: false, message: validation.message, field: validation.field ?? undefined };
}

interface ReportRefusalReason {
  ok: false;
  message: string;
  field?: string;
}

function isRefusal(value: NormalizedReportDefinition | ReportRefusalReason): value is ReportRefusalReason {
  return (value as ReportRefusalReason).ok === false;
}

function reportFilename(family: ReportFamilyDef, definition: NormalizedReportDefinition): string {
  const stamp = new Date().toISOString().slice(0, 10);
  const window = definition.dateRange?.from && definition.dateRange.to
    ? `_${definition.dateRange.from}_${definition.dateRange.to}`
    : "";
  return `${family.key}${window}_${stamp}.csv`;
}
