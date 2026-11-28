import { DataTable, EmptyState } from "@/components/ui";
import { ExportButton, PrintButton } from "@/components/ExportTools";
import {
  formatReportValue,
  reportCsvRows,
  type ReportFamilyDef,
  type ReportResult,
} from "@/lib/reportFamilies";
import type { Formatter } from "@/lib/formatting";
import { toCsv } from "@/lib/utils";

/**
 * One report, rendered.
 *
 * A server component on purpose: the values are formatted here with the
 * resolved profile (`requestFormatter`), so a report reads dates, times and
 * numbers the way the tenant configured them — the same resolver the rest of the
 * product uses, never a literal locale. The CSV is built from the identical
 * formatted grid, which is why the export and the screen cannot disagree, and
 * numbers stay numbers in the export so a spreadsheet can still total a column.
 */
export function ReportResultTable({
  family,
  result,
  fmt,
  scopeLabel,
  filename,
}: {
  family: ReportFamilyDef;
  result: ReportResult;
  fmt: Formatter;
  scopeLabel: string;
  filename: string;
}) {
  const grid = reportCsvRows(result, fmt);
  const csv = toCsv(grid);
  const sortLabel = result.sortedBy
    ? `${result.columns.find((c) => c.key === result.sortedBy?.field)?.label ?? result.sortedBy.field}, ${result.sortedBy.direction === "desc" ? "highest first" : "lowest first"}`
    : null;

  return (
    <section className="mt-8">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-evergreen-950">{family.label}</h2>
          <p className="mt-1 text-sm text-ink-soft">
            {scopeLabel} · {result.rows.length} {result.grouped ? "group" : "row"}{result.rows.length === 1 ? "" : "s"}
            {result.grouped ? ` from ${result.matchedRows} matched` : ` of ${result.matchedRows} matched`}
            {result.loadedRows !== result.matchedRows ? ` (${result.loadedRows} loaded)` : ""}
            {sortLabel ? ` · sorted by ${sortLabel}` : ""}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          <ExportButton filename={filename} csv={csv} label="Export report (CSV / Excel)" />
          <PrintButton />
        </div>
      </div>

      {result.truncated && (
        <p role="status" className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 ring-1 ring-amber-600/25">
          {/* The ceiling is rendered as a bare number on purpose: it is a property of
              the family, not tenant data, so it goes through no locale — and a formatter
              that is not needed is one fewer place to be wrong. */}
          This report stopped at {family.rowCap} rows. Narrow the window or add a filter — an
          export that quietly dropped rows would be read as complete.
        </p>
      )}

      <div className="mt-4">
        {result.rows.length === 0 ? (
          <EmptyState
            title="Nothing matches this report"
            body={`${result.loadedRows} row${result.loadedRows === 1 ? "" : "s"} were read for this scope and none matched the filters and window you chose. A report with no rows is an answer, not an error — but check the window, which is the filter most likely to exclude what you expected.`}
          />
        ) : (
          <DataTable head={result.columns.map((column) => column.label)} label={`${family.label} report`}>
            {result.rows.map((row, index) => (
              // A report row has no stable identity of its own — a grouped row is
              // a set of them — so the rendered index is the key, and the table
              // is rebuilt wholesale on every run rather than reconciled.
              <tr key={index} className="border-b border-evergreen-900/10 last:border-0">
                {result.columns.map((column) => (
                  <td
                    key={column.key}
                    className={
                      column.type === "number" || column.type === "percent"
                        ? "px-4 py-3 tabular-nums"
                        : "px-4 py-3"
                    }
                  >
                    {formatReportValue(row[column.key], column.type, fmt)}
                  </td>
                ))}
              </tr>
            ))}
          </DataTable>
        )}
      </div>

      <ul className="mt-4 list-disc space-y-1 pl-5 text-xs text-ink-soft">
        {family.caveats.map((caveat) => <li key={caveat}>{caveat}</li>)}
      </ul>
    </section>
  );
}

/**
 * Why a report did not run. Rendered in the same place a result would be, so a
 * refusal is read as the answer to the request rather than as a broken page.
 */
export function ReportRefusal({ message, field }: { message: string; field?: string }) {
  return (
    <section className="mt-8">
      <p role="alert" className="rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-900 ring-1 ring-rose-600/25">
        {message}
        {field ? <span className="ml-2 font-mono text-xs">{field}</span> : null}
        {" "}Nothing was rendered and nothing was exported.
      </p>
    </section>
  );
}
