#!/usr/bin/env node
/**
 * The Windows release guard.
 *
 * `build-windows` failed on PR #248 in "Publish to GitHub Release" while steps
 * 1-9 had all passed and the install/E2E validation — the reason the check
 * exists — was skipped. It then passed on PR #249 with nothing relevant changed.
 *
 * The cause was that publishing to a fixed `v1.1.0` tag was automatic on every
 * run, while the installer's filename comes from `desktop/package.json`
 * (1.1.1). The result is visible in the release itself: `v1.1.0` now contains
 * `EVALORA-Secure-Browser-1.1.1-Setup.exe`. See docs/windows-release-hygiene.md.
 *
 * These assertions pin the correction. They are deliberately about structure
 * (what the workflow is allowed to do) rather than about a particular failure
 * string, because the failure string came from a release API error that cannot
 * be reproduced here.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SOURCE = readFileSync(new URL("../.github/workflows/windows-secure-browser.yml", import.meta.url), "utf8");
const PUBLISHED_RELEASE_ACCEPTANCE = readFileSync(new URL("../desktop/test/windows-release-acceptance.ps1", import.meta.url), "utf8");
/** The workflow with comments stripped: what it actually does, not what it says. */
const ACTIVE = SOURCE.split("\n")
  .filter((line) => !/^\s*#/.test(line))
  .join("\n");

test("publishing is opt-in and waits for isolated candidate acceptance", () => {
  assert.match(ACTIVE, /name: Publish v1\.1\.3 release/);
  assert.match(
    ACTIVE,
    /publish-release:\n\s+if: github\.event_name == 'workflow_dispatch'.*needs\.candidate-installation-acceptance\.result == 'success'/,
    "the release job must wait for every candidate installation matrix run",
  );
  assert.match(ACTIVE, /needs: \[build-windows, candidate-installation-acceptance\]/);
});

test("the publish input defaults to false", () => {
  const block = ACTIVE.slice(ACTIVE.indexOf("workflow_dispatch:"), ACTIVE.indexOf("release:\n    types: [published]"));
  assert.match(block, /publish:/, "the dispatch must ask whether to publish");
  assert.match(block, /type: boolean/);
  assert.match(block, /default: false/, "publishing must be opt-in");
});

test("there is no default release tag", () => {
  // The old form was `inputs.release_tag || 'v1.1.0'`, which silently
  // redirected every run onto one historical release.
  assert.ok(
    !/inputs\.release_tag\s*\|\|/.test(ACTIVE),
    "a fallback tag would recreate the v1.1.0 collision",
  );
  assert.match(ACTIVE, /tag_name: \$\{\{ inputs\.release_tag \}\}/);
});

test("the release tag is supplied dynamically rather than pinned", () => {
  assert.match(ACTIVE, /tag_name: \$\{\{ inputs\.release_tag \}\}/);
  assert.ok(!/tag_name:\s*v1\.\d+\.\d+/.test(ACTIVE), "a fixed tag must not replace the requested release tag");
});

test("published-release acceptance inspects and records the downloaded executable's Authenticode status", () => {
  assert.match(PUBLISHED_RELEASE_ACCEPTANCE, /Get-AuthenticodeSignature -LiteralPath \$Destination/);
  assert.match(PUBLISHED_RELEASE_ACCEPTANCE, /authenticode_status=\$\(\$signature\.Status\)/);
  assert.match(PUBLISHED_RELEASE_ACCEPTANCE, /signer_subject=\$signerSubject/);
  assert.match(PUBLISHED_RELEASE_ACCEPTANCE, /timestamp_subject=\$timestampSubject/);
  assert.match(PUBLISHED_RELEASE_ACCEPTANCE, /unsigned builds remain installable/i,
    "signature evidence is reported separately from the already accepted install test");
});

test("published-release signing verification runs the real release path without rebuilding or publishing", () => {
  const build = ACTIVE.slice(ACTIVE.indexOf("build-windows:"), ACTIVE.indexOf("candidate-installation-acceptance:"));
  assert.match(build, /if: github\.event_name != 'workflow_dispatch'.*inputs\.release_tag == ''/,
    "a dispatch with a nonempty tag skips the build job");
  assert.match(
    ACTIVE,
    /published-release-installation-acceptance:\s+.*?if: github\.event_name == 'workflow_dispatch' && inputs\.publish != true && inputs\.validate_candidate != true && inputs\.release_tag != ''/s,
    "the install-only job runs for a tag when build/validation/publish inputs remain false",
  );
  assert.match(ACTIVE, /windows-release-acceptance\.ps1 -TargetVersion \$target/,
    "the install-only path checks the published installer script");
});

test("an existing release is refused, never overwritten", () => {
  assert.match(ACTIVE, /gh release view "\$TAG"/, "the tag must be checked before publishing");
  assert.match(ACTIVE, /Release already exists/, "and refused with an explanation");
});

test("the installer version must equal the release tag", () => {
  assert.match(ACTIVE, /PKG_VERSION/, "the package version must be read");
  assert.match(ACTIVE, /v\$PKG_VERSION"?\s*!=\s*"\$TAG"|\"v\$PKG_VERSION\"\s*!=\s*\"\$TAG\"/, "and compared to the tag");
});

test("an empty or unmatched artifact fails loudly", () => {
  assert.match(ACTIVE, /fail_on_unmatched_files: true/);
  assert.match(ACTIVE, /release_tag is required/);
});

test("the publisher verifies the checksum sidecar from the artifact directory", () => {
  const start = ACTIVE.indexOf("- name: Recheck version, size and SHA-256 before publication");
  const end = ACTIVE.indexOf("- name: Publish v1.1.3 release", start);
  assert.ok(start >= 0 && end > start, "the prepublication verification step exists before release upload");
  const check = ACTIVE.slice(start, end);
  assert.match(check, /installer_name="EVALORA-Secure-Browser-\$version-Setup\.exe"/);
  assert.match(check, /installer="desktop\/dist\/\$installer_name"/);
  assert.match(check, /\(\s*cd desktop\/dist\s+sha256sum -c "\$installer_name\.sha256"\s*\)/,
    "sha256sum -c resolves the sidecar's basename beside the downloaded installer, not from the repository root");
});

test("the negative push trigger is gone", () => {
  // `push` and `pull_request` shared one concurrency group, so every push run on
  // a branch with a PR was cancelled. Four were. A signal that is always
  // cancelled carries no information and trains people to ignore the check.
  assert.ok(!/\n\s{2}push:/.test(ACTIVE), "the push trigger only produced cancelled runs");
  assert.match(ACTIVE, /\n\s{2}pull_request:/, "pull_request still covers every branch with a PR");
});

test("a publish run can never be cancelled by a push", () => {
  // THIS WAS A REAL DEFECT. `workflow_dispatch` fell into the same per-branch
  // concurrency group as `pull_request`, with `cancel-in-progress: true`. A push
  // to the branch during a release therefore cancelled the run that was
  // uploading the installer, and GitHub reports that as `cancelled` — which
  // reads as "nobody asked for this", not "a release was destroyed mid-flight".
  // Publishing must occupy a group of its own, keyed by the tag so two runs
  // cannot race one release, and it must never be cancellable.
  assert.match(ACTIVE, /^concurrency:/m, "the workflow declares concurrency");
  const group = ACTIVE.match(/^\s{2}group: (.+)$/m)?.[1] ?? "";
  assert.ok(group, "the group is declared");
  // A publish run resolves to a tag-scoped group...
  assert.match(group, /workflow_dispatch/, "publish runs are recognised as dispatch events");
  assert.match(group, /inputs\.publish/, "and only when they actually asked to publish");
  assert.match(group, /publish-\{0\}/, "publishing gets its own group namespace");
  assert.match(group, /inputs\.release_tag/, "keyed by the tag, so two publishes cannot race");
  // ...and is never cancelled, while validation still is.
  const cancel = ACTIVE.match(/^\s{2}cancel-in-progress: (.+)$/m)?.[1] ?? "";
  assert.ok(cancel, "cancel-in-progress is explicit, not omitted");
  assert.ok(
    cancel.includes("inputs.publish") && cancel.trimStart().startsWith("${{ !"),
    "cancel-in-progress must be negated for publish runs and true for validation",
  );
});

test("building and validating remain automatic", () => {
  for (const step of [
    "Build Windows NSIS installer",
    "Upload Build Artifacts",
    "Run Real Windows Installation & E2E Validation Suite",
  ]) {
    assert.ok(ACTIVE.includes(step), `${step} must still run on every pull request`);
  }
});

test("candidate acceptance runs before and gates the publication job", () => {
  const validationAt = ACTIVE.indexOf("Run Real Windows Installation & E2E Validation Suite");
  const candidateAt = ACTIVE.indexOf("candidate-installation-acceptance:");
  const publishAt = ACTIVE.indexOf("publish-release:");
  assert.ok(validationAt > 0 && candidateAt > validationAt && publishAt > candidateAt, "build smoke, matrix acceptance, and publication are ordered");
  const candidateBlock = ACTIVE.slice(candidateAt, publishAt);
  assert.match(candidateBlock, /mode: \[fresh-install, upgrade-from-1\.1\.1\]/);
  assert.match(candidateBlock, /repeat: \[1, 2\]/, "both modes are repeated on separate hosted runners");
  assert.match(ACTIVE.slice(publishAt), /needs: \[build-windows, candidate-installation-acceptance\]/);
});

test("upgrade identity failures retain the key assertion and emit sanitized profile diagnostics", () => {
  const acceptance = readFileSync("desktop/test/windows-candidate-acceptance.ps1", "utf8");
  const smoke = readFileSync("desktop/test/windows-smoke.cjs", "utf8");
  assert.match(acceptance, /candidateReport\.device_key_fingerprint\s+-ne\s+\$oldReport\.device_key_fingerprint/,
    "the direct upgrade must still fail when the device identity fingerprint changes");
  assert.match(acceptance, /Get-DeviceKeyFileInventory 'after-baseline'/);
  assert.match(acceptance, /Get-DeviceKeyFileInventory 'before-candidate-launch'/);
  assert.match(acceptance, /Get-DeviceKeyFileInventory 'after-candidate-launch'/);
  assert.match(acceptance, /Local State/);
  assert.match(acceptance, /os_crypt_key_wrapper/,
    "the report records only the safeStorage wrapper marker and never the wrapped key");
  assert.match(acceptance, /os_crypt_key_sha256/,
    "the report compares only a digest of the DPAPI-wrapped Chromium profile key");
  assert.match(acceptance, /candidate_safe_storage_decrypt_failed=true/);
  assert.match(acceptance, /candidateReport\.device_key_failure_preserved\s+-eq\s+\$true/);
  assert.ok(acceptance.includes('GetRelativePath($root, $_.FullName)'),
    "profile evidence must use paths relative to APPDATA rather than print the account path");
  assert.ok(acceptance.includes('Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256'),
    "only the encrypted profile file's digest is reported");
  assert.match(smoke, /electron_device_key_decrypt_warning=\$\{keyDecryptWarning\}/,
    "the fixture must reveal whether the app hit its existing-key decrypt-and-regenerate path");
  assert.match(smoke, /stdio: \['ignore', 'pipe', 'pipe'\]/,
    "the installed app's diagnostic warning must be captured without forwarding arbitrary logs");
  assert.match(smoke, /CloseMainWindow\(\)/,
    "the installed test app must shut down cleanly so Electron can commit its Local State encryption metadata");
  assert.match(smoke, /electron_graceful_shutdown=\$\{graceful\}/,
    "a forced process kill must not count as successful key-persistence validation");
  assert.match(smoke, /\/device-key-failure/,
    "the real renderer must report fail-closed identity errors to the installed-app harness");
  assert.match(readFileSync("desktop/test/fixture.html", "utf8"), /existing-identity-unavailable-preserved/,
    "the corruption test's result is a sanitized failure class, not an identity or secret");
  assert.match(readFileSync("desktop/test/windows-candidate-acceptance.ps1", "utf8"), /corruptBytes\[\$corruptBytes\.Length - 1\] = \$corruptBytes\[\$corruptBytes\.Length - 1\] -bxor 0x01/,
    "Windows corruption coverage must mutate the real DPAPI blob rather than substitute an unrelated short file");
});

test("every place a version number is written agrees", () => {
  // THE RELEASE THIS FIXES: the v1.1.0 tag carried an installer named 1.1.0
  // AND an installer named 1.1.1, because the version had been bumped in
  // desktop/package.json without anyone re-cutting the release. Chasing that
  // by hand found a second, quieter drift underneath it: desktop/package-lock.json
  // still declared 1.1.0 in both places it records the root version. `npm ci`
  // reads that file, and electron-builder derives some of its own metadata from
  // it, so the installer could disagree with the package it was supposedly built
  // from while every human-readable file said 1.1.2.
  //
  // The brief requires one consistent version across package.json, the installer
  // metadata, the tag and the release notes. This asserts the three places the
  // repository itself can disagree, before anything is built.
  const pkg = JSON.parse(readFileSync("desktop/package.json", "utf8"));
  const lock = JSON.parse(readFileSync("desktop/package-lock.json", "utf8"));

  assert.match(pkg.version, /^\d+\.\d+\.\d+$/, "package.json carries a semver version");
  assert.equal(
    lock.version,
    pkg.version,
    `desktop/package-lock.json's root version (${lock.version}) must equal desktop/package.json (${pkg.version})`,
  );
  assert.equal(
    lock.packages[""].version,
    pkg.version,
    `desktop/package-lock.json packages[""].version (${lock.packages[""].version}) must equal desktop/package.json (${pkg.version})`,
  );

  // The installer is named from package.json, so this is what the release asset
  // will be called; assert the shape the publish step relies on.
  const expectedAsset = `EVALORA-Secure-Browser-${pkg.version}-Setup.exe`;
  assert.match(expectedAsset, /^EVALORA-Secure-Browser-\d+\.\d+\.\d+-Setup\.exe$/);

  // The workflow must refuse to publish when package.json and the tag disagree —
  // already asserted elsewhere — and the version must never be hardcoded in the
  // workflow, or the two could drift apart again.
  assert.ok(!/EVALORA-Secure-Browser-\d+\.\d+\.\d+/.test(ACTIVE), "the workflow must not hardcode an installer version");
});

test("the validation suite validates the installer this job built", () => {
  // THE DEFECT THIS PINS. windows-e2e-validation.ps1 hardcoded the release tag,
  // the asset filename and a SHA-256 constant, all three of them v1.1.0's. A run
  // that built 1.1.2 therefore downloaded the 1.1.0 installer, verified it
  // against its own hardcoded checksum — a tautology — and ran the entire
  // installation, startup, protocol and attestation suite against 1.1.0. The
  // 1.1.2 installer this job had just produced was uploaded as an artifact and
  // never installed. A green run proved nothing about the commit it was gating,
  // and a broken build could ship behind a passing check.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");

  // The version must be READ, not written.
  assert.match(
    suite,
    /ConvertFrom-Json\)\.version|ConvertFrom-Json\)\s*\.\s*version/,
    "the suite must read the version from desktop/package.json",
  );
  assert.match(suite, /BuiltVersion/, "and derive the tag and asset name from it");

  // No live hardcoding of a tag or an asset name. The only permitted occurrence
  // is inside a comment explaining the old constants.
  const code = suite
    .split("\n")
    .filter((line) => !line.trim().startsWith("#"))
    .join("\n");
  assert.ok(
    !/EVALORA-Secure-Browser-\d+\.\d+\.\d+-Setup\.exe/.test(code),
    "the asset filename must not be hardcoded — it contradicted the built version",
  );
  assert.ok(
    !/\$ReleaseTag\s*=\s*"v\d/.test(code),
    "the release tag must not be hardcoded",
  );
  assert.ok(
    !/ExpectedSha\s*=\s*"[0-9a-f]{64}"/.test(code),
    "a hardcoded baseline checksum compares the old build to itself and proves nothing",
  );

  // The installer built by this run must be preferred over a download. Assert on
  // the behaviour — the local dist path is constructed, and that happens before
  // any download is attempted — rather than on an exact quoting of the line,
  // which would fail on a whitespace change while the property still held.
  const localLine = suite.split("\n").findIndex((l) => /Join-Path \$PSScriptRoot .*dist.*\$ArtifactName/.test(l));
  const downloadLine = suite.split("\n").findIndex((l) => /gh release download/.test(l));
  assert.ok(localLine > 0, "the local build path is constructed");
  assert.ok(downloadLine > localLine, "and it is preferred over downloading an old release");

  // Whatever gets installed must be checked against the built version.
  assert.match(suite, /Installer metadata version/, "the installer's ProductVersion is asserted");
  assert.match(suite, /StartsWith\(\$BuiltVersion\)/, "against the version that was built");
});

