# EVALORA — Validation authentifiée : protocole et état réel

**Date** : 2 décembre 2026
**Branche** : `arena/a0611a5f-evalora` @ `23197d5`
**Production** : `4855e83` — `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn` (READY / PROMOTED) — **inchangée par ce travail**
**Classification** : ⚠️ **NOT YET VERIFIED** — les parcours authentifiés ne sont toujours pas exécutés

---

## 1. Variables et secrets à configurer (étape 1)

Le workflow `phase6-authenticated.yml` est prêt. Il lui manque **sept valeurs**.

### 1.1 Repository **variables** (`Settings → Secrets and variables → Actions → Variables`)

| Nom | Valeur | Secret ? |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://nqxqisjtbfsratgztmch.supabase.co` | non |
| `PHASE6_TEACHER_EMAIL` | voir §3 | non |
| `PHASE6_STUDENT_EMAIL` | voir §3 | non |
| `PHASE6_ADMIN_EMAIL` | voir §3 | non |

### 1.2 Repository **secrets** (même écran, onglet *Secrets*)

| Nom | Valeur | Pourquoi un secret |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | clé anon du projet | clé publique mais mieux vaut la masquer |
| `PHASE6_TEACHER_PASSWORD` | voir §3 | un **secret** est masqué dans les logs ; une **variable** est stockée en clair et affichée à quiconque voit les réglages |
| `PHASE6_STUDENT_PASSWORD` | voir §3 | idem |
| `PHASE6_ADMIN_PASSWORD` | voir §3 | idem |

J'ai **corrigé le workflow** pour cela : il lisait initialement les mots de passe depuis `vars.*`. Sur un dépôt public, une variable est lisible en clair par toute personne ayant accès aux réglages du dépôt. Les mots de passe passent désormais par `secrets.*`.

### 1.3 Ce qui n'est PAS nécessaire

- `SUPABASE_SERVICE_ROLE_KEY` — le harnais se connecte **par le formulaire du produit**, jamais avec la clé service-role.
- `CRON_SECRET`, clés LiveKit, clés IA — hors périmètre de ce protocole.
- Aucun JWT n'est forgé, aucun cookie n'est écrit à la main.

---

## 2. Tests réellement exécutés — et leur résultat

Tout ce qui suit a été exécuté dans cette session.

### 2.1 ✅ RÉUSSIS

| # | Test | Méthode | Résultat |
|---|---|---|---|
| 1 | Isolation — enseignant `demo` → données OIS | RLS, `begin…rollback`, rôle `authenticated` | **0** examen, 0 classe, 0 élève OIS visibles ; ses **2** examens visibles |
| 2 | Isolation — enseignant OIS → données `demo` | idem | **0** examen, 0 élève `demo` visibles ; ses **51** examens visibles |
| 3 | Écriture inter-tenant refusée | `insert` OIS→`demo` sous RLS | **`42501` — row-level security** |
| 4 | Confinement élève | idem, compte élève `demo` | 0 examen, 0 réponse, 0 tentative, 0 campus, **1** profil (le sien) |
| 5 | Intégrité après tests | comptages | 18 élèves, **0** ligne « probe », 53 examens / 6 275 réponses / 309 tentatives — **inchangés** |
| 6 | Domaine `evalora-edu.online` | requête HTTP | `{"ok":true,"status":"healthy"}` |
| 7 | Domaine `ois.evalora-edu.online` | requête HTTP | `{"ok":true,"status":"healthy"}`, page de connexion servie |
| 8 | Configuration DNS des domaines | API Vercel | les 2 domaines cibles servent **directement**, sans redirection ; seul `www` redirige (308→apex) |
| 9 | Les 13 routes du protocole existent | `test-phase6-workflows-match-routes.mjs` | **30 checks** ; échoue sur un chemin faux (prouvé) |
| 10 | Suite complète (état déployé) | `npm test -- --all` | **256 suites / 0 échec / 0 skip / 12 308 checks** |
| 11 | Typage & lint | `tsc`, `eslint` | 0 erreur, 0 erreur lint |

Les tests 1 à 5 touchent la **vraie base de production**, en lecture pour 1, 2 et 4, en écriture tentée puis **annulée** pour 3. Aucune ligne n'a été créée (test 5 le prouve).

