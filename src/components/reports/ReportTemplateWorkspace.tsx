"use client";

/**
 * The report builder and the saved-report list — one client component, both
 * consoles.
 *
 * The design decision that shapes it: **a run is a URL.** The builder is a GET
 * form whose parameters `src/lib/reportQuery.ts` reads back on the server, so
 * the report on screen is the report the address bar describes, it can be
 * bookmarked or pasted into a support ticket, and running a saved report works
 * without JavaScript at all (the list renders real links). Saving is the one POST,
 * and it comes back as a structured outcome rendered next to the field that
 * caused it — a redirect would throw away a definition somebody spent a minute
 * choosing.
 *
 * Everything selectable here is a value the server will validate again against
 * the family whitelist. This component cannot widen a report: it can only ask.
 */
import { Badge, Button, Card, Field, Input, Select } from "@/components/ui";
import {
  REPORT_GROUP_MAX,
  type NormalizedReportDefinition,
  type ReportAggregateFn,
  type ReportFamilyDef,
} from "@/lib/reportFamilies";
import { REPORT_PARAMS, filterParam } from "@/lib/reportQuery";
import { cn } from "@/lib/utils";
import { useRouter } from "next/navigation";
import { useActionState, useMemo, useState } from "react";

export interface ReportTemplateActionResult {
  ok: boolean;
  message?: string;
  error?: string;
  code?: string;
  field?: string;
}

type Action = (formData: FormData) => Promise<ReportTemplateActionResult>;

/** Bind a single-argument server action into the (state, formData) shape useActionState expects. */
function bindAction(action: Action) {
  return async (_prev: ReportTemplateActionResult | null, formData: FormData) => action(formData);
}

function noopAction(): Promise<ReportTemplateActionResult> {
  return Promise.resolve({ ok: false, error: "That action is not available here." });
}

export interface SavedReportTemplate {
  id: string;
  name: string;
  reportKey: string;
  familyLabel: string;
  /** Null when the stored definition no longer validates against the registry. */
  summary: string[] | null;
  problem?: string;
  isShared: boolean;
  isActive: boolean;
  origin: "own" | "platform";
  actorOwns: boolean;
  updatedAt: string | null;
  /** A real link that runs it. Null when the definition no longer validates. */
  runHref: string | null;
}

export interface ReportFilterOptions {
  key: string;
  values: { value: string; label: string }[];
}

function HiddenParams({ params }: { params: [string, string][] }) {
  return (
    <>
      {params.map(([name, value]) => (
        <input key={`${name}:${value}`} type="hidden" name={name} value={value} readOnly />
      ))}
    </>
  );
}

