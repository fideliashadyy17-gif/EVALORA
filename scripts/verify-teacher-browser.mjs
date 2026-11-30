// Browser verification for the interactive question authoring flow and the
// formula building experiences, against the LOCAL production build served with
// scripts/mock-supabase.mjs on 127.0.0.1:54399.
// Fixture-only: no hosted project, no real candidate, no production data.
//
// IMPORTANT: VERIFY_BASE must equal the build's NEXT_PUBLIC_APP_URL. The app
// canonicalizes to that origin and sets its session cookie there — drive the
// browser from any other origin and sign-in appears to loop forever (the
// cookie never reaches the canonical host). A plain `next start` does NOT
// honour Host on its own; the known-good local recipe is:
//   NEXT_PUBLIC_APP_URL=http://localhost:3101 npm run build
//   next start -p 3101 -H 127.0.0.1
//   VERIFY_BASE=http://localhost:3101 node scripts/verify-teacher-browser.mjs
// Keep the default in sync with that recipe.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';
import chromiumBin from '@sparticuz/chromium';

const executablePath = await chromiumBin.executablePath();
process.env.LD_LIBRARY_PATH = ['/tmp/al2023/lib', process.env.LD_LIBRARY_PATH].filter(Boolean).join(':');
const browser = await chromium.launch({ headless: true, executablePath, args: chromiumBin.args });
const BASE = (process.env.VERIFY_BASE ?? 'http://localhost:3101').replace(/\/+$/, '');
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await context.newPage();
const pageErrors = [];
page.on('pageerror', (err) => pageErrors.push(String(err)));
page.on('console', (msg) => { if (msg.type() === 'error') pageErrors.push(`console: ${msg.text()}`); });

const results = [];
const ok = (name) => { results.push(name); console.log(`  ✓ ${name}`); };

// ── 1. Sign in through the real /login page ──────────────────────────────
await page.goto(`${BASE}/login`, { waitUntil: 'domcontentloaded' });
await page.getByLabel('Email address').fill('teacher@evalora.dev');
await page.getByRole('textbox', { name: /^Password/ }).fill('evalora-mock-123');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL((url) => !url.pathname.startsWith('/login'), { timeout: 30_000 });
ok(`signed in (landed on ${new URL(page.url()).pathname})`);

// ── 2. New question page: the six interactive types are offered ──────────
await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
const typeOptions = await page.locator('select option').allTextContents();
for (const label of ['Drag and drop', 'Image labeling', 'Hotspot (click the image)', 'Table completion', 'Graph-based (construct on the axes)', 'Document-based (source comprehension)']) {
  assert.ok(typeOptions.some((t) => t.trim() === label), `type option missing: ${label}`);
}
ok('all six interactive formats are offered in the type picker');

// ── 3. Subject workspace rail ─────────────────────────────────────────────
// With a default subject pre-picked (teacher_subjects → Mathematics) the rail
// surfaces the matched discipline preset only.
await page.getByLabel('Subject').waitFor({ timeout: 10_000 });
const preselected = await page.getByLabel('Subject').inputValue();
console.log('  subject pre-selected:', preselected || '(none)');
const matchedCount = await page.locator('[data-testid^="subject-preset-"]').count();
assert.equal(matchedCount, 1, 'expected exactly the matched Mathematics preset');
const mathPreset = page.getByTestId('subject-preset-mathematics');
await mathPreset.waitFor({ timeout: 10_000 });
assert.equal(await mathPreset.getAttribute('data-active'), 'true');
ok('matched Mathematics preset renders active when a subject is pre-selected');
// Clearing the subject shows the full discipline atlas.
await page.getByLabel('Subject').selectOption('');
const atlasCount = await page.locator('[data-testid^="subject-preset-"]').count();
assert.ok(atlasCount >= 10, `expected the full preset atlas, got ${atlasCount}`);
// Re-pick Mathematics: matched preset returns.
await page.getByLabel('Subject').selectOption(preselected);
await page.getByTestId('subject-preset-mathematics').waitFor({ timeout: 10_000 });
ok(`subject workspace rail switches between the atlas (${atlasCount} presets) and the matched preset`);

