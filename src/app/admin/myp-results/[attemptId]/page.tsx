import { AdminBreadcrumbs } from "@/components/admin/AdminPage";
import { Badge, ButtonLink, PageTitle } from "@/components/ui";
import { MypResultDetail } from "@/components/myp/MypResultDetail";
import { requireSuperAdmin } from "@/lib/auth";
import { mypAccess } from "@/lib/mypAccess";
import { loadMypHistory, loadMypResult } from "@/lib/mypResults";
import { createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CandidatePaperDownloadButton } from "@/components/CandidatePaperDownloadButton";
import { MypExportButton } from "@/components/myp/MypExportButton";

export const metadata: Metadata = { title: "MYP student result — platform" };
export const dynamic = "force-dynamic";

export default async function AdminMypResultPage({ params }: { params: Promise<{ attemptId: string }> }) {
  await requireSuperAdmin();
  const { attemptId } = await params;
  const access = await mypAccess({ global: true });
  const supabase = await createClient();
  const result = await loadMypResult(supabase, {
    attemptId,
    organizationIds: access.organizationIds,
  });
  if (!result) notFound();
  const history = await loadMypHistory(supabase, attemptId);

  return (
    <>
      <AdminBreadcrumbs items={[{ label: "Super Admin", href: "/admin" }, { label: "MYP Results", href: "/admin/myp-results" }, { label: "Attempt result" }]} />
      <PageTitle
        eyebrow="Platform · MYP result"
        title={result.studentName}
        subtitle={`${result.organizationName} · ${result.examTitle}${result.mypYearLabel ? ` · ${result.mypYearLabel}` : ""}${result.className ? ` · ${result.className}` : ""} · ${result.subjectLabel}`}
        action={
          <div className="flex flex-wrap gap-2">
            <ButtonLink href="/admin/myp-results" variant="outline">← All MYP results</ButtonLink>
            <ButtonLink href={`/admin/examinations/attempts/${result.attemptId}/script`} variant="outline">Complete script</ButtonLink>
            {(result.attemptStatus === "submitted" || result.attemptStatus === "auto_submitted" || result.attemptStatus === "marked") && (
              <CandidatePaperDownloadButton
                mode="staff"
                examId={result.examId}
                attemptId={result.attemptId}
                label="Download Candidate Paper (PDF)"
              />
            )}
            <MypExportButton format="pdf" scope="individual" attemptId={result.attemptId} label="⬇ PDF report" variant="primary" />
            <MypExportButton format="xlsx" scope="individual" attemptId={result.attemptId} label="⬇ Excel" />
          </div>
        }
        meta={
          <>
            <Badge tone={result.overallGrade === null ? "amber" : "green"}>
              {result.overallGrade === null ? result.gradeStatusLabel : `Overall grade ${result.overallGrade} / 7`}
            </Badge>
            <span>{result.publicationLabel}</span>
            <span>·</span>
            <span>Attempt: {result.attemptStatus.replace(/_/g, " ")}</span>
          </>
        }
      />
      <MypResultDetail result={result} history={history} showOrganization />
    </>
  );
}
