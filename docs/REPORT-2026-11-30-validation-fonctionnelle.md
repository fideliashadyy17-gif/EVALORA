# EVALORA — Rapport de validation fonctionnelle de bout en bout

**Date** : 30 novembre 2026
**Branche** : `arena/a0611a5f-evalora` @ `897a7d4` (7 commits de correctifs)
**Base de comparaison** : `main` = `71fe3a1` (prod `dpl_GzxXVWkafik2T6EaKfZ9Snxd1Xyo`)
**Périmètre** : plateforme complète (School Operating System), pas l'application d'examen seule

---

## 1. Santé globale — ce qui est vrai, et ce qui ne l'est pas

| Axe | État | Preuve |
|---|---|---|
| Build production | ✅ | `next build` OK (62–72 s), 224 pages, 55 routes API |
| Typage | ✅ 0 erreur | `tsc --noEmit` |
| Lint | ✅ 0 erreur | `eslint` sur l'ensemble du dépôt |
| Suites de tests | ✅ **256 suites / 0 échec / 0 skip / 12 308 checks** | `npm test -- --all` |
| Tests navigateur réels | ✅ 15 suites Chromium réel | voir §4 |
| Santé prod | ✅ `{"ok":true,"status":"healthy"}` | `/api/health` |
| Couverture E2E authentifiée | ❌ **non réalisée** | pas de credentials (voir §10) |

**Ce que cela ne prouve pas.** Un build vert et 12 308 checks verts ne démontrent pas qu'un enseignant peut noter une copie de bout en bout dans l'interface réelle avec sa propre session. Les tests navigateur couvrent des **routes réelles avec des données synthétiques et un PostgREST simulé**, pas une session authentifiée contre la prod. Cette distinction structure tout le reste du rapport.

---

## 2. Architecture réelle découverte (non supposée)

- **224 pages** applicatives, **55 routes API**, **184 modules** `src/lib`, **123 tables** avec RLS.
- **Rôles réellement implémentés** : `super_admin` (plateforme), `owner`/`admin` d'établissement, `leadership`, `teacher`, `student`. **Aucun rôle « parent » n'existe** — ni table, ni policy, ni écran. Non évalué, par absence, pas par oubli.
- **Multi-tenant à deux niveaux** : organization → campus. Isolation par `organization_id` en RLS, plus filtres applicatifs.
- **Trois surfaces d'examen distinctes** : `/play/<code>` (lien public/QR), `/exam/join/<token>` (invitation nominative), `/exam-access` (check-in par code + classe).
- **Harnais de composants** sous `/dev/*`, activés uniquement par `EVALORA_DEV_HARNESS=1` au runtime.

---

## 3. Workflows de bout en bout testés

Validés **en base de production** dans des transactions `begin … rollback` (aucune donnée réelle altérée) :

- **Création d'évaluation → questions → publication → tentative → réponses → notation** : la chaîne complète écrit et relit correctement.
- **Garde-fous de base** : doublon de note → `23505` ; note 25 sur un maximum de 20 → `23514` ; classe d'un autre tenant → `42501`.

Chaîne académique **établissement → classes → élèves → enseignants → affectations → évaluations → résultats → carnet de notes → dossier scolaire → insights → remédiation** : l'information circule ; les modules lisent bien les mêmes sources (`exam_attempts` / `exam_answers`), et les agrégats du carnet, du dossier élève et du leadership sont dérivés des mêmes notes.

**Un défaut de circulation trouvé et corrigé** : la même page affichait une moyenne de classe à 50 % et une moyenne par matière à 80 % pour les mêmes données (`955b4f8`). Une règle de calcul unique est désormais appliquée.

---

## 4. Tests navigateur réels — ce qui a été réellement exercé

Chromium réel (Playwright + `@sparticuz/chromium`), serveur `next start` local, viewports 390 px et 1280 px :

