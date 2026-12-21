### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `7f8ee76b4a8ffeb9075736f445abc79ef60592ce` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50837400759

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T15:47:53.887Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, marwick, kelvadore, orsal, 2417, 1908, 1266, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 8 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 5 s
  - requests: `api.arena.ai arena-auto HTTP 200 1882ms 76KB` · `api.arena.ai arena-auto HTTP 200 2766ms 1KB`
  - reply: Les trois volcans de l’île de Quorvenna sont, du plus haut au plus bas : - **Mont Tessalin** : 2 417 m - **Mont Bravik** : 1 908 m - **Mont Ulmen** : 1 266 m La volcanologue **Ilse Marwick-Dobrena** surveille l’île depuis la station de Kelvadore.
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 3348ms 143KB +image`
  - reply: ## Problème du jour Voici ce qui est écrit sur la photo : > Le train de Kestrin part à **8 h 15**. Le trajet dure **2 h 40**. À quelle heure arrive-t-il ? ## Résolution On ajoute la durée du trajet à l'heure de départ : - **Heures :** 8 h + 2 h = 10 h - **Minutes :** 15 min + 40 min = 55 min Comme 55 min est inférieur à 60 min, il n'y a pas de retenue. $8\text{ h }15 + 2\text{ h }40 = 10\text{ h }55$ **Réponse :** l…
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 39 s
  - requests: `api.arena.ai arena-auto HTTP 200 3456ms 76KB` · `api.arena.ai arena-auto HTTP 200 35308ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 10 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: De quelle couleur est la grivaltine, la roche typique de l’île de Quorvenna ?
  - saved Q2: Quel relevé indique à la fois le bon lieu de surveillance d’Ilse Marwick-Dobrena et le bon emplacement des forêts de cèdres d’Orsal ?
  - saved Q3: Document 1 — Altitudes des volcans de l’île de Quorvenna • mont Ulmen : 1 266 m • mont Tessalin : 2 417 m • mont Bravik : 1 908 m Quel classement présente les …
  - saved Q4: Document 2 — La dernière éruption du mont Tessalin date de 1794. La fiche rappelle qu’un volcan actif peut rester endormi pendant des siècles. Quel raisonnemen…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 66 s
  - requests: `api.arena.ai arena-auto HTTP — 30001ms 75KB` · `api.arena.ai arena-auto HTTP — 30000ms 75KB` · `api.arena.ai arena-auto HTTP 200 4813ms 75KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** b3217d72-571c-4630-962e-fd5fdd017b92 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T15:47:53.887Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
