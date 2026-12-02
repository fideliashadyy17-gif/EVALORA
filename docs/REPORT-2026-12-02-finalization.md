# EVALORA — Finalization: Stabilization, Production Readiness & Operational Validation

**Date** : 2 décembre 2026
**Branche** : `arena/a0611a5f-evalora` @ `1cb4f3b` (+ ce rapport)
**Production déployée** : `4855e83` — `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn` — **READY / PROMOTED**
**Classification finale** : ⚠️ **NOT YET VERIFIED**

---

## A. Stabilisation

### A.1 Le défaut principal — et pourquoi il était en production

La vérification préalable n'a pas supposé que les correctifs des phases 2–6 étaient en production : elle l'a testé.

```
git merge-base --is-ancestor <commit> origin/main
```

**Résultat : aucun des sept commits correctifs des phases 2–6 n'était dans `main`.** La production servait `71fe3a1`, antérieur à tous.

Conséquence la plus grave, vérifiée dans le code déployé (`gradebookServer.ts:92` à `71fe3a1`) :

```ts
if (scope.restricted && scope.classIds.length > 0) query = query.in("class_id", [...scope.classIds]);
```

Un enseignant **sans affectation de classe** avait `classIds` vide, le filtre était donc **entièrement ignoré**, et la requête s'exécutait **sans restriction sur l'établissement**. La même forme fail-open existait à cinq autres endroits. C'était un défaut d'autorisation **P0/P1 actif en production**, pas un risque théorique.

### A.2 Défauts corrigés (déployés)

| # | Sév. | Module | Description | Commit |
|---|---|---|---|---|
| 1 | **P1** | Autorisation | Scope enseignant fail-open, 6 sites — exposait carnet, dossiers, devoirs, leadership | `07def4e` |
| 2 | **P1** | Analytics | Classe 50 % vs matière 80 % sur la même page | `955b4f8` |
| 3 | **P1** | Examen (3 surfaces) | `/play/<code>` blanchissait pour un candidat muni d'un code valide | `7e8f6b9` |
| 4 | **P2** | Notation | « Scripts owed » imputé à l'auteur du sujet | `b2f0815` |
| 5 | **P2** | Remédiation | Un gap par critère noté au lieu d'un par question | `16ba1ca` |
| 6 | **P2** | Authentification | 4 pages d'entrée : `createClient()` non gardé → bouton mort, aucun message | `a922902` |
| 7 | **P2** | UX | Aucune page 404 personnalisée ; 52 appels `notFound()` renvoyaient la page Next nue, sans lien | `897a7d4` |

### A.3 Tests de régression ajoutés

Chacun a été **vérifié en échec sur le code d'avant le correctif**, puis en succès après.

| Test | Checks | Preuve d'échec pré-correctif |
|---|---|---|
| `test-teacher-scope-isolation.mjs` | 72 | fail-open reproduit sur l'ancienne condition |
| `test-realtime-resilience.mjs` | 12 | échoue sur les 3 anciens sites |
| `test-auth-entry-resilience.mjs` | 22 | **20/22 échecs** sur l'ancien code |
| section 4 de `test-i18n.mjs` | +6 116 | détecte une clé `t()` non résolue (bug réel commis puis corrigé) |

### A.4 Résultats de la suite complète

```
256 suites passed, 0 failed, 0 skipped — 12 308 individual checks passed
tsc --noEmit : 0 erreur
eslint (src + scripts) : 0 erreur, 71 avertissements préexistants
next build : succès
```

**Distinction honnête** : 15 de ces suites pilotent un **vrai Chromium** sur des routes réelles ; le reste est intégration/unité avec un PostgREST simulé. Aucune de ces suites n'est authentifiée.

### A.5 Un incident de test, diagnostiqué et non masqué

Une exécution a rapporté **14 échecs**. Cause : j'avais arrêté le serveur `:3101` requis par les suites navigateur. Aucun code n'a été modifié pour « faire passer » quoi que ce soit — serveur redémarré, run refait, 0 échec. Les 14 échecs étaient réels, et leur cause était environnementale.

### A.6 Défauts restants (non corrigés, assumés)

