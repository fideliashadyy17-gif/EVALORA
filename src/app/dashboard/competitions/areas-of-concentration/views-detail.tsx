"use client";

import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Badge, Button, ButtonLink, Card, DataTable, Field, Input, Select, StatCard, Textarea } from "@/components/ui";
import { AOC_GRADES, AOC_SUBJECTS, type AocGrade, type AocSubject } from "@/lib/competitions/aocCopy";
import { CalendarClock, CheckCircle2, Inbox, Link2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CopyableLink, CopyLinkButton, useAocAdmin } from "./console";
import { ConsoleFrame, ConsoleNotice } from "./frames";

export interface SeatModel {
  grade: AocGrade;
  subject: AocSubject;
  invite: {
    id: string;
    token: string;
    teacherName: string | null;
    teacherEmail: string | null;
    revoked: boolean;
    expired: boolean;
    opened: boolean;
    expiresLabel: string;
  } | null;
  submissions: {
    id: string;
    teacherName: string;
    status: string;
    revision: number;
    topics: number;
    submittedLabel: string | null;
    updatedLabel: string;
  }[];
}

export interface SubmissionModel {
  id: string;
  grade: string;
  classLabel: string;
  subject: string;
  teacherName: string;
  teacherEmail: string | null;
  status: string;
  revision: number;
  topics: number;
  updatedLabel: string;
  submittedLabel: string | null;
  reviewNote: string | null;
}

export interface RoundDetailModel {
  id: string;
  title: string;
  slug: string;
  organizationName: string;
  academicYearLabel: string;
  description: string | null;
  instructions: string | null;
  status: string;
  opensLabel: string | null;
  closesLabel: string | null;
  grades: AocGrade[];
  subjects: AocSubject[];
  inviteLifetimeDays: number;
}

const SUBJECT_LABEL: Record<string, string> = {
  english_maths: "English Mathematics",
  french_maths: "Mathématiques françaises",
};

const STATUS_TONE: Record<string, "green" | "amber" | "gray" | "gold" | "red"> = {
  draft: "gray",
  submitted: "gold",
  under_review: "amber",
  changes_requested: "red",
  approved: "green",
};

/**
 * One collection, managed.
 *
 * Three questions the page has to answer without the administrator hunting:
 * who has a link, who has not answered yet, and what needs a decision. The
 * "missing" list is computed from the seats the round actually covers, not from
 * a fixed 26-seat template — a collection over four classes must not report 22
 * phantom gaps.
 */
