# Mission 13 — Couche IB MYP « PREMIUM » additive : rapport factuel

Date : 2026-12-28 · Branche : `arena/54cd6e69-evalora` · PR : #498 (merged) · Commit production : `171f784f5723`

## 1. Audit initial (avant toute modification)

Base auditée : `public.questions` = 4 165 lignes, 9 types réellement présents en base
(3 371 `single_choice`, 295 `assess_parts`, 254 `open_ended`, 114 `numeric`, 59 `true_false`,
48 `short_answer`, 16 `matching`, 6 `ordering`, 2 `multiple_select` ; 0 `dragdrop`,
`math_workspace`, `poll`, `slide`) alors que `src/lib/brand.ts` en déclarait 13.

Outils déjà présents et conservés (aucune duplication) :
- `src/lib/dragDrop.ts` (628 l.) + `DragDropEditor`/`DragDropResponse` : 4 modes, banque de tuiles,
  distracteurs, réutilisation, `placements` ≤ 256, clé strictement côté serveur.
- `src/lib/responseTools.ts` : 11 outils de composition, déjà branchés sur `open_ended`/`answerHasWork`.
- `src/lib/scoring.ts` : correction automatique de 9 types + `dragdrop`, manuelle pour `open_ended`
  et `assess_parts` ; `poll`/`slide` sans clé.
- `src/components/QuestionForm.tsx` / `QuestionRunner.tsx`, `RichContentEditor` (Tiptap), `MathText` (KaTeX),
  `CalculatorLauncher` (déjà flottant/redimensionnable), `FormulaPanel` (modale lecture seule).
- `src/lib/videoEmbed.ts` + `VideoEmbedPlayer` : allowlist YouTube/Vimeo et click-to-load, mais `start` seul,
  pas de `end`, pas de proxy/gestion de plage dans le examen.
- Lockdown Windows (`desktop/src/main.js`) et Android (`MainActivity.kt`) : refus des popups et
  allowlist de navigation, mais `allowed_hosts` sans YouTube/Vimeo → confinement iframe non vérifié.

Décision d'architecture : **couche additive `config.ib` / `answer.ib`** posée sur les types existants,
sans nouveau type ni duplication. `publicIbInteractive()` retire `answer`, `accept`, `token`, `tokens`
avant tout envoi au candidat ; `scoreIbInteractive` renvoie `isCorrect: null` sans clé (correction manuelle).

## 2. Ce qui a changé

### Enseignant (super admin et organisations)
- `src/lib/ibInteractive.ts`, `src/components/IbInteractiveEditor.tsx`,
  `src/components/editor/ibInteractiveNodes.tsx` : éditeur visuel sans code (choix du type, ajout de
  cases inline `ibBlank`/`ibDrop` dans le texte, tableaux, images et diagrammes ; banque de tuiles
  nombres/symboles/tirets/étiquettes/lignes ; distracteurs, réutilisation, capacité ; zones cliquables
  sur image ; liaisons d'éléments ; critère MYP A–D ; correction automatique ou manuelle).
- `src/components/QuestionForm.tsx` : l'aperçu « vue élève » utilise désormais le vrai `QuestionRunner`
  (réponse locale non sauvegardée) et filtre `config.ib` sur les identifiants réellement présents dans le document.
- `src/lib/videoEmbed.ts`, `src/components/editor/videoNodes.tsx`, `EditorToolbar.tsx`,
  `RichContentEditor.tsx`, `VideoEmbedPlayer.tsx` : validation de lien YouTube (watch, youtu.be,
  shorts, live, embed, nocookie), aperçu, choix **début `start` et fin `end`**, lecteur reconstruit
  uniquement depuis l'ID validé (`youtube-nocookie.com`, `rel=0`, `modestbranding=1`, `playsinline=1`,
  `iv_load_policy=3`, `disablekb=1`), click-to-load, aucun lien externe.

