### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `891e46de8e73c19cd83b972020e282e405ffb612` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50787688436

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T11:13:48.035Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, 2417, 1908, 1266, marwick, kelvadore, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 9 s
  - requests: `api.arena.ai arena-auto HTTP 200 1853ms 73KB` · `api.arena.ai arena-auto HTTP 200 7453ms 1KB`
  - reply: Les trois volcans de l'île de Quorvenna sont : - **le mont Tessalin** (2 417 m) ; - **le mont Bravik** (1 908 m) ; - **le mont Ulmen** (1 266 m). L'île est surveillée par la volcanologue **Ilse Marwick-Dobrena** (depuis la station de Kelvadore).
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 12 s
  - requests: `api.arena.ai arena-auto HTTP 200 12218ms 140KB +image`
  - reply: ## Problème du jour > Le train de Kestrin part à 8 h 15. > Le trajet dure 2 h 40. > À quelle heure arrive-t-il ? ## Résolution - Heures : $8 + 2 = 10$ h - Minutes : $15 + 40 = 55$ min Le train arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 23 s
  - requests: `api.arena.ai arena-auto HTTP 200 5386ms 73KB` · `api.arena.ai arena-auto HTTP 200 17350ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 20 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: D'après la fiche, quelle est la couleur de la grivaltine, la roche typique de l'île de Quorvenna ?
  - saved Q2: Classe les trois volcans de l'île de Quorvenna du plus haut au plus bas. Quelle proposition est correcte ?
  - saved Q3: D'après les altitudes de la fiche, quel est l'écart d'altitude entre le mont Tessalin et le mont Bravik ?
  - saved Q4: La dernière éruption du mont Tessalin date de 1794. D'après la fiche, quelle conclusion est correcte ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 1836ms 72KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** e82eea0d-f652-47c8-b4d6-c1b77a28396d — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T11:13:48.035Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
