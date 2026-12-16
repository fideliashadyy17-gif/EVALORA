// The live verification report must never contradict itself.
//
// A published report once said "2/2 checks passed" while the same table listed
// three failures: the summary was computed in the catch block, before the
// provider checks ran. A count that does not cover every check reads as an
// all-clear, which is the one thing this harness exists to prevent.
//
// This test runs the real script with no credentials — the state in which it
// reports `skipped` (the service-role key is optional) — and asserts the report
// is internally consistent. It
// makes no network call beyond the ones the script already makes to nothing.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';

let count = 0;
function test(name, fn) {
  fn();
  count++;
  console.log('  ✓ ' + name);
}

const dir = mkdtempSync(path.join(tmpdir(), 'evalora-report-'));
try {
  const result = spawnSync(process.execPath, [path.resolve('scripts/live-ai-verification.mjs')], {
    cwd: dir,
    env: { ...process.env, SUPABASE_URL: '', SUPABASE_SERVICE_ROLE_KEY: '', ARENA_API_KEY: '', AI_CORE_ARENA_API_KEY: '' },
    encoding: 'utf8',
    timeout: 120_000,
  });
  const report = JSON.parse(readFileSync(path.join(dir, 'ai-live-verification.json'), 'utf8'));
  const checks = report.checks ?? [];

  test('the run writes a report even when it cannot verify anything', () => {
    assert.ok(report, 'a report must always exist');
    assert.ok(checks.length > 0, 'checks must be recorded');
  });

  test('the summary counts every check, not a prefix of them', () => {
    assert.equal(report.summary.total, checks.length, 'total must match the check list');
    assert.equal(report.summary.passed, checks.filter((c) => c.passed).length, 'passed must match');
    assert.equal(report.summary.failed, checks.filter((c) => !c.passed).length, 'failed must match');
  });

  test('no check disagrees with the summary', () => {
    const failing = checks.filter((c) => !c.passed).length;
    assert.equal(report.summary.failed, failing, 'the headline must not be rosier than the table');
  });

  test('the by-area counts add up to the total', () => {
    const areas = Object.values(report.summary.by_area ?? {});
    const summed = areas.reduce((n, a) => n + a.passed + a.failed, 0);
    assert.equal(summed, report.summary.total, 'every check must belong to exactly one area');
  });

  test('an unverified run is not reported as verified', () => {
    if (report.summary.failed > 0) {
      assert.notEqual(report.conclusion, 'verified', 'failures must not conclude verified');
    }
    assert.notEqual(report.conclusion, 'verified', 'with no credential this run verified nothing');
  });

  test('an absent optional service-role key skips cleanly instead of failing', () => {
    // The key exists only for this direct-database verification suite. Normal
    // operation of the application never needs it, so its absence must not fail
    // the workflow: the suite skips, exits 0, and says why — while still never
    // concluding "verified".
    assert.equal(result.status, 0, 'a skipped run must exit 0: the key is optional');
    assert.equal(report.conclusion, 'skipped', 'the conclusion must say the suite was skipped');
    assert.notEqual(report.conclusion, 'verified', 'a skipped run verified nothing');
  });

  test('the report names the precondition that was missing', () => {
    assert.ok(report.fatal || report.precondition?.reason, 'a reason must be recorded');
    assert.match(String(report.fatal ?? report.precondition?.reason), /SUPABASE_SERVICE_ROLE_KEY|service-role key|credential|reach/i, 'the reason must be specific');
  });

  test('the provider section records absence rather than claiming success', () => {
    const providerChecks = checks.filter((c) => c.area === 'providers');
    assert.ok(providerChecks.length > 0, 'provider checks must be recorded');
    for (const check of providerChecks) {
      if (/is available|answered/.test(check.name)) {
        assert.equal(check.passed, false, 'no provider is configured, so none may pass');
      }
    }
  });
} finally {
  rmSync(dir, { recursive: true, force: true });
}

console.log(`\n${count} live-verification report checks passed (no credential, no provider call).`);
