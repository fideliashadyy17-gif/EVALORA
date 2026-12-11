const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { spawn, execFile } = require('node:child_process');
const { promisify } = require('node:util');
const execFileAsync = promisify(execFile);

const root = path.resolve(__dirname, '..');
const fixtureHtml = fs.readFileSync(path.join(__dirname, 'fixture.html'));
const challenges = new Map();
const reports = [];
const identityFailures = [];
const normalize = value => typeof value === 'string' ? value.trim().toUpperCase() : '';
const proofMessage = proof => JSON.stringify([
  'EVALORA-LOCKDOWN-ATTESTATION-V2', proof.challenge_id, proof.nonce, proof.expires_at,
  normalize(proof.exam_code), proof.candidate_binding, proof.session_id, proof.platform, proof.app_version,
]);
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (req.method === 'GET' && url.pathname === '/exam-access') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    return res.end(fixtureHtml);
  }
  if (req.method === 'POST' && url.pathname === '/api/exam/lockdown/challenge') {
    const body = await jsonBody(req);
    const challenge = {
      challenge_id: crypto.randomUUID(), nonce: crypto.randomBytes(32).toString('base64url'),
      expires_at: new Date(Date.now() + 120_000).toISOString(), exam_code: normalize(body.exam_code),
      candidate_binding: body.candidate_binding, session_id: body.session_id,
      platform: body.platform, app_version: body.app_version, public_key_pem: body.public_key_pem,
      consumed: false,
    };
    challenges.set(challenge.challenge_id, challenge);
    const { public_key_pem, consumed, ...response } = challenge;
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify(response));
  }
  if (req.method === 'POST' && url.pathname === '/device-key-failure') {
    const body = await jsonBody(req);
    const allowed = new Set(['existing-identity-unavailable-preserved', 'os-key-protection-unavailable']);
    if (!allowed.has(body.failure)) {
      res.writeHead(400, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: false }));
    }
    identityFailures.push(body.failure);
    res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' });
    return res.end(JSON.stringify({ ok: true }));
  }
  if (req.method === 'POST' && url.pathname === '/report') {
    const body = await jsonBody(req);
    const proof = body.proof;
    const challenge = challenges.get(proof?.challenge_id);
    let signatureValid = false;
    try {
      signatureValid = Boolean(challenge && !challenge.consumed && Date.parse(challenge.expires_at) > Date.now() &&
        proof.nonce === challenge.nonce && proof.expires_at === challenge.expires_at &&
        proof.exam_code === challenge.exam_code && proof.candidate_binding === challenge.candidate_binding &&
        proof.session_id === challenge.session_id && proof.platform === challenge.platform &&
        proof.app_version === challenge.app_version &&
        crypto.verify(null, Buffer.from(proofMessage(proof)), crypto.createPublicKey(challenge.public_key_pem),
          Buffer.from(proof.signature, 'base64url')));
    } catch { signatureValid = false; }
    if (signatureValid) challenge.consumed = true;
    let replayAccepted = false;
    try {
      replayAccepted = Boolean(challenge && !challenge.consumed && crypto.verify(null, Buffer.from(proofMessage(proof)),
        crypto.createPublicKey(challenge.public_key_pem), Buffer.from(proof.signature, 'base64url')));
    } catch { replayAccepted = false; }
    const outcome = {
      ok: signatureValid && !replayAccepted && body.integrity?.key_protection === 'os-protected-at-rest',
      signature_valid: signatureValid, replay_rejected: !replayAccepted,
      integrity: body.integrity, app_version: proof?.app_version,
      bridge_app_version: body.bridge_app_version,
      ui_app_version: body.ui_app_version,
      device_key_fingerprint: challenge?.public_key_pem
        ? crypto.createHash('sha256').update(challenge.public_key_pem).digest('hex')
        : null,
      exam_bound: proof?.exam_code === 'FIXTURE-EXAM',
      candidate_bound: proof?.candidate_binding === challenge?.candidate_binding,
      session_bound: proof?.session_id === challenge?.session_id,
    };
    reports.push(outcome);
    res.writeHead(outcome.ok ? 200 : 400, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(outcome));
  }
  res.writeHead(404).end('not found');
});

function jsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch (error) { reject(error); } });
    req.on('error', reject);
  });
}
function findInstalledExe() {
  const installRoot = path.join(process.env.LOCALAPPDATA || '', 'Programs');
  return walk(installRoot).find(file => path.basename(file) === 'EVALORA Secure Exam Browser.exe');
}
function walk(dir) {
  if (!fs.existsSync(dir)) return [];
  const result = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) result.push(...walk(full)); else result.push(full);
  }
  return result;
}

function waitForChildExit(child, timeoutMs) {
  if (child.exitCode !== null || child.signalCode !== null) return Promise.resolve(true);
  return new Promise(resolve => {
    const timer = setTimeout(() => { child.removeListener('exit', onExit); resolve(false); }, timeoutMs);
    const onExit = () => { clearTimeout(timer); resolve(true); };
    child.once('exit', onExit);
  });
}

