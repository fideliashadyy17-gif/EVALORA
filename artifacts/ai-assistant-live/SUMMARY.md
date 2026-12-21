### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `c17637f1921a23275e8254c3f026d3529cc2a757` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50865021259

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T18:07:25.933Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, ulmen, 1794, 2417, 1908, 1266, quorvenna, grivaltine, marwick, kelvadore, orsal |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 5 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 2490ms 76KB`
  - reply: ## Les trois volcans de l'île de Quorvenna \| Volcan \| Altitude \| \|---\|---\| \| Mont Tessalin \| 2 417 m \| \| Mont Bravik \| 1 908 m \| \| Mont Ulmen \| 1 266 m \| Du plus haut au plus bas : **Tessalin, Bravik, Ulmen** — c'est la réponse à l'exercice 1 de la fiche. ## Qui surveille l'île L'île est surveillée par la volcanologue **Ilse Marwick-Dobrena**, depuis la **station de Kelvadore** (réponse à l'exercice 3). ## Autres él…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2318ms 144KB +image`
  - reply: **Énoncé :** Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? **Calcul :** 8 h 15 + 2 h = 10 h 15. Puis 10 h 15 + 40 min = 10 h 55. Le train arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 27 s
  - requests: `api.arena.ai arena-auto HTTP 200 3085ms 76KB` · `api.arena.ai arena-auto HTTP 200 24231ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 20 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: D'après la fiche de cours, quelle est l'altitude du mont Tessalin ?
  - saved Q2: Quelle proposition classe correctement les trois volcans de Quorvenna du plus haut au plus bas ?
  - saved Q3: La volcanologue Ilse Marwick-Dobrena surveille l'île de Quorvenna. Quelle proposition est entièrement exacte d'après la fiche de cours ?
  - saved Q4: La dernière éruption du mont Tessalin date de 1794. Un élève écrit : « Le mont Tessalin n'a plus eu d'éruption depuis plus de deux siècles : il est donc défini…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2293ms 75KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** f70cea23-eebd-4967-9fd7-7187b3f4aa2e — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T18:07:25.933Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
