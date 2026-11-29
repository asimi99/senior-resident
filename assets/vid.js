/* Home video: plays muted once 60% is on screen, a click anywhere plays, unmutes or pauses. */
(function(){
  function wire(box){
    if (box.dataset.wired) return; box.dataset.wired = '1';
    var v = box.querySelector('video'), sound = box.querySelector('.vsound'), userPaused = false;
    function sync(){ box.classList.toggle('playing', !v.paused); box.classList.toggle('muted', v.muted); }
    ['play','pause','volumechange','ended'].forEach(function(e){ v.addEventListener(e, sync); });
    box.addEventListener('click', function(e){
      if (e.target.closest('.vsound')){ v.muted = false; v.controls = true; if (v.paused) v.play(); return; }
      if (v.controls && e.target === v) return;
      if (v.paused){ v.muted = false; v.controls = true; userPaused = false; v.play(); }
      else if (v.muted){ v.muted = false; v.controls = true; }
      else { v.pause(); userPaused = true; }
    });
    if ('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ es.forEach(function(en){
        if (en.intersectionRatio >= 0.6){ if (v.paused && !userPaused && !v.ended) v.play().catch(function(){}); }
        else if (!v.paused && v.muted) v.pause();
      }); }, { threshold:[0, 0.6] }).observe(box);
    }
    sync();
  }
  function scan(){ document.querySelectorAll('[data-vid]').forEach(wire); }
  if (document.readyState !== 'loading') scan(); else document.addEventListener('DOMContentLoaded', scan);
  new MutationObserver(scan).observe(document.documentElement, { childList:true, subtree:true });
})();