test("the installed build can be probed for the two behaviours that broke before", () => {
  // Part 5 requires the release be TESTED, including the previously fixed
  // Windows-key handling and the return-to-examination path — not merely
  // asserted against the source tree. security-monitor.cjs already reads the
  // source, which cannot distinguish a good build from a stale one: that is how
  // v1.1.0 shipped installers labelled both 1.1.0 and 1.1.1 behind a green run.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  assert.match(suite, /PHASE 3b/, "the suite has a phase for these behaviours");
  assert.match(
    suite,
    /probe-installed-build\.cjs/,
    "it probes the INSTALLED build rather than the source tree",
  );

  const probe = readFileSync("desktop/test/probe-installed-build.cjs", "utf8");
  // It must be able to distinguish "absent" from "unreadable", and must never
  // report an unverifiable case as a pass.
  assert.match(probe, /NO_SOURCE/, "an unreadable app.asar is reported as unverifiable");
  assert.match(probe, /process\.exit\(3\)/, "with a distinct exit code");
  assert.match(probe, /Windows-key suppression/, "it checks the Windows key");
  assert.match(probe, /return-to-examination/, "it checks returning to an examination");
  // The behaviours live in different modules; pinning one file produced a false
  // MISSING when this was first written.
  assert.match(probe, /readdirSync\(srcDir\)/, "it reads the whole source directory");
});