### 2.2 ❌ ÉCHOUÉS

**Aucun.** Les deux seules erreurs rencontrées étaient des erreurs de ma part, corrigées immédiatement et non masquées :

- deux chemins de mon protocole n'existaient pas (`/dashboard/classes`, `/dashboard/workspace`) — ils auraient produit 12 checks verts sur une page 404 ;
- mon test de non-régression dédoublonnait par *chemin* alors que `/dashboard` est légitimement ouvert par deux rôles ; corrigé en dédoublonnant par *identifiant de workflow*.

### 2.3 ⛔ NON EXÉCUTÉS

| # | Test demandé | Pourquoi |
|---|---|---|
| 1 | Connexion réelle Super Admin | aucune session authentifiée possible ici (§4) |
| 2 | Connexion réelle admin d'établissement | idem |
| 3 | Connexion réelle enseignant | idem |
| 4 | Connexion réelle élève | idem |
| 5 | Création d'examen par l'enseignant | idem |
| 6 | Participation de l'élève, sauvegarde des réponses | idem |
| 7 | Correction et publication des résultats | idem |
| 8 | Permissions vérifiées **dans l'interface** | idem — vérifiées en base (§2.1), pas dans l'UI |
| 9 | Isolation vérifiée **dans l'interface** | idem |
| 10 | Présence d'un marqueur de commit sur `/api/health` | voir §5 — l'endpoint n'expose aucun SHA |

---

## 3. Comptes : ce qui existe, et ce qu'il me faut

### 3.1 Ce que j'ai créé (tenant `demo` uniquement, verrouillé)

| Compte | Rôle | État |
|---|---|---|
| `phase6.teacher@demo.evalora.example` | enseignant | verrouillé (`banned_until = infinity`) |
| `phase6.student@demo.evalora.example` | élève | verrouillé |
| `phase6.admin@demo.evalora.example` | admin | verrouillé |
| `phase6.parent@demo.evalora.example` | parent | verrouillé |

Le verrou est réversible et **n'est pas contournable** par le produit. Je ne l'ai pas levé : vous ne l'avez pas autorisé.

### 3.2 Ce qu'il manque pour exécuter le protocole

Deux choses, et deux seulement :

1. **Le déverrouillage**, que vous seul pouvez autoriser (mots de passe fixés, `banned_until` remis à `NULL`).
2. **Le chemin réseau** — inutile si l'exécution se fait en CI, où l'egress existe.

### 3.3 Décision qui vous appartient

Les comptes `demo` sont **fictifs par construction** : domaine `@demo.evalora.example` (RFC 2606, ne reçoit aucun mail), tenant marqué `is_demo = true`, que le produit lui-même annonce comme *« fictional sample data »*. Les déverrouiller ne met en jeu aucune donnée réelle.

Trois options, à votre choix :

| Option | Comptes déverrouillés | Risque |
|---|---|---|
| **A — recommandée** | les 4 comptes `phase6.*@demo.evalora.example` de §3.1 | nul sur les données réelles ; 4 comptes de test actifs dans un tenant fictif |
| **B** | les comptes de démonstration existants (`admin@demo…`, `teacher.maths@demo…`, `student01@demo…`) | ils peuvent déjà servir de vitrine ; les déverrouiller élargit leur usage |
| **C** | aucun — fournir un projet Supabase de **staging** | le plus propre, mais 199 migrations à rejouer et un projet à provisionner |

**Rien ne sera déverrouillé sans votre réponse explicite à ce choix.**

---

## 4. Le blocage, mesuré (inchangé)

```
curl  https://nqxqisjtbfsratgztmch.supabase.co/auth/v1/health
      → OpenSSL SSL_connect: SSL_ERROR_SYSCALL
Chromium → net::ERR_CONNECTION_CLOSED sur /auth/v1/token?grant_type=password
curl  https://api.github.com → 200   (même instant)
curl  https://evalora-edu.online → SSL_ERROR_SYSCALL
```

Ce sandbox n'atteint **ni Supabase ni les domaines de production**. Ce n'est pas un bug applicatif : la connexion TLS est refusée avant toute requête HTTP. Un formulaire de connexion de ce produit ne peut donc pas aboutir ici, quel que soit le compte.

Le harnais le dit lui-même, et sort en code 2 :

