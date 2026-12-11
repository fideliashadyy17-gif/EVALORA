"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const read = (file) => fs.readFileSync(path.join(__dirname, file), "utf8");
const smoke = read("windows-production-smoke.cjs");
const acceptanceScripts = [
  read("windows-candidate-acceptance.ps1"),
  read("windows-release-acceptance.ps1"),
  read("windows-e2e-validation.ps1"),
];

assert.match(smoke, /const expectedCommit = process\.env\.EXPECTED_PRODUCTION_COMMIT\?\.trim\(\) \|\| null;/, "exact production commit checking must have no historical default");
assert.doesNotMatch(smoke, /ad9cd1d9d247/, "the smoke itself must not pin the previous production commit");
assert.match(smoke, /if \(expectedCommit\)/, "exact commit checking must be opt-in");
assert.match(smoke, /health\.build\?\.ref, "main"/, "production health must still identify the main deployment");
assert.match(smoke, /health\.build\?\.env, "production"/, "production health must still identify the production environment");
assert.match(smoke, /productionCommit, \/\^\[a-f0-9\]\{12,40\}\$\//i, "the running deployment must report a commit fingerprint");

for (const source of acceptanceScripts) {
  assert.doesNotMatch(source, /ad9cd1d9d247/, "acceptance must not pin a historical production commit");
}

console.log("PASS: production smoke validates live deployment metadata without pinning a stale commit.");
