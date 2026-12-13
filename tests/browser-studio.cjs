const playwright=require('playwright');
const engine=process.env.AIRCRAFT_TEST_BROWSER||'chromium';
const assert=require('node:assert/strict');
(async()=>{
 const browser=await playwright[engine].launch({headless:true,executablePath:process.env.AIRCRAFT_BROWSER_EXECUTABLE});
 try{
  const page=await browser.newPage({viewport:{width:390,height:844},reducedMotion:'reduce',acceptDownloads:true});
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(process.env.AIRCRAFT_PUBLIC_TEST_URL||'http://127.0.0.1:8766/',{waitUntil:'load',timeout:60000});
  await page.getByRole('link',{name:'Buka Studio',exact:true}).click();
  assert.ok(page.url().endsWith('/browser-studio.html'));
  await page.locator('#sample').click();
  await page.locator('#source').filter({hasText:'Video contoh'}).waitFor();
  await page.waitForFunction(()=>document.querySelector('#video').readyState>=1||document.querySelector('#video').error);
  console.log(engine,await page.locator('#video').evaluate(v=>({duration:v.duration,width:v.videoWidth,recorder:typeof MediaRecorder,canvasCapture:typeof HTMLCanvasElement.prototype.captureStream,exportStatus:document.querySelector('#status').textContent})));
  assert.equal(await page.locator('#export').isEnabled(),true,await page.locator('#status').innerText());
  await page.locator('#start').fill('');
  assert.equal(await page.locator('#autoCaption').isEnabled(),false);
  assert.equal(await page.locator('#export').isEnabled(),false);
  await page.locator('#start').fill('0');
  assert.equal(await page.locator('#autoCaption').isEnabled(),true);
  await page.locator('#autoClip').click();
  await page.waitForFunction(()=>!document.querySelector('#autoClip').disabled,null,{timeout:90000});
  assert.ok(await page.locator('#candidates button').count(),await page.locator('#aiStatus').innerText());
  await page.locator('#candidates button').first().click();
  assert.match(await page.locator('#candidates button').first().innerText(),/skor klip (?:100|[0-9]{1,2})\/100/);
  await page.locator('#reframe').selectOption('smart');
  for(const [template,color] of [['clean','rgb(255, 255, 255)'],['bold','rgb(255, 226, 106)'],['emerald','rgb(117, 242, 192)']]){
    await page.locator('#template').selectOption(template);
    assert.equal(await page.locator('#captionPreview').evaluate(el=>getComputedStyle(el).color),color);
  }
  await page.locator('#transcript').fill('Kamera kamera merekam video. Bagaimana hasilnya?');
  await page.locator('#reviewText').click();
  assert.match(await page.locator('#textReview').innerText(),/kamera/);
  await page.locator('#graphic').click();
  assert.equal(await page.locator('#graphicPreview').isVisible(),true);
  await page.locator('#start').fill('0');
  await page.locator('#end').fill('2');
  await page.locator('#start').fill('1');
  await page.locator('#end').fill('3');
  await page.locator('#importSrt').setInputFiles({name:'test.srt',mimeType:'text/plain',buffer:Buffer.from('1\n00:00:00,000 --> 00:00:01,500\nHalo AirCraft\n')});
  await page.locator('#downloadSrt').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.getElementById('downloadSrt').disabled);
  if(process.env.AIRCRAFT_TEST_ROUNDTRIP==='1'){
    await page.locator('#cueText').fill('Halo dari AirCraft');
    await page.locator('#saveCue').click();
  }
  const subtitlePromise=page.waitForEvent('download');
  await page.locator('#downloadSrt').click();
  const subtitle=await subtitlePromise;
  const path=await subtitle.path();
  assert.match(require('node:fs').readFileSync(path,'utf8'),/00:00:00,000 --> 00:00:01,500/);
  if(process.env.AIRCRAFT_TEST_ROUNDTRIP==='1')assert.match(require('node:fs').readFileSync(path,'utf8'),/Halo dari AirCraft/);
  await page.locator('#clearCaptions').click();
  assert.equal(await page.locator('#downloadSrt').isEnabled(),false);
  await page.locator('#quality').selectOption('720');
  await page.locator('#start').fill('0');
  await page.locator('#end').fill('2');
  await page.locator('#caption').fill('AirCraft demo');
  await page.locator('#export').click();
  await page.waitForFunction(()=>!document.querySelector('#export').disabled,null,{timeout:90000});
  assert.ok(await page.locator('#download').isVisible(),await page.locator('#status').innerText());
  const download=page.waitForEvent('download');
  await page.locator('#download').click();
  const d=await download;
  assert.match(d.suggestedFilename(),/^AirCraft-clip\.(mp4|webm)$/);
  assert.equal(await d.failure(),null);
  if(process.env.AIRCRAFT_EXPORT_TEST_PATH)await d.saveAs(process.env.AIRCRAFT_EXPORT_TEST_PATH);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+2));
  await page.locator('#sample').click();
  await page.waitForFunction(()=>!document.getElementById('autoClip').disabled);
  assert.equal(await page.locator('#graphicPreview').isVisible(),false,'new source clears old B-roll');
  assert.equal(await page.locator('#candidates button').count(),0);
  assert.equal(errors.length,0,errors.join('\n'));
  if(process.env.AIRCRAFT_TEST_ROUNDTRIP==='1'){
    const exportedPath=await d.path();
    await page.locator('#file').setInputFiles({name:d.suggestedFilename(),mimeType:d.suggestedFilename().endsWith('mp4')?'video/mp4':'video/webm',buffer:require('node:fs').readFileSync(exportedPath)});
    await page.waitForFunction(()=>document.querySelector('#video').currentSrc.startsWith('blob:')&&!document.querySelector('#export').disabled);
    const duration=await page.locator('#video').evaluate(v=>v.duration);
    assert.ok(duration>=1.5&&duration<=2.5,'Reopened export duration '+duration);
    const scrubber=page.getByRole('slider',{name:/Posisi video/});
    await scrubber.focus();
    await scrubber.press('Home');
    await scrubber.press('ArrowRight');
    await page.locator('#markIn').click();
    assert.equal(Number(await page.locator('#start').inputValue()),0.1);
    await scrubber.press('End');
    await scrubber.press('ArrowLeft');
    await page.locator('#markOut').click();
    assert.ok(Number(await page.locator('#end').inputValue())<duration);
    console.log(engine,'reopened export, keyboard timeline and clip marks passed. Duration',duration);
  }
  assert.deepEqual(errors,[]);
  console.log('Browser Studio: internal navigation, sample load, caption, real export and download passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});