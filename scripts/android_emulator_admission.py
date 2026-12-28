#!/usr/bin/env python3
"""Real admission E2E on an Android emulator running the SIGNED release APK.

Drives the actual WebView form (name, class, examination code, submit) with
`adb shell input` + `uiautomator dump`, and requires a real native challenge
signature and navigation to the first question — `bridge_ready=true` alone is
never accepted as proof.

Usage: android_emulator_admission.py <expected-version> <exam-code>
"""
import re
import subprocess
import sys
import time
import xml.etree.ElementTree as ET

VERSION = sys.argv[1]
EXAM_CODE = sys.argv[2]
API = sys.argv[3] if len(sys.argv) > 3 else "?"
PKG = "ai.evalora.lockdown.android"
DEEP_LINK = "evalora-lockdown://join/a1000000-0000-4000-8000-00000000f001?code=" + EXAM_CODE
FIRST_NAME = "EVALORA"
LAST_NAME = "ANDROIDPROOF"


def annotation(level, message):
    """Surface sanitized E2E diagnostics as GitHub Actions annotations (no secrets)."""
    clean = message.replace("\r", " ").replace("\n", " %n ").replace("%", "%25")
    print(f"::{level}::{clean}", flush=True)


def adb(*args, check=True):
    result = subprocess.run(["adb", *args], capture_output=True, text=True, timeout=60)
    if check and result.returncode != 0:
        raise RuntimeError(f"adb {' '.join(args)} failed: {result.stderr.strip()}")
    return result.stdout


def logcat():
    return adb("logcat", "-d")


def dump_nodes():
    adb("shell", "uiautomator", "dump", "/sdcard/window.xml", check=False)
    raw = adb("shell", "cat", "/sdcard/window.xml", check=False)
    if "<hierarchy" not in raw:
        return []
    root = ET.fromstring(raw[raw.index("<hierarchy"):])
    nodes = []
    for node in root.iter("node"):
        text = node.attrib.get("text", "") or ""
        desc = node.attrib.get("content-desc", "") or ""
        hint = node.attrib.get("hint", "") or ""
        bounds = node.attrib.get("bounds", "") or ""
        match = re.match(r"\[(\d+),(\d+)\]\[(\d+),(\d+)\]", bounds)
        if not match:
            continue
        x1, y1, x2, y2 = map(int, match.groups())
        if x2 <= x1 or y2 <= y1:
            continue
        nodes.append({
            "text": text, "desc": desc, "hint": hint,
            "class": node.attrib.get("class", ""),
            "cx": (x1 + x2) // 2, "cy": (y1 + y2) // 2,
            "bounds": bounds,
        })
    return nodes


def describe(nodes, annotate=False):
    summary = "\n".join(
        f"  {n['class']} text={n['text']!r} desc={n['desc']!r} hint={n['hint']!r} at ({n['cx']},{n['cy']})"
        for n in nodes if n["text"] or n["desc"] or n["hint"] or "EditText" in n["class"] or "Button" in n["class"]
    )
    if annotate:
        visible = [n for n in nodes if n["text"] or n["desc"] or n["hint"] or "EditText" in n["class"] or "Button" in n["class"]]
        annotation("warning", "E2E UI API " + API + ": " + " | ".join(
            f"{n['class'].split('.')[-1]}:{n['text'][:40]}:{n['hint'][:40]}:{n['desc'][:40]}@{n['cx']},{n['cy']}"
            for n in visible[:14]
        ))
    return summary


def find(nodes, *needles, exclude=()):
    lowered = [n.lower() for n in needles]
    ignored = [n.lower() for n in exclude]
    for node in nodes:
        haystack = f"{node['text']} {node['desc']} {node['hint']}".lower()
        if any(bad in haystack for bad in ignored):
            continue
        if all(needle in haystack for needle in lowered):
            return node
    return None


def tap(node):
    adb("shell", "input", "tap", str(node["cx"]), str(node["cy"]))
    time.sleep(0.35)


def type_text(value):
    escaped = re.sub(r"([^a-zA-Z0-9._-])", lambda m: "%s" if m.group(1) == " " else m.group(1), value)
    adb("shell", "input", "text", escaped)
    time.sleep(0.25)


def wait_for_log(pattern, label, tries=45):
    for _ in range(tries):
        if re.search(pattern, logcat(), re.IGNORECASE):
            print(f"OK: {label}")
            return
        time.sleep(2)
    annotation("error", f"E2E API {API}: {label} (pattern {pattern!r} missing)")
    print(f"FAIL: {label} (pattern {pattern!r} not in logcat)")
    print("Last EVALORA_LAUNCH lines:")
    print("\n".join(line for line in logcat().splitlines() if "EVALORA_LAUNCH" in line)[-30:])
    raise SystemExit(1)


