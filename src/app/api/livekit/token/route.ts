import { activeOrg, getSessionContext } from "@/lib/auth";
import { canOperate } from "@/lib/operationalAccess";
import { getEntitlement, getEntitlementFor } from "@/lib/entitlements";
import { moduleEnabled } from "@/lib/modules";
import { isFeatureEnabled } from "@/lib/platform";
import { loadAttemptContext } from "@/lib/exam";
import { authoritativeAttemptDeadline } from "@/lib/examSecurity";
import { ensureProctoringRoom, recordRoomEvents } from "@/lib/proctoring";
import { createAdminClient, createClient } from "@/lib/supabase/server";
import { AccessToken } from "livekit-server-sdk";
import { NextResponse } from "next/server";
import { z } from "zod";
import { uuidSchema } from "@/lib/ids";

const Body = z.object({
  exam_id: uuidSchema,
  // Candidate flow:
  attempt_id: uuidSchema.optional(),
  token: uuidSchema.optional(),
  // Supervisor flow uses the authenticated session instead.
  role: z.enum(["candidate", "supervisor"]),
});

/**
 * Server-generated LiveKit access tokens. The API secret never leaves
 * the server. Candidates may publish camera/mic/screen to THEIR exam
 * room only, while their attempt is in progress. Supervisors (org
 * members with proctor roles) may subscribe but not publish.
 */
