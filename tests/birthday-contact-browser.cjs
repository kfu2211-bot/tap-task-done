const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},timezoneId:'America/Los_Angeles'}),errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.clock.install({time:new Date('2026-11-30T16:30:00Z')}); // Dec 1 in Manila, still Nov 30 in LA.
  const dropdown=(name,options='')=>`<div class="custom-dropdown" id="${name}Dropdown"><button type="button" class="dropdown-button"><span>${name}</span></button><div class="dropdown-menu" ${name==='year'?'id="yearOptions"':''}>${options}</div></div>`;
  await page.setContent(`<html><body class="page"><form id="registerForm"><input type="hidden" id="birthMonth" value="12"><input type="hidden" id="birthDay" value="2"><input type="hidden" id="birthYear" value="2010"><p id="birthDateError" class="birth-date-error" role="alert"></p><div class="date-row">${dropdown('month',[2,12].map(n=>`<div class="dropdown-option" data-value="${n}">${n}</div>`).join(''))}${dropdown('day')}${dropdown('year')}</div><button type="submit">Create account</button></form></body></html>`);
  await page.addStyleTag({content:fs.readFileSync('wwwroot/css/site.css','utf8')+fs.readFileSync('wwwroot/css/light-auth.css','utf8')});
  await page.addScriptTag({content:fs.readFileSync('wwwroot/js/site-language-fil.js','utf8')});
  await page.evaluate(()=>{window.ttsTranslate=s=>window.TTS_FIL_LABELS[s]||s;});
  await page.addScriptTag({content:fs.readFileSync('wwwroot/js/site.js','utf8')});
  // site.js initializes on DOMContentLoaded.
  await page.evaluate(()=>document.dispatchEvent(new Event('DOMContentLoaded')));
  assert.equal(await page.locator('[aria-invalid="true"]').count(),3);
  assert.match(await page.locator('#birthDateError').textContent(),/16 taong/);
  await page.evaluate(()=>document.querySelector('form').addEventListener('submit',e=>{window.wasBlocked=e.defaultPrevented;e.preventDefault();}));
  await page.locator('button[type=submit]').click();assert.equal(await page.evaluate(()=>window.wasBlocked),true);
  await page.locator('#dayDropdown .dropdown-button').click();await page.locator('#dayDropdown [data-value="1"]').click();
  assert.equal(await page.locator('#birthDateError').textContent(),'');assert.equal(await page.locator('[aria-invalid="true"]').count(),0);
  await page.locator('button[type=submit]').click();assert.equal(await page.evaluate(()=>window.wasBlocked),false);
  await page.locator('#yearDropdown .dropdown-button').click();await page.locator('#yearDropdown [data-value="2011"]').click();
  assert.equal(await page.locator('[aria-invalid="true"]').count(),3);
  await page.evaluate(()=>{window.ttsTranslate=s=>s;dispatchEvent(new Event('site-language-changed'));});
  assert.match(await page.locator('#birthDateError').textContent(),/at least 16/);
  for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);assert.notEqual(await page.locator('#yearDropdown button').evaluate(el=>getComputedStyle(el).borderColor),'rgb(0, 0, 0)');}
  const settings=fs.readFileSync('Pages/Settings.cshtml','utf8');
  const contact=settings.match(/<form method="post" asp-page-handler="Contact"[\s\S]*?<\/form>/)[0].replace('@Model.PhoneNumber','');
  await page.setContent(contact);
  assert.equal(await page.locator('input[name=phoneNumber]').evaluate(el=>el.required&&!el.checkValidity()),true);
  await page.locator('input').fill('09123456789');assert.equal(await page.locator('input').evaluate(el=>el.checkValidity()),true);
  assert(!contact.includes('optional'));
  assert.deepEqual(errors,[]);console.log('PASS: under-16 highlight, blocked submit, exact 16th birthday in Philippine time, correcting clears errors, Filipino/English, dark/light and required phone. No account writes.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
