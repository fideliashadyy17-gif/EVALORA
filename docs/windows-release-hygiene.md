# The Windows installer release: what went wrong and how it is guarded now

## The symptom

`build-windows` failed on PR #248 (run `48600768912`) after 2m15s, then passed on
PR #249 with no change to this workflow, to `desktop/`, or to anything the job
builds. The check flapped.

## What the evidence shows

Steps 1–9 of the failing job all succeeded, identically to the passing run
immediately before it:

```
1  success  Set up job
2  success  Check out repository
3  success  Set up Node.js
4  success  Install repository test dependencies
5  success  Install Desktop dependencies
6  success  Run Desktop security & attestation tests
7  success  Build Windows NSIS installer
8  success  Compute SHA-256 Checksums
9  success  Upload Build Artifacts
10 failure  Publish to GitHub Release      ← only this
11 skipped  Identify validation execution
12 skipped  Run Real Windows Installation & E2E Validation Suite
```

The installer built and was uploaded as an artifact. Only the upload onto the
public release failed — and the two steps that carry the real signal (the
installation test and the E2E validation suite) were **skipped**, because a
failed step skips everything after it.

The Actions log for that job is served from Azure blob storage
(`productionresultssa14.blob.core.windows.net`), which the working environment
cannot reach, so the literal error string from `softprops/action-gh-release` is
not reproducible here. Everything below is established from the workflow source,
the release state and run outcomes rather than from that message.

## The three defects behind it

### 1. The release does not match its own tag

`desktop/package.json` is at **1.1.1**. `electron-builder` names its output from
that version:

```json
"artifactName": "EVALORA-Secure-Browser-${version}-Setup.${ext}"
```

The workflow uploaded to a tag pinned at **v1.1.0**:

```yaml
tag_name: ${{ github.event.inputs.release_tag || 'v1.1.0' }}
```

So the `v1.1.0` release now holds:

| asset | created |
|---|---|
| `EVALORA-Secure-Browser-1.1.0-Setup.exe` | 2026-12-04 |
| `EVALORA-Secure-Browser-1.1.1-Setup.exe` | 2026-12-10 |

A release named `v1.1.0` distributing a file named `…-1.1.1-…` is a defect
regardless of CI. Nobody downloading "1.1.0" can tell what they are getting, and
the checksum file beside it describes 1.1.1.

This is also the shape of the transient failure: the run either tried to create a
release that already existed, or to attach an asset name that already existed
from an earlier commit on the same branch. Both surface as 4xx from the releases
API, i.e. as an intermittent failure of a step that has nothing to do with the
change under test.

### 2. Publishing was automatic and unconditional

Every `pull_request` run and every `push` to an `arena/**` branch published 81 MB
onto a fixed public tag. Nothing about that was a validation of the change. When
two runs overlapped they raced on the same asset.

### 3. Two triggers, one concurrency group

The workflow listened to both `push` (on `arena/**` and `main`) and
`pull_request`, which for a branch with an open PR are the same execution. They
share one concurrency group with `cancel-in-progress: true`, so the second
cancelled the first. Four push runs on this branch were cancelled that way — a
negative signal that never meant anything, sitting next to a real check.

## What changed

- **`publish` is an explicit input**, `workflow_dispatch` only, default `false`.
  Building, artifact upload and installation validation remain automatic.
- **The publish step is conditional** on that input, so a normal PR run never
  touches a release.
- **An existing tag is a hard stop.** `gh release view` is checked first; if the
  release exists the step fails with an instruction to bump the version, rather
  than overwriting a published release.
- **The installer version must equal the tag.** `v$PKG_VERSION != $TAG` fails the
  run, so the defect in `v1.1.0` cannot be recreated.
- **No default tag.** `tag_name` is `inputs.release_tag`; empty is refused.
- **`fail_on_unmatched_files: true`**, so an empty or misnamed artifact fails
  loudly instead of publishing a release with nothing attached.
- **`push` trigger removed.** `pull_request` covers every branch with an open PR;
  the push half only ever produced cancelled runs.
- The skipped-run reason is written to the job summary, so "not published" is
  visible rather than merely absent.

## The existing `v1.1.0` release

It is **not modified by this change**, deliberately. Removing the 1.1.1 assets
from it, or repointing the tag, rewrites something people may already have
downloaded, and this workflow change is not the place to do that. The plan:

1. Bump `desktop/package.json` to 1.1.2.
2. Dispatch this workflow with `publish: true, release_tag: v1.1.2`.
3. That creates a correct release whose tag, version and filename agree.
4. Leave `v1.1.0` as the historical artifact it is; if the stale 1.1.1 asset in
   it must go, that is a separate, deliberate decision by the repository owner.

## Verifying the guard

The guard's refusal paths are covered by
`scripts/test-windows-release-workflow.mjs`, which fails if the workflow ever
regains an automatic publish, a default tag, or a published-release overwrite.