export function ReportTemplateWorkspace({
  families,
  templates,
  filterOptions,
  activeFamilyKey,
  activeDefinition,
  runHref,
  pathname,
  scopeKind,
  scopeLabel,
  canRun,
  canManage,
  readOnlyNote,
  saveAction,
  deleteAction,
  pauseAction,
}: {
  families: readonly ReportFamilyDef[];
  templates: SavedReportTemplate[];
  filterOptions: ReportFilterOptions[];
  activeFamilyKey: string | null;
  activeDefinition: NormalizedReportDefinition | null;
  /** The canonical link for the definition the server normalized; the client link below tracks edits. */
  runHref: string | null;
  pathname: string;
  scopeKind: "organization" | "platform";
  scopeLabel: string;
  canRun: boolean;
  canManage: boolean;
  readOnlyNote: string;
  saveAction: Action;
  deleteAction?: Action;
  pauseAction?: Action;
}) {
  const router = useRouter();
  const initial = families.find((f) => f.key === activeFamilyKey) ?? families[0];

  const [familyKey, setFamilyKey] = useState(initial?.key ?? "");
  const family = families.find((f) => f.key === familyKey) ?? initial;

  const [fields, setFields] = useState<string[]>(activeDefinition?.fields.length ? activeDefinition.fields : [...(family?.defaultFields ?? [])]);
  const [filterValues, setFilterValues] = useState<Record<string, string>>(() => {
    const out: Record<string, string> = {};
    for (const filter of activeDefinition?.filters ?? []) out[filter.key] = filter.value;
    return out;
  });
  const [groupBy, setGroupBy] = useState<string[]>(activeDefinition?.groupBy ?? []);
  const [aggregates, setAggregates] = useState<Record<string, ReportAggregateFn>>(() => {
    const out: Record<string, ReportAggregateFn> = {};
    for (const aggregate of activeDefinition?.aggregates ?? []) {
      if (aggregate.fn !== "count") out[aggregate.field] = aggregate.fn;
    }
    return out;
  });
  const [sortField, setSortField] = useState<string>(activeDefinition?.sort?.field ?? "");
  const [sortDirection, setSortDirection] = useState<"asc" | "desc">(activeDefinition?.sort?.direction ?? "desc");
  const [from, setFrom] = useState<string>(activeDefinition?.dateRange?.from ?? "");
  const [to, setTo] = useState<string>(activeDefinition?.dateRange?.to ?? "");
  const [name, setName] = useState<string>("");
  const [shared, setShared] = useState<boolean>(scopeKind === "platform");
  const [templateId, setTemplateId] = useState<string>("");
  const [confirmed, setConfirmed] = useState<Record<string, boolean>>({});

  const [saveState, saveFormAction, savePending] = useActionState<ReportTemplateActionResult | null, FormData>(
    bindAction(saveAction),
    null,
  );
  const [deleteState, deleteFormAction, deletePending] = useActionState<ReportTemplateActionResult | null, FormData>(
    bindAction(deleteAction ?? noopAction),
    null,
  );
  const [pauseState, pauseFormAction, pausePending] = useActionState<ReportTemplateActionResult | null, FormData>(
    bindAction(pauseAction ?? noopAction),
    null,
  );

  const params = useMemo<[string, string][]>(() => {
    if (!family) return [];
    const out: [string, string][] = [
      [REPORT_PARAMS.family, family.key],
      [REPORT_PARAMS.fields, fields.join(",")],
    ];
    for (const filter of family.filters) {
      const value = (filterValues[filter.key] ?? "").trim();
      if (value) out.push([filterParam(filter.key), value]);
    }
    if (groupBy.length) out.push([REPORT_PARAMS.group, groupBy.join(",")]);
    const aggregateList = Object.entries(aggregates)
      .filter(([, fn]) => Boolean(fn))
      .map(([field, fn]) => `${field}:${fn}`);
    if (aggregateList.length) out.push([REPORT_PARAMS.aggregates, aggregateList.join(",")]);
    if (sortField) {
      out.push([REPORT_PARAMS.sort, sortField]);
      out.push([REPORT_PARAMS.direction, sortDirection]);
    }
    if (from) out.push([REPORT_PARAMS.from, from]);
    if (to) out.push([REPORT_PARAMS.to, to]);
    return out;
  }, [family, fields, filterValues, groupBy, aggregates, sortField, sortDirection, from, to]);

  if (!family) return null;

  const projectedColumns = groupBy.length
    ? [
        ...groupBy.map((key) => ({ key, label: family.fields.find((f) => f.key === key)?.label ?? key })),
        { key: "row_count", label: "Rows" },
        ...Object.entries(aggregates)
          .filter(([, fn]) => Boolean(fn))
          .map(([field, fn]) => ({
            key: `${field}_${fn}`,
            label: `${fn === "sum" ? "Total" : fn === "avg" ? "Average" : fn === "min" ? "Lowest" : "Highest"} of ${family.fields.find((f) => f.key === field)?.label ?? field}`,
          })),
      ]
    : fields.map((key) => ({ key, label: family.fields.find((f) => f.key === key)?.label ?? key }));

  const numericFields = family.fields.filter((f) => f.type === "number" || f.type === "percent");
  const groupableFields = family.fields.filter((f) => f.groupable);

  function chooseFamily(key: string) {
    const next = families.find((f) => f.key === key);
    if (!next) return;
    setFamilyKey(next.key);
    setFields([...next.defaultFields]);
    setFilterValues({});
    setGroupBy([]);
    setAggregates({});
    setSortField("");
    setSortDirection("desc");
    setFrom("");
    setTo("");
    setTemplateId("");
  }

  function toggle(list: string[], key: string, setter: (next: string[]) => void, max?: number) {
    if (list.includes(key)) {
      setter(list.filter((entry) => entry !== key));
      return;
    }
    if (max && list.length >= max) return;
    setter([...list, key]);
  }

  function startNew() {
    setTemplateId("");
    setName("");
    setFields([...family.defaultFields]);
    setFilterValues({});
    setGroupBy([]);
    setAggregates({});
    setSortField("");
    setFrom("");
    setTo("");
  }

  // The client link tracks edits as they are made; when nothing has been edited it
  // is the same URL the server rendered the result from.
  const draftHref = `${pathname}?${new URLSearchParams(params).toString()}`;
  const runTarget = activeDefinition ? draftHref : (runHref ?? draftHref);

  return (
    <div className="space-y-6">
      {/* ── the builder ── */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-evergreen-950">Build a report</h2>
            <p className="mt-1 max-w-3xl text-sm text-ink-soft">
              {family.description} One row is {family.grain.toLowerCase()}. Read from {family.source}.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="ghost" onClick={startNew}>Clear</Button>
            <a href={runTarget} className={cn("inline-flex min-h-10 items-center rounded-xl px-4 text-sm font-semibold", canRun ? "bg-evergreen-800 text-cream hover:bg-evergreen-700" : "pointer-events-none bg-evergreen-900/15 text-ink-soft")}>
              Run report
            </a>
          </div>
        </div>

        {!canRun && <p className="mt-3 text-sm text-amber-900">{readOnlyNote}</p>}

        <form method="get" action={pathname} className="mt-5 space-y-6" aria-label="Report definition">
          <HiddenParams params={params} />

          <Field label="Report">
            <Select value={familyKey} onChange={(event) => chooseFamily(event.target.value)} aria-label="Report family">
              {families.map((entry) => (
                <option key={entry.key} value={entry.key}>{entry.label} — {entry.grain}</option>
              ))}
            </Select>
          </Field>

          <fieldset>
            <legend className="text-sm font-semibold text-evergreen-950">
              Columns <span className="font-normal text-ink-soft">({fields.length} of {family.fields.length})</span>
            </legend>
            <div className="mt-3 grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {family.fields.map((field) => {
                const forced = field.always === true;
                const checked = forced || fields.includes(field.key);
                return (
                  <label
                    key={field.key}
                    className={cn(
                      "flex items-start gap-2 rounded-xl border px-3 py-2 text-sm",
                      checked ? "border-evergreen-700/40 bg-evergreen-50" : "border-evergreen-900/15 bg-paper",
                      forced && "opacity-80",
                    )}
                  >
                    <input
                      type="checkbox"
                      className="mt-0.5"
                      checked={checked}
                      disabled={forced}
                      onChange={() => toggle(fields, field.key, setFields)}
                      aria-label={field.label}
                    />
                    <span>
                      <span className="block font-medium text-evergreen-950">{field.label}</span>
                      <span className="block text-xs text-ink-soft">
                        {field.type === "percent" ? "percentage" : field.type}
                        {forced ? " · always included" : ""}
                        {field.hint ? ` · ${field.hint}` : ""}
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-evergreen-950">Filters</legend>
            <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {family.filters.map((filter) => {
                const offered = filterOptions.find((entry) => entry.key === filter.key);
                const value = filterValues[filter.key] ?? "";
                if (filter.platformOnly && scopeKind !== "platform") {
                  return (
                    <p key={filter.key} className="rounded-xl border border-evergreen-900/15 bg-cream px-3 py-2 text-xs text-ink-soft">
                      {filter.label} is set by your session: this report always reads {scopeLabel}.
                    </p>
                  );
                }
                return (
                  <Field key={filter.key} label={filter.label}>
                    {filter.kind === "select" ? (
                      <Select
                        value={value}
                        onChange={(event) => setFilterValues({ ...filterValues, [filter.key]: event.target.value })}
                        aria-label={filter.label}
                      >
                        <option value="">{filter.uuid ? "All" : "Any"}</option>
                        {(filter.options ?? offered?.values ?? []).map((option) => (
                          <option key={option.value} value={option.value}>{option.label}</option>
                        ))}
                      </Select>
                    ) : (
                      <Input
                        value={value}
                        onChange={(event) => setFilterValues({ ...filterValues, [filter.key]: event.target.value })}
                        placeholder={filter.label}
                        maxLength={120}
                        aria-label={filter.label}
                      />
                    )}
                    {filter.kind === "select" && !filter.options && !(offered?.values ?? []).length && (
                      <span className="mt-1 block text-xs text-ink-soft">Nothing to choose from in this scope yet.</span>
                    )}
                  </Field>
                );
              })}
            </div>
          </fieldset>

          {family.dateField && (
            <fieldset>
              <legend className="text-sm font-semibold text-evergreen-950">
                Window <span className="font-normal text-ink-soft">on {family.fields.find((f) => f.key === family.dateField)?.label ?? family.dateField}</span>
              </legend>
              <div className="mt-3 flex flex-wrap items-end gap-3">
                <Field label="From">
                  <Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} aria-label="Window from" />
                </Field>
                <Field label="To">
                  <Input type="date" value={to} onChange={(event) => setTo(event.target.value)} aria-label="Window to" />
                </Field>
                {(from || to) && (
                  <Button type="button" variant="ghost" onClick={() => { setFrom(""); setTo(""); }}>Clear window</Button>
                )}
              </div>
              <p className="mt-2 text-xs text-ink-soft">
                Calendar days, read in your organization’s configured timezone — midnight to midnight where you are, not in UTC.
              </p>
            </fieldset>
          )}

          <fieldset>
            <legend className="text-sm font-semibold text-evergreen-950">
              Grouping <span className="font-normal text-ink-soft">(up to {REPORT_GROUP_MAX})</span>
            </legend>
            <div className="mt-3 flex flex-wrap gap-2">
              {groupableFields.map((field) => {
                const active = groupBy.includes(field.key);
                return (
                  <button
                    key={field.key}
                    type="button"
                    onClick={() => toggle(groupBy, field.key, setGroupBy, REPORT_GROUP_MAX)}
                    className={cn(
                      "rounded-full border px-3 py-1.5 text-sm",
                      active ? "border-evergreen-800 bg-evergreen-800 text-cream" : "border-evergreen-900/20 bg-paper text-evergreen-900 hover:border-evergreen-700",
                    )}
                    aria-pressed={active}
                  >
                    {field.label}
                  </button>
                );
              })}
              {groupBy.length > 0 && (
                <button type="button" onClick={() => { setGroupBy([]); setAggregates({}); }} className="rounded-full px-3 py-1.5 text-sm text-ink-soft underline underline-offset-2">
                  Ungrouped
                </button>
              )}
            </div>
            {groupBy.length > 0 && (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                {numericFields.map((field) => (
                  <Field key={field.key} label={field.label}>
                    <Select
                      value={aggregates[field.key] ?? ""}
                      onChange={(event) => {
                        const next = { ...aggregates };
                        const fn = event.target.value as ReportAggregateFn | "";
                        if (fn) next[field.key] = fn;
                        else delete next[field.key];
                        setAggregates(next);
                        if (sortField && !projectedColumns.some((column) => column.key === sortField)) setSortField("");
                      }}
                      aria-label={`Aggregate ${field.label}`}
                    >
                      <option value="">Not aggregated</option>
                      <option value="sum">Total</option>
                      <option value="avg">Average</option>
                      <option value="min">Lowest</option>
                      <option value="max">Highest</option>
                    </Select>
                  </Field>
                ))}
                <p className="text-xs text-ink-soft sm:col-span-2 xl:col-span-3">
                  A grouped report always includes the row count, so a total is never read as a fact about one row.
                </p>
              </div>
            )}
          </fieldset>

          <fieldset>
            <legend className="text-sm font-semibold text-evergreen-950">Sorting</legend>
            <div className="mt-3 flex flex-wrap items-end gap-3">
              <Field label="Column">
                <Select value={sortField} onChange={(event) => setSortField(event.target.value)} aria-label="Sort column">
                  <option value="">{family.defaultSort ? `Default (${family.fields.find((f) => f.key === family.defaultSort?.field)?.label ?? family.defaultSort.field})` : "As loaded"}</option>
                  {projectedColumns.map((column) => (
                    <option key={column.key} value={column.key}>{column.label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Direction">
                <Select value={sortDirection} onChange={(event) => setSortDirection(event.target.value as "asc" | "desc")} aria-label="Sort direction">
                  <option value="desc">Highest first</option>
                  <option value="asc">Lowest first</option>
                </Select>
              </Field>
            </div>
          </fieldset>

          <div className="rounded-xl bg-cream px-4 py-3 text-xs text-ink-soft">
            <span className="font-semibold text-evergreen-950">What this report does not tell you:</span>
            <ul className="mt-1.5 list-disc space-y-1 pl-5">
              {family.caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}
            </ul>
            <details className="mt-2">
              <summary className="cursor-pointer font-medium text-evergreen-800">Columns deliberately never offered ({family.excluded.length})</summary>
              <ul className="mt-1.5 list-disc space-y-1 pl-5">
                {family.excluded.map((entry) => <li key={entry.column}><span className="font-mono">{entry.column}</span> — {entry.reason}</li>)}
              </ul>
            </details>
          </div>

          <noscript>
            <p className="text-sm text-ink-soft">
              Running a report works without JavaScript through the saved links below; changing a definition needs it.
            </p>
          </noscript>
        </form>
      </Card>

      {/* ── save ── */}
      <Card className="p-5 sm:p-6">
        <h2 className="font-display text-lg font-semibold text-evergreen-950">
          {templateId ? "Update this saved report" : "Save this report"}
        </h2>
        {canManage ? (
          <form action={saveFormAction} className="mt-4 space-y-4" aria-label="Save report definition">
            <HiddenParams params={params} />
            <input type="hidden" name={REPORT_PARAMS.template} value={templateId} readOnly />
            <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
              <Field label="Name" hint="Somebody else has to tell two saved reports apart by this.">
                <Input name={REPORT_PARAMS.name} value={name} onChange={(event) => setName(event.target.value)} maxLength={160} placeholder={templateId ? "Keep the current name" : `${family.label} — ${scopeLabel}`} required />
              </Field>
              <label className="flex items-center gap-2 text-sm text-evergreen-950">
                <input type="checkbox" name={REPORT_PARAMS.shared} checked={shared} onChange={(event) => setShared(event.target.checked)} />
                {scopeKind === "platform" ? "Offer to every organization" : "Share with my whole organization"}
              </label>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button type="submit" disabled={savePending}>{savePending ? "Saving…" : templateId ? "Update saved report" : "Save report"}</Button>
              {templateId && <Button type="button" variant="ghost" onClick={startNew}>Save as a new report instead</Button>}
            </div>
            {saveState && (
              <p role={saveState.ok ? "status" : "alert"} className={cn("rounded-xl px-4 py-3 text-sm ring-1", saveState.ok ? "bg-evergreen-50 text-evergreen-900 ring-evergreen-700/25" : "bg-rose-50 text-rose-900 ring-rose-600/25")}>
                {saveState.ok ? saveState.message : saveState.error}
                {saveState.field ? <span className="ml-2 font-mono text-xs">{saveState.field}</span> : null}
              </p>
            )}
            <p className="text-xs text-ink-soft">
              Saved reports store the definition, never the data: it runs again each time, on the rows your scope allows, and what is stored is validated against the
              {" "}{family.label} whitelist before it is written.
            </p>
          </form>
        ) : (
          <p className="mt-2 text-sm text-ink-soft">{readOnlyNote}</p>
        )}
      </Card>

      {/* ── saved reports ── */}
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="font-display text-lg font-semibold text-evergreen-950">Saved reports</h2>
          <span className="text-xs text-ink-soft">{templates.length} available in this scope</span>
        </div>
        {templates.length === 0 ? (
          <p className="mt-3 text-sm text-ink-soft">
            Nothing saved yet. {scopeKind === "platform"
              ? "A platform report is offered to every organization as a read-only starting point."
              : "Build one above and save it; a saved report is a definition, so it stays current as new rows arrive."}
          </p>
        ) : (
          <ul className="mt-4 divide-y divide-evergreen-900/10">
            {templates.map((template) => (
              <li key={`${template.origin}:${template.id}`} className="py-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 font-medium text-evergreen-950">
                      {template.name}
                      <Badge tone={template.origin === "platform" ? "gold" : "gray"}>{template.origin === "platform" ? "Platform" : template.isShared ? "Shared" : "Private"}</Badge>
                      {!template.isActive && <Badge tone="gray">Not offered</Badge>}
                    </p>
                    <p className="mt-0.5 text-xs text-ink-soft">
                      {template.familyLabel}
                      {template.updatedAt ? ` · updated ${new Date(template.updatedAt).toISOString().slice(0, 10)}` : ""}
                    </p>
                    {template.summary ? (
                      <ul className="mt-1.5 space-y-0.5 text-xs text-ink-soft">
                        {template.summary.map((line) => <li key={line}>{line}</li>)}
                      </ul>
                    ) : (
                      <p className="mt-1.5 text-xs text-rose-800">{template.problem ?? "This saved report no longer matches the report registry and cannot run."}</p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {template.runHref && canRun && (
                      <a href={template.runHref} className="inline-flex min-h-9 items-center rounded-xl bg-evergreen-800 px-3 text-sm font-semibold text-cream hover:bg-evergreen-700">Run</a>
                    )}
                    {canManage && template.origin === "own" && (
                      <Button type="button" variant="outline" onClick={() => {
                        setTemplateId(template.id);
                        setName(template.name);
                        setShared(template.isShared);
                        setFamilyKey(template.reportKey);
                        if (template.runHref) router.push(template.runHref);
                      }}>
                        Edit
                      </Button>
                    )}
                    {canManage && template.origin === "platform" && scopeKind === "organization" && (
                      <Button type="button" variant="outline" onClick={() => {
                        setTemplateId("");
                        setName(`${template.name} (${scopeLabel})`);
                        setShared(true);
                        if (template.runHref) router.push(template.runHref);
                      }}>
                        Save a copy
                      </Button>
                    )}
                    {canManage && template.origin === "own" && template.actorOwns && (
                      <form action={deleteFormAction} className="flex items-center gap-2">
                        <input type="hidden" name={REPORT_PARAMS.template} value={template.id} readOnly />
                        <label className="flex items-center gap-1.5 text-xs text-ink-soft">
                          <input
                            type="checkbox"
                            name="confirm"
                            checked={confirmed[template.id] === true}
                            onChange={(event) => setConfirmed({ ...confirmed, [template.id]: event.target.checked })}
                          />
                          confirm
                        </label>
                        <Button type="submit" variant="danger" disabled={deletePending || confirmed[template.id] !== true}>Delete</Button>
                      </form>
                    )}
                    {canManage && pauseAction && scopeKind === "platform" && template.origin === "platform" && (
                      <form action={pauseFormAction} className="flex items-center gap-2">
                        <input type="hidden" name={REPORT_PARAMS.template} value={template.id} readOnly />
                        <input type="hidden" name="active" value={template.isActive ? "off" : "on"} readOnly />
                        <Button type="submit" variant="outline" disabled={pausePending}>{template.isActive ? "Stop offering" : "Offer again"}</Button>
                      </form>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
        {(deleteState || pauseState) && (
          <p role="status" className="mt-3 rounded-xl bg-cream px-4 py-3 text-sm text-evergreen-900 ring-1 ring-evergreen-900/15">
            {deleteState?.ok ? deleteState.message : deleteState?.error}
            {pauseState?.ok ? pauseState.message : pauseState?.error}
          </p>
        )}
      </Card>
    </div>
  );
}
