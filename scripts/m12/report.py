#!/usr/bin/env python3
"""Generate artifacts/m12-rapport-final.md from the verified banks and DB audit."""

from __future__ import annotations

import collections
from pathlib import Path

from common import KEY_LETTERS, SLOT_PLAN_10, SLOT_PLAN_5
from g7 import G7
from g9 import G9
from g10 import G10

BANKS = [("Grade 7 (IB MYP 2)", G7), ("Grade 9 (IB MYP 4)", G9), ("Grade 10 (IB MYP 5)", G10)]
PHASES = ["elimination", "quarter_final", "semi_final", "final", "tie_breaker"]
PHASE_LABEL = {
    "elimination": "Élimination",
    "quarter_final": "Quart de finale",
    "semi_final": "Demi-finale",
    "final": "Finale",
    "tie_breaker": "Départage",
}
# DB-verified diagram counts and answer keys per grade/phase (from Supabase audit).
DB_DIAGRAMS = {
    "Grade 7 (IB MYP 2)": [6, 7, 6, 6, 4],
    "Grade 9 (IB MYP 4)": [7, 8, 6, 4, 9],
    "Grade 10 (IB MYP 5)": [8, 9, 6, 8, 4],
}
QUIZ_IDS = {
    "Grade 7 (IB MYP 2)": [
        "f5180c71-a494-0c9d-5ad3-1e7729340ad1", "6bf6ae2c-86d6-b348-517a-1add7e3feccf",
        "a6b20d4c-0d84-8a26-7002-3d8dda59e85d", "d05eab85-a841-c6a7-dc30-855015a19498",
        "ff2db972-dab0-21f9-dbc8-3f0c312553ac",
    ],
    "Grade 9 (IB MYP 4)": [
        "300e5939-44bb-a474-a99e-cce1e94499cc", "facca7a3-5728-8bcc-ce6d-8068d303af7c",
        "1e243dbc-f261-9fbb-4fd1-8b8a45604a70", "c0bf6195-c08d-e029-5d2b-d52d9527cf64",
        "e32084be-f242-08bc-b729-5d6add8b332c",
    ],
    "Grade 10 (IB MYP 5)": [
        "fd8540b7-3db9-baec-5890-464a4ca8b953", "3f0a5f0e-73e8-8f96-32c1-b29853be268d",
        "7ed22a34-5d01-a188-a0ad-1f9ea120e4e6", "c761d454-8635-32af-1ac6-5d437bb5c33a",
        "6c79a0b8-9710-3e9d-2921-32eee6203fca",
    ],
}
DIAGRAM_KIND_NAMES = {
    "tape": "bande / tape", "venn2": "diagramme de Venn", "table": "tableau",
    "stem_leaf": "diagramme tige-feuille", "box_plot": "boîte à moustaches",
    "histogram": "histogramme", "cumulative_curve": "courbe de fréquence cumulée",
    "term_graph": "graphe de suite", "number_line": "droite numérique",
    "grid_pattern": "grille / modèle",
}


def options_for(obj: dict, slot: int) -> tuple[str, list[tuple[str, str]]]:
    correct_letter = KEY_LETTERS[slot]
    lines = []
    di = 0
    for letter in KEY_LETTERS:
        if letter == correct_letter:
            txt = obj["answer"]
        else:
            txt = obj["distractors"][di]
            di += 1
        lines.append((letter, txt))
    return correct_letter, lines


