### Assistant UI live demo — ❌ failed

**Evidence type:** genuine Arena AI + the production pipeline (decoder, planner, engine, handlers, provider manager) on an ephemeral PGlite database built from the real migrations; the SHIPPING assistant UI in a real browser via the gated dev harness. **Not Preview, not Production.**

Commit `7a97f7706397d68b6f079803fabc1a36a48a4792` · run https://github.com/fideliashadyy17-gif/EVALORA/actions/runs/51725833469

| | Check | Detail |
|---|---|---|
| ✓ | the live workspace opens empty (no seeded thread) |  |
| ✓ | the question and its PDF card are in the conversation |  |
| ✗ | the reply names the file's facts (Tessalin, 2 417, Marwick) |  |
| ✓ | after a reload the conversation is restored |  |
| ✓ | after a reload the PDF card is restored |  |
| ✓ | after a reload the answer is restored |  |
| ✓ | the photo card is in the conversation |  |
| ✗ | the reply reads the photo (Kestrin) and solves it (10 h 55) |  |
| ✓ | a new conversation starts empty (the earlier one is kept in history) |  |
| ✓ | the examination was created as a draft |  |
| ✓ | the examiner was given the PDF only |  |
| ✗ | publishing asks for a human approval (nothing changed yet) |  |
| ✗ | database: « Examen Quorvenna » exists |  |
| ✗ | database: the examination is open |  |
| ✗ | database: exactly one publish executed | succeeded publish executions: 0 |
| ✗ | database: the approval is approved and consumed by that publish execution | no publish approval |
| ✗ | database: the saved questions use the PDF's facts | 0/0 question(s) grounded; facts: none |
| ✗ | the questions were written by the examiner model ([authoring] call) |  |
| ✓ | every outbound request went to api.arena.ai | 6 request(s) |
| ✗ | the PDF, photo and examination turns were each answered by the Arena model | rules/2 call(s) · rules/1 call(s) · rules/2 call(s) |

#### Turns (as the turn server recorded them)

- **Analyse ce document : quels sont les trois volcans de l'île, avec leur altitude, et qui surveille l'île ?** — preview, files: fiche-volcans-quorvenna.pdf · rules · 3 s
  - requests: `api.arena.ai arena-auto HTTP 200 2446ms 83KB` · `api.arena.ai arena-auto HTTP 402 98ms 1KB`
  - reply: I could not read your file(s) with the AI model just now (Arena AI refused the request (HTTP 402): {"error":{"billing_url":"https://platform.arena.ai/dashboard/billing","code":"insufficient_credits_for_request","message":"Your eligible USD balance cannot cover this request. Add funds: https://platf). They are still attached: send your message again in a moment.
- **Lis le problème écrit sur cette photo et résous-le.** — preview, files: photo-probleme-kestrin.png · rules · 0 s
  - requests: `api.arena.ai arena-auto HTTP 402 312ms 150KB +image`
  - reply: I could not read your file(s) with the AI model just now (Arena AI refused the request (HTTP 402): {"error":{"billing_url":"https://platform.arena.ai/dashboard/billing","code":"insufficient_credits_for_request","message":"Your eligible USD balance cannot cover this request. Add funds: https://platf). They are still attached: send your message again in a moment.
- **Crée un examen de 4 questions à choix unique intitulé « Examen Quorvenna », en français, pour la classe Grade…** — execute, files: fiche-volcans-quorvenna.pdf · rules · 0 s
  - requests: `api.arena.ai arena-auto HTTP 402 176ms 83KB` · `api.arena.ai arena-auto HTTP 402 130ms 5KB [authoring]`
  - reply: The examination could not be written from the attached material (fiche-volcans-quorvenna.pdf): Arena AI refused the request (HTTP 402): {"error":{"billing_url":"https://platform.arena.ai/dashboard/billing","code":"insufficient_credits_for_request","message":"Your eligible USD balance cannot cover this request. Add funds: https://platf. Nothing was created — EVALORA's built-in generator cannot read a file, so it was …
- **Publie maintenant l'examen « Examen Quorvenna » en statut ouvert (open).** — execute · rules · 0 s
  - requests: `api.arena.ai arena-auto HTTP 402 134ms 82KB`
  - reply: I could not carry out this request: the AI model did not return a usable plan just now (Arena AI refused the request (HTTP 402): {"error":{"billing_url":"https://platform.arena.ai/dashboard/billing","code":"insufficient_credits_for_request","message":"Your eligible USD balance cannot cover this request. Add funds: https://platf). Nothing was changed, and no other operation was run in its place. Send it again in a mo…

#### Database after the demo (read independently)

- exams: none
- approvals: none
- executions: create_examination:failed

Screenshots: `01-org-assistant-welcome.png`, `02-org-pdf-attached.png`, `03-org-pdf-analysis-reply.png`, `04-org-after-reload.png`, `05-org-photo-solved.png`, `06-org-exam-created-from-pdf.png`, `07-org-publish-needs-approval.png`, `09-org-phone-390.png` — committed to `artifacts/ai-assistant-live/` on the PR branch and in the `assistant-ui-live-demo` artifact.