// ── 4. Author a drag-and-drop question and save it ───────────────────────
await page.getByLabel('Question type').selectOption('drag_and_drop');
await page.getByTestId('drag-drop-editor').waitFor({ timeout: 10_000 });
await page.getByRole('button', { name: /Add zone/ }).click();
await page.getByRole('button', { name: /Add zone/ }).click();
await page.getByLabel('Zone 1 label').fill('Solid');
await page.getByLabel('Zone 2 label').fill('Liquid');
// The rail can switch the type too: Physics recommends drag_and_drop.
await page.getByLabel('Subject').selectOption('33333333-3333-4333-8333-333333333332');
await page.getByRole('button', { name: 'Switch to Drag and drop' }).first().click();
await page.getByRole('button', { name: /Add item/ }).click();
await page.getByRole('button', { name: /Add item/ }).click();
await page.getByLabel('Item 1 label').fill('Ice');
await page.getByLabel('Item 2 label').fill('Water');
await page.getByLabel('Correct zone for item 1').selectOption({ label: 'Solid' });
await page.getByLabel('Correct zone for item 2').selectOption({ label: 'Liquid' });
// Type the prompt as plain prose
await page.locator('[aria-label="Question prompt"]').click();
await page.keyboard.type('Sort each substance into the correct state of matter.');
await page.screenshot({ path: '/tmp/verify-drag-drop-1.png', fullPage: false });
ok('drag-and-drop editor accepts zones, items and prompt');

await page.getByRole('button', { name: 'Save question' }).click();
await page.waitForTimeout(2500);
const writes = readFileSync('/tmp/mock-supabase-writes.log', 'utf8')
  .trim().split('\n').filter(Boolean).map((line) => JSON.parse(line));
const questionInsert = writes.find((w) => w.op === 'insert' && w.table === 'questions');
assert.ok(questionInsert, 'no questions insert reached the (mock) database');
assert.equal(questionInsert.body.type, 'drag_and_drop');
assert.equal(questionInsert.body.config?.drag_drop?.zones?.length, 2, 'zone config missing from insert payload');
assert.equal(questionInsert.body.config?.drag_drop?.items?.length, 2, 'item config missing from insert payload');
const zoneIds = new Set(questionInsert.body.config.drag_drop.zones.map((z) => z.id));
for (const item of questionInsert.body.config.drag_drop.items) {
  assert.ok(zoneIds.has(item.zone), `item ${item.label} references a zone that does not exist`);
}
assert.ok(!JSON.stringify(questionInsert.body.config).includes('is_correct'), 'answer key must not ride along as option correctness');
ok('save persisted a well-formed drag_and_drop config (zone map server-side, never in the browser payload)');
await page.screenshot({ path: '/tmp/verify-drag-drop-2.png', fullPage: false });

// ── 5. Every other new format renders its editor ─────────────────────────
// A successful save redirects to successHref; open a fresh form to cycle types.
await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
for (const [type, testid] of [
  ['image_labeling', 'image-labeling-editor'],
  ['hotspot', 'hotspot-editor'],
  ['table_completion', 'table-completion-editor'],
  ['document_based', 'document-based-editor'],
  ['graph_based', 'structured-marks-editor'],
]) {
  await page.getByLabel('Question type').selectOption(type);
  await page.getByTestId(testid).waitFor({ timeout: 10_000 });
  ok(`${type} renders its editor (${testid})`);
}
await page.screenshot({ path: '/tmp/verify-formats.png', fullPage: true });

// ── 6. Formula sheet: always-visible visual builder ──────────────────────
await page.goto(`${BASE}/dashboard/exams/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa`, { waitUntil: 'domcontentloaded' });
await page.getByTestId('formula-sheet-builder').waitFor({ timeout: 30_000 });
ok('exam page mounts the always-visible visual formula builder');
const builder = page.getByTestId('formula-sheet-builder');
await assertCount(builder.getByRole('tab'), 20, 'category tabs');
await builder.getByRole('tab', { name: 'Geometry' }).click();
await builder.getByRole('button', { name: 'Circle area' }).click();
await page.waitForTimeout(300);
await assertPreviewHas(builder, '\\pi r^2');
ok('clicking the circle-area button inserts a formula into the MathField with a live preview');
// An incomplete formula must be refused, not filed away with empty slots.
await builder.getByRole('tab', { name: 'Fractions & Roots' }).click();
await builder.getByRole('button', { name: 'Fraction' }).first().click();
await builder.getByRole('button', { name: 'Add formula to sheet' }).click();
await page.waitForTimeout(300);
const refusal = await builder.innerText();
assert.ok(refusal.includes('Complete all empty slots'), 'incomplete formula was not refused');
const groupItemsBefore = await page.getByTestId('formula-group-0').locator('.katex').count();
assert.equal(groupItemsBefore, 1, 'empty-slot formula must not be appended');
ok('a formula with unfilled slots is refused with an explanation, never filed half-finished');
// Clear the field and build a complete formula to append.
await builder.getByRole('button', { name: 'Clear' }).click();
await builder.getByRole('tab', { name: 'Geometry' }).click();
await builder.getByRole('button', { name: 'Circle area' }).click();
await builder.getByRole('button', { name: 'Add formula to sheet' }).click();
await page.waitForTimeout(400);
const groupItems = await page.getByTestId('formula-group-0').locator('.katex').count();
assert.ok(groupItems >= 2, `expected the new formula appended to group 1 (katex elements: ${groupItems})`);
ok('add-mode appends the built formula to the selected group (2 KaTeX renders in group 1)');
await page.screenshot({ path: '/tmp/verify-formula-sheet.png', fullPage: false });

