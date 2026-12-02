"use client";

/**
 * The Areas of Concentration portal — one client component, one language state.
 *
 * WHY ONE COMPONENT
 * The language switch, the official introduction, the form and the institutional
 * closing all have to react to the SAME `lang`. Splitting them across server and
 * client boundaries would either force a server round trip per switch — which
 * re-renders the form from the server and is exactly how a switch loses typed
 * topics — or require two sources of truth. One component, one state object:
 * switching language is a re-render of the same data.
 *
 * `lang` and `subject` are independent fields. A French interface may submit
 * English Mathematics; an English interface may submit Mathématiques en
 * français. Nothing derives one from the other.
 *
 * Draft safety: whatever the teacher types is mirrored to localStorage on every
 * change, and to the database when they press Save or Submit. A crash, a closed
 * tab or a sign-in redirect never costs them their work.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useFormatting } from "@/components/formatting/FormattingProvider";
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Check,
  CheckCircle2,
  Clock3,
  FileText,
  Info,
  Loader2,
  Lock,
  Plus,
  Send,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import {
  AOC_COPY,
  aocFormat,
  type AocLang,
  type AocStatus,
  type AocSubject,
} from "@/lib/competitions/aocCopy";

export interface PortalIdentity {
  fullName: string;
  email: string;
  /** True when the name came from the authenticated profile. */
  fromProfile: boolean;
  signedIn: boolean;
}

export interface PortalSubmission {
  id: string;
  status: AocStatus;
  revision: number;
  generalComment: string | null;
  reviewNote: string | null;
  submittedAt: string | null;
  reviewedAt: string | null;
  approvedAt: string | null;
  topics: { title: string; description: string | null }[];
}

export interface PortalProps {
  inviteToken: string;
  initialLang: AocLang;
  identity: PortalIdentity;
  grades: readonly string[];
  lockedGrade: string | null;
  lockedSubject: AocSubject | null;
  initialSubject: AocSubject | null;
  initialGrade: string | null;
  initialComment: string;
  initialTopics: { title: string; description: string | null }[];
  submission: PortalSubmission | null;
  readOnly: boolean;
  readOnlyReason: "approved" | "round_closed" | null;
  /** The school's own logo, from organizations.logo_url. Never a placeholder. */
  schoolName: string;
  schoolLogoUrl: string | null;
  /** The platform identity, reused — never recoloured or replaced. */
  platformLogoUrl: string;
  academicYear: string;
  competitionTitle: string;
}

interface TopicDraft {
  key: string;
  title: string;
  description: string;
}

function newKey(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `t-${Math.random().toString(36).slice(2)}-${Date.now()}`;
}

