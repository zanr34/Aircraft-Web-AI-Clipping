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
    const mobile = window.matchMedia('(max-width: 700px)').matches;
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
            {yPercent:0,opacity:1,duration:.65,stagger:.28,ease:'none',immediateRender:true});
          ScrollTrigger.create({trigger:heading,animation:reveal,start:mobile?'clamp(top 88%)':'clamp(top 90%)',end:'clamp(top 56%)',scrub:.4});
        }
      });
      // Animate each content block at its own viewport position, not the entire grid.
      const blocks=document.querySelectorAll('.landing main .grid > article,.landing .workflow > li,.landing main > section:not(.hero) > p,.landing main > section:not(.hero) > a.button,.landing .hero-copy > p,.landing .hero-copy > .actions,.landing footer > *');
      blocks.forEach(el=>{
        const card=el.matches('article,.workflow > li');
        const animation=gsap.timeline({paused:true});
        animation.fromTo(el,{y:card?36:22,opacity:card?.16:.25,scale:card?.98:1},
          {y:0,opacity:1,scale:1,duration:1,ease:'power2.out',immediateRender:true});
        ScrollTrigger.create({trigger:el,animation,start:'clamp(top 94%)',end:'clamp(top 65%)',scrub:.35});
      });
      // Preview container preserves its existing 3D rotation; animate the inner UI.
      document.querySelectorAll('.hero .preview-head,.hero .mock-toolbar,.hero .mini-panel,.hero .mini-video,.hero .tracks > div').forEach(el=>{
        gsap.fromTo(el,{y:18,opacity:.25},{y:0,opacity:1,duration:.8,ease:'power2.out',
          scrollTrigger:{trigger:el,start:'clamp(top 94%)',end:'clamp(top 68%)',scrub:.3}});
      });
      document.querySelectorAll('.hero .tracks i').forEach(el=>{
        gsap.fromTo(el,{scaleX:.2},{scaleX:1,transformOrigin:'left center',ease:'none',
          scrollTrigger:{trigger:el,start:'clamp(top 95%)',end:'clamp(top 65%)',scrub:.3}});
      });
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
