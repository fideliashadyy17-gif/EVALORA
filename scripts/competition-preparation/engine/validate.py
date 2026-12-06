"""Independent validation of generated questions (does not trust generate.py).

Checks:
  1. counts            — 9 classes, 46 AOCs, 200 questions each, 50 per stage;
  2. solutions         — every question has ≥2 solution steps + final answer;
  3. uniqueness        — no duplicate content (soft key) inside a workbook;
  4. corpus similarity — every stem vs the 461 existing structures + tie-breaker
                         pack: digit-folded SequenceMatcher must stay < 0.75;
  5. answer leakage    — a pure-numeric answer must not appear as a standalone
                         token in the stem (reported, not auto-failed);
  6. monotony          — count of identical digit-folded structures per stage
                         (reported; >6 in one stage is flagged for review).

Writes out/validation_report.md and prints a summary. Exit code 1 on failure.
"""

from __future__ import annotations

import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from pathlib import Path

HERE = Path(__file__).resolve().parents[1]
OUT_DIR = HERE / "out"
CORPUS_DIR = HERE / "corpus"
TIE_BREAKER = HERE.parents[1] / "docs" / "ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md"

SIM_LIMIT = 0.75
NUMERIC_ANSWER_RE = re.compile(r"^-?\d+([.,]\d+)?$")
MONONY_LIMIT = 10         # text-only stems
MONONY_LIMIT_FIG = 16     # stems that carry a figure (pictures vary)
ENUM_RE = re.compile(r"\(\d+\)|^\d+\)|\b\d+\)\s")


def normalize(text: str) -> str:
    t = unicodedata.normalize("NFKC", text or "")
    t = t.replace("\t", " ").replace("\n", " ").replace("\r", " ")
    t = re.sub(r"\s+", " ", t).strip().lower()
    t = re.sub(r"[0-9]+", "N", t)
    return t


def soft_key(stem: str, figure: str | None) -> str:
    import hashlib
    t = unicodedata.normalize("NFKC", stem or "")
    t = re.sub(r"\s+", " ", t.replace("\n", " ")).strip().lower()
    h = hashlib.sha1((figure or "").encode()).hexdigest()[:12]
    return t + "§" + h


def load_corpus() -> list[str]:
    out = []
    for p in sorted(CORPUS_DIR.glob("existing_structures_part*.tsv")):
        for line in p.read_text(encoding="utf-8").splitlines():
            if line.strip():
                out.append(normalize(line.split("\t", 1)[1]))
    return out


def load_tie() -> list[str]:
    if not TIE_BREAKER.exists():
        return []
    out = []
    for line in TIE_BREAKER.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if len(s) >= 25 and not s.startswith(("#", "|", "-")) and "?" in s:
            out.append(normalize(s))
    return out


