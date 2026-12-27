import { NextResponse } from "next/server";
import { activeOrg, getSessionContext } from "@/lib/auth";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { browseQuestionBank } from "@/lib/questionBankBrowse";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const ctx = await getSessionContext();
  if (!ctx || ctx.profile.status !== "active") {
    return NextResponse.json({ error: "Sign in to browse the question bank." }, { status: 401 });
  }
  const url = new URL(request.url);
  const scopeParam = url.searchParams.get("scope");
  const requestedOrg = url.searchParams.get("org") || url.searchParams.get("organization_id");
  let scope: "org" | "platform" = "org";
  let organizationId: string | null = null;
  let organizationFilter: string | null = null;
  let supabase: Awaited<ReturnType<typeof createClient>>;

  if (scopeParam === "platform") {
    if (ctx.profile.platform_role !== "super_admin") {
      return NextResponse.json({ error: "Super admin access required." }, { status: 403 });
    }
    scope = "platform";
    organizationFilter = requestedOrg;
    supabase = createAdminClient() as unknown as Awaited<ReturnType<typeof createClient>>;
  } else {
    const org = activeOrg(ctx);
    if (!org) return NextResponse.json({ error: "No active organization." }, { status: 403 });
    organizationId = org.id;
    supabase = await createClient();
  }

  const includeIds = (url.searchParams.get("include_ids") ?? "")
    .split(",").map((s) => s.trim()).filter(Boolean).slice(0, 200);

  try {
    const result = await browseQuestionBank(supabase, {
      scope,
      organizationId,
      organizationFilter,
      subjectId: url.searchParams.get("subject"),
      classId: url.searchParams.get("class"),
      chapter: url.searchParams.get("chapter"),
      type: url.searchParams.get("type"),
      difficulty: url.searchParams.get("difficulty"),
      language: url.searchParams.get("language"),
      status: url.searchParams.get("status"),
      q: url.searchParams.get("q"),
      page: Number.parseInt(url.searchParams.get("page") ?? "1", 10) || 1,
      pageSize: Number.parseInt(url.searchParams.get("pageSize") ?? "20", 10) || 20,
      includeIds,
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not load the question bank." },
      { status: 500 },
    );
  }
}
