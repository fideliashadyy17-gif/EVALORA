# Examination security interruptions and administrator recovery

## What is detected on Windows

EVALORA Secure Exam Browser 1.1.0 observes the **native Electron/Windows window state**:

| Native observation | Incident reason | Handling |
| --- | --- | --- |
| The examination window is minimized | `WINDOW_MINIMIZED` | Automatic security submission |
| The examination window is hidden | `WINDOW_HIDDEN` | Automatic security submission |
| A confirmed external application owns the foreground window | `EXAM_WINDOW_INTERRUPTED` | Automatic security submission |
| The examination window loses foreground focus | `WINDOW_FOCUS_LOST` | Logged for review only |
| The window leaves full-screen mode | `FULLSCREEN_EXIT` | Logged for review only |

Only states that prove the secure window is no longer available (minimized, hidden, or an explicitly confirmed unauthorized foreground application such as a browser, Task Manager, Command Prompt, or PowerShell) trigger automatic submission. A bare `blur` or `leave-full-screen` — which can be a camera/microphone permission bubble, OS authorization dialog, legitimate notification, initialization dialog, **Windows key / Start menu**, or other transient system overlay — is **not** an automatic violation: the server never receives it as a security event and no answer is discarded. Suspicious but unverifiable events remain in the integrity-review channel.

> **Windows-key policy:** Pressing the Windows key alone is not cheating. Accidental Windows-key activation is not cheating. Displaying the Windows Start menu, or any temporary Windows interface appearing over the examination, is not sufficient evidence of cheating and never triggers automatic submission. A key press is not proof. A system interface is not proof. Automatic submission requires verified evidence of an actual security violation: the secure window is minimized/hidden, or a confirmed external unauthorized application owns the foreground.

A Windows precision-touchpad three-finger swipe commonly changes the foreground window, opens Task View, or minimizes the foreground window. When that happens to the lockdown window, the native `blur` / `minimize` / `hide` event is what EVALORA records; only those that produce a provable window exit become a security incident. A transient overlay that leaves the window visible is not a violation — the candidate can return and continue with answers preserved.

### Ctrl+Alt+Delete (Secure Attention Sequence)

Pressing **Ctrl+Alt+Delete** invokes the Windows Secure Attention Sequence (SAS). This is handled by the kernel and Winlogon on a dedicated secure desktop and presents options such as Lock, Switch user, Sign out, and Task Manager.

**What an ordinary Windows application can and cannot do:**

- **Cannot intercept, suppress, or cancel** the SAS. No Win32/Electron application — even with `kiosk: true`, `alwaysOnTop: true`, `frame: false`, `fullscreen`, or `globalShortcut` registration — can prevent Winlogon from taking foreground. This is a deliberate OS security boundary to ensure a user can always reach Task Manager / Lock. EVALORA does not claim otherwise and does not attempt an unsafe keyboard hook to fake it.
- **Can observe the resulting window state.** Pressing Ctrl+Alt+Delete itself causes only a `blur` / `WINDOW_FOCUS_LOST`, which EVALORA treats as **REVIEW-only** (logged for integrity review, never an automatic submission). The examination window stays intact, answers remain preserved, and no incident is created.
- **Can attempt to restore focus.** If the candidate dismisses the secure desktop with `Esc` or without choosing an app, the browser retries focus at 500 ms, 1500 ms, and 3000 ms (`mainWindow.show()` + `mainWindow.focus()` guarded by visible/not-minimized/not-focused). The student returns to the same active examination page and can continue with all saved answers.
- **Cannot prevent Task Manager if the candidate selects it.** Choosing Task Manager / another app from the SAS menu is a genuine departure from the secure environment. It is subject to existing security controls when foreground probing is available (`EXAM_WINDOW_INTERRUPTED` / `WINDOW_MINIMIZED` / `WINDOW_HIDDEN`). The event remains recorded for review.

**Stronger prevention requires OS-level configuration, not an application workaround:**

| Mechanism | What it does | When to use |
| --- | --- | --- |
| **Windows Assigned Access / Kiosk — single-app** (Settings → Accounts → Other users → Assigned access, or via Intune/MDM `AssignedAccess` CSP) | The device boots directly into EVALORA Secure Exam Browser as the only available shell; the SAS Task Manager path is confined by policy. The user cannot reach Explorer or arbitrary apps. | Dedicated exam labs, managed Windows 10/11 Pro/Enterprise/Education devices. Recommended for high-stakes in-person exams. |
| **Shell Launcher + custom shell** | Replaces `explorer.exe` with the exam browser for the kiosk account. | Similar to Assigned Access; requires Enterprise/Education. |
| **Intune / Group Policy hardening** | Disables Task Manager (`Ctrl+Alt+Del` → Task Manager), registry editor, etc., via `User Configuration → Administrative Templates → System → Ctrl+Alt+Del Options`. | Managed organizational devices where full kiosk is not desired but Task Manager should be unavailable during exams. |

These are OS deployments, not code changes in this repository. Without them, EVALORA provides detection + restoration + review, not hardware-enforced blocking of the SAS screen.

### Explicit limitation

**Windows and Electron do not expose a supported API that identifies a three-finger touchpad gesture.** EVALORA therefore does not claim to recognise the gesture itself and never writes `THREE_FINGER_GESTURE`. It records the resulting native window interruption. A gesture that produces no observable window interruption is not detectable by this application. A user who performs a gesture that the OS handles without changing the examination window will not generate an incident.

