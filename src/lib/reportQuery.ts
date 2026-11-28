/**
 * The flat-parameter codec for a report definition.
 *
 * **A run is a URL.** The builder submits a GET form, the page parses the same
 * parameter names from the query string or from a posted form, and the report
 * that renders is the report the URL describes. Three things fall out of that:
 *
 *  • a report can be linked, bookmarked and pasted into a support ticket, and
 *    the recipient sees the same rows;
 *  • running one works without JavaScript, because the builder is a form and not
 *    a fetch;
 *  • there is one parse path, so a saved definition, a link and a posted draft
 *    cannot mean three different things.
 *
 * Values are never interpolated into a query: the codec produces a definition
 * that `normalizeReportDefinition` validates against the family whitelist, and
 * the loader's SQL is written in `src/lib/reportData.ts` with literal column
 * lists. A parameter that names something the family does not have is refused,
 * not ignored.
 *
 * Import-free apart from the registry, so the client builder and the server page
 * share it.
 */
import type {
  NormalizedReportDefinition,
  ReportDefinitionInput,
  ReportFamilyDef,
} from "@/lib/reportFamilies";

/** Parameter names. One place, because both sides of the codec must agree. */
export const REPORT_PARAMS = {
  family: "report",
  fields: "fields",
  group: "group",
  aggregates: "agg",
  sort: "sort",
  direction: "dir",
  from: "from",
  to: "to",
  /** Save-only: the template being updated, its name and its visibility. */
  template: "template",
  name: "name",
  shared: "shared",
} as const;

/** A filter travels as `f_<filterKey>`. */
export const filterParam = (filterKey: string) => `f_${filterKey}`;

/** Anything that can answer `get(name)` — `URLSearchParams`, `FormData`, a plain object. */
export type ParamGetter = (name: string) => string | null | undefined;

export function paramGetterFromRecord(record: Record<string, unknown>): ParamGetter {
  return (name) => {
    const value = record[name];
    if (value === null || value === undefined) return null;
    // A repeated parameter (a hand-edited URL) is read as its first value; the
    // codec only ever writes one.
    if (Array.isArray(value)) return value.length ? String(value[0]) : null;
    return String(value);
  };
}

/** A getter over a posted form, so a save reads exactly what a run reads. */
export function paramGetterFromFormData(formData: FormData): ParamGetter {
  return (name) => {
    const value = formData.get(name);
    return typeof value === "string" ? value : null;
  };
}

function list(raw: string | null | undefined): string[] {
  return String(raw ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);
}

/**
 * Read a definition out of flat parameters.
 *
 * Absent or empty `fields` means "the family's default columns", because a URL
 * with no columns is a first visit rather than a choice — and the builder cannot
 * produce one, since a family's subject column is always selected and disabled.
 */
export function definitionFromParams(family: ReportFamilyDef, get: ParamGetter): ReportDefinitionInput {
  const rawFields = get(REPORT_PARAMS.fields);
  const fields = list(rawFields).length ? list(rawFields) : [...family.defaultFields];

  const filters: Record<string, string> = {};
  for (const filter of family.filters) {
    const value = get(filterParam(filter.key));
    if (value !== null && value !== undefined && String(value).trim() !== "") {
      filters[filter.key] = String(value).trim();
    }
  }

  const aggregates = list(get(REPORT_PARAMS.aggregates))
    .map((entry) => {
      const [field, fn] = entry.split(":");
      return { field: String(field ?? "").trim(), fn: String(fn ?? "").trim() };
    })
    .filter((entry) => entry.field && entry.fn);

  const sortField = String(get(REPORT_PARAMS.sort) ?? "").trim();
  const direction = String(get(REPORT_PARAMS.direction) ?? "").trim().toLowerCase();
  const from = String(get(REPORT_PARAMS.from) ?? "").trim();
  const to = String(get(REPORT_PARAMS.to) ?? "").trim();

  return {
    fields,
    filters,
    groupBy: list(get(REPORT_PARAMS.group)),
    aggregates,
    sort: sortField ? { field: sortField, direction: direction === "desc" ? "desc" : "asc" } : undefined,
    dateRange: from || to ? { from: from || undefined, to: to || undefined } : undefined,
  };
}

/** The inverse: flat parameters for a validated definition. One `agg` parameter, comma-separated. */
export function paramsFromDefinition(
  family: ReportFamilyDef,
  definition: NormalizedReportDefinition,
): [string, string][] {
  const params: [string, string][] = [
    [REPORT_PARAMS.family, family.key],
    [REPORT_PARAMS.fields, definition.fields.join(",")],
  ];
  for (const filter of definition.filters) params.push([filterParam(filter.key), filter.value]);
  if (definition.groupBy.length) params.push([REPORT_PARAMS.group, definition.groupBy.join(",")]);
  const aggregates = definition.aggregates
    .filter((aggregate) => aggregate.fn !== "count")
    .map((aggregate) => `${aggregate.field}:${aggregate.fn}`);
  if (aggregates.length) params.push([REPORT_PARAMS.aggregates, aggregates.join(",")]);
  if (definition.sort) {
    params.push([REPORT_PARAMS.sort, definition.sort.field]);
    params.push([REPORT_PARAMS.direction, definition.sort.direction]);
  }
  if (definition.dateRange?.from) params.push([REPORT_PARAMS.from, definition.dateRange.from]);
  if (definition.dateRange?.to) params.push([REPORT_PARAMS.to, definition.dateRange.to]);
  return params;
}

/** A link that runs a definition — used for every saved template in the list. */
export function reportRunHref(pathname: string, family: ReportFamilyDef, definition: NormalizedReportDefinition): string {
  const search = new URLSearchParams();
  for (const [key, value] of paramsFromDefinition(family, definition)) search.set(key, value);
  return `${pathname}?${search.toString()}`;
}

/**
 * The save form's fields, so the builder and the action cannot drift about what
 * a posted save carries. The action reads these names and nothing else.
 */
export function saveParamsFromDefinition(
  family: ReportFamilyDef,
  definition: NormalizedReportDefinition,
  extra: { name: string; templateId?: string | null; shared?: boolean },
): [string, string][] {
  const params = paramsFromDefinition(family, definition);
  params.push([REPORT_PARAMS.name, extra.name]);
  if (extra.templateId) params.push([REPORT_PARAMS.template, extra.templateId]);
  if (extra.shared) params.push([REPORT_PARAMS.shared, "on"]);
  return params;
}
