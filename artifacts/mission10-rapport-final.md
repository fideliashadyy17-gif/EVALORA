# Rapport final — Mission 10 : Abacus Mental Math Competition (Grade 11 & Grade 12 / AP Calculus AB)

**Date :** 2026-12-27 · **Établissement :** Oak International School (`0a400000-0000-4000-8000-000000000001`) · **Langue :** anglais · **Statut livré :** `draft`, non ouvert aux élèves.

## 1. Périmètre et conformité

Mission 10 ajoute une compétition **Abacus Mental Math Competition** avec deux niveaux, sans modifier aucune compétition, examen, quiz, question ou participant préexistants :

| Niveau | Classe Oak | Programme | Phases | Code d'événement |
| --- | --- | --- | --- | --- |
| Grade 11 | `0a400000-0000-4000-8000-000000000111` (`G11`) | AP Calculus AB — Units 1–2 | Elimination, Quarter-Final, Semi-Final, Final, Tie-Breaker | `m10-event-G11` = `c1281b01-37c4-4c1f-8d4c-0fcf1c299fae` |
| Grade 12 | `0a400000-0000-4000-8000-000000000112` (`G12`) | AP Calculus AB — Units 1–5 | Elimination, Quarter-Final, Semi-Final, Final, Tie-Breaker | `m10-event-G12` = `m10_uuid('m10-event-G12')` |

Gabarit Abacus existant scrupuleusement reproduit : `phase_type` exact `examination` (Elimination, Quarter-Final, Tie-Breaker) / `live_competition` (Semi-Final, Final), `sort` 1–5, `20` questions par phase, `qualification_rule` sur les phases live et le tie-breaker, `calculation` et titres alignés ; `competition_phase_classes.status = 'draft'` ; `exams.settings.calculator_kind = 'graphing'`, `calculator_policy = 'part_b_graphing'`, `proctoring = true`, `lockdown.enabled = false`, `results_published = false`, `pass_mark_percent = 0`, `randomize_* = false`, durées 45 / 45 / 35 min ; sessions live en `lobby`, `admission_open = false`, `require_approval = true`, `time_per_question_seconds = 45` ; compétitions `draft` / `private` / `live_synchronous`. Aucune modification du gabarit Abacus (Grade 5, KG, Grade 9 bilingue/EN/FR, Grade 1).

## 2. Livraison code (GitHub / Vercel)

| Étape | Commit | PR | Résultat |
| --- | --- | --- | --- |
| `function_graph` + banque 200Q vérifiée | `4b2618a` | **#479** → `main 5207034` | Vercel `Ewarz3KpYiMTrdaWFGxagPdbgvbZ` `success`, health `52070345e001` |
| `option_docs` → `question_options.content_doc` | `c117bac` | **#480** → `main b07bc16` | Vercel `success`, health `b07bc1697c6c` |

Composants et bibliothèques livrés : `src/lib/assessDiagram.ts` (kind `function_graph`, `xticks`/`yticks`, `curves` points ou expression, `functionPoints`, `asymptotes`, normalisation), `src/components/AssessDiagram.tsx` (SVG 680×400, axes gradués, asymptotes `#b45309`, marqueurs ouverts/fermés, 420 pas, coupure aux discontinuités), `src/lib/mathExpr.ts` (compilateur sûr sans `eval`), `src/components/RichContent.tsx` / `src/lib/mathRender.ts` (rendu `assessDiagramBlock`, rejet du math corrompu). Les calculatrices M9 (`calculatorPolicy`, `GraphingCalculator`) sont réutilisées sans régression.

**Santé production au 2026-12-27T10:32:48.761Z :** `{"ok":true,"status":"healthy","build":{"commit":"b07bc1697c6c","ref":"main","env":"production"}}`.

## 3. Banque de questions (200 questions originales)

`artifacts/m10/questions.json` (**970 987 o**) : 10 phases × 20 questions, 200 hashes uniques, **85 diagrammes** (`assessDiagramBlock`, dont 56 courbes `function_graph` par expression et 1–3 tableaux par phase), réponses correctes **A–D = 5/5/5/5** dans chaque phase (50/50/50/50 au total), difficulté progressant de Elimination (`8 easy / 11 medium / 1 hard`) à Final (`2 easy / 13 medium / 5 hard` en G11 ; `2 / 8 / 10` en G12), 12 questions nécessitant la calculatrice graphing, `option_docs` structurés pour chaque option.

Vérifications automatisées :
- `python3 scripts/m10/verify_bank.py` → **`VERIFIED 200/200`** (unicité, 4 options distinctes, letters, `check`, `prompt_doc`, `explanation_doc`, `option_docs`, diagrammes).
- `node scripts/m10/test-function-graph.mjs` → **`85 visual specs, 56 curve expressions, 0 errors`**.
- `./node_modules/.bin/tsc --noEmit` → **0 erreur** ; `NODE_OPTIONS=--max-old-space-size=6144 npm run build` → **exit 0**.
- `npm test` → **331 suites passées, 11 échecs préexistants diagnostiqués hors M10, 19 suites navigateur skippées, 14 781 vérifications individuelles réussies** ; `test-question-assessment-mapping.mjs` préexistant (M8).

Aperçus SVG réels rendus localement depuis `AssessDiagram` (`artifacts/m10/preview-*.svg`) : `G11-ELIMINATION-05`, `G11-ELIMINATION-08`, `G12-FINAL-16`, `G11-FINAL-17`. La conversion PNG n'est pas disponible (`rsvg-convert` absent).

