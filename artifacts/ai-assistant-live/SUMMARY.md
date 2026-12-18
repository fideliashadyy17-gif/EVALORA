### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `187fb85d451100cbf0d4f391494a24f4bff48a4c` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50335745869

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-18T16:18:56.656Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, orsal, tessalin, bravik, ulmen, 1794, marwick, kelvadore, 2417, 1908, 1266, quorvenna |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 7 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/3 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 10 s
  - requests: `api.arena.ai arena-auto HTTP 200 3014ms 60KB` · `api.arena.ai arena-auto HTTP 200 7048ms 1KB`
  - reply: D'après le document, les trois volcans de l'île de Quorvenna sont : * **le mont Tessalin** (2 417 m) ; * **le mont Bravik** (1 908 m) ; * **le mont Ulmen** (1 266 m). L'île est surveillée par **la volcanologue Ilse Marwick-Dobrena** (depuis la station de Kelvadore).
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2299ms 128KB +image`
  - reply: Le train de Kestrin part à 8 h 15 et le trajet dure 2 h 40. On ajoute d’abord 2 heures : 8 h 15 → 10 h 15. Puis on ajoute 40 minutes : 10 h 15 → 10 h 55. Le train arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 137 s
  - requests: `api.arena.ai arena-auto HTTP 200 1919ms 60KB` · `api.arena.ai arena-auto HTTP — 90002ms 6KB [authoring]` · `api.arena.ai arena-auto HTTP 200 44535ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 12 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quelle description correspond à la grivaltine ?
  - saved Q2: Quel volcan a connu sa dernière éruption en 1794, et sur quel volcan trouve-t-on des forêts de cèdres d'Orsal ? Les deux noms doivent être donnés dans cet ordr…
  - saved Q3: Un carnet de surveillance comporte deux rubriques : « Lieu d’où Ilse Marwick-Dobrena surveille l’île » et « Un volcan actif peut-il rester endormi pendant des …
  - saved Q4: Pour construire un profil des sommets de Quorvenna, il faut placer les trois volcans du plus haut au plus bas et associer à chacun son altitude exacte. Quelle …
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 4245ms 60KB`
  - reply: Validated "Examen Quorvenna": 23 error(s), 0 warning(s). "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 31de0a73-083b-4fc3-94e0-cc5deb35984e — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-18T16:18:56.656Z
- executions: create_examination:succeeded, validate_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
