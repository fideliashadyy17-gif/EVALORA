import { validUuid } from "@/lib/exam-access";
import { resolveProctoringConfig } from "@/lib/proctoringConfig";
import { createAdminClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { ExamAccessClient } from "./ExamAccessClient";

export const dynamic = "force-dynamic";

export default async function ExamAccessPage({
  searchParams,
}: {
  searchParams: Promise<{ code?: string; exam?: string; candidate?: string; lockdown?: string; token?: string }>;
}) {
  const rawParams = ((await searchParams) ?? {}) as Record<string, string | undefined>;
  const rawCode = rawParams.code || rawParams["^code"] || rawParams.exam || rawParams["^exam"] || "";
  const inputCode = rawCode.replace(/\^+$/, "").trim().toUpperCase();
  const rawToken = rawParams.token || rawParams["^token"] || "";
  const token = rawToken.replace(/\^+$/, "").trim();
  const rawLockdown = rawParams.lockdown || rawParams["^lockdown"] || "";
  const lockdown = rawLockdown.replace(/\^+$/, "").trim();

  // 1. If an invitation token is passed in query, redirect directly to the join page
  if (token && validUuid(token)) {
    const qs = new URLSearchParams();
    if (inputCode) qs.set("code", inputCode);
    if (lockdown) qs.set("lockdown", lockdown === "1" ? "1" : lockdown);
    const search = qs.toString();
    redirect(`/exam/join/${token}${search ? `?${search}` : ""}`);
  }

  // WHY THIS PAGE DOES NOT BUILD A PRIVILEGED CLIENT UNCONDITIONALLY
  // ----------------------------------------------------------------
  // /exam-access is a PUBLIC entry point: it is what a candidate types into a
  // browser before they have any session, and the overwhelming majority of
  // visits carry no code at all (the form simply renders). It used to call
  // createAdminClient() on the first line regardless, which meant the service
  // role key had to be present, in a public page, to render a form that performs
  // no database work. Two consequences, both real:
  //
  //   1. The landing verification caught this as `HTTP 500 — supabaseKey is
  //      required` the moment a build was produced without the key. A public
  //      page 500-ing because a secret is absent is a defect, not a
  //      configuration choice: an unconfigured build must still render.
  //   2. Architecturally the key was being handed to a surface anyone can hit.
  //
  // The client is therefore created lazily, and only when there is a lookup to
  // perform. Nothing about admission changes: an actual code still resolves
  // through the same client with the same privileges, before any session exists.
  const hasLookup = Boolean(inputCode);
  let admin: ReturnType<typeof createAdminClient> | null = null;
  const db = () => {
    if (!admin) admin = createAdminClient();
    return admin;
  };

  // 2. If an examination access code is passed, resolve matching exam
  let matchedExam = null;
  if (inputCode) {
    const { data: byCode } = await db()
      .from("exams")
      .select("id, organization_id, title, description, instructions, invite_token, status, shared_link_enabled, access_code, settings, class_id")
      .eq("access_code", inputCode)
      .maybeSingle();
    matchedExam = byCode;
    if (!matchedExam) {
      const { createHash } = await import("crypto");
      const hash = createHash("sha256").update(inputCode, "utf8").digest("hex");
      const { data: byHash } = await db()
        .from("exams")
        .select("id, organization_id, title, description, instructions, invite_token, status, shared_link_enabled, access_code, settings, class_id")
        .eq("access_code_hash", hash)
        .maybeSingle();
      matchedExam = byHash;
    }
  }

  // If the matched exam has an invite_token, automatically redirect to its dedicated join page
  if (matchedExam?.invite_token) {
    const qs = new URLSearchParams();
    qs.set("code", inputCode);
    const examSettings = (matchedExam.settings ?? {}) as Record<string, unknown>;
    const examLockdown = (examSettings.lockdown ?? {}) as Record<string, unknown>;
    const isLockdown = lockdown === "1" || Boolean(examLockdown.enabled);
    if (isLockdown) {
      qs.set("lockdown", "1");
      qs.set("secure_browser", "1");
    }
    redirect(`/exam/join/${matchedExam.invite_token}?${qs.toString()}`);
  }

  // The class list and the code-to-class map are what the FORM needs in order to
  // offer a dropdown and auto-select a grade. With no code entered and no code
  // to look up, the page is only ever going to render an empty form, so there is
  // nothing to read. Skipping the two queries there is what makes the page
  // renderable in a build with no credentials at all.
  const classes: { id: string; name: string }[] = [];
  const codeToClassMap: Record<string, string> = {};

  if (hasLookup) {
    // Fetch available classes for the organization so students can select their class
    const { data: classesData } = await db()
      .from("classes")
      .select("id, name, code, organization_id")
      .order("name", { ascending: true });

    for (const c of classesData ?? []) {
      classes.push({ id: c.id as string, name: c.name as string });
    }

    // Fetch open exams to build a code-to-class map for auto-selection
    const { data: openExams } = await db()
      .from("exams")
      .select("access_code, class_id")
      .not("access_code", "is", null);

    for (const ex of openExams ?? []) {
      if (ex.access_code && ex.class_id) {
        codeToClassMap[ex.access_code.toUpperCase().trim()] = ex.class_id as string;
      }
    }
  }

  // When the URL already carried an examination code the organization is known,
  // so the device checks this institution configured can run BEFORE admission.
  // Otherwise the requirements arrive with the admission response and the client
  // runs them before opening the paper.
  const proctoring = matchedExam?.organization_id
    ? await resolveProctoringConfig(matchedExam.organization_id as string)
    : null;

  return (
    <main className="min-h-screen bg-cream">
      <ExamAccessClient
        initialExamCode={inputCode}
        classes={classes}
        codeToClassMap={codeToClassMap}
        defaultClassId={(matchedExam?.class_id as string | null | undefined) ?? null}
        deviceChecks={
          proctoring
            ? {
                camera: proctoring.requireCameraCheck,
                microphone: proctoring.requireMicrophoneCheck,
                browser: proctoring.requireBrowserCheck,
              }
            : null
        }
      />
    </main>
  );
}
