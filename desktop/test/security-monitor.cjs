const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  REASONS,
  OBSERVATION,
  classifyWindowObservation,
  classifyWindowInterruption,
  classifyForegroundWindow,
  shouldCoalesce,
  createSecurityOutbox,
  WINDOWS_TRANSIENT_SHELL_APPS,
} = require('../src/securityMonitor.js');

let passed = 0;
function ok(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

// Minimization/hiding are the only window states that prove the secure
// window is gone and may trigger automatic submission. Bare focus loss and
// full-screen exit are deliberately REVIEW-only: a camera/mic permission
// bubble, OS authorization dialog or legitimate notification must never
// destroy an examination.
ok('a visible lockdown window losing focus is recorded for review, not automatic submission', () => {
  assert.equal(
    classifyWindowInterruption({ armed: true, focused: false, visible: true, minimized: false }),
    null,
  );
  const obs = classifyWindowObservation({ armed: true, focused: false, visible: true, minimized: false });
  assert.equal(obs.action, OBSERVATION.REVIEW);
  assert.equal(obs.reason, REASONS.FOCUS_LOST);
});

ok('minimization and hiding are distinct native outcomes that trigger security submission', () => {
  assert.equal(classifyWindowInterruption({ armed: true, minimized: true }), REASONS.MINIMIZED);
  assert.equal(classifyWindowObservation({ armed: true, minimized: true }).action, OBSERVATION.SECURITY);
  assert.equal(classifyWindowInterruption({ armed: true, visible: false }), REASONS.HIDDEN);
  assert.equal(classifyWindowObservation({ armed: true, visible: false }).action, OBSERVATION.SECURITY);
});

ok('full-screen exit is recorded for review, not automatic submission', () => {
  assert.equal(
    classifyWindowInterruption({ armed: true, focused: true, visible: true, fullscreenExit: true }),
    null,
  );
  const obs = classifyWindowObservation({ armed: true, focused: true, visible: true, fullscreenExit: true });
  assert.equal(obs.action, OBSERVATION.REVIEW);
  assert.equal(obs.reason, REASONS.FULLSCREEN_EXIT);
});

ok('an unarmed, closing, or still-focused window produces no incident', () => {
  assert.equal(classifyWindowInterruption({ armed: false, focused: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, exiting: true, focused: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true }), null);
  assert.equal(classifyWindowObservation({ armed: false, focused: false }).action, OBSERVATION.IGNORE);
});

ok('network connectivity is not an input and cannot manufacture an incident', () => {
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true, online: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true, network: 'offline' }), null);
  assert.equal(classifyWindowObservation({ armed: true, focused: true, visible: true, online: false }).action, OBSERVATION.IGNORE);
});

ok('CRITICAL: pressing Windows key alone, Start menu, or transient shell overlay is NEVER auto-submission', () => {
  // A single Windows-key press shows the Start menu as a transient shell
  // overlay. It must be REVIEW, not SECURITY — a key press is not proof.
  // The blur itself is already REVIEW (tested above). The foreground probe
  // must also treat shell hosts as REVIEW.
  for (const proc of [
    'StartMenuExperienceHost.exe',
    'ShellExperienceHost.exe',
    'SearchHost.exe',
    'Explorer.exe', // taskbar/Start on Win10
    'ApplicationFrameHost.exe',
  ]) {
    const result = classifyForegroundWindow(
      { available: true, pid: 9999, process: proc, path: `C:\\Windows\\SystemApps\\${proc}` },
      1234,
    );
    assert.equal(result.action, OBSERVATION.REVIEW, `expected REVIEW for ${proc}`);
    assert.equal(result.reason, 'WINDOWS_SHELL_OVERLAY');
    assert.equal(result.classification, 'transient_system_ui');
  }
  // Direct shell-overlay set exposure
  assert.ok(WINDOWS_TRANSIENT_SHELL_APPS.has('explorer.exe'));
  assert.ok(WINDOWS_TRANSIENT_SHELL_APPS.has('startmenuexperiencehost.exe'));

  // Accidental Windows key during exam: same result
  const accidentalBlur = classifyWindowObservation({ armed: true, focused: false, visible: true, minimized: false });
  assert.equal(accidentalBlur.action, OBSERVATION.REVIEW);
  assert.equal(classifyWindowInterruption({ armed: true, focused: false, visible: true, minimized: false }), null);

  // Start menu appearing over exam: REVIEW
  const startMenuForeground = classifyForegroundWindow(
    { available: true, pid: 5000, process: 'StartMenuExperienceHost.exe', path: 'C:\\Windows\\SystemApps\\Microsoft.Windows.StartMenuExperienceHost_cw5n1h2txyewy\\StartMenuExperienceHost.exe' },
    1234,
  );
  assert.equal(startMenuForeground.action, OBSERVATION.REVIEW);

  // Return to exam after harmless interaction: no incident was created, so
  // the window is simply refocused with answers preserved — no SECURITY.
  const refocused = classifyWindowObservation({ armed: true, focused: true, visible: true, minimized: false });
  assert.equal(refocused.action, OBSERVATION.IGNORE);
});

