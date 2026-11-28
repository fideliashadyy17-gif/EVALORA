import { Card } from "@/components/ui";
import { ReportResultTable, ReportRefusal } from "@/components/reports/ReportResultTable";
import {
  ReportTemplateWorkspace,
  type ReportTemplateActionResult,
} from "@/components/reports/ReportTemplateWorkspace";
import type { ReportConsoleState } from "@/lib/reportConsole";

type Action = (formData: FormData) => Promise<ReportTemplateActionResult>;

/**
 * The body both consoles share.
 *
 * A server component: it receives state assembled by `reportConsoleState` (the
 * families this scope may offer, real filter values from the caller's own rows,
 * the saved templates, and the result of the run the URL describes) and renders
 * it with the resolved formatting profile. The client half is the builder, which
 * only edits a definition and links to a run — it never fetches one.
 *
 * Ordering is deliberate: the result comes first when the URL asked for a report,
 * because that is what the person came for; the builder follows so a change is one
 * scroll away; the saved list is last and renders real links, so running a saved
 * report needs no JavaScript at all.
 */
export function ReportConsole({
  state,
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
  state: ReportConsoleState;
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
  const { activeFamily, run, refusal } = state;

  return (
    <>
      {activeFamily === null && (
        <Card className="p-5">
          <h2 className="font-display text-base font-semibold text-evergreen-950">Nothing has been run yet</h2>
          <p className="mt-1.5 text-sm text-ink-soft">
            Choose a report below, then Run. {state.families.length} families are available in this scope, each one a
            whitelist of columns taken from the database’s own constraints — a column a family does not declare cannot be
            asked for, through the builder or through the URL.
          </p>
        </Card>
      )}

      {refusal && <ReportRefusal message={refusal.message} field={refusal.field} />}

      {activeFamily && run && run.ok && (
        <ReportResultTable
          family={run.family}
          result={run.result}
          fmt={state.fmt}
          scopeLabel={scopeLabel}
          filename={state.filename ?? `${run.family.key}.csv`}
        />
      )}

      {activeFamily && run && !run.ok && <ReportRefusal message={run.message} field={run.field} />}

      {activeFamily && !run && !refusal && (
        <p className="rounded-xl bg-cream px-4 py-3 text-sm text-ink-soft">
          {readOnlyNote}
        </p>
      )}

      <div className="mt-6">
        <ReportTemplateWorkspace
          families={state.families}
          templates={state.templates}
          filterOptions={state.filterOptions}
          activeFamilyKey={activeFamily?.key ?? null}
          activeDefinition={state.activeDefinition}
          runHref={state.runHref ?? pathname}
          pathname={pathname}
          scopeKind={scopeKind}
          scopeLabel={scopeLabel}
          canRun={canRun}
          canManage={canManage}
          readOnlyNote={readOnlyNote}
          saveAction={saveAction}
          deleteAction={deleteAction}
          pauseAction={pauseAction}
        />
      </div>
    </>
  );
}