test("no blocking wait in the validation suite can hang the job", () => {
  // THE DEFECT THIS PINS. The suite used `Start-Process ... -Wait` on the
  // launcher's second instance. That call blocks until the child exits, and the
  // single-instance path can leave the launcher alive, so it never returned. The
  // windows-latest job hung for 65 minutes, hit its timeout and died with no
  // result at all — not a failure, an absence. Every blocking wait must be
  // bounded and must record a timeout as a visible failure.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  const code = suite
    .split("\n")
    .filter((l) => !l.trim().startsWith("#") && !l.includes("`Start-Process -Wait`") && !l.includes("`-Wait`"))
    .join("\n");

  const bareWaits = [...code.matchAll(/Start-Process[^\n]*-Wait[^\n]*/g)].map((m) => m[0]);
  assert.deepEqual(bareWaits, [], `unbounded Start-Process -Wait calls remain: ${bareWaits.join(" | ")}`);

  assert.match(suite, /function Wait-Bounded/, "a bounded wait helper exists");
  assert.match(suite, /WaitForExit\(\$TimeoutSeconds \* 1000\)/, "it uses a real deadline");
  assert.match(suite, /Wait-Bounded \$SecondProc/, "the second-instance launch is bounded");
  assert.match(suite, /Wait-Bounded \$ReturnProc/, "the return-to-exam launch is bounded");

  // And the workflow must have an outer limit that fails observably.
  const wf = readFileSync(".github/workflows/windows-secure-browser.yml", "utf8");
  assert.match(wf, /timeout-minutes: \d+/, "the job declares a timeout");
});

