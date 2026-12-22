### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `f9408d3d2de6fe6e164adc0401624f78fa28656c` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50948871255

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-22T01:57:38.709Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, marwick, kelvadore, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 7 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2352ms 83KB`
  - reply: ## Les volcans de l'île de Quorvenna D'après la fiche de cours de Géographie (6e), l'île compte **trois volcans** : \| Volcan \| Altitude \| \|---\|---\| \| Mont Tessalin \| 2 417 m \| \| Mont Bravik \| 1 908 m \| \| Mont Ulmen \| 1 266 m \| **Classement du plus haut au plus bas** (exercice 1) : Tessalin > Bravik > Ulmen. ## Qui surveille l'île ? La volcanologue **Ilse Marwick-Dobrena** surveille l'île depuis la **station de Kelva…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 3684ms 151KB +image`
  - reply: ## Problème du jour La photo indique : > Le train de Kestrin part à **8 h 15**. Le trajet dure **2 h 40**. À quelle heure arrive-t-il ? ## Résolution On ajoute la durée du trajet à l'heure de départ, en traitant séparément les heures et les minutes : - **Heures** : $8 \text{ h} + 2 \text{ h} = 10 \text{ h}$ - **Minutes** : $15 \text{ min} + 40 \text{ min} = 55 \text{ min}$ Comme $55 < 60$, il n'y a pas de retenue su…
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 27 s
  - requests: `api.arena.ai arena-auto HTTP 200 3994ms 83KB` · `api.arena.ai arena-auto HTTP 200 22673ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 9 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quelle description correspond à la grivaltine, la roche typique de l'île de Quorvenna ?
  - saved Q2: Quel relevé associe correctement la volcanologue à sa station de surveillance et les forêts de cèdres d'Orsal au volcan dont elles couvrent les pentes ?
  - saved Q3: Les trois altitudes relevées à Quorvenna sont 1 266 m, 2 417 m et 1 908 m. Quelle liste associe chaque volcan à son altitude et les classe du plus haut au plus…
  - saved Q4: Quel bilan donne la bonne année pour la dernière éruption du mont Tessalin et explique correctement ce qu'une longue période sans éruption permet de conclure ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 64 s
  - requests: `api.arena.ai arena-auto HTTP — 30002ms 82KB` · `api.arena.ai arena-auto HTTP — 30000ms 82KB` · `api.arena.ai arena-auto HTTP 200 2593ms 82KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** ae6ec9ef-33a6-4793-b88d-a76c9d2ebb4c — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-22T01:57:38.709Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
