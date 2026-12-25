"use client";

/**
 * One assistant turn: the teacher's instruction, the reply (with a browser
 * read-aloud control), the tool chips with their REAL outcomes and the
 * structured preview cards. The same card renders in the organization
 * workspace and in the SaaS console — one product identity.
 */

import { Badge, Button } from "@/components/ui";
import { AssistantMarkdown } from "./AssistantMarkdown";
import type { TurnAttachmentCard } from "@/lib/ai/conversation";
import type { AssistantTurnErrorKind } from "@/app/dashboard/ai/actions";
import type { AssistantTurn, AssistantTurnItem } from "./AssistantWorkspace";

/**
 * The chip on an error bubble, in the conversation's language. The card only
 * ever renders after the workspace's load effect (turns come from storage),
 * so `navigator` is present and no server/client text can disagree.
 */
const ERROR_KIND_LABELS: Record<AssistantTurnErrorKind, { fr: string; en: string }> = {
  unsupported: { fr: "Format non pris en charge", en: "Unsupported format" },
  corrupt: { fr: "Fichier illisible", en: "Unreadable file" },
  empty: { fr: "Fichier vide", en: "Empty file" },
  size: { fr: "Trop volumineux", en: "File too large" },
  extraction: { fr: "Extraction impossible", en: "Extraction failed" },
  provider: { fr: "Modèle indisponible", en: "Model unavailable" },
  operation: { fr: "Opération échouée", en: "Operation failed" },
  transmission: { fr: "Connexion interrompue", en: "Connection lost" },
};

function errorKindLabel(kind: AssistantTurnErrorKind): string {
  const french =
    typeof navigator !== "undefined" && (navigator.language || "").toLowerCase().startsWith("fr");
  return ERROR_KIND_LABELS[kind][french ? "fr" : "en"];
}

/**
 * One file the teacher sent, as a card under their message. Images show a
 * thumbnail; documents show the name, the server's extraction note and a
 * preview of what was actually read. `dataUri` (when the storage budget kept
 * it) makes the file reopenable after a reload — without it the card still
 * shows everything the assistant knows about the file, and only "Open" is
 * missing.
 */
function AttachmentCard({ card }: { card: TurnAttachmentCard }) {
  const openable = Boolean(card.dataUri);
  if (card.kind === "image") {
    return (
      <figure className="w-40 overflow-hidden rounded-lg border border-evergreen-200 bg-white shadow-sm">
        {card.dataUri ? (
          // eslint-disable-next-line @next/next/no-img-element -- a data URI: an <Image> optimizer round-trip would only add weight.
          <img
            src={card.dataUri}
            alt={card.name}
            className="h-24 w-full bg-evergreen-50 object-contain"
          />
        ) : (
          <div className="flex h-24 items-center justify-center bg-evergreen-50 text-[11px] text-evergreen-600">
            Image sent
          </div>
        )}
        <figcaption className="truncate border-t border-evergreen-100 px-2 py-1 text-[11px] text-evergreen-700">
          {card.name}
        </figcaption>
      </figure>
    );
  }
  return (
    <figure className="w-56 rounded-lg border border-evergreen-200 bg-white px-3 py-2 text-left shadow-sm">
      <div className="flex items-center gap-1.5">
        <span aria-hidden className="shrink-0 text-evergreen-700">
          <FileCardGlyph />
        </span>
        <span className="min-w-0 flex-1 truncate text-[12px] font-medium text-evergreen-950" title={card.name}>
          {card.name}
        </span>
      </div>
      <p className="mt-0.5 text-[10px] text-evergreen-700">
        {card.sizeLabel ?? ""}
        {card.sizeLabel && card.note ? " · " : ""}
        {card.note ?? ""}
      </p>
      {card.excerpt && (
        <p className="mt-1 line-clamp-2 rounded bg-evergreen-50 px-1.5 py-1 text-[11px] italic text-evergreen-800">
          “{card.excerpt}”
        </p>
      )}
      {openable && (
        <a
          href={card.dataUri}
          download={card.name}
          target="_blank"
          rel="noreferrer"
          className="mt-1 inline-block text-[11px] font-semibold text-evergreen-700 underline-offset-2 hover:underline"
        >
          Open
        </a>
      )}
    </figure>
  );
}