test("a failure is retrievable without the job log", () => {
  // The log and the artifact are both served from blob storage that some
  // auditing environments cannot reach — GET on the job log returned empty and
  // `gh run download` returned EOF. A red job therefore said only "Process
  // completed with exit code 1", which is not a result. Annotations come from
  // the API, so every failing test must be emitted as one.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  assert.match(
    suite,
    /::error title=Windows validation failed::/,
    "failing checks are emitted as annotations",
  );
  const loop = suite.indexOf("foreach ($entry in $ResultsArray)");
  assert.ok(loop > 0, "the annotation loop exists");
  assert.ok(
    loop < suite.indexOf("exit 1"),
    "and runs before the failing exit",
  );
  // The report must name the build it describes.
  assert.match(suite, /validatedVersion\s*=\s*\$BuiltVersion/, "the JSON records the validated version");
  assert.match(suite, /artifactSource\s*=\s*\$SourceOfArtifact/, "and where the artifact came from");
});

test("the launcher-exits assumption is gone", () => {
  // The first bounded version required the second launch to exit with code 0.
  // It does not: the package is per-user and asInvoker, so a second launch is a
  // second process rather than a handoff-and-exit. The run reported `exit -1`,
  // which was Wait-Bounded having to kill a child that was still running — the
  // normal outcome being read as a failure.
  //
  // The assertions now check the property that matters: the primary examination
  // survives, and the paper reaches a window.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  assert.ok(
    !/\$SecondProc\.ExitCode -eq 0/.test(suite),
    "must not require the second launcher to exit 0 — it is per-user and asInvoker",
  );
  assert.ok(
    !/\$ReturnProc\.ExitCode -eq 0/.test(suite),
    "same for the return-to-exam launch",
  );
  assert.match(suite, /PrimaryAliveAfterReturn/, "return-to-exam checks the primary survived");
  assert.ok(
    !/\$PrimaryAlive = -not \$AppProc\.HasExited/.test(suite),
    "the second-instance check must not read the launcher PID either",
  );
  assert.match(suite, /\$PrimaryAlive = \(@\(Get-Process/, "it counts EVALORA processes instead");
});

test("the suite does not kill the application before testing it", () => {
  // THE BUG THIS PINS, and it was mine. PHASE 3b checks Windows-key suppression
  // and returning to an examination "against the running application", but the
  // suite called Stop-Process on the app immediately before entering it. All
  // three checks could therefore only ever fail. Worse, the process ids were then
  // reused by the NEXT launch, so a count of 6 EVALORA processes was read as
  // "primary alive=False" — a contradiction that took two runs to untangle.
  //
  // Two rules follow:
  //   * nothing may stop the application between its first successful start and
  //     the end of PHASE 3b;
  //   * liveness must be measured across all EVALORA processes, not from the
  //     launcher PID, because Electron's launcher often exits before its children.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  const lines = suite.split("\n");
  const startPhase3b = lines.findIndex((l) => l.includes("PHASE 3b:"));
  // Stops that target the application itself. Kills of a timed-out *launcher
  // PID* are legitimate and are not what this assertion is about; the original
  // bug was Stop-Process -Id $AppProc.Id, which killed the app under test.
  const appStops = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => /Stop-Process -Id \$AppProc\.Id/.test(l) && !l.trim().startsWith("#"));
  for (const { l, i } of appStops) {
    assert.ok(i > startPhase3b, `the application is stopped before PHASE 3b at line ${i + 1}: ${l.trim()}`);
  }

  // Whole-app cleanup after the interactions must remain after PHASE 3b. A
  // separately scoped cleanup around the initial installed-app smoke is allowed
  // before that longer behaviour phase begins.
  const helperCalls = lines
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => /^\s*Stop-AppProcesses\s*$/.test(l));
  const postBehaviourCleanup = helperCalls.filter(({ i }) => i > startPhase3b);
  const installedSmokeCleanup = helperCalls.filter(({ i }) => i < startPhase3b);
  assert.equal(postBehaviourCleanup.length, 1, "the whole-application cleanup remains after PHASE 3b");
  assert.equal(installedSmokeCleanup.length, 1, "the acceptance smoke cleans its process before the suite begins");

  assert.match(suite, /\$AppProcesses = @\(Get-Process/, "liveness is measured across processes");
  assert.ok(
    !/\$PrimaryAlive = -not \$AppProc\.HasExited/.test(suite),
    "the launcher PID is not used as the liveness signal",
  );
  assert.match(suite, /\$AppIsReallyRunning/, "PHASE 3b gates on the real process count");
});

