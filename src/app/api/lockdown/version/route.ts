import { NextResponse } from "next/server";
import { windowsReleaseInfo } from "@/lib/lockdownRelease";

/** Version endpoint used by the Windows Secure Browser update check. */
export async function GET() {
  const release = await windowsReleaseInfo();
  return NextResponse.json(
    {
      current_version: release.version,
      download_url: release.downloadUrl,
      sha256: release.sha256,
      published: release.published,
    },
    { headers: { "Cache-Control": "public, max-age=300" } },
  );
}
