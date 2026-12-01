const fs = require('node:fs'), assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async () => {
 const browser = await chromium.launch({ channel: 'msedge', headless: true });
 try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let withdrawals = 0, accepted = false; const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://offers.test/**', async route => {
   if (route.request().method() === 'POST') {
    if (route.request().url().includes('PendingOffer')) {
     withdrawals++; const body = route.request().postData();
     assert(body.includes('saved-revision')); assert(body.includes('csrf-fixture'));
     return route.fulfill({ status: accepted ? 422 : 200, json: { success: !accepted, message: accepted ? 'This offer is no longer pending. Review the latest job status.' : 'Offer withdrawn.' } });
    }
    return route.fulfill({ json: { success: true, taskId: 35, revision: 'saved-revision' } });
   }
   return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width, initial-scale=1"><style>body{font:14px/1.5 system-ui;margin:16px}article{padding:16px;border:1px solid #c9ddcd;border-radius:14px}a{color:inherit}.task-chat-action{display:inline-flex;min-height:44px;align-items:center;box-sizing:border-box;padding:10px 14px;border:1px solid #c9ddcd;border-radius:8px;background:var(--surface,#fff);color:var(--text,#175e45);font:inherit;text-decoration:none}html[data-theme=dark]{--surface:#20382e;--surface-2:#183026;--text:#e6f2eb;--line:#52715f;background:#12251d;color:var(--text)}</style><article data-job-category="Cleaning"><h2>Cleaning</h2><form action="/MarketTasks?handler=Offer" method="post" data-job-offer-submit><input name="id" value="35" type="hidden"><input name="__RequestVerificationToken" value="csrf-fixture" type="hidden"><input name="price" value="700"><button type="submit">Send offer</button></form></article>` });
  });
  async function load() {
   await page.goto('http://offers.test/FindPost?mode=jobs');
   await page.addStyleTag({ content: fs.readFileSync('wwwroot/css/job-offer-form.css', 'utf8') });
   for (const file of ['pending-offer-withdraw.js', 'job-offer-form.js']) await page.addScriptTag({ content: fs.readFileSync('wwwroot/js/' + file, 'utf8') });
   await page.getByRole('button', { name: 'Send offer', exact: true }).click();
   await page.locator('.pending-offer-withdraw summary').waitFor();
  }
  await load(); assert.equal(withdrawals, 0);
  await page.locator('.pending-offer-withdraw summary').click();
  await page.getByRole('button', { name: 'Keep offer', exact: true }).click();
  assert.equal(await page.locator('.pending-offer-withdraw').getAttribute('open'), null); assert.equal(withdrawals, 0);
  await page.locator('.pending-offer-withdraw summary').click();
  fs.mkdirSync('obj/pending-offer-previews', { recursive: true });
  for (const width of [390, 1280]) for (const theme of ['light', 'dark']) {
   await page.setViewportSize({ width, height: 844 });
   await page.evaluate(t => document.documentElement.dataset.theme = t, theme);
   assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
   await page.screenshot({ path: `obj/pending-offer-previews/${theme}-${width}.png` });
  }
  accepted = true;
  await page.getByRole('button', { name: 'Confirm withdrawal', exact: true }).click();
  await page.locator('[data-withdraw-error]:not([hidden])').waitFor({timeout:5000}).catch(async e => { console.error({withdrawals,errors,html:await page.locator('article').innerHTML()});throw e; });
  assert.match(await page.locator('[data-withdraw-error]').innerText(), /no longer pending/);
  assert.equal(await page.getByRole('button', { name: 'Confirm withdrawal', exact: true }).isEnabled(), true);
  accepted = false; await load(); await page.locator('.pending-offer-withdraw summary').click();
  await page.getByRole('button', { name: 'Confirm withdrawal', exact: true }).click();
  await page.getByRole('link', { name: 'View withdrawn offers' }).waitFor();
  assert.equal(withdrawals, 2); assert.match(await page.locator('[data-pending-offer-panel]').innerText(), /cannot reapply/);
  assert.equal(await page.locator('[data-withdraw-offer]').count(), 0);
  assert.deepEqual(errors, []);
  console.log('PASS: direct pending withdrawal, explicit confirmation/keep, revision+CSRF transport, rejected acceptance race, success state, mobile/desktop light/dark; mocked requests only.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