export function AssistantTurnCard({
  turn,
  index,
  speaking,
  onSpeak,
  onApprove,
  onRetry,
}: {
  turn: AssistantTurn;
  index: number;
  speaking: boolean;
  onSpeak: () => void;
  onApprove?: (approvalId: string) => void;
  onRetry?: () => void;
}) {
  return (
    <div className="space-y-3">
      {/* User instruction + the files it carried, as cards that outlive a reload */}
      <div className="flex flex-col items-end gap-1">
        <div className="max-w-[85%] rounded-2xl rounded-br-md bg-gradient-to-br from-emerald-700 to-emerald-900 px-4 py-3 text-[15px] leading-relaxed text-white shadow-sm">
          {turn.instruction}
        </div>
        {turn.attachments && turn.attachments.length > 0 && (
          <div className="flex max-w-[85%] flex-wrap justify-end gap-2">
            {turn.attachments.map((card, cardIndex) => (
              <AttachmentCard key={`${card.name}-${cardIndex}`} card={card} />
            ))}
          </div>
        )}
        {turn.pageContext && (
          <p className="mr-1 text-[11px] text-evergreen-700/70">
            Context: {turn.pageContext.class?.name ?? turn.pageContext.subject?.name ?? turn.pageContext.surface}
          </p>
        )}
      </div>

      {/* Error card (honest failure, nothing hidden) */}
      {turn.error ? (
        <div className="flex">
          <div className="max-w-[90%] rounded-2xl rounded-bl-md border border-rose-200 bg-rose-50 px-4 py-3 text-[15px] leading-relaxed text-rose-900">
            {turn.errorKind && (
              <div className="mb-1.5">
                <Badge tone="amber">{errorKindLabel(turn.errorKind)}</Badge>
              </div>
            )}
            {turn.error}
            {onRetry && (
              <div className="mt-2">
                <button
                  type="button"
                  onClick={onRetry}
                  className="rounded-full border border-rose-300 bg-white px-3 py-1 text-xs font-semibold text-rose-900 transition hover:bg-rose-100"
                >
                  Retry
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="flex gap-3">
          <div className="mt-1 hidden h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-600 to-emerald-900 text-sm font-bold text-white shadow sm:flex">
            E
          </div>
          <div className="min-w-0 flex-1 space-y-3">
            <div className="rounded-2xl rounded-bl-md border border-evergreen-900/10 bg-white/90 px-4 py-3 shadow-sm">
              <div className="flex items-start justify-between gap-2">
                <AssistantMarkdown
                  text={turn.reply}
                  className="min-w-0 flex-1 text-[15px] leading-relaxed text-evergreen-950"
                />
                {turn.reply && (
                  <button
                    type="button"
                    onClick={onSpeak}
                    title={speaking ? "Stop reading (browser voice)" : "Read aloud (browser voice)"}
                    aria-label={speaking ? "Stop reading aloud" : "Read this reply aloud"}
                    className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border transition ${
                      speaking
                        ? "border-emerald-600 bg-emerald-50 text-emerald-800"
                        : "border-evergreen-900/10 text-evergreen-700 hover:border-emerald-600/40 hover:text-emerald-800"
                    }`}
                  >
                    <SpeakerGlyph active={speaking} />
                  </button>
                )}
              </div>
            </div>

            {/* Tool chips with real outcomes */}
            {turn.executed.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {turn.executed.map((step, stepIndex) => (
                  <ToolChip key={`${step.tool}-${stepIndex}`} step={step} />
                ))}
              </div>
            )}

            {/* Structured previews */}
            {turn.executed.map((step, stepIndex) =>
              step.preview?.sections?.length ? (
                <div key={`preview-${stepIndex}`} className="overflow-hidden rounded-2xl border border-evergreen-900/10 bg-white/85 shadow-sm">
                  <div className="border-b border-evergreen-900/10 bg-emerald-50/70 px-4 py-2.5">
                    <p className="text-sm font-semibold text-evergreen-950">{step.preview.title || step.title}</p>
                  </div>
                  <div className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-2">
                    {step.preview.sections.map((section, si) => (
                      <div key={si} className="min-w-0">
                        <p className="mb-1.5 text-xs font-semibold uppercase tracking-[0.12em] text-emerald-800/70">{section.heading}</p>
                        {section.rows?.map((row, ri) => (
                          <div key={ri} className="flex justify-between gap-3 border-b border-evergreen-900/5 py-1 text-sm">
                            <span className="text-evergreen-800/75">{row.label}</span>
                            <span className="truncate text-right font-medium text-evergreen-950">{row.value}</span>
                          </div>
                        ))}
                        {section.bullets?.map((bullet, bi) => (
                          <p key={bi} className="text-sm leading-relaxed text-evergreen-900">
                            • {bullet}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              ) : null,
            )}

            {/* Warnings */}
            {turn.executed.some((s) => s.warnings?.length) && (
              <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-900">
                {turn.executed.flatMap((s) => s.warnings ?? []).map((w, wi) => (
                  <p key={wi}>{w}</p>
                ))}
              </div>
            )}

            {/* Links */}
            {turn.executed.some((s) => s.links?.length) && (
              <div className="flex flex-wrap gap-2">
                {turn.executed.flatMap((s) => s.links ?? []).map((link, li) => (
                  <a
                    key={li}
                    href={link.href}
                    className="inline-flex items-center gap-1 rounded-full border border-emerald-600/30 bg-emerald-50 px-3 py-1.5 text-sm font-medium text-emerald-900 transition hover:bg-emerald-100"
                  >
                    {link.label} →
                  </a>
                ))}
              </div>
            )}

            {/* Issued agent credential — shown once, with the real warning. */}
            {turn.issuedToken && (
              <div className="rounded-xl border border-gold-300 bg-gold-50 px-4 py-3 text-sm text-gold-900">
                <p className="font-semibold">Agent credential (shown once)</p>
                <code className="mt-1 block break-all rounded bg-white/70 px-2 py-1 font-mono text-xs">{turn.issuedToken}</code>
                <p className="mt-1 text-xs">Copy it now — it cannot be shown again.</p>
              </div>
            )}

            {/* Approval needed — the one real button: approve & execute. */}
            {turn.executed.map((step, stepIndex) =>
              step.code === "approval_required" && step.approvalId && onApprove ? (
                <div key={`approval-${stepIndex}`} className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4">
                  <p className="text-sm leading-relaxed text-amber-950">
                    Needs a human approval before it can run.{" "}
                    {step.detail ?? "Nothing has changed yet — an administrator can approve it in Agents & approvals."}
                  </p>
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <Button
                      variant="primary"
                      onClick={() => onApprove(step.approvalId!)}
                      disabled={speaking !== undefined && false}
                    >
                      Approve and run for real
                    </Button>
                    <span className="font-mono text-xs text-amber-800/70">{step.approvalId}</span>
                  </div>
                </div>
              ) : null,
            )}
          </div>
        </div>
      )}
      {index === 0 ? null : null}
    </div>
  );
}

function ToolChip({ step }: { step: AssistantTurnItem }) {
  const ok = step.ok;
  return (
    <span
      title={step.summary ?? step.detail ?? step.tool}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm ${
        ok
          ? "border-emerald-600/30 bg-emerald-50 text-emerald-900"
          : step.code === "not_executed"
            ? "border-stone-300 bg-stone-50 text-stone-700"
            : "border-rose-200 bg-rose-50 text-rose-800"
      }`}
    >
      <span>{ok ? "✓" : step.code === "not_executed" ? "○" : "✕"}</span>
      <span className="max-w-[14rem] truncate">{step.title}</span>
      {step.code === "approval_required" && <Badge tone="amber">approval</Badge>}
    </span>
  );
}

// An inline glyph, not the 📄 emoji: emoji fonts are missing on some Linux
// desktops and in headless browsers, where the card showed an empty box.
function FileCardGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M7 3h7l5 5v13H7z" />
      <path d="M14 3v5h5M9 13h6M9 17h6" />
    </svg>
  );
}

function SpeakerGlyph({ active }: { active?: boolean }) {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M4 9v6h4l5 4V5L8 9H4z" fill={active ? "currentColor" : "none"} />
      <path d="M16 9a4 4 0 0 1 0 6" className={active ? "animate-pulse" : ""} />
    </svg>
  );
}
