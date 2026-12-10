const {chromium} = require('playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({headless:true});
  try {
    const page = await browser.newPage({viewport:{width:1280,height:800},reducedMotion:'no-preference'});
    const errors=[];
    page.on('pageerror', e=>errors.push(e.message));
    await page.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
    await page.waitForFunction(()=>window.gsap && window.ScrollTrigger && document.querySelector('.hero h1 .motion-word'));
    assert.equal(await page.locator('.hero h1 .motion-word').count(),5);
    assert.equal(await page.locator('.hero h1').getAttribute('aria-label'),'Klip terbaik. Tanpa proses rumit.');
    assert.equal(await page.locator('.hero h1 .accent .motion-word').count(),3);
    const section=page.locator('#technology h2');
    const words=section.locator('.motion-word');
    assert.equal(await words.count(),2);
    assert.ok(await words.first().evaluate(e=>Number(getComputedStyle(e).opacity))<.1);
    await section.evaluate(e=>e.scrollIntoView({block:'center',behavior:'instant'}));
    await page.waitForFunction(()=>Array.from(document.querySelectorAll('#technology h2 .motion-word')).every(e=>Number(getComputedStyle(e).opacity)>.98));
    assert.equal(errors.length,0,errors.join('\n'));
    const reduced=await browser.newPage({reducedMotion:'reduce'});
    await reduced.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
    assert.equal(await reduced.locator('.motion-word').count(),0);
    assert.match(await reduced.locator('h1').innerText(),/Klip terbaik/);
    const fallback=await browser.newPage();
    await fallback.route('**/js/vendor/**',r=>r.abort());
    await fallback.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
    assert.equal(await fallback.locator('.motion-word').count(),0);
    assert.ok(await fallback.locator('h1').isVisible());
    const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
    await mobile.goto('http://127.0.0.1:8765/',{waitUntil:'load'});
    await mobile.waitForFunction(()=>document.querySelector('.hero h1 .motion-word'));
    assert.ok(await mobile.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+2));
    console.log('Landing motion smoke tests passed.');
  } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1;});