### Élève
- `src/components/IbInteractiveContext.tsx`, `IbInteractiveSurface.tsx`, `QuestionRunner.tsx` :
  saisie souris et doigt/tablette (cases ≥ 48 px, zones de dépôt ≥ 48 px), glisser-déposer ou
  toucher-tuile puis toucher-case, annuler / réinitialiser, réponse `answer.ib` sauvegardée avec
  le reste de la réponse (autosave existant conservé), instructions courtes, aucune clé dans le HTML.
- `src/components/FloatingToolPanel.ts`, `Calculator.tsx`,
  `src/app/take-exam/[attemptId]/FormulaPanel.tsx`, `TakeExamClient.tsx`, `src/app/globals.css` :
  calculatrice et formules dans des panneaux flottants déplaçables, redimensionnables (8 poignées),
  réductibles et refermables, non modaux (`aria-modal="false"`), géométrie mémorisée en `sessionStorage`,
  avec réservation d'espace (`.exam-tools-open .exam-question-card`) pour ne jamais masquer la question.
- `src/lib/live.ts` : `publicQuestion()` transmet `ib` candidate-safe ; `next.config.ts` autorise
  `fullscreen` pour les lecteurs `youtube-nocookie.com` et `player.vimeo.com`.

### Confinement vidéo / Lockdown
- `lockdown/policy.json`, `desktop/src/{policy,main}.js`, Android
  `LockdownPolicy.kt`/`MainActivity.kt` : listes dédiées `media_frame_hosts`
  (`www.youtube-nocookie.com`, `player.vimeo.com`), `media_frame_path_prefixes` (`/embed/`, `/video/`)
  et `media_asset_hosts`/suffixes ; iframe et sous-ressources autorisées **uniquement** sur ces URL
  canoniques, tout le reste est refusé (fail-closed) ; `setWindowOpenHandler`/`shouldOverrideUrlLoading`
  et `allowed_hosts` inchangés (YouTube/Vimeo absents du niveau navigation), permissions
  (`fullscreen`, etc.) limitées aux origines autorisées. Aucun affaiblissement du lockdown.

### Données / examen de démonstration
- `supabase/migrations/20261228000000_ib_premium_demo_exam.sql` + `scripts/m13_demo_exam.py` +
  `public/exam-figures/ib-demo-regions.svg` : **insertions additives uniquement**
  (`ON CONFLICT DO NOTHING`, aucun `UPDATE` de ligne existante, aucun `DELETE`, aucune DDL, RLS intactes)
  d'un quiz, 13 questions (une par type existant), 15 options, 13 liens et **1 examen en brouillon**
  couvrant cases inline, tableau, tuiles avec distracteurs/réutilisation, zones d'image, liaisons,
  équation LaTeX, repère (points, droites, courbes, tracé libre), vidéo avec `start=30`/`end=90`,
  feuille de formules et calculatrice graphique. Le quiz est `published` car le trigger
  `exams_lock_paper_on_attach` l'exige ; l'examen reste `draft`.
- Vérification base après insertion : `public.questions` = 4 178 = 4 165 + 13 exactement ;
  13 liens ; 5 questions avec `config.ib` ; examen `draft` code `IB-MYP-PREMIUM-DEMO`.

## 3. Ce qui est en production

- PR #498 merged dans `main` → commit `171f784f5723` ; statut GitHub `Vercel: success` ;
  `https://evalora-edu.online/api/health` → `{"ok":true,"status":"healthy","build":{"commit":"171f784f5723","ref":"main","env":"production"}}`.
- **Examen de démonstration (brouillon)** :
  - Espace staff : `https://evalora-edu.online/dashboard/exams/a1000000-0000-4000-8000-00000000e001`
  - Lien candidat (actif après passage du statut à `open`) :
    `https://evalora-edu.online/exam/join/a1000000-0000-4000-8000-00000000f001` · code `IB-MYP-PREMIUM-DEMO`.
  - Le statut `draft` empêche volontairement l'ouverture d'une tentative candidat (`exam_not_open`) ;
    le lien ci-dessus est fourni pour le passage en `open` par un administrateur.

## 4. Vérifications exécutées

