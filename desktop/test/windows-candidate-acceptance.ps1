[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateSet('fresh-install', 'upgrade-from-1.1.1')][string]$Mode,
    [Parameter(Mandatory = $true)][ValidatePattern('^1\.1\.3$')][string]$TargetVersion,
    [Parameter(Mandatory = $true)][string]$InstallerPath,
    [Parameter(Mandatory = $true)][string]$EvidenceDirectory
)

$ErrorActionPreference = 'Stop'
$repo = 'fideliashadyy17-gif/EVALORA'
New-Item -ItemType Directory -Path $EvidenceDirectory -Force | Out-Null
$transcriptPath = Join-Path $EvidenceDirectory 'candidate-acceptance.log'
Start-Transcript -Path $transcriptPath -Force

function Assert-Installer([string]$Path, [string]$Version) {
    if (-not (Test-Path $Path)) { throw "Installer missing: $Path" }
    $expectedName = "EVALORA-Secure-Browser-$Version-Setup.exe"
    if ([IO.Path]::GetFileName($Path) -ne $expectedName) { throw "Expected $expectedName, got $([IO.Path]::GetFileName($Path))." }
    $actualHash = (Get-FileHash -Path $Path -Algorithm SHA256).Hash.ToLowerInvariant()
    $sidecarPath = "$Path.sha256"
    if (-not (Test-Path $sidecarPath)) { throw "Installer checksum sidecar missing: $sidecarPath" }
    $expectedHash = [regex]::Match((Get-Content -Raw $sidecarPath), '^[0-9a-fA-F]{64}').Value.ToLowerInvariant()
    if (-not $expectedHash -or $actualHash -ne $expectedHash) { throw "Installer SHA-256 does not match its build sidecar. actual=$actualHash" }
    $size = (Get-Item $Path).Length
    if ($size -lt 50MB) { throw "Installer unexpectedly small: $size bytes." }
    Write-Host "installer_name=$expectedName`ninstaller_bytes=$size`ninstaller_sha256=$actualHash"
    return [pscustomobject]@{ Path = $Path; Size = $size; Sha256 = $actualHash }
}

