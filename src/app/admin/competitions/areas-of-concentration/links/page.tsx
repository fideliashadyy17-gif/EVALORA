import { AdminBreadcrumbs } from "@/components/admin/AdminPage";
import { DataTable, PageTitle } from "@/components/ui";
import { requestFormatter } from "@/lib/formattingRequest";
import { requireSuperAdmin } from "@/lib/auth";
import { AOC_COPY, AOC_SUBJECTS } from "@/lib/competitions/aocCopy";
import { gradeRank, listInvites, loadAocRound, subjectRank } from "@/lib/competitions/areasOfConcentration";
import { headers } from "next/headers";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, Copy, Link2, RotateCcw, ShieldOff, ShieldCheck } from "lucide-react";
import { Notice, Section } from "../../../ui";
import { bindInvite, setInviteState } from "../actions";

export const metadata: Metadata = { title: "Submission links" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

const COPY = AOC_COPY.en;

const MESSAGES: Record<string, string> = {
  revoke: "The link has been withdrawn. It now opens a read-only notice.",
  restore: "The link has been restored.",
  rotate: "A new token has been issued. Every copy of the previous link no longer resolves.",
  bound: "The link's named recipient has been saved.",
};

const ERRORS: Record<string, string> = {
  missing: "The link could not be found.",
  action: "Unknown action.",
  email: "That is not a valid email address.",
};

/** The origin the teacher should use. Derived from the request, never hardcoded. */
async function requestOrigin(): Promise<string> {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "evalora-edu.online";
  const proto = h.get("x-forwarded-proto") ?? (host.includes("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export default async function SubmissionLinks({
  searchParams,
}: {
  searchParams: Promise<{ ok?: string; e?: string }>;
}) {
  await requireSuperAdmin();
  const sp = await searchParams;
  const round = await loadAocRound();
  if (!round) {
    return (
      <>
        <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Competitions", href: "/admin/competitions" }, { label: "Areas of concentration", href: "/admin/competitions/areas-of-concentration" }, { label: "Links" }]} />
        <PageTitle eyebrow="Competitions · Areas of Concentration" title="Submission links" />
        <p className="mt-6 text-sm text-ink-soft">No round exists for this academic year yet.</p>
      </>
    );
  }

  const [{ date: fmtDate }, invites, origin] = await Promise.all([
    requestFormatter(null),
    listInvites(round.id),
    requestOrigin(),
  ]);
  const now = Date.now();
  const sorted = [...invites].sort(
    (a, b) => gradeRank(a.classGrade) - gradeRank(b.classGrade) || subjectRank(a.subject) - subjectRank(b.subject),
  );

  return (
    <>
      <Link
        href="/admin/competitions/areas-of-concentration"
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-evergreen-800 hover:underline"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" /> Areas of Concentration
      </Link>

      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "Competitions", href: "/admin/competitions" }, { label: "Areas of concentration", href: "/admin/competitions/areas-of-concentration" }, { label: "Links" }]} />
      <PageTitle
        eyebrow={`Competitions · ${round.title} ${round.academicYearLabel}`}
        title="Submission links"
        subtitle="One secure link per class and mathematics subject. Send a teacher the link for the class and subject they actually teach. Each link can be bound to one colleague, revoked, or rotated without affecting any other."
      />

      <Notice ok={sp.ok} e={sp.e} messages={{ ...MESSAGES, ...ERRORS }} />

      <div className="mt-4 rounded-lg border border-evergreen-900/10 bg-white px-4 py-3 text-sm text-ink-soft">
        Links are built from <code className="rounded bg-cream px-1.5 py-0.5 text-xs">{origin}</code>. They expire on{" "}
        {fmtDate(invites[0]?.expiresAt ?? new Date())}{" "}
        unless rotated, and never reveal another teacher&apos;s contribution.
      </div>

      <Section title={`${sorted.length} links`} hint="A link opens the portal for its own class and subject only.">
        <DataTable
          label="Submission links by class and mathematics subject"
          head={["Class", "Subject", "State", "Reserved for", "Link", ""]}
        >
          {sorted.map((invite) => {
            const revoked = Boolean(invite.revokedAt);
            const expired = new Date(invite.expiresAt).getTime() < now;
            const href = `${origin}/competitions/areas-of-concentration/${invite.token}`;
            return (
              <tr key={invite.id} className="align-top">
                <td>{invite.classGrade}</td>
                <td lang={invite.subject === "french_maths" ? "fr" : "en"}>
                  {COPY.subject.options[invite.subject].short}
                </td>
                <td>
                  <span className="aoc-status" data-status={revoked || expired ? "changes_requested" : "approved"}>
                    {revoked ? "Revoked" : expired ? "Expired" : "Active"}
                  </span>
                </td>
                <td>
                  <form action={bindInvite} className="flex items-center gap-1.5">
                    <input type="hidden" name="invite_id" value={invite.id} />
                    <input
                      name="teacher_email"
                      type="email"
                      defaultValue={invite.teacherEmail ?? ""}
                      placeholder="any teacher"
                      aria-label={`Reserved for — ${invite.classGrade} ${COPY.subject.options[invite.subject].short}`}
                      className="w-44 rounded-md border border-evergreen-900/15 bg-white px-2 py-1.5 text-xs text-ink"
                    />
                    <button
                      type="submit"
                      className="rounded-md border border-evergreen-900/15 bg-white px-2 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
                    >
                      Save
                    </button>
                  </form>
                </td>
                <td>
                  <div className="flex items-center gap-1.5">
                    <input
                      readOnly
                      value={href}
                      aria-label={`Submission link — ${invite.classGrade} ${COPY.subject.options[invite.subject].short}`}
                      onFocus={undefined}
                      className="w-64 rounded-md border border-evergreen-900/15 bg-cream/60 px-2 py-1.5 font-mono text-[0.68rem] text-ink-soft"
                    />
                    <Link
                      href={href}
                      target="_blank"
                      className="inline-flex items-center gap-1 rounded-md border border-evergreen-900/15 bg-white px-2 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
                      title="Open the teacher's view of this link"
                    >
                      <Link2 aria-hidden className="h-3.5 w-3.5" /> Open
                    </Link>
                  </div>
                  <p className="mt-1 flex items-center gap-1 text-[0.66rem] text-ink-soft">
                    <Copy aria-hidden className="h-3 w-3" /> Select the field to copy the link.
                  </p>
                </td>
                <td>
                  <div className="flex flex-wrap justify-end gap-1.5">
                    <form action={setInviteState}>
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <input type="hidden" name="action" value={revoked ? "restore" : "revoke"} />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-md border border-evergreen-900/15 bg-white px-2 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
                      >
                        {revoked ? <ShieldCheck aria-hidden className="h-3.5 w-3.5" /> : <ShieldOff aria-hidden className="h-3.5 w-3.5" />}
                        {revoked ? "Restore" : "Revoke"}
                      </button>
                    </form>
                    <form action={setInviteState}>
                      <input type="hidden" name="invite_id" value={invite.id} />
                      <input type="hidden" name="action" value="rotate" />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1 rounded-md border border-evergreen-900/15 bg-white px-2 py-1.5 text-xs font-semibold text-evergreen-900 hover:bg-evergreen-50"
                      >
                        <RotateCcw aria-hidden className="h-3.5 w-3.5" /> Rotate
                      </button>
                    </form>
                  </div>
                </td>
              </tr>
            );
          })}
        </DataTable>
      </Section>

      <p className="mt-6 text-xs text-ink-soft">
        {AOC_SUBJECTS.length} subjects × {sorted.length / AOC_SUBJECTS.length} classes. English Mathematics and
        Mathématiques en français never share a link, a row or a submission.
      </p>
    </>
  );
}
