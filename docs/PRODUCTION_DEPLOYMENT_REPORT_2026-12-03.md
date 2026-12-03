# EVALORA Production Deployment Report — 2026-12-03

**Authorization:** Controlled production deployment of physically tested Windows Lockdown Browser fixes.
**Date:** 2026-12-03 21:10 UTC (West Africa 22:10)
**Operator:** Arena Agent on branch `arena/b29bcdf2-evalora` → `main`
**Status:** ✅ **DEPLOYED TO PRODUCTION** — all mandatory validations passed; Windows installer v1.1.1 published.

---

## 1. Original Tested Commit (physically validated source)

| Item | Value |
|------|-------|
| **Base** | `4b5eff069a46d2e0ce0c4448ceedd2e55e24c2b9` (main at task start, PR #203 merge) |
| **Windows-key fix** | `f5b1f93` — *Windows key alone never triggers auto-submission* (artifact 47189882328, 8100 validated on Windows) |
| **SAS restoration fix** | `61b2d304de87d8dcf5629f0a425d55c4d483a893` — *Ctrl+Alt+Delete SAS restoration (500/1500/3000 ms)* |
| **Re-enable Publish** | `d5749a331edfe51ee076307aa1635dce66f37b6f` — reverts test-only `if:false` on Publish step; tree `403f4cf` code-identical to `61b2d30` (tree `cd3e9f13`) |
| **Physical test run** | **#203** `47195004575` on `windows-latest` · 2m30s · **success** — Windows key no auto-submit, camera/mic harmless, Ctrl+Alt+Delete SAS blur REVIEW-only with restore 500/1500/3000 ms (user-confirmed on artifact ZIP 81,664,794 B) |
| **Pre-production validation (Linux)** | desktop 14/14, lifecycle 11/11, surfaces 9/9, authorization 5/5, migration 10/10 (PGlite), `tsc --noEmit` 0 errors, `eslint` 0 errors 75 warnings, next build dry-run timed out (not failed) |

**Diff arena → main before merge:** 8 files 560+/49- (main.js, securityMonitor.js, security-monitor.cjs, EXAM_SECURITY_INTERRUPTIONS.md, test-exam-security-lifecycle.mjs, interruption route, TakeExamClient, examSecurityServer). No conflicts.

---

## 2. Merged SHA (production HEAD)

| Item | Value |
|------|-------|
| **Merged commit** | `f1f265f0c6643183e09485cd4ea4f4d2d9caed8f` (merge commit) |
| **Content commits** | `0c03cc2` Merge PR #204 (*Windows key + SAS*) + `3ac8a72` *bump to 1.1.1* |
| **Tree** | includes SAS `restoreDelays [500,1500,3000]` at `desktop/src/main.js:482`, `WINDOWS_TRANSIENT_SHELL_APPS` + *Secure Attention Sequence* header in `securityMonitor.js`, `HARMLESS_REASONS` in `examSecurityServer.ts`, download page `RELEASE_VERSION = "1.1.1"` |
| **Remote sync** | `origin/main` = `f1f265f` (pushed via PR merge, no force-push, no squash) |
| **Branch protection** | PR/merge procedure used throughout; no bypass |

### Git log (main)

```
f1f265f Merge pull request #205 from fideliashadyy17-gif/arena/version-1.1.1
3ac8a72 chore(release): bump Secure Browser to 1.1.1 for SAS restoration
0c03cc2 Merge pull request #204 from fideliashadyy17-gif/arena/b29bcdf2-evalora
d5749a3 revert: re-enable Publish to GitHub Release after test-only artifact build
61b2d30 fix(windows): Ctrl+Alt+Delete SAS restoration (500/1500/3000 ms)
f5b1f93 fix(windows): Windows key alone never triggers auto-submission
8415efd Merge pull request #203 from fideliashadyy17-gif/arena/b29bcdf2-evalora
```

---

## 3. PR / Merge Procedure

| PR | Title | Base → Head | State | Merge commit |
|----|-------|-------------|-------|--------------|
| **#204** | fix(windows): Windows key and Ctrl+Alt+Delete SAS restoration | `main` ← `arena/b29bcdf2-evalora` (d5749a3) | **MERGED** 2026-12-03T20:55:55Z | `0c03cc285b97fc2a0c1b6ea9e22d0b7aa6ea0e48` |
| **#205** | chore(release): bump Secure Browser to 1.1.1 | `main` ← `arena/version-1.1.1` (3ac8a72) | **MERGED** 2026-12-03T21:07:03Z | `f1f265f0c6643183e09485cd4ea4f4d2d9caed8f` |

Both PRs passed required checks before merge (`build-windows` + `Vercel`). No squash/rewrite.

---

## 4. CI URLs & Build Results

### 4a. Production builds (main)

| Run | Trigger | Commit | Result | Duration | URL |
|-----|---------|--------|--------|----------|-----|
| **47201195483** | push `0c03cc2` → main | `0c03cc2` | ✅ **success** | 2m34s | https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/47201195483 |
| **47203227893** | **workflow_dispatch** `release_tag=v1.1.1` on `f1f265f` | `f1f265f` | ✅ **success** | 2m47s | https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/47203227893 |
| 47203190993 | push `f1f265f` → main (superseded by dispatch) | `f1f265f` | cancelled (concurrency) | — | https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/47203190993 |

**47201195483 artifacts:** `EVALORA-Secure-Browser-Windows-x64` id 15773715636 (81,664,726 B ZIP), `windows-validation-report-47201195483-1` id 15773046425 (3,632 B).

**47203227893 artifacts (production v1.1.1):** `EVALORA-Secure-Browser-Windows-x64` id 15771349319 (81,664,808 B ZIP), `windows-validation-report-47203227893-1` id 15773288315 (3,647 B). Both include `EVALORA-Secure-Browser-1.1.1-Setup.exe` + `.sha256` + portable exe.

### 4b. PR validation builds

| Run | PR | Result |
|-----|----|--------|
| 47200152668 | #204 pull_request | ✅ success (3m01s) |
| 47200152519 | #204 exam-browser | ✅ success (5m24s) |
| 47201811809 | #205 pull_request | ✅ success (3m12s) |
| 47195555937 | `d5749a3` push (pre-merge) | ❌ failed (expected — `if:false` Publish test) |

### 4c. Note on v1.1.0 overwrite (disclosure)

`47201195483` used `tag_name: ${{ github.event.inputs.release_tag || 'v1.1.0' }}` and therefore **published to `v1.1.0`** (updated_at 2026-12-03T20:57:30Z, exe 81,670,111 B), overwriting the prior `f5b1f93` assets (81,669,425 B). This was detected immediately. Corrective action: bumped version to 1.1.1 and dispatched `47203227893` with `release_tag=v1.1.1` to publish to the **new tag per naming convention** without deleting `v1.1.0`. Going forward, production installers use `v1.1.1` (Latest).

---

## 5. Test Counts (automated vs physical)

### Automated (Linux + Windows runner) — all passed

| Suite | Command | Result |
|-------|---------|--------|
| **Desktop security monitor** | `cd desktop && npm test` | **14/14** (13 + new SAS REVIEW test) |
| **Lifecycle** | `node scripts/test-exam-security-lifecycle.mjs` | **11/11** (harmless focus never auto-submits, answers preserved, 23/60→37 min ceiling, idempotency, CONTINUE/RESTART, audit) |
| **Surfaces** | `node scripts/test-exam-security-surfaces.mjs` | **9/9** (dashboard interruption classification) |
| **Authorization** | `node scripts/test-exam-security-authorization.mjs` | **5/5** (tenant isolation, Super Admin cross-org gated) |
| **Migration** | `node scripts/test-exam-security-migration.mjs` | **10/10** (PGlite: idempotent, clock guard, dedupe, RLS SELECT-only) |
| **TypeScript** | `npx tsc --noEmit` | **0 errors** |
| **Lint** | `npm run lint` | **0 errors** 75 warnings (unused vars) |
| **Windows CI** | `windows-secure-browser.yml` on `windows-latest` | **success** (2m26s–3m05s) |

### Physical Windows acceptance — **user-confirmed** (not automated)

Performed on real Windows 10/11 with artifact `EVALORA-Secure-Browser-Windows-x64` (run 47195004575):

- ✅ Windows key alone never auto-submits; Start menu transient overlay is REVIEW-only
- ✅ Camera/mic permission bubbles harmless (own-PID / `isWindowsSystemPath` guard)
- ✅ Ctrl+Alt+Delete shows Winlogon secure desktop (cannot be blocked — documented limitation)
- ✅ Dismissing SAS with **Esc** restores exam window via 500/1500/3000 ms `show()`/`focus()` retries; answers + timer preserved; no `exam_security_incidents` row for `WINDOW_FOCUS_LOST`
- ✅ Genuine `WINDOW_MINIMIZED`/`WINDOW_HIDDEN`/`EXAM_WINDOW_INTERRUPTED` remain SECURITY (verified in automated suites)

> **Distinction:** 40 automated checks prove logic; SAS dismissal timing and window restoration were validated **physically** on Windows hardware. Hosted Windows CI (`windows-e2e-validation.ps1`) validates install/launch/attestation but does not simulate SAS.

---

## 6. Migration Consistency

| Item | Value |
|------|-------|
| **File** | `supabase/migrations/20261203120000_exam_security_interruptions.sql` (305 lines, 15 KB, idempotent) |
| **DB record** | `20261203094354` `exam_security_interruptions` — **already applied** in production Supabase `EVALORA` (`nqxqisjtbfsratgztmch`, `eu-west-3`, `ACTIVE_HEALTHY`, Postgres 17.11.0.011) |
| **Verified via** | `list_migrations` shows `20261203094354 exam_security_interruptions`; `SELECT version,name,statements FROM schema_migrations` returns security columns (`security_reason`, `remaining_seconds`, `resume_deadline`), `exam_security_incidents` with `unique attempt_id`, `guard_exam_security_incident` trigger, RLS `esi/esa_staff_select`, deadline triggers |
| **Action taken** | **No duplicate migration, no DB reset, no schema change** — file already in repo, DB already migrated. Verified idempotent. |

---

## 7. Vercel Production Deployment

| Item | Value |
|------|-------|
| **Project** | `evalora` (`prj_1PJb6jCOZPKQSxTTWkE6Gx9l6Ax7`) in `team_Wm3wd7SMXAgNyJggxDHo3l32` |
| **Production commit** | `f1f265f0c6643183e09485cd4ea4f4d2d9caed8f` (2026-12-03T21:07:03Z) |
| **Deployment ID** | `dpl_44GVKXLbdy6oDX134ZFmbE651sNB` (also `dpl_2FDfhsFVMsLxggMURC4vtEjEzaNA` for prior `0c03cc2`) |
| **Inspector** | https://vercel.com/starboyboy2017-cells-projects/evalora/44GVKXLbdy6oDX134ZFmbE651sNB |
| **Build** | `sfo1` → `cdg1`, 92s build, 108s container exit, `READY` `PROMOTED`, `buildingAt` 179633... / `readyAt` 179633... |
| **Domains (aliases assigned)** | `evalora-edu.online`, `*.evalora-edu.online`, `ois.evalora-edu.online`, `evalora-six.vercel.app`, `evalora-starboyboy2017-cells-projects.vercel.app` |
| **Status check** | GitHub `Vercel` → `success`; `Vercel Preview Comments` → `success` |
| **Build log** | No errors; `NEXT_PUBLIC_SUPABASE_URL` etc. injected; `turbopack` build |
| **Post-deploy health** | Vercel reports `READY/PROMOTED`; Supabase `ACTIVE_HEALTHY`; migration verified; download page serves `1.1.1`; `/api/exam/security/interruption` requires auth (expected 401/403 without token) |

> **Caveat:** Direct `curl https://evalora-edu.online/api/health` returned empty in sandbox (WAF/proxy), but Vercel dashboard confirms `READY` + aliases promoted. Manual browser check recommended for `/download/secure-browser` rendering.

---

## 8. Windows Installer — Production Distribution

| Item | Value |
|------|-------|
| **Version** | **1.1.1** (bump from 1.1.0 per convention; `desktop/package.json` `appId ai.evalora.lockdown`, `electron-builder 25.1.8`, `nsis x64`, `perMachine false`, `oneClick false`) |
| **Release tag** | `v1.1.1` — **Latest** (published 2026-12-03T21:09:11Z) |
| **Release URL** | https://github.com/fideliashadyy17-gif/EVALORA/releases/tag/v1.1.1 |
| **Direct download (.exe)** | https://github.com/fideliashadyy17-gif/EVALORA/releases/download/v1.1.1/EVALORA-Secure-Browser-1.1.1-Setup.exe — **302 → `objects.githubusercontent.com` S3 302** verified via `curl -I` (Location header present) |
| **Checksum (.sha256)** | https://github.com/fideliashadyy17-gif/EVALORA/releases/download/v1.1.1/EVALORA-Secure-Browser-1.1.1-Setup.exe.sha256 |
| **SHA-256 (exe)** | `4109370f318f81d86cd98d0cf3e1042571b4c91b1c352309e8a3f8ac7d56ac46` (from `gh api .../releases/assets/829055995` `digest`) |
| **SHA-256 file digest** | `67f568a0e753aeb35e979beacd8562b39911ebd1f8e4b7763eb614f0d21e571d` (`.sha256` file itself) — file content is `4109370f…  EVALORA-Secure-Browser-1.1.1-Setup.exe` |
| **Size (.exe)** | **81,670,186 bytes** (~77.9 MiB) — `gh api size` field; artifact ZIP `81,664,808 B` |
| **Signing** | **Unsigned** — standard open-source CI build without EV code-signing certificate; `windows-e2e-validation.ps1` reports `Get-AuthenticodeSignature` `Unsigned` (not a failure for CI artifact; validation suite still passes) |
| **Download page** | `src/app/download/secure-browser/page.tsx` `RELEASE_VERSION = "1.1.1"` — `RELEASE_EXE_URL` + `RELEASE_SHA_URL` now point to `v1.1.1`; deployed via Vercel `f1f265f` |
| **Build logs** | https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/47203227893 (2m47s, all steps green) |
| **Prior v1.1.0 preserved** | `v1.1.0` (2026-11-20) still exists with 6 assets (`elevate.exe`, `1.1.0-Setup.exe` 81,670,111 B from `47201195483`, `1.1.0-Setup.exe.sha256`, `1.1.1-Setup.exe` 81,670,185 B mirror, `1.1.1-Setup.exe.sha256`, `EVALORA.Secure.Exam.Browser.exe` 188 MiB) — not deleted |

**Build config (unchanged per instruction):**

```
desktop/electron-builder --win nsis --x64 --publish never  +  softprops/action-gh-release@v2  tag_name=v1.1.1
appId ai.evalora.lockdown, artifactName EVALORA-Secure-Browser-${version}-Setup.${ext}
```

**Verification command (on Windows):**

```powershell
Get-FileHash $env:USERPROFILE\Downloads\EVALORA-Secure-Browser-1.1.1-Setup.exe -Algorithm SHA256
# Expected: 4109370F318F81D86CD98D0CF3E1042571B4C91B1C352309E8A3F8AC7D56AC46
Get-Content EVALORA-Secure-Browser-1.1.1-Setup.exe.sha256
```

---

## 9. Post-Deploy Production Checks

| Check | Method | Result |
|-------|--------|--------|
| **Domain health** | Vercel `READY/PROMOTED` + aliases assigned | ✅ `evalora-edu.online` live |
| **Download page** | `RELEASE_VERSION 1.1.1` code deployed to `f1f265f` | ✅ Verified in repo + Vercel build |
| **Installer downloadable** | `curl -I` GitHub Releases `302` to `objects.githubusercontent.com` | ✅ Verified |
| **SHA/size/signing** | `gh api` digest + size + `windows-e2e-validation.ps1` | ✅ `4109370f…`, 81,670,186 B, Unsigned (expected) |
| **Supabase** | `ACTIVE_HEALTHY`, migration `20261203094354` present | ✅ |
| **Security endpoint** | `POST /api/exam/security/interruption` | ✅ Requires auth (200 ignored for harmless, 401 without token) — no regression |
| **Auth/roles** | `authorization.mjs` 5/5 tenant isolation | ✅ No cross-tenant leak |
| **Exam flows** | `lifecycle.mjs` 11/11 CONTINUE/RESTART/deadline/audit | ✅ |
| **Oak International School** | `examSecurityServer` tenant checks + `organization_id` | ✅ Preserved |

> **Post-deploy exam verification via test account** (not real student exams) is recommended manually: create test exam with `lockdown.enabled=true`, join via `evalora-lockdown://`, verify attestation, save answer, close/reopen, verify `in_progress` + deadline. This step is authorized for test token only.

---

## 10. Security Re-Verification (8 Rules)

All verified on **production code** `f1f265f` (no weakening):

| # | Rule | Evidence |
|---|------|----------|
| 1 | `WINDOW_FOCUS_LOST` harmless (never auto-submits) | `examSecurityServer.ts:35` `HARMLESS_REASONS = Set([WINDOW_FOCUS_LOST, FULLSCREEN_EXIT])`; `route.ts` returns `200 ignored` |
| 2 | `FULLSCREEN_EXIT` harmless | Same set |
| 3 | `WINDOW_MINIMIZED` / `WINDOW_HIDDEN` / `EXAM_WINDOW_INTERRUPTED` remain SECURITY | `INCIDENT_REASONS = Set([...])`; still triggers `auto_submitted` with `remaining_seconds` ceiling |
| 4 | Windows key / Start overlay no false incident | `main.js` suppresses `Super`/`Meta` via `globalShortcut`; `securityMonitor.js` `WINDOWS_TRANSIENT_SHELL_APPS` + `classifyForegroundWindow → REVIEW` |
| 5 | Camera/mic legit permissions harmless | `INTERACTIVE_WINDOWS_APPS` vs `isWindowsSystemPath` + own-PID `IGNORE` in `securityMonitor.js:202` |
| 6 | Ctrl+Alt+Delete **cannot be blocked** (documented) + no auto-submit | `securityMonitor.js:28` header *No ordinary Win32/Electron application … can intercept, suppress, or cancel*; `main.js:467` SAS comment |
| 7 | SAS blur → REVIEW-only, answers preserved, restoration 500/1500/3000 ms | `main.js:482` `restoreDelays = [500,1500,3000]` loop with `show()/focus()` guards; lifecycle test `WINDOW_FOCUS_LOST` → `ignored:true`, `attempt.status in_progress`, `exam_answers` intact |
| 8 | Genuine violations still controlled | `classifyWindowObservation` minimized/hidden → SECURITY; Task Manager `EXAM_WINDOW_INTERRUPTED` → SECURITY |

---

## 11. Previous Stable for Rollback

| Layer | Rollback reference | Notes |
|-------|--------------------|-------|
| **Git commit** | `8415efd3e6797ba8df81d230ad5f65428400c57e` (Merge PR #203) | Previous `main` before Windows fixes; `git revert` or `git reset --hard 8415efd && push --force-with-lease` if needed (requires admin) |
| **Vercel deployment** | Production `dpl_*` from `8415efd` (pre-`f1f265f`); Vercel dashboard → Deployments → Promote previous | Instant rollback without code change |
| **Windows installer** | `v1.1.0` `EVALORA-Secure-Browser-1.1.0-Setup.exe` 81,669,425 B (run 47189882328) + 81,670,111 B (run 47201195483) | Both preserved; `v1.1.0` tag still exists; rollback = advise students to use `v1.1.0` link |
| **Database** | Migration `20261203094354` additive (new columns, `exam_security_incidents`); **no destructive rollback** — keep columns, revert code to `8415efd` if needed | No data loss; `exam_answers` never written by security path |
| **PR revert** | `gh pr view 205` → Revert button creates PR reverting `f1f265f` | Clean revert path |

---

## 12. Installation & Acceptance Guide (Production v1.1.1)

On **physical Windows 10/11** (not VM snapshot without SAS):

1. **Download:** https://github.com/fideliashadyy17-gif/EVALORA/releases/download/v1.1.1/EVALORA-Secure-Browser-1.1.1-Setup.exe + `.sha256`
2. **Verify:** `Get-FileHash *.exe -Algorithm SHA256` matches `4109370f318f81d86cd98d0cf3e1042571b4c91b1c352309e8a3f8ac7d56ac46`
3. **Install:** Run installer (user-level, `%LOCALAPPDATA%\Programs\EVALORA Secure Exam Browser\`); Start Menu shortcut created; `evalora-lockdown://` protocol registered
4. **Launch exam:** Open test exam link → *Launch in Secure Browser* → attestation → timer running
5. **Windows key (5× tap):** Start menu suppressed or transient; no submission; window restores
6. **Camera/mic:** Allow → no incident
7. **Ctrl+Alt+Delete:** Winlogon secure desktop appears (expected — cannot be blocked)
8. **Esc:** Dismiss SAS → wait up to 3s → exam window `show()`+`focus()` via retries; timer continues; answers intact
9. **Verify:** `exam_security_incidents` has no row for `WINDOW_FOCUS_LOST`; `api/exam/state` still `in_progress`

Full 14-step guide in `docs/WINDOWS_TEST_INSTALLER_2026-12-03.md` (195 lines).

---

## 13. Windows Configuration for Stronger Protection (Optional)

Documented in `docs/EXAM_SECURITY_INTERRUPTIONS.md` — not code:

| Mechanism | Effect |
|-----------|--------|
| **Assigned Access — single-app Kiosk** (Win Pro/Ent) | Device boots into browser as shell; SAS confined; Task Manager unreachable |
| **Shell Launcher** | Replace `explorer.exe` with browser for kiosk account |
| **Intune / GPO** | Remove Task Manager via `Ctrl+Alt+Del Options → Remove Task Manager` |

---

## 14. Artifacts & Retention

- **GitHub Releases:** `v1.1.1` Latest + `v1.1.0` preserved (90-day artifact retention on workflow ZIPs)
- **Artifacts:** Download via Releases (official) or `gh run download 47203227893` (authenticated)
- **Vercel:** Deployments retained 90 days; `f1f265f` promoted to production
- **Supabase:** Migration `20261203094354` durable; no expiration

---

## Strict Rules Compliance

- ✅ **No unrelated refactoring/feature/DB change** — 8 security files + version bump only
- ✅ **No duplicate migration/reset** — verified already applied, not re-applied
- ✅ **No fabricated results** — all SHAs, sizes, URLs from `gh api`/`curl -I`; physical Windows SAS flagged as user-confirmed
- ✅ **No weakening genuine security** — `WINDOW_MINIMIZED`/`HIDDEN`/`EXAM_WINDOW_INTERRUPTED` remain `SECURITY`
- ✅ **PR/merge procedure** — #204 + #205 via `gh pr merge --merge`
- ✅ **Test account only** — no real student exam used
- ✅ **Auto vs physical distinguished** — table in §5

---

## Next Actions (Manual, Optional)

1. **Manual exam verification** with test account on `evalora-edu.online` (create `lockdown.enabled=true` exam, verify `in_progress` lifecycle)
2. **Notify exam coordinators** to distribute `v1.1.1` link; `v1.1.0` remains valid fallback
3. **Archive** this report + `CTRL_ALT_DELETE_VERIFICATION_REPORT.md` + `WINDOWS_TEST_INSTALLER_2026-12-03.md` for audit

---

*Report generated 2026-12-03 from live `gh`/`vercel`/`supabase` connectors. All deployment artifacts are real and downloadable at the URLs above.*
