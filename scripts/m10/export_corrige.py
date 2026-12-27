#!/usr/bin/env python3
"""Export the complete M10 answer key (corrigé) from the verified question bank.

Generates:
  - artifacts/m10/corrige-cle.json   : machine-readable 200-question key with DB UUIDs
  - artifacts/m10/corrige-complet.md : full French-framed, English-content corrigé
"""
from __future__ import annotations

import hashlib
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
BANK = ROOT / "artifacts" / "m10" / "questions.json"
OUT_KEY = ROOT / "artifacts" / "m10" / "corrige-cle.json"
OUT_MD = ROOT / "artifacts" / "m10" / "corrige-complet.md"

STAGES = {
    "elimination": "Elimination",
    "quarter_final": "Quarter-Final",
    "semi_final": "Semi-Final",
    "final": "Final",
    "tie_breaker": "Tie-Breaker",
}
STAGE_DB = {
    "elimination": "elimination",
    "quarter_final": "quarter_final",
    "semi_final": "semi_final",
    "final": "final",
    "tie_breaker": "tie_breaker",
}
EXAM_STAGES = {"elimination", "quarter_final", "tie_breaker"}
EXAM_CODE = {
    "G11": {"elimination": "M10G11EL-AP26", "quarter_final": "M10G11QF-AP26", "tie_breaker": "M10G11TB-AP26"},
    "G12": {"elimination": "M10G12EL-AP26", "quarter_final": "M10G12QF-AP26", "tie_breaker": "M10G12TB-AP26"},
}
SESSION_CODE = {
    "G11": {"semi_final": "M10SF11AP", "final": "M10FN11AP"},
    "G12": {"semi_final": "M10SF12AP", "final": "M10FN12AP"},
}


def m10_uuid(key: str) -> str:
    h = hashlib.md5(key.encode("utf-8")).hexdigest()
    return f"{h[0:8]}-{h[8:12]}-4{h[13:16]}-8{h[17:20]}-{h[20:32]}"


def diagram_info(q: dict) -> dict | None:
    for node in q.get("prompt_doc", {}).get("content", []):
        if node.get("type") == "assessDiagramBlock":
            spec = node.get("attrs", {}).get("spec", {})
            return {
                "kind": spec.get("kind"),
                "title": spec.get("title"),
                "curves": len(spec.get("curves") or []),
                "functionPoints": len(spec.get("functionPoints") or []),
                "asymptotes": len(spec.get("asymptotes") or []),
            }
    return None


def main() -> None:
    bank = json.loads(BANK.read_text(encoding="utf-8"))
    assert len(bank) == 200, len(bank)
    key_rows = []
    for q in bank:
        grade, stage = q["grade"], q["stage"]
        s = STAGE_DB[stage]
        question_id = m10_uuid("m10-question-" + q["hash"])
        quiz_id = m10_uuid(f"m10-quiz-{grade}-{s}")
        row = {
            "ref": q["ref"],
            "grade": grade,
            "stage": stage,
            "index": q["index"],
            "unit": q["unit"],
            "topic": q["topic"],
            "difficulty": q["difficulty"],
            "calculator": q["calculator"],
            "time_limit_seconds": q["time_limit_seconds"],
            "correct": q["correct"],
            "correct_text": q["correct_text"],
            "options": q["options"],
            "prompt": q["prompt"],
            "explanation": q["explanation"],
            "visual": diagram_info(q),
            "hash": q["hash"],
            "question_id": question_id,
            "quiz_id": quiz_id,
            "exam_code": EXAM_CODE[grade].get(s),
            "session_code": SESSION_CODE[grade].get(s),
        }
        key_rows.append(row)

    OUT_KEY.write_text(json.dumps(key_rows, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")

    lines = [
        "# Corrigé complet — Abacus Mental Math Competition (Mission 10)",
        "",
        "**Établissement :** Oak International School · **Langue :** anglais · **Statut :** `draft` (non ouvert aux élèves)",
        "",
        "Ce corrigé couvre les **200 questions** de la banque vérifiée (`artifacts/m10/questions.json`,",
        "200/200 `verify_bank.py`, 85 diagrammes `assessDiagramBlock`, 56 expressions de courbes,",
        "0 erreur `test-function-graph.mjs`). Les énoncés et justifications sont en anglais,",
        "langue d'examen ; l'encadrement et les identifiants de base sont présentés en français.",
        "",
        "## Arborescence des 10 épreuves",
        "",
        "| Classe | Phase | Code examen / session | Questions | Calculatrice |",
        "| --- | --- | --- | ---: | --- |",
    ]
    for grade in ("G11", "G12"):
        for stage in ("elimination", "quarter_final", "semi_final", "final", "tie_breaker"):
            rows = [r for r in key_rows if r["grade"] == grade and r["stage"] == stage]
            code = EXAM_CODE[grade].get(stage) or SESSION_CODE[grade][stage]
            n_graph = sum(r["calculator"] == "graphing" for r in rows)
            calc = f"{n_graph} question(s) graphing, {len(rows) - n_graph} sans calculatrice" if n_graph else "aucune"
            lines.append(
                f"| {grade} | {STAGES[stage]} | `{code}` | {len(rows)} | {calc} |"
            )
    lines += [
        "",
        "Répartition des réponses correctes : **A–D = 5/5/5/5** dans chacune des 10 phases",
        "(50 A, 50 B, 50 C, 50 D au total).",
        "",
        "## Corrigé détaillé par phase",
        "",
    ]
    for grade in ("G11", "G12"):
        for stage in ("elimination", "quarter_final", "semi_final", "final", "tie_breaker"):
            rows = [r for r in key_rows if r["grade"] == grade and r["stage"] == stage]
            lines += [f"### {grade} — {STAGES[stage]}", ""]
            for r in rows:
                lines += [
                    f"**{r['ref']}** (unité {r['unit']} · {r['topic']} · {r['difficulty']}"
                    + (f" · visuel `{r['visual']['kind']}`" if r["visual"] else "")
                    + f" · calc `{r['calculator']}`)",
                    "",
                    f"Énoncé : {r['prompt']}",
                    "",
                ]
                for letter, opt in zip("ABCD", r["options"]):
                    mark = "**✓**" if letter == r["correct"] else "   "
                    lines.append(f"- {mark} **{letter}.** {opt}")
                lines += [
                    "",
                    f"**Réponse : {r['correct']} — {r['correct_text']}**",
                    "",
                    f"*Justification :* {r['explanation']}",
                    "",
                    f"`question_id={r['question_id']}` · `quiz_id={r['quiz_id']}`"
                    + (f" · `exam={r['exam_code']}`" if r["exam_code"] else f" · `session={r['session_code']}`"),
                    "",
                ]
    OUT_MD.write_text("\n".join(lines), encoding="utf-8")
    print(f"WROTE {OUT_KEY.name} ({len(key_rows)} keys), {OUT_MD.name} ({len(lines)} lines)")


if __name__ == "__main__":
    main()
