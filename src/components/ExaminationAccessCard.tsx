import { CopyInvitation } from "@/components/CopyInvitation";
import { Badge, ButtonLink, Card, Input } from "@/components/ui";
import {
  buildInvitationText,
  examAccessAvailability,
  parseExamAccessSettings,
  type ExamAccessExam,
} from "@/lib/exam-access";
import { buildLockdownLaunchUrl, parseLockdownSettings } from "@/lib/lockdown";
import { ShieldCheck } from "lucide-react";
import { requestFormatter } from "@/lib/formattingRequest";

export interface ExaminationAccessCardProps {
  examTitle: string;
  organizationName?: string;
  shareUrl: string;
  accessLink: string;
  accessCode: string;
  exam: ExamAccessExam & {
    starts_at: string | null;
    ends_at: string | null;
  };
  settings: Record<string, unknown> | null;
  /**
   * Whose configured date and time profile the availability window renders
   * with — the organization that owns the examination. Omitted in the Super
   * Admin console, which renders with the platform-wide profile.
   */
  organizationId?: string | null;
}

export async function ExaminationAccessCard({
  examTitle,
  organizationName,
  shareUrl,
  accessLink,
  accessCode,
  exam,
  settings,
  organizationId = null,
}: ExaminationAccessCardProps) {
  const { dateTime: fmtDateTime } = await requestFormatter(organizationId);
  const access = parseExamAccessSettings(settings);
  const lockdown = parseLockdownSettings(settings?.lockdown);
  const availability = examAccessAvailability(exam);
  const restrictions = [
    "Server-verified access code bound to this examination",
    "First and last name are mandatory",
    access.accessMode === "registered_students_only"
      ? "Registered students only — institutional student record required"
      : "Shared-link candidates do not need an EVALORA account",
    access.eligibleClassIds.length
      ? `Eligible class allowlist: ${access.eligibleClassIds.length} configured`
      : "Class eligibility follows the examination / event phase links",
    `Attempt policy: ${access.attemptPolicy === "read_only_reentry" ? "read-only return after submission" : "one attempt, resume while in progress"}`,
    access.proctoring ? "Video proctoring enabled" : "Video proctoring off",
  ];
  if (access.identityFields.length) {
    restrictions.push(`Additional identity fields: ${access.identityFields.map((f) => f.label).join(", ")}`);
  }
  const invitation = buildInvitationText({
    title: examTitle,
    shareUrl,
    accessCode,
    availability: availability.label,
    restrictions,
  });

  return (
    <Card className="h-full p-5 sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-evergreen-900/10 pb-4">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-evergreen-700/90">
            Examination access &amp; admission
          </p>
          <h2 className="mt-1 font-display text-lg font-semibold leading-snug text-evergreen-950">{examTitle}</h2>
          {organizationName && <p className="mt-0.5 text-xs text-ink-soft">{organizationName}</p>}
        </div>
        <Badge tone={availability.ok ? "green" : "gray"} className="shrink-0">{availability.label}</Badge>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2">
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-950">Unique shareable link</p>
          <p className="text-xs text-ink-soft">Persisted with the examination; opens the candidate access page.</p>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <Input readOnly value={shareUrl} className="min-w-0 flex-1 font-mono text-xs" aria-label="Unique examination access link" />
            <CopyInvitation text={shareUrl} label="Copy link" />
          </div>
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <ButtonLink href={accessLink} variant="outline" className="px-3 py-1.5 text-xs">
              Open candidate access page
            </ButtonLink>
            {lockdown.enabled && lockdown.require_app && (
              <a
                href={buildLockdownLaunchUrl({
                  examCode: accessCode,
                  path: accessLink,
                })}
                className="inline-flex items-center gap-1.5 rounded-lg bg-gold-500 px-3 py-1.5 text-xs font-bold text-evergreen-950 shadow-sm transition hover:bg-gold-400"
              >
                <ShieldCheck className="h-3.5 w-3.5" /> Launch Secure Browser
              </a>
            )}
          </div>
        </div>
        <div className="min-w-0 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wide text-evergreen-950">Access code</p>
          <p className="text-xs text-ink-soft">Validated server-side against this examination&apos;s stored hash.</p>
          <div className="flex min-w-0 flex-col gap-2 sm:flex-row">
            <Input
              readOnly
              value={accessCode}
              className="min-w-0 flex-1 px-2.5 text-center font-display text-base font-bold uppercase tracking-[0.1em]"
              aria-label="Examination access code"
            />
            <CopyInvitation text={accessCode} label="Copy code" />
          </div>
          <div className="pt-0.5">
            <CopyInvitation text={invitation} label="Copy complete invitation" />
          </div>
        </div>
      </div>

      <div className="mt-4 grid gap-4 rounded-xl border border-evergreen-900/10 bg-[#f8f9f6] p-4 sm:grid-cols-2">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Availability window</p>
          <p className="mt-1 text-sm font-medium text-[#062518]">{availability.ok ? "Open now" : availability.error}</p>
          <p className="mt-1 text-xs leading-relaxed text-ink-soft">
            Status: <strong className="text-ink">{exam.status}</strong> · Opens: {exam.starts_at ? fmtDateTime(exam.starts_at) : "—"} · Closes: {exam.ends_at ? fmtDateTime(exam.ends_at) : "—"}
          </p>
          <p className="mt-1 text-xs text-ink-soft">
            Link: {exam.shared_link_enabled ? "enabled" : "disabled"} · Link expiry: {exam.invite_expires_at ? fmtDateTime(exam.invite_expires_at) : "—"}
          </p>
        </div>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.07em] text-ink-soft">Admission rules</p>
          <ul className="mt-1 list-disc space-y-1 pl-4 text-xs leading-relaxed text-ink-soft">
            {restrictions.map((item) => <li key={item}>{item}</li>)}
          </ul>
        </div>
      </div>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-soft">
        This section is organizer/Super-Admin only. The link is an identifier, not authorization; public APIs never return the stored access-code hash or privileged exam data.
      </p>
    </Card>
  );
}
