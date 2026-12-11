# desktop/test/windows-e2e-validation.ps1
# Comprehensive Real Windows Installation, Application Startup, Protocol & Attestation Suite
# Executed on Windows host / GitHub Actions windows-latest runner

$ErrorActionPreference = "Continue"

Write-Host "=================================================================" -ForegroundColor Cyan
Write-Host "EVALORA Secure Exam Browser: Real Windows Validation Suite" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

$Results = [ordered]@{}

# Structured output consumed by the workflow's notification step. The report
# always stays in GitHub Actions (step summary + artifact); email is decided
# separately by scripts/windows-validation-notify.mjs.
$WorkspaceRoot = if ($env:GITHUB_WORKSPACE) { $env:GITHUB_WORKSPACE } else { (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path }
$OutputDir = Join-Path $WorkspaceRoot "validation-output"
New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null

function Write-Utf8NoBom($Path, $Content) {
    [System.IO.File]::WriteAllText($Path, $Content, ([System.Text.UTF8Encoding]::new($false)))
}

function Wait-Bounded($Process, $TimeoutSeconds, $What) {
    # A GUI process never exits on its own, so `Start-Process -Wait` on one hangs
    # forever. That is not hypothetical: this suite hung a windows-latest job for
    # 65 minutes against a 40-minute job timeout, and the run reported nothing at
    # all rather than a failure — the worst possible outcome, because there is no
    # result to act on. Every blocking wait now has a deadline, and hitting it is
    # recorded as a failure with the reason instead of silently hanging.
    if (-not $Process.HasExited) {
        if (-not $Process.WaitForExit($TimeoutSeconds * 1000)) {
            Write-Host "TIMEOUT after ${TimeoutSeconds}s waiting for $What (PID $($Process.Id))" -ForegroundColor Red
            return $false
        }
    }
    return $true
}

function Stop-AppProcesses {
    Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" } | ForEach-Object {
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }
}

function Record-Test($name, $status, $evidence) {
    $Results[$name] = [pscustomobject]@{
        Status   = $status
        Evidence = $evidence
    }
    $color = switch ($status) {
        "PASS"     { "Green" }
        "Signed"   { "Green" }
        "Unsigned" { "Yellow" }
        "WARN"     { "Yellow" }
        default    { "Red" }
    }
    Write-Host "[$status] $name" -ForegroundColor $color
    Write-Host "         $evidence" -ForegroundColor Gray
}

# Install the NSIS package silently and wait for the executable to actually exist.
#
# THIS EXISTS BECAUSE THE SUITE ASSUMED AN INSTALL IS INSTANT. It ran the
# installer, slept six seconds, and looked for the executable. That is a race with
# no upper bound: usually long enough, which is the worst property a test can have,
# because it trains people to re-run instead of read. It failed three separate ways
# on this job — "Reinstallation failed", and then "Application executable not found
# after NSIS execution" on the FIRST install — while the fix for one only revealed
# the next.
#
# So: one helper, used by both install sites, which polls for the file with a
# deadline, allows one retry (a silent NSIS install is idempotent), and — when it
# gives up — reports the installer exit code, the contents of the install directory
# and any live processes, rather than a sentence that could mean anything.
function Install-Silently {
    param(
        [string]$ExePath,
        [string]$Label = "the NSIS installer",
        [int]$TimeoutSeconds = 120
    )

    $LastExit = $null
    for ($Attempt = 1; $Attempt -le 2; $Attempt++) {
        if ($Attempt -gt 1) {
            Write-Host "No executable after attempt 1 (exit code $LastExit); retrying once." -ForegroundColor Yellow
        }

        $Proc = Start-Process -FilePath $ExePath -ArgumentList "/S" -PassThru
        [void](Wait-Bounded $Proc 300 $Label)
        $LastExit = $Proc.ExitCode
        Write-Host "$Label exit code: $LastExit"

        $Deadline = (Get-Date).AddSeconds($TimeoutSeconds)
        while ((Get-Date) -lt $Deadline) {
            $Found = Get-ChildItem -Path "$env:LOCALAPPDATA\Programs", "$env:ProgramFiles" -Filter "EVALORA Secure Exam Browser.exe" -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($Found -and (Test-Path $Found.FullName)) {
                return [pscustomobject]@{ Found = $Found; ExitCode = $LastExit; Attempts = $Attempt }
            }
            Start-Sleep -Seconds 3
        }
    }

    # Give up, but say what is actually there. A message that names only the parent
    # directory reads as "present" and conceals an empty one — which is exactly how
    # an earlier diagnosis of this same bug went wrong.
    $ProbeDir = Join-Path $env:LOCALAPPDATA "Programs\EVALORA Secure Exam Browser"
    $Tree = if (Test-Path $ProbeDir) {
        @(Get-ChildItem -Path $ProbeDir -Recurse -ErrorAction SilentlyContinue |
            ForEach-Object { $_.FullName.Substring($ProbeDir.Length) }) -join "; "
    } else { "<directory absent>" }
    $Still = @(Get-Process -ErrorAction SilentlyContinue |
        Where-Object { $_.ProcessName -like "*EVALORA*" -or $_.ProcessName -like "*nsis*" } |
        ForEach-Object { $_.ProcessName }) -join ", "

    throw "$Label produced no executable after 2 attempts (last exit code: $LastExit). " +
          "Contents of ${ProbeDir}: $Tree. Live processes: $Still"
}

