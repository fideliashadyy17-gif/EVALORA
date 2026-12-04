import { Logo } from "@/components/Logo";
import { Card } from "@/components/ui";
import Link from "next/link";
import {
  examAccessAvailability,
  parseExamAccessSettings,
  resolveEligibleClassIds,
  validUuid,
} from "@/lib/exam-access";
import { buildLockdownLaunchUrl, parseLockdownSettings } from "@/lib/lockdown";
import { getEntitlement } from "@/lib/entitlements";
import { resolveProctoringConfig } from "@/lib/proctoringConfig";
import { examExperienceFromLimits } from "@/lib/examExperience";
import { detectExamLanguage } from "@/lib/examLanguage";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import type { Metadata } from "next";
import { ExamJoinClient } from "./JoinClient";

export const metadata: Metadata = { title: "Examination access" };
export const dynamic = "force-dynamic";
export const revalidate = 0;

interface ClassOption { id: string; name: string }

export default async function SharedExamJoinPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ code?: string }>;
}) {
  const { token } = await params;
  const rawParams = ((await searchParams) ?? {}) as Record<string, string | string[] | undefined>;
  const cleanToken = (token ?? "").trim();
  if (!validUuid(cleanToken))
    return <Shell title="This examination link is invalid." body="Ask your institution for the current shareable link and access code." />;

  const admin = createAdminClient();
  const { data: exam } = await admin
    .from("exams")
    .select("id,organization_id,title,description,instructions,status,starts_at,ends_at,shared_link_enabled,invite_expires_at,invite_activates_at,invite_no_expiry,event_id,class_id,settings,access_code")
    .eq("invite_token", cleanToken)
    .maybeSingle();
  if (!exam)
    return <Shell title="This examination link is invalid." body="It may have been regenerated. Ask your institution for the current link." />;

  const examSettings = (exam.settings ?? {}) as Record<string, unknown>;
  const access = parseExamAccessSettings(examSettings);
  const lockdown = parseLockdownSettings(examSettings.lockdown);
  const lockdownRequired = Boolean(lockdown.enabled && lockdown.require_app);
  const rawCode =
    typeof rawParams.code === "string"
      ? rawParams.code
      : typeof rawParams["^code"] === "string"
        ? rawParams["^code"]
        : undefined;
  const examCode = (rawCode ?? exam.access_code ?? "").replace(/\^+$/, "").trim().toUpperCase();
  const lockdownLaunchUrl = buildLockdownLaunchUrl({
    token: cleanToken,
    examCode,
    path: `/exam/join/${cleanToken}`,
  });

  const availability = examAccessAvailability({
    status: exam.status,
    starts_at: exam.starts_at,
    ends_at: exam.ends_at,
    shared_link_enabled: exam.shared_link_enabled,
    invite_expires_at: exam.invite_expires_at,
    invite_activates_at: exam.invite_activates_at,
    invite_no_expiry: exam.invite_no_expiry,
  });
  // A paused examination still renders the join form: returning students with
  // an active attempt resume it (the API decides), while new entries are
  // refused there with a clear "paused by the organizer" message.
  if (!availability.ok && availability.reason !== "exam_paused")
    return <Shell title={availability.label} body={availability.error ?? exam.title} />;

  const stage = typeof examSettings.stage === "string" ? examSettings.stage : "elimination";
  // Device checks are an organization-level proctoring setting. Resolving it
  // in parallel with entitlement and eligibility links cuts join latency.
  const [entitlement, proctoring, phasesRes, directLinksRes] = await Promise.all([
    getEntitlement(admin, exam.organization_id),
    resolveProctoringConfig(exam.organization_id),
    exam.event_id
      ? admin
          .from("competition_event_phases")
          .select("id")
          .eq("event_id", exam.event_id)
          .eq("phase_key", stage)
      : Promise.resolve({ data: [] as { id: string }[] }),
    admin
      .from("competition_phase_classes")
      .select("class_id,exam_id")
      .eq("exam_id", exam.id),
  ]);
  const experience = examExperienceFromLimits(entitlement.limits);
  const deviceChecks = {
    camera: proctoring.requireCameraCheck,
    microphone: proctoring.requireMicrophoneCheck,
    browser: proctoring.requireBrowserCheck,
  };
  const language = detectExamLanguage(
    examSettings.language,
    [exam.title, exam.description, exam.instructions].filter(Boolean).join("\n"),
  );

  // Restrict class options to this exam's own class, direct links, unassigned
  // links for the same stage, and any explicit configured allowlist. Later-phase
  // links must not expose another class's examination through a shared link.
  const linkRows: { class_id: string | null; exam_id: string | null }[] = [];
  const phaseIds = (phasesRes.data ?? []).map((p) => p.id as string);
  if (phaseIds.length) {
    const { data: stageLinks } = await admin
      .from("competition_phase_classes")
      .select("class_id,exam_id")
      .in("phase_id", phaseIds)
      .is("exam_id", null);
    linkRows.push(...((stageLinks ?? []) as { class_id: string | null; exam_id: string | null }[]));
  }
  linkRows.push(...((directLinksRes.data ?? []) as { class_id: string | null; exam_id: string | null }[]));
  const baseEligibleClassIds = new Set<string>();
  for (const row of linkRows) {
    if (row.class_id && (!row.exam_id || row.exam_id === exam.id)) baseEligibleClassIds.add(row.class_id);
  }
  if (exam.class_id) baseEligibleClassIds.add(exam.class_id);
  for (const id of access.linkedClassIds) baseEligibleClassIds.add(id);
  // An examination with an explicit allowlist is narrowed to it; one with no
  // link at all falls back to its own organization's classes, which is what
  // makes a paper created in the product admissible at all. Either way every
  // class is re-checked against `exam.organization_id` below.
  let eligibleClassIds = resolveEligibleClassIds({
    linkedClassIds: [...baseEligibleClassIds],
    configuredClassIds: access.eligibleClassIds,
  });
  if (eligibleClassIds.length === 0) {
    const { data: orgClassRows } = await admin
      .from("classes")
      .select("id")
      .eq("organization_id", exam.organization_id)
      .eq("status", "active")
      .limit(500);
    eligibleClassIds = resolveEligibleClassIds({
      linkedClassIds: [],
      configuredClassIds: [],
      organizationClassIds: ((orgClassRows ?? []) as { id: string }[]).map((c) => c.id),
    });
  }
  const { data: classRows } = eligibleClassIds.length
    ? await admin.from("classes").select("id,name,organization_id").in("id", eligibleClassIds)
    : { data: [] };
  const classes: ClassOption[] = ((classRows ?? []) as { id: string; name: string; organization_id: string }[])
    .filter((c) => c.organization_id === exam.organization_id)
    .map((c) => ({ id: c.id, name: c.name }));
  if (classes.length === 0)
    return <Shell title="No eligible class is configured." body="Contact the organizer; this examination cannot be started yet." />;

  let verifiedClassId: string | null = null;
  let verifiedStudentName: string | null = null;
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (auth.user) {
    const { data: student } = await admin
      .from("students")
      .select("id,full_name")
      .eq("user_id", auth.user.id)
      .eq("organization_id", exam.organization_id)
      .maybeSingle();
    if (student) {
      verifiedStudentName = (student.full_name as string | null) ?? null;
      const { data: enrollment } = await admin
        .from("student_enrollments")
        .select("class_id")
        .eq("student_id", student.id)
        .eq("status", "active")
        .maybeSingle();
      const enrolled = (enrollment?.class_id as string | null) ?? null;
      if (enrolled && classes.some((c) => c.id === enrolled)) verifiedClassId = enrolled;
    }
  }
  const defaultClassId = verifiedClassId ?? (classes.length === 1 ? classes[0].id : null);
  const requiresAccount = access.accessMode === "registered_students_only" && (!auth.user || !verifiedStudentName);

  return (
    <ExamJoinClient
      token={cleanToken}
      title={exam.title}
      description={exam.description}
      instructions={exam.instructions}
      classes={classes}
      defaultClassId={defaultClassId}
      verifiedClassId={verifiedClassId}
      verifiedStudentName={verifiedStudentName}
      initialCode={examCode}
      accessMode={access.accessMode}
      identityFields={access.identityFields}
      requiresAccount={requiresAccount}
      language={language}
      languageLock={experience.languageLock}
      lockdownRequired={lockdownRequired}
      strictMultiDisplay={Boolean(lockdown.enabled && lockdown.strict_multi_display)}
      lockdownLaunchUrl={lockdownLaunchUrl}
      deviceChecks={deviceChecks}
    />
  );
}

function Shell({ title, body }: { title: string; body: string }) {
  return (
    <main className="exam-entry flex min-h-screen items-center px-4 py-8 sm:px-6 sm:py-12">
      <div className="mx-auto w-full max-w-xl">
        <div className="mb-6 flex items-center justify-between gap-4">
          <Logo />
          <span className="exam-entry-secure">Candidate access</span>
        </div>
        <Card className="exam-entry-card overflow-hidden">
          <div className="exam-entry-heading px-6 py-7 sm:px-9 sm:py-8">
            <p className="exam-entry-kicker">Examination invitation</p>
            <h1 className="mt-2 font-display text-2xl font-semibold text-white sm:text-3xl">{title}</h1>
          </div>
          <div className="p-6 sm:p-9">
            <p role="status" className="text-sm leading-6 text-ink-soft">{body}</p>
            <Link href="/exam" className="mt-5 inline-flex min-h-11 items-center justify-center rounded-lg bg-evergreen-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-evergreen-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-evergreen-700 focus-visible:ring-offset-2">
              Return to examination entry
            </Link>
          </div>
        </Card>
      </div>
    </main>
  );
}
