import type { Metadata } from "next";
import Link from "next/link";
import { getI18n } from "@/lib/i18n/server";
import { Logo } from "@/components/Logo";

export const metadata: Metadata = { title: "404 — EVALORA", robots: { index: false } };

/**
 * Root not-found page.
 *
 * Before this file, every unknown URL and all 52 `notFound()` call sites fell
 * through to Next's built-in page: plain white, English-only, and — the part
 * that actually stranded people — no links at all. A signed-in user who
 * mistyped a class id had no way back into the product except editing the URL.
 *
 * Deliberately anon-safe: it reads only the locale cookie, never the session,
 * so it renders identically for a visitor, a student and a super admin, and it
 * cannot leak that a given route exists behind auth.
 */
export default async function NotFound() {
  const { t } = await getI18n();
  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-evergreen-50 px-6 py-16 text-center">
      <Logo className="mb-10" />
      <p className="font-display text-6xl font-semibold text-evergreen-900 sm:text-7xl" aria-hidden="true">
        404
      </p>
      <h1 className="mt-4 font-display text-2xl font-semibold text-evergreen-950 sm:text-3xl">
        {t("errors.notFound")}
      </h1>
      <p className="mt-3 max-w-md text-sm leading-relaxed text-evergreen-800 sm:text-base">
        {t("errors.notFoundBody")}
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Link
          href="/"
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-evergreen-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-evergreen-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
        >
          {t("actions.goHome")}
        </Link>
        <Link
          href="/login"
          className="inline-flex min-h-11 items-center justify-center rounded-lg border border-evergreen-300 bg-white px-5 py-3 text-sm font-semibold text-evergreen-900 transition hover:bg-evergreen-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-evergreen-700"
        >
          {t("actions.signIn")}
        </Link>
      </div>
    </main>
  );
}