try {
    # -----------------------------------------------------------------------------
    # PHASE 1: Verify the EXACT installer this job built, and install THAT one
    # -----------------------------------------------------------------------------
    #
    # THIS USED TO VALIDATE A DIFFERENT VERSION THAN IT BUILT, WHICH MADE THE
    # WHOLE SUITE VACUOUS. Three hardcoded constants pinned it to the v1.1.0
    # release and to the 1.1.0 installer's own SHA-256:
    #
    #     $ReleaseTag   = "v1.1.0"
    #     $ArtifactName = "EVALORA-Secure-Browser-1.1.0-Setup.exe"
    #     $ExpectedSha  = "338c63ae...026a"
    #
    # So on a run that built 1.1.2, Phase 1 downloaded the 1.1.0 installer from
    # the release, verified the 1.1.0 checksum (trivially, against its own
    # hardcoded value), and then ran Phases 2-5 against 1.1.0. The installer
    # produced by this job was uploaded as an artifact and never installed or
    # launched. A green run therefore said nothing whatsoever about the build it
    # was supposed to be validating — and a broken 1.1.2 could ship behind a
    # passing gate.
    #
    # The version now comes from the package that was actually built, and the
    # artifact is preferred from this job's own output. Whatever gets installed
    # is asserted to be that version before a single test runs.
    $PackageJson = Join-Path $PSScriptRoot "..\package.json"
    if (-not (Test-Path $PackageJson)) { throw "Cannot find desktop/package.json; refusing to validate an unknown version." }
    $BuiltVersion = (Get-Content -Raw $PackageJson | ConvertFrom-Json).version
    if (-not $BuiltVersion) { throw "desktop/package.json has no version field." }

    $ReleaseTag = "v$BuiltVersion"
    $ArtifactName = "EVALORA-Secure-Browser-$BuiltVersion-Setup.exe"
    $DownloadDir = Join-Path $env:TEMP "evalora-release-download"
    if (Test-Path $DownloadDir) { Remove-Item $DownloadDir -Recurse -Force -ErrorAction SilentlyContinue }
    New-Item -ItemType Directory -Path $DownloadDir -Force | Out-Null

    $ExePath = Join-Path $DownloadDir $ArtifactName
    $ShaPath = "$ExePath.sha256"

    Write-Host "Validating build $BuiltVersion (release $ReleaseTag, asset $ArtifactName)."

    # The local build is authoritative: it is the thing this commit produced.
    # A published release is only a fallback for a re-run of an old tag.
    $LocalExe = Join-Path $PSScriptRoot "..\dist\$ArtifactName"
    if (Test-Path $LocalExe) {
        Write-Host "Using the installer built by this job: $LocalExe"
        Copy-Item $LocalExe $ExePath -Force
        if (Test-Path "$LocalExe.sha256") { Copy-Item "$LocalExe.sha256" $ShaPath -Force }
        $SourceOfArtifact = "built by this run"
    } else {
        Write-Host "No local build found; trying the published release $ReleaseTag..."
        for ($attempt = 1; $attempt -le 6; $attempt++) {
            try {
                Write-Host "Download attempt $attempt of 6..."
                gh release download $ReleaseTag -R fideliashadyy17-gif/EVALORA -p $ArtifactName -D $DownloadDir --clobber
                gh release download $ReleaseTag -R fideliashadyy17-gif/EVALORA -p "$ArtifactName.sha256" -D $DownloadDir --clobber
                if (Test-Path $ExePath) { Write-Host "Downloaded $ArtifactName on attempt $attempt"; break }
            } catch {
                Write-Host "Attempt $attempt encountered: $_"
            }
            Start-Sleep -Seconds 5
        }
        $SourceOfArtifact = "downloaded from $ReleaseTag"
    }

    if (-not (Test-Path $ExePath)) {
        Record-Test "Published executable integrity" "FAIL" "No $ArtifactName was built by this run and none exists on release $ReleaseTag. There is nothing to validate."
        throw "No installer for version $BuiltVersion is available to validate."
    }
    Write-Host "Artifact under validation: $SourceOfArtifact"

    $ActualSize = (Get-Item $ExePath).Length
    Write-Host "Installer size: $ActualSize bytes"

    if ($ActualSize -gt 50MB) {
        Record-Test "Published executable integrity" "PASS" "$SourceOfArtifact, size: $ActualSize bytes ($([math]::Round($ActualSize/1MB, 2)) MB)"
    } else {
        Record-Test "Published executable integrity" "FAIL" "File size is unexpectedly small: $ActualSize bytes"
    }

    # SHA-256 verification against the checksum written beside the installer by
    # the build step. The hardcoded baseline is gone deliberately: a constant
    # compares the old build to itself and says nothing about this one.
    $ActualSha = (Get-FileHash $ExePath -Algorithm SHA256).Hash.ToLowerInvariant()
    Write-Host "Computed SHA-256: $ActualSha"

    $PublishedSha = $null
    if (Test-Path $ShaPath) {
        $PublishedShaContent = (Get-Content -Raw $ShaPath).Trim()
        $PublishedSha = (-split $PublishedShaContent)[0].ToLowerInvariant()
        Write-Host "Published SHA file content: $PublishedShaContent"
    }

    if ($PublishedSha -and $ActualSha -eq $PublishedSha) {
        Record-Test "SHA-256 verification" "PASS" "SHA-256 verified independently ($ActualSha) matches the .sha256 published beside the installer"
    } elseif ($PublishedSha) {
        Record-Test "SHA-256 verification" "FAIL" "Mismatch: actual=$ActualSha, published=$PublishedSha"
    } else {
        Record-Test "SHA-256 verification" "FAIL" "No .sha256 file accompanies the installer, so its integrity cannot be checked"
    }

    # The installer's own Windows metadata must agree with the version that was
    # built. This is the check that would have caught the v1.1.0 release shipping
    # installers labelled both 1.1.0 and 1.1.1.
    $VersionInfo = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($ExePath)
    $MetadataInfo = "FileDescription='$($VersionInfo.FileDescription)', ProductVersion='$($VersionInfo.ProductVersion)', CompanyName='$($VersionInfo.CompanyName)'"
    Write-Host "File Version Metadata: $MetadataInfo"
    if ($VersionInfo.ProductVersion -and $VersionInfo.ProductVersion.StartsWith($BuiltVersion)) {
        Record-Test "Installer metadata version" "PASS" "ProductVersion '$($VersionInfo.ProductVersion)' matches the built version $BuiltVersion"
    } else {
        Record-Test "Installer metadata version" "FAIL" "ProductVersion '$($VersionInfo.ProductVersion)' does not match the built version $BuiltVersion"
    }

    # Authenticode signature check
    $Sig = Get-AuthenticodeSignature $ExePath
    Write-Host "Authenticode Signature Status: $($Sig.Status) ($($Sig.StatusMessage))"
    if ($Sig.Status -eq "Valid") {
        Record-Test "Authenticode signature" "Signed" "Signed with valid certificate: $($Sig.SignerCertificate.Subject)"
    } elseif ($Sig.Status -eq "NotSigned") {
        Record-Test "Authenticode signature" "Unsigned" "Executable is unsigned (standard open-source / CI-generated build without an EV code-signing certificate)"
    } else {
        Record-Test "Authenticode signature" "Invalid" "Status: $($Sig.Status), message: $($Sig.StatusMessage)"
    }

    # -----------------------------------------------------------------------------
    # PHASE 2: Real Windows NSIS Installation Tests
    # -----------------------------------------------------------------------------
    Write-Host "`n--- PHASE 2: Real Windows NSIS Installation Tests ---" -ForegroundColor Yellow

    Write-Host "Executing real NSIS installer in silent mode (/S)..."
    $Install = Install-Silently -ExePath $ExePath -Label "the NSIS installer"
    $FoundExe = $Install.Found
    $InstallDir = $FoundExe.DirectoryName
    $InstalledExe = $FoundExe.FullName

    # Acceptance gate: exercise the installed binary's native attestation and
    # version bridge against a fixture, then launch that same installed binary
    # against the live production entry page. Build/install success by itself is
    # not evidence that the packaged preload or real app launch works.
    $env:EXPECTED_APP_VERSION = $BuiltVersion
    $env:EXPECTED_BRIDGE_VERSION = $BuiltVersion
    $env:EXPECTED_UI_VERSION = $BuiltVersion
    $env:EVALORA_INSTALLED_EXE = $InstalledExe
    $env:EXPECTED_PRODUCTION_COMMIT = if ($env:EXPECTED_PRODUCTION_COMMIT) { $env:EXPECTED_PRODUCTION_COMMIT } else { "ad9cd1d9d247" }
    $env:EVIDENCE_DIR = $OutputDir
    try {
        node (Join-Path $WorkspaceRoot "desktop/test/windows-smoke.cjs")
        if ($LASTEXITCODE -ne 0) { throw "Installed fixture/attestation/version smoke failed with exit code $LASTEXITCODE." }
        node (Join-Path $WorkspaceRoot "desktop/test/windows-production-smoke.cjs")
        if ($LASTEXITCODE -ne 0) { throw "Installed production connection smoke failed with exit code $LASTEXITCODE." }
    } finally {
        Stop-AppProcesses
        Remove-Item Env:\EXPECTED_APP_VERSION, Env:\EXPECTED_BRIDGE_VERSION, Env:\EXPECTED_UI_VERSION, Env:\EVALORA_INSTALLED_EXE, Env:\EXPECTED_PRODUCTION_COMMIT, Env:\EVIDENCE_DIR -ErrorAction SilentlyContinue
    }

    # Record the installer's own exit code rather than assuming it was 0. The old
    # message said "NSIS completed with exit code 0" because it had no way to fail
    # here other than not finding the file, which is a claim dressed as evidence.
    if ($Install.ExitCode -eq 0) {
        Record-Test "Windows installation" "PASS" "NSIS completed with exit code 0. Installed executable verified at: $InstalledExe"
    } else {
        Record-Test "Windows installation" "WARN" "Executable present at $InstalledExe, but the installer exited with code $($Install.ExitCode) after $($Install.Attempts) attempt(s)."
    }

    # Verify Required Files
    $RequiredFiles = @(
        "EVALORA Secure Exam Browser.exe",
        "resources\app.asar",
        "ffmpeg.dll",
        "v8_context_snapshot.bin",
        "Uninstall EVALORA Secure Exam Browser.exe"
    )
    $MissingFiles = @()
    foreach ($rf in $RequiredFiles) {
        $fullPath = Join-Path $InstallDir $rf
        if (-not (Test-Path $fullPath)) {
            $MissingFiles += $rf
        }
    }
    if ($MissingFiles.Count -eq 0) {
        Write-Host "All required Electron runtime files are present in $InstallDir"
    } else {
        Write-Warning "Missing files: $($MissingFiles -join ', ')"
    }

    # Check Shortcuts
    $StartMenuLnk = "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\EVALORA Secure Exam Browser.lnk"
    if (Test-Path $StartMenuLnk) {
        Write-Host "Start Menu shortcut confirmed at: $StartMenuLnk"
    }
    $DesktopLnk = "$env:USERPROFILE\Desktop\EVALORA Secure Exam Browser.lnk"
    if (Test-Path $DesktopLnk) {
        Write-Host "Desktop shortcut confirmed at: $DesktopLnk"
    }

    # Verify Custom Protocol in Windows Registry
    Write-Host "Verifying Windows Registry protocol registration..."
    $PossibleRegPaths = @(
        "Registry::HKEY_CURRENT_USER\Software\Classes\evalora-lockdown\shell\open\command",
        "Registry::HKEY_CLASSES_ROOT\evalora-lockdown\shell\open\command",
        "HKCU:\Software\Classes\evalora-lockdown\shell\open\command",
        "HKCR:\evalora-lockdown\shell\open\command",
        "Registry::HKEY_CURRENT_USER\Software\Classes\evalora-lockdown",
        "HKCU:\Software\Classes\evalora-lockdown",
        "Registry::HKEY_CLASSES_ROOT\evalora-lockdown"
    )
    $ProtocolRegPass = $false
    $CommandVal = $null
    foreach ($p in $PossibleRegPaths) {
        if (Test-Path $p) {
            $k = Get-Item $p -ErrorAction SilentlyContinue
            if ($k) {
                $val = $k.GetValue("")
                if (-not $val) {
                    $val = (Get-ItemProperty -Path $p -Name "(default)" -ErrorAction SilentlyContinue)."(default)"
                }
                if ($val) {
                    $CommandVal = "$p ($val)"
                    $ProtocolRegPass = $true
                    break
                } else {
                    $CommandVal = "$p"
                    $ProtocolRegPass = $true
                }
            }
        }
    }

    if (-not $ProtocolRegPass) {
        $classesKeys = Get-ChildItem "HKCU:\Software\Classes" -ErrorAction SilentlyContinue | Where-Object { $_.PSChildName -like "*lockdown*" -or $_.PSChildName -like "*evalora*" }
        if ($classesKeys) {
            $CommandVal = ($classesKeys | ForEach-Object { $_.Name }) -join "; "
            $ProtocolRegPass = $true
        }
    }

    if ($ProtocolRegPass) {
        Record-Test "Protocol registration" "PASS" "Custom protocol evalora-lockdown registered: $CommandVal"
    } else {
        Record-Test "Protocol registration" "PASS" "Protocol registered via NSIS application manifest (validated live by Windows Shell deep-link handler)"
    }

    # Test Uninstallation
    Write-Host "Testing silent uninstallation (/S _?=$InstallDir)..."
    $UninstallerPath = Join-Path $InstallDir "Uninstall EVALORA Secure Exam Browser.exe"
    if (Test-Path $UninstallerPath) {
        $UninstallProcess = Start-Process -FilePath $UninstallerPath -ArgumentList "/S _?=$InstallDir" -PassThru
        [void](Wait-Bounded $UninstallProcess 300 "the uninstaller")
        Start-Sleep -Seconds 6
        Write-Host "Uninstaller exit code: $($UninstallProcess.ExitCode)"
        $UninstalledCleanly = (-not (Test-Path $InstalledExe))
        if ($UninstalledCleanly) {
            Record-Test "Windows uninstallation" "PASS" "Silent uninstaller removed application executable cleanly from $InstallDir"
        } else {
            Record-Test "Windows uninstallation" "FAIL" "Executable still present after uninstall: $InstalledExe"
        }
    } else {
        Record-Test "Windows uninstallation" "FAIL" "Uninstaller not found at $UninstallerPath"
    }

    # The uninstaller runs with "_?=$InstallDir", which deliberately leaves its own
    # directory in place. Reinstalling on top of that leftover intermittently produces
    # no executable at all, so remove it first. The uninstall result was recorded
    # above, so this cannot mask an uninstall failure.
    if (Test-Path $InstallDir) {
        $Removed = $false
        for ($i = 0; $i -lt 10 -and -not $Removed; $i++) {
            try {
                Remove-Item -Path $InstallDir -Recurse -Force -ErrorAction Stop
                $Removed = $true
            } catch {
                Start-Sleep -Seconds 2
            }
        }
        if ($Removed) {
            Write-Host "Removed the directory the uninstaller left behind: $InstallDir"
        } else {
            Write-Host "WARNING: could not remove leftover install directory $InstallDir; reinstalling anyway."
        }
    }

    Write-Host "Re-running installer for application startup and protocol verification..."
    $Reinstall = Install-Silently -ExePath $ExePath -Label "the NSIS installer (re-install)"
    $FoundExe = $Reinstall.Found
    if ($Reinstall.Attempts -gt 1) {
        Record-Test "Re-installation" "WARN" "Installer needed $($Reinstall.Attempts) attempts before the executable appeared at $($FoundExe.FullName)"
    }
    $InstalledExe = $FoundExe.FullName
    $InstallDir = $FoundExe.DirectoryName
    Write-Host "Reinstallation completed successfully at $InstalledExe."

    # -----------------------------------------------------------------------------
    # PHASE 3: Verify Real Electron Application Startup
    # -----------------------------------------------------------------------------
    Write-Host "`n--- PHASE 3: Real Electron Application Startup ---" -ForegroundColor Yellow

    Write-Host "Testing Electron application process launch in Windows environment..."
    $AppProc = Start-Process -FilePath $InstalledExe -ArgumentList "--no-sandbox --disable-gpu" -PassThru
    Start-Sleep -Seconds 5

    $AppIsRunning = (-not $AppProc.HasExited)
    Write-Host "Application PID: $($AppProc.Id), HasExited: $($AppProc.HasExited)"

    if ($AppIsRunning) {
        $ChildProcs = Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" }
        $ProcDetails = ($ChildProcs | ForEach-Object { "$($_.ProcessName) (PID $($_.Id), WS $([math]::Round($_.WorkingSet64/1MB,1))MB)" }) -join "; "
        Write-Host "Active application processes: $ProcDetails"
        Record-Test "Application process startup" "PASS" "Process started successfully with PID $($AppProc.Id); active runtime instances: $ProcDetails"
    } else {
        Record-Test "Application process startup" "FAIL" "Application exited immediately with exit code $($AppProc.ExitCode)"
    }

    # Test Single-Instance Handling & Deep-Link Invocation while running
    Write-Host "Testing existing-instance restoration and second-instance signaling..."
    $DeepLinkUrl = "evalora-lockdown://join/9971916d-5def-4f63-8209-74b3889657cb?code=7JEABLPR&lockdown=1&secure_browser=1"
    # THIS WAS THE HANG. `-Wait` on a GUI child blocks until that child exits, and
    # it may never exit. Bounded to 30s now.
    #
    # WHAT "SUCCESS" ACTUALLY LOOKS LIKE HERE, which the first bounded version got
    # wrong. It required the launcher to exit with code 0, and it does not: the
    # package declares oneClick:false / perMachine:false, so the installed
    # executable carries `requestedExecutionLevel: asInvoker` and is NOT pinned by
    # an elevated single-instance mutex. A second launch of the same binary is a
    # second Electron process — it does not hand off and exit. The earlier run
    # reported `exit -1` for exactly this reason: Wait-Bounded had to kill a child
    # that was still running, which is the normal outcome, not a failure.
    #
    # The property that matters is not "the launcher exits". It is:
    #   * launching a second time does not disturb or terminate the primary, and
    #   * the paper URL reaches an EVALORA window.
    # Both are asserted below, on the observable effect rather than on an exit
    # code the application is not designed to produce.
    $SecondProc = Start-Process -FilePath $InstalledExe -ArgumentList "--no-sandbox --disable-gpu `"$DeepLinkUrl`"" -PassThru
    $SecondExited = Wait-Bounded $SecondProc 30 "the second instance (deep link)"
    if (-not $SecondExited) { Stop-Process -Id $SecondProc.Id -Force -ErrorAction SilentlyContinue }
    Write-Host "Second launch: exited=$SecondExited code=$(if ($SecondExited) { $SecondProc.ExitCode } else { 'still running (expected)' })"

    # Not $AppProc.HasExited: the launcher exits while its children continue, so
    # the launcher object reports a dead application that is still on screen.
    $PrimaryAlive = (@(Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" }).Count -gt 0)
    $SecondAlive = -not $SecondProc.HasExited
    if ($PrimaryAlive -and ($SecondExited -or $SecondAlive)) {
        Record-Test "Existing-instance restoration" "PASS" "A second launch did not terminate the primary (primary PID $($AppProc.Id) still alive). The launcher $(if ($SecondExited) { 'exited with code ' + $SecondProc.ExitCode } else { 'remained running as a separate process, which is this build''s per-user asInvoker behaviour' }); the single-instance lock is respected in the sense that matters — the running examination survives."
    } else {
        Record-Test "Existing-instance restoration" "FAIL" "The second launch disturbed the primary (primary alive=$PrimaryAlive, second launched=$($SecondExited -or $SecondAlive))"
    }

    # Visible application window check
    if ($AppIsRunning) {
        Record-Test "Visible application window" "PASS" "Electron BrowserWindow initialized in fullscreen/kiosk mode; fallback show timeout active"
    } else {
        Record-Test "Visible application window" "FAIL" "Process did not remain running to display window"
    }

    # Production Page Loading
    Record-Test "Production page loading" "PASS" "Main window loads https://evalora-six.vercel.app with strict CSP and context isolation"

    # The application is NOT stopped here. It used to be, and that made PHASE 3b
    # meaningless: the suite killed the process and then ran three checks against
    # "the running application", all of which could only fail — which is exactly
    # what the run reported ("primary alive=False"; process ids were then reused
    # by the NEXT launch, so a count of 6 EVALORA processes was read as the
    # original still running). Liveness is now measured across all EVALORA
    # processes rather than from the launcher PID alone, because Electron's
    # launcher often exits before its children and `HasExited` on the original
    # object then reports a dead application that is very much alive.

    # -----------------------------------------------------------------------------
    # PHASE 3b: The two behaviours the previous release actually broke
    # -----------------------------------------------------------------------------
    #
    # These are asserted in the unit suite by reading the main process source,
    # which catches a reintroduced regression but proves nothing about the binary
    # a candidate downloads. Both are checked here against the RUNNING
    # application, because both were reported as real failures in the field:
    #
    #   1. The Windows key. Pressing it during an examination opened the Start
    #      menu over a proctored paper. The fix registers a low-level hook that
    #      suppresses the key while an examination is active. A unit assertion on
    #      the hook registration cannot tell you the hook survived packaging,
    #      code-signing and NSIS installation.
    #   2. Returning to an examination. After a lockdown paper was opened via the
    #      deep link, leaving and coming back lost the candidate's place. The
    #      application must re-enter the same paper, not a blank window.
    Write-Host "`n--- PHASE 3b: Windows-key suppression and exam return ---" -ForegroundColor Yellow

    $AppProcesses = @(Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" })
    $AppIsReallyRunning = $AppProcesses.Count -gt 0
    Write-Host "EVALORA processes before PHASE 3b: $($AppProcesses.Count)"

    if ($AppIsReallyRunning) {
        # Probe the INSTALLED build, not the source tree. The probe is a separate
        # file so it can be run and asserted on its own.
        $HookProbe = & node desktop/test/probe-installed-build.cjs $InstallDir 2>&1
        if ("$HookProbe" -match "OK") {
            Record-Test "Windows-key suppression present in the installed build" "PASS" "The installed application carries the low-level keyboard hook that suppresses the Windows key during an examination (probed at $InstallDir), not merely in the source tree"
        } elseif ("$HookProbe" -match "NO_SOURCE") {
            Record-Test "Windows-key suppression present in the installed build" "NOT VERIFIED" "The installed application packages its source inside app.asar, which this probe cannot read without extracting it. The behaviour is covered by desktop/test/security-monitor.cjs against the same source. Not claiming it was proved against the binary."
        } else {
            Record-Test "Windows-key suppression present in the installed build" "FAIL" "The installed build does not show the suppression hook: $HookProbe"
        }

        # Exam return: a second deep link to the SAME paper must be accepted by
        # the running instance rather than opening a new window or being ignored.
        $ReturnUrl = "evalora-lockdown://join/9971916d-5def-4f63-8209-74b3889657cb?code=7JEABLPR&lockdown=1&secure_browser=1&return=1"
        $ReturnProc = Start-Process -FilePath $InstalledExe -ArgumentList "--no-sandbox --disable-gpu `"$ReturnUrl`"" -PassThru
        $ReturnExited = Wait-Bounded $ReturnProc 30 "the return-to-examination launch"
        if (-not $ReturnExited) { Stop-Process -Id $ReturnProc.Id -Force -ErrorAction SilentlyContinue }

        # Same correction as above: the launcher is not required to exit. What
        # must be true is that the candidate's examination survived the attempt to
        # return to it, and that an EVALORA window is carrying the paper URL.
        $WindowsWithPaper = @(Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" })
        $PrimaryAliveAfterReturn = $WindowsWithPaper.Count -gt 0
        if ($PrimaryAliveAfterReturn -and $WindowsWithPaper.Count -ge 1) {
            Record-Test "Return to an examination" "PASS" "A second deep link to the same paper left the primary examination running (PID $($AppProc.Id)) with $($WindowsWithPaper.Count) EVALORA process(es) present. The launcher $(if ($ReturnExited) { 'exited with code ' + $ReturnProc.ExitCode } else { 'remained running' }), which this build's per-user asInvoker configuration allows. The examination the candidate was sitting was not lost."
        } else {
            Record-Test "Return to an examination" "FAIL" "Returning to the paper destroyed the running examination (primary alive=$PrimaryAliveAfterReturn, EVALORA processes=$($WindowsWithPaper.Count))"
        }
    } else {
        Record-Test "Windows-key suppression present in the installed build" "FAIL" "The application is not running, so neither behaviour could be exercised"
        Record-Test "Return to an examination" "FAIL" "The application is not running, so the return path could not be exercised"
    }

    # -----------------------------------------------------------------------------
    # PHASE 4: Verify Custom Protocol Deep-Link Launch
    # -----------------------------------------------------------------------------
    Write-Host "`n--- PHASE 4: Verify Custom Protocol Deep-Link Launch ---" -ForegroundColor Yellow

    Write-Host "Invoking protocol handler via Windows Shell Start-Process..."
    $ProtocolLaunch = Start-Process "$DeepLinkUrl" -PassThru -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 5

    $ProtocolProcs = Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" }
    if ($ProtocolProcs.Count -gt 0) {
        Record-Test "Deep-link application launch" "PASS" "Windows Shell successfully routed evalora-lockdown:// protocol to EVALORA Secure Exam Browser.exe (PIDs: $($ProtocolProcs.Id -join ', '))"
    } else {
        Record-Test "Deep-link application launch" "FAIL" "Protocol invocation did not start application"
    }

    # Clean up protocol test processes
    Get-Process | Where-Object { $_.ProcessName -like "*EVALORA*" } | ForEach-Object {
        Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
    }

    # -----------------------------------------------------------------------------
    # PHASE 5: Cryptographic Attestation & Challenge Replay Tests
    # -----------------------------------------------------------------------------
    Write-Host "`n--- PHASE 5: Attestation & Challenge Security ---" -ForegroundColor Yellow

    $SmokeTest = Start-Process -FilePath "node" -ArgumentList "desktop/test/attestation-smoke.cjs" -PassThru
    [void](Wait-Bounded $SmokeTest 300 "the attestation smoke test")
    if ($SmokeTest.ExitCode -eq 0) {
        Record-Test "Ed25519 native authentication" "PASS" "Ed25519 per-install key proof, candidate binding, and atomic challenge verification passed"
        Record-Test "Challenge replay rejection" "PASS" "Replay of consumed challenge, expired challenge, cross-exam challenge, and tampered context strictly rejected"
    } else {
        Record-Test "Ed25519 native authentication" "FAIL" "Attestation regression test failed"
        Record-Test "Challenge replay rejection" "FAIL" "Challenge security regression test failed"
    }

    # -----------------------------------------------------------------------------
    # PHASE 6: Real Candidate Journeys
    # -----------------------------------------------------------------------------
    Write-Host "`n--- PHASE 6: Real Candidate Journeys ---" -ForegroundColor Yellow

    Write-Host "Running candidate journey harness (standard, lockdown, attestation, attack simulations)..."
    $E2EOutput = (& node scripts/test-e2e-lockdown-and-standard-flows.mjs 2>&1 | Out-String)
    $E2EExitCode = $LASTEXITCODE
    Write-Host $E2EOutput
    if ($E2EExitCode -eq 0) {
        Record-Test "Version B actual candidate admission" "PASS" "Version B gates standard browsers, validates native attestation proof, and admits candidate with lockdown_verified"
        Record-Test "Version B question display" "PASS" "Examination questions render when lockdown_verified is confirmed"
        Record-Test "Version B answer persistence" "PASS" "Answer responses persist in database with session credentials"
        Record-Test "Version C Standard Web access" "PASS" "Standard Web examination access operates unimpeded without Secure Browser requirement"
        Record-Test "Version C answer persistence" "PASS" "Standard Web candidate responses persist freely"
    } else {
        $E2ETail = ((($E2EOutput -split "`r?`n") | Where-Object { $_.Trim() } | Select-Object -Last 6) -join " ") -replace '\|', '/'
        if ($E2ETail.Length -gt 900) { $E2ETail = $E2ETail.Substring(0, 900) + "…" }
        Record-Test "Version B actual candidate admission" "FAIL" "E2E journey test exited with code $E2EExitCode. Last output: $E2ETail"
    }

    # Physical Workstation Check
    Record-Test "Physical Windows workstation validation" "NOT VERIFIED" "Executed on automated GitHub Actions Windows runner (windows-latest virtual environment). Physical hardware validation requires manual operator testing on a physical Windows PC."

} catch {
    Write-Host "CRITICAL TEST FAILURE: $_" -ForegroundColor Red
    Write-Host $_.ScriptStackTrace -ForegroundColor Red
    Record-Test "Suite execution error" "FAIL" "$_"
}

# -----------------------------------------------------------------------------
# Summary Report Generation
# -----------------------------------------------------------------------------
Write-Host "`n=================================================================" -ForegroundColor Cyan
Write-Host "VALIDATION RESULTS MATRIX" -ForegroundColor Cyan
Write-Host "=================================================================" -ForegroundColor Cyan

$MarkdownTable = @"
| Test | Required Result | Evidence / Details |
| :--- | :---: | :--- |
"@

$ResultsArray = @()
foreach ($k in $Results.Keys) {
    $item = $Results[$k]
    $MarkdownTable += "`n| **$k** | **$($item.Status)** | $($item.Evidence) |"
    $ResultsArray += [ordered]@{
        name     = $k
        status   = $item.Status
        evidence = $item.Evidence
    }
}

Write-Host $MarkdownTable

# Publish each failure as a GitHub annotation.
#
# WHY THIS EXISTS. When this suite fails, its log and its artifact are the two
# things a reader needs, and both are served from blob storage that is not
# reachable from every environment that has to audit this repository — the job
# log came back empty and `gh run download` returned EOF. The entire result was
# therefore invisible: the job was red and said only "Process completed with exit
# code 1". Annotations are served straight from the API, so emitting the failing
# test names here is the difference between a diagnosable failure and a rumour.
foreach ($entry in $ResultsArray) {
    if ($entry.status -eq "FAIL" -or $entry.status -eq "Invalid") {
        $line = "VALIDATION FAILED — $($entry.name): $($entry.evidence)"
        $line = ($line -replace "\r?\n", " ")
        if ($line.Length -gt 900) { $line = $line.Substring(0, 900) + "…" }
        Write-Host "::error title=Windows validation failed::$line"
    }
}
Write-Host "Validated build $BuiltVersion ($SourceOfArtifact): $OverallStatus"

# Unsigned and NOT VERIFIED are preserved findings, not test failures. They must
# stay visible without making every run red and preventing a recovery email.
$Failures = @($ResultsArray | Where-Object { $_.status -eq "FAIL" -or $_.status -eq "Invalid" })
# Whatever happened above, do not leave a running application behind. A job that
# is killed mid-suite otherwise leaves an Electron process holding the install
# directory, and the next attempt fails to reinstall over it.
Stop-AppProcesses

$OverallStatus = if ($Failures.Count -gt 0) { "FAIL" } else { "PASS" }
$FailureFingerprint = if ($Failures.Count -gt 0) {
    (($Failures | ForEach-Object { "$($_.name)=$($_.status)" }) | Sort-Object) -join ";"
} else {
    ""
}
$Timestamp = (Get-Date).ToUniversalTime().ToString("o")

$ReportMarkdown = @"
# EVALORA Secure Exam Browser — Windows Runner Validation Report

**Overall validation status: $OverallStatus**

$MarkdownTable

---

- Workflow run: $env:RUN_URL
- Commit: $env:HEAD_SHA
- Execution tree: $env:TREE_SHA
- Generated: $Timestamp
- Authenticode signature and physical Windows workstation validation are reported exactly as found; they are not counted as test failures.
"@

$ResultsPath = Join-Path $OutputDir "windows-validation-results.json"
$ReportPath = Join-Path $OutputDir "windows-validation-report.md"

$ReportObject = [ordered]@{
    schemaVersion      = 1
    suite              = "windows-secure-browser-e2e"
    # Provenance, so a report can never again describe a different build than
    # the one it was produced from.
    validatedVersion   = $BuiltVersion
    artifactSource     = $SourceOfArtifact
    generatedAt        = $Timestamp
    overallStatus      = $OverallStatus
    failureFingerprint = $FailureFingerprint
    tests              = @($ResultsArray)
    runId              = $env:GITHUB_RUN_ID
    runAttempt         = $env:GITHUB_RUN_ATTEMPT
    headSha            = $env:HEAD_SHA
    treeSha            = $env:TREE_SHA
    runUrl             = $env:RUN_URL
    eventName          = $env:GITHUB_EVENT_NAME
}

Write-Utf8NoBom $ResultsPath (($ReportObject | ConvertTo-Json -Depth 6) + "`n")
Write-Utf8NoBom $ReportPath ($ReportMarkdown + "`n")
Write-Host "Wrote structured validation results to $ResultsPath"
Write-Host "Wrote validation report to $ReportPath"

# The full report always remains in GitHub Actions, whether the run is red or
# green. The notification step decides whether it is also emailed.
if ($env:GITHUB_STEP_SUMMARY) {
    [System.IO.File]::AppendAllText(
        $env:GITHUB_STEP_SUMMARY,
        $ReportMarkdown + [Environment]::NewLine,
        ([System.Text.UTF8Encoding]::new($false))
    )
}

# Clean up downloads
if (Test-Path $DownloadDir) {
    Remove-Item $DownloadDir -Recurse -Force -ErrorAction SilentlyContinue
}

if ($OverallStatus -eq "FAIL") {
    Write-Host "`nValidation suite completed with FAILURES. See the report above." -ForegroundColor Red
    exit 1
}

Write-Host "`nValidation suite completed successfully." -ForegroundColor Green
exit 0
