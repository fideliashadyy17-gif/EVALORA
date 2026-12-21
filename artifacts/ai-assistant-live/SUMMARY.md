### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `c8ddcfc9f1b58fd8bfe4f4891b142484c79b22b2` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50779119097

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T10:24:34.636Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, marwick, kelvadore, orsal, quorvenna, ulmen, grivaltine, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/3 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 4189ms 72KB`
  - reply: ## Les volcans de l'île de Quorvenna D'après la fiche de cours (Géographie, 6e), l'île compte **trois volcans** : \| Volcan \| Altitude \| \|---\|---\| \| **Mont Tessalin** \| 2 417 m \| \| **Mont Bravik** \| 1 908 m \| \| **Mont Ulmen** \| 1 266 m \| Ils sont déjà présentés du plus haut au plus bas, ce qui répond aussi à l'exercice 1. ## Surveillance de l'île C'est la volcanologue **Ilse Marwick-Dobrena** qui surveille l'île, dep…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 21 s
  - requests: `api.arena.ai arena-auto HTTP 200 20662ms 140KB +image`
  - reply: ## Énoncé lu sur la photo **Problème du jour** Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? ## Résolution - **Heures :** $8 + 2 = 10$ h - **Minutes :** $15 + 40 = 55$ min Le train de Kestrin arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 126 s
  - requests: `api.arena.ai arena-auto HTTP 200 2007ms 72KB` · `api.arena.ai arena-auto HTTP — 90001ms 6KB [authoring]` · `api.arena.ai arena-auto HTTP 200 33376ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: La volcanologue Ilse Marwick-Dobrena surveille l'île de Quorvenna. Depuis quelle station travaille-t-elle ?
  - saved Q2: Lis attentivement les quatre affirmations ci-dessous. Laquelle est entièrement exacte d'après la fiche de cours ?
  - saved Q3: Voici les altitudes des trois volcans de l'île de Quorvenna, données par la fiche : mont Tessalin 2 417 m ; mont Bravik 1 908 m ; mont Ulmen 1 266 m. Quel clas…
  - saved Q4: D'après la fiche, la dernière éruption du mont Tessalin date de 1794. Un élève en conclut : « Le mont Tessalin n'est plus entré en éruption depuis longtemps, d…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 1814ms 71KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 30bea4b4-c01f-4b38-9e68-0bcff603b24a — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T10:24:34.636Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
