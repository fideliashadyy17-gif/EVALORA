# EVALORA — Phase 6: Authenticated Real-World User Validation

**Date** : 2 décembre 2026
**Branche** : `arena/a0611a5f-evalora` @ `960fff0`
**Environnement** : Postgres/Supabase de production (tenant `demo` uniquement), application buildée localement sur `:3101`
**Verdict** : ⚠️ **NON VÉRIFIÉ** — aucune session authentifiée n'a pu être établie. Voir §2 pour le blocage exact et §8 pour le déblocage.

---

## 1. Ce qui a été établi (et pourquoi c'est solide)

Avant de toucher quoi que ce soit, j'ai établi l'état réel de l'infrastructure plutôt que de le supposer :

| Constat | Preuve |
|---|---|
| Un seul projet Supabase actif (`nqxqisjtbfsratgztmch`) | `list_projects` : les 2 autres sont `INACTIVE` |
| **Les previews Vercel pointent sur la même base que la prod** | variables d'environnement du projet Vercel |
| Aucun environnement de staging distinct | pas de projet Supabase de staging, pas de branche exploitable |
| La branche Supabase existante est inutilisable | `verification-20261129` : 62/123 tables, migrations en échec ; `reset_branch` n'a pas re-synchronisé |
| Pas de Postgres/Docker local | `docker`, `initdb`, `psql` absents |
| Les binaires de release GitHub sont bloqués | `release-assets.githubusercontent.com` → SSL_ERROR_SYSCALL |

**Trois tenants existent, et un seul est sûr :**

| Tenant | Nature | Décision |
|---|---|---|
| `demo` (`de000000…`) | `is_demo = true`, **tous les utilisateurs en `@demo.evalora.example`** (domaine RFC 2606, ne peut recevoir aucun e-mail) | ✅ **utilisé** |
| `ois` (`0a400000…`) | vraie école (`oisbenin.bj`, gmail), 51 examens | ❌ jamais touché |
| `evalora-platform` | console plateforme (gmail) | ❌ jamais touché |

Le produit lui-même déclare ce tenant fictif : quand `org.is_demo` est vrai, le bandeau affiche **« DEMONSTRATION SCHOOL — all students, results and records in this workspace are fictional sample data. »** Ce n'est donc pas une interprétation de ma part, c'est un fait vérifié en base *et* dans le code.

## 2. Le blocage, exactement

Un test navigateur authentifié exige **quatre** choses simultanément :

| # | Condition | État |
|---|---|---|
| 1 | Un Chromium headless | ✅ présent (`/tmp/chromium`) |
| 2 | Un build servi localement | ✅ `:3101`, build OK |
| 3 | **Un chemin réseau du navigateur vers Supabase** | ❌ **absent** |
| 4 | **Un compte autorisé à se connecter** | ❌ **absent** (fixtures verrouillées, voir §4) |

Le point 3 est mesuré, pas supposé :

```
curl https://nqxqisjtbfsratgztmch.supabase.co/auth/v1/health
  → OpenSSL SSL_connect: SSL_ERROR_SYSCALL
Chromium → net::ERR_CONNECTION_CLOSED sur /auth/v1/token?grant_type=password
curl https://api.github.com → 200
```

Le sandbox atteint GitHub et n'atteint pas Supabase. Ce n'est ni un bug applicatif ni un défaut de configuration : la connexion TLS est refusée avant toute requête HTTP. **Aucun formulaire de connexion de ce produit ne peut aboutir ici.**

Le point 4 est un choix, pas une contrainte : les fixtures sont volontairement verrouillées (§4), donc même avec le réseau elles ne se connecteraient pas.

## 3. Le harnais qui refuse de mentir

Livré : `scripts/_phase6-authenticated-browser.mjs` + `.github/workflows/phase6-authenticated.yml`.

**Ce qu'il fait quand il peut :** il se connecte **par le formulaire du produit**, jamais par un JWT forgé, jamais par un cookie écrit à la main, jamais avec la clé service-role. Puis, pour chaque rôle (enseignant, élève, admin/leadership, parent), il vérifie ce que la phase demande réellement : la page charge son contenu, les contrôles attendus existent, ils sont interactifs, l'état survit à un rechargement, aucune erreur console.

**Ce qu'il fait quand il ne peut pas :** il sonde le vrai hôte d'authentification et sort en **code 2 « unavailable »** en nommant la cause.

Exécution réelle ici :

```
✓ [precondition] application reachable — http://127.0.0.1:3101
✗ [precondition] browser can reach the auth host — ECONNRESET — https://nqxqisjtbfsratgztmch.supabase.co
✗ [precondition] authenticated credentials supplied — none
PHASE 6 NOT VERIFIED — nothing about signed-in behaviour was proved.
exit 2
```

**Trois défauts de mon propre harnais ont été trouvés en testant le chemin négatif**, et chacun comptait plus que le code qu'il est censé tester :

1. Il **crashait** au lieu de rapporter, et le crash sortait en **code 0** — une suite partiellement exécutée se lisait comme verte. C'est exactement le faux-vert que ce harnais existe pour empêcher.
2. Il ouvrait un contexte par rôle, ce qui échoue sous `--single-process` de `@sparticuz/chromium`.
3. Un refus de connexion produisait un timeout aveugle de 60 s au lieu du message que le produit avait **déjà affiché**.

Corrigé : un contexte partagé, le message du produit remonté tel quel, un échec n'interrompt plus les autres rôles, et tout crash sort en 1 **avec** un rapport.

Contrôle négatif final, contre un hôte d'authentification factice :

```
✗ sign-in rejected — Invalid email or password. Please try again.
exit 1
```

Il ne peut donc pas prétendre au succès. Il est préfixé `_` et `run-tests.mjs` ne collecte que `test-*.mjs` : **un refus ne peut jamais être compté comme un check vert.**

