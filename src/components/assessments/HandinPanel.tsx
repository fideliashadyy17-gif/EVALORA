"use client";

import { useMemo, useState } from "react";
import { Badge, Button, Card, Select } from "@/components/ui";
import { handinLabel, type HandinState, type HandinSummary } from "@/lib/assessmentHandins";
import { ClipboardList, Info } from "lucide-react";

/**
 * Who handed the work in.
 *
 * Placed on the assessment page next to the mark entry, because that is where a
 * teacher is when the question comes up — but kept strictly apart from it. Every
 * control here writes a hand-in state and nothing else: no field on this panel
 * can produce, change or clear a mark, and the copy says so, because a teacher
 * must be able to trust that recording "not handed in" will not zero a child.
 */

const STATE_OPTIONS: { value: HandinState; label: string }[] = [
  { value: "expected", label: "Expected" },
  { value: "submitted", label: "Handed in" },
  { value: "late", label: "Handed in late" },
  { value: "missed", label: "Not handed in" },
  { value: "returned", label: "Returned to student" },
];

const TONE: Record<HandinState, "gray" | "green" | "amber" | "red"> = {
  expected: "gray",
  submitted: "green",
  late: "amber",
  missed: "red",
  returned: "green",
};

/** Local date-time → the ISO instant the API stores. */
function toIso(local: string): string | null {
  if (!local) return null;
  const parsed = new Date(local);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

/** ISO instant → a value an <input type="datetime-local"> accepts. */
function toLocalInput(iso: string | null): string {
  if (!iso) return "";
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}T${pad(parsed.getHours())}:${pad(parsed.getMinutes())}`;
}

interface Draft {
  state: HandinState;
  handedInAt: string;
  returnedAt: string;
  note: string;
}

export function HandinPanel({
  assessmentId,
  summary,
  dueOn,
  published,
  canEdit,
}: {
  assessmentId: string;
  summary: HandinSummary;
  dueOn: string | null;
  published: boolean;
  canEdit: boolean;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>(() => {
    const initial: Record<string, Draft> = {};
    for (const row of summary.rows) {
      initial[row.studentId] = {
        state: row.effectiveState,
        handedInAt: toLocalInput(row.record?.handedInAt ?? null),
        returnedAt: toLocalInput(row.record?.returnedAt ?? null),
        note: row.record?.note ?? "",
      };
    }
    return initial;
  });
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  const dirty = useMemo(
    () =>
      summary.rows
        .filter((row) => {
          const draft = drafts[row.studentId];
          if (!draft) return false;
          return (
            draft.state !== row.effectiveState ||
            draft.handedInAt !== toLocalInput(row.record?.handedInAt ?? null) ||
            draft.returnedAt !== toLocalInput(row.record?.returnedAt ?? null) ||
            draft.note !== (row.record?.note ?? "")
          );
        })
        .map((row) => row.studentId),
    [drafts, summary.rows],
  );

  // The summary badges follow what is on screen, not what is stored. A teacher
  // who has just marked four students as handed in must not still read "0
  // received" while the save button waits — the numbers and the rows have to
  // agree, or the header reads as a stale page.
  const live = useMemo(() => {
    let received = 0;
    let outstanding = 0;
    for (const row of summary.rows) {
      const state = drafts[row.studentId]?.state ?? row.effectiveState;
      if (["submitted", "late", "returned"].includes(state)) received += 1;
      else outstanding += 1;
    }
    return { received, outstanding };
  }, [drafts, summary.rows]);

  const update = (studentId: string, patch: Partial<Draft>) =>
    setDrafts((current) => ({ ...current, [studentId]: { ...current[studentId], ...patch } }));

  async function save() {
    if (!canEdit || dirty.length === 0) return;
    setBusy(true);
    setMessage(null);
    const handins = dirty.map((studentId) => {
      const draft = drafts[studentId];
      return {
        studentId,
        state: draft.state,
        handedInAt: ["submitted", "late", "returned"].includes(draft.state) ? toIso(draft.handedInAt) : null,
        returnedAt: draft.state === "returned" ? toIso(draft.returnedAt) : null,
        note: draft.note || null,
      };
    });
    try {
      const response = await fetch(`/api/dashboard/assessments/${assessmentId}/handins`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ handins }),
      });
      const payload = await response.json();
      if (!response.ok) {
        setMessage({ tone: "error", text: payload.error ?? "Could not save the hand-ins." });
        return;
      }
      const skipped = Array.isArray(payload.skipped) ? payload.skipped : [];
      setMessage({
        tone: skipped.length > 0 ? "error" : "ok",
        text:
          `${payload.saved} hand-in${payload.saved === 1 ? "" : "s"} saved.` +
          (skipped.length > 0 ? ` ${skipped.length} skipped: ${skipped.map((s: { error: string }) => s.error).join("; ")}` : ""),
      });
      if (skipped.length === 0) window.location.reload();
    } catch {
      setMessage({ tone: "error", text: "Network error. Please try again." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card className="p-4" data-handin-panel>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 font-display text-lg font-semibold text-evergreen-950">
          <ClipboardList className="h-4 w-4 text-evergreen-700" aria-hidden />
          Hand-ins
        </h2>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="green">{live.received} received</Badge>
          <Badge tone={live.outstanding > 0 ? "amber" : "gray"}>{live.outstanding} outstanding</Badge>
          {dueOn && <Badge tone="gray">due {dueOn}</Badge>}
        </div>
      </div>

      <p className="mt-2 flex items-start gap-2 text-xs text-ink-soft">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />
        <span>
          This records who handed the work in, and when. <strong>It never changes a mark:</strong> a student who did not
          hand in is left unmarked and out of every average, exactly like any other unmarked student — not scored zero.
        </span>
      </p>

      {published && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          This assessment is published. Hand-ins can still be corrected, but a recorded hand-in cannot be withdrawn.
        </p>
      )}

      {message && (
        <p
          role="status"
          className={`mt-3 rounded-lg px-3 py-2 text-sm ${
            message.tone === "ok" ? "bg-evergreen-50 text-evergreen-900" : "bg-red-50 text-red-900"
          }`}
        >
          {message.text}
        </p>
      )}

      {summary.rows.length === 0 ? (
        <p className="mt-3 text-sm text-ink-soft">
          Nobody to record yet. Enrol students in the assessment&apos;s class, or give this assessment a class, and the
          roster appears here.
        </p>
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[720px] border-collapse text-sm">
            <caption className="sr-only">
              Hand-in state for {summary.rows.length} students, with the time work arrived
            </caption>
            <thead>
              <tr className="border-b border-evergreen-900/10 bg-cream text-left text-xs uppercase tracking-wide text-ink-soft">
                <th scope="col" className="px-3 py-2 font-semibold">Student</th>
                <th scope="col" className="px-3 py-2 font-semibold">State</th>
                <th scope="col" className="px-3 py-2 font-semibold">Handed in at</th>
                <th scope="col" className="px-3 py-2 font-semibold">Note</th>
              </tr>
            </thead>
            <tbody>
              {summary.rows.map((row) => {
                const draft = drafts[row.studentId];
                const needsTime = draft && ["submitted", "late", "returned"].includes(draft.state);
                const countsAsReceived = draft && ["submitted", "late", "returned"].includes(draft.state);
                return (
                  <tr key={row.studentId} className="border-b border-evergreen-900/5">
                    <th scope="row" className="px-3 py-2 text-left">
                      <span className="font-medium text-evergreen-950">{row.studentName}</span>
                      <span className="mt-0.5 block text-xs font-normal text-ink-soft">{handinLabel(row)}</span>
                      {row.inconsistent && (
                        <span className="mt-0.5 block text-xs font-normal text-red-700">
                          The recorded state contradicts the deadline — please correct it.
                        </span>
                      )}
                    </th>
                    <td className="px-3 py-2">
                      <Select
                        aria-label={`Hand-in state for ${row.studentName}`}
                        value={draft?.state ?? row.effectiveState}
                        disabled={!canEdit || busy}
                        onChange={(event) => update(row.studentId, { state: event.target.value as HandinState })}
                        className="min-h-11 min-w-40"
                      >
                        {STATE_OPTIONS.map((option) => (
                          <option key={option.value} value={option.value}>
                            {option.label}
                          </option>
                        ))}
                      </Select>
                      <Badge tone={TONE[(draft?.state ?? row.effectiveState) as HandinState]} className="mt-1">
                        {countsAsReceived ? "counts as received" : "not received"}
                      </Badge>
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="datetime-local"
                        aria-label={`Time ${row.studentName} handed the work in`}
                        value={draft?.handedInAt ?? ""}
                        disabled={!canEdit || busy || !needsTime}
                        onChange={(event) => update(row.studentId, { handedInAt: event.target.value })}
                        className="min-h-11 rounded-lg border border-evergreen-900/20 bg-paper px-2 text-sm disabled:opacity-50"
                      />
                      {row.daysLate !== null && row.daysLate > 0 && (
                        <span className="mt-1 block text-xs text-amber-800">{row.daysLate} day(s) late</span>
                      )}
                    </td>
                    <td className="px-3 py-2">
                      <input
                        type="text"
                        aria-label={`Hand-in note for ${row.studentName}`}
                        value={draft?.note ?? ""}
                        maxLength={500}
                        placeholder="Reason, or how it arrived"
                        disabled={!canEdit || busy}
                        onChange={(event) => update(row.studentId, { note: event.target.value })}
                        className="min-h-11 w-full rounded-lg border border-evergreen-900/20 bg-paper px-2 text-sm disabled:opacity-50"
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {canEdit && summary.rows.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Button onClick={save} disabled={busy || dirty.length === 0} className="min-h-11">
            {busy ? "Saving…" : dirty.length === 1 ? "Save 1 hand-in" : `Save ${dirty.length} hand-ins`}
          </Button>
          <Button
            variant="outline"
            className="min-h-11"
            disabled={busy}
            onClick={() => {
              const next: Record<string, Draft> = {};
              for (const row of summary.rows) {
                next[row.studentId] = {
                  state: row.effectiveState,
                  handedInAt: toLocalInput(row.record?.handedInAt ?? null),
                  returnedAt: toLocalInput(row.record?.returnedAt ?? null),
                  note: row.record?.note ?? "",
                };
              }
              setDrafts(next);
              setMessage(null);
            }}
          >
            Discard changes
          </Button>
          <span className="text-xs text-ink-soft">
            {dirty.length === 0 ? "No unsaved changes." : `${dirty.length} student(s) changed.`}
          </span>
        </div>
      )}
    </Card>
  );
}
