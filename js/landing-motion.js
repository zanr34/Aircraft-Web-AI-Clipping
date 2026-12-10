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
          gsap.set(words,{yPercent:105,opacity:0});
          gsap.to(words,
            {yPercent: 0, opacity: 1, duration: 1, stagger: .24, ease: 'none',
              scrollTrigger: {trigger: heading, start: 'top 95%', end: 'top 64%', scrub: .35, invalidateOnRefresh: true}});
        }
      });
      ScrollTrigger.refresh();
    } catch (error) {
      restores.reverse().forEach(restore => restore());
      console.warn('AirCraft motion disabled:', error);
    }
    // GSAP reverts its own tweens/triggers; restore original accessible markup.
    return () => restores.reverse().forEach(restore => restore());
  });
})();
