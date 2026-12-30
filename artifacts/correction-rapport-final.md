# Rapport de correction — Q5, éditeur flottant, intégrité et Lockdown Android 1.0.2

Date : 2026-12-28 · Branche : `arena/54cd6e69-evalora` · PR : [#499](https://github.com/fideliashadyy17-gif/EVALORA/pull/499) (merged → `main` `2fdb9de`)

## 1. Diagnostic de la copie démo

| Élément | Constat |
|---|---|
| Tentative | `17619a25-b74b-42d8-b8d0-20f0ffb6df52` — SUMONI BIAO, examen `e001`, `submitted` |
| Score | `auto_score = 15.17 / 40`, `auto_max_score = 24`, `pending_manual_count = 4`, `grading_status = awaiting_manual_grading` |
| Q5 (`numeric`, `numeric_answer = 7`, `tolerance = 0.01`) | **Aucune ligne dans `exam_answers`** ; 12 réponses enregistrées sur 13 questions |
| Journal d'intégrité | 3 incidents uniquement : `integrity_focus_lost` (13:34:18.66), `integrity_focus_back` (13:35:24.83), `integrity_focus_lost` (13:38:37.89) ; aucun `tab_hidden`, `fullscreen_exit` ni `page_leave` ; `pause_reasons = []` |
| Pause serveur | Aucune ligne `exam_pause_events`, aucune `exam_connection_events` → le blocage Q5 ne vient pas d'une pause |
| Lockdown / caméra | 1 challenge `win32` consommé à 13:22:40.653+00, 0 `android` ; `e001` a `proctoring = false`, mais l'organisation demande caméra/micro par défaut |
| Recalcul indépendant | `scripts/audit-demo-scoring.mjs` : `OLD_AUTO = 15.17`, `NEW_AUTO = 15.17`, `DELTA = 0` — le scoreur serveur correspond aux réponses stockées ; Q5 est la seule lacune objective |

## 2. Corrections livrées (29 fichiers, +1231 / −118)

- **Q5 / saisie numérique** (`src/components/QuestionRunner.tsx`) : `parseStudentNumber` valide et normalise virgule décimale, espaces et signe moins Unicode (`" 3,5 "` → `3.5`, `"−7"` → `-7`) ; la validation et l'`autosave` ne bloquent plus la sauvegarde, et une réponse déjà enregistrée survit à un nouvel avertissement d'intégrité.
- **Éditeur de diagrammes non modal** (`DiagramEditorDialog.tsx`, `FloatingWindow.tsx`, `FloatingToolPanel.ts`, `globals.css`) :
  - `aria-modal="false"`, plus de backdrop plein écran ; la question reste visible et saisissable ;
  - géométrie initiale déterministe côté serveur puis recalculée à l'hydration selon le vrai viewport (corrige la rémanence d'une fenêtre desktop sur tablette/téléphone) ;
  - espace réservé dans la copie (`exam-tools-open` / `evalora-floating-window-open`) : colonne de droite sur desktop et tablette, feuille repliable en bas sur téléphone ;
  - bouton de fermeture toujours présent, réduction/fermeture sans perte du brouillon, réouverture avec le graphe intact ;
  - `FloatingWindow` est aussi utilisé par `RichContentEditor` côté auteur et par les éditeurs de réponse élève.
