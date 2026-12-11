#!/usr/bin/env python3
"""Build every available Abacus preparation question bank.

The banks are produced from the Areas of Concentration that were actually
submitted and approved in Evalora.  The rule implemented here is the one the
programme asked for:

    English AOC only   → one English PDF
    French AOC only    → one French PDF
    both AOCs          → ONE bilingual PDF (English part, then French part)
    neither            → nothing is produced for that class

Usage:  python3 scripts/question-banks/build.py [--only CLASS] [--check]
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import model
import pdfkit as pk
from build_pdf import build_bank_pdf

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "question-banks"

# ── classes whose preparation banks already exist: never regenerate ────────
COMPLETED = {"Grade 1", "Grade 3", "Grade 7", "Grade 9", "Grade 10"}

# ── AOCs exactly as approved in the Evalora submissions ───────────────────
AOC = {
    ("KG", "fr"): [
        "Le nombre qui vient immédiatement avant, entre, après",
        "Comparaison des nombres",
        "Suite numérique",
        "Dénombrement des quantités",
        "Les formes géométriques",
        "Compter à rebours",
        "Les solides",
        "Ordonner les nombres par ordre croissant",
        "Identification des nombres parmi d'autres",
        "Addition",
        "Soustraction",
    ],
    ("Grade 2", "en"): [
        "Number up to 200",
        "Addition",
        "Subtraction",
        "Numbers up to 1000",
    ],
    ("Grade 2", "fr"): [
        "Addition sans retenue, des nombres de 0 à 300",
        "Addition avec retenue, des nombres de 0 à 300",
        "Soustraction sans retenue, des nombres de 0 à 300",
        "Soustraction avec retenue, des nombres de 0 à 300",
        "Ranger les nombres dans l'ordre croissant et décroissant",
        "Comptage et décomptage des nombres",
    ],
    ("Grade 5", "en"): [
        "Number systems — factors and multiples",
        "Addition and subtraction of numbers",
        "Decimals",
        "Word problems on multiplication and division",
        "Fractions",
        "Percentages",
    ],
    ("Grade 5", "fr"): [
        "L'addition, la soustraction, la multiplication et la division des nombres",
        "Les fractions, la comparaison des fractions, addition et soustraction des "
        "fractions, prendre la dixième d'un nombre",
        "Les périmètres du carré, du rectangle. Les droites parallèles et perpendiculaires",
        "Les nombres complexes. Le calcul de la durée, l'heure d'arrivée, l'heure du "
        "départ, addition et soustraction des nombres complexes",
    ],
    ("Grade 11", "fr"): [
        "Calcul dans R",
        "Fonction numérique d'une variable réelle",
    ],
    ("Grade 12", "fr"): [
        "Droites et plans de l'espace",
        "Vecteurs de l'espace",
        "Équations et inéquations du second degré",
    ],
    ("Grade 6", "en"): [
        "Place values",
        "Factors: LCM and HCF",
        "Negative and positive numbers",
        "Roots and cube roots",
        "Equations, substitution method, integers",
        "Basic geometrical ideas",
    ],
}

CLASS_META = {
    # (label shown next to the grade, grade, subject) — label defaults to the
    # grade itself for classes that have no local curriculum name.
    "KG": ("KG", "KG", "Mental Mathematics"),
    "Grade 2": ("CP", "Grade 2", "Mental Mathematics"),
    "Grade 5": ("CM1", "Grade 5", "Mental Mathematics"),
    "Grade 6": ("CM2 — MYP 1", "Grade 6", "Mathematics"),
    "Grade 11": ("Higher Mathematics", "Grade 11", "Higher Mathematics"),
    "Grade 12": ("Higher Mathematics", "Grade 12", "Higher Mathematics"),
}

GENERATORS = {
    ("Grade 2", "en"): "bank_cp_en",
    ("Grade 2", "fr"): "bank_cp_fr",
    ("Grade 5", "en"): "bank_cm1_en",
    ("Grade 5", "fr"): "bank_cm1_fr",
    ("Grade 6", "en"): "bank_g6_en",
    ("KG", "fr"): "bank_kg_fr",
    ("Grade 11", "fr"): "bank_g11_fr",
    ("Grade 12", "fr"): "bank_g12_fr",
}

FILENAME = {
    ("Grade 2", "en"): "Grade2_CP_Mathematics_Question_Bank_EN.pdf",
    ("Grade 2", "fr"): "Grade2_CP_Mathematiques_Banque_Questions_FR.pdf",
    ("Grade 5", "en"): "Grade5_CM1_Mathematics_Question_Bank_EN.pdf",
    ("Grade 5", "fr"): "Grade5_CM1_Mathematiques_Banque_Questions_FR.pdf",
    ("Grade 6", "en"): "Grade6_MYP1_Mathematics_Question_Bank_EN.pdf",
    ("Grade 11", "fr"): "Grade11_Mathematiques_Banque_Questions_FR.pdf",
    ("Grade 12", "fr"): "Grade12_Mathematiques_Banque_Questions_FR.pdf",
    ("KG", "fr"): "KG_Mathematiques_Banque_Questions_FR.pdf",
}

BILINGUAL = {
    "Grade 2": "Grade2_CP_Mathematics_Question_Bank_Bilingual_EN_FR.pdf",
}

# Classes that keep one PDF per language even though both AOCs are approved.
# Grade 5 is here deliberately: the English bank is already published and must
# not be replaced, and the French bank is published as its own standalone
# edition rather than being merged into a bilingual volume.
SEPARATE = {"Grade 5"}


def _emit(grade: str, parts, built: dict, report: list) -> None:
    """Write one document for `grade` over the given language parts."""
    parts = list(parts)
    label, class_grade, subject = CLASS_META[grade]
    sections = [(lang, built[(grade, lang)]) for lang in parts if (grade, lang) in built]
    aocs = []
    for lang in parts:
        for a in AOC[(grade, lang)]:
            if a not in aocs:
                aocs.append(a)
    language_label = {
        ("en",): "English",
        ("fr",): "French (français)",
        ("en", "fr"): "Bilingual — English and French",
        ("fr", "en"): "Bilingual — English and French",
    }[tuple(sorted(parts))]
    if len(parts) == 2:
        # both AOCs approved: one bilingual document
        name = BILINGUAL.get(grade)
        if name is None:
            raise SystemExit(
                f"{grade} now has both an English and a French bank; add its "
                f"bilingual filename to BILINGUAL in build.py"
            )
    else:
        name = FILENAME[(grade, parts[0])]
    if grade == "Grade 5" and parts == ["fr"]:
        title = f"Banque de questions de préparation\n{grade} — Mathématiques"
    else:
        title = (f"{subject} Preparation\nQuestion Bank — {grade}"
                 if subject != "Mathematics"
                 else f"Mathematics Preparation\nQuestion Bank — {grade}")
    meta = pk.DocMeta(
        class_grade=grade,
        class_label=label,
        title=title,
        subtitle=("Bilingual edition · Édition bilingue" if len(parts) == 2
                  else ("Édition française" if (grade == "Grade 5" and parts[0] == "fr")
                        else "French edition" if parts[0] == "fr" else "English edition")),
        languages=parts,
        aoc_source="Approved Areas of Concentration, Evalora competition submissions",
        version="1.0",
        prepared=("Décembre 2026" if (grade == "Grade 5" and parts == ["fr"])
                  else "December 2026"),
        # Grade 5's French edition is a new standalone volume, so it is set in
        # French throughout. The older French-only banks (11, 12, KG) are
        # already published and keep their existing furniture untouched.
        chrome="fr" if (grade == "Grade 5" and parts == ["fr"]) else "en",
    )
    doc_bank = {
        "class_grade": grade,
        "class_label": label,
        "language_label": language_label,
        "aocs": aocs,
        "sections": sections,
        "cover_note": ("Prepared for the Abacus Mental Math Competition. The English part follows the "
                       "English AOC; the French part follows the French AOC. Each part is self-contained."
                       if len(parts) == 2 else
                       "Prepared for the Abacus Mental Math Competition, following exactly the "
                       "approved Area of Concentration for this class."
                       if not (grade == "Grade 5" and parts == ["fr"]) else
                       "Préparé pour la Compétition de calcul mental Abacus, en suivant "
                       "exactement le domaine de concentration approuvé pour cette classe."),
    }
    out = OUT / name
    result = build_bank_pdf(doc_bank, out, meta)
    print(f"built {out.relative_to(ROOT)}  pages={result['pages']}")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--only", default=None)
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    report = []
    built = {}

    for (grade, lang), module_name in sorted(GENERATORS.items()):
        if args.only and args.only != grade:
            continue
        if grade in COMPLETED:
            raise SystemExit(f"{grade} already has a bank; refusing to regenerate it")
        module = __import__(module_name)
        bank = module.build()
        whitelist = AOC[(grade, lang)]
        errors = model.validate_bank(bank, whitelist)
        built[(grade, lang)] = bank
        report.append({
            "class": grade, "language": lang, "items": len(bank["items"]),
            "errors": errors, "checksum": model.bank_checksum(bank),
            "difficulties": model.difficulty_counts(bank["items"]),
            "answers": model.answer_distribution(bank["items"]),
        })
        print(f"{grade:8s} {lang}  {len(bank['items']):3d} items  "
              f"{len(errors)} validation errors")

    if args.check:
        bad = [r for r in report if r["errors"]]
        for r in bad:
            print(f"\n{r['class']} / {r['language']}:")
            for e in r["errors"][:20]:
                print("  -", e)
        print("\nvalidation:", "FAILED" if bad else "clean")
        return 1 if bad else 0

    # one document per class: bilingual when both languages exist, unless the
    # class is listed in SEPARATE and gets one volume per language instead
    for grade in sorted({g for g, _ in GENERATORS}):
        all_parts = sorted({lang for (g, lang) in GENERATORS if g == grade})
        if not all_parts:
            continue
        if grade in SEPARATE:
            for only in all_parts:
                _emit(grade, [only], built, report)
            continue
        _emit(grade, all_parts, built, report)

    (OUT / "manifest.json").write_text(json.dumps({
        "generated": "repo-local build",
        "banks": report,
    }, indent=2, ensure_ascii=False), encoding="utf-8")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
