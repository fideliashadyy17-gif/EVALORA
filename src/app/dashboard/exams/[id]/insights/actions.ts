"use server";

import { activeOrg, requireUser } from "@/lib/auth";
import { getCapabilities } from "@/lib/capabilities";
import { moduleEnabled } from "@/lib/modules";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { loadExamPedagogy } from "@/lib/pedagogyServer";
import { phraseRemediations } from "@/lib/pedagogyNarrative";

/**
 * Ask the configured model to re-word the remediation plans on this examination.
 *
 * Runs as an explicit user action, never during a page render: a teacher should
 * not wait on a provider to read their own findings, and a provider outage must
 * not look like an empty page. The findings are re-loaded and re-computed here
 * from the database, so the text can only ever re-word what the marks say — the
 * client cannot supply findings for the model to phrase.
 */
export async function phraseInsights(examId: string) {
  const ctx = await requireUser();
  const org = activeOrg(ctx);
  if (!org) return { ok: false as const, error: "No active organization." };

  const supabase = await createClient();
  const { entitlement } = await getCapabilities(supabase, ctx, org.id);
  if (!moduleEnabled(entitlement.modules, "org_reports")) {
    return { ok: false as const, error: "Reporting is not included in this organization's plan." };
  }

  const view = await loadExamPedagogy(createAdminClient(), ctx, org.id, examId);
  if (!view) return { ok: false as const, error: "You cannot analyse this examination." };
  if (!view.ai.available) {
    return { ok: false as const, error: view.ai.reason ?? "AI phrasing is not configured for this deployment." };
  }
  if (view.remediations.length === 0) {
    return { ok: false as const, error: "There is no finding to phrase." };
  }

  const result = await phraseRemediations(view.weaknesses, view.remediations);
  if (!result.available) {
    return { ok: false as const, error: result.reason ?? "The model did not reply." };
  }
  return { ok: true as const, suggestions: result.suggestions };
}