**Windows does not allow an ordinary application to block Ctrl+Alt+Delete.** See the section above. Any claim to the contrary would be unsafe and is not made by this implementation.

Camera, microphone, screen-share/capture permission grants, browser/OS authorization dialogs, legitimate notifications, initialization dialogs, normal media activation, and the Windows Start menu / transient shell overlays (StartMenuExperienceHost, SearchHost, ShellExperienceHost, Explorer taskbar surface) never cause automatic submission: they are either owned by the Secure Browser process itself (ignored) or appear as an ambiguous Windows-owned foreground surface (review-only). The classifier explicitly treats `C:\Windows\…` system surfaces without a known interactive application as review-only.

The main process sends only confirmed security events even if the renderer is throttled or the page remains visible. The renderer also sends an idempotent fallback with the same event id. The event queue is encrypted with Electron `safeStorage` (Windows DPAPI) before it is written to the user-data directory and is retried after transient network failures. A network outage by itself is not a security event: the classifier has no network input, and the presence/connection-pause and expiry-sweep paths never create security incidents.

## Server-authoritative procedure

`POST /api/exam/security/interruption` accepts the attempt id, its existing access token, a UUID event id, and one of the reasons above. The server:

1. resolves the attempt by id **and** access token;
2. ignores an already-closed attempt, a paused attempt, or an attempt whose clock deadline has already passed;
3. computes the deadline from server state (including an administrator-restored security deadline, if any);
4. computes whole remaining seconds with a ceiling, so rounding never takes a second away;
5. grades only answers already persisted, then conditionally changes `in_progress` to `auto_submitted` with `security_reason`, `security_submitted_at`, `security_remaining_seconds`, and the last reported question;
6. inserts one incident per attempt (unique `attempt_id`); repeated native/renderer signals update `event_count`;
7. marks the candidate submitted and appends an `exam_result_events` row with `reason: security_interruption`.

The database trigger from migration 0063 still rejects ordinary premature automatic submission. The only early automatic closure it permits is a complete server-written security record (`security_reason`, `security_submitted_at`, and `security_remaining_seconds`).

Answers are not deleted or rewritten by the security procedure. The server remains authoritative for saved answers, submission status, and time.

## Administrator recovery

Both dashboards show the incident list with student, examination, reason, attempt status/number, submission time, remaining time, and resolution state:

- **Organization Admin:** examination detail page, requiring `proctoring.manage` in the active organization. The incident organization must equal the active workspace.
- **Super Admin:** examination monitoring page, requiring `requireSuperAdmin()`. Cross-organization access is intentional; every audit row carries the incident's organization.

### CONTINUE EXAM

- Requires explicit confirmation and an open incident.
- Restores the **same** attempt, answers, question order, start, and attempt number.
- Sets a dedicated `security_deadline_at = server_now + remaining_seconds_at_security_submission`.
- Clears `submitted_at`, marks the attempt `in_progress`, and increments `security_resume_count`.
- Clears lockdown verification so the candidate must re-enter through the Secure Exam Browser and produce a fresh attestation; restrictions are re-armed by the client.

Example: an interruption at 23 minutes of a 60-minute paper records 2,220 seconds (37 minutes). If an administrator continues it ten minutes later, the new deadline is ten minutes later plus exactly 37 minutes. Refreshing, reconnecting, or reopening does not restore the old deadline.

The security-resume deadline is used by state, save, submit, presence, messages, LiveKit admission, monitoring, and the expiry sweep. A genuine later start/extension change clears the one-time override.

### RESTART EXAM

- Requires a separate explicit confirmation.
- Creates a new `exam_attempts` row (`attempt_number + 1`, `previous_attempt_id`, new access token, new start).
- Leaves the old attempt, answers, incident, and `exam_security_actions` / `audit_logs` history intact.
- Marks the incident `restarted` and points `resolution_attempt_id` at the new attempt.

Students have no write policy on `exam_security_incidents` or `exam_security_actions`; all mutations go through server routes that enforce RBAC and tenant scope. Both recovery actions also write an `audit_logs` row containing actor, organization, student, examination, affected attempt, resulting attempt, action, and remaining time.

## Verification

```bash
node scripts/test-exam-security-migration.mjs       # real PostgreSQL (PGlite)
node scripts/test-exam-security-lifecycle.mjs        # actual server modules
node scripts/test-exam-security-authorization.mjs    # RBAC / tenant / student denial
cd desktop && npm test                               # native classifier + outbox + wiring
```

The migration suite proves idempotency, the original clock guard, the security-only early-closure exception, exact resume-deadline precedence, per-attempt incident deduplication, tenant integrity, and the absence of authenticated write policies. The lifecycle suite proves the 23/60 → 37-minute case, answer preservation, event/incident idempotency, cross-tenant denial, both recovery actions, and audit records. The authorization suite proves a student cannot invoke either action. The desktop suite proves network state is not an input and that no `THREE_FINGER_GESTURE` claim exists in the native layer.

Physical Windows hardware/gesture validation remains manual. Hosted Windows CI validates installation, launch, protocol handling, and attestation; it must not be represented as proof of a physical touchpad gesture.