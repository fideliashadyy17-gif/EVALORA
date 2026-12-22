### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `804ef9bd5ad523409fcafd73535dd04a6264882e` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/51016700058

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-22T09:02:32.708Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, tessalin, bravik, ulmen, marwick, kelvadore, quorvenna, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 22 s
  - requests: `api.arena.ai arena-auto HTTP 200 20191ms 83KB` · `api.arena.ai arena-auto HTTP 200 2187ms 1KB`
  - reply: Les trois volcans de l’île de Quorvenna, du plus haut au plus bas, sont : - Le mont Tessalin : 2 417 m - Le mont Bravik : 1 908 m - Le mont Ulmen : 1 266 m La volcanologue Ilse Marwick-Dobrena surveille l’île depuis la station de Kelvadore.
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 19 s
  - requests: `api.arena.ai arena-auto HTTP 200 18980ms 150KB +image`
  - reply: **Énoncé lu sur la photo :** **Problème du jour** Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? **Résolution :** - Heures : $8 + 2 = 10$ h - Minutes : $15 + 40 = 55$ min Le train de Kestrin arrive donc à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 41 s
  - requests: `api.arena.ai arena-auto HTTP 200 2573ms 83KB` · `api.arena.ai arena-auto HTTP 200 38712ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quelle description correspond à la grivaltine ?
  - saved Q2: Depuis quel lieu la volcanologue Ilse Marwick-Dobrena surveille-t-elle l'île de Quorvenna ?
  - saved Q3: Voici les altitudes des trois volcans de Quorvenna : • mont Ulmen : 1 266 m • mont Tessalin : 2 417 m • mont Bravik : 1 908 m Quelle proposition classe les vol…
  - saved Q4: Un élève lit que le mont Tessalin est entré en éruption en 1794. Quelle proposition reprend correctement l'information sur cette date et tient compte de ce que…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 1 s
  - requests: `api.arena.ai arena-auto HTTP 200 1144ms 82KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 7e675ad1-ef28-4ee4-94f0-3b7028ff4d4a — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-22T09:02:32.708Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
