### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `9a6067eae10e1f1ba07382e907f3f17ec21451b9` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50346221597

| | Check | Detail |
|---|---|---|
| ✓ | the live workspace opens empty (no seeded thread) |  |
| ✓ | the question and its PDF card are in the conversation |  |
| ✓ | the reply names the file's facts (Tessalin, 2 417, Marwick) |  |
| ✓ | after a reload the conversation is restored |  |
| ✓ | after a reload the PDF card is restored |  |
| ✓ | after a reload the answer is restored |  |
| ✓ | the photo card is in the conversation |  |
| ✓ | the reply reads the photo (Kestrin) and solves it (10 h 55) |  |
| ✓ | a new conversation starts empty (the earlier one is kept in history) |  |
| ✓ | the examination was created as a draft |  |
| ✓ | the examiner was given the PDF only |  |
| ✓ | publishing asks for a human approval (nothing changed yet) |  |
| ✓ | after approval the examination is open |  |
| ✓ | database: « Examen Quorvenna » exists | status=open |
| ✓ | database: the examination is open |  |
| ✓ | database: exactly one publish executed | succeeded publish executions: 1 |
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-18T17:11:36.477Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, ulmen, 2417, 1908, 1266, quorvenna, orsal, 1794, grivaltine, marwick, kelvadore |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 5 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 5 s
  - requests: `api.arena.ai arena-auto HTTP 200 4972ms 60KB`
  - reply: ## Les volcans de l'île de Quorvenna D'après la fiche de cours de géographie (6e), l'île compte **trois volcans** : \| Volcan \| Altitude \| \|---\|---\| \| **Mont Tessalin** \| 2 417 m \| \| **Mont Bravik** \| 1 908 m \| \| **Mont Ulmen** \| 1 266 m \| Ils sont déjà classés du plus haut au plus bas, ce qui répond aussi à l'exercice 1 de la fiche. ## Qui surveille l'île ? C'est la **volcanologue Ilse Marwick-Dobrena**. Elle survei…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 2559ms 129KB +image`
  - reply: ## Le problème de la photo > **Problème du jour** > Le train de Kestrin part à 8 h 15. > Le trajet dure 2 h 40. > À quelle heure arrive-t-il ? ## Résolution On ajoute la durée du trajet à l'heure de départ, en séparant les heures et les minutes : - Heures : $8\text{ h} + 2\text{ h} = 10\text{ h}$ - Minutes : $15\text{ min} + 40\text{ min} = 55\text{ min}$ Le total ne dépasse pas 60 minutes, il n'y a donc rien à repo…
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 17 s
  - requests: `api.arena.ai arena-auto HTTP 200 3056ms 60KB` · `api.arena.ai arena-auto HTTP 200 13502ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 20 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: À partir du document, classe les trois volcans de l'île de Quorvenna du plus haut au plus bas. Quelle proposition présente le classement correct ?
  - saved Q2: Une élève affirme : « Le mont Tessalin ne peut plus entrer en éruption, car sa dernière éruption date de 1794. » Quelle information du document permet de contr…
  - saved Q3: À l'aide des altitudes données dans le document, calcule la différence d'altitude entre le mont Tessalin et le mont Ulmen. Quelle proposition donne le résultat…
  - saved Q4: Quelle proposition associe correctement chaque élément du document à l'information qui lui correspond ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 3894ms 60KB`
  - reply: Validated "Examen Quorvenna": 23 error(s), 0 warning(s). "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 5d77a75a-a57f-4ca8-be97-ad06a2e7df03 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-18T17:11:36.477Z
- executions: create_examination:succeeded, validate_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