adb("shell", "am", "force-stop", PKG)
adb("logcat", "-c")
adb("shell", "am", "start", "-a", "android.intent.action.VIEW", "-d", DEEP_LINK, "-p", PKG)
wait_for_log(r"page_loaded=https://evalora-edu\.online/exam/join/", "real join page loaded")
wait_for_log(r"bridge_ready=true", "native bridge injected")

# Wait for the React hydration and web form to appear.
form = None
for attempt in range(30):
    nodes = dump_nodes()
    form = find(nodes, "first name")
    if form:
        break
    time.sleep(1)
if not form:
    annotation("error", "E2E API " + API + ": join form did not appear")
    print("FAIL: join form did not appear in WebView accessibility tree")
    print(describe(dump_nodes(), annotate=True))
    raise SystemExit(1)
print("OK: real join form is visible")

tap(form)
type_text(FIRST_NAME)

nodes = dump_nodes()
last = find(nodes, "last name")
if not last:
    annotation("error", "E2E API " + API + ": last-name field not found")
    print("FAIL: last-name field not found")
    print(describe(nodes, annotate=True))
    raise SystemExit(1)
tap(last)
type_text(LAST_NAME)

# The class <select> has no text until chosen; look for the option list or the
# select node by its bounds immediately below the name fields.
nodes = dump_nodes()
select = find(nodes, "select your class", "class") or find(nodes, "class")
if not select:
    annotation("error", "E2E API " + API + ": class selector not found")
    print("FAIL: class selector not found")
    print(describe(nodes, annotate=True))
    raise SystemExit(1)
tap(select)
time.sleep(0.4)
nodes = dump_nodes()
option = find(nodes, "grade", "class", "option") or find(nodes, exclude=("first name", "last name"), )
# Choose the first real option by tapping slightly below the selector if no
# labelled option is exposed; Android's native select renders an overlay list.
if option and option["cy"] > select["cy"]:
    tap(option)
else:
    adb("shell", "input", "keyevent", "DPAD_DOWN")
    adb("shell", "input", "keyevent", "ENTER")
    time.sleep(0.4)

# Examination code may already be pre-filled from ?code=..., but assert it or fill it.
nodes = dump_nodes()
code_field = find(nodes, "examination code")
if code_field and EXAM_CODE.lower() not in f"{code_field['text']}".lower():
    tap(code_field)
    type_text(EXAM_CODE)

submit = None
for attempt in range(15):
    nodes = dump_nodes()
    submit = find(nodes, "verify and begin", "enter", "begin examination", "submit") or find(nodes, "Verify", "Begin")
    if submit:
        break
    time.sleep(1)
if not submit:
    annotation("error", "E2E API " + API + ": admission submit button not found")
    print("FAIL: admission submit button not found")
    print(describe(dump_nodes(), annotate=True))
    raise SystemExit(1)
annotation("notice", f"E2E API {API}: submit button {submit['text']!r} found")
print(f"OK: submit button {submit['text']!r} found")
tap(submit)

# The decisive proof: native challenge signature and admission to first question.
wait_for_log(r"attestation_signed=true platform=android app_version=" + re.escape(VERSION),
             "native Android challenge signed with expected app version")
wait_for_log(r"page_loaded=https://evalora-edu\.online/take-exam/", "admission reached the examination paper")

if re.search(r"attestation_failed_step=", logcat()):
    annotation("error", f"E2E API {API}: attestation_failed_step in logcat")
    print("FAIL: native attestation reported a failing step")
    print("\n".join(line for line in logcat().splitlines() if "attestation_failed_step=" in line))
    raise SystemExit(1)

first_question = None
for attempt in range(30):
    nodes = dump_nodes()
    body = " ".join(f"{n['text']} {n['desc']}" for n in nodes).lower()
    if "missing native application challenge proof" in body:
        annotation("error", f"E2E API {API}: admission rejected the proof (Missing native application challenge proof)")
        print("FAIL: server rejected the proof (Missing native application challenge proof)")
        print(describe(nodes, annotate=True))
        raise SystemExit(1)
    first_question = find(nodes, "question 1") or find(nodes, "q1") or find(nodes, "question", "1")
    if first_question:
        break
    time.sleep(1)
if not first_question:
    annotation("error", "E2E API " + API + ": first question not visible after admission")
    print("FAIL: first question not visible after admission")
    print(describe(dump_nodes(), annotate=True))
    raise SystemExit(1)

print(f"OK: first question visible ({first_question['text']!r})")
print("=== EVALORA_LAUNCH attestation trace ===")
for line in logcat().splitlines():
    if "EVALORA_LAUNCH" in line and any(k in line for k in ("attestation", "page_loaded", "bridge_ready")):
        print(line)
print(f"PASS: signed release {VERSION} completed real admission to the first question on API {sys.argv[3] if len(sys.argv) > 3 else '?'}")