```
✓ [precondition] application reachable
✗ [precondition] browser can reach the auth host — ECONNRESET
✗ [precondition] authenticated credentials supplied — none
PHASE 6 NOT VERIFIED — nothing about signed-in behaviour was proved.
```

---

## 5. Les deux domaines servent-ils le dernier déploiement ?

**Réponse honnête : je ne peux pas le prouver depuis l'extérieur.**

Ce qui est prouvé :

| Preuve | Force |
|---|---|
| Les 2 domaines sont des alias **directs** du déploiement `dpl_HQkZpY3RL9wGrdWfKQg2y7mEPXrn` | configuration Vercel, `verified: true`, aucune redirection |
| Ce déploiement est READY / **PROMOTED** sur le commit `4855e83` | API Vercel |
| Les deux domaines répondent `healthy` et servent la page de connexion du nouveau build | requêtes HTTP |

Ce qui limite la preuve : **`/api/health` n'expose aucun SHA de commit.** Il renvoie `{ok, status, timestamp}` — rien qui permette de corréler la réponse à un commit. Ma vérification repose donc sur la configuration de l'alias, pas sur une lecture d'identité côté application.

**Amélioration suggérée (non faite, hors scope)**: exposer `VERCEL_GIT_COMMIT_SHA` dans `/api/health` rendrait cette vérification directe et définitive. C'est une ligne de code, mais c'est un changement fonctionnel : je ne l'ai pas fait sans instruction.

---

## 6. Protocole d'exécution (prêt, non lancé)

Une fois les comptes déverrouillés et les variables posées :

```bash
gh workflow run phase6-authenticated.yml
```

Le harnais exécute alors, par rôle, les 13 workflows suivants — chacun vérifie contenu rendu, contrôles interactifs, et persistance après rechargement :

| Rôle | Pages | Ce qui est prouvé |
|---|---|---|
| Enseignant | `/dashboard`, `/dashboard/academics/classes`, `/dashboard/academic`, `/dashboard/exams`, `/dashboard/exams/new`, `/dashboard/gradebook` | tableau de bord, classes affectées, roster, espace de classe, liste d'examens, **formulaire de création** (≥3 champs), carnet |
| Admin / leadership | `/dashboard`, `/dashboard/students`, `/dashboard/teachers`, `/dashboard/settings/campuses`, `/dashboard/leadership` | tableau de bord, élèves, enseignants, campus, indicateurs |
| Élève | `/student`, `/student/homework` | tableau de bord élève, devoirs |

Chaque étape journalise : rôle, URL finale, texte rendu, nombre de contrôles, erreurs console, persistance. Le rapport JSON est publié dans le résumé du run et en artefact.

**Ce que ce protocole ne prouvera pas encore** : la création d'examen de bout en bout (remplir, sauvegarder, publier), la passation par un élève, la correction et la publication des résultats. Ces parcours exigent des écritures et une orchestration multi-comptes que le harnais actuel ne couvre pas — il faudra une seconde étape, après la première. Je préfère l'annoncer maintenant plutôt que de le découvrir en route.

---

## 7. Classification finale

### ⚠️ NOT YET VERIFIED

| Axe | État |
|---|---|
| Stabilisation & déploiement | ✅ fait — `4855e83` en production, faille P1 fermée |
| Isolation inter-établissements | ✅ **prouvée en base** (3 tests, dont un refus `42501`) |
| Confinement élève | ✅ **prouvé en base** |
| Intégrité des données | ✅ aucune ligne créée, comptages inchangés |
| Domaines de production | ✅ servent le déploiement, avec la réserve du §5 |
| **Parcours authentifiés** | ❌ **non exécutés** |
| **Création d'examen / participation / correction / publication** | ❌ **non exécutés** |

Je ne déclare pas la plateforme READY. Les parcours critiques que vous avez nommés n'ont pas été exécutés par un utilisateur connecté, et aucun résultat de test ne peut remplacer cela.

---

## 8. Ce qu'il me faut de vous, en une phrase

**Choisissez l'option A, B ou C du §3.3** — et si ce n'est pas C, autorisez explicitement le déverrouillage des comptes `demo` correspondants. Dès que c'est fait, je lance le protocole, je vous rends les résultats par rôle et je corrige ce qui échoue.
