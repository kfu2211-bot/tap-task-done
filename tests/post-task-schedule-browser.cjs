const fs = require('node:fs'), assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async () => {
 const browser = await chromium.launch({ channel: 'msedge', headless: true });
 try {
  // The website uses Philippine wall time even on a browser in a different zone.
  const page = await browser.newPage({ timezoneId: 'America/New_York' });
  const posts = [], errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.route('http://schedule.test/**', async route => {
   if (route.request().method() === 'POST') {
    posts.push(route.request().postData());
    return route.fulfill({ status: 422, json: { success: false, message: 'Fixture: request received; no database write.' } });
   }
   return route.fulfill({ contentType: 'text/html', body: `<form id="databasePostTaskForm" action="/MarketTasks?handler=Create" method="post"><input name="schedule" id="databaseSchedule" type="hidden"><input name="__RequestVerificationToken" value="csrf-fixture" type="hidden"><div data-job-type-field><select name="jobType" required><option value="short">Short Job</option><option value="long">Long Job</option><option value="multi-day">Multi-Day Job</option></select><input id="preferredDateInput" type="date" required><input id="preferredTimeInput" type="time" required><input name="workEnd" data-job-end type="datetime-local" required></div><p id="taskReviewError" hidden></p><button type="submit">Review task</button></form>` });
  });
  await page.goto('http://schedule.test/FindPost');
  for (const file of ['job-type.js', 'post-task-review.js']) await page.addScriptTag({ content: fs.readFileSync('wwwroot/js/' + file, 'utf8') });
  await page.locator('#preferredDateInput').fill('2026-12-01');
  await page.locator('#preferredTimeInput').fill('08:51');
  await page.locator('[data-job-end]').fill('2026-12-01T09:51');
  const submit = () => page.getByRole('button', { name: 'Review task' }).click();
  assert.equal(await page.locator('#databaseSchedule').inputValue(), '');
  await submit(); await page.waitForFunction(() => !document.querySelector('button').disabled);
  assert.equal(posts.length, 1, 'First submit sends once');
  const fields = body => new Map([...body.matchAll(/name="([^"]+)"\r\n\r\n([^\r]*)/g)].map(match => [match[1], match[2]]));
  let payload = fields(posts[0]);
  assert.equal(payload.get('schedule'), '2026-12-01T08:51');
  assert.equal(payload.get('workEnd'), '2026-12-01T09:51');
  assert.equal(payload.get('__RequestVerificationToken'), 'csrf-fixture');
  await page.locator('#preferredTimeInput').fill('10:00'); await page.locator('[data-job-end]').fill('2026-12-01T11:00');
  await submit(); await page.waitForFunction(() => !document.querySelector('button').disabled);
  assert.equal(fields(posts[1]).get('schedule'), '2026-12-01T10:00', 'A retry uses the latest fields, never stale schedule');
  for (const end of ['2026-12-01T09:00', '2026-12-01T10:00', '2026-12-02T11:00']) {
   await page.locator('[data-job-end]').fill(end); await submit(); assert.equal(posts.length, 2, 'Invalid Short Job never sends');
  }
  await page.selectOption('[name=jobType]', 'multi-day');
  await submit(); await page.waitForFunction(() => !document.querySelector('button').disabled);
  assert.equal(posts.length, 3, 'Multi-Day Job accepts a later finish date');
  await page.locator('#preferredTimeInput').fill(''); await submit(); assert.equal(posts.length, 3);
  assert.deepEqual(errors, []);
  console.log('PASS: first-submit one-hour Short Job, canonical PHT values, latest retry schedule, invalid finish/missing start blocked, Multi-Day still valid. Mock requests; no live task created.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
