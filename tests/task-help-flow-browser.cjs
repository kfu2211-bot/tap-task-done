const assert=require('node:assert/strict'),fs=require('node:fs');
const {chromium}=require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];let signed=true,apiCalls=0,providerCalls=0,fail=false;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://help.test/**',async route=>{
   const url=new URL(route.request().url());
   if(url.pathname==='/api/task-help/providers'){providerCalls++;return route.fulfill({json:url.searchParams.get('topic')==='topProviders'?[{name:'Test Freelancer',average:4.8,count:12}]:{count:3}});}
   if(url.pathname==='/api/task-help'){
    const input=route.request().postDataJSON();
    if (/Makananu/i.test(input.text) && !fail) return route.fulfill({json:{topic:'report',reply:'Kung tungkol ito sa panloloko sa task, buksan ang Safety & Reports. Tungkol ba ito sa client, freelancer, o bayad?',language:'fil'}});
    if (/Ninu|meilleur/i.test(input.text) && !fail) return route.fulfill({json:{topic:'topProviders',reply:'DO NOT DISPLAY INVENTED NAME',language:'pam'}});
    apiCalls++;return route.fulfill(fail?{status:503,body:''}:{json:{topic:'unclear',reply:'こんにちは！Tap, Task, Done の使い方をお手伝いします。',language:'ja'}});}
   const partial=fs.readFileSync('Pages/Shared/_TaskHelp.cshtml','utf8').replace(/<link[^>]+>|<script[\s\S]*?<\/script>/g,'').replace(/@if[^\n]+\n\s*\{/g,'').replace(/^\s*}\s*$/gm,'')
    .replace(/data-signed-in=.*$/m,`data-signed-in="${signed}"`).replace(/data-service-category-count=.*$/m,'data-service-category-count="10"')
    .replace(/data-history-owner=.*$/m,`data-history-owner="${signed?'42':'guest'}"`).replace(/data-report-url=.*$/m,'data-report-url="/Reports">')
    .replace(/>@\(User.Identity[^\n]+?<\/a>/,'>Open Safety &amp; Reports</a>');
   return route.fulfill({contentType:'text/html',body:`<html lang="en"><head><meta charset="utf-8"></head><body>${partial}</body></html>`});
  });
  async function load(){await page.goto('http://help.test/Tracking');await page.addStyleTag({content:fs.readFileSync('wwwroot/css/task-help.css','utf8')});await page.addScriptTag({content:fs.readFileSync('wwwroot/js/landing-help.js','utf8')});await page.locator('.task-help-launch').click();}
  async function ask(q){await page.locator('#task-help-input').fill(q);await page.locator('#task-help-question button').click();await page.waitForFunction(()=>!document.querySelector('#task-help-question button').disabled);}
  await load();
  await page.locator('[data-topic="post"]').click();assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/FindPost?mode=post');
  await page.locator('[data-help-topics-toggle]').click();assert(await page.locator('.task-help-topics').isVisible());
  await ask('Hello!');assert.match(await page.locator('.assistant').last().innerText(),/Hi!/);assert.equal(apiCalls,0);
  await ask('salamat po');assert.match(await page.locator('.assistant').last().innerText(),/Walang anuman/);
  await ask('sige');assert.match(await page.locator('.assistant').last().innerText(),/susunod na hakbang/);assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/FindPost?mode=post');
  await ask('Filipino please');assert.match(await page.locator('.assistant').last().innerText(),/maaari kang magtanong/i);
  await ask('hi');assert.match(await page.locator('.assistant').last().innerText(),/Kumusta/);
  await ask('你好');assert.match(await page.locator('.assistant').last().innerText(),/こんにちは/);assert.equal(apiCalls,1);
  await ask('kunichiwa');assert.match(await page.locator('.assistant').last().innerText(),/こんにちは/);assert.equal(apiCalls,2);
  assert.equal(await page.locator('.assistant').last().getAttribute('lang'),'ja');
  assert.equal(await page.locator('#task-help-language-select').count(),0);
  await ask('English please');assert.match(await page.locator('.assistant').last().innerText(),/ask in English/);
  await ask('hello paano magpost ng task');assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/FindPost?mode=post');assert.equal(apiCalls,2);
  await ask('English');
  await ask('How do I request admin review?');assert.equal(await page.locator('.visitor').filter({hasText:'How do I request admin review?'}).count(),1);
  assert.match(await page.locator('.assistant').last().innerText(),/24 hours/);assert.equal(apiCalls,2);
  await ask('How can I cancel a job?');assert.match(await page.locator('.assistant').last().innerText(),/does not immediately cancel/);
  await ask('How do I change schedule?');assert.match(await page.locator('.assistant').last().innerText(),/both participants/);
  await ask('How to see service ratings?');assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Reviews');
  await ask('paano pag hindi mabasa ang id?');assert.match(await page.locator('.assistant').last().innerText(),/manual review/);
  await ask('how many available freelancers?');assert.equal(providerCalls,1);assert.equal(await page.locator('.visitor').filter({hasText:'how many available freelancers?'}).count(),1);
  for (const question of ['sino ung magaling na freelancer','sino ang pinakamagaling na freelancer','who is the best freelancer','leaderboard']) {
   await ask(question);const answer=await page.locator('.assistant').last().innerText();
   assert.match(answer,/Test Freelancer/);assert.match(answer,/4\.8\/5 \(12 reviews\)/);assert.equal(apiCalls,2);
  }
  assert.equal(providerCalls,5);
  const before=await page.locator('.visitor').count();await ask('my OTP is 123456');assert.equal(await page.locator('.visitor').count(),before);assert.equal(apiCalls,2);
  await ask('Makananu nung meloku ko ng milyari kanta');
  assert.match(await page.locator('.assistant').last().innerText(),/client, freelancer, o bayad/);
  assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Reports');
  await ask('Makananu kung cancel ing task');assert.match(await page.locator('.assistant').last().innerText(),/client, freelancer, o bayad/);
  for (const question of ['Ninu ing masanting a freelancer?', 'Quel est le meilleur prestataire?']) {
    await ask(question);const answer=await page.locator('.assistant').last().innerText();
    assert.match(answer,/Test Freelancer/);assert.doesNotMatch(answer,/INVENTED/);
  }
  fail=true;await ask('Makananu nung meloku ko ng milyari kanta');
  assert.match(await page.locator('.assistant').last().innerText(),/Kung ang ibig mong sabihin/);
  assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Reports');
  await ask('A button stopped responding');assert(await page.locator('.task-help-topics').isVisible());assert.match(await page.locator('.assistant').last().innerText(),/Help topics/);
  assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Reports');
  await page.evaluate(()=>{document.documentElement.lang='fil';dispatchEvent(new Event('site-language-changed'));});
  assert.equal(await page.locator('[data-help-topics-toggle]').textContent(),'Mga paksa ng tulong');
  assert.equal(await page.locator('[data-topic="completionFollowUp"]').textContent(),'Follow-up sa pagkumpleto');
  assert.match(await page.locator('#task-help-report').textContent(),/^Buksan/);
  fs.mkdirSync('obj/task-help-flow-previews',{recursive:true});
  for(const theme of ['light','dark']){await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.screenshot({path:`obj/task-help-flow-previews/${theme}.png`});}
  signed=false;await load();await ask('How do I post a task?');assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Login');
  await ask('How long until resend code?');assert.match(await page.locator('.assistant').last().innerText(),/10 seconds/);
  assert.equal(await page.locator('#task-help-report').getAttribute('href'),'/Login');
  assert.deepEqual(errors,[]);console.log('PASS: one message per send, one provider lookup, local help without API, next-step links, guest sign-in, completion/cancel/reschedule/ratings/ID/OTP guidance, sensitive input exclusion, unavailable lookup fallback, Filipino and mobile dark/light. Mock requests only.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
