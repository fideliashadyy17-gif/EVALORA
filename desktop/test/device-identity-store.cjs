const assert = require("node:assert/strict");
const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { test } = require("node:test");
const { DEVICE_IDENTITY_RECOVERY_ERROR, loadDeviceKeyPair } = require("../src/deviceIdentity");

function makeSandbox() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "evalora-device-identity-"));
  const keyPath = path.join(root, "profile", "device-key.dpapi");
  return { root, keyPath, cleanup: () => fs.rmSync(root, { recursive: true, force: true }) };
}

function createSafeStorage() {
  let encryptCalls = 0;
  let decryptCalls = 0;
  return {
    get encryptCalls() { return encryptCalls; },
    get decryptCalls() { return decryptCalls; },
    isEncryptionAvailable: () => true,
    encryptString(value) {
      encryptCalls += 1;
      return Buffer.concat([Buffer.from("test-protected:"), Buffer.from(value, "utf8")]);
    },
    decryptString(value) {
      decryptCalls += 1;
      const buffer = Buffer.from(value);
      const prefix = Buffer.from("test-protected:");
      if (!buffer.subarray(0, prefix.length).equals(prefix)) throw new Error("synthetic decrypt failure");
      return buffer.subarray(prefix.length).toString("utf8");
    },
  };
}

function cryptoSpy() {
  let generateCalls = 0;
  return {
    get generateCalls() { return generateCalls; },
    createPrivateKey: crypto.createPrivateKey,
    createPublicKey: crypto.createPublicKey,
    generateKeyPairSync(...args) {
      generateCalls += 1;
      return crypto.generateKeyPairSync(...args);
    },
  };
}

function fingerprint(publicPem) {
  return crypto.createHash("sha256").update(publicPem).digest("hex");
}

test("creates an OS-protected Ed25519 identity only when the profile file is absent", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  const safeStorage = createSafeStorage();
  const cryptoModule = cryptoSpy();

  const first = loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage, cryptoModule });
  const ciphertext = fs.readFileSync(sandbox.keyPath);
  const second = loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage, cryptoModule });

  assert.equal(first.privateKey.asymmetricKeyType, "ed25519");
  assert.equal(second.privateKey.asymmetricKeyType, "ed25519");
  assert.equal(fingerprint(first.publicPem), fingerprint(second.publicPem));
  assert.equal(cryptoModule.generateCalls, 1);
  assert.equal(safeStorage.encryptCalls, 1);
  assert.equal(safeStorage.decryptCalls, 1);
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
});

test("loads a valid existing key without rewriting its ciphertext", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  const safeStorage = createSafeStorage();
  const original = loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage });
  const ciphertext = fs.readFileSync(sandbox.keyPath);
  const before = fingerprint(original.publicPem);

  const safeStorageOnUpgrade = createSafeStorage();
  const cryptoModule = cryptoSpy();
  const upgraded = loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage: safeStorageOnUpgrade, cryptoModule });

  assert.equal(fingerprint(upgraded.publicPem), before);
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
  assert.equal(safeStorageOnUpgrade.encryptCalls, 0);
  assert.equal(cryptoModule.generateCalls, 0);
});

test("preserves undecryptable identity bytes and fails closed without generating a replacement", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  fs.mkdirSync(path.dirname(sandbox.keyPath), { recursive: true });
  const ciphertext = Buffer.from([0x76, 0x31, 0x30, 0x00, 0xff, 0x7f]);
  fs.writeFileSync(sandbox.keyPath, ciphertext);
  const safeStorage = createSafeStorage();
  const cryptoModule = cryptoSpy();

  assert.throws(
    () => loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage, cryptoModule }),
    { message: DEVICE_IDENTITY_RECOVERY_ERROR },
  );
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
  assert.equal(safeStorage.encryptCalls, 0);
  assert.equal(cryptoModule.generateCalls, 0);
});

test("preserves ciphertext when decryption yields malformed key material", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  fs.mkdirSync(path.dirname(sandbox.keyPath), { recursive: true });
  const ciphertext = Buffer.from("existing-encrypted-data");
  fs.writeFileSync(sandbox.keyPath, ciphertext);
  const safeStorage = { isEncryptionAvailable: () => true, decryptString: () => "not a private key", encryptString: () => assert.fail("must not encrypt a replacement") };
  const cryptoModule = cryptoSpy();

  assert.throws(
    () => loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage, cryptoModule }),
    { message: DEVICE_IDENTITY_RECOVERY_ERROR },
  );
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
  assert.equal(cryptoModule.generateCalls, 0);
});

test("preserves an existing non-Ed25519 key rather than silently rotating identity", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const ciphertext = Buffer.from("rsa-key-ciphertext");
  fs.mkdirSync(path.dirname(sandbox.keyPath), { recursive: true });
  fs.writeFileSync(sandbox.keyPath, ciphertext);
  const safeStorage = { isEncryptionAvailable: () => true, decryptString: () => rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString(), encryptString: () => assert.fail("must not encrypt a replacement") };
  const cryptoModule = cryptoSpy();

  assert.throws(
    () => loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage, cryptoModule }),
    { message: DEVICE_IDENTITY_RECOVERY_ERROR },
  );
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
  assert.equal(cryptoModule.generateCalls, 0);
});

test("preserves an existing identity when OS-backed protection is unavailable", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  fs.mkdirSync(path.dirname(sandbox.keyPath), { recursive: true });
  const ciphertext = Buffer.from("existing-ciphertext");
  fs.writeFileSync(sandbox.keyPath, ciphertext);

  assert.throws(
    () => loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage: { isEncryptionAvailable: () => false } }),
    { message: DEVICE_IDENTITY_RECOVERY_ERROR },
  );
  assert.deepEqual(fs.readFileSync(sandbox.keyPath), ciphertext);
});

test("does not create a new identity when OS-backed protection is unavailable", (t) => {
  const sandbox = makeSandbox();
  t.after(sandbox.cleanup);
  const safeStorage = { isEncryptionAvailable: () => false };

  assert.throws(
    () => loadDeviceKeyPair({ keyPath: sandbox.keyPath, safeStorage }),
    /OS-backed key protection is unavailable/,
  );
  assert.equal(fs.existsSync(sandbox.keyPath), false);
});

console.log("Device identity fail-closed tests passed; encrypted bytes are preserved on every existing-key failure path.");