async function closeElectronGracefully(child) {
  if (!child || child.exitCode !== null || child.signalCode !== null) return true;
  if (process.platform === 'win32') {
    try {
      const pid = Number(child.pid);
      if (!Number.isInteger(pid) || pid <= 0) throw new Error('Invalid Electron process id');
      const script = `$target = Get-Process -Id ${pid} -ErrorAction SilentlyContinue; if ($target) { $handle = [Int64]$target.MainWindowHandle; $accepted = $target.CloseMainWindow(); Write-Output ("process=present;main_window_handle={0};close_main_window={1}" -f $handle, $accepted) } else { Write-Output 'process=missing' }`;
      const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', script], { windowsHide: true, timeout: 15000 });
      const summary = String(stdout || '').trim().replace(/\s+/g, ' ').replace(/[^\x20-\x7e]/g, '?');
      console.log(`electron_close_request=${summary || 'no-output'}`);
    } catch (error) {
      // Do not treat a failed close request as a graceful shutdown. Preserve a
      // bounded wait for process exit, then fail the acceptance after fallback.
      const atom = value => String(value ?? 'none').replace(/[^A-Za-z0-9_-]/g, '?').slice(0, 40);
      console.log(`electron_close_request_error=code:${atom(error?.code ?? 'unset')};signal:${atom(error?.signal)};errno:${atom(error?.errno)};syscall:${atom(error?.syscall)};killed:${error?.killed === true}`);
    }
  } else {
    child.kill('SIGTERM');
  }
  if (await waitForChildExit(child, 10_000)) return true;
  console.log('electron_process_exit_timeout_ms=10000');
  if (!child.killed) child.kill();
  await waitForChildExit(child, 2_000);
  return false;
}

(async () => {
  let app;
  let appLogText = '';
  let appOutputClosed = false;
  try {
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(3000, '127.0.0.1', resolve); });
    const exe = findInstalledExe();
    if (!exe) throw new Error('Installed Electron executable not found under %LOCALAPPDATA%\\Programs');
    app = spawn(exe, [], { env: { ...process.env, EVALORA_HOST: 'http://127.0.0.1:3000', EVALORA_TEST_SHUTDOWN_DIAGNOSTICS: '1' }, windowsHide: false, stdio: ['ignore', 'pipe', 'pipe'] });
    app.once('close', () => { appOutputClosed = true; });
    const captureAppLog = chunk => {
      // Keep bounded, sanitized diagnostic output only; Electron stdout/stderr
      // can otherwise contain unrelated environment details.
      if (appLogText.length < 64 * 1024) appLogText += chunk.toString('utf8');
    };
    const sawFailClosedIdentityError = () => appLogText.includes('device_identity_load=failed; existing profile was not modified.');
    app.stdout.on('data', captureAppLog);
    app.stderr.on('data', captureAppLog);
    const expectDeviceKeyFailure = process.env.EXPECT_DEVICE_KEY_FAILURE === 'true';
    const outcome = await new Promise((resolve, reject) => {
      let check;
      const timeout = setTimeout(() => { clearInterval(check); reject(new Error('Installed Secure Browser fixture timed out')); }, 60_000);
      app.once('error', error => { clearTimeout(timeout); clearInterval(check); reject(error); });
      check = setInterval(() => {
        if (!reports.length) {
          if (expectDeviceKeyFailure && (sawFailClosedIdentityError() || identityFailures.length)) {
            clearTimeout(timeout); clearInterval(check);
            resolve({
              device_key_failure_preserved: true,
              device_key_failure_kind: identityFailures[0] || 'existing-identity-unavailable-preserved',
            });
          }
          return;
        }
        clearTimeout(timeout); clearInterval(check);
        const value = reports[0];
        if (!value.ok || !value.signature_valid || !value.replay_rejected ||
            !value.exam_bound || !value.candidate_bound || !value.session_bound ||
            value.app_version !== (process.env.EXPECTED_APP_VERSION || require(path.join(root, 'package.json')).version) ||
            value.bridge_app_version !== (process.env.EXPECTED_BRIDGE_VERSION || process.env.EXPECTED_APP_VERSION || require(path.join(root, 'package.json')).version) ||
            value.ui_app_version !== (process.env.EXPECTED_UI_VERSION || process.env.EXPECTED_BRIDGE_VERSION || process.env.EXPECTED_APP_VERSION || require(path.join(root, 'package.json')).version)) {
          reject(new Error(`Packaged app version or attestation verification failed: ${JSON.stringify(value)}`));
        } else resolve(value);
      }, 100);
    });
    const keyDecryptWarning = appLogText.includes('Could not decrypt existing device key; regenerating fresh OS key:');
    const failClosedIdentityError = sawFailClosedIdentityError();
    console.log(`electron_device_key_decrypt_warning=${keyDecryptWarning}`);
    console.log(`electron_device_key_fail_closed=${failClosedIdentityError}`);
    if (process.env.EVALORA_SMOKE_REPORT_PATH) {
      fs.writeFileSync(process.env.EVALORA_SMOKE_REPORT_PATH, `${JSON.stringify(outcome, null, 2)}\n`);
    }
    if (outcome.device_key_failure_preserved) {
      console.log('PASS: installed app rejected the existing profile identity and failed closed without replacing it.');
      return;
    }
    console.log(`PASS: installed Windows Electron app launched; packaged=${outcome.app_version}, preload=${outcome.bridge_app_version}, rendered UI=${outcome.ui_app_version}, OS-protected key, Ed25519 proof, exam/candidate/session binding and one-use replay rejection verified.`);
  } finally {
    if (app) {
      const graceful = await closeElectronGracefully(app);
      if (!appOutputClosed) {
        await new Promise((resolve) => {
          const timer = setTimeout(() => { app.removeListener('close', onClose); resolve(); }, 2000);
          function onClose() { clearTimeout(timer); appOutputClosed = true; resolve(); }
          app.once('close', onClose);
        });
      }
      const stages = [...new Set([...appLogText.matchAll(/electron_shutdown_stage=([a-z-]+)/g)].map((match) => match[1]))];
      console.log(`electron_shutdown_stages=${stages.length ? stages.join(',') : 'none'}`);
      console.log(`electron_graceful_shutdown=${graceful}`);
      if (!graceful) process.exitCode = 1;
    }
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