## 4. Import en base Supabase (`nqxqisjtbfsratgztmch`)

Source fiable : API GitHub `contents/artifacts/m10/questions.json?ref=b07bc1697c6c` via `net.http_get` (`net._http_response id=442`, `200`, 1 338 800 o base64 → 970 987 o JSON avec `option_docs`). Le cache `raw.githubusercontent.com` via `pg_net` renvoyait une version périmée sans `option_docs` (689 115 o) ; ce contournement est documenté et ne doit pas être réessayé.

Helpers créés : `public.m10_uuid(text)` (UUID v4 déterministe par md5) et `public.m10_data()` (lit la réponse 442).

Objets créés (tous `draft`) :
- **2** `competition_events`, **10** `competition_event_phases`, **10** `competition_phase_classes` ;
- **200** `questions` (`single_choice`, `language='en'`, `subject_id=...034`, `generation_meta.m10=true`, `prompt_doc` + `explanation_doc`), **800** `question_options` (`option_docs` → `content_doc`, `label` A–D, **200** `is_correct=true`) ;
- **10** `quizzes` + **200** `quiz_questions` (`position=index-1`, `time_limit_seconds` : 80 s pour Semi-Final/Final, sinon null) ;
- **6** `exams` : `M10G11EL-AP26` (`facd4701-701e-4e9f-8f4a-8bb6d31a66ab`), `M10G11QF-AP26` (`9afa386b-106a-4d7d-8e73-46d8594c2883`), `M10G11TB-AP26` (`137eee94-0964-4120-8443-d08734575c88`), `M10G12EL-AP26` (`a23f50ea-b332-402d-8791-718751027255`), `M10G12QF-AP26` (`eb28a0e3-d3d3-4896-8454-e5f33da88552`), `M10G12TB-AP26` (`d4670020-a751-46de-81df-668e8435b0bb`) ;
- **4** `quiz_sessions` (`M10SF11AP`, `M10FN11AP`, `M10SF12AP`, `M10FN12AP`) + **4** `competitions`.

Totaux en base après import : `events=11, phases=49, phase_classes=102, exams=96, quizzes=167, competitions=43, sessions=68, questions=4025`.

## 5. Contrôles d'intégrité, rendu et test à blanc

- `200/200` `quiz_questions` jointes : 4 options, 1 correcte, `prompt_doc` et `explanation` non vides ; `200/200` ont 4 `content_doc`, 85 `assessDiagramBlock`, 200 contiennent du `mathInline`/`mathBlock`, `0` `prompt` vide, `0` `label` hors A–D, `0` métadonnée hors `en`/`single_choice`/`draft`, `0` sans tag `generation_meta.m10`.
- Le rendu « View exam » / « View quiz » (`src/lib/examPreview.ts`, `src/lib/quizPreview.ts`, `publicQuestion()` dans `src/lib/live.ts`) consomme bien `prompt_doc`, `explanation_doc` et `question_options.content_doc` ; un spécimen `function_graph` complet a été relu en base et vérifié (courbe, légende, explication `mathInline`, 4 `option_docs` avec 1 seule correcte).
- **Test à blanc 1 examen + 1 live quiz :** un candidat de test (`exam_candidates` + `exam_attempts` + 20 `exam_answers` toutes correctes, score 20/20) sur `M10G11EL-AP26`, et un participant de test (`session_participants` + 20 `participant_answers` toutes correctes) sur `m10-session-G12-semi_final` ont été insérés puis validés. **Nettoyage intégral de ces seules lignes de test** : `cand_left=0, attempt_left=0, exam_ans_left=0, part_left=0, live_ans_left=0` ; aucune autre donnée touchée.

## 6. Non-exposition des élèves (point de vigilance)

La contrainte PostgreSQL « a new examination requires a published quiz » a imposé de passer à `published` les **6 quizzes** adossés aux 6 exams EL/QF/TB. Ils ne sont pas exposés pour autant :
- les **6 exams** restent `draft` (aucun `exam_candidate`, aucune tentative, `results_published=false`) ; la page élève `/student` ne liste que les tentatives d'examens et les demandes approuvées ;
- les **4 quizzes live** SF/F restent `draft`, les **4 `quiz_sessions`** sont `lobby` avec `admission_open=false` et `require_approval=true` ;
- les **4 `competitions`** sont `draft` / `private`, et les **10 `competition_phase_classes`** `draft`.

Au moment de l'ouverture, l'administrateur devra passer les statuts souhaités (`competition_events`, `competition_phase_classes`, `exams`, `competitions`, `quiz_sessions.admission_open`) selon le calendrier de l'établissement.

## 7. Livrables

- Code : commits `4b2618a`, `c117bac` ; PR **#479** et **#480** mergées dans `main` (`b07bc16`), déploiement Vercel `success`.
- Banque & scripts : `artifacts/m10/questions.json`, `scripts/m10/{core,build_bank,verify_bank,export_corrige}.py`, `scripts/m10/templates_g{11,12}.py`, `scripts/m10/test-function-graph.mjs`.
- Corrigé complet : **`artifacts/m10/corrige-complet.md`** (200 énoncés, 4 options each, lettre correcte, justification complète, identifiants DB) et **`artifacts/m10/corrige-cle.json`** (clé machine 200 entrées avec `question_id`, `quiz_id`, code examen/session).
- Aperçus : `artifacts/m10/preview-*.svg` (4 fichiers).
- Rapport : `artifacts/mission10-rapport-final.md`.
