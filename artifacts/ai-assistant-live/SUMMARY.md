### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `2aa8b19ed39eb7f2c6a1a6f79ec0eb890bfc0642` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50811082312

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T13:29:51.950Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, ulmen, 2417, 1908, 1266, quorvenna, grivaltine, orsal, 1794, marwick, kelvadore |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 5 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 5 s
  - requests: `api.arena.ai arena-auto HTTP 200 4773ms 73KB`
  - reply: ## Analyse de la fiche « Les volcans de l'île de Quorvenna » (Géographie, 6e) **Les trois volcans de l'île, du plus haut au plus bas :** \| Volcan \| Altitude \| \|---\|---\| \| Mont Tessalin \| 2 417 m \| \| Mont Bravik \| 1 908 m \| \| Mont Ulmen \| 1 266 m \| **Qui surveille l'île ?** C'est la volcanologue **Ilse Marwick-Dobrena**. Elle travaille depuis la **station de Kelvadore**. **Autres informations de la fiche :** - La der…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 3663ms 142KB +image`
  - reply: ## Problème du jour Voici l'énoncé lu sur la photo : > Le train de Kestrin part à **8 h 15**. Le trajet dure **2 h 40**. À quelle heure arrive-t-il ? ## Résolution On ajoute la durée du trajet à l'heure de départ, en deux étapes : - On ajoute d'abord les heures : 8 h 15 + 2 h = **10 h 15** - On ajoute ensuite les minutes : 10 h 15 + 40 min = **10 h 55** Vérification sur les minutes : 15 + 40 = 55. C'est moins de 60,…
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 22 s
  - requests: `api.arena.ai arena-auto HTTP 200 2999ms 73KB` · `api.arena.ai arena-auto HTTP 200 19208ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 10 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: La fiche donne l'altitude des trois volcans de l'île de Quorvenna. Quel classement va du volcan le plus haut au volcan le plus bas ?
  - saved Q2: Le mont Tessalin n'a pas connu d'éruption depuis 1794, mais il reste un volcan actif. Quelle phrase de la fiche permet de l'expliquer ?
  - saved Q3: D'après la fiche, qui surveille l'île de Quorvenna et depuis quelle station ?
  - saved Q4: Un élève résume la fiche de cours. Quelle combinaison de deux informations est entièrement exacte ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 2609ms 72KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 141891d4-06f4-43df-853e-ec84c58dd7b3 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T13:29:51.950Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