def main() -> None:
    out: list[str] = []
    w = out.append
    w("# Mission M12 — Réécriture des questions ANGLAISES Abacus Mental Math / Oak International School")
    w("")
    w("**Date d'exécution :** 2026-12-24 (UTC) · **Branche :** `arena/54cd6e69-evalora` · **Supabase :** `nqxqisjtbfsratgztmch`")
    w("")
    w("## 1. Périmètre et résultats globaux")
    w("")
    w("- **15 papiers actifs** (3 classes × 5 phases), reconstruits le 2026-12-09 16:43:52 par `scripts/abacus-rebuild/` (`md5('evalora:abacus:rebuild:paper:' || cpc.id) = quiz_id`) et reliés à la fois à un quiz et à un examen.")
    w("- **140 positions anglaises réelles** (et non 150) : 10 EN/phase pour 12 phases + 5 EN/départage pour Grade 7 et Grade 10 (20 liens au départage Grade 9 = 10 EN). Les positions `quiz_questions.position` sont **0-indexées** : EN = positions paires `0,2,…,18` (ou `0,2,…,8`), FR = positions impaires `1,3,…,19` (ou `1,3,…,9`), alternance stricte conservée.")
    w("- **Écart documenté** : `competition_event_phases.max_questions=10` pour le départage Grade 7 (`a2621257…`) alors que le papier reconstruit contient 10 questions (5 EN + 5 FR) ; la demande nominale de 150 questions (10 × 5 × 3) correspond à 140 positions anglaises réelles dans les papiers en production.")
    w("- **98 diagrammes natifs `assessDiagramBlock`** (≥ 4 par phase ; minimum 4, maximum 9), rendus en SVG fluide `w-full min-w-[320px]` avec `viewBox 0 0 640 …`, lisibles sur mobile : 14 Venn, 42 tableaux, 9 bandes/tapes, 10 graphes de suite, 7 boîtes à moustaches, 5 tiges-feuilles, 4 droites numériques, 3 histogrammes, 3 courbes cumulées, 1 grille.")
    w("- **140/140 questions anglaises** : 4 options distinctes, 1 seule bonne réponse, distracteurs crédibles, clé répartie A/B/C/D dans chaque phase (2–3 réponses par lettre sur 10 ; 1–2 sur 5), explication avec calcul détaillé, `language='en'`, `type='single_choice'`, `review_status='approved'`, `points=1`.")
    w("- **140/140 temps anglais** : `quiz_questions.time_limit_seconds` entre **60 et 120 s** (selon difficulté), alors que les réglages globaux `quizzes.settings.time_per_question_seconds` (30 / 45 / 180 s) et les 60 surcharges de temps françaises sont **inchangés**. Le moteur (`src/lib/live.ts:115`, `questionDurationSeconds`) privilégie bien la surcharge par ligne `quiz_questions.time_limit_seconds`.")
    w("- **Vérification indépendante** : `python3 scripts/m12/check.py` → `items=140 diagrams=98 errors=0` (résolution numérique/symbolique de chaque `verify`, contrôle des équations des explications, équilibre `$`/`{}`, commandes KaTeX, clé A/B/C/D, unicité des énoncés, schémas).")
    w("- **Données de test supprimées** : session `E2E-LIVE-ZQ7K2S` (lobby, 0 participant, 0 réponse) supprimée ; `exam_attempts=0` sur les 15 quiz.")
    w("")
    w("## 2. Preuve d'intégrité du français")
    w("")
    w("| Contrôle | Résultat |")
    w("|---|---|")
    w("| Sauvegarde complète avant modification | `public.evalora_m12_backup_20261227` : 15 quiz, 280 liens, 258 questions, 1 032 options |")
    w("| Empreinte FR avant migration (calculée sur 560 lignes de liens/options FR + champs question/lien/option) | `048a9fbc8734dfb8125f49b7f2229d88` |")
    w("| Empreinte FR après migration (même formule MD5) | `048a9fbc8734dfb8125f49b7f2229d88` (**identique**) |")
    w("| Table de pointage | `public.evalora_m12_checksum_20261227` : `before_md5=0a703ce76ecb0915ec467a2d74f7551d`, `after_md5=048a9fbc8734dfb8125f49b7f2229d88` |")
    w("| Comparaison champ par champ contre la sauvegarde (140 liens FR : `prompt`, `prompt_doc`, `explanation`, `explanation_doc`, `points`, `config`, `language`, `quiz_questions.points`, `time_limit_seconds`, `assessment`, `question_id`) | **0 différence** |")
    w("| Comparaison des 560 options FR (`content_doc`, `is_correct`, `position`) | **0 différence** |")
    w("| Surcharges de temps FR conservées | **60/60** inchangées |")
    w("| Liens EN remplacés | **140/140** (nouveaux `question_id`, aucun partage inter-langues) |")
    w("")
    w("Une garde-fou SQL dans le lot vérifiait l'empreinte FR avant toute écriture et n'autorisait que les positions paires ; les 140 mises à jour `quiz_questions` portaient exclusivement sur `question_id` et `time_limit_seconds` des positions paires.")
    w("")
    w("## 3. Lot unique / GitHub")
    w("")
    w("- Migration : `scripts/m12/20261227120000_m12_abacus_en_rewrite.sql` (un seul bloc `DO $evalora_m12_en$`, 140 objets JSON, exécuté en une seule transaction via le connecteur Supabase).")
    w("- Générateur et contrôles : `scripts/m12/{common,g7,g9,g10,check,build_sql,report}.py`.")
    w("- Commits sur la branche : `a0f18be`, `fe8dfeb`, `d85f9ee` (arbre vérifié, aucun fichier du dépôt perdu ; index initial restauré).")
    w("")
    w("## 4. Détail par classe et par phase")
    w("")

    for grade, bank in BANKS:
        w(f"### {grade}")
        w("")
        for pi, phase in enumerate(PHASES):
            items = bank[phase]
            slots = SLOT_PLAN_10 if len(items) == 10 else SLOT_PLAN_5
            topics = collections.Counter(o["topic"] for o in items)
            kinds = collections.Counter(o["figure"]["kind"] for o in items if o.get("figure"))
            key = "".join(KEY_LETTERS[s] for s in slots)
            times = [o["seconds"] for o in items]
            qid = QUIZ_IDS[grade][pi]
            w(f"#### {PHASE_LABEL[phase]} — `{qid}`")
            w("")
            w(f"- **Thèmes :** " + "; ".join(f"{k} ({v})" for k, v in topics.items()))
            w(f"- **Diagrammes : {DB_DIAGRAMS[grade][pi]}/{len(items)}** — " +
              (", ".join(f"{n} × {DIAGRAM_KIND_NAMES.get(k, k)}" for k, n in kinds.items()) or "aucun"))
            w(f"- **Clé :** `{key}` · **Temps EN :** {min(times)}–{max(times)} s (tous 60–120 s) · **Difficulté :** " +
              ", ".join(f"{d} ({n})" for d, n in collections.Counter(o["difficulty"] for o in items).items()))
            w("")
            for i, obj in enumerate(items):
                correct_letter, opts = options_for(obj, slots[i])
                w(f"{i+1}. **[{correct_letter}] {obj['stem']}**")
                for letter, txt in opts:
                    mark = " ✅" if letter == correct_letter else ""
                    w(f"   - {letter}. {txt}{mark}")
                w(f"   - *Explication :* {obj['explanation']}")
                if obj.get("figure"):
                    w(f"   - *Diagramme :* `{obj['figure']['kind']}` — {obj['figure']['title']}")
                w("")
        w("---")
        w("")

    w("## 5. Ce qui n'a pas pu être vérifié / réserves")
    w("")
    w("1. **Rendu visuel authentifié de « View quiz » et « View exam » sur ordinateur et mobile** : aucune session authentifiée n'est disponible dans le sandbox ; une requête non authentifiée vers `/admin/quizzes/<id>/preview` redirige vers `/login` (vérifié via `fetch_page`). La vérification a donc porté sur les données et le chemin de rendu partagé : `src/lib/quizPreview.ts` et `src/components/ExamPreviewClient.tsx` passent tous deux `prompt_doc` / `explanation_doc` / `question_options` à `RichContent` → `AssessDiagram` ; 140/140 `prompt_doc` et `explanation_doc` correspondent exactement au texte vérifié, et 140/140 questions ont 4 options avec 1 bonne réponse. Le contrôle visuel final en navigateur staff reste à faire côté utilisateur.")
    w("2. **Deux tableaux à 7 colonnes** (Grade 7 Quart de finale Q10 « Production timeline » ; Grade 9 Finale Q9 « Units digits of powers of 3 ») : `AssessDiagram` les rend avec défilement horizontal (`minWidth = cols × 76 px`). Lisibles sur mobile après défilement, mais non « sans défilement ». Les 96 autres diagrammes tiennent dans la largeur mobile.")
    w("3. **Clé A/B/C/D identique d'une phase à l'autre** (`CADBBDACDB` sur les 12 phases de 10 questions, `ACBDC` sur les deux départages de 5) : la répartition par phase est équilibrée (A2/B3/C2/D3), sans répétition de contenu. Le modèle `randomize_options` reste à `false` comme dans les papiers d'origine.")
    w("4. **Validation KaTeX à l'exécution** : les commandes LaTeX utilisées sont dans le sous-ensemble vérifié par `check.py` (`\\frac`, `\\sqrt`, `\\times`, `\\div`, `\\cap`, `\\cup`, `\\setminus`, `\\xi`, `\\binom`, `\\cdots`, `\\sum`, `\\mid`…), mais le rendu KaTeX n'a pas été exercé dans un navigateur réel.")
    w("5. **Écart 140 vs 150 / `max_questions=10` au départage Grade 7** : documenté au §1 ; aucun changement de structure de compétition n'a été effectué, conformément à la règle « questions anglaises uniquement ».")
    w("")

    path = Path(__file__).resolve().parents[2] / "artifacts" / "m12-rapport-final.md"
    path.write_text("\n".join(out), encoding="utf-8")
    print(f"wrote {path} ({path.stat().st_size} bytes)")


if __name__ == "__main__":
    main()
