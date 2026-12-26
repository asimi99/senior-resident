/* Video → Slides sample, in our own player. A short clip of the lecture loops without sound while the slides, the red bar and the time follow it.
   The clip is named in data-clip on .v-pl. If it is missing or can't play, a still picture with our own captions takes its place.
   It runs only while in view, or, in the homepage story, while its scene is on (box.live). Nothing can be clicked.
   The bar moves faster than real time, or it would look still on a three hour video. */
(function(){
  var box = document.querySelector('.v-mock'), pl = box && box.querySelector('.v-pl'); if (!pl) return;
  function data(k){ return +pl.getAttribute('data-' + k); }
  var FROM = data('from'), TO = data('to'), ALL = data('all'), clip = pl.getAttribute('data-clip'), v = null, seen = false, spent = 0, last = 0, drawn = 0;
  var face = pl.querySelector('.v-face'), cap = pl.querySelector('.v-cap'), bar = box.querySelector('.v-bar i'), time = box.querySelector('.v-time');
  var slides = [].slice.call(box.querySelectorAll('.v-sl')), lines = [].slice.call(box.querySelectorAll('.v-sl [data-t]'));
  function spare(){ if (face.getAttribute('src') !== face.getAttribute('data-spare')) face.src = face.getAttribute('data-spare'); }
  face.addEventListener('error', spare); if (face.complete && face.src && !face.naturalWidth && face.loading !== 'lazy') spare();
  if (!window.IntersectionObserver || (window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches)) return;

  function two(n){ return ('0' + Math.floor(n)).slice(-2); }
  function clock(s){ return Math.floor(s / 3600) + ':' + two(s % 3600 / 60) + ':' + two(s % 60); }
  function paint(part){                                                         // part: how far through the stretch, 0 to 1
    var t = FROM + part * (TO - FROM), on = lines[0], w = (FROM / ALL * 100 + part * 6).toFixed(2) + '%', c = clock(t) + ' / ' + clock(ALL);
    if (bar.style.width !== w) bar.style.width = w; if (time.textContent !== c) time.textContent = c;
    lines.forEach(function(l){ if (t >= +l.getAttribute('data-t')) on = l; });
    if (cap.textContent !== on.getAttribute('data-c')) cap.textContent = on.getAttribute('data-c');
    slides.forEach(function(s){ s.classList.toggle('on', s.contains(on)); });
  }
  var held = false, live = false;                                             // held: the homepage story decides when it runs
  function go(){ return held ? live : seen; }
  function step(now){
    if (!go()){ last = 0; return; }
    if (now - drawn > 60){
      if (last) spent += Math.min(250, now - last) / 1000; last = drawn = now;
      paint(v && v.duration ? Math.min(1, v.currentTime / v.duration) : (spent % (TO - FROM)) / (TO - FROM));
    }
    requestAnimationFrame(step);
  }
  function film(){
    if (!clip) return;
    if (!v){
      v = document.createElement('video'); v.muted = v.loop = v.playsInline = true; v.tabIndex = -1; v.preload = 'auto'; v.poster = clip.replace(/mp4/, 'webp');
      v.addEventListener('error', function(){ v.remove(); v = null; clip = ''; pl.classList.remove('film'); }); v.src = clip; pl.insertBefore(v, cap); pl.classList.add('film');   // the clip has its own captions
    }
    if (!go()) return v.pause();
    var p = v.play(); if (p && p.catch) p.catch(function(){});
  }
  function turn(){ if (go()) requestAnimationFrame(step); film(); }
  box.live = function(on, soon){ held = box.classList.contains('off'); if (live === on && (v || !soon)) return; live = on; turn(); };   // soon: load it, its scene is near
  new IntersectionObserver(function(e){
    var now = e[e.length - 1].intersectionRatio >= .5; if (now === seen) return;
    seen = now; if (!held) turn();
  }, { threshold:[0, .5] }).observe(pl);
})();
