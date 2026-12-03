/* the Anki demo: hover shows a thin bar under it, drag or click to rewind or skip ahead */
(function(){
  var drag = null;
  function anims(box){ try { return box.getAnimations({ subtree:true }).filter(function(a){ return a.effect && a.effect.getTiming; }); } catch(e){ return []; } }
  function dur(list){ var d = 0; list.forEach(function(a){ var t = a.effect.getTiming(); if (typeof t.duration === 'number') d = Math.max(d, t.duration); }); return d || 16000; }
  function seek(box, x){ var bar = box.querySelector('.akscrub'), r = bar.getBoundingClientRect(), f = Math.min(1, Math.max(0, (x - r.left) / r.width)), list = anims(box), D = dur(list), base = list.length ? Math.floor((list[0].currentTime || 0) / D) * D : 0;
    list.forEach(function(a){ try { a.currentTime = base + f * D; } catch(e){} }); paint(box, f); }
  function paint(box, f){ var fl = box.querySelector('.akfill'), kn = box.querySelector('.akknob'); if (fl) fl.style.width = (f * 100) + '%'; if (kn) kn.style.left = (f * 100) + '%'; }
  function tick(){ document.querySelectorAll('.ak:hover, .ak.scrubbing').forEach(function(box){ if (drag && drag.box === box) return; var list = anims(box); if (!list.length) return; var D = dur(list); paint(box, ((list[0].currentTime || 0) % D) / D); }); requestAnimationFrame(tick); }
  requestAnimationFrame(tick);
  document.addEventListener('pointerdown', function(e){ var bar = e.target.closest && e.target.closest('.akscrub'); if (!bar) return; e.preventDefault(); var box = bar.closest('.ak'); drag = { box:box, id:e.pointerId }; box.classList.add('scrubbing'); anims(box).forEach(function(a){ a.pause(); }); try { bar.setPointerCapture(e.pointerId); } catch(z){} seek(box, e.clientX); });
  document.addEventListener('pointermove', function(e){ if (drag && e.pointerId === drag.id) seek(drag.box, e.clientX); });
  function end(e){ if (!drag || e.pointerId !== drag.id) return; var box = drag.box; drag = null; box.classList.remove('scrubbing'); anims(box).forEach(function(a){ a.play(); }); }
  document.addEventListener('pointerup', end); document.addEventListener('pointercancel', end);
})();