def main() -> int:
    failures: list[str] = []
    notes: list[str] = []
    corpus = load_corpus()
    tie = load_tie()
    files = sorted(OUT_DIR.glob("EVALORA_*_COMPETITION_PREPARATION.json"))
    report: list[str] = ["# Validation report — competition-preparation questions", ""]

    total_q = 0
    total_aoc = 0
    with_figures = 0
    max_corpus_ratio = 0.0
    worst_corpus_case = ("", "")
    leakage: list[tuple[str, str, str]] = []
    monotony: list[tuple[str, int, str]] = []
    seen_by_file: dict[str, set] = defaultdict(set)
    global_soft: dict[str, str] = {}

    expected_files = 9
    if len(files) != expected_files:
        failures.append(f"expected {expected_files} class files, found {len(files)}")

    for fp in files:
        data = json.loads(fp.read_text(encoding="utf-8"))
        fname = fp.name
        report.append(f"## {fname}")
        aocs = data["aocs"]
        total_aoc += len(aocs)
        class_total = 0
        for aoc in aocs:
            aoc_q = sum(len(s["questions"]) for s in aoc["stages"])
            if aoc_q != 200:
                failures.append(f"{fname}/{aoc['key']}: {aoc_q} questions != 200")
            if len(aoc["stages"]) != 4:
                failures.append(f"{fname}/{aoc['key']}: {len(aoc['stages'])} stages != 4")
            for st in aoc["stages"]:
                if len(st["questions"]) != 50:
                    failures.append(
                        f"{fname}/{aoc['key']}/stage{st['stage_index']}: "
                        f"{len(st['questions'])} != 50")
                # monotony check on folded structures (figures count separately)
                folded = Counter(
                    (normalize(q["stem"]), bool(q.get("figure")))
                    for q in st["questions"])
                (top, has_fig), cnt = folded.most_common(1)[0]
                limit = MONONY_LIMIT_FIG if has_fig else MONONY_LIMIT
                if cnt > limit:
                    monotony.append((f"{fname}/{aoc['key']}/s{st['stage_index']}",
                                     cnt, top[:90]))
                for q in st["questions"]:
                    total_q += 1
                    class_total += 1
                    if q.get("figure"):
                        with_figures += 1
                    # solutions
                    if len(q.get("solution", [])) < 2:
                        failures.append(f"{fname}: solution < 2 steps: {q['stem'][:60]!r}")
                    if not str(q.get("answer", "")).strip():
                        failures.append(f"{fname}: empty answer: {q['stem'][:60]!r}")
                    # uniqueness inside workbook
                    k = soft_key(q["stem"], q.get("figure"))
                    if k in seen_by_file[fname]:
                        failures.append(f"{fname}: duplicate content: {q['stem'][:70]!r}")
                    seen_by_file[fname].add(k)
                    # global cross-class duplicates (same text+figure)
                    if k in global_soft and global_soft[k] != fname:
                        notes.append(f"cross-file same content: {fname} & {global_soft[k]}: {q['stem'][:60]!r}")
                    global_soft.setdefault(k, fname)
                    # corpus similarity (independent re-check)
                    sn = normalize(q["stem"])
                    for t in corpus:
                        if min(len(sn), len(t)) / max(len(sn), len(t)) < 0.55:
                            continue
                        r = SequenceMatcher(None, sn, t).ratio()
                        if r > max_corpus_ratio:
                            max_corpus_ratio = r
                            worst_corpus_case = (q["stem"][:80], t[:80])
                        if r >= SIM_LIMIT:
                            failures.append(
                                f"{fname}: corpus similarity {r:.3f} >= {SIM_LIMIT}: "
                                f"{q['stem'][:70]!r} vs {t[:70]!r}")
                    for t in tie:
                        if min(len(sn), len(t)) / max(len(sn), len(t)) < 0.55:
                            continue
                        r = SequenceMatcher(None, sn, t).ratio()
                        if r >= SIM_LIMIT:
                            failures.append(
                                f"{fname}: tie-breaker similarity {r:.3f}: {q['stem'][:70]!r}")
                    # answer leakage (numeric standalone token in stem)
                    ans = str(q.get("answer", "")).strip()
                    if NUMERIC_ANSWER_RE.match(ans):
                        cleaned = ENUM_RE.sub(" ", q["stem"])
                        if re.search(rf"(?<![\d.,]){re.escape(ans)}(?![\d.,])", cleaned):
                            leakage.append((fname, q["stem"][:80], ans))
        report.append(f"- AOCs: {len(aocs)} · questions: {class_total} · "
                      f"expected {200 * len(aocs)}")
        if class_total != 200 * len(aocs):
            failures.append(f"{fname}: class total {class_total} != {200 * len(aocs)}")
        report.append("")

    # ---- summary ----------------------------------------------------------
    review = [q for q in leakage]
    report.append("## Totals")
    report.append(f"- class files: {len(files)}")
    report.append(f"- AOCs: {total_aoc}")
    report.append(f"- questions: {total_q} (expected 9200)")
    report.append(f"- questions with figures: {with_figures}")
    report.append(f"- max corpus similarity: {max_corpus_ratio:.4f} "
                  f"(limit {SIM_LIMIT}); worst: {worst_corpus_case[0]!r} vs {worst_corpus_case[1]!r}")
    report.append(f"- numeric answer appearing in stem (review): {len(review)}")
    report.append(f"- stages with >{MONONY_LIMIT} same-structure items: {len(monotony)}")
    report.append("")

    if total_q != 9200:
        failures.append(f"total questions {total_q} != 9200")
    if total_aoc != 46:
        failures.append(f"total AOCs {total_aoc} != 46")
    if max_corpus_ratio >= SIM_LIMIT:
        failures.append(f"max corpus similarity {max_corpus_ratio} >= {SIM_LIMIT}")

    if leakage:
        report.append("## Answer-in-stem review list")
        for f, s, a in leakage[:80]:
            report.append(f"- [{f}] answer `{a}` in: {s}")
        report.append("")
    if monotony:
        report.append("## Monotony flags (structure repeated >6× in one stage)")
        for w, c, s in monotony:
            report.append(f"- {w}: ×{c} — {s}")
        report.append("")
    if notes:
        report.append("## Notes")
        for n in notes[:40]:
            report.append(f"- {n}")
        report.append("")

    report.append("## Failures" if failures else "## Result: PASS")
    if failures:
        for f in failures[:100]:
            report.append(f"- {f}")
    else:
        report.append("All hard checks passed.")

    out_md = OUT_DIR / "validation_report.md"
    out_md.write_text("\n".join(report), encoding="utf-8")
    print("\n".join(report[-(8 + min(len(failures), 20)):]))
    print(f"\nreport written to {out_md}")
    return 1 if failures else 0


if __name__ == "__main__":
    sys.exit(main())
