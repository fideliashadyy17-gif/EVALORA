import { NextResponse } from "next/server";
import { readPublicAsset } from "@/lib/runtimeAssets";

export async function GET() {
  try {
    // Served from public/downloads on Vercel (disk) and from the static assets binding on Workers.
    const launcher = await readPublicAsset("downloads/EVALORA-Lockdown-Launcher.ps1");
    if (launcher) {
      return new NextResponse(Buffer.from(launcher).toString("utf-8"), {
        status: 200,
        headers: {
          "Content-Type": "text/plain; charset=utf-8",
          "Cache-Control": "public, max-age=3600",
        },
      });
    }
  } catch (e) {
    console.error("Failed to read lockdown install script:", e);
  }

  // Fallback inline script
  const fallback = `$TargetDir = "$env:LOCALAPPDATA\\EVALORA-Lockdown"
if (-not (Test-Path $TargetDir)) { New-Item -ItemType Directory -Path $TargetDir -Force | Out-Null }
$LauncherPath = "$TargetDir\\evalora-launcher.cmd"
Set-Content -Path $LauncherPath -Value '@echo off\`nstart "" "https://evalora-edu.online/exam-access"' -Force
$RegPath = "HKCU:\\Software\\Classes\\evalora-lockdown"
New-Item -Path $RegPath -Force | Out-Null
Set-ItemProperty -Path $RegPath -Name "(Default)" -Value "URL:EVALORA Lockdown Protocol" -Force
Set-ItemProperty -Path $RegPath -Name "URL Protocol" -Value "" -Force
New-Item -Path "$RegPath\\shell\\open\\command" -Force | Out-Null
Set-ItemProperty -Path "$RegPath\\shell\\open\\command" -Name "(Default)" -Value "\`"$LauncherPath\`" \`"%1\`"" -Force
Write-Host "EVALORA Secure Browser registered successfully!" -ForegroundColor Green`;

  return new NextResponse(fallback, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
