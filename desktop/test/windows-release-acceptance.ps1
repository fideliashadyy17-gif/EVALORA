[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)][ValidateSet('fresh-install', 'upgrade-from-1.1.1')][string]$Mode,
    [Parameter(Mandatory = $true)][ValidatePattern('^1\.1\.[23]$')][string]$TargetVersion
)

$ErrorActionPreference = 'Stop'
$repo = 'fideliashadyy17-gif/EVALORA'
$evidence = if ($env:EVIDENCE_DIR) { $env:EVIDENCE_DIR } else { Join-Path $PWD "windows-release-evidence\$Mode" }
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$transcript = Join-Path $evidence 'installation.log'
Start-Transcript -Path $transcript -Force

function Get-VerifiedReleaseAsset([string]$Tag, [string]$Name, [string]$Destination) {
    $headers = @{ Accept = 'application/vnd.github+json'; 'X-GitHub-Api-Version' = '2022-11-28' }
    $release = Invoke-RestMethod -Headers $headers -Uri "https://api.github.com/repos/$repo/releases/tags/$Tag"
    $asset = @($release.assets | Where-Object name -eq $Name)
    if ($asset.Count -ne 1) { throw "Expected one $Name on release $Tag; found $($asset.Count)." }
    Invoke-WebRequest -Uri $asset[0].browser_download_url -OutFile $Destination
    if (-not (Test-Path $Destination) -or (Get-Item $Destination).Length -ne $asset[0].size) {
        throw "Downloaded asset size does not match GitHub metadata for $Name."
    }
    $actual = (Get-FileHash -Path $Destination -Algorithm SHA256).Hash.ToLowerInvariant()
    $sidecarPath = "$Destination.sha256"
    $sidecar = @($release.assets | Where-Object name -eq "$Name.sha256")
    if ($sidecar.Count -ne 1) { throw "Release $Tag has no unique checksum sidecar for $Name." }
    Invoke-WebRequest -Uri $sidecar[0].browser_download_url -OutFile $sidecarPath
    $published = [regex]::Match((Get-Content -Raw $sidecarPath), '^[0-9a-fA-F]{64}').Value.ToLowerInvariant()
    if (-not $published -or $actual -ne $published) { throw "SHA-256 mismatch for ${Name}: actual=$actual published=$published" }
    $apiDigest = ([string]$asset[0].digest -replace '^sha256:', '').ToLowerInvariant()
    if (-not $apiDigest -or $actual -ne $apiDigest) { throw "GitHub API digest mismatch for ${Name}: actual=$actual API=$apiDigest" }

    # Inspect the exact published executable after its checksum has been
    # verified. Keep the signature verdict separate from installation
    # acceptance: unsigned builds remain installable, but they must never be
    # reported as signed or silently disappear from the evidence.
    $signature = Get-AuthenticodeSignature -LiteralPath $Destination
    $signerSubject = if ($signature.SignerCertificate) { $signature.SignerCertificate.Subject } else { 'none' }
    $timestampSubject = if ($signature.TimeStamperCertificate) { $signature.TimeStamperCertificate.Subject } else { 'none' }
    Write-Host "Authenticode status=$($signature.Status); signer certificate present=$([bool]$signature.SignerCertificate); timestamp certificate present=$([bool]$signature.TimeStamperCertificate)."
    Write-Host "Downloaded $Name ($($asset[0].size) bytes), SHA-256 $actual, tag $Tag, API digest agrees."
    "tag=$Tag`nname=$Name`nsize=$($asset[0].size)`nsha256=$actual`nauthenticode_status=$($signature.Status)`nauthenticode_status_message=$($signature.StatusMessage)`nsigner_subject=$signerSubject`ntimestamp_subject=$timestampSubject`nrelease_commit=$($release.target_commitish)`npublished=$($release.published_at)" |
        Out-File (Join-Path $evidence "$($Tag.Replace('/', '_'))-$Name.metadata.txt") -Encoding utf8
    return [pscustomobject]@{ Path = $Destination; Digest = $actual; Release = $release }
}

function Find-InstalledExe {
    $root = Join-Path $env:LOCALAPPDATA 'Programs'
    if (-not (Test-Path $root)) { return @() }
    return @(Get-ChildItem $root -Filter 'EVALORA Secure Exam Browser.exe' -File -Recurse -ErrorAction SilentlyContinue)
}

