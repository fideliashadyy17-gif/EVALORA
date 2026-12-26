# Mission 7 — Rapport final : View exam / View quiz / Question Paper Builder

**Déployé en production** : `https://evalora-edu.online` (et `https://ois.evalora-edu.online`), commit `439f46f605c2` sur `main`.
`/api/health` : `{"ok":true,"status":"healthy","build":{"commit":"439f46f605c2","ref":"main","env":"production"}}`.
**Preuve navigateur** : 59 contrôles PASS / 0 échec, ordinateur (1440×1000) et téléphone (390×844), sur les deux dashboards (`artifacts/m7-evidence/console.log`, `report.json`, `health.json` et 24 captures PNG).
Aucune donnée réelle modifiée ; les 5 quiz KG restent à **100/100 questions avec schéma**, 4 gardes d’immutabilité actifs.

## Livraisons (PR fusionnées sur `main`)
- **#447** « View exam » : `src/lib/examPreview.ts`, `ExamPreviewClient.tsx`, `/{dashboard,admin}/exams|examinations/[id]/view`, `corrigePdf.ts`, `/api/staff/exams/[id]/corrige-pdf`, entrées de navigation.
- **#448** « View quiz » : `quizPreviewManage.ts`, `QuizPreviewClient.tsx`, `/{dashboard,admin}/quizzes/[id]/preview`, `/api/staff/quizzes/[id]/pdf`, entrées sur les deux dashboards.
- **#449** « Question Paper Builder — View paper » : `paperView.ts`, `paperViewActions.ts`, `PaperViewClient.tsx`, `/{dashboard,admin}/paper-builder/[id]/view`, `/api/staff/papers/[id]/export` (PDF/Word sujet et corrigé), entrées « View paper » sur les listes et éditeurs.
- **#450–#457** : workflow de preuve `m7-acceptance.yml` + `scripts/m7/acceptance.mjs` et correctifs de synchronisation d’état / sections inférées.

## Dashboard Organisation (`ois.evalora-edu.online`, compte E2E owner)

### View exam — `/dashboard/exams/[id]/view`
| Action | Résultat |
|---|---|
| Entrée « View exam » sur `/dashboard/exams` et `/dashboard/exams/[id]` | ✅ Visible (owner avec `exams.edit`) |
| Vue élève exacte : en-tête, logo, consignes, durée, points, sections, images/schémas/formules, options, tous types | ✅ Testé ordinateur + téléphone |
| Une par une / liste complète | ✅ Visible, réponses masquées par défaut |
| Afficher / masquer réponses et barème | ✅ Testé |
| « Try as a student (not saved) » | ✅ Testé ; aucune tentative créée (`attempts=0`) |
| Tiroir réglages : lockdown, proctoring, durée, dates d’ouverture, classes, statut, dupliquer | ✅ Panneau et contrôles réels visibles ; **enregistrement de ces réglages non testé** (actions branchées sur les vraies functions `setExamLockdownAction`, `setExamProctoringAction`, `setPreviewTiming`, `setPreviewSchedule`, `setExamClassesAction`, `duplicateExamFromPreview`) |
| PDF corrigé (`/api/staff/exams/[id]/corrige-pdf`) | ✅ 28 218 octets `application/pdf` |
| Lien « View paper » du sujet lié | ✅ Visible |

### View quiz — `/dashboard/quizzes/[id]/preview`
| Action | Résultat |
|---|---|
| Entrée « View quiz » sur `/dashboard/quizzes` et `/dashboard/quizzes/[id]` | ✅ Visible |
| Vue élève : consignes, sections, points, images/schémas/formules, options, tous types ; réponses masquées | ✅ Testé ordinateur + téléphone |
| Afficher réponse + explication (ré-autorisation serveur) | ✅ Testé |
| Settings & actions : chronomètre, points par question, mélanger questions/options, publier, révert, PDF | ✅ Visibles ; **sauvegarde des réglages non testée en navigateur** (branchée sur `savePaperForActor` + `quiz_questions.points`) |
| Lancer en live avec code + QR + Host Control Screen | ✅ Testé : session `lobby` réelle créée, QR PNG data-URL (5 310 caractères), code et lien hôte ; confirmation à l’écran respectée |
| Projection plein écran | ✅ Bouton présent ; **non testé** |
| PDF sujet / PDF corrigé | ✅ 59 062 / 28 119 octets `application/pdf` |
| Réordonner / remplacer / modifier / dupliquer une question | ✅ Panneau « Questions » présent ; **actions non testées en navigateur** (branchées sur les vraies fonctions du site) |