| # | Sév. | Défaut |
|---|---|---|
| 1 | P2 | `loading.tsx` sur 3 zones, `error.tsx` sur 4 — sur 224 pages. Décision de conception par route, pas un correctif mécanique. |
| 2 | P2 | Aucun harnais de session authentifiée exploitable dans ce sandbox (voir §C). |
| 3 | P3 | 97 composants clients appellent `createClient()` ; 4 (les pages d'entrée) sont protégés. Même classe de fragilité, risque bien moindre. |
| 4 | P3 | 71 avertissements eslint préexistants (variables inutilisées). |

---

## B. Production readiness

### B.1 Avant déploiement

| Élément | Valeur |
|---|---|
| Commit déployé | `71fe3a1` — `dpl_GzxXVWkafik2T6EaKfZ9Snxd1Xyo` (READY/PROMOTED) |
| Correctifs phases 2–6 présents | **aucun** (vérifié par `merge-base --is-ancestor`) |
| Migrations appliquées | 168 |
| Tables publiques | 123, **0 sans RLS**, 588 policies |
| Intégrité données | 53 examens, 2 512 questions, 6 275 réponses, 309 tentatives |

### B.2 Décision de déploiement

**Migrations : aucune.** `git diff 71fe3a1..HEAD -- supabase/migrations/` est **vide** ; branche et `main` portent tous deux 199 fichiers, la production en a 168 appliqués — inchangé par ce déploiement. Aucune migration destructive n'a été écrite, proposée ou appliquée.

**Périmètre** : 33 fichiers, +1717/−142, **aucune dépendance ajoutée, aucun changement de design**. Revue ligne par ligne du diff d'autorisation avant merge.

### B.3 Déploiement

Un seul déploiement, déclenché par l'intégration Git après merge — pas de déploiement manuel redondant.

| Élément | Valeur |
|---|---|
| PR | #187 — 4/4 checks verts (dont `exam-browser` réel en CI) |
| Merge | `4855e83` (merge commit de #187) |
| Déploiement | `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn` |
| État | **READY** / **PROMOTED** |
| Alias | `evalora-edu.online`, `*.evalora-edu.online`, `ois.evalora-edu.online`, `www.evalora-edu.online` |

### B.4 Après déploiement

| Vérification | Résultat |
|---|---|
| `evalora-edu.online/api/health` | `{"ok":true,"status":"healthy"}` |
| `ois.evalora-edu.online/login` | page servie, formulaires et liens présents |
| `evalora-edu.online/` | page publique complète servie |
| 404 personnalisée dans le build | ✅ le chunk `_not-found` importe `src_lib_i18n_server_ts` — signature de ma page ; un 404 Next natif n'aurait pas cette dépendance |
| Tables sans RLS | **0** |
| Policies | 588 |
| Migrations | 168 (inchangé) |
| Données | 53 examens / 2 512 questions / 6 275 réponses / 309 tentatives — **identiques** |
| PR #164 | **OPEN, non mergée** |

**Limite de vérification honnête** : ce sandbox n'a **aucun accès réseau sortant** vers les domaines de production (curl → `SSL_ERROR_SYSCALL`), y compris vers `api/github.com` par moments. Les vérifications ci-dessus passent par le connecteur Vercel, Supabase et le lecteur de page. Je n'ai pas pu exécuter de test navigateur contre la production depuis ici.

---

## C. Validation opérationnelle

### C.1 Le blocage, mesuré

Un test navigateur authentifié exige quatre choses simultanément :

| # | Condition | État |
|---|---|---|
| 1 | Chromium headless | ✅ |
| 2 | Build servi localement | ✅ |
| 3 | **Chemin réseau du navigateur vers Supabase** | ❌ `SSL_ERROR_SYSCALL` / `ERR_CONNECTION_CLOSED` |
| 4 | **Compte autorisé à se connecter** | ❌ fixtures délibérément verrouillées |

Vérifié trois fois, à trois niveaux : `curl` (SSL refusé), Chromium (`ERR_CONNECTION_CLOSED` sur `/auth/v1/token`), et `github.com` qui répond 200 au même instant — donc ce n'est pas une panne générale, c'est Supabase qui est injoignable depuis ce sandbox.

Le point 4 est mon choix, pas une contrainte : les comptes de test créés dans le tenant `demo` sont verrouillés (`banned_until = infinity`), avec des adresses en `@demo.evalora.example` (domaine RFC 2606, ne peut recevoir aucun mail). **Je n'ai pas créé de compte capable de se connecter à la production sans autorisation explicite**, et cette autorisation n'a pas été donnée pour les comptes de test.

### C.2 Par rôle

| Rôle | Connexion testée | Pages | Actions | Persistance |
|---|---|---|---|---|
| Super Admin | ❌ non testée | — | — | — |
| Admin d'établissement | ❌ non testée | — | — | — |
| Leadership | ❌ non testée | — | — | — |
| Enseignant | ❌ non testée | — | — | — |
| Élève | ❌ non testée | — | — | — |
| **Parent** | ❌ **portail inexistant** | — | — | — |

**Rôle parent**: le statut a été établi factuellement, pas supposé. `src/lib/roleRouting.ts` documente dans son propre code : *« no dedicated parent portal exists yet; they must not be sent to staff dashboards in the meantime. »* Un parent authentifié est routé vers `/student`. Aucun portail n'a été construit, conformément à la consigne.

### C.3 Workflows A, B, C

| Workflow | Statut |
|---|---|
| A — Examen (création → publication → passation → notation → carnet) | ⚠️ partiel : prouvé **en base** (transactions `begin…rollback`), **non** prouvé en session authentifiée |
| B — Devoirs (création → soumission → revue → feedback) | ⚠️ partiel : couvert par `handin-panel-browser` (68 checks, données synthétiques, non authentifié) |
| C — Dossiers académiques (notes → carnet → dossier → leadership) | ⚠️ partiel : agrégats vérifiés par tests ciblés, non en session réelle |

Aucun de ces trois workflows n'a été exécuté par un utilisateur réellement connecté. Je ne les présente pas comme validés.

### C.4 Ce qui a réellement été testé en navigateur

- 15 suites Chromium réel : `gradebook` (134), `handin-panel` (68), `assessment-lockdown` (52), `shared-browser-sequential` (6 scénarios candidats), `printable-paper`, `candidate-experience`, `candidate-accessibility`, `dragdrop`, `math-workspace`, `exam`, `teacher-workspace`, `grading-script`, `ai-phrasing`.
- Mobile 390 px sur 7 routes `/dev/*` : 0 px de débordement, 0 erreur console.
- `exam-browser` **vert en CI GitHub** sur le commit déployé — la CI a, elle, l'egress qui manque ici.

C'est réel, mais **ce n'est pas authentifié**, et cela ne remplace pas une validation par un utilisateur connecté.

---

## D. Livraison Git

| Élément | Valeur |
|---|---|
| Branche | `arena/a0611a5f-evalora` |
| Dernier commit de code | `1cb4f3b` |
| PR | **#187** — mergée (4/4 checks verts) |
| Merge sur `main` | **`4855e83`** |
| Déploiement | **`dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn`** — READY / PROMOTED |
| PR #164 | **OPEN — non mergée, non modifiée** |
| Ce rapport | commité sur la branche, **volontairement non poussé sur `main`** pour éviter un déploiement supplémentaire inutile |

Aucun force-push. Aucune branche supprimée. Aucune donnée de production modifiée.

---

## E. Classification finale

### ⚠️ NOT YET VERIFIED

**Pourquoi pas « READY WITH DOCUMENTED LIMITATIONS »** — cette catégorie exige que la plateforme soit « utilisable pour les workflows vérifiés ». Or le cœur de la readiness opérationnelle, à savoir les parcours d'utilisateurs authentifiés, **n'a pas pu être exécuté**. Les workflows que j'ai pu vérifier sont réels mais non authentifiés. Qualifier l'ensemble de « ready » reviendrait à confondre des tests verts avec une preuve d'usage réel — exactement ce que cette phase interdit.

**Pourquoi pas « NOT READY »** — aucun défaut critique ou bloquant **reproductible** ne subsiste dans le périmètre corrigé. Le défaut P1 le plus grave (fail-open d'autorisation) est corrigé, testé, mergé et **déployé**.

### Ce qui est vrai aujourd'hui

- La production sert `4855e83`, **READY / PROMOTED**, saine, sur les deux domaines.
- **La faille d'autorisation P1 n'est plus en production.** C'était l'enjeu principal de cette phase, et il est résolu et vérifié.
- Toutes les données de production sont intactes : 53 examens, 2 512 questions, 6 275 réponses, 309 tentatives.
- 0 table sans RLS, 588 policies, aucune migration appliquée ni nécessaire.
- 256 suites, 0 échec, 0 skip, 12 308 checks ; tsc et eslint propres.

### Ce qui reste non prouvé — et le déblocage minimal

**Aucune session authentifiée n'a été établie.** Le seul obstacle est le réseau plus une décision d'autorisation :

1. **Le plus simple** : configurer les *Repository variables* du workflow `phase6-authenticated.yml` déjà livré, et **déverrouiller les comptes de test** — ce qui suppose d'accepter des comptes capables de se connecter à ce projet. Le harnais est prêt ; il échoue proprement tant que ce n'est pas fait.
2. Ouvrir l'egress vers `*.supabase.co` dans le sandbox de travail.
3. Fournir un projet Supabase de staging dédié.

Tant que ce point n'est pas levé, la plateforme est **stabilisée et déployée**, mais son usage par des utilisateurs connectés reste **non vérifié**. C'est la limite honnête de cette phase, et je ne la comble pas par une affirmation.
