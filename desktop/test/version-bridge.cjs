"use strict";

const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const packageVersion = require("../package.json").version;
let exposed;
const originalLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === "electron") {
    return {
      contextBridge: {
        exposeInMainWorld(name, value) {
          assert.equal(name, "__EVALORA_SECURE_LOCKDOWN__");
          exposed = value;
        },
      },
      ipcRenderer: {
        sendSync(channel) {
          assert.equal(channel, "lockdown:get-app-version");
          return packageVersion;
        },
        invoke() {},
        on() {},
        removeListener() {},
      },
    };
  }
  return originalLoad.call(this, request, parent, isMain);
};

try {
  require(path.join(__dirname, "..", "src", "preload.js"));
} finally {
  Module._load = originalLoad;
}

assert.ok(exposed, "preload must expose the secure browser bridge");
assert.equal(exposed.appVersion, packageVersion, "bridge version must come from the packaged desktop metadata");
assert.ok(Object.isFrozen(exposed), "the exposed bridge remains immutable");
console.log(`PASS: preload appVersion is derived from desktop/package.json (${packageVersion}).`);