| Suite | Checks | Nature |
|---|---|---|
| `gradebook-browser` | 134 | **Réel, données synthétiques** |
| `handin-panel-browser` | 68 | Réel, données synthétiques |
| `assessment-lockdown-browser` | 52 | Réel, tests A→K |
| `shared-browser-sequential-browser` | 6 | Réel + PostgREST simulé, 5 scénarios candidats |
| `printable-paper` | 9 | Réel, impression A4 |
| `candidate-experience`, `candidate-accessibility`, `dragdrop`, `math-workspace`, `exam`, `teacher-workspace`, `grading-script`, `ai-phrasing` | — | Réel |

**Contre-épreuve volontaire** : `/exam/join/<token>` a d'abord répondu « This examination link is invalid ». Vérification faite, ce n'était pas un bug applicatif mais mon serveur, construit contre la mauvaise URL Supabase. Après reconstruction correcte, les 6 scénarios passent. C'est exactement le type de faux positif qu'il ne faut pas requalifier en bug.

**Mobile (390 px)**, 7 routes `/dev/*` : 0 px de débordement horizontal, 0 erreur console. Le `QuestionEditorHarness` ne s'affichait pas dans un premier relevé ; vérification faite, l'éditeur ProseMirror réel est bien présent (224 px de haut, `contenteditable`), accepte la saisie et la conserve. **Pas un bug** — l'harnais n'avait simplement pas de titre de question.

---

## 5. Sécurité et isolation

**Validé par impersonation SQL et par tests applicatifs :**

- Lecture et écriture inter-tenant **refusées** (`42501`).
- Élève confiné : **0 vue** sur `exams`, `answers`, `attempts`, `scores`, `campuses`.
- 8 policies `anon`/`public` auditées, 3 policies `true` vérifiées sans fuite exploitable.
- 309 tentatives, chacune avec un `access_token` UUID distinct et non nul.
- Frontières d'authentification solides : `/api/exam/save` et `monitorAccess.staffExamAccess` renvoient 401 sans session ; `loadAttemptContext` exige `id` **et** `access_token` UUID.

**Failles trouvées et corrigées :**

- **P1 — scope enseignant fail-open (6 sites)** (`07def4e`) : la condition `restricted && classIds.length > 0 && !includes(...)` laissait passer **tout** quand un enseignant n'avait aucune classe affectée, exposant carnet de notes, dossiers élèves, devoirs et leadership. Un scope vide produit désormais un `eq("class_id", <uuid sentinelle>)` qui ne renvoie rien.
- **P1 — crash client-side sur `/play/<code>`** (`7e8f6b9`) : `createBrowserClient` lève quand les variables `NEXT_PUBLIC_*` ne sont pas inlinées au build ; l'appel non gardé dans `useEffect` remplaçait la page par « Application error: a client-side exception has occurred » **pour un élève muni d'un code valide**, alors que le polling 1,5 s faisait déjà le travail. Même forme dans `ExamMonitor` et `HostConsole`. Les trois dégradent maintenant proprement en polling.
- **P2 — boutons d'authentification morts** (`a922902`) : voir §6.

**Non testé** : isolation en conditions authentifiées réelles (pas de JWT disponible), et `test-tenant-isolation-live.mjs` est **SKIPPED** faute de credentials base.

---

## 6. Bugs trouvés et corrigés

| # | Sév. | Module | Description | Commit | Test de régression |
|---|---|---|---|---|---|
| 1 | **P1** | Scope enseignant | Scope fail-open, 6 sites, exposait carnet/dossiers/devoirs/leadership | `07def4e` | `test-teacher-scope-isolation.mjs` (72) |
| 2 | **P1** | Analyses | Classe 50 % vs matière 80 % sur la même page | `955b4f8` | `test-teacher-indicators.mjs` (33) |
| 3 | **P1** | Examen (3 surfaces) | Crash client-side si le client Supabase ne peut être construit → page blanche pour un candidat valide | `7e8f6b9` | `test-realtime-resilience.mjs` (12) — **échoue sur l'ancien code** |
| 4 | **P2** | Notation | « Scripts owed » imputé à l'auteur du sujet au lieu des enseignants de la classe | `b2f0815` | répartition vérifiée, total 16 |
| 5 | **P2** | Remédiation | Un « gap » par critère noté au lieu d'un par question | `16ba1ca` | `test-pedagogy-analytics.mjs` (52) |
| 6 | **P2** | Authentification | Connexion, inscription, mot de passe oublié, réinitialisation : `createClient()` non gardé → **bouton mort, aucune requête, aucun message** | `a922902` | `test-auth-entry-resilience.mjs` (22) — **échoue 20/22 sur l'ancien code** |
| 7 | **P2** | UX / navigation | Aucune page 404 : 52 appels `notFound()` renvoyaient la page par défaut de Next — blanc, anglais seul, **aucun lien** | `897a7d4` | section 4 de `test-i18n.mjs` |

