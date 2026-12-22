### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `7ec02b5808a8121fec3e06aaa6df39322babdc40` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/51161585405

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-22T20:29:25.243Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, marwick, kelvadore, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 22 s
  - requests: `api.arena.ai arena-auto HTTP 200 21262ms 83KB` · `api.arena.ai arena-auto HTTP 200 1007ms 1KB`
  - reply: Les trois volcans de l'île de Quorvenna sont : - le mont Tessalin : 2 417 m - le mont Bravik : 1 908 m - le mont Ulmen : 1 266 m L'île est surveillée par la volcanologue **Ilse Marwick-Dobrena**, depuis la **station de Kelvadore**.
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 1739ms 150KB +image`
  - reply: ## Problème lu sur la photo > **Problème du jour** > Le train de Kestrin part à 8 h 15. > Le trajet dure 2 h 40. > À quelle heure arrive-t-il ? ## Résolution On ajoute la durée du trajet à l'heure de départ, en séparant les heures et les minutes : - $8\ \text{h}\ 15 + 2\ \text{h} = 10\ \text{h}\ 15$ - $10\ \text{h}\ 15 + 40\ \text{min} = 10\ \text{h}\ 55$ **Le train de Kestrin arrive à 10 h 55.**
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 29 s
  - requests: `api.arena.ai arena-auto HTTP 200 3291ms 83KB` · `api.arena.ai arena-auto HTTP 200 25213ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: De quelle couleur est la grivaltine, la roche typique de l’île de Quorvenna ?
  - saved Q2: Quel choix indique à la fois le lieu depuis lequel Ilse Marwick-Dobrena surveille l’île et le volcan dont les pentes sont couvertes de forêts de cèdres d’Orsal…
  - saved Q3: Relève les altitudes dans le tableau, puis choisis le classement des volcans du plus haut au plus bas. Volcan \| Altitude (m) mont Bravik \| 1 908 mont Ulmen \| 1…
  - saved Q4: En t’appuyant sur la date de la dernière éruption du mont Tessalin et sur ce que la fiche dit des volcans actifs, choisis le seul raisonnement valable.
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 3293ms 82KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 20ad5acb-b5da-420e-b109-a51e33324392 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-22T20:29:25.243Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
