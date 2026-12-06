"""Generate all competition-preparation questions: 46 AOCs × 200 = 9,200.

Anti-duplication policy (enforced here):
  * exact-normalised match against the existing EVALORA corpus (637 structures)
    or the pending tie-breaker pack → regenerate;
  * fuzzy similarity (SequenceMatcher ratio ≥ 0.75) against the corpus /
    tie-breaker → regenerate;
  * exact-normalised match against anything already generated → regenerate;
  * emoji stems (counting family) → regenerate.
After repeated rejections a slot may be accepted with a `similarity_review`
flag (ratio < 0.85) so generation always completes; validate.py reports these.

Usage:
  .venv/bin/python scripts/competition-preparation/engine/generate.py [--limit-aoc KEY]
"""

from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
import unicodedata
from collections import Counter
from difflib import SequenceMatcher
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]  # repo root
HERE = Path(__file__).resolve().parents[1]  # scripts/competition-preparation
sys.path.insert(0, str(HERE))

from engine.common import stable_rng  # noqa: E402
from engine.families import FAMILIES  # noqa: E402
from engine.registry import (  # noqa: E402
    AOC_LIST,
    GRADES,
    QUESTIONS_PER_AOC,
    QUESTIONS_PER_STAGE,
    STAGE_TITLES,
    SUBJECT_LABELS,
)

OUT_DIR = HERE / "out"
CORPUS_DIR = HERE / "corpus"
TIE_BREAKER = ROOT / "docs" / "ABACUS_TIE_BREAKER_QUESTIONS_REVIEW.md"

SIM_THRESHOLD = 0.75          # hard reject at or above this ratio
SIM_REVIEW_CEILING = 0.85     # above this, never accept with a flag
MAX_ATTEMPTS = 40
FOLDED_CAP = 10               # max identical digit-folded structures per stage (text-only)
FOLDED_CAP_FIG = 16           # same, for questions carrying a figure (pictures vary)
FOLDED_CAP_FALLBACK = 16
FOLDED_CAP_FIG_FALLBACK = 26
EMOJI_RE = re.compile(
    "[\U0001F300-\U0001FAFF\U00002600-\U000027BF\U0001F000-\U0001F2FF⬀-⯿]"
)


def normalize(text: str) -> str:
    """Mirror of corpus/README.md normalisation spec (digit-folded)."""
    t = unicodedata.normalize("NFKC", text or "")
    t = t.replace("\t", " ").replace("\n", " ").replace("\r", " ")
    t = re.sub(r"\s+", " ", t).strip().lower()
    t = re.sub(r"[0-9]+", "N", t)
    return t


def soft_norm(text: str) -> str:
    """Whitespace/case normalisation only — used for within-run dedup so that
    different numbers count as different questions."""
    t = unicodedata.normalize("NFKC", text or "")
    t = t.replace("\t", " ").replace("\n", " ").replace("\r", " ")
    return re.sub(r"\s+", " ", t).strip().lower()


def load_corpus_structures() -> list[str]:
    texts: list[str] = []
    for part in sorted(CORPUS_DIR.glob("existing_structures_part*.tsv")):
        for line in part.read_text(encoding="utf-8").splitlines():
            if not line.strip():
                continue
            _count, structure = line.split("\t", 1)
            texts.append(normalize(structure))
    return texts


def load_tie_breaker() -> list[str]:
    if not TIE_BREAKER.exists():
        return []
    texts: list[str] = []
    for line in TIE_BREAKER.read_text(encoding="utf-8").splitlines():
        s = line.strip()
        if len(s) < 25 or s.startswith("#") or s.startswith("|") or s.startswith("-"):
            continue
        if "?" in s or " combien " in s.lower() or "?" in s:
            texts.append(normalize(s))
    return texts


def content_key(stem: str, figure: str | None) -> str:
    """Within-run dedup key: soft-normalised text (digits preserved) + figure
    identity (figures carry the numbers for diagram-only stems)."""
    h = hashlib.sha1((figure or "").encode("utf-8")).hexdigest()[:12]
    return soft_norm(stem) + "§" + h