ok('confirmed unauthorized external application access remains SECURITY', () => {
  // A real bypass — Chrome, VS Code, etc. with non-Windows path — is SECURITY.
  const chrome = classifyForegroundWindow(
    { available: true, pid: 555, process: 'chrome.exe', path: 'C:\\Program Files\\Google\\Chrome\\chrome.exe' },
    1234,
  );
  assert.equal(chrome.action, OBSERVATION.SECURITY);
  assert.equal(chrome.classification, 'unauthorized_application');
  // Known interactive Windows tool is also SECURITY (Task Manager etc.)
  assert.equal(
    classifyForegroundWindow({ available: true, pid: 444, process: 'Taskmgr.exe', path: 'C:\\Windows\\System32\\Taskmgr.exe' }, 1234).action,
    OBSERVATION.SECURITY,
  );
});

ok('confirmed actual exit from secure environment remains SECURITY', () => {
  assert.equal(classifyWindowInterruption({ armed: true, minimized: true }), REASONS.MINIMIZED);
  assert.equal(classifyWindowInterruption({ armed: true, visible: false }), REASONS.HIDDEN);
  // External app also SECURITY (already proven above)
  assert.equal(
    classifyForegroundWindow({ available: true, pid: 777, process: 'chrome.exe', path: 'C:\\Program Files\\Google\\Chrome\\chrome.exe' }, 1234).action,
    OBSERVATION.SECURITY,
  );
});

ok('duplicate native signals are coalesced only for the same reason', () => {
  const first = { reason: REASONS.FOCUS_LOST, at: 1000 };
  assert.equal(shouldCoalesce(first, { reason: REASONS.FOCUS_LOST, at: 1500 }), true);
  assert.equal(shouldCoalesce(first, { reason: REASONS.MINIMIZED, at: 1500 }), false);
  assert.equal(shouldCoalesce(first, { reason: REASONS.FOCUS_LOST, at: 3000 }), false);
});

ok('outbox delivery is idempotent by event id and survives serialization', () => {
  const box = createSecurityOutbox();
  const event = { id: 'event-1', attemptId: 'attempt-1', token: 'token-1', reason: REASONS.FOCUS_LOST };
  assert.equal(box.add(event), true);
  assert.equal(box.add(event), false);
  assert.equal(box.size(), 1);
  const restored = createSecurityOutbox();
  restored.restore(JSON.parse(JSON.stringify(box.toJSON())));
  assert.equal(restored.has('event-1'), true);
  assert.equal(restored.ack('event-1'), true);
  assert.equal(restored.size(), 0);
});

ok('outbox drops only after acknowledgement and bounds repeated failures', () => {
  const box = createSecurityOutbox({ maxAttempts: 2 });
  box.add({ id: 'event-2', attemptId: 'attempt-1', token: 'token-1', reason: REASONS.HIDDEN });
  assert.equal(box.markAttempt('event-2').attempts, 1);
  assert.equal(box.markAttempt('event-2'), null);
  assert.equal(box.size(), 0);
});

ok('confirmed external application is security, Windows system dialogs are review-only', () => {
  // Own process (permission bubble owned by the Secure Browser) must never sanction.
  assert.equal(classifyForegroundWindow({ available: true, pid: 1234, process: 'EVALORA-Secure-Browser.exe', path: 'C:\\EVALORA\\app.exe' }, 1234).action, OBSERVATION.IGNORE);
  // Unknown Windows-owned surface (e.g. permission dialog with no readable owner) is review-only.
  assert.equal(classifyForegroundWindow({ available: true, pid: 666, process: 'unknown', path: 'C:\\Windows\\System32\\consent.exe' }, 1234).action, OBSERVATION.REVIEW);
  assert.equal(classifyForegroundWindow(null, 1234).action, OBSERVATION.REVIEW);
});

