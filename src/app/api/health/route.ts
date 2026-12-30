import { egressEnvStatus } from "@/lib/liveClass";
import { verifyLiveKitIntegration, type LiveKitVerificationReport } from "@/lib/livekit";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

const PROBE_CACHE_TTL_MS = 15_000;
let cachedLiveKitProbe: { at: number; report: LiveKitVerificationReport } | null = null;

// Which build is actually serving this request. Without it, a green deployment
// is not evidence that a domain serves that commit: checking a domain from the
// outside can tell you it is healthy and nothing about what it is running.
// Vercel injects these at build time; locally they are absent and we say so
// rather than inventing a value.
// Cloudflare Workers builds set EVALORA_BUILD_COMMIT / EVALORA_BUILD_REF / EVALORA_DEPLOY_ENV
// and EVALORA_HOSTING=cloudflare in wrangler.jsonc, so the answer says which host served it.
const BUILD_COMMIT = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.EVALORA_BUILD_COMMIT ?? null;
const BUILD = {
  commit: BUILD_COMMIT?.slice(0, 12) ?? null,
  ref: process.env.VERCEL_GIT_COMMIT_REF ?? process.env.EVALORA_BUILD_REF ?? null,
  env: process.env.VERCEL_ENV ?? process.env.EVALORA_DEPLOY_ENV ?? null,
  host: process.env.EVALORA_HOSTING ?? null,
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const probeLiveKit = url.searchParams.get("probe") === "livekit";

  if (!probeLiveKit) {
    return NextResponse.json(
      {
        ok: true,
        status: "healthy",
        timestamp: new Date().toISOString(),
        build: BUILD,
      },
      {
        status: 200,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  }

  // Strictly read-only, non-mutating LiveKit Cloud verification (zero secrets,
  // zero JWTs returned) with a 15-second cooldown to prevent outbound probe abuse.
  const now = Date.now();
  let report: LiveKitVerificationReport;
  if (cachedLiveKitProbe && now - cachedLiveKitProbe.at < PROBE_CACHE_TTL_MS) {
    report = cachedLiveKitProbe.report;
  } else {
    report = await verifyLiveKitIntegration({ testRoomLifecycle: false });
    cachedLiveKitProbe = { at: now, report };
  }

  return NextResponse.json(
    {
      ok: true,
      status: "healthy",
      timestamp: new Date().toISOString(),
      build: BUILD,
      livekit: {
        ok: report.ok,
        configured: report.env.configured,
        present: report.env.present,
        missing: report.env.missing,
        urlValid: report.env.urlValid,
        host: report.env.host,
        checkedAt: report.checkedAt,
        latencyMs: report.latencyMs,
        checks: {
          env: report.checks.env,
          tokenSigning: report.checks.tokenSigning,
          cloudApiAuth: report.checks.cloudApiAuth,
          candidateSignal: report.checks.candidateSignal,
          supervisorSignal: report.checks.supervisorSignal,
        },
        supabaseProctoringIndependent: true,
      },
      // Recording infrastructure contract: names of missing variables only —
      // never values. `configured: true` means the Egress/S3 environment is
      // present, NOT that a recording has succeeded (see live_class_recordings).
      liveClassRecording: (() => {
        const egress = egressEnvStatus();
        return {
          configured: egress.configured,
          mode: egress.mode,
          missing: egress.missing,
          setup: egress.setup,
        };
      })(),
    },
    {
      status: 200,
      headers: { "Cache-Control": "no-store, max-age=0" },
    },
  );
}
