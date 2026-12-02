# Windows Secure Browser E2E validation — notification repair

**Date:** 2026-12-02 · **Branch:** `arena/b29bcdf2-evalora` · **Pull request:** #201
**Workflow:** `.github/workflows/windows-secure-browser.yml` (`Build and Publish EVALORA Secure Browser (Windows x64)`)

## 1. Root cause of the repetitive emails

There is no SMTP, SendGrid, Mailgun, Resend, Gmail or other email integration in
the repository. The email was GitHub's own notification for a pull-request
comment.

The Windows validation script ended every run with an unconditional:

```powershell
gh pr comment 81 -R fideliashadyy17-gif/EVALORA --body "$CommentBody"
```

That script runs from the `Build and Publish EVALORA Secure Browser (Windows
x64)` workflow, which triggers on:

- every push to `main` and every `arena/**` branch;
- every `pull_request` update;
- `workflow_dispatch`;
- `release: published`.

A push to a branch with an open PR therefore produced **two** runs for the same
commit — one `push`, one `pull_request` — and each posted a full report to PR
#81. Every comment generated a notification email to the subscribed Gmail
account. There is no schedule trigger, and no retry mechanism was involved.

Execution evidence collected from the repository API before the fix:

| Evidence | Count |
| :--- | ---: |
| Workflow runs (all time) | 611 |
| `push` runs | 429 |
| `pull_request` runs | 180 |
| `workflow_dispatch` runs | 2 |
| `schedule` / `release` runs | 0 |
| Comments on PR #81 by `github-actions[bot]` | 592 |
| Runs on 2026-12-02 | 95 |
| Windows validation comments on 2026-12-02 | 95 |

One concrete duplicate: commit `0ea683c5eaa19aeb6872ffdc17b09de05ec647a7`
produced push run [46965206027](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46965206027)
and pull-request run [46965227082](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46965227082).
They posted comments `7358070909` (20:38:28Z) and `7358087819` (20:39:05Z) —
two emails for one commit. The subsequent main merge run
[46965756909](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46965756909)
posted a third comment, `7358161207` (20:41:42Z).

Only this workflow invokes `desktop/test/windows-e2e-validation.ps1`; no second
workflow reports the same Windows validation. The other comment-producing
workflows (`live-ai-verification`, `live-provider-check`, `phase6-authenticated`)
are manual-dispatch workflows with their own reports and were not the source of
the Windows email stream.

## 2. Notification rules implemented

The validation still runs in full and always writes its complete report to the
GitHub Actions step summary and to a `windows-validation-report-<run>` artifact.
Only the email-producing comment is conditional.

`scripts/windows-validation-notify.mjs` implements the policy:

| Current result | Previous recorded state | Action |
| :--- | :--- | :--- |
| FAIL | none / legacy unconditional report | **Notify** (baseline failure) |
| FAIL | PASS | **Notify** (new failure) |
| FAIL | FAIL, different failing-check fingerprint | **Notify** (changed failure) |
| FAIL | FAIL, same fingerprint | No comment (ongoing identical failure) |
| PASS | FAIL | **Notify** (recovery) |
| PASS | PASS / none | No comment (identical success) |
| any | same execution + same result already notified | No comment (deduplicated) |

Additional safeguards:

- **Per-branch concurrency** (`cancel-in-progress: true`) makes the `push` and
  `pull_request` runs for the same branch share one group. The duplicate is
  cancelled, and a superseded run cannot emit a stale notification after a newer
  commit has been validated.
- **Execution deduplication** uses the checked-out tree and head commit, so a
  retry or a second workflow reporting the same execution cannot notify twice.
- The notification and report-upload steps use `always() && !cancelled()`: a
  genuine validation failure still alerts, while a cancelled/superseded run does
  not emit a false "missing report" failure.
- A failure fingerprint is the sorted set of failing checks. A new failing check
  always alerts even while the overall status remains FAIL, so deduplication
  cannot hide a new failure.
- State is carried in a hidden marker in the notification comment; no state file
  is committed back to the repository (which would itself trigger runs). The
  reader understands the legacy unconditional comments so the first run under
  the new policy can establish a baseline and recognise a recovery.

## 3. Version B admission failure — investigation and fix

The failing check was `Version B actual candidate admission`, produced by
`desktop/test/windows-e2e-validation.ps1` when
`node scripts/test-e2e-lockdown-and-standard-flows.mjs` exits non-zero.

