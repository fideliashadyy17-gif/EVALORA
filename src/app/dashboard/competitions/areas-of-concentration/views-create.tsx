"use client";

import { DashboardPageHeader } from "@/components/dashboard/DashboardPage";
import { Button, ButtonLink, Card, Field, Input, Select, Textarea } from "@/components/ui";
import { AOC_GRADES, AOC_SUBJECTS, type AocGrade, type AocSubject } from "@/lib/competitions/aocCopy";
import type { AocRoundSettings } from "@/lib/competitions/areasOfConcentration";
import { useState } from "react";
import { useAocAdmin } from "./console";
import { ConsoleFrame, ConsoleNotice } from "./frames";

/**
 * The create form.
 *
 * Form state is kept by the browser (uncontrolled inputs), and the language is
 * React state. That combination is what makes the EN ⇄ FR toggle safe here:
 * the switch re-renders labels only, every `<input>` keeps its DOM node and its
 * value, and nothing is submitted or re-fetched. The selected grades and
 * subjects also survive, because they are checked inputs rather than derived
 * state.
 */
export function CreateRoundView({
  error,
  defaults,
  defaultYearLabel,
  sampleDate,
  sampleDateTime,
  activeClassCount,
  organizations,
}: {
  error: string | null;
  defaults: AocRoundSettings;
  defaultYearLabel: string;
  sampleDate: string;
  sampleDateTime: string;
  activeClassCount?: number;
  /** Present only for the cross-organization Super Admin console. */
  organizations?: { id: string; name: string; slug: string }[];
}) {
  const { t, basePath, actions } = useAocAdmin();
  const createRound = actions.createRound;
  const [grades, setGrades] = useState<AocGrade[]>(defaults.grades);
  const [subjects, setSubjects] = useState<AocSubject[]>(defaults.subjects);

  const errorText = error ? (t.errors as Record<string, string>)[error] : undefined;
  const seats = grades.length * subjects.length;

  const toggle = <T extends string>(list: T[], value: T): T[] =>
    list.includes(value) ? list.filter((v) => v !== value) : [...list, value];

  return (
    <ConsoleFrame active="new">
      <DashboardPageHeader
        eyebrow={t.header.eyebrow}
        title={t.create.title}
        description={t.create.subtitle}
      />

      {errorText && <ConsoleNotice tone="error" body={errorText} />}

      <form action={createRound} className="space-y-5">
        {organizations && (
          <Card className="space-y-4 p-5">
            <h2 className="font-display text-lg font-semibold text-evergreen-900">
              {t.create.fields.organization}
            </h2>
            <Field label={t.create.fields.organization} hint={t.create.fields.organizationHint}>
              <Select name="organization_id" required defaultValue="">
                <option value="" disabled>
                  {t.create.fields.organizationPlaceholder}
                </option>
                {organizations.map((org) => (
                  <option key={org.id} value={org.id}>
                    {org.name} ({org.slug})
                  </option>
                ))}
              </Select>
            </Field>
          </Card>
        )}

        {/* ── Identity ───────────────────────────────────────────────────── */}
        <Card className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.create.sections.identity}</h2>
          <Field label={t.create.fields.title} hint={t.create.fields.titleHint}>
            <Input name="title" required minLength={3} maxLength={160} autoComplete="off" />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.create.fields.year} hint={t.create.fields.yearHint}>
              <Input name="academic_year_label" defaultValue={defaultYearLabel} required maxLength={40} />
            </Field>
            <Field label={t.create.fields.key} hint={t.create.fields.keyHint}>
              <Input name="round_key" placeholder="areas-of-concentration-2026-2027" maxLength={80} autoComplete="off" />
            </Field>
          </div>
          <Field label={t.create.fields.status} hint={t.create.fields.statusHint} as="div">
            <Select name="status" defaultValue="draft">
              <option value="draft">{t.status.draft}</option>
              <option value="open">{t.status.open}</option>
            </Select>
          </Field>
        </Card>

        {/* ── Window ─────────────────────────────────────────────────────── */}
        <Card className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.create.sections.window}</h2>
          <p className="text-xs text-ink-soft">
            {sampleDateTime} · {sampleDate}
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t.create.fields.opens}>
              <Input name="opens_at" type="datetime-local" />
            </Field>
            <Field label={t.create.fields.closes}>
              <Input name="closes_at" type="datetime-local" />
            </Field>
          </div>
          <Field label={t.create.fields.lifetime} hint={t.create.fields.lifetimeHint}>
            <Input
              name="invite_lifetime_days"
              type="number"
              min={1}
              max={730}
              defaultValue={defaults.inviteLifetimeDays}
            />
          </Field>
        </Card>

        {/* ── Scope ──────────────────────────────────────────────────────── */}
        <Card className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.create.sections.scope}</h2>

          <fieldset>
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <legend className="text-sm font-medium text-evergreen-900">{t.create.fields.grades}</legend>
              <div className="flex gap-3 text-xs">
                <button type="button" className="underline" onClick={() => setGrades([...AOC_GRADES])}>
                  {t.create.selectAll}
                </button>
                <button type="button" className="underline" onClick={() => setGrades([])}>
                  {t.create.selectNone}
                </button>
              </div>
            </div>
            <p className="mb-3 text-xs text-ink-soft">
              {t.create.fields.gradesHint}
              {typeof activeClassCount === "number" ? ` (${activeClassCount})` : ""}
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
              {AOC_GRADES.map((grade) => (
                <label
                  key={grade}
                  className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="grades"
                    value={grade}
                    checked={grades.includes(grade)}
                    onChange={() => setGrades((prev) => toggle(prev, grade))}
                  />
                  {grade}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-evergreen-900">{t.create.fields.subjects}</legend>
            <p className="mb-3 text-xs text-ink-soft">{t.create.fields.subjectsHint}</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {AOC_SUBJECTS.map((subject) => (
                <label
                  key={subject}
                  className="flex items-center gap-2 rounded-lg border border-evergreen-900/15 px-3 py-2 text-sm"
                >
                  <input
                    type="checkbox"
                    name="subjects"
                    value={subject}
                    checked={subjects.includes(subject)}
                    onChange={() => setSubjects((prev) => toggle(prev, subject))}
                  />
                  {subject === "english_maths" ? "English Mathematics" : "Mathématiques françaises"}
                </label>
              ))}
            </div>
          </fieldset>

          <p className="rounded-lg bg-cream px-3 py-2 text-xs text-evergreen-900">
            {t.create.submitHint} · {seats} × {t.list.columns.links.toLowerCase()}
          </p>
        </Card>

        {/* ── Brief ──────────────────────────────────────────────────────── */}
        <Card className="space-y-4 p-5">
          <h2 className="font-display text-lg font-semibold text-evergreen-900">{t.create.sections.brief}</h2>
          <Field label={t.create.fields.description} hint={t.create.fields.descriptionHint}>
            <Textarea name="description" rows={3} maxLength={8000} />
          </Field>
          <Field label={t.create.fields.instructions} hint={t.create.fields.instructionsHint}>
            <Textarea name="instructions" rows={6} maxLength={8000} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-evergreen-900">
            <input type="checkbox" name="allow_teacher_name_entry" defaultChecked value="on" />
            {t.detail.bindHint}
          </label>
        </Card>

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" variant="primary">
            {t.create.submit}
          </Button>
          <ButtonLink href={basePath} variant="outline">
            {t.create.cancel}
          </ButtonLink>
        </div>
        <p className="text-xs text-ink-soft">{t.create.submitHint}</p>
      </form>
    </ConsoleFrame>
  );
}
