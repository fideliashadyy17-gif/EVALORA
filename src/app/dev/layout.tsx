import { notFound } from "next/navigation";

/**
 * The authoring harness is a verification surface, not a product route.
 *
 * These four pages mount the real editor components with synthetic props so a
 * headless browser can drive them (see `scripts/verify-math-authoring-browser.mjs`).
 * They must never be reachable on the deployed site: they are unauthenticated
 * and they exist to be poked at. Rather than rely on nobody finding the URL,
 * the layout answers 404 unless the deployment explicitly opts in with
 * `EVALORA_DEV_HARNESS=1`, which is set only for the local verification run.
 *
 * The opt-in is read at request time on the server, so a preview deployment
 * cannot be scraped into exposing it even if the variable leaks into the build.
 */
export const dynamic = "force-dynamic";

export default function DevHarnessLayout({ children }: { children: React.ReactNode }) {
  if (process.env.EVALORA_DEV_HARNESS !== "1") notFound();
  return <>{children}</>;
}
