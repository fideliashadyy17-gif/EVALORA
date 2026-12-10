import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface Props {
  /** 1-based. */
  page: number;
  pageSize: number;
  total: number;
  /** Base path, e.g. "/dashboard/exams". */
  pathname: string;
  /** Current query string, preserved across page links. */
  params: Record<string, string | undefined>;
}

/** Build a page href, dropping the page number for page 1 so links stay clean. */
function hrefFor(pathname: string, params: Record<string, string | undefined>, page: number): string {
  const next = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (!v || k === "page") continue;
    next.set(k, v);
  }
  if (page > 1) next.set("page", String(page));
  const qs = next.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}

/**
 * Up to five page numbers centred on the current page. Enough to jump without
 * turning into a wall of numbers on a 3,000-row table.
 */
function pageWindow(page: number, last: number): number[] {
  const span = 2;
  let start = Math.max(1, page - span);
  const end = Math.min(last, start + span * 2);
  start = Math.max(1, Math.min(start, end - span * 2));
  const out: number[] = [];
  for (let n = start; n <= end; n += 1) out.push(n);
  return out;
}

export function ExamPagination({ page, pageSize, total, pathname, params }: Props) {
  const last = Math.max(1, Math.ceil(total / pageSize));
  const firstRow = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const lastRow = Math.min(total, page * pageSize);

  return (
    <div className="mt-4 flex flex-col items-center justify-between gap-3 border-t border-evergreen-950/[0.07] pt-3 sm:flex-row">
      <p className="text-xs tabular-nums text-ink-soft" aria-live="polite">
        {total === 0 ? (
          "No examinations match these filters"
        ) : (
          <>
            Showing <strong className="font-semibold text-evergreen-900">{firstRow}</strong>–
            <strong className="font-semibold text-evergreen-900">{lastRow}</strong> of{" "}
            <strong className="font-semibold text-evergreen-900">{total}</strong>
          </>
        )}
      </p>

      {last > 1 && (
        <nav className="flex items-center gap-1" aria-label="Examination pages">
          <PageLink
            href={hrefFor(pathname, params, page - 1)}
            disabled={page <= 1}
            label="Previous page"
          >
            <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Previous</span>
          </PageLink>

          {pageWindow(page, last).map((n) => (
            <PageLink
              key={n}
              href={hrefFor(pathname, params, n)}
              label={`Page ${n}`}
              active={n === page}
            >
              {n}
            </PageLink>
          ))}

          <PageLink
            href={hrefFor(pathname, params, page + 1)}
            disabled={page >= last}
            label="Next page"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
          </PageLink>
        </nav>
      )}
    </div>
  );
}

function PageLink({
  href,
  children,
  label,
  active = false,
  disabled = false,
}: {
  href: string;
  children: React.ReactNode;
  label: string;
  active?: boolean;
  disabled?: boolean;
}) {
  const base =
    "inline-flex h-8 min-w-8 items-center justify-center gap-1 rounded-lg px-2 text-xs font-semibold tabular-nums transition";
  if (disabled) {
    return (
      <span
        aria-disabled="true"
        aria-label={label}
        className={`${base} cursor-not-allowed text-ink-soft/40`}
      >
        {children}
      </span>
    );
  }
  return (
    <Link
      href={href}
      aria-label={label}
      aria-current={active ? "page" : undefined}
      className={`${base} ${
        active
          ? "bg-evergreen-700 text-white"
          : "border border-evergreen-950/[0.1] text-evergreen-800 hover:bg-evergreen-50"
      }`}
    >
      {children}
    </Link>
  );
}
