/* AirCraft landing typography — GSAP + ScrollTrigger. Progressive enhancement. */
(() => {
  'use strict';
  if (!document.body.classList.contains('landing') || !window.gsap || !window.ScrollTrigger) return;
  const gsap = window.gsap, ScrollTrigger = window.ScrollTrigger;
  gsap.registerPlugin(ScrollTrigger);

  // Preserve existing markup (e.g. accent span and line break) and natural wrapping.
  function splitHeading(heading) {
    const original = heading.innerHTML;
    const label = heading.textContent.replace(/\s+/g, ' ').trim();
    // textContent does not put a space at <br>; use rendered text for the accessible name.
    const accessible = heading.innerText.replace(/\s+/g, ' ').trim() || label;
    const oldLabel = heading.getAttribute('aria-label');
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    for (const node of nodes) {
      if (!node.nodeValue.trim()) continue;
      const fragment = document.createDocumentFragment();
      for (const part of node.nodeValue.split(/(\s+)/)) {
        if (!part) continue;
        if (/^\s+$/.test(part)) {
          fragment.append(document.createTextNode(part));
        } else {
          const mask = document.createElement('span');
          mask.className = 'motion-word-mask';
          mask.setAttribute('aria-hidden', 'true');
          const word = document.createElement('span');
          word.className = 'motion-word';
          word.textContent = part;
          mask.append(word);
          fragment.append(mask);
        }
      }
      node.replaceWith(fragment);
    }
    heading.setAttribute('aria-label', accessible);
    heading.classList.add('motion-ready');
    return () => {
      heading.innerHTML = original;
      if (oldLabel === null) heading.removeAttribute('aria-label');
      else heading.setAttribute('aria-label', oldLabel);
      heading.classList.remove('motion-ready');
    };
  }

  const media = gsap.matchMedia();
  media.add('(prefers-reduced-motion: no-preference)', () => {
    const restores = [];
    const context = gsap.context(() => {
    try {
      document.querySelectorAll('[data-scroll-title]').forEach(heading => {
        const restore = splitHeading(heading);
        restores.push(restore);
        const words = heading.querySelectorAll('.motion-word');
        if (!words.length) return;
        if (heading.closest('.hero')) {
          // Hero starts in the first viewport, so give it a short entrance.
          gsap.fromTo(words,
            {yPercent: 110, opacity: 0},
            {yPercent: 0, opacity: 1, duration: .75, stagger: .105, ease: 'power3.out',
              scrollTrigger: {trigger: heading, start: 'top 95%', once: true}});
        } else {
          // Scroll-linked reveal; moving back up also reverses the animation.
          const reveal = gsap.timeline({paused:true});
          reveal.fromTo(words,{yPercent:105,opacity:0},
            {yPercent:0,opacity:1,duration:.85,stagger:.18,ease:'none',immediateRender:true});
          ScrollTrigger.create({trigger:heading,animation:reveal,start:'clamp(top 95%)',end:'clamp(top 62%)',scrub:.3});
        }
      });
      // Secondary motion stays subtle; links remain visible and usable throughout.
      document.querySelectorAll('.landing main .grid').forEach(grid => {
        const cards=Array.from(grid.querySelectorAll(':scope > article'));
        if (!cards.length) return;
        gsap.fromTo(cards,{y:14,opacity:.72},{y:0,opacity:1,duration:.55,stagger:.055,ease:'power2.out',
          scrollTrigger:{trigger:grid,start:'top 92%',once:true}});
      });
      const tracks=document.querySelectorAll('.hero .tracks i');
      if (tracks.length) gsap.fromTo(tracks,{scaleX:.25},{scaleX:1,transformOrigin:'left center',duration:.85,stagger:.12,ease:'power2.out',
        scrollTrigger:{trigger:'.hero .preview',start:'top 95%',once:true}});
      const steps=document.querySelectorAll('.workflow li');
      if (steps.length) gsap.fromTo(steps,{y:10,opacity:.75},{y:0,opacity:1,duration:.5,stagger:.08,ease:'power2.out',
        scrollTrigger:{trigger:'.workflow',start:'top 95%',once:true}});
      const progress=document.getElementById('scrollProgress');
      if (progress) gsap.fromTo(progress,{scaleX:0},{scaleX:1,ease:'none',
        scrollTrigger:{start:0,end:()=>ScrollTrigger.maxScroll(window),scrub:true}});
      ScrollTrigger.refresh();
    } catch (error) {
      restores.reverse().forEach(restore => restore());
      console.warn('AirCraft motion disabled:', error);
    }
    });
    // Dispose only the animations owned by this landing page.
    return () => {context.revert();restores.reverse().forEach(restore => restore());};
  });
})();