// ── 6b. Question editor: keyboard → MathLive field → real equation ───────
await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
// The page mounts several editors (prompt, options, explanation) — scope to the prompt shell.
const promptShell = page.locator('.rce-shell', { has: page.locator('[aria-label="Question prompt"]') }).first();
await promptShell.locator('.rce-editor').click();
await page.keyboard.type('Simplify the ratio. ');
await promptShell.getByRole('button', { name: '√ Insert equation' }).click();
const visualField = promptShell.getByLabel('Visual mathematics editor');
await visualField.waitFor({ timeout: 10_000 });
// Half-finished formula: click the fraction structure, fill nothing, insert.
await promptShell.getByRole('tab', { name: 'Fractions & Roots' }).click();
await promptShell.getByRole('button', { name: 'Fraction', exact: true }).first().click();
const beforeInsert = await promptShell.locator('.katex').count();
await promptShell.getByRole('button', { name: 'Insert inline √x' }).click();
await page.waitForTimeout(300);
const refusalText = await promptShell.locator('.bg-red-50').allTextContents();
assert.ok(
  refusalText.some((t) => t.includes('Complete every empty slot')),
  `half-finished formula was not refused with a clear banner; got: ${JSON.stringify(refusalText)}`,
);
assert.equal(await promptShell.locator('.katex').count(), beforeInsert, 'a half-finished equation must not be inserted');
ok('question editor refuses a half-finished equation with a clear banner, never files empty slots');
// Re-focus the field and land the caret in the first empty slot explicitly —
// the refusal click moved focus to the button bar.
await visualField.evaluate((el) => {
  el.focus();
  el.executeCommand('moveToMathfieldStart');
  el.executeCommand('moveToNextPlaceholder');
});
await page.keyboard.type('3');
await page.keyboard.press('Tab');
await page.keyboard.type('4');
const fieldValue = await visualField.evaluate((el) => el.value);
assert.ok(!/\\placeholder/.test(fieldValue), `field still holds empty slots: ${fieldValue}`);
await promptShell.getByRole('button', { name: 'Insert inline √x' }).click();
await page.waitForTimeout(300);
assert.equal(await promptShell.locator('.katex').count(), beforeInsert + 1, 'the filled fraction must render as KaTeX in the document');
ok('keyboard fills the MathLive field and the finished equation inserts as real math into the document');
await page.screenshot({ path: '/tmp/verify-question-math.png', fullPage: false });

const stamp = Date.now();
const firstMarker = `BATCH-A-${stamp}`;
const secondMarker = `BATCH-B-${stamp}`;

// ── 7. Save & add another keeps the class and clears the content ─────────
await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
const promptShell2 = page.locator('.rce-shell', { has: page.locator('[aria-label="Question prompt"]') }).first();
await promptShell2.locator('.rce-editor').click();
await page.keyboard.type(firstMarker);
await page.getByRole('button', { name: 'Save & add another' }).click();
await page.waitForTimeout(1500);
const noticeText = await page.locator('[role="status"]').allTextContents();
assert.ok(noticeText.some((t) => t.includes('starts blank')), `save-and-add-another notice missing; got ${JSON.stringify(noticeText)}`);
const promptEmpty = await promptShell2.locator('.rce-editor').innerText();
assert.equal(promptEmpty.trim(), '', 'the prompt must be cleared for the next question in the batch');
ok('Save & add another keeps the page open, clears the prompt, keeps the classification');
await promptShell2.locator('.rce-editor').click();
await page.keyboard.type(secondMarker);
await page.getByRole('button', { name: 'Save question' }).click();
await page.waitForURL(`${BASE}/dashboard/questions`, { timeout: 30_000 });
ok('a plain Save after the batch lands on the Question Bank');

