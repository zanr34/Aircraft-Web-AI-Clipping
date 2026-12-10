const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const url=process.env.AIRCRAFT_MOTION_TEST_URL||'http://127.0.0.1:8765/';
// Avoid waitForFunction's eval-based polling: production CSP intentionally blocks unsafe-eval.
async function eventually(page,fn,label,timeout=12000){
  const end=Date.now()+timeout;
  while(Date.now()<end){
    if(await page.evaluate(fn))return;
    await new Promise(resolve=>setTimeout(resolve,100));
  }
  throw new Error('Timed out: '+label);
}
(async()=>{
  const browser=await chromium.launch({headless:true,args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror',e=>errors.push(e.message));
    await page.goto(url,{waitUntil:'load'});
    await eventually(page,()=>!!(window.gsap&&window.ScrollTrigger&&document.querySelector('.hero h1 .motion-word')),'GSAP setup');
    assert.equal(await page.locator('.hero h1 .motion-word').count(),5);
    assert.equal(await page.locator('.hero h1').getAttribute('aria-label'),'Klip terbaik. Tanpa proses rumit.');
    assert.equal(await page.locator('.hero h1 .accent .motion-word').count(),3);
    await eventually(page,()=>Array.from(document.querySelectorAll('.hero h1 .motion-word')).every(e=>Number(getComputedStyle(e).opacity)>.98),'hero reveal');
    assert.ok(await page.evaluate(()=>window.THREE&&typeof window.VANTA?.NET==='function'));
    await eventually(page,()=>document.querySelector('#heroNet').dataset.net==='active','Vanta canvas');
    assert.equal(await page.locator('#heroNet canvas').count(),1);
    assert.equal(await page.locator('#heroNet').getAttribute('aria-hidden'),'true');
    const section=page.locator('#technology h2');
    assert.equal(await section.locator('.motion-word').count(),2);
    await page.evaluate(()=>{window.scrollTo({top:0,behavior:'instant'});window.ScrollTrigger.refresh();});
    await eventually(page,()=>{const h=document.querySelector('#technology h2');const st=window.ScrollTrigger.getAll().find(t=>t.trigger===h);return st&&st.progress===0&&Array.from(h.querySelectorAll('.motion-word')).every(e=>Number(getComputedStyle(e).opacity)<.1);},'offscreen heading');
    await section.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await eventually(page,()=>Array.from(document.querySelectorAll('#technology h2 .motion-word')).every(e=>Number(getComputedStyle(e).opacity)>.98),'section scroll reveal');
    await eventually(page,()=>document.querySelector('#heroNet').dataset.net==='static','offscreen Vanta cleanup');
    assert.equal(await page.locator('#heroNet canvas').count(),0);
    assert.ok(await page.locator('#scrollProgress').evaluate(e=>new DOMMatrix(getComputedStyle(e).transform).a>.1));
    await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}));
    await eventually(page,()=>document.querySelector('#heroNet').dataset.net==='active','Vanta reactivation');
    await eventually(page,()=>Array.from(document.querySelectorAll('#technology h2 .motion-word')).every(e=>Number(getComputedStyle(e).opacity)<.1),'reverse reveal');
    await page.emulateMedia({reducedMotion:'reduce'});
    await eventually(page,()=>document.querySelector('#heroNet').dataset.net==='static'&&!document.querySelector('.motion-word'),'reduced motion cleanup');
    assert.equal(await page.locator('#heroNet canvas').count(),0);
    assert.equal(errors.length,0,errors.join('\n'));
    await page.close();
    const reduced=await browser.newPage({reducedMotion:'reduce'});
    await reduced.goto(url,{waitUntil:'load'});
    assert.equal(await reduced.locator('.motion-word').count(),0);
    assert.equal(await reduced.locator('#heroNet canvas').count(),0);
    assert.match(await reduced.locator('h1').innerText(),/Klip terbaik/);
    await reduced.close();
    const fallback=await browser.newPage();
    await fallback.route('**/js/vendor/**',r=>r.abort());
    await fallback.goto(url,{waitUntil:'load'});
    assert.equal(await fallback.locator('.motion-word').count(),0);
    assert.ok(await fallback.locator('h1').isVisible());
    assert.equal(await fallback.locator('#heroNet canvas').count(),0);
    await fallback.close();
    const noGL=await browser.newPage();
    await noGL.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type.startsWith('webgl')||type==='experimental-webgl')return null;return old.call(this,type,...args);};});
    await noGL.goto(url,{waitUntil:'load'});
    assert.equal(await noGL.locator('#heroNet').getAttribute('data-net'),'static');
    assert.equal(await noGL.locator('#heroNet canvas').count(),0);
    await noGL.close();
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto(url,{waitUntil:'load'});
    await eventually(mobile,()=>!!document.querySelector('.hero h1 .motion-word'),'mobile headings');
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
    await eventually(mobile,()=>Array.from(document.querySelectorAll('.hero-copy > p,.hero-copy > .actions')).every(e=>Number(getComputedStyle(e).opacity)>.98),'hero copy and CTA finish at initial scroll');
    assert.ok(await mobile.evaluate(()=>scrollY===0));
    const late=mobile.locator('#features article').last();
    await eventually(mobile,()=>{const el=document.querySelector('#features article:last-child');const st=ScrollTrigger.getAll().find(t=>t.trigger===el);const p=Number(getComputedStyle(el).opacity);return !!st&&st.progress===0&&p>=.69&&p<.99;},'independent mobile card before scroll');
    await late.evaluate(e=>{const st=ScrollTrigger.getAll().find(t=>t.trigger===e);window.scrollTo({top:st.start+12,behavior:'instant'});});
    await eventually(mobile,()=>Number(getComputedStyle(document.querySelector('#features article:last-child')).opacity)>.98,'mobile card fully revealed without further scroll');
    await eventually(mobile,()=>Array.from(document.querySelectorAll('.hero-copy > p,.hero-copy > .actions')).every(e=>Number(getComputedStyle(e).opacity)>.98),'hero copy stays bright after scroll');
    assert.ok(await mobile.evaluate(()=>getComputedStyle(document.body,'::after').backgroundImage.includes('radial-gradient')));
    console.log('Landing motion smoke tests passed.');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