test("the release tag is pinned to the commit that was built", () => {
  // A real failure, caught after publishing. action-gh-release defaults its tag
  // to the repository's DEFAULT BRANCH, not to the run's HEAD. Dispatching from a
  // branch therefore produced:
  //
  //   tag v1.1.2  → ff09e5a (main, package.json says 1.1.1)
  //   asset       → EVALORA-Secure-Browser-1.1.2-Setup.exe
  //
  // a release that contradicts itself — the same class of defect as v1.1.0
  // shipping both a 1.1.0 and a 1.1.1 installer. The tag must name the commit
  // this run validated.
  assert.match(
    ACTIVE,
    /target_commitish:\s*\$\{\{\s*github\.sha\s*\}\}/,
    "the publish step must set target_commitish to the built commit",
  );
});

test("the re-install cleans up after the uninstaller before reinstalling", () => {
  // A genuine flake, caught by the annotations. The suite slept six seconds after
  // the uninstaller, reinstalled on top of the directory the uninstaller
  // deliberately leaves behind, and intermittently got no executable at all — then
  // threw and abandoned every remaining test.
  //
  // My first fix was a longer wait. It did not work, and the message I had just
  // written is what said so: the directory was present and empty. Both the wrong
  // turn and the right one are pinned here.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  const block = suite.slice(suite.indexOf("The uninstaller runs with"), suite.indexOf("Reinstallation completed successfully"));

  assert.match(block, /Remove-Item -Path \$InstallDir -Recurse -Force/, "the leftover install directory is removed before reinstalling");
  assert.ok(
    block.indexOf("Remove-Item -Path $InstallDir") < block.indexOf("Re-running installer"),
    "and it is removed before the installer runs, not after",
  );
  assert.match(suite, /Remove-Item -Path \$InstallDir -Recurse -Force -ErrorAction Stop/, "removal is retried because an exited uninstaller can still hold a lock");

  // A needed retry is reported, not absorbed.
  assert.match(block, /Record-Test "Re-installation" "WARN"/, "a retry that was needed is reported, not absorbed");

  // And the re-install delegates to the shared helper rather than repeating it.
  assert.match(block, /Install-Silently -ExePath \$ExePath -Label "the NSIS installer \(re-install\)"/, "the re-install uses the shared helper");
});