## 4. Fixtures synthétiques — créées, utilisées, verrouillées

Quatre comptes créés **dans le tenant `demo` uniquement** :

| Rôle | E-mail | Membership | Connexion |
|---|---|---|---|
| `teacher` | `phase6.teacher@demo.evalora.example` | ✅ active | 🔒 verrouillée |
| `student` | `phase6.student@demo.evalora.example` | ✅ active | 🔒 verrouillée |
| `admin` | `phase6.admin@demo.evalora.example` | ✅ active | 🔒 verrouillée |
| `parent` | `phase6.parent@demo.evalora.example` | ✅ active | 🔒 verrouillée |

Vérifié en base : les 4 sont `platform_role = user`, `status = active`, et `login_locked = true`.

**Le verrou est délibéré.** Aucun de ces comptes ne peut se connecter (mot de passe aléatoire détruit, puis `banned_until = infinity`), et leurs adresses sont dans un domaine qui ne peut recevoir aucun e-mail : **aucun parcours « mot de passe oublié » ne peut les exfiltrer**. Je ne crée pas de compte capable de se connecter à la production sans que vous l'ayez explicitement autorisé.

## 5. Le rôle parent — réponse factuelle

**Il n'y a pas de portail parent.** Le rôle `parent` existe comme valeur de membership et apparaît dans les listes de rôles apprenants, mais le routage le dit noir sur blanc dans son propre commentaire de code :

> *« Includes family accounts because no dedicated parent portal exists yet; they must not be sent to staff dashboards in the meantime. »* — `src/lib/roleRouting.ts`

Un parent authentifié est donc envoyé vers `/student`. Conformément à la consigne, **je n'ai pas construit de portail parent** ; je le consigne comme manque fonctionnel.

## 6. Bugs trouvés et corrigés

**Aucun bug produit n'a été trouvé dans cette phase**, parce qu'aucun workflow authentifié n'a pu s'exécuter. Les trois défauts corrigés étaient dans mon harnais (§3). Je ne requalifie pas cela en bug produit, et je n'invente pas de bug pour remplir un tableau.

## 7. Ce qui reste non testé, et pourquoi

| Élément | Statut |
|---|---|
| Connexion réelle d'un enseignant / élève / admin / parent | ❌ non exécuté (§2) |
| Tous les workflows de §2–§4 de la demande (création de classe, devoir, examen, notation, carnet, insights, exports, isolation) | ❌ non exécutés **dans cette phase** |
| Test des rôles, des frontières tenant/campus, des mutations non autorisées en session réelle | ❌ non exécuté |
| Portail parent | ❌ **n'existe pas** dans le produit |

**Important** : cela ne signifie pas que ces modules n'ont jamais été vérifiés. Les phases précédentes ont prouvé la chaîne académique **en base de production dans des transactions annulées**, l'isolation cross-tenant (42501), le confinement élève (0 vue sur exams/answers/attempts), et 256 suites / 12 308 checks dont 15 suites Chromium réel sur des routes réelles avec données synthétiques. Ce qui reste manquant est précisément **l'interface authentifiée** : les mêmes chemins, mais cliqués par un utilisateur connecté.

## 8. Déblocage — le minimum nécessaire

Le blocage matériel est le réseau : **l'environnement de développement n'atteint pas Supabase**. Trois options, par ordre de préférence :

**Option A — exécuter le harnais en CI (recommandé, zéro secret à écrire).**
Le workflow `phase6-authenticated.yml` existe et n'attend que deux choses :
1. Configurer les **Repository variables** : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `PHASE6_TEACHER_EMAIL`, `PHASE6_TEACHER_PASSWORD` (et les équivalents `STUDENT`/`ADMIN`).
2. Déverrouiller les comptes de test — ce qui n'est **sûr que si vous acceptez des comptes capables de se connecter à ce projet**. Je ne le fais pas de mon propre chef.

Le dépôt étant **public**, les variables sont lisibles par toute personne ayant accès aux réglages du dépôt. Pour des comptes fictifs dans un tenant fictif, c'est acceptable ; pour toute autre chose, non.

**Option B — m'ouvrir l'egress vers `*.supabase.co`** dans le sandbox. Le harnais s'exécuterait alors immédiatement, avec les fixtures déverrouillées par vos soins.

**Option C — fournir un projet Supabase de staging réel.** C'est la seule solution qui respecte pleinement la consigne « ni staging ni sandbox » ; elle demande de provisionner un projet et d'appliquer les 199 migrations.

## 9. État du dépôt

- Branche `arena/a0611a5f-evalora`, dernier commit **`960fff0`**, poussé.
- Aucun merge, aucun déploiement, aucune donnée réelle modifiée.
- Le tenant `ois` et le tenant `evalora-platform` n'ont **jamais** été touchés.
- Aucun secret commité : le fichier d'environnement est couvert par `.env*` (`git check-ignore` vérifié).
- Fixtures créées dans `demo` uniquement, verrouillées contre la connexion.

## 10. Conclusion

Cette phase n'a **pas** validé EVALORA en sessions authentifiées, et je ne le présente pas comme fait. Ce que cette phase a produit est plus étroit et plus honnête : un harnais qui fonctionnera le jour où la condition réseau sera remplie, qui échoue bruyamment quand elle ne l'est pas, et la démonstration que l'infrastructure de test existante ne permettait pas cette validation — les previews elles-mêmes pointent sur la base de production.

Le seul point qui sépare ce dépôt d'une validation authentifiée réelle est un chemin réseau vers Supabase et l'autorisation explicite de déverrouiller des comptes de test. **Je ne peux pas franchir ce point seul, et le prétendre serait exactement le faux-vert que cette phase cherchait à éliminer.**
