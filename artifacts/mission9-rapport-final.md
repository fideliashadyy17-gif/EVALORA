# Mission 9 — Calculatrice scientifique et graphique pour les examens EVALORA

## En ligne

- **Déployé sur `main`** : build production `025b22debc2b`, `/api/health` = `healthy` le 26/12/2026 à 13:18:09 UTC (`artifacts/m9-evidence/health.json`).
- **Preuve d'acceptation production** : run GitHub Actions `51953184223` → **40 PASS / 0 FAIL**, ordinateur (1440×900) et téléphone (390×844), Organization **et** Super Admin (`artifacts/m9-evidence/console.log` + 8 captures).
- **Code** : PR #462 (fonctionnalité) puis correctifs de harnais #463–#478 ; branche `arena/54cd6e69-evalora`.
- **Aucun changement de structure de base de données** : uniquement des clés additionnelles dans `exams.settings` (`calculator_kind`), sans migration, sans suppression ni modification des examens existants. Tout examen créé avant la mission conserve exactement son réglage `calculator` / `calculator_mode` (vérifié en production sur un examen existant : « Scientific calculator »).

## Ce qui fonctionne

- **Quatre choix à la création et à l'édition**, côté Organisation et côté Super Admin (création, « View exam », paramètres d'accès) : **Aucune calculatrice (défaut pour tout nouvel examen)**, **Basique**, **Scientifique**, **Graphique (calculus)**.
- **Scientifique** : priorité des opérations, fractions, puissances, racines carrée/cubique, `log`/`ln`/`exp`, trigonométrie directe et inverse, `sinh`/`cosh`/`tanh`, bascule **DEG / RAD** visible, factorielle, combinaisons `nCr` et permutations `nPr`, `π`, `e`, mémoire `MC/MR/M+/M−`, `Ans`, historique, clavier/souris/toucher. Moteur sûr existant conservé (shunting-yard, aucun `eval`).
- **Graphique** : tout le scientifique + jusqu'à 8 fonctions de `x`, fenêtre réglable (xMin/xMax/yMin/yMax, zoom, déplacement, reset), lecture des coordonnées d'un point au survol/toucher, zéros, intersections entre fonctions, maximums/minimums locaux, tableau de valeurs, dérivée numérique en un point et intégrale définie numérique. **Aucun CAS** : calculs numériques uniquement, via le compilateur sûr `mathExpr` (licence libre, aucune bibliothèque externe ajoutée, aucun service payant).
- **Pendant l'épreuve** : bouton visible dans la barre d'outils, panneau non modal (`aria-modal="false"`) déplaçable, redimensionnable et réductible, sessionStorage propre à l'onglet et à la tentative, **effacé dès la fin de la tentative**. L'élève n'a accès qu'à la calculatrice autorisée par l'examen (vérifié en production : « aucune » → aucun bouton, « basique » → touches scientifiques masquées, « graphique » → outils graphiques). Présent aussi dans « View exam » (tableau de bord et Super Admin).
- **Interface propre EVALORA** (vert evergreen, pas de copie TI-84).

## Résultats des tests de précision

Local : `node scripts/test-m9-calculator.mjs` → **19/19** ; `node scripts/test-calculator.mjs` → **22/22** ; `node scripts/test-paper-builder-and-branding.mjs` → **52/52** ; `node scripts/test-exam-attempt-policy.mjs` → **68/68** ; `tsc --noEmit`, `eslint` (0 erreur) et `npm run build` OK.

| Vérification | Expression / cas | Résultat attendu | Résultat obtenu |
| --- | --- | --- | --- |
| Priorité, puissances | `2+3*4`, `(2+3)*4`, `2^3^2` | 14, 20, 512 | 14, 20, 512 |
| Fractions, racines, logs | `1/3+1/6`, `sqrt(81)+2^3`, `log(1000)`, `ln(e)` | 0,5 ; 17 ; 3 ; 1 | identiques |
| Trigonométrie DEG | `sin(30)`, `cos(60)`, `tan(45)`, `asin(0.5)` | 0,5 ; 0,5 ; 1 ; 30° | identiques |
| Trigonométrie RAD | `sin(pi/6)`, `cos(pi)`, `asin(0.5)` | 0,5 ; −1 ; π/6 | identiques |
| Combinatoire | `factorial(5)`, `ncr(5,2)`, `npr(5,2)` | 120 ; 10 ; 20 | 120 ; 10 ; 20 |
| Non défini / sûreté | `sqrt(-1)`, `asin(2)`, `0/0`, `1/0`, `alert(1)` | Error / ∞ / rejet | Error / ∞ / rejet |
| Dérivée numérique | `(x²−4)'` en `x=3` ; `(sin x)'` en `0` | 6 ; 1 | 6 ; 1 (tol. 10⁻⁸) |
| Intégrale numérique | `∫₀³(x²−4)dx` ; `∫₀^π sin(x)dx` | −3 ; 2 | −3 ; 2 (tol. 10⁻⁸) |
| Zéros | `x²−4` sur [−10,10] ; `(x−1)²` | −2, 2 ; 1 (tangent) | −2, 2 ; 1 |
| Intersections | `x²−4` et `x+2` | (−2, 0), (3, 5) | (−2, 0), (3, 5) |
| Maximum / minimum | `−x²+4` ; `x²−4` | (0, 4) max ; (0, −4) min | identiques |
| Tableau de valeurs | `x²`, `2x+1` sur −1, 0, 1 | 1, 0, 1 ; −1, 1, 3 | identiques |
| Production (desktop + téléphone) | zéros, intersections, dérivée, intégrale, tableau, zoom/reset, déplacement, réduction, effacement à la soumission | — | **18/18 PASS** chaque appareil |

## Nettoyage des données de test

Toutes les données `M9TEST` ont été supprimées après la preuve : **47 examens de test**, tentatives et présences associées, et le compte temporaire Super Admin `m9-temp-admin@evalora.test`. Vérification finale : `0` examen `M9TEST`, `0` compte temporaire, `90` examens (comme avant M9), `3825` questions intactes, `4` gardes `*_assessment_source_guard` réactivés.

## Non testé

- **Lockdown browser natif et visioconférence LiveKit réels** avec la calculatrice graphique : la preuve a utilisé un navigateur standard ; la calculatrice est non modale et n'intercepte aucun événement clavier hors de son propre champ, mais aucun test avec le binaire lockdown ni une salle LiveKit active n'a été exécuté.
- **Tablettes, navigateurs Safari/Firefox et lecteurs d'écran** : seuls Chromium ordinateur et téléphone (Playwright) ont été testés.
- **Symbolique (CAS)** : volontairement non implémenté ; les résultats sont des approximations numériques (dérivée par différence centrale de Richardson, intégrale par Simpson, zéros/intersections par bissection, extrema par section dorée).
- `scripts/test-question-assessment-mapping.mjs` échoue de façon préexistante depuis M8 (harnais qui ne fournit pas `initialBank` au `PaperBuilder`) ; ce n'est pas lié aux changements M9.
