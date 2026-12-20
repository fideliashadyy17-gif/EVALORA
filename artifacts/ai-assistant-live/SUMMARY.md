### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `ae64a493bccb2514fbfc0b0bf78752c020a3c315` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50692744156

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-20T23:09:47.891Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, marwick, kelvadore, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 2337ms 67KB` · `api.arena.ai arena-auto HTTP 200 1904ms 1KB`
  - reply: Les trois volcans de Quorvenna, du plus haut au plus bas, sont : - Le mont Tessalin : 2 417 m - Le mont Bravik : 1 908 m - Le mont Ulmen : 1 266 m La volcanologue Ilse Marwick-Dobrena surveille l’île depuis la station de Kelvadore.
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2049ms 135KB +image`
  - reply: Le train de Kestrin part à 8 h 15 et le trajet dure 2 h 40. À quelle heure arrive-t-il ? On ajoute d’abord 2 heures à 8 h 15 : il est 10 h 15. Puis on ajoute 40 minutes : le train arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 24 s
  - requests: `api.arena.ai arena-auto HTTP 200 2649ms 67KB` · `api.arena.ai arena-auto HTTP 200 21645ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quel énoncé décrit correctement la grivaltine, la roche typique de l’île de Quorvenna ?
  - saved Q2: Quel relevé associe correctement le lieu où travaille Ilse Marwick-Dobrena et le volcan dont les pentes sont couvertes de forêts de cèdres d’Orsal ?
  - saved Q3: Document 1 — Altitudes des trois volcans : • Mont Bravik : 1 908 m • Mont Ulmen : 1 266 m • Mont Tessalin : 2 417 m D’après ce relevé, dans quel ordre les troi…
  - saved Q4: Document 2 — La dernière éruption du mont Tessalin date de 1794. Un volcan actif peut rester endormi pendant des siècles. Quelle conclusion tient compte des de…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 1649ms 67KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** bbd0f920-9ed8-4dd2-b921-14aae05eec41 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-20T23:09:47.891Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