ok('CRITICAL: Ctrl+Alt+Delete (Secure Attention Sequence) never auto-submits — blur is REVIEW and restoration is attempted', () => {
  // SAS is handled at kernel/Winlogon; no ordinary app can intercept it.
  // The resulting blur → WINDOW_FOCUS_LOST must be REVIEW, never SECURITY.
  const sasBlur = classifyWindowObservation({ armed: true, focused: false, visible: true, minimized: false });
  assert.equal(sasBlur.action, OBSERVATION.REVIEW);
  assert.equal(sasBlur.reason, REASONS.FOCUS_LOST);
  assert.equal(classifyWindowInterruption({ armed: true, focused: false, visible: true, minimized: false }), null, 'SAS blur must not be SECURITY');

  // Dismissing the secure desktop (Esc) and returning to exam: no incident
  const returned = classifyWindowObservation({ armed: true, focused: true, visible: true, minimized: false });
  assert.equal(returned.action, OBSERVATION.IGNORE);

  // If candidate instead selects Task Manager via SAS, that IS security
  const taskMgr = classifyForegroundWindow(
    { available: true, pid: 999, process: 'Taskmgr.exe', path: 'C:\\\\Windows\\\\System32\\\\Taskmgr.exe' }, 1234,
  );
  assert.equal(taskMgr.action, OBSERVATION.SECURITY);
  assert.equal(taskMgr.reason, REASONS.INTERRUPTED);

  // Monitor and main must document the SAS limitation truthfully
  const monitor = fs.readFileSync(path.join(__dirname, '../src/securityMonitor.js'), 'utf8');
  assert.match(monitor, /Secure Attention Sequence/i);
  assert.match(monitor, /No ordinary/i);
  assert.match(monitor, /can[\s\S]*intercept[\s\S]*suppress|intercept.*suppress/i);
  assert.match(monitor, /Ctrl\+Alt\+Delete/i);

  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  assert.match(main, /Secure Attention Sequence/i);
  assert.match(main, /No ordinary/i);
  assert.match(main, /cannot intercept|can.*intercept/i);
  // Restoration must retry (500, 1500, 3000) for SAS dismissal delay
  assert.match(main, /restoreDelays/);
  assert.match(main, /500/);
  assert.match(main, /1500/);
  assert.match(main, /3000/);
  assert.match(main, /mainWindow\.show\(\)/);
  assert.match(main, /mainWindow\.focus\(\)/);
});

ok('main process wires native window events, suppresses Windows key, and DPAPI-protected delivery — no fabricated gesture', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  const monitor = fs.readFileSync(path.join(__dirname, '../src/securityMonitor.js'), 'utf8');
  assert.match(main, /mainWindow\.on\("blur"/);
  assert.match(main, /mainWindow\.on\("minimize"/);
  assert.match(main, /mainWindow\.on\("hide"/);
  assert.match(main, /mainWindow\.on\("leave-full-screen"/);
  // Windows key suppression: Super/Meta registered so Start menu never appears
  assert.match(main, /"Super"/);
  assert.match(main, /"Meta"/);
  assert.match(main, /globalShortcut\.register/);
  assert.match(main, /Super.*SECURITY|Windows key alone must NEVER/i);
  assert.match(main, /security-outbox\.dpapi/);
  assert.match(main, /safeStorage\.encryptString/);
  assert.match(main, /\/api\/exam\/security\/interruption/);
  assert.doesNotMatch(main, /THREE_FINGER_GESTURE/);
  assert.doesNotMatch(monitor, /THREE_FINGER_GESTURE/);
  assert.doesNotMatch(main, /navigator\.onLine|net\.isOnline/);
  // Monitor must contain the Windows shell overlay guard
  assert.match(monitor, /WINDOWS_TRANSIENT_SHELL_APPS/);
  assert.match(monitor, /WINDOWS_SHELL_OVERLAY/);
  assert.match(monitor, /Windows key alone/i);
  assert.match(preload, /armSecurity/);
  assert.match(preload, /onSecurityEvent/);
});

console.log(`\n${passed} native security-monitor checks passed.`);
