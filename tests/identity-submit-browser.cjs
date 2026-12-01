const fs = require('node:fs'), assert = require('node:assert/strict');
const { chromium } = require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async () => {
 const browser = await chromium.launch({ channel: 'msedge', headless: true });
 try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  let mode = 'validation', posts = 0; const errors = [];
  page.on('pageerror', e => errors.push(e.message));
  await page.route('http://identity.test/**', async route => {
   if (route.request().method() === 'POST') {
    posts++; assert(route.request().headers().accept.includes('application/json'));
    const body = route.request().postDataBuffer().toString('latin1');
    for (const name of ['governmentId', 'selfie', 'captureStep0', 'captureStep1', 'captureStep2', 'captureStep3', '__RequestVerificationToken']) assert(body.includes(`name="${name}"`));
    if (mode === 'session') return route.fulfill({ status: 401, body: '' });
    if (mode === 'database') return route.fulfill({ status: 503, json: { success: false, message: 'Could not save the request. Your submission is not confirmed. Please try again later.' } });
    if (mode === 'validation') return route.fulfill({ status: 422, json: { success: false, message: 'Complete all camera movements before submitting.' } });
    if (mode === 'invalid-success') return route.fulfill({ json: { success: true } });
    return route.fulfill({ json: { success: true, status: 'pending', requestId: 123, message: 'Verification request submitted for admin review.' } });
   }
   return route.fulfill({ contentType: 'text/html', body: `<meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:16px/1.5 system-ui;margin:16px}.identity-notice{padding:16px;border:1px solid #c9ddcd;border-radius:12px}button{min-height:44px}html[data-theme=dark]{color:#eaf5ed;background:#17382c;--text:#eaf5ed;--surface:#203b30}</style><section class="status-card"><div class="status-text"><strong>RESUBMIT</strong><p>Admin note: old review</p></div></section><section id="identitySubmitFeedback" class="identity-notice" tabindex="-1" hidden></section><form id="identityForm" method="post" enctype="multipart/form-data"><input name="__RequestVerificationToken" value="csrf-fixture" type="hidden"><input name="idNumber" value="TEST-ONLY-1234"><input name="governmentId" type="file"><input name="selfie" type="file">${[0,1,2,3].map(i=>`<input name="captureStep${i}" type="file">`).join('')}<section><p id="identitySubmitError" role="alert" hidden></p><button id="submitIdentity" type="submit">Submit for verification</button></section></form>` });
  });
  await page.goto('http://identity.test/IdentityVerification');
  await page.addStyleTag({ content: fs.readFileSync('wwwroot/css/identity-selfie.css', 'utf8') });
  await page.addScriptTag({ content: fs.readFileSync('wwwroot/js/identity-submit.js', 'utf8') });
  for (const input of await page.locator('input[type=file]').all()) await input.setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from([137,80,78,71,13,10,26,10]) });
  const submit = async () => { await page.getByRole('button', { name: 'Submit for verification' }).click(); await page.waitForFunction(() => !document.querySelector('#identityForm').hasAttribute('aria-busy')); };
  await submit(); assert.match(await page.locator('#identitySubmitError').innerText(), /camera movements/);
  mode = 'session'; await submit(); assert.match(await page.locator('#identitySubmitError').innerText(), /session expired/);
  assert.equal(await page.getByRole('link', { name: 'Log in again' }).getAttribute('target'), '_blank');
  assert.equal(new URL(page.url()).pathname, '/IdentityVerification');
  mode = 'database'; await submit(); assert.match(await page.locator('#identitySubmitError').innerText(), /not confirmed/);
  mode = 'invalid-success'; await submit(); assert.match(await page.locator('#identitySubmitError').innerText(), /did not confirm/);
  assert.equal(await page.locator('input[name=governmentId]').evaluate(e => e.files.length), 1);
  assert.equal(await page.locator('input[name=selfie]').evaluate(e => e.files.length), 1);
  assert.equal(await page.locator('#identityForm').isVisible(), true);
  mode = 'success'; await submit();
  assert.equal(await page.locator('#identityForm').isVisible(), false);
  assert.match(await page.locator('#identitySubmitFeedback').innerText(), /#123/);
  assert.doesNotMatch(await page.locator('.status-text').innerText(), /old review|RESUBMIT/);
  assert.match(await page.locator('.status-text').innerText(), /Pending/);
  assert.equal(new URL(page.url()).pathname, '/IdentityVerification'); assert.equal(posts, 5);
  fs.mkdirSync('obj/identity-submit-previews', { recursive: true });
  for (const theme of ['light', 'dark']) { await page.evaluate(t => document.documentElement.dataset.theme = t, theme); await page.screenshot({ path: `obj/identity-submit-previews/${theme}.png` }); }
  assert.deepEqual(errors, []);
  console.log('PASS: multipart evidence+CSRF retained; validation/session/database/unconfirmed responses stay on page; committed pending reference replaces resubmit; synthetic files and mock requests only.');
 } finally { await browser.close(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
