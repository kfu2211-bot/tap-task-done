const assert=require('node:assert/strict'), fs=require('node:fs');
const {chromium}=require('C:/Users/Mr_Jh/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
(async()=>{
 const browser=await chromium.launch({channel:'msedge',headless:true});
 try {
  const page=await browser.newPage({viewport:{width:390,height:844}}), errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  const razor=fs.readFileSync('Pages/IdentityVerification.cshtml','utf8');
  const editor=razor.slice(razor.indexOf('<details class="id-crop-editor"'),razor.indexOf('</details>',razor.indexOf('<details class="id-crop-editor"'))+10)
   .replace(/@foreach[\s\S]*?\n                    }/,['Left','Right','Top','Bottom'].map(e=>`<label>${e}<output id="crop${e}Value"></output></label><input id="crop${e}" type="range" min="0" max="35" value="0">`).join(''));
  await page.setContent(`<html><body class="verification-page"><main><input id="governmentId" type="file"><p id="governmentIdSelection"></p><section class="document-row">${editor}</section></main></body></html>`);
  await page.addStyleTag({content:fs.readFileSync('wwwroot/css/identity-selfie.css','utf8')});
  await page.addStyleTag({content:fs.readFileSync('wwwroot/css/account-theme.css','utf8')});
  await page.addStyleTag({content:'body{margin:12px;font:16px Arial}main{max-width:850px;margin:auto}.document-row{display:flex;flex-wrap:wrap}*{box-sizing:border-box}'});
  await page.addScriptTag({content:fs.readFileSync('wwwroot/js/identity-id-crop.js','utf8')});
  const png=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=800;c.height=500;const x=c.getContext('2d');x.fillStyle='#eee';x.fillRect(0,0,800,500);x.fillStyle='#126448';x.fillRect(100,70,600,360);x.fillStyle='#fff';x.font='24px Arial';x.fillText('SYNTHETIC TEST CARD',160,200);return c.toDataURL('image/png').split(',')[1];});
  await page.locator('#governmentId').setInputFiles({name:'test-card.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')});
  await page.locator('#idCropPreview').waitFor({state:'visible'});
  assert.equal(await page.locator('#idCropPreview').getAttribute('width'),'640');
  const box=await page.locator('#idCropPreview').boundingBox();
  await page.mouse.move(box.x+2,box.y+2);await page.mouse.down();await page.mouse.move(box.x+box.width*.1,box.y+box.height*.1);await page.mouse.up();
  assert.equal(await page.locator('#cropLeft').inputValue(),'10');
  assert.equal(await page.locator('#cropTop').inputValue(),'10');
  await page.locator('#resetIdCrop').click();
  await page.addScriptTag({content:fs.readFileSync('wwwroot/js/site-language-fil.js','utf8')});
  await page.evaluate(()=>{window.ttsTranslate=s=>window.TTS_FIL_LABELS[s]||s;});
  fs.mkdirSync('obj/identity-crop-previews',{recursive:true});
  for(const theme of ['light','dark']) {
   await page.evaluate(t=>document.documentElement.dataset.theme=t,theme);
   await page.screenshot({path:`obj/identity-crop-previews/${theme}.png`,fullPage:true});
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  }
  await page.locator('#rotateIdCrop').click();
  const size=await page.locator('#idCropPreview').evaluate(c=>[c.width,c.height]);assert(size[0]<size[1]);
  await page.locator('#cropLeft').fill('10');await page.locator('#cropLeft').dispatchEvent('input');
  assert.equal(await page.locator('#cropLeftValue').textContent(),'10%');
  await page.locator('#applyIdCrop').click();
  await page.waitForFunction(()=>document.querySelector('#governmentId').files[0].name==='cropped-id.jpg');
  const cropped=await page.locator('#governmentId').evaluate(async el=>{const b=await createImageBitmap(el.files[0]);return[b.width,b.height,el.files[0].type];});
  assert.deepEqual(cropped,[450,800,'image/jpeg']);
  await page.locator('#idCropEditor summary').click();await page.locator('#useOriginalId').click();
  assert.equal(await page.locator('#governmentId').evaluate(el=>el.files[0].name),'test-card.png');
  await page.locator('#governmentId').setInputFiles({name:'broken.jpg',mimeType:'image/jpeg',buffer:Buffer.from('invalid image')});
  await page.waitForFunction(()=>document.querySelector('#idCropMessage').textContent.includes('crop preview'));
  assert.match(await page.locator('#idCropMessage').textContent(),/Hindi mabuksan/);
  assert(await page.locator('#useOriginalId').isVisible());
  await page.locator('#governmentId').setInputFiles({name:'test.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-fixture')});
  await page.waitForFunction(()=>document.querySelector('#idCropMessage').textContent.includes('PDF'));
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);
  console.log('PASS: real crop canvas, rotation, keyboard trim, JPEG export, original restoration, corrupt-image/PDF recovery and mobile overflow. Synthetic files only.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
