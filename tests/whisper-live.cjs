const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.AIRCRAFT_WHISPER_TEST_URL||'https://zanr34.github.io/Aircraft-Web-AI-Clipping/browser-studio.html';
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.AIRCRAFT_BROWSER_EXECUTABLE});
 try{
  const page=await browser.newPage({acceptDownloads:true,viewport:{width:1280,height:800},reducedMotion:'reduce'});
  page.on('pageerror',e=>console.log('Browser error:',e.message));
  page.on('requestfailed',r=>console.log('Failed request:',r.url().split('?')[0],r.failure()?.errorText));
  await page.goto(url+'?test='+Date.now(),{waitUntil:'load',timeout:60000});
  await page.locator('#file').setInputFiles(process.env.AIRCRAFT_SPEECH_FILE||'/tmp/aircraft-speech.webm');
  await page.locator('#autoCaption').waitFor({state:'visible'});
  await page.waitForFunction(()=>!document.getElementById('autoCaption').disabled,{},{timeout:20000});
  await page.locator('#language').selectOption(process.env.AIRCRAFT_SPEECH_LANGUAGE||'english');
  await page.locator('#autoCaption').click();
  const deadline=Date.now()+300000;
  let done=false;
  while(Date.now()<deadline){
   const state=await page.evaluate(()=>({running:!document.getElementById('stopAnalysis').hidden,caption:document.getElementById('transcriptStatus').textContent,status:document.getElementById('aiStatus').textContent,text:document.getElementById('transcript').value}));
   console.log('Whisper:',state.caption,state.status);
   if(!state.running){
    assert.match(state.caption,/Whisper selesai/,JSON.stringify(state));
    assert.match(state.text,process.env.AIRCRAFT_SPEECH_LANGUAGE==='indonesian'?/\b(halo|video|uji|tes|ini|suara)\b/i:/\b(hello|video|caption|test)\b/i,'Expected recognizable words in actual model transcript');
    assert.ok(state.text.trim().length>5);
    done=true;break;
   }
   await new Promise(r=>setTimeout(r,4000));
  }
  assert.ok(done,'Actual inference timed out');
  assert.ok(await page.locator('#downloadSrt').isEnabled(),'Timestamped captions required');
  const pending=page.waitForEvent('download');
  await page.locator('#downloadSrt').click();
  const file=await pending;
  assert.equal(file.suggestedFilename(),'AirCraft.srt');
  assert.equal(await file.failure(),null);
  if(process.env.AIRCRAFT_SRT_TEST_PATH)await file.saveAs(process.env.AIRCRAFT_SRT_TEST_PATH);
  console.log('LIVE Whisper inference, timestamped caption and SRT download passed.');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});