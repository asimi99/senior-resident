/* Home video: plays muted once 60% is on screen. Controls live in their own bar under the video, never over it. */
(function(){
  function fmt(t){ t = Math.max(0, Math.round(t || 0)); return Math.floor(t/60) + ':' + ('0' + t%60).slice(-2); }
  function wire(box){
    if (box.dataset.wired) return; box.dataset.wired = '1';
    var v = box.querySelector('video'), tr = box.querySelector('.vtrack'), fill = box.querySelector('.vfill'), tm = box.querySelector('.vtime'), userPaused = false;
    v.controls = false;
    function sync(){ box.classList.toggle('playing', !v.paused); box.classList.toggle('muted', v.muted); }
    function prog(){ var d = v.duration || 0; fill.style.width = (d ? v.currentTime / d * 100 : 0) + '%'; tm.textContent = fmt(d ? d - v.currentTime : 0); }
    ['play','pause','volumechange','ended'].forEach(function(e){ v.addEventListener(e, sync); });
    ['timeupdate','loadedmetadata','seeked'].forEach(function(e){ v.addEventListener(e, prog); });
    function toggle(){ if (v.paused){ userPaused = false; v.play(); } else { v.pause(); userPaused = true; } }
    box.querySelector('.hm-video').addEventListener('click', function(){ if (v.paused){ v.muted = false; toggle(); } else if (v.muted) v.muted = false; else toggle(); });
    box.querySelector('.vpp').addEventListener('click', function(){ if (v.paused) v.muted = false; toggle(); });
    box.querySelector('.vmute').addEventListener('click', function(){ v.muted = !v.muted; if (!v.muted && v.paused) v.play(); });
    box.querySelector('.vfs').addEventListener('click', function(){ var f = v.requestFullscreen || v.webkitEnterFullscreen || v.webkitRequestFullscreen; if (f){ v.muted = false; f.call(v); if (v.paused) v.play(); } });
    function seek(e){ var r = tr.getBoundingClientRect(), x = (e.touches ? e.touches[0].clientX : e.clientX) - r.left; if (v.duration) v.currentTime = Math.max(0, Math.min(1, x / r.width)) * v.duration; }
    var drag = false;
    tr.addEventListener('pointerdown', function(e){ drag = true; tr.setPointerCapture(e.pointerId); seek(e); });
    tr.addEventListener('pointermove', function(e){ if (drag) seek(e); });
    tr.addEventListener('pointerup', function(){ drag = false; });
    if ('IntersectionObserver' in window){
      new IntersectionObserver(function(es){ es.forEach(function(en){
        if (en.intersectionRatio >= 0.6){ if (v.paused && !userPaused && !v.ended) v.play().catch(function(){}); }
        else if (!v.paused && v.muted) v.pause();
      }); }, { threshold:[0, 0.6] }).observe(box);
    }
    sync(); prog();
  }
  function scan(){ document.querySelectorAll('[data-vid]').forEach(wire); }
  if (document.readyState !== 'loading') scan(); else document.addEventListener('DOMContentLoaded', scan);
  new MutationObserver(scan).observe(document.documentElement, { childList:true, subtree:true });
})();