function Install-Package([string]$Path, [string]$ExpectedVersion) {
    $installer = Start-Process -FilePath $Path -ArgumentList '/S' -PassThru -Wait
    Write-Host "installer=$Path exit_code=$($installer.ExitCode) expected=$ExpectedVersion"
    if ($installer.ExitCode -ne 0) { throw "Installer returned exit code $($installer.ExitCode)." }
    $deadline = (Get-Date).AddMinutes(3)
    do {
        $found = @(Find-InstalledExe)
        if ($found.Count -eq 1) { break }
        Start-Sleep -Seconds 2
    } while ((Get-Date) -lt $deadline)
    if ($found.Count -ne 1) { throw "Expected exactly one installed app executable; found $($found.Count)." }
    $productVersion = (Get-Item $found[0].FullName).VersionInfo.ProductVersion
    if (-not $productVersion.StartsWith($ExpectedVersion)) { throw "Installed ProductVersion '$productVersion' is not $ExpectedVersion." }
    Write-Host "installed_exe=$($found[0].FullName)"
    Write-Host "product_version=$productVersion"
    return $found[0].FullName
}

function Run-InstalledSmoke([string]$ExpectedVersion, [string]$ExpectedBridgeVersion) {
    $env:EXPECTED_APP_VERSION = $ExpectedVersion
    $env:EXPECTED_BRIDGE_VERSION = $ExpectedBridgeVersion
    $env:EVALORA_HOST = 'http://127.0.0.1:3000'
    Push-Location $env:GITHUB_WORKSPACE
    $smokeLog = Join-Path $evidence "smoke-$ExpectedVersion.log"
    try {
        node desktop/test/windows-smoke.cjs 2>&1 | Tee-Object -FilePath $smokeLog
        if ($LASTEXITCODE -ne 0) { throw "Installed-app smoke failed with exit code $LASTEXITCODE; see $smokeLog." }
    } finally {
        Pop-Location
        Get-Process | Where-Object { $_.ProcessName -like '*EVALORA*' } | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
}

function Run-TargetAcceptance([string]$InstalledExe) {
    $localFailure = $null
    try { Run-InstalledSmoke $TargetVersion $TargetVersion }
    catch { $localFailure = $_.Exception.Message; Write-Host "Local fixture smoke did not pass: $localFailure" }

    $env:EVALORA_INSTALLED_EXE = $InstalledExe
    Push-Location $env:GITHUB_WORKSPACE
    try {
        node desktop/test/windows-production-smoke.cjs 2>&1 | Tee-Object -FilePath (Join-Path $evidence 'production-smoke.log')
        if ($LASTEXITCODE -ne 0) { throw "Production connection smoke failed with exit code $LASTEXITCODE." }
    } finally {
        Pop-Location
        Get-Process | Where-Object { $_.ProcessName -like '*EVALORA*' } | Stop-Process -Force -ErrorAction SilentlyContinue
        Start-Sleep -Seconds 2
    }
    if ($localFailure) { throw $localFailure }
}

try {
    $targetName = "EVALORA-Secure-Browser-$TargetVersion-Setup.exe"
    $targetPath = Join-Path $env:TEMP $targetName
    $target = Get-VerifiedReleaseAsset "v$TargetVersion" $targetName $targetPath
    if ($Mode -eq 'fresh-install') {
        if ((Find-InstalledExe).Count -ne 0) { throw 'Fresh-install VM unexpectedly has EVALORA Secure Browser already installed.' }
        $installed = Install-Package $target.Path $TargetVersion
        Run-TargetAcceptance $installed
        'result=PASS fresh installation; app fixture, version bridge and production environment checked.'
    } else {
        $oldName = 'EVALORA-Secure-Browser-1.1.1-Setup.exe'
        $oldPath = Join-Path $env:TEMP $oldName
        $old = Get-VerifiedReleaseAsset 'v1.1.1' $oldName $oldPath
        $baselineExe = Install-Package $old.Path '1.1.1'
        Run-InstalledSmoke '1.1.1' '1.1.0'
        # The published target installer runs without calling the previous uninstaller.
        $upgradedExe = Install-Package $target.Path $TargetVersion
        $after = @(Find-InstalledExe)
        if ($after.Count -ne 1) { throw "Upgrade left $($after.Count) installed executables; expected one." }
        if ($upgradedExe -ne $baselineExe) { throw "Upgrade changed installation path: before=$baselineExe after=$upgradedExe" }
        'upgrade=in-place; prior uninstaller was not called; exactly one installation remains at the original path.'
        Run-TargetAcceptance $upgradedExe
        'result=PASS in-place upgrade and post-upgrade installed-app and production smoke.'
    }
} catch {
    $failureMessage = [string]$_.Exception.Message
    "result=FAIL mode=$Mode target=$TargetVersion error=$failureMessage"
    $escaped = $failureMessage.Replace('%', '%25').Replace("`r", '%0D').Replace("`n", '%0A').Replace(':', '%3A').Replace(',', '%2C')
    Write-Output "::error title=Windows published-installer acceptance failed::$escaped"
    throw
} finally {
    Stop-Transcript -ErrorAction SilentlyContinue
}
