### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `830193b4ddba007f1b8d3176a183dfbce714a680` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/51053508010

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-22T12:11:07.870Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, ulmen, 2417, 1908, 1266, quorvenna, grivaltine, orsal, 1794, marwick, kelvadore |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 4266ms 83KB`
  - reply: ## Les volcans de l'île de Quorvenna D'après la fiche de cours (Géographie, 6e), l'île compte **trois volcans** : \| Volcan \| Altitude \| \|---\|---\| \| **Mont Tessalin** \| 2 417 m \| \| **Mont Bravik** \| 1 908 m \| \| **Mont Ulmen** \| 1 266 m \| Ils sont déjà classés du plus haut au plus bas, ce qui répond aussi à l'exercice 1 de la fiche. ## Qui surveille l'île ? C'est la **volcanologue Ilse Marwick-Dobrena**, depuis la **s…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2132ms 151KB +image`
  - reply: **Énoncé :** « Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? » On ajoute d’abord 2 heures : 8 h 15 → 10 h 15. Puis on ajoute 40 minutes : 10 h 15 → 10 h 55. **Le train arrive à 10 h 55.**
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 35 s
  - requests: `api.arena.ai arena-auto HTTP 200 3184ms 83KB` · `api.arena.ai arena-auto HTTP 200 31939ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: D'après la fiche sur les volcans de l'île de Quorvenna, classe les trois volcans de l'île du plus haut au plus bas.
  - saved Q2: D'après la fiche, quel est l'écart d'altitude entre le volcan le plus haut et le volcan le plus bas de l'île de Quorvenna ?
  - saved Q3: Parmi les affirmations suivantes, laquelle est exacte d'après la fiche ?
  - saved Q4: La volcanologue Ilse Marwick-Dobrena surveille l'île de Quorvenna depuis la station de Kelvadore. Pourquoi cette surveillance reste-t-elle nécessaire alors que…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 32 s
  - requests: `api.arena.ai arena-auto HTTP — 29999ms 82KB` · `api.arena.ai arena-auto HTTP 200 1779ms 82KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 0b8a7aeb-1df1-4583-b643-623bf30f6e3a — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-22T12:11:07.870Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