- `NODE_OPTIONS=--max-old-space-size=6144 ./node_modules/.bin/tsc --noEmit` : **0 erreur**.
- `NODE_OPTIONS=--max-old-space-size=8192 npm run build` : **succès** (Arena live proof ignorée,
  aucune clé dans l'environnement de build — non comptée comme réussite).
- Suites unitaires / modules réels : `test-ib-premium.mjs` **19**, `test-dragdrop.mjs` **91**,
  `test-calculator.mjs` **22**, `test-video-embed.mjs` **150**, `test-formula-sheet.mjs` **34**,
  `test-assessment-lockdown.mjs` **61**, `test-scoring-integrity.mjs` **10**,
  `test-question-runner-drafts.mjs` **12**, `test-equivalent-answers.mjs` **3**,
  `test-assess-prep.mjs` **11**, `test-candidate-video-status.mjs` **PASS**,
  `test-live-answer-scoring-integrity.mjs` **PASS**, `test-exam-save-handler.mjs` **17**,
  `test-myp-criteria.mjs` **36**, `test-key-isolation-policy.mjs` **7**,
  `test-candidate-exam-paper-pdf.mjs` **26**, `test-exam-formulas.mjs` **PASS**.
- Chromium réel (`scripts/setup-browser.mjs`, build de production avec `EVALORA_DEV_HARNESS=1`) :
  - `test-ib-premium-browser.mjs` : **34 vérifications** — bureau 1280×900, tablette 768×1024 tactile,
    téléphone 360×740 tactile ; cases inline, tuiles, réutilisation, annuler/réinitialiser,
    absence de clés dans le HTML, cibles ≥ 48 px, zéro débordement horizontal ;
    vidéo clippée `start=30&end=90` click-to-load sans popup ni navigation ;
    panneaux calculatrice/formules déplaçables, non modaux, réductibles/restaurables et réservation d'espace.
    Captures : `artifacts/ib-premium/`.
  - `test-dragdrop-browser.mjs` : **52 vérifications** (dont mobile 360×740, vidéo sans fuite réseau,
    aucune erreur JS) ; `test-exam-browser.mjs` : **PASS** (draft guard, file d'attente hors ligne,
    reprise après rechargement, soumission unique, démontage de session).

## 5. Limites — ce qui n'a pas pu être testé

- **Suite complète `npm test`** : dépassement du délai de 600 s sans sortie ; non validée en bloc
  (seules les 17 suites ciblées ci-dessus l'ont été).
- **Lockdown Browser Windows et Android réels** : aucun appareil ni binaire installé dans le sandbox ;
  le confinement iframe a été vérifié par analyse statique des politiques (`test-ib-premium.mjs`,
  `test-assessment-lockdown.mjs`) et par le lecteur Chromium local, **pas** par une exécution dans
  l'application Lockdown. À valider sur poste Windows et tablette Android avant usage examinatoire.
- **Lecture vidéo distante effective** : aucun accès réseau sandbox vers YouTube/Vimeo ; seuls
  l'URL canonique, la plage `start`/`end`, le click-to-load et l'absence de popup/navigation ont été vérifiés.
- **Session authentifiée staff / tentative candidat réelle sur la base de production** : aucun compte
  de test ni navigateur authentifié disponible ; l'éditeur, l'aperçu élève, la sauvegarde et la
  correction ont été vérifiés via les composants de production montés dans le harness Chromium avec
  données synthétiques, plus l'insertion et la structure SQL réellement vérifiées en base. Le rendu
  authentifié de `/dashboard/exams/<id>` et le flux `/api/exam/state` → `/api/exam/save` → correction
  sur l'examen brouillon restent à confirmer avec un compte réel.
- **Animation / dessin** : le canevas de dessin et les courbes/tracés libres sont ceux du
  `math_workspace` existant (starter de la question 9 et bloc `graphBlock` de la question 13) ;
  le rendu interactif complet de ces deux questions n'a pas été parcouru dans le harness M13.
- La preuve live `verify-arena-build.mjs` est explicitement **SKIPPED** faute de clé ; elle n'est pas
  une réussite de test.
