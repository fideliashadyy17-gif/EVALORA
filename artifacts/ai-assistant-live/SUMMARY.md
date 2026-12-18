### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `c0a1e99dde6de15644b691e70315b206be697870` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50305639978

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-18T13:33:55.932Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, 1794, 2417, bravik, ulmen, 1908, 1266, quorvenna, grivaltine, orsal, marwick, kelvadore |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 11 s
  - requests: `api.arena.ai arena-auto HTTP 200 2717ms 60KB` · `api.arena.ai arena-auto HTTP 200 8339ms 1KB`
  - reply: Les trois volcans de l'île de Quorvenna et leurs altitudes sont : * **Le mont Tessalin** : 2 417 m * **Le mont Bravik** : 1 908 m * **Le mont Ulmen** : 1 266 m L'île est surveillée par la volcanologue **Ilse Marwick-Dobrena** (depuis la station de Kelvadore).
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 18 s
  - requests: `api.arena.ai arena-auto HTTP 200 18005ms 128KB +image`
  - reply: ## Problème lu sur la photo **Problème du jour** Le train de Kestrin part à 8 h 15. Le trajet dure 2 h 40. À quelle heure arrive-t-il ? ## Résolution - Heures : $8 + 2 = 10$ h - Minutes : $15 + 40 = 55$ min Le train de Kestrin arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 26 s
  - requests: `api.arena.ai arena-auto HTTP 200 2000ms 60KB` · `api.arena.ai arena-auto HTTP 200 23541ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 10 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: Quelle proposition est exactement conforme à la fiche de cours au sujet du mont Tessalin ?
  - saved Q2: Classe les trois volcans de l'île de Quorvenna du plus haut au plus bas.
  - saved Q3: Parmi les associations suivantes, laquelle est correcte d'après la fiche de cours ?
  - saved Q4: Quelle proposition réunit deux informations exactes de la fiche de cours ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 2 s
  - requests: `api.arena.ai arena-auto HTTP 200 2093ms 60KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 1bba568c-3a86-4be1-afe3-b5a626a706a9 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-18T13:33:55.932Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
