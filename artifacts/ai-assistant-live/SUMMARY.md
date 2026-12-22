### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `3c5d76fdeeace8fc43a6fb6643c9ea67df053c8b` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/51175540136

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-22T21:36:41.326Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, tessalin, bravik, ulmen, marwick, kelvadore, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 7 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 24 s
  - requests: `api.arena.ai arena-auto HTTP 200 18602ms 83KB` · `api.arena.ai arena-auto HTTP 200 5621ms 1KB`
  - reply: Les trois volcans de l'île de Quorvenna sont : - le mont Tessalin (2 417 m) ; - le mont Bravik (1 908 m) ; - le mont Ulmen (1 266 m). L'île est surveillée par la volcanologue Ilse Marwick-Dobrena (depuis la station de Kelvadore).
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2063ms 150KB +image`
  - reply: **Énoncé :** « Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? » On ajoute d’abord 2 heures à 8 h 15 : on obtient 10 h 15. Puis on ajoute 40 minutes : le train arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 38 s
  - requests: `api.arena.ai arena-auto HTTP 200 3726ms 83KB` · `api.arena.ai arena-auto HTTP 200 34078ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 10 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quelle description correspond à la grivaltine ?
  - saved Q2: Quelle réponse indique, dans cet ordre, où se trouvent les forêts de cèdres d’Orsal et d’où Ilse Marwick-Dobrena surveille l’île ?
  - saved Q3: Voici le relevé des altitudes : Mont Bravik : 1 908 m Mont Ulmen : 1 266 m Mont Tessalin : 2 417 m Quel classement va du volcan le plus haut au volcan le plus …
  - saved Q4: La dernière éruption du mont Tessalin date de 1794. Un élève affirme que cette date prouve que le volcan n’est plus actif. Quelle réponse évalue correctement s…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 33 s
  - requests: `api.arena.ai arena-auto HTTP — 30001ms 82KB` · `api.arena.ai arena-auto HTTP 200 2476ms 82KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 8d36c785-2906-4f78-8395-51ebb190b8f8 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-22T21:36:41.326Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
