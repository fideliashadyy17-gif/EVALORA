const { contextBridge, ipcRenderer } = require("electron");
const appVersion = ipcRenderer.sendSync("lockdown:get-app-version");
if (typeof appVersion !== "string" || !/^\d+\.\d+\.\d+$/.test(appVersion)) {
  throw new Error("The Secure Browser could not verify its packaged application version.");
}

contextBridge.exposeInMainWorld("__EVALORA_SECURE_LOCKDOWN__", Object.freeze({
  isSecureEnvironment: true,
  appVersion,
  platform: process.platform,
  getAttestation: (examCode, candidateContext) => ipcRenderer.invoke("lockdown:get-attestation", { examCode, candidateContext }),
  checkIntegrity: () => ipcRenderer.invoke("lockdown:check-integrity"),
  armSecurity: (attemptId, token) => ipcRenderer.invoke("lockdown:arm-security", { attemptId, token }),
  disarmSecurity: () => ipcRenderer.invoke("lockdown:disarm-security"),
  onSecurityEvent: (callback) => {
    if (typeof callback !== "function") return () => {};
    const listener = (_event, payload) => callback(payload);
    ipcRenderer.on("lockdown:security-event", listener);
    return () => ipcRenderer.removeListener("lockdown:security-event", listener);
  },
}));