- **Intégrité** (`src/lib/integrityMonitor.ts`, `TakeExamClient.tsx`) : un `fullscreenchange` sans entrée plein écran réellement observée est ignoré ; les flous de moins de 1500 ms après `hidden` et les flous bénins (iframe vidéo, ∑, calculatrice, panneaux flottants) sont ignorés ; bannière `integrity-warning` non bloquante et dismissible, sans overlay.
- **Admission / caméra** (`src/lib/proctoringConfig.ts` et écrans/API associés) : `deviceChecksForExam` désactive caméra et micro pour un examen avec `proctoring = false`, sans affaiblir la politique when activée.
- **Lockdown Android 1.0.2** (`MainActivity.kt`, `NativeBridge.kt`, `lockdown/policy.json`, workflow, `scripts/android-emulator-acceptance.sh`) :
  - ré-injection idempotente du pont natif dans `onPageStarted` **et** `onPageFinished` avec contrôle `bridge_ready` dans le logcat ; journalisation des demandes/signatures d'attestation et des erreurs du pont ;
  - correction de `shouldInterceptRequest` (`isNavigationRequest` n'existe pas dans `WebResourceRequest`, appel `super` ambigu avec `null`) : le garde fail-closed ne laisse passer que les sous-frames et ressources de la liste blanche média ;
  - `current_version = 1.0.2`, `min_version = 1.0.1` (même clé de signature de release, `versionCode` croissant).

## 3. Vérifications exécutées

| Vérification | Résultat |
|---|---|
| `./node_modules/.bin/tsc --noEmit` (`8192`) | 0 erreur |
| Build Next.js (`EVALORA_DEV_HARNESS=1`, `8192`) | Compiled successfully |
| `test-correction-matrix.mjs` | 15/15 |
| `test-lockdown-android-fix.mjs` | 5/5 |
| `test-scoring-integrity.mjs` | 10/10 |
| `test-integrity.mjs` | 75/75 |
| `test-lockdown-policy.mjs` | 5/5 |
| `test-lockdown-challenge-security.mjs` | PASS |
| `test-assessment-lockdown.mjs` | 61/61 |
| `test-floating-editor-browser.mjs` (Chromium réel) | **60/60** — desktop, tablette, téléphone + `RichContentEditor` auteur ; captures dans `artifacts/correction-browser/` |
| Workflow Android `52323209220` | **succès** : APK signée avec la même clé, tests unitaires, émulateurs Android 14 (API 34) et 11 (API 30) avec `bridge_ready=true`, instrumentation, publication `v1.0.2` |
| Release [v1.0.2](https://github.com/fideliashadyy17-gif/EVALORA/releases/tag/v1.0.2) | `EVALORA-Lockdown-1.0.2.apk` (4 589 964 o) + sidecar `.sha256` ; SHA-256 `a393353efd2c0c48aca1f47816f06d0666fb5ba5629a752033259f67c2f84aeb` |
| PR #499 → `main` `2fdb9de` | Vercel `success` ([déploiement](https://vercel.com/starboyboy2017-cells-projects/evalora/3DbXzX8vasYmR5AyFwKvAw3hFLSP)) |
| `https://evalora-edu.online/api/health` | `{"ok":true,"status":"healthy","build":{"commit":"2fdb9dedc6a9","ref":"main","env":"production"}}` |
| `https://evalora-edu.online/api/lockdown/android/version` | `current_version: "1.0.2"`, `min_version: "1.0.1"`, `apk_published: true`, lien `.../v1.0.2/EVALORA-Lockdown-1.0.2.apk`, SHA identique |
| `https://evalora-edu.online/exam-access`, `/download/secure-browser?platform=android` | Pages servies en production ; aucun prompteur caméra sur l'accès d'examen |

## 4. Limites factuelles

- **Copie démo non rétro-corrigée** : aucune écriture en base n'a été effectuée sur la tentative `17619a25…` ; Q5 reste sans ligne `exam_answers` et le score affiché reste `15.17/40`. Le correctif empêche la reproduction du blocage lors d'une nouvelle tentative.
- **Android réel** : validation en émulateurs Android 11/14 via GitHub Actions uniquement ; aucun appareil physique ni test de caméra/proctoring sur terminal n'a été possible dans ce sandbox.
- **Navigateur sur l'app distante** : Chromium du sandbox ne peut pas joindre `evalora-edu.online` (`ERR_CONNECTION_CLOSED`) ; les 60 vérifications navigateur ont été menées sur le build local identique au code déployé, et les pages/API de production ont été vérifiées séparément (`fetch_page`).
- **Session authentifiée complète** : le parcours professeur/candidat authentifié de bout en bout avec données réelles n'a pas été rejoué ; `npm test` complet dépasse la limite de 600 s du sandbox.
