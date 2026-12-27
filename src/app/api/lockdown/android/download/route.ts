import { NextResponse } from "next/server";
import { LOCKDOWN_POLICY } from "@/lib/lockdownPolicy";
import { androidReleaseInfo } from "@/lib/lockdownRelease";

/**
 * Official EVALORA-only APK distribution endpoint.
 * The APK is signed in GitHub Actions and published with its SHA-256 sidecar.
 * Never hosted on the Play Store.
 */
export async function GET() {
  const release = await androidReleaseInfo();
  if (!release.published) {
    return NextResponse.json(
      { error: "The Android Lockdown APK has not been published yet. Ask your school administrator." },
      { status: 404, headers: { "Cache-Control": "no-store" } },
    );
  }
  try {
    const upstream = await fetch(release.downloadUrl, {
      headers: { "User-Agent": "EVALORA-Lockdown-Download" },
      cache: "no-store",
      signal: AbortSignal.timeout(30000),
    });
    if (!upstream.ok || !upstream.body) {
      return NextResponse.json({ error: "APK release is temporarily unavailable." }, { status: 502 });
    }
    return new NextResponse(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": "application/vnd.android.package-archive",
        "Content-Disposition": `attachment; filename="${release.assetName}"`,
        "X-EVALORA-APK-SHA256": release.sha256 ?? "",
        "X-EVALORA-LOCKDOWN-VERSION": release.version,
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch {
    return NextResponse.json({ error: "APK release is temporarily unavailable." }, { status: 502 });
  }
}