export async function POST(request: Request) {
  const apiKey = (process.env.LIVEKIT_API_KEY ?? "").trim();
  const apiSecret = (process.env.LIVEKIT_API_SECRET ?? "").trim();
  const rawServerUrl = (process.env.NEXT_PUBLIC_LIVEKIT_URL ?? "").trim().replace(/\/+$/, "");
  if (!apiKey || !apiSecret || !rawServerUrl)
    return NextResponse.json({ error: "Video proctoring is not configured on this deployment." }, { status: 503 });
  let serverUrl: string;
  try {
    const parsedUrl = new URL(rawServerUrl);
    if (!["wss:", "ws:", "https:", "http:"].includes(parsedUrl.protocol) || !parsedUrl.host) {
      return NextResponse.json({ error: "LiveKit server URL configuration is invalid." }, { status: 503 });
    }
    const wsProtocol = parsedUrl.protocol === "wss:" || parsedUrl.protocol === "https:" ? "wss:" : "ws:";
    const pathPart = parsedUrl.pathname === "/" ? "" : parsedUrl.pathname.replace(/\/+$/, "");
    serverUrl = `${wsProtocol}//${parsedUrl.host}${pathPart}`;
  } catch {
    return NextResponse.json({ error: "LiveKit server URL configuration is invalid." }, { status: 503 });
  }

  const sessionCtx = await getSessionContext();
  // getSessionContext alone does not enforce active profile status. A
  // suspended account must not obtain supervisory access or owner bypass.
  if (sessionCtx && sessionCtx.profile.status !== "active")
    return NextResponse.json({ error: "This account is not active." }, { status: 403 });
  // Only a verified active Super Admin may bypass a platform toggle.
  if (!(await isFeatureEnabled("proctoring", { ownerBypass: sessionCtx?.profile.platform_role === "super_admin" })))
    return NextResponse.json({ error: "Video proctoring is temporarily disabled platform-wide by the administrator." }, { status: 503 });

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const { exam_id, attempt_id, token, role } = parsed.data;

  const admin = createAdminClient();
  const { data: exam } = await admin.from("exams").select("*").eq("id", exam_id).maybeSingle();
  if (!exam) return NextResponse.json({ error: "Examination not found." }, { status: 404 });
  if (!Boolean((exam.settings as Record<string, unknown>)?.proctoring))
    return NextResponse.json({ error: "Proctoring is not enabled for this examination." }, { status: 403 });

  const roomName = `exam-${exam.id}`;
  let identity: string;
  let name: string;
  let canPublish: boolean;
  let tokenTtl = 6 * 60 * 60;

  if (role === "candidate") {
    if (!attempt_id || !token) return NextResponse.json({ error: "Missing candidate credentials." }, { status: 400 });
    const ctx = await loadAttemptContext(admin, attempt_id, token);
    if (!ctx || ctx.attempt.exam_id !== exam.id || !ctx.candidate || ctx.candidate.exam_id !== exam.id || ctx.attempt.candidate_id !== ctx.candidate.id)
      return NextResponse.json({ error: "Not authorized for this room." }, { status: 403 });
    if (ctx.attempt.status !== "in_progress")
      return NextResponse.json({ error: "Your attempt is not in progress." }, { status: 403 });
    // Pause-aware: a paused attempt's proctoring grant must not be cut short
    // by the frozen time — its real deadline carries the open pause.
    const deadline = authoritativeAttemptDeadline(exam, ctx.attempt, Date.now()).getTime();
    const secondsRemaining = Math.floor((deadline - Date.now()) / 1000);
    if (!Number.isFinite(secondsRemaining) || secondsRemaining <= 0)
      return NextResponse.json({ error: "This examination has expired." }, { status: 403 });
    // Shorten new candidate grants to the server-authoritative deadline.
    // TTL stays capped at the attempt deadline; in addition, closing the
    // attempt actively revokes already-issued grants (see livekitRevocation.ts:
    // publish stripped + disconnect + revokeTokenTs invalidation).
    tokenTtl = Math.min(tokenTtl, secondsRemaining);
    identity = `candidate-${ctx.candidate.id}`;
    name = ctx.candidate.full_name;
    canPublish = true;

    // Organization settings are tenant-editable and cannot grant commercial
    // privileges. The nominated platform workspace is stored in a setting
    // writable only by the platform Super Admin (migration 0028).
    const { data: platformSetting, error: settingError } = await admin
      .from("platform_settings").select("value").eq("key", "proctoring_owner_workspace").maybeSingle();
    const trustedValue = platformSetting?.value as { organization_id?: unknown } | null;
    const platformOwned = !settingError && trustedValue?.organization_id === exam.organization_id;
    const ownerBypass = platformOwned || sessionCtx?.profile.platform_role === "super_admin";
    const ent = await getEntitlement(admin, exam.organization_id, { ownerBypass });
    const proctoringEntitled =
      ownerBypass ||
      (moduleEnabled(ent.modules, "proctoring") &&
        (Boolean(ent.limits.proctoring) || ent.moduleOverrides?.proctoring === true));
    if (!proctoringEntitled)
      return NextResponse.json({ error: "The organization's plan does not include proctoring." }, { status: 403 });
  } else {
    const ctx = sessionCtx;
    if (!ctx) return NextResponse.json({ error: "Sign in required." }, { status: 401 });
    const org = activeOrg(ctx);
    if (!org || org.id !== exam.organization_id || !(await canOperate(ctx, exam.organization_id, "proctoring.manage", "proctoring")))
      return NextResponse.json({ error: "Not authorized to supervise this examination." }, { status: 403 });
    identity = `supervisor-${ctx.user.id}`;
    name = ctx.profile.full_name || ctx.profile.email;
    canPublish = false;

    const supabase = await createClient();
    const ent = await getEntitlementFor(supabase, ctx, exam.organization_id);
    const isOwner = ctx.profile.status === "active" && ctx.profile.platform_role === "super_admin";
    const proctoringEntitled =
      isOwner ||
      (moduleEnabled(ent.modules, "proctoring") &&
        (Boolean(ent.limits.proctoring) || ent.moduleOverrides?.proctoring === true));
    if (!proctoringEntitled)
      return NextResponse.json({ error: "The organization's plan does not include proctoring." }, { status: 403 });
  }

  // Persist the supervision room and the join event. The room row is the
  // anchor for join/leave evidence and for the retention lifecycle; recording
  // it here means every media grant is attributable even if the supervisor's
  // browser never loads the grid.
  const room = await ensureProctoringRoom(admin, exam, sessionCtx?.user.id ?? null);
  if (room) {
    await recordRoomEvents(admin, [
      {
        room_id: room.id,
        organization_id: exam.organization_id,
        exam_id: exam.id,
        participant_identity: identity,
        event: "joined",
        detail: { role, can_publish: canPublish, ttl_seconds: tokenTtl },
      },
    ]);
  }

  const at = new AccessToken(apiKey, apiSecret, { identity, name, ttl: tokenTtl });
  at.addGrant({
    roomJoin: true,
    roomCreate: true,
    room: roomName,
    canPublish,
    // Candidates explicitly receive camera, microphone, screen-share and
    // screen-share-audio publish permissions (LiveKit TrackSource 1..4).
    ...(canPublish ? { canPublishSources: [1, 2, 3, 4] } : {}),
    // Candidates must not be able to subscribe to other candidates' feeds.
    canSubscribe: role === "supervisor",
    canPublishData: false,
  });
  const jwt = await at.toJwt();

  return NextResponse.json({ token: jwt, serverUrl, roomName, identity, canPublish });
}
