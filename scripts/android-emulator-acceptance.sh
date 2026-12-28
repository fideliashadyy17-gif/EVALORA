#!/usr/bin/env bash
# Acceptance test for the SIGNED RELEASE APK on an Android emulator.
# Usage: android-emulator-acceptance.sh <path-to-app-release.apk> <api-level> <expected-version>
set -euo pipefail

APK="${1:?signed release APK path required}"
API="${2:?Android API level required}"
VERSION="${3:?expected policy version required}"
PKG="ai.evalora.lockdown.android"

echo "=== EVALORA signed release startup acceptance (API $API, expected $VERSION) ==="
test -f "$APK"
if command -v apksigner >/dev/null 2>&1; then
  apksigner verify --verbose "$APK" | head -20
fi
for attempt in 1 2 3; do
  if adb install -r "$APK"; then break; fi
  echo "Retrying adb install ($attempt/3) after transient emulator package service error"
  sleep 10
done
adb shell dumpsys package "$PKG" | grep -E "versionName=|versionCode=" | head -4
adb shell dumpsys package "$PKG" | grep -q "versionName=$VERSION" || {
  echo "FAIL: installed versionName does not match $VERSION"
  exit 1
}
VERSION_CODE="$(adb shell dumpsys package "$PKG" | sed -n 's/.*versionCode=\([0-9]*\).*/\1/p' | head -1)"
if [ -z "$VERSION_CODE" ] || [ "$VERSION_CODE" -le 10103 ]; then
  echo "FAIL: versionCode=$VERSION_CODE must be > 10103 (shipped v1.0.0 code) to allow upgrades"
  exit 1
fi
echo "OK: versionCode=$VERSION_CODE > 10103 (upgrade-safe)"

wait_for_log() {
  local pattern="$1" label="$2" tries="$3"
  for ((i = 0; i < tries; i++)); do
    if adb logcat -d | grep -F "$pattern" >/dev/null; then
      echo "OK: $label"
      return 0
    fi
    sleep 2
  done
  echo "FAIL: $label (missing '$pattern')"
  adb logcat -d | grep -E 'EVALORA|FATAL|AndroidRuntime|chromium' | tail -60 || true
  return 1
}

assert_alive() {
  local label="$1"
  local pid
  pid="$(adb shell pidof "$PKG" | tr -d '\r\n' || true)"
  if [ -z "$pid" ]; then
    echo "FAIL: $label — $PKG process is dead"
    adb logcat -d | grep -E 'EVALORA|FATAL|AndroidRuntime' | tail -80 || true
    exit 1
  fi
  echo "OK: $label — pid=$pid"
}

assert_no_crash_report() {
  if adb logcat -d | grep -q 'EVALORA_CRASH'; then
    echo "FAIL: uncaught exception triggered the error screen"
    adb logcat -d | grep -A 40 'EVALORA_CRASH' | tail -60
    exit 1
  fi
}

# 1. Standalone launch (no exam link), same as opening the APK icon on a tablet.
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -n "$PKG/.MainActivity"
wait_for_log 'EVALORA_LAUNCH: entry=https://evalora-edu.online/exam-access' 'standalone entry navigation' 30
wait_for_log 'EVALORA_LAUNCH: page_loaded=https://evalora-edu.online/exam-access' 'standalone page loaded' 45
wait_for_log 'EVALORA_LAUNCH: bridge_ready=true' 'native attestation bridge injected (standalone)' 45
assert_alive 'standalone'
assert_no_crash_report

# 2. Launch from an exam deep link evalora-lockdown://
adb shell am force-stop "$PKG"
adb logcat -c
adb shell am start -a android.intent.action.VIEW -d 'evalora-lockdown://join/AbCd1234?code=M10G11EL-AP26' -p "$PKG"
wait_for_log 'EVALORA_LAUNCH: deep_link=evalora-lockdown://join/AbCd1234' 'deep link received' 30
wait_for_log 'EVALORA_LAUNCH: page_loaded=https://evalora-edu.online/exam/join/AbCd1234' 'deep link exam page loaded' 45
wait_for_log 'EVALORA_LAUNCH: bridge_ready=true' 'native attestation bridge injected (deep link)' 45
assert_alive 'deep link'
assert_no_crash_report

# 3. Real admission E2E: drive the actual WebView form, require a native
#    challenge signature and reach the first question. A bridge that is merely
#    "ready" is NOT accepted as proof.
adb shell am force-stop "$PKG"
adb logcat -c
python3 scripts/android_emulator_admission.py "$VERSION" "IB-MYP-PREMIUM-DEMO" "$API"

echo "=== EVALORA_LAUNCH log (API $API) ==="
adb logcat -d | grep 'EVALORA_LAUNCH' | tail -20
echo "PASS: signed release $VERSION launches and completes real admission to the first question on API $API"
