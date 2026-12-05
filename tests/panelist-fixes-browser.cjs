const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium}=require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}}),errors=[];let posts=0,blocked=true;
  page.on('pageerror',e=>errors.push(e.message));
  await page.route('http://panel.test/**',async route=>{
   if(route.request().method()==='POST'){posts++;return route.fulfill({status:blocked?429:200,json:{success:!blocked,message:blocked?'Please wait 2 seconds before sending another message.':'Message sent.'}});}
   return route.fulfill({contentType:'text/html',body:`<meta name="viewport" content="width=device-width,initial-scale=1"><section class="messages-current"><div class="thread-messages"></div><form method="post" action="/Messages?handler=Send" class="thread-form"><input type="hidden" name="conversationId" value="7"><input type="hidden" name="taskId" value="42"><input type="hidden" name="__RequestVerificationToken" value="fixture-token"><textarea name="body" required></textarea><button type="submit">Send</button></form></section>${fs.readFileSync('Pages/Shared/_CompletionOptions.cshtml','utf8')}`});
  });
  await page.goto('http://panel.test/Messages');
  for(const file of ['messages-live.js','completion-photo.js'])await page.addScriptTag({content:fs.readFileSync('wwwroot/js/'+file,'utf8')});
  await page.locator('[name=body]').fill('Keep this draft');
  await page.evaluate(()=>{const f=document.querySelector('.thread-form');f.requestSubmit();f.requestSubmit();});
  await page.waitForFunction(()=>!document.querySelector('.thread-form button').disabled);
  assert.equal(posts,1,'Repeated click creates one in-flight request');
  assert.equal(await page.locator('[name=body]').inputValue(),'Keep this draft');
  assert.match(await page.locator('[data-send-feedback]').innerText(),/2 seconds/);
  blocked=false;await page.getByRole('button',{name:'Send',exact:true}).click();
  await page.waitForFunction(()=>!document.querySelector('.thread-form button').disabled);
  assert.equal(posts,2);assert.equal(await page.locator('[name=body]').inputValue(),'');
  await page.locator('.work-completion-options summary').click();
  const videoFile=page.locator('[name=video]');
  await videoFile.setInputFiles({name:'iphone.mov',mimeType:'video/quicktime',buffer:Buffer.from('synthetic-quicktime-fixture')});
  await page.locator('[data-completion-upload] video').evaluate(v=>v.dispatchEvent(new Event('error')));
  assert.equal(await videoFile.evaluate(e=>e.files.length),1,'Unpreviewable iPhone input is retained for server conversion');
  assert.match(await page.locator('.completion-upload-feedback').innerText(),/can still upload/);
  await page.locator('[data-completion-upload] video').evaluate(v=>{Object.defineProperty(v,'duration',{configurable:true,value:301});v.dispatchEvent(new Event('loadedmetadata'));});
  assert.equal(await videoFile.evaluate(e=>e.files.length),0);
  assert.match(await page.locator('.completion-upload-feedback').innerText(),/5 minutes/);
  assert.deepEqual(errors,[]);
  console.log('PASS: chat rejects spam without losing draft, prevents duplicate in-flight sends, successful send clears draft; iPhone MOV remains selected without browser preview, over-five-minute media blocked. Mock requests only.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