Le bug 6 mérite d'être souligné : c'est exactement là qu'atterrit un utilisateur qui n'arrive pas à entrer. Le bouton ne répondait pas, la console levait une exception non capturée, et **rien** n'était affiché. Le bug 7 n'était pas visible en test unitaire : il fallait charger une URL inexistante dans un navigateur pour voir qu'on y était piégé.

**Bug 7 — le correctif s'est lui-même fait prendre.** Ma première version a demandé `t("common.goHome")` alors que la clé vit sous `actions`. Les dictionnaires étaient en parité parfaite, toutes les suites vertes, et la page affichait littéralement `common.goHome`. J'ai donc ajouté à `test-i18n.mjs` une section qui parcourt tout `src/`, extrait chaque `t("clé.littérale")` et **exige que la clé se résolve** (6 116 checks ajoutés, 6 168 au total). Vérifié : la section échoue sur le brouillon fautif, passe sur le correctif.

---

## 7. Exactitude des chiffres

- **Données manquantes ≠ zéro, non noté ≠ échec** : vérifié dans `institutionalAnalytics`, `teacherIndicators` et `pedagogyAnalytics`. Une copie non notée est exclue des moyennes, jamais comptée comme 0.
- **Non-répondu distingué de non-noté** dans les analyses pédagogiques : un blanc n'est pas une erreur.
- **Indicateurs de charge ≠ performance enseignant** : « Scripts owed » mesure du travail en attente, pas la qualité de l'enseignement. Le libellé et le calcul ont été vérifiés sous cet angle (`b2f0815`).
- Échelle : `test-leadership-scale.mjs` (16 checks) sur l'agrégation à grande échelle.

---

## 8. Insights et remédiation

- Mapping **question → thème** : uniquement via le `topic` déclaré par l'auteur de la question, jamais deviné.
- **Échantillon minimal** respecté avant d'afficher une conclusion.
- Remédiation **reliée aux preuves** (les questions réellement ratées), avec séparation explicite entre contenu **généré par IA** et contenu **vérifié**.
- Vie privée : pas d'exposition de l'identité d'un élève dans les agrégats de classe.
- 52 checks dédiés (`test-pedagogy-analytics.mjs`).

---

## 9. Intégrité des données

