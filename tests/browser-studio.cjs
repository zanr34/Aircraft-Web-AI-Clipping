const {chromium}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:8766/');
  await page.getByRole('link',{name:'Buka Studio',exact:true}).click();
  assert.ok(page.url().endsWith('/browser-studio.html'));
  await page.locator('#sample').click();
  await page.waitForFunction(()=>!document.getElementById('export').disabled||document.getElementById('video').error!==null);
  assert.equal(await page.locator('#export').isEnabled(),true,await page.locator('#status').innerText());
  await page.locator('#autoClip').click();
  await page.locator('#candidates button').first().waitFor({state:'visible',timeout:25000});
  await page.locator('#candidates button').first().click();
  await page.locator('#transcript').fill('Kamera kamera merekam video. Bagaimana hasilnya?');
  await page.locator('#reviewText').click();
  assert.match(await page.locator('#textReview').innerText(),/kamera/);
  await page.locator('#graphic').click();
  assert.equal(await page.locator('#graphicPreview').isVisible(),true);
  await page.locator('#start').fill('0');
  await page.locator('#end').fill('2');
  await page.locator('#caption').fill('AirCraft demo');
  await page.locator('#export').click();
  await page.locator('#download').waitFor({state:'visible',timeout:25000});
  const download=page.waitForEvent('download');
  await page.locator('#download').click();
  const d=await download;
  assert.match(d.suggestedFilename(),/^AirCraft-clip\.(mp4|webm)$/);
  assert.equal(await d.failure(),null);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  assert.equal(errors.length,0,errors.join('\n'));
  console.log('Browser Studio: internal navigation, sample load, caption, real export and download passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});