function Get-PublishedAsset([string]$Tag, [string]$Name, [string]$Destination) {
    $release = Invoke-RestMethod -Headers @{ Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' } -Uri "https://api.github.com/repos/$repo/releases/tags/$Tag"
    $asset = @($release.assets | Where-Object name -eq $Name)
    $checksum = @($release.assets | Where-Object name -eq "$Name.sha256")
    if ($asset.Count -ne 1 -or $checksum.Count -ne 1) { throw "Release $Tag must contain one installer and checksum sidecar named $Name." }
    Invoke-WebRequest -Uri $asset[0].browser_download_url -OutFile $Destination
    Invoke-WebRequest -Uri $checksum[0].browser_download_url -OutFile "$Destination.sha256"
    $digest = (Get-FileHash -Path $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
    $sidecarDigest = [regex]::Match((Get-Content -Raw "$Destination.sha256"), '^[0-9a-fA-F]{64}').Value.ToLowerInvariant()
    $apiDigest = ([string]$asset[0].digest -replace '^sha256:', '').ToLowerInvariant()
    if ((Get-Item $Destination).Length -ne $asset[0].size -or -not $sidecarDigest -or $digest -ne $sidecarDigest -or -not $apiDigest -or $digest -ne $apiDigest) {
        throw "Published $Name size/checksum does not match release metadata or sidecar."
    }
    Write-Host "baseline_tag=$Tag`nbaseline_asset=$Name`nbaseline_bytes=$($asset[0].size)`nbaseline_sha256=$digest"
    return $Destination
}

function Find-InstalledExe {
    $root = Join-Path $env:LOCALAPPDATA 'Programs'
    if (-not (Test-Path $root)) { return @() }
    return @(Get-ChildItem $root -Filter 'EVALORA Secure Exam Browser.exe' -File -Recurse -ErrorAction SilentlyContinue)
}

function Get-DeviceKeyFileInventory([string]$Label) {
    # Electron's default Windows userData directory is under %APPDATA%. Record
    # only relative paths, byte lengths and hashes of the DPAPI ciphertext so
    # an upgrade failure can distinguish a missing/moved/replaced profile file
    # from a key that remained on disk but could not be decrypted. Never emit
    # key contents or the runner's absolute profile path.
    $root = $env:APPDATA
    $inventory = @()
    if ($root -and (Test-Path $root)) {
        $inventory = @(Get-ChildItem -LiteralPath $root -Filter 'device-key.dpapi' -File -Recurse -ErrorAction SilentlyContinue | ForEach-Object {
            $relative = [IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/')
            $localStatePath = Join-Path $_.DirectoryName 'Local State'
            $localState = [ordered]@{ exists = $false }
            if (Test-Path -LiteralPath $localStatePath) {
                $localStateFile = Get-Item -LiteralPath $localStatePath
                $localState.exists = $true
                $localState.bytes = $localStateFile.Length
                $localState.sha256 = (Get-FileHash -LiteralPath $localStatePath -Algorithm SHA256).Hash.ToLowerInvariant()
                try {
                    $stateJson = Get-Content -LiteralPath $localStatePath -Raw | ConvertFrom-Json
                    $encodedKey = [string]$stateJson.os_crypt.encrypted_key
                    if ($encodedKey) {
                        $wrappedKey = [Convert]::FromBase64String($encodedKey)
                        $prefixLength = [Math]::Min(5, $wrappedKey.Length)
                        $localState.os_crypt_key_present = $true
                        $localState.os_crypt_key_bytes = $wrappedKey.Length
                        $localState.os_crypt_key_wrapper = [Text.Encoding]::ASCII.GetString($wrappedKey, 0, $prefixLength)
                        $localState.os_crypt_key_sha256 = (Get-FileHash -InputStream ([IO.MemoryStream]::new($wrappedKey)) -Algorithm SHA256).Hash.ToLowerInvariant()
                    }
                    if ($null -ne $stateJson.os_crypt.audit_enabled) {
                        $localState.os_crypt_audit_enabled = [bool]$stateJson.os_crypt.audit_enabled
                    } else {
                        $localState.os_crypt_audit_enabled = $false
                    }
                } catch {
                    $localState.parseable = $false
                }
            }
            [pscustomobject]@{
                relative_path = $relative
                bytes = $_.Length
                sha256 = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
                local_state = [pscustomobject]$localState
            }
        })
    }
    $json = ConvertTo-Json -InputObject @($inventory) -Compress -Depth 4
    Write-Host "device_key_file_inventory_$Label=$json"
    return ,@($inventory)
}

function Install-And-Verify([string]$Path, [string]$Version) {
    $installer = Start-Process -FilePath $Path -ArgumentList '/S' -PassThru -Wait
    Write-Host "installer_exit_code=$($installer.ExitCode) version=$Version"
    if ($installer.ExitCode -ne 0) { throw "NSIS installer exited with code $($installer.ExitCode)." }
    $deadline = (Get-Date).AddMinutes(3)
    do {
        $found = @(Find-InstalledExe)
        if ($found.Count -eq 1) { break }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    if ($found.Count -ne 1) { throw "Expected exactly one installed app executable after setup; found $($found.Count)." }
    $fileVersion = [System.Diagnostics.FileVersionInfo]::GetVersionInfo($found[0].FullName).ProductVersion
    if (-not $fileVersion -or -not $fileVersion.StartsWith($Version)) { throw "Installed ProductVersion '$fileVersion' does not match $Version." }
    Write-Host "installed_exe=$($found[0].FullName)`ninstalled_product_version=$fileVersion"
    return $found[0].FullName
}

function Invoke-InstalledSmoke([string]$Executable, [string]$AppVersion, [string]$BridgeVersion, [string]$UiVersion, [string]$Name, [bool]$AllowIdentityFailure = $false) {
    $env:EVALORA_INSTALLED_EXE = $Executable
    $env:EXPECTED_APP_VERSION = $AppVersion
    $env:EXPECTED_BRIDGE_VERSION = $BridgeVersion
    $env:EXPECTED_UI_VERSION = $UiVersion
    $env:EXPECT_DEVICE_KEY_FAILURE = 'true'
    $env:EVALORA_HOST = 'http://127.0.0.1:3000'
    $env:EVALORA_SMOKE_REPORT_PATH = Join-Path $EvidenceDirectory "$Name.json"
    Push-Location $env:GITHUB_WORKSPACE
    try {
        node desktop/test/windows-smoke.cjs 2>&1 | Tee-Object -FilePath (Join-Path $EvidenceDirectory "$Name-fixture.log")
        if ($LASTEXITCODE -ne 0) { throw "Installed fixture smoke failed for $Name (exit $LASTEXITCODE)." }
    } finally {
        Pop-Location
        Get-Process | Where-Object { $_.ProcessName -like '*EVALORA*' } | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    $report = Get-Content -Raw $env:EVALORA_SMOKE_REPORT_PATH | ConvertFrom-Json
    if ($report.device_key_failure_preserved -eq $true) {
        if (-not $AllowIdentityFailure) { throw "Installed app rejected its existing device identity during $Name." }
        return $report
    }
    if ($report.app_version -ne $AppVersion -or $report.bridge_app_version -ne $BridgeVersion -or $report.ui_app_version -ne $UiVersion) {
        throw "Version chain mismatch for ${Name}: packaged=$($report.app_version), bridge=$($report.bridge_app_version), UI=$($report.ui_app_version)."
    }
    return $report
}

function Invoke-ProductionSmoke([string]$Executable) {
    $env:EVALORA_INSTALLED_EXE = $Executable
    $env:EXPECTED_APP_VERSION = $TargetVersion
    $env:EXPECTED_PRODUCTION_COMMIT = 'ad9cd1d9d247'
    $env:EVIDENCE_DIR = $EvidenceDirectory
    Push-Location $env:GITHUB_WORKSPACE
    try {
        node desktop/test/windows-production-smoke.cjs 2>&1 | Tee-Object -FilePath (Join-Path $EvidenceDirectory 'production-smoke.log')
        if ($LASTEXITCODE -ne 0) { throw "Installed production smoke failed (exit $LASTEXITCODE)." }
    } finally {
        Pop-Location
        Get-Process | Where-Object { $_.ProcessName -like '*EVALORA*' } | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
}

try {
    $candidate = Assert-Installer $InstallerPath $TargetVersion
    if ($Mode -eq 'fresh-install') {
        if ((Find-InstalledExe).Count -ne 0) { throw 'Fresh-install runner is not clean: existing Secure Browser executable found.' }
        $installedExe = Install-And-Verify $candidate.Path $TargetVersion
        $freshReport = Invoke-InstalledSmoke $installedExe $TargetVersion $TargetVersion $TargetVersion 'candidate-fresh'
        Invoke-ProductionSmoke $installedExe
        $relaunchReport = Invoke-InstalledSmoke $installedExe $TargetVersion $TargetVersion $TargetVersion 'candidate-fresh-relaunch'
        if ($relaunchReport.device_key_fingerprint -ne $freshReport.device_key_fingerprint) {
            throw 'Device identity fingerprint changed across repeated fresh-install application launches.'
        }

        # Exercise the real installed application with a deliberately corrupted
        # encrypted key on this disposable runner. The app must refuse to rotate
        # it, and the exact injected bytes must still exist after the failed use.
        $freshKeyFiles = @(Get-DeviceKeyFileInventory 'before-corrupt-key-test')
        if ($freshKeyFiles.Count -ne 1) { throw "Expected one profile device-key file before corruption test; found $($freshKeyFiles.Count)." }
        $relativeKeyPath = $freshKeyFiles[0].relative_path.Replace('/', [IO.Path]::DirectorySeparatorChar)
        $installedKeyPath = Join-Path $env:APPDATA $relativeKeyPath
        $corruptBytes = [IO.File]::ReadAllBytes($installedKeyPath)
        if ($corruptBytes.Length -lt 16) { throw 'Installed OS-protected device key is unexpectedly short for corruption testing.' }
        # Preserve the DPAPI/safeStorage blob shape and length while corrupting
        # authenticated payload bytes; arbitrary short files do not exercise
        # the actual Windows decryption failure path.
        $corruptBytes[$corruptBytes.Length - 1] = $corruptBytes[$corruptBytes.Length - 1] -bxor 0x01
        [IO.File]::WriteAllBytes($installedKeyPath, $corruptBytes)
        $corruptHash = (Get-FileHash -LiteralPath $installedKeyPath -Algorithm SHA256).Hash.ToLowerInvariant()
        $corruptReport = Invoke-InstalledSmoke $installedExe $TargetVersion $TargetVersion $TargetVersion 'candidate-corrupt-key' -AllowIdentityFailure $true
        $afterCorruptHash = (Get-FileHash -LiteralPath $installedKeyPath -Algorithm SHA256).Hash.ToLowerInvariant()
        if ($corruptReport.device_key_failure_preserved -ne $true -or $afterCorruptHash -ne $corruptHash) {
            throw 'Corrupted-key scenario did not fail closed while preserving the exact profile bytes.'
        }
        Write-Host "corrupted_key_fail_closed=true`ncorrupted_key_sha256_before=$corruptHash`ncorrupted_key_sha256_after=$afterCorruptHash"
        Write-Host 'result=PASS mode=fresh-install version=1.1.3'
    } else {
        $oldInstallerPath = Join-Path $env:TEMP 'EVALORA-Secure-Browser-1.1.1-Setup.exe'
        $oldInstallerPath = Get-PublishedAsset 'v1.1.1' 'EVALORA-Secure-Browser-1.1.1-Setup.exe' $oldInstallerPath
        $oldExe = Install-And-Verify $oldInstallerPath '1.1.1'
        $oldReport = Invoke-InstalledSmoke $oldExe '1.1.1' '1.1.0' '1.1.0' 'baseline-1.1.1'
        $baselineKeyFiles = Get-DeviceKeyFileInventory 'after-baseline'

        # Run the candidate setup directly on top of the previous installation.
        # Do not call or start the old uninstaller.
        $candidateExe = Install-And-Verify $candidate.Path $TargetVersion
        $after = @(Find-InstalledExe)
        if ($after.Count -ne 1) { throw "Upgrade produced $($after.Count) executable installations; expected exactly one." }
        if ($candidateExe -ne $oldExe) { throw "Upgrade changed path: before=$oldExe after=$candidateExe." }

        $keyFilesBeforeCandidateLaunch = @(Get-DeviceKeyFileInventory 'before-candidate-launch')
        $candidateReport = Invoke-InstalledSmoke $candidateExe $TargetVersion $TargetVersion $TargetVersion 'candidate-upgrade' -AllowIdentityFailure $true
        $keyFilesAfterCandidateLaunch = @(Get-DeviceKeyFileInventory 'after-candidate-launch')
        if ($candidateReport.device_key_failure_preserved -eq $true) {
            $baselineCipherHash = [string]$baselineKeyFiles[0].sha256
            $beforeLaunchCipherHash = [string]$keyFilesBeforeCandidateLaunch[0].sha256
            $afterLaunchCipherHash = [string]$keyFilesAfterCandidateLaunch[0].sha256
            Write-Host "candidate_safe_storage_decrypt_failed=true`nbaseline_ciphertext_sha256=$baselineCipherHash`nbefore_candidate_ciphertext_sha256=$beforeLaunchCipherHash`nafter_candidate_ciphertext_sha256=$afterLaunchCipherHash"
            if ($baselineCipherHash -ne $beforeLaunchCipherHash -or $beforeLaunchCipherHash -ne $afterLaunchCipherHash) {
                throw 'Candidate failed closed, but the original encrypted device-key bytes changed during upgrade.'
            }
            throw 'Candidate failed closed because safeStorage could not open the existing 1.1.1 device identity; original encrypted bytes were preserved.'
        }
        if ($candidateReport.device_key_fingerprint -ne $oldReport.device_key_fingerprint) {
            Write-Host "baseline_device_key_fingerprint=$($oldReport.device_key_fingerprint)`ncandidate_device_key_fingerprint=$($candidateReport.device_key_fingerprint)"
            Write-Host "device_key_files_baseline=$((ConvertTo-Json -InputObject @($baselineKeyFiles) -Compress -Depth 4))"
            Write-Host "device_key_files_before_candidate_launch=$((ConvertTo-Json -InputObject @($keyFilesBeforeCandidateLaunch) -Compress -Depth 4))"
            Write-Host "device_key_files_after_candidate_launch=$((ConvertTo-Json -InputObject @($keyFilesAfterCandidateLaunch) -Compress -Depth 4))"

            throw 'The device identity key fingerprint changed during the in-place upgrade.'
        }
        Invoke-ProductionSmoke $candidateExe
        $upgradeRelaunchReport = Invoke-InstalledSmoke $candidateExe $TargetVersion $TargetVersion $TargetVersion 'candidate-upgrade-relaunch'
        if ($upgradeRelaunchReport.device_key_fingerprint -ne $candidateReport.device_key_fingerprint -or
            $upgradeRelaunchReport.device_key_fingerprint -ne $oldReport.device_key_fingerprint) {
            throw 'Device identity fingerprint changed across post-upgrade application relaunches.'
        }
        Write-Host "upgrade=in-place`ninstallation_path_preserved=true`nonly_one_installation=true`nprofile_device_key_preserved=true`nrelaunch_fingerprint_preserved=true"
        Write-Host 'result=PASS mode=upgrade-from-1.1.1 version=1.1.3'
    }
} catch {
    Write-Host "result=FAIL mode=$Mode error=$($_.Exception.Message)"
    throw
} finally {
    Remove-Item Env:\EVALORA_INSTALLED_EXE, Env:\EXPECTED_APP_VERSION, Env:\EXPECTED_BRIDGE_VERSION, Env:\EXPECTED_UI_VERSION, Env:\EXPECT_DEVICE_KEY_FAILURE, Env:\EVALORA_HOST, Env:\EVALORA_SMOKE_REPORT_PATH, Env:\EXPECTED_PRODUCTION_COMMIT, Env:\EVIDENCE_DIR -ErrorAction SilentlyContinue
    Stop-Transcript -ErrorAction SilentlyContinue
}
