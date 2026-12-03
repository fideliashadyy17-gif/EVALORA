const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
  REASONS,
  classifyWindowInterruption,
  shouldCoalesce,
  createSecurityOutbox,
} = require('../src/securityMonitor.js');

let passed = 0;
function ok(name, fn) {
  fn();
  passed += 1;
  console.log(`  ✓ ${name}`);
}

ok('a visible lockdown window losing focus is a supported interruption', () => {
  assert.equal(
    classifyWindowInterruption({ armed: true, focused: false, visible: true, minimized: false }),
    REASONS.FOCUS_LOST,
  );
});

ok('minimization and hiding are distinct native outcomes', () => {
  assert.equal(classifyWindowInterruption({ armed: true, minimized: true }), REASONS.MINIMIZED);
  assert.equal(classifyWindowInterruption({ armed: true, visible: false }), REASONS.HIDDEN);
});

ok('full-screen exit is reported only when the native signal occurred', () => {
  assert.equal(
    classifyWindowInterruption({ armed: true, focused: true, visible: true, fullscreenExit: true }),
    REASONS.FULLSCREEN_EXIT,
  );
});

ok('an unarmed, closing, or still-focused window produces no incident', () => {
  assert.equal(classifyWindowInterruption({ armed: false, focused: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, exiting: true, focused: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true }), null);
});

ok('network connectivity is not an input and cannot manufacture an incident', () => {
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true, online: false }), null);
  assert.equal(classifyWindowInterruption({ armed: true, focused: true, visible: true, network: 'offline' }), null);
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

ok('main process wires native window events and DPAPI-protected delivery, not a fabricated gesture', () => {
  const main = fs.readFileSync(path.join(__dirname, '../src/main.js'), 'utf8');
  const preload = fs.readFileSync(path.join(__dirname, '../src/preload.js'), 'utf8');
  assert.match(main, /mainWindow\.on\("blur"/);
  assert.match(main, /mainWindow\.on\("minimize"/);
  assert.match(main, /mainWindow\.on\("hide"/);
  assert.match(main, /mainWindow\.on\("leave-full-screen"/);
  assert.match(main, /security-outbox\.dpapi/);
  assert.match(main, /safeStorage\.encryptString/);
  assert.match(main, /\/api\/exam\/security\/interruption/);
  assert.doesNotMatch(main, /THREE_FINGER_GESTURE/);
  assert.doesNotMatch(main, /navigator\.onLine|net\.isOnline/);
  assert.match(preload, /armSecurity/);
  assert.match(preload, /onSecurityEvent/);
});

console.log(`\n${passed} native security-monitor checks passed.`);