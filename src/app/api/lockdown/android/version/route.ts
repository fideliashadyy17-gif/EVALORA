import { NextResponse } from "next/server";
import { LOCKDOWN_POLICY } from "@/lib/lockdownPolicy";
import { androidReleaseInfo } from "@/lib/lockdownRelease";

/** Version endpoint used by the Android APK's built-in update check. */
export async function GET() {
  const release = await androidReleaseInfo();
  return NextResponse.json(
    {
      current_version: release.version,
      min_version: LOCKDOWN_POLICY.platforms.android.min_version,
      download_url: release.downloadUrl,
      apk_sha256: release.sha256,
      apk_published: release.published,
      distribution: LOCKDOWN_POLICY.platforms.android.distribution,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
