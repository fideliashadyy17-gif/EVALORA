const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const DEVICE_IDENTITY_RECOVERY_ERROR =
  "The stored device identity key cannot be decrypted or is invalid. The original profile file was preserved; contact support before resetting this profile.";

/**
 * Load the stable Ed25519 device identity from the Electron profile, creating
 * one only when no identity file has ever existed. Existing ciphertext is
 * never deleted or overwritten on decrypt, parse, or key-type failure.
 *
 * safeStorage remains the only at-rest protection. Dependencies are injectable
 * so the fail-closed file-preservation behavior can be tested independently;
 * real Windows cross-version behavior is covered by the installed-app workflow.
 */
function loadDeviceKeyPair({
  keyPath,
  safeStorage,
  fsModule = fs,
  cryptoModule = crypto,
}) {
  if (!safeStorage?.isEncryptionAvailable?.()) {
    if (fsModule.existsSync(keyPath)) throw new Error(DEVICE_IDENTITY_RECOVERY_ERROR);
    throw new Error("Windows OS-backed key protection is unavailable; Secure Browser verification cannot start.");
  }

  fsModule.mkdirSync(path.dirname(keyPath), { recursive: true });

  if (fsModule.existsSync(keyPath)) {
    let privatePem;
    try {
      privatePem = safeStorage.decryptString(fsModule.readFileSync(keyPath));
    } catch {
      throw new Error(DEVICE_IDENTITY_RECOVERY_ERROR);
    }

    let privateKey;
    try {
      privateKey = cryptoModule.createPrivateKey(privatePem);
    } catch {
      throw new Error(DEVICE_IDENTITY_RECOVERY_ERROR);
    }
    if (privateKey.asymmetricKeyType !== "ed25519") {
      throw new Error(DEVICE_IDENTITY_RECOVERY_ERROR);
    }

    const publicKey = cryptoModule.createPublicKey(privateKey);
    const publicPem = publicKey.export({ type: "spki", format: "pem" }).toString();
    return { privateKey, publicKey, publicPem };
  }

  const pair = cryptoModule.generateKeyPairSync("ed25519");
  const privatePem = pair.privateKey.export({ type: "pkcs8", format: "pem" }).toString();
  const publicPem = pair.publicKey.export({ type: "spki", format: "pem" }).toString();
  const encrypted = safeStorage.encryptString(privatePem);
  // `wx` ensures a concurrently-created identity cannot be overwritten.
  fsModule.writeFileSync(keyPath, encrypted, { mode: 0o600, flag: "wx" });
  return { privateKey: pair.privateKey, publicKey: pair.publicKey, publicPem };
}

module.exports = { DEVICE_IDENTITY_RECOVERY_ERROR, loadDeviceKeyPair };