class RejectionLog:
    def __init__(self) -> None:
        self.corpus_exact = 0
        self.corpus_fuzzy = 0
        self.tie_exact = 0
        self.tie_fuzzy = 0
        self.self_dup = 0
        self.emoji = 0
        self.structure_cap = 0
        self.accepted_with_review = 0
        self.max_ratio_seen = 0.0

    def summary(self) -> dict:
        return self.__dict__.copy()


def best_ratio(stem_n: str, pool: list[str], cache: dict) -> float:
    hit = cache.get(stem_n)
    if hit is not None:
        return hit
    best = 0.0
    la = len(stem_n)
    for t in pool:
        lb = len(t)
        if min(la, lb) / max(la, lb) < 0.55:
            continue
        r = SequenceMatcher(None, stem_n, t).ratio()
        if r > best:
            best = r
            if best >= SIM_THRESHOLD:
                break
    cache[stem_n] = best
    return best


def generate_aoc(aoc: dict, corpus: list[str], corpus_set: set[str],
                 tie: list[str], tie_set: set[str],
                 used_stems: set[str], log: RejectionLog,
                 cache: dict) -> dict:
    key = aoc["key"]
    lang = aoc["lang"]
    grade = aoc["grade"]
    stages_out = []
    for si, families in enumerate(aoc["stages"]):
        tier = si + 1
        stage_title = STAGE_TITLES[lang][si]
        questions = []
        folded_counts: Counter = Counter()
        for slot in range(QUESTIONS_PER_STAGE):
            accepted = None
            for attempt in range(MAX_ATTEMPTS):
                fam_name = families[(slot + attempt) % len(families)]
                fn = FAMILIES[fam_name]
                rng = stable_rng(f"{key}|s{si}|q{slot}|a{attempt}")
                try:
                    q = fn(rng, tier, lang, grade)
                except Exception:
                    continue
                stem = q["stem"]
                if EMOJI_RE.search(stem):
                    log.emoji += 1
                    continue
                stem_n = normalize(stem)
                if not stem_n:
                    continue
                ck = content_key(stem, q.get("figure"))
                # O(1) checks first
                if ck in used_stems:
                    log.self_dup += 1
                    continue
                if stem_n in corpus_set:
                    log.corpus_exact += 1
                    continue
                if stem_n in tie_set:
                    log.tie_exact += 1
                    continue
                # fuzzy checks (cached)
                r_c = best_ratio(stem_n, corpus, cache)
                if r_c >= SIM_THRESHOLD:
                    log.corpus_fuzzy += 1
                    continue
                r_t = best_ratio(stem_n, tie, cache) if tie else 0.0
                if r_t >= SIM_THRESHOLD:
                    log.tie_fuzzy += 1
                    continue
                worst = max(r_c, r_t)
                log.max_ratio_seen = max(log.max_ratio_seen, worst)
                # prefer another family while the similarity is uncomfortably close
                if worst >= 0.72 and attempt < 12:
                    continue
                if worst >= SIM_REVIEW_CEILING:
                    continue  # never accept this close
                # monotony guard: limited identical structures per stage
                cap = FOLDED_CAP_FIG if q.get("figure") else FOLDED_CAP
                if folded_counts[stem_n] >= cap:
                    log.structure_cap += 1
                    continue
                accepted = dict(q)
                accepted["family"] = fam_name
                accepted["lang"] = lang
                accepted["_ck"] = ck
                if worst >= SIM_THRESHOLD:
                    accepted["similarity_review"] = round(worst, 3)
                    log.accepted_with_review += 1
                break
            if accepted is None:
                # guaranteed non-duplicate fallback: fresh seed until unused,
                # accept with a review tag (validate.py reports these)
                for extra in range(500):
                    fam_name = families[(slot + extra) % len(families)]
                    fn = FAMILIES[fam_name]
                    rng = stable_rng(f"{key}|s{si}|q{slot}|fb{extra}")
                    try:
                        q = fn(rng, tier, lang, grade)
                    except Exception:
                        continue
                    stem_n = normalize(q["stem"])
                    ck = content_key(q["stem"], q.get("figure"))
                    if (not stem_n or ck in used_stems
                            or stem_n in corpus_set or stem_n in tie_set):
                        continue
                    r = max(best_ratio(stem_n, corpus, cache),
                            best_ratio(stem_n, tie, cache) if tie else 0.0)
                    if r >= SIM_THRESHOLD:
                        continue  # hard line: never accept ≥ 0.75 anywhere
                    cap_fb = (FOLDED_CAP_FIG_FALLBACK if q.get("figure")
                              else FOLDED_CAP_FALLBACK)
                    # early fallback tries keep a raised cap for variety; after
                    # that, completion wins (validate reports monotony as note)
                    if extra < 60 and folded_counts[stem_n] >= cap_fb:
                        continue
                    accepted = dict(q)
                    accepted["family"] = fam_name
                    accepted["lang"] = lang
                    accepted["_ck"] = ck
                    log.max_ratio_seen = max(log.max_ratio_seen, r)
                    break
            if accepted is None:
                raise RuntimeError(f"could not generate slot {key}/s{si}/q{slot}")
            used_stems.add(accepted.pop("_ck"))
            folded_counts[normalize(accepted["stem"])] += 1
            questions.append(accepted)
        stages_out.append({
            "stage_index": si + 1,
            "title": stage_title,
            "questions": questions,
        })
    return {
        "key": key,
        "grade": grade,
        "subject": aoc["subject"],
        "subject_label": SUBJECT_LABELS[lang][aoc["subject"]],
        "lang": lang,
        "teacher": aoc["teacher"],
        "position": aoc["position"],
        "title": aoc["title"],
        "description": aoc.get("description"),
        "stages": stages_out,
    }