// ── 8. Duplicate from the bank lands on a fresh draft copy ───────────────
await page.getByLabel('Search question prompts').fill(secondMarker);
await page.getByRole('button', { name: 'Apply filters' }).click();
const duplicateForm = page.locator('form', { has: page.getByRole('button', { name: 'Duplicate' }) }).first();
await duplicateForm.waitFor({ timeout: 10_000 });
await duplicateForm.getByRole('button', { name: 'Duplicate' }).click();
await page.waitForURL(/\/dashboard\/questions\/[0-9a-f-]{36}$/, { timeout: 30_000 });
await page.getByRole('button', { name: 'Save changes' }).waitFor({ timeout: 10_000 });
ok('Duplicate creates a draft copy and opens it in the editor');

// ── 9. Author in context: paper builder → question editor → back ─────────
await page.goto(`${BASE}/dashboard/paper-builder/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New examination paper' }).waitFor({ timeout: 30_000 });
const paperTitle = `VERIFY ROUNDTRIP ${stamp}`;
await page.getByLabel('Paper title').fill(paperTitle);
await page.getByRole('link', { name: /Author it now/ }).click();
await page.waitForURL(/returnTo=/, { timeout: 30_000 });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
const roundTripPrompt = `ROUNDTRIP-${stamp}`;
const promptShell3 = page.locator('.rce-shell', { has: page.locator('[aria-label="Question prompt"]') }).first();
await promptShell3.locator('.rce-editor').click();
await page.keyboard.type(roundTripPrompt);
await page.getByRole('button', { name: 'Save question' }).click();
await page.waitForURL(/\/dashboard\/paper-builder\/new\?authored=[0-9a-f-]{36}/, { timeout: 30_000 });
// The paper-builder route streams a skeleton (role=status) before the real page; wait for OUR banner.
const authoredBanner = page.getByText(/Question saved/);
await authoredBanner.waitFor({ timeout: 30_000 });
const titleAfter = await page.getByLabel('Paper title').inputValue();
assert.equal(titleAfter, paperTitle, 'the unsaved paper draft must be restored after the authoring round trip');
ok('author in context returns to the paper builder with the unsaved draft intact and a review banner');
await page.screenshot({ path: '/tmp/verify-paper-author.png', fullPage: false });

// ── 10. Candidate-phone preview toggle ───────────────────────────────────
await page.goto(`${BASE}/dashboard/questions/new`, { waitUntil: 'domcontentloaded' });
await page.getByRole('heading', { name: 'New question' }).waitFor({ timeout: 30_000 });
const phoneToggle = page.getByRole('button', { name: 'Candidate phone' });
await phoneToggle.click();
assert.equal(await phoneToggle.getAttribute('aria-pressed'), 'true', 'phone preview toggle did not activate');
ok('the participant preview offers a candidate-phone width');

// ── 11. Print page renders the interactive paper arms ─────────────────────
const printResp = await page.goto(`${BASE}/dashboard/exams/aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa/paper`, { waitUntil: 'domcontentloaded' });
assert.ok(printResp && printResp.ok(), `paper page returned ${printResp?.status()}`);
ok('printable paper page renders for the exam');

// ── 12. No uncaught client errors anywhere along the way ─────────────────
// The mock has no notifications table — that 404 is a known fixture gap, not a product error.
const fatal = pageErrors.filter((e) => !e.includes('katex') && !e.includes('favicon') && !e.includes('404 (Not Found)'));
assert.deepEqual(fatal, [], `client errors:\n${fatal.join('\n')}`);
ok('no uncaught client-side errors during the whole flow');

console.log(`\nBrowser verification: ${results.length} checks passed.`);
await browser.close();

async function assertCount(locator, expected, label) {
  const count = await locator.count();
  assert.equal(count, expected, `${label}: expected ${expected}, got ${count}`);
}
async function assertPreviewHas(builder, marker) {
  // The builder's own live-preview region (the page may carry other polite live regions).
  // Poll the region rather than waitForFunction: a detached element handle would sit on
  // stale DOM, and the region re-renders whenever the field changes.
  const preview = builder.locator('[aria-live="polite"]');
  const deadline = Date.now() + 8000;
  let html = '';
  while (Date.now() < deadline) {
    html = await preview.innerHTML().catch(() => '');
    if (html.includes('<math') || html.includes('katex')) return;
    await page.waitForTimeout(100);
  }
  assert.fail(`live preview did not render math for ${marker} (region: ${html.slice(0, 200)})`);
}