test("both install sites wait for the file, and neither sleeps and hopes", () => {
  // The same defect existed in two places. Fixing the re-install revealed it in the
  // first install, three runs later, as "Installation verification failed; executable
  // missing". Patching them one at a time is how that happens, so there is now one
  // helper and this test asserts both callers use it.
  const suite = readFileSync("desktop/test/windows-e2e-validation.ps1", "utf8");
  assert.match(suite, /function Install-Silently/, "there is one install helper");
  assert.match(suite, /Install-Silently -ExePath \$ExePath -Label "the NSIS installer"/, "the first install uses it");
  assert.match(suite, /Install-Silently -ExePath \$ExePath -Label "the NSIS installer \(re-install\)"/, "the re-install uses it too");

  // A bare "installer, sleep six, look for the file" must not survive anywhere.
  assert.ok(
    !/Wait-Bounded \$\w+ 300 "the NSIS installer[^"]*"\s*\n\s*Start-Sleep -Seconds 6/.test(suite),
    "no install site sleeps-then-checks",
  );

  // And the give-up message must enumerate the directory and the live processes.
  const helper = suite.slice(suite.indexOf("function Install-Silently"), suite.indexOf("try {"));
  assert.match(helper, /Contents of \$\{ProbeDir\}: \$Tree/, "it prints the install directory contents");
  assert.match(helper, /Live processes: \$Still/, "and the live processes");
  assert.match(helper, /for \(\$Attempt = 1; \$Attempt -le 2; \$Attempt\+\+\)/, "two attempts");
});