export function RoundDetailView({
  round,
  seats,
  submissions,
  totals,
  filters,
  ok,
  error,
  linksGenerated,
}: {
  round: RoundDetailModel;
  seats: SeatModel[];
  submissions: SubmissionModel[];
  totals: {
    seats: number;
    issued: number;
    revoked: number;
    opened: number;
    submitted: number;
    approved: number;
    missing: number;
  };
  filters: { grade: string; subject: string; status: string };
  ok: string | null;
  error: string | null;
  linksGenerated: number | null;
}) {
  const { t, basePath, exportBase, actions } = useAocAdmin();
  const [scopeGrades, setScopeGrades] = useState<AocGrade[]>(round.grades);
  const [scopeSubjects, setScopeSubjects] = useState<AocSubject[]>(round.subjects);

  const okText = ok ? (t.result as Record<string, string>)[ok] : undefined;
  const errorText = error ? (t.errors as Record<string, string>)[error] : undefined;

  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const portalUrl = (token: string) => `${origin}/competitions/areas-of-concentration/${token}`;

  const missing = seats.filter((s) => s.submissions.length === 0);

  const filtered = submissions.filter((s) => {
    if (filters.grade && s.grade !== filters.grade) return false;
    if (filters.subject && s.subject !== filters.subject) return false;
    if (filters.status && s.status !== filters.status) return false;
    return true;
  });

  /**
   * Filtering navigates on purpose: it is a read, it has no form state to lose,
   * and keeping it in the URL makes a filtered view shareable and reloadable.
   */
  const applyFilters = (form: HTMLFormElement) => {
    const data = new FormData(form);
    const next = new URLSearchParams();
    for (const key of ["grade", "subject", "status"]) {
      const value = String(data.get(key) ?? "");
      if (value) next.set(key, value);
    }
    const query = next.toString();
    window.location.href = `${basePath}/${round.id}${query ? `?${query}` : ""}`;
  };

  return (
    <ConsoleFrame active="detail">
      <DashboardPageHeader
        eyebrow={`${round.organizationName} · ${round.academicYearLabel}`}
        title={round.title}
        badge={
          <Badge tone={round.status === "open" ? "green" : round.status === "closed" ? "amber" : "gray"}>
            {(t.status as Record<string, string>)[round.status] ?? round.status}
          </Badge>
        }
        description={round.description ?? round.slug}
      />

      {okText && (
        <ConsoleNotice
          tone="success"
          body={linksGenerated !== null && linksGenerated > 0 ? `${okText} (${linksGenerated})` : okText}
        />
      )}
      {errorText && <ConsoleNotice tone="error" body={errorText} />}

      {/* ── Window and lifecycle ────────────────────────────────────────── */}
      <Card className="space-y-4 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.detail.window}</h2>
            <p className="mt-1 text-sm text-ink-soft">
              {round.opensLabel ? `${t.status.opensOn} ${round.opensLabel}` : t.status.noDates}
              {" · "}
              {round.closesLabel ? `${t.status.closesOn} ${round.closesLabel}` : t.status.noDates}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {round.status === "open" || round.status === "draft" ? (
              <form action={actions.changeRoundStatus}>
                <input type="hidden" name="round_id" value={round.id} />
                <input type="hidden" name="status" value="closed" />
                <Button type="submit" variant="danger">
                  {t.detail.close}
                </Button>
              </form>
            ) : null}
            {round.status === "closed" ? (
              <form action={actions.changeRoundStatus}>
                <input type="hidden" name="round_id" value={round.id} />
                <input type="hidden" name="status" value="open" />
                <Button type="submit" variant="primary">
                  {t.detail.reopen}
                </Button>
              </form>
            ) : null}
            {round.status === "draft" && (
              <form action={actions.changeRoundStatus}>
                <input type="hidden" name="round_id" value={round.id} />
                <input type="hidden" name="status" value="open" />
                <Button type="submit" variant="primary">
                  {t.detail.publish}
                </Button>
              </form>
            )}
            {round.status !== "archived" && (
              <form action={actions.changeRoundStatus}>
                <input type="hidden" name="round_id" value={round.id} />
                <input type="hidden" name="status" value="archived" />
                <Button type="submit" variant="ghost">
                  {t.detail.archive}
                </Button>
              </form>
            )}
          </div>
        </div>
      </Card>

      {/* ── Statistics ──────────────────────────────────────────────────── */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={t.detail.statistics.seats} value={totals.seats} icon={<CalendarClock size={18} />} />
        <StatCard label={t.detail.statistics.issued} value={totals.issued} icon={<Link2 size={18} />} hint={`${totals.revoked} ${t.detail.statistics.revoked.toLowerCase()}`} />
        <StatCard label={t.detail.statistics.submitted} value={totals.submitted} icon={<Inbox size={18} />} hint={`${totals.approved} ${t.detail.statistics.approved.toLowerCase()}`} />
        <StatCard label={t.detail.statistics.missing} value={totals.missing} icon={<CheckCircle2 size={18} />} hint={`${totals.opened} ${t.detail.statistics.opened.toLowerCase()}`} />
      </div>

      <div className="flex flex-wrap gap-2">
        <ButtonLink href={`${exportBase}?round=${round.id}&format=xlsx`} variant="outline">
          {t.detail.exportExcel}
        </ButtonLink>
        <ButtonLink href={`${exportBase}?round=${round.id}&format=csv`} variant="outline">
          {t.detail.exportCsv}
        </ButtonLink>
        <form action={actions.generateLinks}>
          <input type="hidden" name="round_id" value={round.id} />
          <Button type="submit" variant="outline">
            {t.detail.generate}
          </Button>
        </form>
      </div>

      {/* ── Scope ───────────────────────────────────────────────────────── */}
      <Card className="space-y-4 p-5">
        <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.detail.scope}</h2>
        <form action={actions.updateScope} className="space-y-4">
          <input type="hidden" name="round_id" value={round.id} />
          <div>
            <p className="mb-2 text-sm font-medium text-evergreen-900">{t.create.fields.grades}</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {AOC_GRADES.map((grade) => (
                <label key={grade} className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    name="grades"
                    value={grade}
                    checked={scopeGrades.includes(grade)}
                    onChange={() =>
                      setScopeGrades((prev) => (prev.includes(grade) ? prev.filter((g) => g !== grade) : [...prev, grade]))
                    }
                  />
                  {grade}
                </label>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-medium text-evergreen-900">{t.create.fields.subjects}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {AOC_SUBJECTS.map((subject) => (
                <label key={subject} className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 px-3 py-2 text-sm">
                  <input
                    type="checkbox"
                    name="subjects"
                    value={subject}
                    checked={scopeSubjects.includes(subject)}
                    onChange={() =>
                      setScopeSubjects((prev) =>
                        prev.includes(subject) ? prev.filter((s) => s !== subject) : [...prev, subject],
                      )
                    }
                  />
                  {SUBJECT_LABEL[subject]}
                </label>
              ))}
            </div>
          </div>
          <div className="max-w-xs">
            <Field label={t.create.fields.lifetime} hint={t.create.fields.lifetimeHint}>
              <Input
                name="invite_lifetime_days"
                type="number"
                min={1}
                max={730}
                defaultValue={round.inviteLifetimeDays}
              />
            </Field>
          </div>
          <Button type="submit" variant="primary">
            {t.detail.save}
          </Button>
        </form>
      </Card>

      {/* ── Invitation links ────────────────────────────────────────────── */}
      <Card className="p-0">
        <div className="px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.detail.links}</h2>
          <p className="text-sm text-ink-soft">{t.create.submitHint}</p>
        </div>
        <div className="px-5 pb-5">
          <DataTable
            label={t.detail.links}
            head={[
              t.detail.inviteColumns.seat,
              t.detail.inviteColumns.teacher,
              t.detail.inviteColumns.token,
              t.detail.inviteColumns.state,
              t.detail.inviteColumns.expires,
              t.detail.inviteColumns.actions,
            ]}
          >
            {seats.map((seat) => (
              <tr key={`${seat.grade}-${seat.subject}`}>
                <td className="whitespace-nowrap">
                  <span className="font-medium text-evergreen-900">{seat.grade}</span>
                  <span className="block text-xs text-ink-soft">{SUBJECT_LABEL[seat.subject]}</span>
                </td>
                <td className="text-sm">
                  {seat.invite?.teacherName ? (
                    <>
                      <span className="text-evergreen-900">{seat.invite.teacherName}</span>
                      {seat.invite.teacherEmail && (
                        <span className="block text-xs text-ink-soft">{seat.invite.teacherEmail}</span>
                      )}
                    </>
                  ) : (
                    <span className="text-xs text-ink-soft">—</span>
                  )}
                  {seat.invite && (
                    <form action={actions.manageInvite} className="mt-1 flex items-center gap-1">
                      <input type="hidden" name="invite_id" value={seat.invite.id} />
                      <input type="hidden" name="action" value="bind" />
                      <input
                        name="teacher_name"
                        defaultValue={seat.invite.teacherName ?? ""}
                        placeholder={t.detail.bind}
                        aria-label={t.detail.bind}
                        className="w-36 rounded border border-evergreen-900/20 px-1.5 py-0.5 text-xs"
                      />
                      <button type="submit" className="text-xs underline">
                        {t.detail.save}
                      </button>
                    </form>
                  )}
                </td>
                <td className="max-w-[260px]">
                  {seat.invite ? (
                    <div className="flex items-center gap-1">
                      <CopyableLink
                        url={portalUrl(seat.invite.token)}
                        label={`${t.detail.copyLink} — ${t.detail.copyLinkHint}`}
                      />
                      <CopyLinkButton
                        url={portalUrl(seat.invite.token)}
                        label={t.detail.copyLink}
                        copiedLabel={t.detail.copied}
                      />
                    </div>
                  ) : (
                    <span className="text-xs text-ink-soft">{t.detail.statistics.missing}</span>
                  )}
                </td>
                <td>
                  {seat.invite ? (
                    <div className="flex flex-col gap-1">
                      <Badge tone={seat.invite.revoked || seat.invite.expired ? "red" : "green"}>
                        {seat.invite.revoked
                          ? t.detail.inviteStates.revoked
                          : seat.invite.expired
                            ? t.detail.inviteStates.expired
                            : t.detail.inviteStates.live}
                      </Badge>
                      <span className="text-[11px] text-ink-soft">
                        {seat.invite.opened ? t.detail.inviteStates.opened : t.detail.inviteStates.idle}
                      </span>
                    </div>
                  ) : (
                    <span className="text-xs text-ink-soft">—</span>
                  )}
                </td>
                <td className="whitespace-nowrap text-xs text-ink-soft">{seat.invite?.expiresLabel ?? "—"}</td>
                <td>
                  {seat.invite && (
                    <div className="flex flex-wrap gap-1">
                      <form action={actions.manageInvite}>
                        <input type="hidden" name="invite_id" value={seat.invite.id} />
                        <input type="hidden" name="action" value={seat.invite.revoked ? "restore" : "revoke"} />
                        <button type="submit" className="rounded border border-evergreen-900/25 px-2 py-0.5 text-xs">
                          {seat.invite.revoked ? t.detail.restore : t.detail.revoke}
                        </button>
                      </form>
                      <form action={actions.manageInvite}>
                        <input type="hidden" name="invite_id" value={seat.invite.id} />
                        <input type="hidden" name="action" value="rotate" />
                        <button type="submit" className="rounded border border-evergreen-900/25 px-2 py-0.5 text-xs">
                          {t.detail.rotate}
                        </button>
                      </form>
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </DataTable>
        </div>
      </Card>

      {/* ── Missing submissions ─────────────────────────────────────────── */}
      <Card className="p-5">
        <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.detail.missingTitle}</h2>
        <p className="text-sm text-ink-soft">{t.detail.missingBody}</p>
        {missing.length === 0 ? (
          <p className="mt-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-900">{t.detail.missingEmpty}</p>
        ) : (
          <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {missing.map((seat) => (
              <li
                key={`missing-${seat.grade}-${seat.subject}`}
                className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900"
              >
                {seat.grade} · {SUBJECT_LABEL[seat.subject]}
              </li>
            ))}
          </ul>
        )}
      </Card>

      {/* ── Submissions ─────────────────────────────────────────────────── */}
      <Card className="p-0">
        <div className="flex flex-wrap items-end justify-between gap-3 px-5 py-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.detail.submissions}</h2>
            <p className="text-sm text-ink-soft">{round.instructions ?? round.slug}</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              applyFilters(e.currentTarget);
            }}
            className="flex flex-wrap items-end gap-2"
          >
            <label className="text-xs text-ink-soft">
              {t.detail.filters.grade}
              <Select name="grade" defaultValue={filters.grade} className="mt-1">
                <option value="">{t.detail.filters.all}</option>
                {AOC_GRADES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-xs text-ink-soft">
              {t.detail.filters.subject}
              <Select name="subject" defaultValue={filters.subject} className="mt-1">
                <option value="">{t.detail.filters.all}</option>
                {AOC_SUBJECTS.map((s) => (
                  <option key={s} value={s}>
                    {SUBJECT_LABEL[s]}
                  </option>
                ))}
              </Select>
            </label>
            <label className="text-xs text-ink-soft">
              {t.detail.filters.status}
              <Select name="status" defaultValue={filters.status} className="mt-1">
                <option value="">{t.detail.filters.all}</option>
                {["draft", "submitted", "under_review", "changes_requested", "approved"].map((s) => (
                  <option key={s} value={s}>
                    {s.replace("_", " ")}
                  </option>
                ))}
              </Select>
            </label>
            <Button type="submit" variant="outline">
              {t.detail.filters.apply}
            </Button>
            <ButtonLink href={`${basePath}/${round.id}`} variant="ghost">
              {t.detail.filters.clear}
            </ButtonLink>
          </form>
        </div>

        {filtered.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-ink-soft">{t.detail.submissionsEmpty}</p>
        ) : (
          <div className="px-5 pb-5">
            <DataTable
              label={t.detail.submissions}
              head={["Class", t.create.fields.subjects, t.review.author, t.review.status, "Topics", "Updated", ""]}
            >
              {filtered.map((s) => (
                <tr key={s.id}>
                  <td className="whitespace-nowrap">{s.grade}</td>
                  <td className="text-xs text-ink-soft">{SUBJECT_LABEL[s.subject] ?? s.subject}</td>
                  <td>
                    {s.teacherName}
                    {s.teacherEmail && <span className="block text-xs text-ink-soft">{s.teacherEmail}</span>}
                  </td>
                  <td>
                    <Badge tone={STATUS_TONE[s.status] ?? "gray"}>{s.status.replace("_", " ")}</Badge>
                    {s.reviewNote && <span className="mt-1 block text-[11px] text-ink-soft">{s.reviewNote}</span>}
                  </td>
                  <td className="tabular-nums text-ink-soft">{s.topics}</td>
                  <td className="whitespace-nowrap text-xs text-ink-soft">{s.updatedLabel}</td>
                  <td>
                    <Link
                      href={`${basePath}/${round.id}/submissions/${s.id}`}
                      className="text-sm font-medium text-evergreen-800 underline"
                    >
                      {t.detail.review}
                    </Link>
                  </td>
                </tr>
              ))}
            </DataTable>
          </div>
        )}
      </Card>

      {/* Quick decisions, right on the list, for contributions already read. */}
      {filtered.length > 0 && (
        <Card className="space-y-3 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.review.requestChanges}</h2>
          <p className="text-sm text-ink-soft">{t.review.noteHint}</p>
          {filtered.slice(0, 10).map((s) => (
            <form key={`quick-${s.id}`} action={actions.reviewSubmission} className="flex flex-wrap items-end gap-2 border-t border-evergreen-900/10 pt-3">
              <input type="hidden" name="submission_id" value={s.id} />
              <div className="min-w-0 flex-1">
                <p className="text-sm text-evergreen-900">
                  {s.grade} · {SUBJECT_LABEL[s.subject] ?? s.subject} · {s.teacherName}
                </p>
                <Textarea name="note" rows={2} placeholder={t.review.note} />
              </div>
              <Button type="submit" name="action" value="request_changes" variant="outline">
                {t.review.requestChanges}
              </Button>
              <Button type="submit" name="action" value="approve" variant="primary">
                {t.review.approve}
              </Button>
            </form>
          ))}
        </Card>
      )}
    </ConsoleFrame>
  );
}
