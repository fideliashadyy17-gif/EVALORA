# Mission 3 — Rapport final (bilingue EN/FR, Abacus, org Oak)

**Date** : 2026-12-24/25 · **Branche** : `arena/54cd6e69-evalora` (base `main` `b881fe49df4412ac78e2ec24007b6f88d8a20c10`) · **Périmètre** : base de données Supabase uniquement (`nqxqisjtbfsratgztmch`), aucun nouveau commit, aucun redéploiement applicatif.

## 1. Verdict global

| Contrôle | Résultat |
|---|---|
| Quizzes Abacus primaires / liens audités | **50 / 840** |
| `bad_opts` (`nopts <> 4` ou `ncorrect <> 1`) | **0** |
| `q_empty_opts` / `bad_prompts` | **0 / 0** |
| Quizzes bilingues à alternance parfaite EN/FR | **40 / 40** (740 liens ; `ab4c0a6f` corrigé le 2026-12-25) |
| Quizzes mono-lingues Grade 9 (EN) / (FR) | **10** (5 EN `0 FR`, 5 FR `10 FR`), inchangés par conception |
| Corpus Abacus élargi (75 quizzes / 1 300 liens) | `bad_opts=0`, `empty_opts=0`, `bad_prompts=0` |
| Triggers `*_assessment_source_guard` | **4 / 4 `tgenabled=O`** (vérifié après chaque transaction et en fin de session) |
| Sauvegardes M3 | `public.evalora_mission3_backup_20261225` (3 723 Q), `..._opts_backup_20261225` (11 811), `..._qq_backup_20261225` (3 768) |
| Sessions / participants préservés | 64 `quiz_sessions`, 13 `session_participants`, 10 sessions bloquantes intactes |
| Topics `competition_submission_topics` | **71 `approved`** |
| Production (`evalora-edu.online`, `ois.evalora-edu.online`) | `healthy`, `build_commit: b881fe49df44` (probe GH Actions `51831584212` `success`, 18:47Z) |

