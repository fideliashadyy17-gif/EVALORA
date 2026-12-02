# EVALORA — Phase 6 : le cycle d'examen complet, prouvé de bout en bout

**Date** : 2 décembre 2026
**Branche** : `arena/a0611a5f-evalora` — 24 commits de `b5c397e` (dernier commit produit) à `f538a2a` (dernier commit de harnais), mergés dans `main` par la PR #190 → `a72e389`
**Environnement** : `https://evalora-edu.online` (déploiement production Vercel), Supabase `nqxqisjtbfsratgztmch`, tenant `demo` uniquement
**Run de référence** : [46893744992](https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/46893744992)
**Verdict** : ✅ **VÉRIFIÉ** — `validate` **100/100**, `exam-lifecycle` **38/38**, 0 échec. Aucune fonctionnalité produit n'est restée non prouvée dans le périmètre de la Phase 6.

---

## A. Ce qui a été livré

Trois choses, dans cet ordre de dépendance :

1. **Le correctif produit** (PR #189, commit `2eb7861`, merge `b5c397e`) : un examen créé par un enseignant était créable, publié, partageable… et **imprenable**. Les classes éligibles choisies dans le formulaire n'étaient pas enregistrées, donc aucun candidat ne pouvait être admis. C'est le défaut central de la Phase 6 ; il est en production depuis le 2 décembre.
2. **Le harnais qui prouve le cycle entier** (`scripts/_phase6-exam-lifecycle.mjs`, 1 140 lignes ; `scripts/_phase6-authenticated-browser.mjs`, 431 lignes) : il navigue le produit **déployé** avec un vrai navigateur, se connecte par les formulaires réels, et n'écrit dans la base que ce qu'un utilisateur écrirait par l'interface.
3. **Le câblage CI** (`.github/workflows/phase6-authenticated.yml`) : deux jobs, `validate` (authentification et surfaces, 4 rôles) et `exam-lifecycle` (cycle complet), déclenchés par `workflow_dispatch`, rapport publié dans l'issue #188.

Aucun fichier produit n'est modifié par la PR #190 : elle apporte la couverture permanente, le correctif étant déjà déployé.

## B. La preuve, chiffre par chiffre

### `validate` — 100/100

| Bloc | Contrôles | Détail mesuré |
|---|---|---|
| precondition | 3 | application HTTP 200 ; hôte d'auth joignable (HTTP 401 = vivant, sans jeton) ; **4 rôles** approvisionnés |
| 16 surfaces authentifiées | 6 chacune (7 pour le formulaire d'examen) | ~93 contrôles |
| **Total** | **100** | 0 échec |

Les 16 surfaces : `teacher-dashboard`, `teacher-class-roster`, `teacher-exam-list`, `teacher-exam-create-form`, `teacher-gradebook`, `teacher-class-workspace`, `student-dashboard`, `student-homework`, `admin-institution-dashboard`, `admin-teachers`, `admin-students`, `admin-campuses`, `leadership-dashboard`, `super-admin-console`, `super-admin-organizations`, `super-admin-users`.

Pour chacune, six contrôles identiques et non négociables : connexion **par le formulaire du produit**, contenu réellement rendu (nombre de caractères, pas un sélecteur vide), contrôles attendus présents, contrôles **focusables** (un bouton désactivé ou masqué ne compte pas), état qui **survit à un rechargement**, et **zéro `pageerror`**.

Quelques mesures : tableau de bord enseignant 3 146 caractères / 81 contrôles interactifs ; registre de classe 102 ; liste d'examens 109 ; carnet de notes 59 ; formulaire d'examen **27 champs / 4 boutons** ; tableau de bord d'institution 3 845 caractères.

### `exam-lifecycle` — 38/38

Le cycle, dans l'ordre où un établissement le vit :

| Étape | Contrôles | Ce qui a été observé |
|---|---|---|
| authoring | 8 | question rédigée dans Question Studio ; banque à 15 questions publiées ; papier construit sur cette question ; **le builder conserva la sélection jusqu'à la soumission** ; le produit accepta l'enregistrement ; quiz créé et publié avec 1 question persistée |
| creation | 3 | le papier publié est proposé ; examen `fe0b939d-…` créé ; l'espace de travail le montre |
| publication | 1 | `close=1 open=0` — l'examen est ouvert aux candidats, et un seul contrôle est actif |
| access | 4 | lien + code candidat publiés ; **4 classes éligibles** proposées ; `JSS 1A` enregistrée et **relue après rechargement** ; l'élève démo figure au registre |
| auth | 2 | l'élève se connecte **par le formulaire** et atterrit sur `/student` |
| admission | 1 | tentative chronométrée `386e0376-…` reçue |
| sitting | 2 | la copie se rend (933 caractères) ; une réponse est saisie **par les contrôles de la copie** |
| persistence | 1 | relecture serveur : `HTTP 200 · status in_progress · [{"option_id":"b4a1c4a7-…"}]` |
| submission | 2 | copie remise ; **la réouverture ne permet pas une seconde remise** |
| review | 2 | copie visible par l'enseignant ; activité candidate présente |
| grading | 1 | note affichée |
| publication | 2 | `Validate results` utilisé (contrôle produit) ; publication annoncée par l'espace de travail |
| learner-view | 2 | l'élève voit l'examen ; il atteint le résultat publié (`API status submitted · published true · score 0/1`) |
| stability | 1 | **zéro `pageerror`** sur tout le cycle |

Le `0/1` est attendu et **volontaire** : le harnais ne triche pas en cochant la bonne réponse, il vérifie que la mécanique de notation et de publication fonctionne. Le score n'est pas le sujet ; l'état publié l'est.

**Artefacts du run vert** : `PHASE6_E2E_20261202134226` — examen `fe0b939d-0b7e-449c-8f10-fbe6742c9432`, tentative `386e0376-3914-4021-a8e9-eda0bf1b175a`.

## C. Les défauts réels, et où ils étaient

Dix défauts ont été trouvés. **Un seul était dans le produit** (A1). Les neuf autres étaient dans le harnais ou dans le câblage CI — mais aucun n'était cosmétique : chacun masquait une vérité sur le produit, et c'est pourquoi ils sont listés.

| # | Défaut | Où | Correction |
|---|---|---|---|
| A1 | Un examen créé n'était pas passable : les classes éligibles n'étaient pas persistées | **produit** | PR #189 / `2eb7861` |
| H1 | La session Supabase du compte précédent survivait au changement de compte | harnais | purge cookie + session client (`7c11dc0`) |
| H2 | Deux `BrowserContext` : le second échouait (`error=profile`) | harnais | un seul contexte, session portée explicitement (`e02b298`) |
| H3 | L'enrôlement de l'élève reconnectait l'enseignant | harnais | enrôler **avant** la connexion de l'élève (`7033926`) |
| H4 | L'élève fixture n'avait pas de ligne au registre, donc l'admission échouait | harnais | fiche créée par les formulaires réels (`7c187f6`) |
| H5 | Le bouton d'admission était résolu par un regex large (`start|begin|enter|…`) et cliquait « Enter as another student » | harnais | clic sur le `submit` du formulaire d'admission |
| H6 | RBAC : validation/publication demandées à l'enseignant | **constat, pas défaut** | aucun contrôle n'apparaît pour lui — c'est le comportement correct ; le harnais passe par l'administrateur |
| H7 | Le job `exam-lifecycle` ne recevait pas les identifiants admin | CI | `8f261ab`, `c5c157d` |
| H8 | Le jeton de résultat était effacé à la remise | harnais | lu dans la réponse de `/api/exam/submit` puis ré-injecté |
| H9 | Le contrôle `Publish` était cliqué sur un DOM périmé après validation | harnais | re-résolution après rechargement (`6bcfbef`) |
| H10 | La réserve de questions démo s'épuisait : chaque épreuve gèle les questions qu'elle utilise | harnais | une question neuve rédigée par exécution (`c6beeff`) |

Deux enseignements valent d'être conservés :

- **H6 n'était pas un bug** : l'absence des contrôles de publication pour un enseignant est le comportement voulu. Un harnais qui « échoue » là mesure son propre périmètre, pas la qualité du produit.
- **H10 a révélé une vraie règle métier** : dès qu'une épreuve a servi (tentative ou session), ses questions et options deviennent immuables (`55000 ASSESSMENT_SOURCE_IMMUTABLE`). C'est une protection contre la réécriture d'un sujet déjà passé. Le harnais s'y conforme en rédigeant son propre sujet au lieu de puiser dans la banque.

## D. Ce que la base affirme, et ce que l'interface affirme

Le contrôle de publication a été vérifié **des deux côtés**, pas seulement à l'écran :

| Instant | Interface | Base |
|---|---|---|
| avant validation | `Validate results` disponible | `results_validated=false` |
| après `Validate results` | badge `validated`, bouton devient `Reopen validation` | `results_validated=true`, `results_published=false`, `grades_published_at=null` |
| après `Publish all results` | l'espace affirme « results published » | `results_published=true` |
| côté élève | la page de résultat s'ouvre | API : `status submitted · published true` |

C'est la preuve que la publication n'est pas un simple changement de libellé : elle est conditionnée par un état serveur, et cet état est atteint par l'interface.

## E. Isolation, et ce qui a été nettoyé

Le harnais ne sort jamais du tenant `demo` (`is_demo = true`, comptes en `@demo.evalora.example`, domaine RFC 2606 qui ne peut recevoir aucun e-mail). Le job CI refuse de démarrer si un compte n'est pas de ce domaine ou si l'URL n'est pas un origin EVALORA connu.

Après le run vert, tous les artefacts ont été supprimés :

| Objet | Supprimés |
|---|---|
| examens `PHASE6_E2E_*` | 5 |
| tentatives / réponses / candidats | 4 / 4 / 5 |
| observations de surveillance | 4 |
| quiz / lignes de quiz | 13 / 7 |
| questions et options rédigées | 3 / 6 |
| fiche élève créée + enrôlement | 1 + 1 |

**État du tenant `demo` après nettoyage** — revenu à ses données d'origine : 18 élèves, 2 examens, 13 questions, 3 quiz, 6 candidats.

**Oak International School, le tenant réel** — jamais touché, vérifié après coup : 18 classes, 51 examens, 2 499 questions, 308 tentatives, **aucune entrée d'audit sur la période des runs**.

Une limite à connaître : le harnais crée une fiche élève et un enrôlement pour l'élève démo à chaque exécution (il ne peut pas s'authentifier autrement), puis les nettoie. Une exécution interrompue laisse ces deux lignes derrière elle ; elles sont inertes et identifiables par l'e-mail `phase6.student@demo.evalora.example`.

## F. Limites résiduelles

1. **Les questions sont gelées après usage** (par conception). Conséquence opérationnelle : une école qui veut corriger une faute dans un sujet déjà passé doit créer une nouvelle version du sujet, pas éditer l'ancien. C'est le comportement souhaitable pour l'intégrité, mais il mérite d'être expliqué dans l'interface — actuellement le refus arrive en erreur SQLSTATE, pas en message pédagogique.
2. **Le score du cycle est 0/1** parce que le harnais ne cherche pas la bonne réponse, seulement la mécanique. Un test de notation juste (bonne réponse ⇒ 1/1) reste à écrire ; la notation par l'enseignant a été vérifiée séparément (le carnet de notes affiche un score).
3. **Le harnais dépend d'un état de départ** : les 4 comptes démos, la classe `JSS 1A`, et un administrateur porteur de `results.validate`/`results.publish`. Si la fixture change, le harnais le dira — mais il ne se répare pas seul.
4. **Les mots de passe passent par `workflow_dispatch`** parce que l'intégration GitHub de ce workspace n'a pas `secrets: write`. Les valeurs n'entrent ni dans le dépôt, ni dans les logs (le job échoue s'il en détecte une dans un artefact). C'est un contournement propre, pas la solution cible : des secrets Actions restent préférables.
5. **Rien n'a été testé sur mobile réel ni sur un lecteur d'écran logiciel** ; l'accessibilité a été mesurée sur la copie candidate en Phase 1 (contraste, focus, reflow), pas rejouée ici.

## G. État final

| Élément | État |
|---|---|
| Correctif produit (classes éligibles) | déployé en production depuis `b5c397e` |
| Harnais E2E permanent | sur `main` (`a72e389`), rejouable par `workflow_dispatch` |
| `validate` | **100/100** |
| `exam-lifecycle` | **38/38** |
| Migrations de base | aucune (le correctif était applicatif) |
| Tenant réel | intact, aucune activité |
| CI sur la PR #190 | verte (`build-windows`, `exam-browser`) |
| Déploiement production | `dpl_HZzqgtVRGJmBahaMM7aicZ99UZFW` — `READY`, `PROMOTED`, build 157 s, commit `a72e389` |
| Domaines servis | `evalora-edu.online`, `www` (308 → apex), `*.evalora-edu.online`, `ois.evalora-edu.online`, `evalora-six.vercel.app` — tous vérifiés, alias attribué |

**La Phase 6 est close.** Ce qui reste ouvert n'est pas un défaut à corriger mais un travail à planifier : le message d'interface pour les sujets gelés (F1), un test de notation juste (F2), et la migration des identifiants vers des secrets Actions (F4).