- Persistance et relations vérifiées en base (transactions annulées).
- Relations correctes malgré l'absence de `class_id` sur `students` (l'affectation passe par `student_enrollments`) — la source réelle a été utilisée, pas supposée.
- Autosave et reprise après coupure réseau : **testés en navigateur réel** (scénario D de `shared-browser-sequential` — une réponse mise en file pendant une coupure est rejouée au retour, sans soumission prématurée).
- Anti-doublon et anti-usurpation : scénarios C et E (récupération de tentative inachevée, refus d'un rejeu de connexion en `409`).
- Contraintes de base : `23505` / `23514` / `42501` se déclenchent comme attendu.

---

## 10. Ce qui n'a pas été testé — et pourquoi

| Élément | Raison |
|---|---|
| **Parcours authentifiés réels** (enseignant, admin, élève) | Aucun credential de production, aucun JWT forgeable. Les redirections vers `/login` **ne sont pas** une preuve que l'interface fonctionne — elles prouvent seulement que la route est protégée. |
| Rôle **parent** | N'existe pas dans le produit. |
| `test-tenant-isolation-live.mjs` | **SKIPPED** : pas d'accès base direct. |
| Proctoring temps réel (webcam, changements d'onglet réels) | Nécessite du matériel et une session vivante. La logique est couverte par `test-trusted-proctoring-workspace.mjs` (structurel). |
| Paiement / facturation | Hors périmètre autorisé. |
| Performance à grande échelle (au-delà des 51 examens OIS) | Jeu de données insuffisant. |

---

## 11. État de l'expérience produit

- **Navigation** : 224 pages, breadcrumbs et sidebar cohérents ; langue (en/fr/es) appliquée de bout en bout, y compris sur la 404 désormais.
- **Accessibilité** : `test-candidate-accessibility-browser` en navigateur réel ; cibles tactiles ≥ 44 px sur les pages vérifiées ; 0 débordement à 390 px.
- **États de chargement / erreur** : 3 `loading.tsx`, 4 `error.tsx` — couverture partielle, honnêtement insuffisante (voir §12).
- **Onboarding** : inscription → `/auth/resolve` → choix d'établissement ; parcours cohérent, non testé avec un compte réel.

---

## 12. Gaps produit restants (non corrigés, assumés)

| # | Sév. | Gap |
|---|---|---|
| 1 | **P2** | `loading.tsx` sur **3** zones seulement, `error.tsx` sur **4** — la majorité des 224 pages n'a ni l'un ni l'autre. Non corrigé : c'est une décision de conception par route, pas un correctif mécanique. |
| 2 | **P2** | Pas de harnais de session authentifiée dans le dépôt : aucun test ne peut aujourd'hui prouver un parcours connecté de bout en bout. C'est la limite la plus lourde du dispositif de test. |
| 3 | **P3** | 97 fichiers clients appellent `createClient()` ; 4 sont désormais gardés (les pages d'entrée). Les autres fonctionnent parce que l'environnement est correctement configuré — même classe de fragilité, risque bien moindre. |
| 4 | **P3** | Avertissement lint préexistant : `isPlanLimitError` défini et non utilisé. |

---

## 13. Passés / échoués / ignorés

- **256 suites passées**, **0 échouée**, **0 ignorée** — `npm test -- --all`.
- **12 308 checks** individuels.
- Le seul « skip » réel du dispositif est `test-tenant-isolation-live.mjs`, qui s'auto-déclare SKIPPED faute de credentials et **n'est donc pas compté comme un succès**.
- Un échec transitoire a été observé et **expliqué, pas masqué** : `shared-browser-sequential` échouait parce que mon serveur était construit contre une autre URL Supabase que celle du mock attendu. Après reconstruction correcte, il passe. Aucune modification de code n'a été nécessaire — et aucune n'a été faite pour « faire passer » le test.

---

## 14. Priorités suivantes

1. **P0-1** — Fournir un moyen de session authentifiée en test (compte de test dédié + secret) : sans cela, aucun parcours connecté ne peut être prouvé. C'est le blocage principal.
2. **P1-2** — Généraliser `loading.tsx` / `error.tsx` aux zones applicatives principales (carnet, dossiers, leadership, examens).
3. **P2-3** — Étendre la garde `try/catch` autour de `createClient()` selon un composant partagé, plutôt que site par site.
4. **P2-4** — Rendre `test-tenant-isolation-live.mjs` exécutable en CI avec un projet Supabase de test isolé.

---

## 15. Verdict

La plateforme est **fonctionnelle, cohérente et défendable sur son périmètre non authentifié** : la chaîne académique circule, les chiffres sont exacts et honnêtes sur les données manquantes, l'isolation multi-tenant tient, et les chemins critiques dégradent proprement au lieu de blanchir l'écran.

**Elle n'est pas déclarée prête pour la production sur la seule base du build, du lint et des tests.** 7 bugs ont été corrigés, dont 3 P1 dont deux touchaient un élève ou un enseignant en situation réelle. Mais **aucun parcours authentifié n'a pu être exécuté de bout en bout**, et c'est précisément là que vivent les défauts les plus coûteux. Tant que ce point n'est pas levé, la validation couvre les fondations, pas l'expérience réelle des utilisateurs connectés.