**Convention retenue** : les questions sont affichées en alternance **EN (position d'affichage impaire) / FR (paire)**. Selon les quizzes, `quiz_questions.position` est 0-based (pair=EN, impair=FR) ou 1-based (impair=EN, pair=FR) ; l'alternance d'affichage est identique dans les deux cas. Le détecteur FR utilise les accents `[éèê…œ]` et des marqueurs lexicaux avec frontières de mots (`[[:<:]]…[[:>:]]`, `~*`), après élimination des faux positifs `angle`, `fraction`, `car`, `of`, `tiles/les`, `litres`.

---

## 2. Synthèse par classe / phase (ancien → nouveau, réponse, transaction, non testé)

Légende : `ENx/FRy` = nombre de prompts anglais / français ; `alt` = questions en alternance EN/FR ; `R` = réponse correcte ; « audit 0 écriture » = vérifié sans aucune modification ; « non testé » = pas de jeu de test spécifique à ce quiz (pas d'E2E navigateur sur les sessions bloquantes).

### KG — 5 quizzes / 100 liens

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `3fd7bba2` | 11 EN / 9 FR, `alt<20` | 10 EN / 10 FR, `alt=20` | pos6 `e1421572` « Combien de carreaux… ? » `R=12` ; pos9 `090a459a` « A number line… » `R=13` ; pos11 `366a59e9` « The table shows… blocks » `R=20` ; `questions.7c77852b` « tiles » | `3fd7bba2`, `742eed68`, `f33aa14b` | E2E navigateur (session `KG5F7A`, `KG9F3C` hors périmètre KG Élim) |
| QF | `07c8c20e` | 11 EN / 9 FR | 10 EN / 10 FR, `alt=20` | pos19 `41c9722e` FR « 6, 6, 9, 6 ? » `R=C`, tag `French` retiré ; pos20 copie `6613d265` ; copies SF `95ec272a`,`1c15c522`,`5d64c35c` | `07c8c20e`, `742eed68`, `f33aa14b` | E2E navigateur |
| SF | `742eed68` | 20 EN / 0 FR | 10 EN / 10 FR, `alt=20` | 18 relinks : pos10 jetons `Groupe B`, pos12 points dorés `8`, pos15 entre 3 et 5 `4`, pos16 `7+8=15`, pos17 `eighteen=18`, pos18 forme `rond`, pos20 rebours depuis 8 `7` | `742eed68` | Session bloquante `KG5F7A` (chronos 90 s) |
| Final | `f33aa14b` | 20 EN / 0 FR | 10 EN / 10 FR, `alt=20` | 20 relinks : pos2 carreaux `C`, pos7 blocks `20`, pos10 jetons `Groupe B`, pos11 `18/14/9/16`, pos15 `2,4,6,8→10`, pos16 `7+8=15`, pos17 `eighteen=18`, pos18 `2,4,6,8→10`, pos19 Ana/Ben/Cid `A`, pos20 `6,6,9,6→9 (C)` | `f33aa14b` | **E2E `KG9F3C` : `FINAL E2E OK`** (0 résidu live) |
| Tie-Breaker | `013c0a85` | 19 EN / 1 FR | 10 EN / 10 FR, `alt=20` | copie FR `64d8b070` pos2, pos18 `1f918b84` « forme rond », pos14 `1c15c522` ; pos7 Sam `4`, pos9 blocks `20`, pos12/10 jetons, pos16 `7+8=15`, pos15 `4`, pos17 `18`, pos20 rebours `7` | `013c0a85`, `742eed68`, `f33aa14b` | E2E navigateur |

### CI / Grade 1 — 5 quizzes / 90 liens

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `61e3214e` | 10 EN / 10 FR | 10/10, `alt=20` | 4 opts / 1 correcte | audit `ncorrect<>1=0`, `>50=0` | E2E navigateur |
| QF | `020cb4e0` | 10 EN / 10 FR | 10/10, `alt=20` | pos11 `e0cb1b12` : « If you swap the two digits of 27… » → « Which number has the most tens? » `R=43` (`29\|43*\|38\|17`) | `020cb4e0` | E2E navigateur |
| SF | `c6417ad1` | 10 EN / 10 FR | 10/10, `alt=20` | inchangé | audit | E2E navigateur |
| Final | `fce05dd0` | 10 EN / 10 FR | 10/10, `alt=20` | inchangé | audit | E2E navigateur |
| Tie-Breaker | `5dc4de25` | 5 EN / 5 FR | 5/5, `alt=10` | inchangé | audit | Sessions bloquantes `3876UG`,`M8QEC3`,`WKT6ZB`,`Y9GLNV` |

### CP / Grade 2 — 5 quizzes / 100 liens (0-based, 26 relinks + 19 corrections)

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `5c676d8e` | 12 EN / 8 FR | 10 EN / 10 FR, `alt=20` | disp18 Zara 6 en 6 `$54$`, disp19 3×25+2×18 `$111$`, disp20 150-68 `$82$` | `5c676d8e` (3 relinks) | E2E navigateur |
| QF | `dd55979b` | 11 EN / 9 FR | 10/10, `alt=20` | disp9 « 10 less than 173 » `$163$`, disp15 Tom marbles `$49$`, disp20 ordre `$108,178,187,218$` | `dd55979b` (3 relinks) | E2E navigateur |
| SF | `efbb6ea4` | 14 EN / 6 FR | 10/10, `alt=20` | disp2 corde 148-59 `$89$ cm`, disp9 `$63$`, disp14 bus 128→205 `$77$ km`, disp15 `$6$ tens`, disp18 `$7$`, disp19 `$347$`, disp20 Zara `$54$` | `efbb6ea4` (7 relinks) | E2E navigateur |
| Final | `c6071fa6` | 16 EN / 4 FR | 10/10, `alt=20` | disp1 `$32$ and $37$`, disp2 `$15$`, disp3 `$45$`, disp6 `$115$`, disp7 `$47$`, disp8 `$49$`, disp9 `$128+72$`, disp11 `$111$`, disp13 `$138$`, disp15 `$254$`, disp16 `$40$`, disp17 `145 F`, disp18 `$85$`, disp19 `$320$`, disp20 `$108$` | `c6071fa6` (15 relinks) | E2E navigateur |
| Tie-Breaker | `1d895593` | 10 EN / 0 FR | 5 EN / 5 FR, `alt=10` | disp2 nombres pairs 10–30 `$11$`, disp3 `$17$`, disp4 `$298$`, disp5 `$111$`, disp6 `$75$`, disp7 `$320$`, disp8 `$192$`, disp9 `$347$`, disp10 `$7$` | `1d895593` (9 relinks) | E2E navigateur |

*Tentative 1-based `dd55979b`/`efbb6ea4` COMMITée puis annulée par restauration `..._qq_backup_20261225` après `23505` sur `c6071fa6` ; 0 copie FR CP.*

### CE1 / Grade 3 — 5 quizzes / 100 liens

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `b70d56b7` | 10 EN / 10 FR | 10/10, `alt=20` | audit 0 écriture | — | E2E navigateur |
| Élimination (twin) | `ab4c0a6f` | 11 EN / 9 FR, `alt=19/20` (EN,EN en Q1-Q2) | 10 EN / 10 FR, `alt=20` (EN impair / FR pair) | **nouvelle question FR `69b26827` en Q2** : « Quel nombre correspond à « six mille trente-quatre » ? » `R=$6\,034$` (`$6\,340$ / $6\,034$* / $6\,304$ / $6\,043$`) ; permutation des paires Q3↔Q4 … Q19↔Q20 pour aligner l'alternance EN/FR sur celle de la classe | `ab4c0a6f` (insert Q + 4 opts + relink Q2 ; permutation 18 positions) | E2E navigateur |
| QF | `81acb0c4` | 10/10, `alt=20` | 10/10, `alt=20` | pos4 `18f65738` « What is $398+407$? » `R=$805$` | `81acb0c4` | E2E navigateur |
| SF | `f0e46522` | 9 FR / 11 EN | 10/10, `alt=20` | pos19 `e87b4ceb` « Que vaut $398+407$ ? » `R=$805$` | `f0e46522` | E2E navigateur |
| Final | `fa6148e9` | 10/10, `alt=20` | 10/10, `alt=20` | pos13 `ab13ccbf` → `e87b4ceb` | `fa6148e9` | E2E navigateur |
| Tie-Breaker | `8dc1f2f8` | 10 EN / 0 FR | 5 EN / 5 FR, `alt=10` | 5 clones FR (tags `Français`, 20 opts, relinks pos1,3,5,7,9) depuis `7f785a43`,`a42dccd3`,`2d38cd59`,`5c8388b8`,`25dfc8b5` ; `questions.c9bf7beb` explanation réparée ; `settings` 30/30/180/180/48 s | `8dc1f2f8` | Sessions bloquantes `49QCL5`,`RV4LXV` |

### CM1 / Grade 5 — 5 quizzes / 90 liens (`0a5e0000`, audit 0 écriture)

| Phase | Ancien | Nouveau | Réponse / observation | Transaction | Non testé |
|---|---|---|---|---|---|
| Élimination | 10 EN / 10 FR | 10/10, `alt=20` | 4 opts / 1 correcte ; faux FR « litres » détecté puis écarté | 0 écriture | E2E navigateur |
| QF | 10/10 | 10/10, `alt=20` | idem | 0 écriture | E2E navigateur |
| SF | 10/10 | 10/10, `alt=20` | idem | 0 écriture | E2E navigateur |
| Final | 10/10 | 10/10, `alt=20` | idem | 0 écriture | E2E navigateur |
| Tie-Breaker | 5/5 | 5/5, `alt=10` | idem | 0 écriture | E2E navigateur |

### G7 / Grade 7 — 5 quizzes / 90 liens

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `f5180c71` | 12 EN / 8 FR | 10/10, `alt=20` | pos17 `12f6dc24` « 250 F +20 % » `$300$ F` ; pos19 `2ae5ed72` angles opposés `48°` | `f5180c71` | E2E navigateur |
| QF | `6bf6ae2c` | 10/10 | 10/10, `alt=20` | audit 0 écriture (faux FR « car » écarté) | — | E2E navigateur |
| SF | `a6b20d4c` | 9 FR / 11 EN | 10/10, `alt=20` | pos19 `1bc1e851` cône r=10, h=9 `R=$942$ cm³` | `a6b20d4c` | E2E navigateur |
| Final | `d05eab85` | 9 FR / 11 EN | 10/10, `alt=20` | pos19 `01a3e058` M milieu [AB], AB=16 `R=$8$ cm` | `d05eab85` | E2E navigateur |
| Tie-Breaker | `ff2db972` | 10 EN / 0 FR | 5 EN / 5 FR, `alt=10` | pos1 `c015134f` `AB=$8$`, pos3 `d4ed9748` `$1$ °C`, pos5 `5ad9957c` `$24$`, pos7 `940bc2cf` `droit`, pos9 `65c7f52d` `$55$°` ; 0 clone FR G7 | `ff2db972` | E2E navigateur |

### G9 / Grade 9 — 5 quizzes bilingues / 100 liens + 10 quizzes mono-lingues / 100 liens

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `300e5939` | 12 EN / 8 FR | 10/10, `alt=20` | pos17 `06b60c21` `$\frac{4}{\sqrt{2}}=2\sqrt{2}$` ; pos19 `1b14e94b` polygone 1 440° = `$10$` côtés | `300e5939` | E2E navigateur |
| QF | `facca7a3` | 10/10 | 10/10, `alt=20` | audit 0 écriture | — | E2E navigateur |
| SF | `1e243dbc` | 11 EN / 9 FR | 10/10, `alt=20` | pos19 `a86bf1ce` arrondi au centième de `$3{,}146$` = `$3{,}15$` | `1e243dbc` | E2E navigateur |
| Final | `c0bf6195` | 11 EN / 9 FR | 10/10, `alt=20` | pos19 `a6fd7f7d` écriture scientifique `$0{,}00042 = 4{,}2\times10^{-4}$` | `c0bf6195` | E2E navigateur |
| Tie-Breaker | `e32084be` | 10/10 | 10/10, `alt=20` | audit 0 écriture (faux FR `angle`/`fraction` écartés) | — | E2E navigateur |
| EN (5 phases) | `fb8feb8d`,`e820010c`,`99f52e5b`,`b9eb215d`,`74df1fc2` | 10 EN / 0 FR | 10 EN / 0 FR | mono-lingue EN par conception, inchangé | 0 écriture | E2E navigateur |
| FR (5 phases) | `eba306d1`,`baca2b67`,`47e8d4a8`,`9de17ce3`,`91c3c6d3` | 10 FR / 0 EN | 10 FR / 0 EN | mono-lingue FR par conception, inchangé | 0 écriture | Session bloquante `NJ3YSB` sur `47e8d4a8` |

### G10 / Grade 10 — 5 quizzes / 90 liens (0-based)

| Phase | ID | Ancien | Nouveau | Réponse / correction clé | Transaction | Non testé |
|---|---|---|---|---|---|---|
| Élimination | `fd8540b7` | 13 EN / 7 FR (disp15 FR,16 EN,17 EN,18 FR,19 EN) | 10/10, `alt=20` | swap 15↔16, swap 17↔18 + pos19 `31c6496e` FR | `fd8540b7` | E2E navigateur |
| QF | `3f0a5f0e` | 0 FR / 20 EN (avant permutation) | 10/10, `alt=20` | permutation `pos%2=0→+1 else -1`, relinks pos14 `0119de80`, pos18 `260e083f`, pos19 `21306fed` | `3f0a5f0e` | E2E navigateur |
| SF | `7ed22a34` | 12 EN / 8 FR | 10/10, `alt=20` | swaps 16↔17, 18↔19 | `7ed22a34` | Session bloquante `7282FM` |
| Final | `c761d454` | 10/10 (mauvais ordre de parité) | 10/10, `alt=20` | permutation `pos%2=0→+1 else -1` (`alt_ok=20`) | `c761d454` | E2E navigateur |
| Tie-Breaker | `6c79a0b8` | 10 EN / 0 FR | 5 EN / 5 FR, `alt=10` | 5 FR pos1 `21306fed`,3 `13aff917`,5 `6806c8c8`,7 `3547f396`,9 `dbdce569` (`tb_fix=5`) | `6c79a0b8` | E2E navigateur |

---

## 3. Vérifications techniques complémentaires

- **Dashboard organisation (M2)** : `node scripts/test-org-dashboard-redesign-browser.mjs` → **58 checks passed** (desktop/mobile, hero, KPI 4 métriques, parité nav 17 liens / 7 groupes, 0px overflow) ; captures `artifacts/mission2-screenshots`.
- **Audits statiques** : `test-platform-redesign-audit.mjs` 297 checks passed ; `test-role-dashboards-upgrade.mjs` 27 checks passed.
- **Suite complète** : `npm test` → **340 suites passed, 0 failed, 19 skipped — 15 272 individual checks passed** (19 suites navigateur nécessitent 3 serveurs `:3101-:3103`).
- **Production** : probe GH Actions `442777091` run `51831584212` `success` ; commentaire de commit `b881fe49df…` : `evalora-edu.online` & `ois.evalora-edu.online` `healthy`, `build_commit: b881fe49df44`, `build_env: production`. Vercel connector `list_deployments` → `Access denied` (vérification effectuée via GitHub Actions).
- **Intégrité** : aucune suppression de `quiz_sessions`/`session_participants` ; 4 triggers `*_assessment_source_guard` `tgenabled=O` ; contrainte `quiz_questions_quiz_id_question_id_key` non déferrable respectée (unicité cible vérifiée avant chaque `UPDATE`, ou permutation de `position`).

## 4. Non testé / limites

1. Aucun test HTTP/navigateur live depuis le sandbox (pas d'egress TLS ; les suites navigateur `:3101-:3103` sont skipped).
2. 10 sessions bloquantes préservées (`NJ3YSB`, `KG5F7A`, `7282FM`, `KG9F3C`, `3876UG`, `M8QEC3`, `WKT6ZB`, `Y9GLNV`, `49QCL5`, `RV4LXV`) : non rejouées en E2E ; chronos 90 s si égress.
3. 5 points pédagogiques humains de la mission 1 inchangés (`artifacts/mission1-rapport-relecture.md` §7).
4. Le détecteur de langue est une heuristique lexicale : les 40 quizzes bilingues sont désormais tous à `alt=nq` (dont `ab4c0a6f` corrigé) ; les 10 quizzes mono-lingues Grade 9 EN/FR restent mono-lingues par conception ; `eba306d1` a 1 prompt FR sans marqueur reconnu (« Que peut-on affirmer… »).
5. Aucune modification de code : `main` reste `b881fe49df4412ac78e2ec24007b6f88d8a20c10` ; `git status --short` propre.
