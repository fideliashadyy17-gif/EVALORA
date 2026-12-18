### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `6ba7293259e1753d408ada139e4fca949befd1d8` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50304937104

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-18T13:30:06.643Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: tessalin, bravik, ulmen, 2417, 1908, 1266, quorvenna, grivaltine, marwick, kelvadore, orsal, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 7 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/2 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 18 s
  - requests: `api.arena.ai arena-auto HTTP 200 16526ms 60KB` · `api.arena.ai arena-auto HTTP 200 991ms 1KB`
  - reply: D'après la fiche : **Les trois volcans de l'île de Quorvenna :** - Mont Tessalin : 2 417 m (dernière éruption en 1794) - Mont Bravik : 1 908 m (pentes couvertes de forêts de cèdres d'Orsal) - Mont Ulmen : 1 266 m Classement du plus haut au plus bas : Tessalin, Bravik, Ulmen. **Qui surveille l'île :** la volcanologue Ilse Marwick-Dobrena, depuis la station de Kelvadore. Autre élément du document : la roche typique de…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 1 s
  - requests: `api.arena.ai arena-auto HTTP 200 1353ms 128KB +image`
  - reply: **Problème lu sur la photo :** > **Problème du jour** > Le train de Kestrin part à 8 h 15. > Le trajet dure 2 h 40. > À quelle heure arrive-t-il ? **Résolution :** - On ajoute d'abord les heures : 8 h + 2 h = 10 h - On ajoute ensuite les minutes : 15 min + 40 min = 55 min **Le train arrive à 10 h 55.** (Vérification : de 8 h 15 à 10 h 15 il y a 2 h, puis 40 min de plus mènent bien à 10 h 55.)
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 28 s
  - requests: `api.arena.ai arena-auto HTTP 200 3426ms 60KB` · `api.arena.ai arena-auto HTTP 200 24444ms 5KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 20 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: L'île de Quorvenna compte trois volcans : le mont Tessalin (2 417 m), le mont Bravik (1 908 m) et le mont Ulmen (1 266 m). Classe ces trois volcans du plus hau…
  - saved Q2: Le mont Tessalin culmine à 2 417 m et le mont Ulmen à 1 266 m. Quel est l'écart d'altitude entre ces deux volcans de Quorvenna ?
  - saved Q3: D'après la fiche de cours sur l'île de Quorvenna, laquelle de ces quatre affirmations est exacte ?
  - saved Q4: La dernière éruption du mont Tessalin date de 1794. Un élève écrit : « Le mont Tessalin n'a plus fait éruption depuis 1794, donc ce n'est plus un volcan actif.…
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 33 s
  - requests: `api.arena.ai arena-auto HTTP — 30002ms 60KB` · `api.arena.ai arena-auto HTTP 200 2753ms 60KB`
  - reply: "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 90ea100e-ffcf-4c3f-9f5f-8a3fc489f47b — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-18T13:30:06.643Z
- executions: create_examination:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
