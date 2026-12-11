const { contextBridge, ipcRenderer } = require("electron");
const { version: appVersion } = require("../package.json");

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
