import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Button, ButtonLink, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { canOperate } from "@/lib/operationalAccess";
import { createClient } from "@/lib/supabase/server";
import { resolveAssessmentConfig, resolveExamDefaults } from "@/lib/assessmentConfig";
import { getFormattingConfig } from "@/lib/config/service";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createExam } from "../actions";

export const metadata: Metadata = { title: "New examination" };

export default async function NewExamPage({ searchParams }: { searchParams: Promise<{ e?: string }> }) {
  const sp = await searchParams;
  const ctx = await requireUser();
  const org = activeOrg(ctx)!;
  if (!(await canOperate(ctx, org.id, "exams.create", "examinations"))) redirect("/dashboard/exams");
  const supabase = await createClient();
  // Pre-filled from the Platform Control Center's examination and assessment
  // defaults for this organization, instead of literals baked into the form.
  const [examDefaults, assessmentCfg, formattingCfg] = await Promise.all([
    resolveExamDefaults(org.id),
    resolveAssessmentConfig(org.id),
    // formatting.default_academic_year: the label offered for a new paper when
    // the author does not type one. An existing examination is never relabelled.
    getFormattingConfig(org.id).catch(() => null),
  ]);
  const [{ data: quizzes }, { data: templates }, { data: mySubjectRows }] = await Promise.all([
    supabase
      .from("quizzes")
      .select("id, title")
      .eq("organization_id", org.id)
      .eq("status", "published")
      .order("title"),
    supabase
      .from("exam_paper_templates")
      .select("id, name, is_default")
      .eq("organization_id", org.id)
      .order("is_default", { ascending: false }),
    // The author's first assigned subject → default Subject on a new exam.
    supabase
      .from("teacher_subjects")
      .select("subjects(name)")
      .eq("organization_id", org.id)
      .eq("profile_id", ctx.user.id)
      .limit(1),
  ]);
  const firstSubjectRel = (mySubjectRows ?? [])[0] as unknown as
    | { subjects: { name: string }[] | { name: string } | null }
    | undefined;
  const firstSubjectList = Array.isArray(firstSubjectRel?.subjects)
    ? firstSubjectRel.subjects
    : firstSubjectRel?.subjects
      ? [firstSubjectRel.subjects]
      : [];
  const defaultSubjectName = firstSubjectList[0]?.name ?? "";
  const { entitlement: ent, capabilities } = await getCapabilities(supabase, ctx, org.id);
  const canEnableProctoring = Boolean(capabilities.proctoring);

  return (
    <>
      <DashboardPageHeader
        breadcrumbs={[
          { label: "Examinations", href: "/dashboard/exams" },
          { label: "New examination" },
        ]}
        eyebrow="Examinations · Paper Scheduling & Integrity Policy"
        title="New examination"
        description="Configure a formal examination from one of your published quizzes — duration, access window, lockdown, and grading rules."
        actions={<ButtonLink href="/dashboard/exams" variant="outline">All examinations</ButtonLink>}
      />
      {sp.e && <p role="alert" className="mb-4 max-w-3xl rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">{{
        fields: "Check the title, published paper, duration and pass mark.",
        paper: "This paper is unavailable, empty, invalid or not in your organization. Review the published quiz before continuing.",
        window: "Enter valid opening and closing times, with closing after opening.",
        availability: "The current examination usage could not be confirmed. Please try again later.",
        create: "The examination could not be confirmed. Check the examination list before retrying to avoid a duplicate.",
      }[sp.e] ?? "The examination could not be created. Please try again."}</p>}
      <div className="grid gap-6 xl:grid-cols-12">
        <Card className="min-w-0 p-6 xl:col-span-8">
          {(quizzes ?? []).length === 0 ? (
            <p className="text-sm text-ink-soft">
              You need a <strong>published quiz</strong> to use as the examination paper.{" "}
              <Link href="/dashboard/quizzes/new" className="font-semibold text-evergreen-700 underline underline-offset-2">Create and publish one first</Link>.
            </p>
          ) : (
            <form action={createExam} className="space-y-4">
                        <div>
              <h2 className="font-display text-base font-semibold text-evergreen-950">The paper</h2>
              <p className="mt-1 text-xs text-ink-soft">
                A title, the published quiz that supplies the questions, and the marks that count.
              </p>
            </div>
<Field label="Examination title">
              <Input name="title" required placeholder="Term 2 Mathematics Final — Grade 9" />
            </Field>
            <Field label="Question paper (published quiz)">
              <Select name="quiz_id" required>
                {(quizzes ?? []).map((q) => (
                  <option key={q.id} value={q.id}>{q.title}</option>
                ))}
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-3">
              <Field label="Duration (minutes)">
                <Input name="duration_minutes" type="number" min={1} max={1440} defaultValue={examDefaults.durationMinutes} required />
              </Field>
              <Field label="Pass mark (%)">
                <Input name="pass_mark_percent" type="number" min={0} max={100} defaultValue={assessmentCfg.defaultPassPercent} />
              </Field>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Opens at (optional)">
                <Input name="starts_at" type="datetime-local" />
              </Field>
              <Field label="Closes at (optional)">
                <Input name="ends_at" type="datetime-local" />
              </Field>
            </div>
            <Field label="Description">
              <Textarea name="description" rows={2} placeholder="Shown to candidates before they start." />
            </Field>
            <Field label="Instructions">
              <Textarea name="instructions" rows={3} placeholder="Rules, permitted materials, integrity notice…" />
            </Field>
            <Field
              label="Question-paper content language"
              hint="The language the paper was authored in. Candidates always see the paper in this language — switching the interface language never translates examination content."
            >
              <Select name="language" defaultValue="auto">
                <option value="auto">Detect from the paper (recommended)</option>
                <option value="en">English</option>
                <option value="fr">French</option>
                <option value="es">Spanish</option>
              </Select>
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Examination period">
                <Input name="exam_period" placeholder="First Term Examination" />
              </Field>
              <Field label="Academic year">
                <Input
                  name="academic_year"
                  defaultValue={formattingCfg?.default_academic_year ?? ""}
                  placeholder="2026–2027"
                />
              </Field>
              <Field label="Grade / Class">
                <Input name="grade_label" placeholder="MYP4" />
              </Field>
              <Field label="Subject">
                <Input name="subject" defaultValue={defaultSubjectName} placeholder="Mathematics" />
              </Field>
            </div>
            <Field label="Official paper template">
              <Select name="exam_paper_template_id">
                <option value="">Organization defaults</option>
                {(templates ?? []).map((t) => (
                  <option key={t.id} value={t.id}>{t.name}{t.is_default ? " (default)" : ""}</option>
                ))}
              </Select>
            </Field>
            <div className="mt-2 border-t border-evergreen-900/10 pt-4">
              <h2 className="font-display text-base font-semibold text-evergreen-950">During the examination</h2>
              <p className="mt-1 text-xs text-ink-soft">
                What candidates may use while they sit. Everything here can be changed until the paper closes.
              </p>
            </div>
            <div className="rounded-xl border border-evergreen-900/10 bg-cream p-4">
              <Field label="Calculator permitted for candidates" hint="New examinations default to no calculator. Existing examinations keep their current setting.">
                <Select name="calculator_kind" defaultValue="none" disabled={!moduleEnabled(ent.modules, "exam_calculator")}>
                  <option value="none">No calculator (default)</option>
                  <option value="basic">Basic (four operations)</option>
                  <option value="scientific">Scientific</option>
                  <option value="graphing">Graphing (calculus, no CAS)</option>
                </Select>
              </Field>
              <div className="mt-3 grid gap-3 sm:grid-cols-2">
                <Field label="Default angle mode">
                  <Select name="calculator_angle_mode" defaultValue="deg">
                    <option value="deg">Degrees</option>
                    <option value="rad">Radians</option>
                  </Select>
                </Field>
              </div>
            </div>
            <div className="grid gap-2 rounded-xl bg-cream p-4 sm:grid-cols-2">
              {[
                ["randomize_questions", "Randomize question order per candidate", true],
                ["randomize_options", "Randomize answer options", true],
                ["proctoring", `Enable LiveKit video proctoring${canEnableProctoring ? "" : " (Premium)"}`, false],
                ["require_screen_share", "Require screen sharing (with proctoring)", false],
              ].map(([name, label, checked]) => (
                <label key={name as string} className="flex items-center gap-2 text-sm font-medium text-evergreen-900">
                  <input
                    type="checkbox"
                    name={name as string}
                    defaultChecked={Boolean(checked)}
                    disabled={(name === "proctoring" || name === "require_screen_share") && !canEnableProctoring}
                    className="h-5 w-5 accent-evergreen-700"
                  />
                  {label}
                </label>
              ))}
            </div>

            <div className="rounded-xl border border-evergreen-900/15 bg-paper p-4">
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  id="lockdown_enabled"
                  name="lockdown_enabled"
                  className="mt-1 h-5 w-5 accent-evergreen-700"
                />
                <div>
                  <label htmlFor="lockdown_enabled" className="block text-sm font-semibold text-evergreen-950">
                    Require EVALORA Secure Exam Application (Lockdown Mode)
                  </label>
                  <p className="mt-1 text-xs leading-relaxed text-ink-soft">
                    Strictly optional. When enabled, candidates cannot enter using ordinary web browsers and must launch
                    the official EVALORA Secure Exam Application, which enforces fullscreen kiosk, OS-level screen protection,
                    and prohibited background process monitoring. Standard web access remains unobstructed when disabled.
                  </p>
                  <div className="mt-3 grid gap-2 sm:grid-cols-2">
                    <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                      <input
                        type="checkbox"
                        name="lockdown_strict_multi_display"
                        defaultChecked
                        className="h-4 w-4 accent-evergreen-700"
                      />
                      Enforce single display (block multi-monitor)
                    </label>
                    <label className="flex items-center gap-2 text-xs font-medium text-evergreen-900">
                      <input
                        type="checkbox"
                        name="lockdown_block_clipboard"
                        defaultChecked
                        className="h-4 w-4 accent-evergreen-700"
                      />
                      Strict clipboard isolation
                    </label>
                  </div>
                </div>
              </div>
            </div>
            {!canEnableProctoring && (
              <p className="text-sm text-amber-800">
                Proctoring needs Premium — your current entitlement is <strong>{ent.planName}</strong>.{" "}
                <Link href="/dashboard/billing" className="font-semibold underline">View billing</Link>
              </p>
            )}
            <div className="flex flex-wrap items-center gap-3 pt-2">
              <Button type="submit" variant="gold" className="px-6">Create examination</Button>
              <Link href="/dashboard/exams" className="text-xs font-semibold text-ink-soft hover:text-evergreen-900">
                Cancel
              </Link>
            </div>
          </form>
        )}
      </Card>

      <aside className="min-w-0 space-y-5 xl:col-span-4">
        <Card className="p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-evergreen-700/90">
            Sitting workflow
          </p>
          <h2 className="mt-1 font-display text-base font-semibold text-evergreen-950">
            What happens next
          </h2>
          <ol className="mt-3 space-y-2.5 text-xs leading-relaxed text-ink-soft">
            <li className="flex gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-evergreen-900/10 font-semibold text-evergreen-900">1</span>
              <span>A unique shareable link and hashed access code are generated automatically and saved with this paper.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-evergreen-900/10 font-semibold text-evergreen-900">2</span>
              <span>The sitting starts in <strong className="text-ink">Draft</strong> so you can review candidates, eligible classes, formula sheets, and grading systems before opening admission.</span>
            </li>
            <li className="flex gap-2.5">
              <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-evergreen-900/10 font-semibold text-evergreen-900">3</span>
              <span>Objective items mark automatically; written answers route to the Marking Queue and Moderation Studio with immutable grade history.</span>
            </li>
          </ol>
        </Card>

        <Card className="p-6">
          <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-evergreen-700/90">
            Organization defaults
          </p>
          <dl className="mt-3 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2 border-b border-evergreen-900/10 pb-2">
              <dt className="text-ink-soft">Default pass mark</dt>
              <dd className="font-semibold tabular-nums text-evergreen-950">{assessmentCfg.defaultPassPercent}%</dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-evergreen-900/10 pb-2">
              <dt className="text-ink-soft">Available papers</dt>
              <dd className="font-semibold tabular-nums text-evergreen-950">{(quizzes ?? []).length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2 border-b border-evergreen-900/10 pb-2">
              <dt className="text-ink-soft">Paper templates</dt>
              <dd className="font-semibold tabular-nums text-evergreen-950">{(templates ?? []).length}</dd>
            </div>
            <div className="flex items-center justify-between gap-2">
              <dt className="text-ink-soft">LiveKit proctoring</dt>
              <dd className="font-semibold text-evergreen-950">{canEnableProctoring ? "Available" : ent.planName}</dd>
            </div>
          </dl>
        </Card>
      </aside>
      </div>
    </>
  );
}