**Root cause:** the Windows workflow installed only `desktop/` dependencies.
The candidate-journey harness runs from the repository root and imports
`scripts/_harness-modules.mjs`, which requires the root devDependency
`typescript`. On a clean runner the harness died before any assertion with
`MODULE_NOT_FOUND` (confirmed in the failure evidence on run
[46976321062](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46976321062)).
It was a CI dependency-installation defect, not a Secure Browser admission
defect.

Local reproduction:

- without root `node_modules`: `node scripts/test-e2e-lockdown-and-standard-flows.mjs`
  fails with `Cannot find module 'typescript'`;
- after `npm ci` at the repository root: all four journeys pass unchanged —
  standard-browser admission, lockdown gating and deep link, genuine Ed25519
  attestation admission, and replay/cross-exam/context-tampering rejection.

**Fix:** the workflow now runs `npm ci --no-audit --no-fund` at the repository
root before validation (and caches both lockfiles).

## 4. Verification evidence

| What was verified | Evidence |
| :--- | :--- |
| Genuine failure still emails | Run [46976321062](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46976321062) failed Version B; notification comment `7359595078` posted at 2026-12-02T21:39:34Z |
| Recovery emails when fixed | Run [46976849795](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46976849795) passed; recovery comment `7359685538` posted at 2026-12-02T21:43:18Z |
| Version B E2E operational again | Run [46976849795](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46976849795) — all validation steps green |
| Identical success stays quiet | Pull-request run [46977489098](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46977489098) completed successfully with **no** new comment |
| push/PR duplicate is suppressed | Push run [46978524553](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46978524553) was cancelled by the per-branch concurrency group; pull-request run [46978533208](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46978533208) completed successfully with **no** new comment |
| Comment count after all runs | 595 total = 593 pre-existing + exactly 2 new (one failure, one recovery) |
| Policy unit tests | `scripts/test-windows-validation-notify.mjs` — 38 checks passed |
| Repository suite | `npm test` — 249 suites passed, 0 failed, 13,000 individual checks passed |
| Lint | `npm run lint` — 0 errors (73 pre-existing warnings) |

The full report for each run remains available in the run's step summary and in
the `windows-validation-report-<run_id>-<attempt>` artifact.

## 5. Findings preserved (not falsely resolved)

- **Authenticode signature: Unsigned.** The installer is still unsigned. This is
  reported as `Unsigned` in every run and is not counted as a test failure.
  Resolving it requires an OV/EV code-signing certificate (or a managed signing
  service), its private key held as a protected CI secret, and a signing step in
  the Electron build (for example `CSC_LINK` / `CSC_KEY_PASSWORD`, or Azure
  Trusted Signing) with an RFC 3161 timestamp. No certificate exists in the
  repository, so this cannot be fixed by workflow logic alone.
- **Physical Windows workstation validation: NOT VERIFIED.** The suite runs on a
  GitHub-hosted `windows-latest` virtual machine. Closing this finding requires a
  manual operator to install the released build on a physical Windows PC,
  exercise installation, protocol launch, Secure Browser admission and
  uninstall, and attach dated evidence. A hosted runner cannot prove physical
  hardware behaviour.

Neither finding is hidden, and neither was changed by this work.

## 6. Files changed

- `.github/workflows/windows-secure-browser.yml` — root dependency install,
  per-branch concurrency, execution identity, report artifact, conditional
  notification step.
- `desktop/test/windows-e2e-validation.ps1` — structured JSON + markdown report,
  captured E2E output, non-zero exit on real failure, removed the unconditional
  PR comment.
- `scripts/windows-validation-notify.mjs` — new notification policy, legacy
  state reader, deduplication, comment publisher.
- `scripts/test-windows-validation-notify.mjs` — new policy and workflow-wiring
  tests.
- `.gitignore` — ignores `validation-output/`.

## 7. Deployment status

This change is CI/workflow-only. No application code or production
configuration changed, so no Vercel deployment is required or claimed. The
workflow's existing GitHub Release publishing behaviour is unchanged. Existing
security and validation coverage — installer integrity, SHA-256, Authenticode
reporting, NSIS install/uninstall, protocol registration, Electron startup,
single-instance/deep-link handling, Ed25519 attestation, replay rejection,
Version B and Version C candidate journeys, and physical-workstation reporting —
is preserved.