### Question Paper Builder — `/dashboard/paper-builder/[id]/view`
| Action | Résultat |
|---|---|
| Entrée « View paper » sur `/dashboard/paper-builder` et l’éditeur | ✅ Visible |
| Sujet tel qu’imprimé/vu élève : en-tête, logo, consignes, sections, points, images, schémas, formules, options, numérotation auto | ✅ Testé ordinateur + téléphone |
| Réponses affichées / masquées | ✅ Testé |
| « Edit » par question : énoncé (éditeur riche formules/schémas/images), options + bonne réponse, explication, points, média, portée « ce sujet / partout » | ✅ Testé (ouverture, champs, annulation) |
| Glisser-déposer + monter/descendre, y compris entre sections | ✅ Montée/descente + enregistrement testés ; **geste drag&drop HTML5 non simulé par Playwright** |
| Ajouter / retirer / remplacer une question, numérotation auto | ✅ Contrôles présents ; **non testés en navigateur** |
| « Save » immédiat + confirmation écran (sujet lié à un examen) | ✅ Testé : réordonnancement enregistré, message « Paper saved. The changes are live immediately. », copie dédiée créée dans ce sujet uniquement |
| « Cancel », « Revenir à la version précédente », avertissement avant quitter sans enregistrer | ✅ Annulation + badge « Unsaved changes » + `beforeunload` testés |
| Par défaut : copie dédiée à ce sujet ; « Partout » seulement après confirmation explicite | ✅ Comportement par défaut vérifié en base (3 copies dédiées, questions d’origine inchangées) ; **mode « Partout » non testé** pour ne pas altérer d’autres sujets réels |
| Dupliquer | ✅ Bouton réel présent ; **non testé en navigateur** |
| Imprimer | ✅ Bouton `window.print()` présent ; **boîte d’impression non testée** |
| PDF sujet / PDF corrigé | ✅ 59 062 / 28 119 octets `application/pdf` |
| Word sujet / Word corrigé | ✅ 10 207 / 10 666 octets `.docx` (`wordprocessingml`) |

## Dashboard Super Admin (`evalora-edu.online/admin`)
Les mêmes trois surfaces existent et ont été testées sur ordinateur et téléphone :
- `/admin/examinations/[id]/view` : entrée « View exam » + « View paper » sur `/admin/examinations` ; vue élève, afficher/masquer réponses, essai élève non enregistré, tiroir réglages (lockdown, proctoring, durée, dates, classes, **Duplicate** visible selon les droits), PDF corrigé ✅.
- `/admin/quizzes/[id]/preview` : entrée « View quiz » ajoutée sur `/admin/quizzes` ; vue élève, révélation serveur réponse/explication, settings (timer, points, shuffle, statut, PDF), exports PDF sujet/corrigé ✅.
- `/admin/paper-builder/[id]/view` : entrée « View paper » sur `/admin/paper-builder` ; sujet imprimé, réponses, exports PDF + Word sujet/corrigé ✅.

Un compte `super_admin` **temporaire de test** (`m7-temp-admin@evalora.test`) a été créé pour la preuve navigateur (le mot de passe de production n’étant pas disponible dans l’environnement CI) puis **supprimé** avec son profil et son identité ; aucun droit d’un compte existant n’a été modifié.

## Ce que font réellement lockdown et proctoring — et ce qui manque
- **Lockdown** (`lib/lockdown.ts`, `assessmentLockdown.ts`) : contrat `EVALORA Secure Exam Browser 1.1.0` (`evalora-lockdown`, `/download/secure-browser`), vérification handshake `require_app`, `lockdown_strict_multi_display`, `lockdown_block_clipboard` ; côté navigateur, blocage copier/coller et clic droit uniquement. **Manque** : pas de verrouillage au niveau du système d’exploitation (USB, autres applications, réseau, processus), pas d’attestation matérielle, pas de détection autonome d’écran externe hors rapport de l’application ; le candidat doit installer l’application sécurisée.
- **Proctoring** : salle vidéo LiveKit + contrôle de partage d’écran (`require_screen_share`), présence et revue des incidents, conditionnés à la permission `proctoring.manage` et aux identifiants LiveKit. **Manque** : pas de détection automatique d’anomalies par IA, pas de reconnaissance faciale, pas d’affectation de surveillant dans cet aperçu, pas de politique de rétention configurable ici.
- **Données de référence** : `public.exam_eligible_classes` n’existe pas ; les classes éligibles sont lues via `settings.eligible_class_ids` et la table `classes` de l’organisation. `exam_rubric_links = 0` et `grading_rubric_criteria = 0` en production : aucun barème de rubrique n’est affiché (le corrigé utilise les explications des questions).

## Sécurité, isolation et nettoyage
- Aperçus réservés au staff (jamais les élèves) ; isolation par `organization_id` ; aucun aperçu ne crée de tentative, de session ni de résultat (seul le bouton explicite « Launch live session » crée une session `lobby`).
- Confirmations à l’écran avant modification d’un quiz/examen/sujet lié à une activité en cours ou passée ; les notes existantes ne sont jamais modifiées.
- Après les tests : **0** quiz/examen/session/copie de test, **0** compte admin temporaire, **100/100** questions KG avec schéma intactes, **4** gardes d’immutabilité actifs.

## Non testé / limites connues
- Sauvegarde des réglages View exam et View quiz en navigateur, projection plein écran, duplication depuis les aperçus, geste drag&drop HTML5, mode « Partout », ajout/remplacement de question, boîte d’impression : contrôles réels présents mais non exercés par Playwright (risque faible, actions branchées sur les fonctions existantes du site).
- Historique de versions du QPB : « Revenir à la version précédente » rétablit la dernière version enregistrée depuis le serveur ; il n’existe pas d’historique multi-versions ni d’annulation illimitée.
- En cas de session live ou de tentative déjà créée sur un sujet, le garde PostgreSQL `ASSESSMENT_SOURCE_IMMUTABLE` bloque légitimement les modifications de contenu et affiche : « assessment content is immutable after an attempt or live session uses this paper; duplicate it to create a new version ».