export function AreasOfConcentrationPortal(props: PortalProps) {
  const {
    inviteToken,
    initialLang,
    identity,
    grades,
    lockedGrade,
    lockedSubject,
    initialSubject,
    initialGrade,
    initialComment,
    initialTopics,
    submission,
    readOnly,
    readOnlyReason,
    schoolName,
    schoolLogoUrl,
    platformLogoUrl,
    academicYear,
    competitionTitle,
  } = props;

  const router = useRouter();
  // Dates go through the platform's configured formatter, never a hand-written
  // Intl call: the teacher portal is part of the same product, and a configured
  // date format must reach it like every other surface.
  const { date: fmtDate } = useFormatting();
  const [lang, setLang] = useState<AocLang>(initialLang);
  const t = AOC_COPY[lang];

  const [subject, setSubject] = useState<AocSubject | null>(initialSubject);
  const [grade, setGrade] = useState<string>(initialGrade ?? lockedGrade ?? "");
  const [fullName, setFullName] = useState(identity.fullName);
  const [comment, setComment] = useState(initialComment);
  const [topics, setTopics] = useState<TopicDraft[]>(() =>
    initialTopics.map((x) => ({ key: newKey(), title: x.title, description: x.description ?? "" })),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<{ tone: "success" | "warning" | "danger" | "info"; text: string } | null>(null);
  const [saving, setSaving] = useState<"draft" | "submit" | null>(null);
  const [status, setStatus] = useState<AocStatus>(submission?.status ?? "draft");
  const [revision, setRevision] = useState(submission?.revision ?? 0);
  const [submittedAt, setSubmittedAt] = useState(submission?.submittedAt ?? null);
  const [reviewNote, setReviewNote] = useState<string | null>(submission?.reviewNote ?? null);
  const [submissionId, setSubmissionId] = useState<string | null>(submission?.id ?? null);
  const [showSuccess, setShowSuccess] = useState(false);
  const [dirty, setDirty] = useState(false);

  const storageKey = `evalora-aoc:${inviteToken}`;
  const formRef = useRef<HTMLFormElement>(null);

  /* ── Language ──────────────────────────────────────────────────────────── */

  useEffect(() => {
    if (typeof document !== "undefined") document.documentElement.lang = t.htmlLang;
  }, [t.htmlLang]);

  const chooseLang = useCallback((next: AocLang) => {
    setLang(next);
    // Year-long first-party cookie, same convention as the platform switcher.
    // Deliberately NOT router.refresh(): the form is client state, and a
    // refresh would re-render it from the server — the one thing a language
    // switch must never do to a teacher mid-sentence.
    document.cookie = `evalora_aoc_lang=${next}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, []);

  /* ── Local draft mirror ────────────────────────────────────────────────── */

  useEffect(() => {
    if (readOnly) return;
    try {
      const raw = window.localStorage.getItem(storageKey);
      if (!raw) return;
      const saved = JSON.parse(raw) as {
        subject?: AocSubject | null;
        grade?: string;
        fullName?: string;
        comment?: string;
        topics?: { title: string; description: string }[];
        savedAt?: string;
      };
      // The database copy wins when it exists: it is authoritative. The local
      // mirror only fills a gap.
      if (!submission) {
        if (saved.subject && !lockedSubject) setSubject(saved.subject);
        if (saved.grade && !lockedGrade && !initialGrade) setGrade(saved.grade);
        if (typeof saved.comment === "string") setComment(saved.comment);
        if (Array.isArray(saved.topics) && saved.topics.length && initialTopics.length === 0) {
          setTopics(saved.topics.map((x) => ({ key: newKey(), title: x.title, description: x.description ?? "" })));
        }
      }
      if (!identity.fromProfile && saved.fullName) setFullName(saved.fullName);
      if (saved.savedAt) setBanner({ tone: "info", text: AOC_COPY[initialLang].actions.savedLocally });
    } catch {
      // A corrupt local draft must never block the form.
    }
    // Restore runs once per token; a language change must not re-run it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);

  useEffect(() => {
    if (readOnly) return;
    const timer = setTimeout(() => {
      try {
        window.localStorage.setItem(
          storageKey,
          JSON.stringify({
            subject,
            grade,
            fullName,
            comment,
            topics: topics.map((x) => ({ title: x.title, description: x.description })),
            savedAt: new Date().toISOString(),
          }),
        );
      } catch {
        // Quota or private mode: the server save still works.
      }
    }, 400);
    return () => clearTimeout(timer);
  }, [storageKey, subject, grade, fullName, comment, topics, readOnly]);

  /* ── Topics ────────────────────────────────────────────────────────────── */

  const addTopic = useCallback(() => {
    setTopics((current) => [...current, { key: newKey(), title: "", description: "" }]);
    setDirty(true);
    setErrors((e) => {
      const { atLeastOneTopic: _drop, ...rest } = e;
      void _drop;
      return rest;
    });
  }, []);

  const updateTopic = useCallback((key: string, patch: Partial<TopicDraft>) => {
    setTopics((current) => current.map((x) => (x.key === key ? { ...x, ...patch } : x)));
    setDirty(true);
  }, []);

  const removeTopic = useCallback((key: string) => {
    setTopics((current) => current.filter((x) => x.key !== key));
    setDirty(true);
  }, []);

  const moveTopic = useCallback((key: string, direction: -1 | 1) => {
    setTopics((current) => {
      const index = current.findIndex((x) => x.key === key);
      const target = index + direction;
      if (index < 0 || target < 0 || target >= current.length) return current;
      const next = [...current];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
    setDirty(true);
  }, []);

  const filledTopics = useMemo(() => topics.filter((x) => x.title.trim().length > 0), [topics]);

  const progress = useMemo(() => {
    const steps = [
      { key: "identity", done: fullName.trim().length > 1 },
      { key: "subject", done: subject !== null },
      { key: "grade", done: grade.trim().length > 0 },
      { key: "topics", done: filledTopics.length > 0 },
    ];
    return { steps, done: steps.filter((s) => s.done).length, total: steps.length };
  }, [fullName, subject, grade, filledTopics.length]);

  /* ── Validation ────────────────────────────────────────────────────────── */

  function validate(forSubmit: boolean): boolean {
    const next: Record<string, string> = {};
    if (fullName.trim().length < 2) next.fullName = t.validation.nameRequired;
    if (!subject) next.subject = t.validation.subjectRequired;
    if (!grade.trim()) next.grade = t.validation.gradeRequired;
    if (forSubmit) {
      if (filledTopics.length === 0) next.atLeastOneTopic = t.validation.atLeastOneTopic;
      if (topics.some((x) => x.title.trim().length > 300)) next.topics = t.validation.topicTooLong;
      if (comment.length > 2000) next.comment = t.validation.commentTooLong;
    }
    // A row the teacher added but never filled is not an error when saving a
    // draft: it is dropped before the write, so "Add another topic" can never
    // block them from saving.
    setErrors(next);
    if (Object.keys(next).length > 0) {
      setBanner({ tone: "danger", text: t.validation.summary });
      requestAnimationFrame(() => {
        formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus();
      });
      return false;
    }
    return true;
  }

  /* ── Save ──────────────────────────────────────────────────────────────── */

  async function persist(mode: "draft" | "submit") {
    if (readOnly) return;
    if (!validate(mode === "submit")) return;

    setSaving(mode);
    setBanner(null);
    try {
      const response = await fetch("/api/competitions/areas-of-concentration/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: inviteToken,
          mode,
          lang,
          subject,
          grade,
          fullName: fullName.trim(),
          generalComment: comment.trim() ? comment.trim() : null,
          topics: filledTopics.map((x) => ({
            title: x.title.trim(),
            description: x.description.trim() ? x.description.trim() : null,
          })),
        }),
      });
      const payload = (await response.json().catch(() => ({}))) as {
        ok?: boolean;
        error?: string;
        status?: AocStatus;
        revision?: number;
        submissionId?: string;
        submittedAt?: string | null;
        reviewNote?: string | null;
      };

      if (!response.ok || !payload.ok) {
        setBanner({
          tone: "danger",
          text:
            payload.error === "invite_expired"
              ? `${t.invite.expiredTitle} ${t.invite.expiredBody}`
              : payload.error === "invite_revoked"
                ? `${t.invite.revokedTitle} ${t.invite.revokedBody}`
                : payload.error === "round_closed"
                  ? `${t.invite.closedTitle} ${t.invite.closedBody}`
                  : payload.error === "not_signed_in"
                    ? t.validation.signInRequired
                    : payload.error === "read_only"
                      ? t.messages.readOnly
                      : t.common.error,
        });
        return;
      }

      if (payload.status) setStatus(payload.status);
      if (typeof payload.revision === "number") setRevision(payload.revision);
      if (payload.submissionId) setSubmissionId(payload.submissionId);
      if (payload.submittedAt !== undefined) setSubmittedAt(payload.submittedAt);
      if (payload.reviewNote !== undefined) setReviewNote(payload.reviewNote);
      setDirty(false);

      if (mode === "submit") {
        setShowSuccess(true);
        setBanner({
          tone: "success",
          text: submission ? t.messages.submissionUpdated : t.messages.submitted,
        });
        try {
          window.localStorage.removeItem(storageKey);
        } catch {
          /* nothing to clear */
        }
        window.scrollTo({ top: 0, behavior: "smooth" });
        router.refresh();
      } else {
        setBanner({ tone: "success", text: t.messages.draftSaved });
      }
    } catch {
      setBanner({ tone: "danger", text: t.common.error });
    } finally {
      setSaving(null);
    }
  }

  const canEdit = !readOnly;

  /* ── Render ────────────────────────────────────────────────────────────── */

  return (
    <div className="aoc-shell">
      {/* ══ Official masthead ══════════════════════════════════════════════ */}
      <header className="aoc-masthead">
        <div className="aoc-masthead-inner mx-auto w-full max-w-5xl px-4 sm:px-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="aoc-org-plate">
              {schoolLogoUrl ? (
                // A bundled public path (the organization's stored logo). It is
                // the exact asset the school configured — no duplicate, no
                // placeholder, no recolouring.
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  src={schoolLogoUrl}
                  alt={schoolName}
                  className="aoc-org-logo"
                  width={240}
                  height={56}
                />
              ) : (
                <span className="aoc-org-fallback" aria-hidden>
                  {schoolName.slice(0, 2).toUpperCase()}
                </span>
              )}
              <div className="border-l border-white/15 pl-4">
                <p className="aoc-kicker">{t.header.institution}</p>
                <p className="mt-0.5 font-display text-sm font-semibold leading-snug text-white">
                  {schoolName}
                </p>
              </div>
            </div>

            <div className="flex flex-col items-start gap-2 sm:items-end">
              {/* The language switch: two visible choices, not a dropdown. */}
              <div className="aoc-lang" role="group" aria-label={t.language.label}>
                <button
                  type="button"
                  onClick={() => chooseLang("en")}
                  aria-pressed={lang === "en"}
                  data-aoc-lang="en"
                  lang="en"
                >
                  {t.language.en}
                </button>
                <button
                  type="button"
                  onClick={() => chooseLang("fr")}
                  aria-pressed={lang === "fr"}
                  data-aoc-lang="fr"
                  lang="fr"
                >
                  {t.language.fr}
                </button>
              </div>
              <span className="aoc-platform-mark">
                {/* The platform mark, reused unchanged from the product brand. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={platformLogoUrl} alt="EVALORA" className="h-3.5 w-3.5 opacity-70" />
                EVALORA
              </span>
            </div>
          </div>

          <div className="mt-6 sm:mt-8">
            <p className="aoc-kicker">{t.header.competition}</p>
            <h1 className="aoc-title mt-2">{t.header.portalName}</h1>
            <div className="mt-4 flex flex-wrap items-center gap-3">
              <dl className="aoc-year-chip">
                <dt>{t.header.academicYearLabel}</dt>
                <dd>{academicYear}</dd>
              </dl>
              <p className="flex items-center gap-1.5 text-[0.7rem] font-semibold text-white/70">
                <ShieldCheck aria-hidden className="h-3.5 w-3.5" />
                {t.header.secureLink}
              </p>
            </div>
            <p className="mt-3 text-[0.74rem] text-white/60">{competitionTitle}</p>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl px-4 pb-16 sm:px-6">
        <article className="aoc-sheet -mt-6 overflow-hidden sm:-mt-8">
          {/* ══ Official introduction ═══════════════════════════════════════ */}
          <div className="px-5 pt-6 sm:px-9 sm:pt-9">
            <div className="aoc-band">
              <p className="text-[0.62rem] font-extrabold uppercase tracking-[0.2em] text-gold-700">
                {t.header.issuedBy}
              </p>
            </div>
            <div className="aoc-prose">
              <p className="aoc-salutation">{t.intro.salutation}</p>
              {t.intro.paragraphs.map((paragraph, index) => (
                <p key={index}>{paragraph}</p>
              ))}
            </div>
            <div className="aoc-notice mt-5">
              <span className="aoc-notice-label">{t.intro.importantLabel}</span>
              <p className="text-[0.88rem] leading-6 text-ink">{t.intro.importantBody}</p>
            </div>
            <p className="aoc-prose mt-4 font-medium">{t.intro.closingThanks}</p>
          </div>

          {/* ══ Form ════════════════════════════════════════════════════════ */}
          <div className="px-5 pb-2 sm:px-9">
            <form
              ref={formRef}
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                void persist("submit");
              }}
            >
              {/* Status + progress */}
              <section className="aoc-section" aria-labelledby="aoc-status">
                <h2 id="aoc-status" className="sr-only">{t.status.title}</h2>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[0.64rem] font-extrabold uppercase tracking-[0.14em] text-ink-soft">
                      {t.status.title}
                    </span>
                    <span className="aoc-status" data-status={status} data-aoc-status={status}>
                      {t.status[status]}
                    </span>
                    {revision > 0 && (
                      <span className="text-[0.68rem] text-ink-soft">
                        {aocFormat(t.history.revision, { n: revision })}
                      </span>
                    )}
                  </div>
                  {dirty && canEdit && (
                    <span className="text-[0.7rem] font-semibold text-gold-800" data-aoc-dirty="true">
                      {t.actions.unsaved}
                    </span>
                  )}
                </div>
                <p className="mt-2 max-w-[68ch] text-[0.85rem] leading-6 text-ink-soft">
                  {t.status.descriptions[status]}
                </p>

                {status === "changes_requested" && (
                  <div className="aoc-banner mt-3" data-tone="warning" role="status">
                    <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    <div>
                      <p className="aoc-banner-title">{t.review.title}</p>
                      <p className="mt-1 whitespace-pre-line">{reviewNote || t.review.noNote}</p>
                    </div>
                  </div>
                )}
                {status === "approved" && (
                  <div className="aoc-banner mt-3" data-tone="success" role="status">
                    <CheckCircle2 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>{t.messages.approvedBanner}</p>
                  </div>
                )}
                {readOnly && readOnlyReason === "round_closed" && (
                  <div className="aoc-banner mt-3" data-tone="info" role="status">
                    <Clock3 aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>{t.messages.readOnly}</p>
                  </div>
                )}
                {banner && (
                  <div className="aoc-banner mt-3" data-tone={banner.tone} role="status" aria-live="polite">
                    {banner.tone === "success" ? (
                      <Check aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : banner.tone === "danger" ? (
                      <AlertCircle aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    ) : (
                      <Info aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                    )}
                    <p>{banner.text}</p>
                  </div>
                )}

                <div className="aoc-progress mt-5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-[0.64rem] font-extrabold uppercase tracking-[0.14em] text-ink-soft">
                      {t.progress.title}
                    </span>
                    <span className="text-[0.7rem] font-bold tabular-nums text-evergreen-800">
                      {progress.done} {t.progress.of} {progress.total}
                    </span>
                  </div>
                  <div
                    className="aoc-progress-bar"
                    role="progressbar"
                    aria-valuemin={0}
                    aria-valuemax={progress.total}
                    aria-valuenow={progress.done}
                    aria-valuetext={`${progress.done} ${t.progress.of} ${progress.total} — ${t.progress.complete}`}
                  >
                    <div className="aoc-progress-fill" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                  </div>
                  <div className="aoc-steps">
                    {progress.steps.map((step) => (
                      <span key={step.key} className="aoc-step" data-done={step.done}>
                        <span className="aoc-step-dot" aria-hidden />
                        {t.progress.steps[step.key as keyof typeof t.progress.steps]}
                      </span>
                    ))}
                  </div>
                </div>
              </section>

              {/* ── 1. Teacher identification ─────────────────────────── */}
              <section className="aoc-section" aria-labelledby="aoc-teacher">
                <div className="aoc-section-head">
                  <span className="aoc-section-index" aria-hidden>1</span>
                  <div>
                    <h2 id="aoc-teacher" className="aoc-section-title">{t.teacher.title}</h2>
                    <p className="aoc-section-hint">{t.teacher.hint}</p>
                  </div>
                </div>
                <div className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="aoc-label" htmlFor="aoc-full-name">{t.teacher.fullName}</label>
                    {identity.fromProfile ? (
                      <>
                        <div className="aoc-value" data-aoc-fullname>
                          {fullName}
                          <small>{t.teacher.fromProfile}</small>
                        </div>
                        <p className="aoc-hint">{t.teacher.locked}</p>
                      </>
                    ) : (
                      <input
                        id="aoc-full-name"
                        className="aoc-input"
                        value={fullName}
                        onChange={(e) => {
                          setFullName(e.target.value);
                          setDirty(true);
                        }}
                        autoComplete="name"
                        aria-invalid={Boolean(errors.fullName)}
                        placeholder={t.teacher.fullName}
                      />
                    )}
                    {errors.fullName && <p className="aoc-error">{errors.fullName}</p>}
                  </div>
                  <div>
                    <span className="aoc-label">{t.teacher.email}</span>
                    <div className="aoc-value" data-aoc-email>
                      {identity.email || t.teacher.emailNotIssued}
                      {identity.email && <small>{t.teacher.fromProfile}</small>}
                    </div>
                    {!identity.email && !identity.fromProfile && (
                      <p className="aoc-hint">{t.teacher.emailNotIssuedHint}</p>
                    )}
                  </div>
                </div>
              </section>

              {/* ── 2. Mathematics subject ────────────────────────────── */}
              <section className="aoc-section" aria-labelledby="aoc-subject-title">
                <div className="aoc-section-head">
                  <span className="aoc-section-index" aria-hidden>2</span>
                  <div>
                    <h2 id="aoc-subject-title" className="aoc-section-title">{t.subject.title}</h2>
                    <p className="aoc-section-hint">{t.subject.hint}</p>
                  </div>
                </div>

                {lockedSubject ? (
                  <div className="mt-4 rounded-xl border border-evergreen-700/30 bg-evergreen-50 p-4">
                    <span className="aoc-label">{t.subject.title}</span>
                    <p className="mt-1 font-display text-base font-bold text-evergreen-950">
                      {t.subject.options[lockedSubject].label}
                    </p>
                    <p className="mt-1 text-[0.8rem] text-ink-soft">
                      {aocFormat(t.invite.subjectLocked, { subject: t.subject.options[lockedSubject].short })}
                    </p>
                  </div>
                ) : (
                  <fieldset className="mt-4 border-0 p-0" disabled={!canEdit}>
                    <legend className="sr-only">{t.subject.choose}</legend>
                    <div className="aoc-subject-grid" role="radiogroup" aria-label={t.subject.choose}>
                      {(Object.keys(t.subject.options) as AocSubject[]).map((key) => {
                        const option = t.subject.options[key];
                        const selected = subject === key;
                        return (
                          <label
                            key={key}
                            className="aoc-subject"
                            data-selected={selected}
                            data-aoc-subject={key}
                            lang={key === "french_maths" ? "fr" : "en"}
                          >
                            <input
                              type="radio"
                              name="aoc-subject"
                              value={key}
                              checked={selected}
                              readOnly={!canEdit}
                              onChange={() => {
                                setSubject(key);
                                setDirty(true);
                                setErrors((e) => {
                                  const { subject: _s, ...rest } = e;
                                  void _s;
                                  return rest;
                                });
                              }}
                            />
                            <span className="aoc-subject-mark" aria-hidden />
                            <span className="aoc-subject-title">{option.label}</span>
                            <span className="aoc-subject-body block">{option.description}</span>
                            <span className="aoc-subject-body block">{option.curriculumNote}</span>
                            {selected && (
                              <span className="aoc-subject-badge">
                                <Check aria-hidden className="h-3 w-3" /> {t.subject.selected}
                              </span>
                            )}
                          </label>
                        );
                      })}
                    </div>
                    {errors.subject && <p className="aoc-error">{errors.subject}</p>}
                    <p className="mt-3 max-w-[68ch] text-[0.76rem] leading-5 text-ink-soft">{t.subject.separate}</p>
                  </fieldset>
                )}
              </section>

              {/* ── 3. Class / Grade ──────────────────────────────────── */}
              <section className="aoc-section" aria-labelledby="aoc-grade-title">
                <div className="aoc-section-head">
                  <span className="aoc-section-index" aria-hidden>3</span>
                  <div>
                    <h2 id="aoc-grade-title" className="aoc-section-title">{t.grade.title}</h2>
                    <p className="aoc-section-hint">{t.grade.hint}</p>
                  </div>
                </div>
                <div className="mt-4 max-w-xl">
                  {lockedGrade ? (
                    <>
                      <div className="aoc-value" data-aoc-grade>
                        {lockedGrade}
                        <small>{t.grade.title}</small>
                      </div>
                      <p className="aoc-hint">{aocFormat(t.invite.gradeLocked, { grade: lockedGrade })}</p>
                    </>
                  ) : (
                    <>
                      <label className="aoc-label" htmlFor="aoc-grade-select">{t.grade.title}</label>
                      <select
                        id="aoc-grade-select"
                        className="aoc-input"
                        value={grade}
                        disabled={!canEdit}
                        onChange={(e) => {
                          setGrade(e.target.value);
                          setDirty(true);
                          setErrors((x) => {
                            const { grade: _g, ...rest } = x;
                            void _g;
                            return rest;
                          });
                        }}
                        aria-invalid={Boolean(errors.grade)}
                      >
                        <option value="">{t.grade.placeholder}</option>
                        {grades.map((g) => (
                          <option key={g} value={g}>{g}</option>
                        ))}
                      </select>
                      {errors.grade && <p className="aoc-error">{errors.grade}</p>}
                      <p className="aoc-hint">{t.grade.allGrades}</p>
                    </>
                  )}
                </div>
              </section>

              {/* ── 4. Areas of concentration ─────────────────────────── */}
              <section className="aoc-section" aria-labelledby="aoc-topics-title">
                <div className="aoc-section-head">
                  <span className="aoc-section-index" aria-hidden>4</span>
                  <div>
                    <h2 id="aoc-topics-title" className="aoc-section-title">{t.topics.title}</h2>
                    <p className="aoc-section-hint">{t.topics.hint}</p>
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.7rem] font-semibold text-ink-soft">
                  <span className="inline-flex items-center gap-1.5" data-aoc-topic-count>
                    <FileText aria-hidden className="h-3.5 w-3.5" />
                    {aocFormat(
                      filledTopics.length === 1 ? t.topics.countOne : t.topics.countOther,
                      { count: filledTopics.length },
                    )}
                  </span>
                  <span>{t.topics.noLimit}</span>
                  <span>{t.topics.preserveWording}</span>
                </div>

                <div className="mt-4 grid gap-3">
                  {topics.length === 0 ? (
                    <div className="aoc-empty" data-aoc-empty="true">
                      <p className="aoc-empty-title">{t.topics.empty}</p>
                      <p className="aoc-empty-body">{t.topics.emptyHint}</p>
                    </div>
                  ) : (
                    topics.map((topic, index) => (
                      <div key={topic.key} className="aoc-topic" data-aoc-topic={index + 1}>
                        <div className="aoc-topic-head">
                          <span className="aoc-topic-number">
                            <span aria-hidden>{index + 1}</span>
                            {t.topics.topicNumber}
                          </span>
                          {canEdit && (
                            <div className="aoc-topic-tools">
                              <button
                                type="button"
                                className="aoc-icon-btn"
                                onClick={() => moveTopic(topic.key, -1)}
                                disabled={index === 0}
                                aria-label={`${t.topics.moveUp} — ${index + 1}`}
                                title={t.topics.moveUp}
                                data-aoc-move="up"
                              >
                                <ArrowUp aria-hidden className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                className="aoc-icon-btn"
                                onClick={() => moveTopic(topic.key, 1)}
                                disabled={index === topics.length - 1}
                                aria-label={`${t.topics.moveDown} — ${index + 1}`}
                                title={t.topics.moveDown}
                                data-aoc-move="down"
                              >
                                <ArrowDown aria-hidden className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                className="aoc-icon-btn"
                                data-danger="true"
                                onClick={() => removeTopic(topic.key)}
                                aria-label={`${t.topics.remove} — ${index + 1}`}
                                title={t.topics.remove}
                                data-aoc-remove="true"
                              >
                                <Trash2 aria-hidden className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="mt-2.5">
                          <label className="aoc-label" htmlFor={`aoc-topic-${index}`}>
                            {t.topics.titleLabel}
                          </label>
                          <input
                            id={`aoc-topic-${index}`}
                            className="aoc-input"
                            value={topic.title}
                            maxLength={300}
                            readOnly={!canEdit}
                            onChange={(e) => updateTopic(topic.key, { title: e.target.value })}
                            placeholder={t.topics.titlePlaceholder}
                            aria-invalid={errors.topics === t.validation.topicTooLong && topic.title.length > 300}
                          />
                        </div>

                        <div className="mt-2.5">
                          <label className="aoc-label" htmlFor={`aoc-topic-desc-${index}`}>
                            {t.topics.descriptionLabel}
                            <span className="aoc-optional">{t.topics.optional}</span>
                          </label>
                          <textarea
                            id={`aoc-topic-desc-${index}`}
                            className="aoc-textarea"
                            rows={2}
                            value={topic.description}
                            maxLength={1000}
                            readOnly={!canEdit}
                            onChange={(e) => updateTopic(topic.key, { description: e.target.value })}
                            placeholder={t.topics.descriptionPlaceholder}
                          />
                        </div>
                      </div>
                    ))
                  )}
                </div>

                {errors.atLeastOneTopic && <p className="aoc-error">{errors.atLeastOneTopic}</p>}
                {errors.topics && <p className="aoc-error">{errors.topics}</p>}

                {canEdit && (
                  <>
                    <button type="button" className="aoc-add mt-3" onClick={addTopic} data-aoc="add-topic">
                      <Plus aria-hidden className="h-4 w-4" />
                      {t.topics.addAnother}
                    </button>
                    <p className="aoc-hint">{t.topics.reorderHint}</p>
                  </>
                )}
              </section>

              {/* ── 5. General comment ────────────────────────────────── */}
              <section className="aoc-section" aria-labelledby="aoc-comment-title">
                <div className="aoc-section-head">
                  <span className="aoc-section-index" aria-hidden>5</span>
                  <div>
                    <h2 id="aoc-comment-title" className="aoc-section-title">
                      {t.comment.title}
                      <span className="aoc-optional">{t.topics.optional}</span>
                    </h2>
                    <p className="aoc-section-hint">{t.comment.hint}</p>
                  </div>
                </div>
                <div className="mt-4">
                  <label className="sr-only" htmlFor="aoc-general-comment">{t.comment.title}</label>
                  <textarea
                    id="aoc-general-comment"
                    className="aoc-textarea"
                    rows={4}
                    maxLength={2000}
                    value={comment}
                    readOnly={!canEdit}
                    onChange={(e) => {
                      setComment(e.target.value);
                      setDirty(true);
                    }}
                    placeholder={t.comment.placeholder}
                  />
                  <div className="mt-1 flex items-center justify-between">
                    {errors.comment ? <p className="aoc-error">{errors.comment}</p> : <span />}
                    <span className="text-[0.68rem] tabular-nums text-ink-soft">{comment.length} / 2000</span>
                  </div>
                </div>
              </section>

              {/* ── Actions ───────────────────────────────────────────── */}
              {canEdit && (
                <section className="aoc-section">
                  <div className="aoc-actions">
                    <button type="submit" className="aoc-btn aoc-btn-primary" disabled={saving !== null} data-aoc="submit">
                      {saving === "submit" ? (
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                      ) : (
                        <Send aria-hidden className="h-4 w-4" />
                      )}
                      {saving === "submit" ? t.actions.submitting : t.actions.submit}
                    </button>
                    <button
                      type="button"
                      className="aoc-btn aoc-btn-outline"
                      onClick={() => void persist("draft")}
                      disabled={saving !== null}
                      data-aoc="save-draft"
                    >
                      {saving === "draft" ? (
                        <Loader2 aria-hidden className="h-4 w-4 animate-spin" />
                      ) : (
                        <FileText aria-hidden className="h-4 w-4" />
                      )}
                      {saving === "draft" ? t.actions.savingDraft : t.actions.saveDraft}
                    </button>
                    {submittedAt && (
                      <span className="inline-flex items-center gap-1.5 text-[0.72rem] text-ink-soft">
                        <Clock3 aria-hidden className="h-3.5 w-3.5" />
                        {t.success.submittedOn}{" "}
                        {fmtDate(submittedAt)}
                      </span>
                    )}
                  </div>
                  {!identity.signedIn && (
                    <div className="aoc-banner mt-3" data-tone="info">
                      <Lock aria-hidden className="mt-0.5 h-4 w-4 shrink-0" />
                      <p>{t.validation.signInRequired}</p>
                    </div>
                  )}
                </section>
              )}

              {/* Dock: the two actions stay reachable while scrolling topics. */}
              {canEdit && (
                <div className="aoc-dock lg:hidden">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      className="aoc-btn aoc-btn-outline flex-1"
                      onClick={() => void persist("draft")}
                      disabled={saving !== null}
                      data-aoc="save-draft-dock"
                    >
                      {t.actions.saveDraft}
                    </button>
                    <button
                      type="button"
                      className="aoc-btn aoc-btn-primary flex-1"
                      onClick={() => void persist("submit")}
                      disabled={saving !== null}
                      data-aoc="submit-dock"
                    >
                      {saving === "submit" ? t.actions.submitting : t.actions.submit}
                    </button>
                  </div>
                </div>
              )}
            </form>
          </div>
        </article>

        {/* ══ Official institutional closing ══════════════════════════════ */}
        <footer className="aoc-signature mt-6 px-5 py-8 text-center sm:px-9 sm:py-10">
          <p className="aoc-signature-committee">{t.closing.committee}</p>
          <span className="aoc-signature-rule" aria-hidden />
          <p className="aoc-signature-line">{t.closing.competition}</p>
          <p className="aoc-signature-school">{t.closing.school}</p>
          <p className="aoc-signature-supervised">
            <ShieldCheck aria-hidden className="h-3 w-3" />
            {t.closing.supervisedBy}
          </p>
          <p className="aoc-signature-confidential">{t.closing.confidentiality}</p>
        </footer>
      </main>

      {/* ══ Success screen ════════════════════════════════════════════════ */}
      {showSuccess && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-evergreen-950/55 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-labelledby="aoc-success-title"
          data-aoc-success="true"
        >
          <div className="aoc-sheet w-full max-w-lg p-6 sm:p-8">
            <div className="aoc-success-mark" aria-hidden>
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <h2 id="aoc-success-title" className="mt-4 font-display text-xl font-semibold text-evergreen-950">
              {t.success.title}
            </h2>
            <p className="mt-2 text-[0.88rem] leading-6 text-ink-soft">{t.success.body}</p>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="text-[0.64rem] font-extrabold uppercase tracking-[0.13em] text-ink-soft">
                {t.success.reference}
              </span>
              <code className="aoc-reference">{submissionId ?? "—"}</code>
            </div>
            <div className="mt-5 rounded-lg bg-[#f7f9f5] p-4">
              <p className="text-[0.64rem] font-extrabold uppercase tracking-[0.13em] text-evergreen-900">
                {t.success.next}
              </p>
              <ol className="mt-2 grid gap-1.5 text-[0.82rem] leading-5 text-ink">
                {t.success.nextSteps.map((step, i) => (
                  <li key={i} className="flex gap-2">
                    <span className="font-display font-bold text-evergreen-700">{i + 1}.</span>
                    <span>{step}</span>
                  </li>
                ))}
              </ol>
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <button type="button" className="aoc-btn aoc-btn-primary" onClick={() => setShowSuccess(false)}>
                {t.success.editAgain}
              </button>
              <button type="button" className="aoc-btn aoc-btn-outline" onClick={() => setShowSuccess(false)}>
                {t.common.close}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
