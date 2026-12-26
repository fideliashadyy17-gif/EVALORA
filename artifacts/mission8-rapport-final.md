# Mission 8 — Banque de questions par matière et création sur place

**En ligne** sur `https://evalora-edu.online` (et `https://ois.evalora-edu.online`), commit `main` `6126af13b95a`.
`/api/health` : `{"ok":true,"status":"healthy","build":{"commit":"6126af13b95a","ref":"main","env":"production"}}`.
**Preuves** : 36 contrôles navigateur PASS / 0 échec, ordinateur (1440×1000) et téléphone (390×844), sur les deux tableaux de bord (`artifacts/m8-evidence/console.log`, `report.json`, `health.json`, 13 captures PNG). En local : 25/25 contrôles `scripts/test-subject-bank.mjs`, 52/52 `scripts/test-paper-builder-and-branding.mjs`, `tsc --noEmit` 0 erreur, `next build --turbopack` OK. PR #458, #459, #460, #461 fusionnées sur `main` ; aucun échec de déploiement.

## 1. Banque par matière — ce qui fonctionne

**Dans les deux tableaux de bord** : `/dashboard/questions` (organisation) et `/admin/questions` (Super Admin).
**Et dans le panneau de droite du Question Paper Builder** (le même composant, en mode compact) : `/dashboard/paper-builder/new` et `/dashboard/paper-builder/[id]` ; le Super Admin y accède via « Ouvrir / Éditer → » depuis `/admin/paper-builder`.

- Les **matières apparaissent d’abord**, avec le nombre de questions : Mathematics (3 582), English (60), Sciences (60), Calculus (50), History (0), Geography (0), Economics (0), Physics (0), Biology, Chemistry, Computer Science, Français, Language and LIterature, Spanish, et **Non classées** (60 dans Oak). Un clic sur une matière n’affiche que ses questions.
- **Filtres après la matière** : classe, chapitre (`topic`/`subtopic`), type, difficulté, langue, statut (banque complète) et recherche (énoncé + chapitre). Les listes de classes/chapitres/langues s’adaptent au contexte.
- **La matière du sujet est présélectionnée** dans le QPB quand `settings.subject` correspond à une matière réelle (ex. « Mathematics »).
- **Chargement rapide par pages** : requêtes serveur indexées `.range()` via `/api/question-bank/browse`, 12 questions/page dans le QPB, 20 en banque d’organisation, 25 en banque Super Admin ; les questions déjà sélectionnées dans le sujet restent visibles même si elles ne sont pas dans la page courante.
- **Aucun droit nouveau** : `questions.create` / `questions.publish` / `paper_builder.edit` existants uniquement ; aucune question supprimée (3 825 avant et après). **Isolation** : le mode organisation prend l’organisation depuis la session (ignorer `?org=` d’une autre organisation) ; le mode plateforme exige `super_admin` (403 sinon). Vérifié en navigateur : 0 question de l’autre organisation, 403 sur `scope=platform` pour un owner.
- Les anciennes actions d’administration (modifier, dupliquer, workspace, statut, revue Approve/Reject/Archive, supprimer avec confirmation) restent présentes dans `/admin/questions`.

## 2. Créer une question sur la page du sujet

Bouton **« Create a question »** dans « In this paper » (et dans l’en-tête de la banque à droite) du QPB :
- Matière (présélectionnée), classe, chapitre, type, difficulté, langue, points ; éditeur riche pour l’énoncé, les options, la bonne réponse et l’explication (texte, maths/LaTeX, images téléversées, schémas).
- **Aperçu avant validation** : « Preview before saving » puis retour « Edit ».
- **« Publish and add to paper »** (uniquement si `questions.publish`) : la question est publiée dans la banque dans sa matière et ajoutée au sujet sans quitter la page, sans perdre les modifications en cours. Vérifié après sauvegarde du sujet et rechargement.
- **« Save as draft »** (si `questions.create`) : enregistre un brouillon dans la banque sans l’ajouter au sujet. **Sans droit de publication**, seul « Save as draft » est proposé (vérifié avec un compte enseignant temporaire ayant une surcharge `questions.publish = false`).
- **Pas de doublon** : clé `config.in_paper_request_id` vérifiée côté serveur avant insertion ; le double-clic synchronique testé n’a créé qu’**une seule** question, ajoutée une seule fois au sujet.

## 3. Base de données — ajouts uniquement

- Nouvelles matières `Calculus` et `History` dans Oak (ajouts ; `Calculus` a reçu 50 questions certaines, `History` reste à 0).
- Nouvelle colonne `questions.language` (`en` 2 407, `fr` 823 ; 595 non déterminés laissés vides), nouvel index `idx_questions_org_subject_created`, nouvelle fonction `qb_subject_counts(p_org_id)`, table de sauvegarde `m8_bank_backup_20261226`.
- **Classification certaine uniquement** (`subject_id` était NULL) : 781 questions classées par les étiquettes/chapitres sans ambiguïté — Mathematics 611, English 60 (`language-arts`), Sciences 60 (`science`), Calculus 50 (`calculus-ab-bc`). Aucune réponse, option, consigne ou tentative modifiée ; 4 gardes d’immutabilité réactivés.

## 4. Questions non classées (« Non classées ») — 73 au total

- **60 dans Oak** : étiquette `social-science` (analyse, fair thinking, enquête, données communautaires, jardins…). Ces questions mélangent des thèmes proches d’History, Geography, Economics et études sociales sans que la matière soit certaine : **non classées volontairement**, signalées par un bandeau ambre et le bouton « Non classées 60 » + mention « Needs classification ».
- **13 dans l’autre organisation** (`de000000-…`) : topics mélangés (Basic science, Geometry, Grammar, Indices, Percentages, Prime numbers, Probability, Quadratics, Sequences, Surds, Vocabulary) : **non classées volontairement** elles aussi.
- De même, **595 questions** n’ont pas de langue fiablement déductible ; le filtre « Langue » ne les exclut pas tant qu’aucun filtre de langue n’est choisi.

## 5. Nettoyage et non testé

**Nettoyé** : 0 question/sujet/option de test M8, 0 compte temporaire (`m8-temp-admin@evalora.test`, `m8-temp-teacher@evalora.test`), 0 surcharge de droit, 0 session de test ; 3 825 questions, 100/100 questions KG avec schéma, 4 gardes actifs.

**Non testé** :
- Téléversement réel d’une image et insertion d’un nœud de schéma *depuis la modale « Create a question »* (le composant réutilise `RichContentEditor` et l’action `uploadQuestionImage` déjà testés ailleurs).
- Réédition puis publication ultérieure d’un brouillon créé dans la modale ; le test vérifie la création du brouillon et le maintien du sujet, pas sa republication.
- Interface complète d’une **seconde** organisation (seule l’isolation API/compte a été vérifiée, pas un second compte owner connecté dans son dashboard).
- Création sur place depuis l’espace Super Admin (`/admin/...`) : le Super Admin passe par l’espace organisation du QPB, comme pour l’édition de sujet ; seuls owner et enseignant ont été testés dans le QPB.
- Précision de l’inférence automatique de langue sur les 595 questions sans marqueur : les règles sont conservatrices, mais une relecture humaine resterait nécessaire pour les classer.