def build_class(class_key: str, aocs: list[dict], corpus: list[str],
                corpus_set: set[str], tie: list[str], tie_set: set[str],
                log: RejectionLog, cache: dict, used: set[str]) -> dict:
    meta = GRADES[class_key]
    built = [generate_aoc(a, corpus, corpus_set, tie, tie_set, used, log, cache)
             for a in aocs]
    return {
        "grade_key": class_key,
        "grade": meta["grade"],
        "label": meta["label"],
        "title_en": meta["title_en"],
        "title_fr": meta["title_fr"],
        "file": meta["file"],
        "aocs": built,
        "questions_total": sum(
            len(s["questions"]) for a in built for s in a["stages"]
        ),
    }


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--limit-aoc", default=None)
    args = ap.parse_args()

    t0 = time.time()
    corpus = load_corpus_structures()
    corpus_set = set(corpus)
    tie = load_tie_breaker()
    tie_set = set(tie)
    print(f"corpus structures: {len(corpus)}, tie-breaker texts: {len(tie)}")

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    log = RejectionLog()
    cache: dict = {}
    used_global: set[str] = set()  # content-level uniqueness across ALL classes

    by_class: dict[str, list[dict]] = {}
    for aoc in AOC_LIST:
        if args.limit_aoc and aoc["key"] != args.limit_aoc:
            continue
        by_class.setdefault(aoc["grade"], []).append(aoc)

    for class_key, aocs in by_class.items():
        aocs_sorted = sorted(aocs, key=lambda a: a["position"])
        data = build_class(class_key, aocs_sorted, corpus, corpus_set,
                           tie, tie_set, log, cache, used_global)
        out_path = OUT_DIR / f"{data['file']}.json"
        out_path.write_text(
            json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8"
        )
        print(f"wrote {out_path.name}: {data['questions_total']} questions "
              f"({len(aocs_sorted)} AOCs)")

    total = 0
    for p in OUT_DIR.glob("EVALORA_*.json"):
        total += json.loads(p.read_text(encoding="utf-8"))["questions_total"]
    print(f"TOTAL questions: {total}")
    print("rejections:", json.dumps(log.summary(), indent=1))
    print(f"elapsed {time.time() - t0:.1f}s")


if __name__ == "__main__":
    main()
