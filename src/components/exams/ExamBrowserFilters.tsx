"use client";

import { EXAM_CATEGORIES, type ExamCategoryKey } from "@/lib/examTaxonomy";
import { PAGE_SIZES, type PageSize } from "@/lib/examBrowserQuery";
import { CalendarDays, Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

export interface ExamFilterCounts {
  all: number;
  regular: number;
  competitions: number;
  assessments: number;
  archived: number;
}

export interface ExamFilterOption {
  value: string;
  label: string;
}

interface Props {
  counts: ExamFilterCounts;
  category: ExamCategoryKey;
  pageSize: PageSize;
  /** Subject / class options, already scoped to what the viewer may see. */
  subjects?: ExamFilterOption[];
  classes?: ExamFilterOption[];
  /** Super Admin only: the institution selector. */
  organizations?: ExamFilterOption[];
  /** Super Admin only: competitions resolve by event, not by subject. */
  showOrgFilter?: boolean;
  /** The server-side date-filter timezone, exposed so browser evidence can verify day boundaries. */
  dateFilterTimezone: string;
}

const STATUS_OPTIONS = [
  { value: "", label: "Any status" },
  { value: "draft", label: "Draft" },
  { value: "scheduled", label: "Scheduled" },
  { value: "open", label: "Open" },
  { value: "paused", label: "Paused" },
  { value: "closed", label: "Closed" },
] as const;

/**
 * One filter surface for both dashboards.
 *
 * It owns the URL and nothing else: every control writes a query string and the
 * server re-queries. That keeps the page shareable, back-button correct, and —
 * importantly at scale — keeps the filtering in Postgres instead of the browser.
 */
export function ExamBrowserFilters({
  counts,
  category,
  pageSize,
  subjects = [],
  classes = [],
  organizations = [],
  showOrgFilter = false,
  dateFilterTimezone,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  const current = useMemo(() => new URLSearchParams(params.toString()), [params]);
  const [term, setTerm] = useState(current.get("q") ?? "");
  const debounce = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Keep the box in step when the URL changes underneath us (back/forward,
  // "reset all", a tab click that clears the search).
  useEffect(() => {
    setTerm(current.get("q") ?? "");
  }, [current]);

  const push = useCallback(
    (mutate: (next: URLSearchParams) => void) => {
      const next = new URLSearchParams(current.toString());
      mutate(next);
      // Any change to the result set invalidates the page number.
      next.delete("page");
      const qs = next.toString();
      startTransition(() => {
        router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      });
    },
    [current, pathname, router],
  );

  const onSearch = useCallback(
    (value: string) => {
      setTerm(value);
      if (debounce.current) clearTimeout(debounce.current);
      // 300 ms: long enough to avoid a round trip per keystroke, short enough
      // that the list feels live.
      debounce.current = setTimeout(() => {
        push((next) => {
          const trimmed = value.trim();
          if (trimmed) next.set("q", trimmed);
          else next.delete("q");
        });
      }, 300);
    },
    [push],
  );

  useEffect(() => () => {
    if (debounce.current) clearTimeout(debounce.current);
  }, []);

  const activeFilters = ["subject", "class", "status", "org", "from", "to"].filter((k) => current.get(k));
  const hasAny = Boolean(current.get("q")) || activeFilters.length > 0;

  const setParam = (key: string, value: string) =>
    push((next) => {
      if (value) next.set(key, value);
      else next.delete(key);
    });

  return (
    <div
      data-testid="exam-browser-filters"
      data-date-filter-timezone={dateFilterTimezone}
      className="rounded-2xl border border-evergreen-950/[0.09] bg-white shadow-[0_1px_2px_rgba(6,37,24,0.03)]"
    >
      {/* Category tabs — real counts, computed server-side over the whole scope. */}
      <div className="flex flex-wrap items-center gap-1 border-b border-evergreen-950/[0.07] px-2.5 pt-2.5" role="tablist" aria-label="Examination categories">
        {EXAM_CATEGORIES.map((cat) => {
          const active = cat.key === category;
          const count = counts[cat.key as keyof ExamFilterCounts] ?? 0;
          const next = new URLSearchParams(current.toString());
          if (cat.key === "all") next.delete("category");
          else next.set("category", cat.key);
          next.delete("page");
          const href = next.toString() ? `${pathname}?${next.toString()}` : pathname;
          return (
            <Link
              key={cat.key}
              href={href}
              role="tab"
              aria-selected={active}
              title={cat.hint}
              className={`group inline-flex items-center gap-1.5 rounded-t-lg border-b-2 px-3 py-2 text-xs font-semibold transition ${
                active
                  ? "border-evergreen-700 text-evergreen-900"
                  : "border-transparent text-ink-soft hover:border-evergreen-950/15 hover:text-evergreen-800"
              }`}
            >
              {cat.label}
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${
                  active ? "bg-evergreen-700 text-white" : "bg-evergreen-950/[0.06] text-ink-soft group-hover:bg-evergreen-950/10"
                }`}
              >
                {count}
              </span>
            </Link>
          );
        })}
        {pending && <Loader2 className="ml-1 mb-1 h-3.5 w-3.5 animate-spin self-end text-ink-soft" aria-label="Updating" />}
      </div>

      <div className="flex flex-col gap-2.5 px-3 py-3 lg:flex-row lg:items-center">
        <div className="relative flex-1 lg:max-w-sm">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-ink-soft" aria-hidden="true" />
          <input
            type="search"
            value={term}
            onChange={(e) => onSearch(e.target.value)}
            placeholder="Search title or access code…"
            aria-label="Search examinations by title or access code"
            className="h-9 w-full rounded-lg border border-evergreen-950/[0.12] bg-white pl-8 pr-8 text-xs text-evergreen-950 placeholder:text-ink-soft/70 focus:border-evergreen-600 focus:outline-none focus:ring-1 focus:ring-evergreen-600"
          />
          {term && (
            <button
              type="button"
              onClick={() => onSearch("")}
              aria-label="Clear search"
              className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-ink-soft hover:text-evergreen-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {subjects.length > 0 && (
            <select
              value={current.get("subject") ?? ""}
              onChange={(e) => setParam("subject", e.target.value)}
              aria-label="Filter by subject"
              className={selectClass}
            >
              <option value="">Any subject</option>
              {subjects.map((s) => (
                <option key={s.value} value={s.value}>{s.label}</option>
              ))}
            </select>
          )}

          {classes.length > 0 && (
            <select
              value={current.get("class") ?? ""}
              onChange={(e) => setParam("class", e.target.value)}
              aria-label="Filter by class"
              className={selectClass}
            >
              <option value="">Any class</option>
              {classes.map((c) => (
                <option key={c.value} value={c.value}>{c.label}</option>
              ))}
            </select>
          )}

          {/*
            Date range on the examination window. Both bounds write the URL, so
            the filtering happens in SQL (see `applyDateRange`), not here. The
            inputs are type="date" so the browser supplies a real calendar and
            emits `YYYY-MM-DD`; anything else is rejected server-side and treated
            as "no filter" rather than as "no results".
          */}
          <div className="flex items-center gap-1 rounded-lg border border-evergreen-950/[0.12] bg-white px-2">
            <CalendarDays className="h-3.5 w-3.5 shrink-0 text-ink-soft" aria-hidden="true" />
            <input
              type="date"
              value={current.get("from") ?? ""}
              max={current.get("to") ?? undefined}
              onChange={(e) => setParam("from", e.target.value)}
              aria-label="Filter by examination date, from"
              title="Examinations on or after this date"
              className="h-9 w-[7.5rem] bg-transparent text-xs text-evergreen-950 focus:outline-none"
            />
            <span className="text-[11px] text-ink-soft" aria-hidden="true">→</span>
            <input
              type="date"
              value={current.get("to") ?? ""}
              min={current.get("from") ?? undefined}
              onChange={(e) => setParam("to", e.target.value)}
              aria-label="Filter by examination date, to"
              title="Examinations on or before this date, end date included"
              className="h-9 w-[7.5rem] bg-transparent text-xs text-evergreen-950 focus:outline-none"
            />
            {(current.get("from") || current.get("to")) && (
              <button
                type="button"
                onClick={() =>
                  push((next) => {
                    next.delete("from");
                    next.delete("to");
                  })
                }
                aria-label="Clear the date range"
                className="rounded p-0.5 text-ink-soft hover:text-evergreen-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <select
            value={current.get("status") ?? ""}
            onChange={(e) => setParam("status", e.target.value)}
            aria-label="Filter by status"
            className={selectClass}
          >
            {STATUS_OPTIONS.map((s) => (
              <option key={s.value} value={s.value}>{s.label}</option>
            ))}
          </select>

          {showOrgFilter && organizations.length > 0 && (
            <select
              value={current.get("org") ?? ""}
              onChange={(e) => setParam("org", e.target.value)}
              aria-label="Filter by organisation"
              className={selectClass}
            >
              <option value="">All organisations</option>
              {organizations.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          )}

          {hasAny && (
            <Link
              href={pathname}
              className="inline-flex h-9 items-center gap-1 rounded-lg px-2 text-xs font-medium text-evergreen-800 underline underline-offset-2 hover:text-evergreen-900"
            >
              <X className="h-3 w-3" aria-hidden="true" /> Reset
            </Link>
          )}
        </div>

        <div className="lg:ml-auto">
          <select
            value={String(pageSize)}
            onChange={(e) => setParam("per", e.target.value === String(pageSize) ? "" : e.target.value)}
            aria-label="Examinations per page"
            className={selectClass}
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>{n} per page</option>
            ))}
          </select>
        </div>
      </div>
    </div>
  );
}

const selectClass =
  "h-9 rounded-lg border border-evergreen-950/[0.12] bg-white px-2 text-xs font-medium text-evergreen-950 focus:border-evergreen-600 focus:outline-none focus:ring-1 focus:ring-evergreen-600";
