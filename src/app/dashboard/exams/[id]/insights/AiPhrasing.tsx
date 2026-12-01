"use client";

import { useState, useTransition } from "react";
import { Sparkles } from "lucide-react";
import { phraseInsights } from "./actions";

/**
 * Explicit, user-triggered AI phrasing.
 *
 * Two rules are visible in the markup rather than buried in a comment: the
 * button says what will happen ("Ask the model to re-word"), and every returned
 * sentence is labelled AI-written and shown underneath the computed plan it
 * re-words — never in place of it.
 */
export function AiPhrasing({ examId, planKeys }: { examId: string; planKeys: string[] }) {
  const [pending, startTransition] = useTransition();
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "error"; message: string }
    | { kind: "ready"; suggestions: { key: string; text: string }[] }
  >({ kind: "idle" });

  const run = () =>
    startTransition(async () => {
      const result = await phraseInsights(examId);
      if (!result.ok) {
        setState({ kind: "error", message: result.error });
        return;
      }
      // Only suggestions for plans actually on this page are rendered; anything
      // else a model returned is ignored rather than displayed.
      setState({ kind: "ready", suggestions: result.suggestions.filter((s) => planKeys.includes(s.key)) });
    });

  return (
    <div className="mt-3 space-y-2">
      <button
        type="button"
        onClick={run}
        disabled={pending}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-evergreen-900/20 px-4 text-sm font-medium text-evergreen-800 hover:bg-cream disabled:opacity-60"
      >
        <Sparkles className="h-4 w-4" aria-hidden />
        {pending ? "Asking the model…" : "Ask the model to re-word these plans"}
      </button>
      {state.kind === "error" && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
          {state.message} The plans above are unaffected — they are computed from the marks.
        </p>
      )}
      {state.kind === "ready" &&
        (state.suggestions.length === 0 ? (
          <p className="rounded-lg bg-cream px-3 py-2 text-xs text-ink-soft">
            The model returned no usable re-wording. The computed plans above stand.
          </p>
        ) : (
          <ul className="space-y-2">
            {state.suggestions.map((suggestion) => (
              <li key={suggestion.key} className="rounded-lg border border-amber-300/60 bg-amber-50/60 p-3">
                <p className="flex items-center gap-2 text-xs font-medium text-amber-900">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden /> AI phrasing — not a finding
                </p>
                <p className="mt-1 text-sm text-evergreen-950">{suggestion.text}</p>
              </li>
            ))}
          </ul>
        ))}
    </div>
  );
}
