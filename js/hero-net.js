/* Vanta NET is decorative and confined to the AirCraft landing hero. */
(() => {
  'use strict';
  const el = document.getElementById('heroNet');
  if (!el) return;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const compact = matchMedia('(max-width: 700px)');
  let effect = null, failed = false, inRange = true, pageActive = true;
  function destroy() {
    if (effect) {
      const old=effect;effect=null;
      try { old.destroy(); } catch (_) {}
    }
    el.querySelectorAll('canvas').forEach(canvas => canvas.remove());
    el.style.removeProperty('background');
    el.dataset.net = 'static';
  }
  function start() {
    if (effect || failed || motion.matches || document.hidden || !inRange || !pageActive) return;
    if (!window.THREE || !window.VANTA || typeof window.VANTA.NET !== 'function') return;
    try {
      // Check WebGL before creating Vanta's renderer.
      const probe = document.createElement('canvas');
      const gl = probe.getContext('webgl2') || probe.getContext('webgl');
      if (!gl) { failed = true; return; }
      // Release this temporary probe; the actual Vanta renderer owns its context.
      const lose = gl.getExtension('WEBGL_lose_context');
      if (lose) lose.loseContext();
      const mobile = compact.matches;
      effect = window.VANTA.NET({
        el, THREE:window.THREE,
        mouseControls:!mobile, touchControls:false, gyroControls:false,
        minHeight:160, minWidth:200, scale:1.5, scaleMobile:2,
        color:0x10b981, backgroundColor:0x070c16,
        points:mobile?6:9, maxDistance:mobile?17:21,
        spacing:mobile?23:19, showDots:true
      });
      const canvas = el.querySelector('canvas');
      if (!canvas || !effect || !effect.renderer) throw new Error('No WebGL renderer');
      canvas.setAttribute('aria-hidden','true');
      const ownerEffect=effect;
      canvas.addEventListener('webglcontextlost', () => { if(effect!==ownerEffect)return;failed = true; destroy(); }, {once:true});
      el.dataset.net = 'active';
    } catch (_) {
      failed = true;
      destroy();
    }
  }
  function sync() { if (motion.matches || document.hidden || !inRange || !pageActive) destroy(); else start(); }
  function resizeMode() { destroy(); sync(); }
  motion.addEventListener('change', sync);
  compact.addEventListener('change', resizeMode);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pagehide', () => {pageActive=false;destroy();});
  window.addEventListener('pageshow', () => {pageActive=true;sync();});
  if ('IntersectionObserver' in window) {
    const observer=new IntersectionObserver(entries=>{inRange=entries[0].isIntersecting;sync();},{rootMargin:'140px 0px'});
    observer.observe(el);
  }
  el.dataset.net = 'static';
  sync();
})();
