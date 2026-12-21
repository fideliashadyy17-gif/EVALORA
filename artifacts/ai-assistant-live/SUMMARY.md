### Assistant UI live demo — ✅ all checks passed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `afe75de06a3c398bf496f9f5f85e620420476591` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/50766146174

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
| ✓ | database: the approval is approved and consumed by that publish execution | status=approved consumed_at=2026-12-21T09:07:45.101Z |
| ✓ | database: the saved questions use the PDF's facts | 4/4 question(s) grounded; facts: grivaltine, quorvenna, tessalin, bravik, ulmen, 2417, 1908, 1266, marwick, kelvadore, 1794 |
| ✓ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✓ | the PDF, photo and examination turns were each answered by the Arena model | model/1 call(s) · model/1 call(s) · model/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · model · 4 s
  - requests: `api.arena.ai arena-auto HTTP 200 3726ms 69KB`
  - reply: ## Les volcans de l'île de Quorvenna D'après la fiche de cours de Géographie (6e), l'île compte **trois volcans** : \| Volcan \| Altitude \| \|---\|---\| \| **Mont Tessalin** \| 2 417 m \| \| **Mont Bravik** \| 1 908 m \| \| **Mont Ulmen** \| 1 266 m \| Le mont Tessalin est donc le plus haut, et c'est aussi celui dont la dernière éruption est mentionnée (1794). ## Qui surveille l'île ? C'est la volcanologue **Ilse Marwick-Dobrena*…
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · model · 17 s
  - requests: `api.arena.ai arena-auto HTTP 200 17026ms 137KB +image`
  - reply: ## Énoncé lu sur la photo **Problème du jour** - Le train de Kestrin part à **8 h 15**. - Le trajet dure **2 h 40**. - À quelle heure arrive-t-il ? ## Résolution On additionne les heures et les minutes séparément : - **Heures :** $8 + 2 = 10\text{ h}$ - **Minutes :** $15 + 40 = 55\text{ min}$ **Réponse :** Le train de Kestrin arrive à **10 h 55**.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · model · 27 s
  - requests: `api.arena.ai arena-auto HTTP 200 3021ms 69KB` · `api.arena.ai arena-auto HTTP 200 23566ms 6KB [authoring]`
  - reply: Created draft examination "Examen Quorvenna" — 4 questions, 10 marks, 2 section(s), written from fiche-volcans-quorvenna.pdf. It is a DRAFT: nothing is published and no candidate is assigned.
  - saved Q1: La roche typique de l'île de Quorvenna s'appelle la grivaltine. C'est une lave refroidie. De quelle couleur est-elle ?
  - saved Q2: L'île de Quorvenna compte trois volcans : le mont Tessalin (2 417 m), le mont Bravik (1 908 m) et le mont Ulmen (1 266 m). Quel classement range ces volcans du…
  - saved Q3: Le mont Tessalin mesure 2 417 m et le mont Ulmen mesure 1 266 m. Quelle est la différence d'altitude entre le volcan le plus haut et le volcan le plus bas de l…
  - saved Q4: La dernière éruption du mont Tessalin date de 1794. D'après la fiche de cours, quelle conclusion peut-on tirer au sujet de ce volcan ?
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · model · 33 s
  - requests: `api.arena.ai arena-auto HTTP — 30001ms 68KB` · `api.arena.ai arena-auto HTTP 200 2014ms 68KB`
  - reply: Found 1 examination(s). "Publish an examination" changes published or graded data, so it needs a human approval. The request is in the approval queue; nothing has been changed. Nothing was changed: the operation is waiting for a human approval.
- **approval** 73a7d51e-cbd0-4105-841e-f1e107fde4d7 — {"ok":true}
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: none (held step resumed exactly as approved)
  - reply: "Examen Quorvenna" is now open. Candidates reach it through its access link.

#### Database after the demo (read independently)

- exams: Examen Quorvenna → **open**
- approvals: publish_examination approved, consumed_at 2026-12-21T09:07:45.101Z
- executions: create_examination:succeeded, list_examinations:succeeded, publish_examination:awaiting_approval, publish_examination:succeeded

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `08-org-approved-and-executed.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
