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
   return route.fulfill({ contentType: 'text/html', body: `<form id="databasePostTaskForm" action="/MarketTasks?handler=Create" method="post"><input name="schedule" id="databaseSchedule" type="hidden"><input name="__RequestVerificationToken" value="csrf-fixture" type="hidden"><div class="job-type-field" data-job-type-field><select name="jobType" required><option value="short">Short Job</option><option value="long">Long Job</option><option value="multi-day">Multi-Day Job</option></select><input id="preferredDateInput" type="date" required><input id="preferredTimeInput" type="time" required><input name="workEnd" data-job-end type="datetime-local" required><p class="job-duration-summary" data-duration-summary hidden></p><section class="job-duration-warning" data-duration-warning hidden><strong>Check this short schedule</strong><p>There are less than 30 minutes between arrival and expected finish.</p><label class="job-duration-confirm"><input type="checkbox" data-duration-confirm disabled>I checked these times and want to continue.</label></section></div><p id="taskReviewError" hidden></p><button type="submit">Review task</button></form>` });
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
  await page.selectOption('[name=jobType]', 'short');
  await page.locator('#preferredTimeInput').fill('09:27'); await page.locator('[data-job-end]').fill('2026-12-01T09:46');
  assert.equal(await page.locator('[data-duration-warning]').isVisible(), true);
  assert.match(await page.locator('[data-duration-summary]').innerText(), /19 minutes/);
  await submit(); assert.equal(posts.length, 3, '19-minute schedule waits for explicit confirmation');
  await page.locator('[data-duration-confirm]').check(); await submit(); await page.waitForFunction(() => !document.querySelector('button').disabled);
  assert.equal(posts.length, 4, 'Confirmed short duration can continue');
  await page.locator('[data-job-end]').fill('2026-12-01T09:47');
  assert.equal(await page.locator('[data-duration-confirm]').isChecked(), false, 'Changed schedule invalidates earlier acknowledgment');
  await page.addStyleTag({content:fs.readFileSync('wwwroot/css/job-type.css','utf8')});
  await page.addStyleTag({content:'body{margin:16px;font:14px/1.5 system-ui}html[data-theme=dark]{background:#17382c;color:#eaf5ed}form{max-width:700px}button{min-height:44px}'});
  await page.setViewportSize({width:390,height:844});
  fs.mkdirSync('obj/short-duration-previews',{recursive:true});
  for (const theme of ['light','dark']) { await page.evaluate(t=>document.documentElement.dataset.theme=t,theme); await page.screenshot({path:'obj/short-duration-previews/'+theme+'.png'}); }
  await page.locator('[data-job-end]').fill('2026-12-01T09:57');
  assert.equal(await page.locator('[data-duration-warning]').isVisible(), false, '30 minutes is outside the advisory threshold');
  assert.equal(await page.locator('[data-duration-confirm]').isDisabled(), true);
  assert.deepEqual(errors, []);
  console.log('PASS: first-submit one-hour Short Job, canonical PHT values, latest retry schedule, invalid finish/missing start blocked, Multi-Day still valid. Mock requests; no live task created.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
