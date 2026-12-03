"use client";

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { Badge } from "@/components/ui";
import { AOC_ADMIN_COPY, type AocAdminCopy } from "@/lib/competitions/aocAdminCopy";
import type { AocLang } from "@/lib/competitions/aocCopy";
import { languageCookie } from "@/lib/competitions/aocLang";

/**
 * Client-side shell of the organization Areas of Concentration console.
 *
 * Language is React state, not a route parameter. That is a deliberate design
 * decision, not an implementation detail: if switching language navigated or
 * refreshed, an administrator halfway through the create form would lose
 * everything they had typed. Because the dictionary lives in a context the whole
 * console subtree reads, EN ⇄ FR re-renders the labels and nothing else — no
 * request, no remount of the form, no reset of any field, and no write to the
 * competition settings.
 *
 * The choice is remembered in a cookie so the next page load starts in the same
 * language. The cookie is display preference only; it is never read by anything
 * that authorizes.
 *
 * `languageFromCookie` deliberately does NOT live here. This is a client
 * module, and a server component importing a plain function from it receives
 * `undefined` — see `@/lib/competitions/aocLang`, which is where the reader and
 * the cookie name now live.
 */

/**
 * The server actions a console page submits to.
 *
 * The organization console and the Super Admin console deliberately share the
 * same views, but not the same authorization boundary: the former passes the
 * organization actions (which derive the tenant from the session), the latter
 * passes the global actions (which require a Super Admin and derive the tenant
 * from the row being changed). Keeping the actions as a provider value means a
 * view can never accidentally post to the wrong console's endpoint.
 */
export interface AocConsoleActions {
  createRound: (formData: FormData) => void | Promise<void>;
  generateLinks: (formData: FormData) => void | Promise<void>;
  changeRoundStatus: (formData: FormData) => void | Promise<void>;
  updateScope: (formData: FormData) => void | Promise<void>;
  manageInvite: (formData: FormData) => void | Promise<void>;
  reviewSubmission: (formData: FormData) => void | Promise<void>;
}

interface AocAdminContext {
  lang: AocLang;
  t: AocAdminCopy;
  setLang: (next: AocLang) => void;
  /** Route root of the current console, e.g. `/dashboard/...` or `/admin/...`. */
  basePath: string;
  /** Where export links point for this console. */
  exportBase: string;
  /** Where the list-level back link leaves the module. */
  homeHref: string;
  actions: AocConsoleActions;
}

const Context = createContext<AocAdminContext | null>(null);

export function AocAdminProvider({
  initialLang,
  children,
  basePath,
  exportBase,
  homeHref,
  actions,
}: {
  initialLang: AocLang;
  children: ReactNode;
  basePath: string;
  exportBase: string;
  homeHref: string;
  actions: AocConsoleActions;
}) {
  const [lang, setLangState] = useState<AocLang>(initialLang);

  const setLang = useCallback((next: AocLang) => {
    setLangState(next);
    // The cookie string comes from the shared module so the server reader and
    // the client writer cannot disagree about its name or flags.
    document.cookie = languageCookie(next);
  }, []);

  const value = useMemo(
    () => ({ lang, t: AOC_ADMIN_COPY[lang], setLang, basePath, exportBase, homeHref, actions }),
    [lang, setLang, basePath, exportBase, homeHref, actions],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useAocAdmin(): AocAdminContext {
  const value = useContext(Context);
  if (!value) throw new Error("useAocAdmin must be used inside <AocAdminProvider>");
  return value;
}

export function LanguageSwitch() {
  const { lang, setLang, t } = useAocAdmin();
  return (
    <div
      role="group"
      aria-label={t.language.label}
      className="inline-flex items-center gap-0.5 rounded-full border border-evergreen-900/20 bg-paper p-0.5 text-xs font-medium"
    >
      {(["en", "fr"] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => setLang(code)}
          aria-pressed={lang === code}
          className={
            lang === code
              ? "rounded-full bg-evergreen-800 px-3 py-1 text-paper"
              : "rounded-full px-3 py-1 text-ink-soft hover:text-evergreen-900"
          }
        >
          {code.toUpperCase()}
        </button>
      ))}
    </div>
  );
}

/** Copy to clipboard, with a manual fallback when the API is blocked. */
export function CopyLinkButton({ url, label, copiedLabel }: { url: string; label: string; copiedLabel: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        } catch {
          // Denied permissions must still let the administrator copy by hand.
          const input = document.getElementById(`link-${url}`) as HTMLInputElement | null;
          input?.select();
        }
      }}
      className="rounded-lg border border-evergreen-900/25 px-2.5 py-1 text-xs font-medium text-evergreen-800 hover:bg-evergreen-50"
    >
      {copied ? copiedLabel : label}
    </button>
  );
}

export function CopyableLink({ url, label }: { url: string; label: string }) {
  return (
    <input
      id={`link-${url}`}
      readOnly
      value={url}
      aria-label={label}
      onFocus={(e) => e.currentTarget.select()}
      className="w-full min-w-0 rounded-lg border border-evergreen-900/20 bg-cream/60 px-2 py-1 font-mono text-[11px] text-ink-soft"
    />
  );
}

export function RoundStatusBadge({ status }: { status: string }) {
  const { t } = useAocAdmin();
  const tone = status === "open" ? "green" : status === "closed" ? "amber" : status === "archived" ? "gray" : "gold";
  return <Badge tone={tone}>{(t.status as Record<string, string>)[status] ?? status}</Badge>;
}
