/* Features. On a computer the features share one pinned stage: a feature rises into place, then leaves at the top as the next one follows.
   The motion is tied straight to the scroll position and, where the browser can (ViewTimeline), runs off the main thread, so it moves with the
   trackpad: no delay, no snapping, nothing scrolls the page by itself. Scrolling back runs it backwards.
   On phones each box grows into place as it arrives. With reduced motion the boxes just follow each other. */
(function(){
  var root = document.documentElement, run = document.querySelector('.fx-run'), stage = run && run.querySelector('.fx-stage'); if (!stage) return;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches, native = 'ViewTimeline' in window;
  var rail = stage.querySelector('.fx-rail'), names = [].slice.call(rail.querySelectorAll('a')), line = rail.querySelector('i');
  var items = [].slice.call(stage.querySelectorAll('.fx:not(.fx-end)')).map(function(x){ return { x:x, box:x.querySelector('.fx-box') }; }), last = items.length - 1;
  var a = stage.querySelector('.n-st.a'), b = stage.querySelector('.n-st.b'), pin = null, wide = 0, seg = 1, vh = 1, top0 = 0, now = -1, due = 0, moves = [];
  var TOP = 56, GO = .92, END = .1;                                    // the bar on top, how much of each step is travel (the rest is the short rest in place), and a little rest at the end

  function clamp(v){ return v < 0 ? 0 : v > 1 ? 1 : v; }
  function mild(u){ return u - .04 * Math.sin(2 * Math.PI * u); }   // close to even speed, just softer at both ends
  function pose(i, s){                                                   // where feature i is when the scroll stands at s, in steps
    var d = s - i, k, u;
    if (d < 0 && i){ k = clamp((d + GO) / GO); u = 1 - mild(k); return { y:vh * 1.02 * u, s:1 - .1 * u, r:-9 * u, o:clamp(k * 5) }; }
    k = i === last ? 0 : clamp((d - (1 - GO)) / GO); u = mild(k); return { y:-vh * 1.02 * u, s:1 - .1 * u, r:9 * u, o:clamp((1 - k) * 3) };
  }
  function css(p){ return 'perspective(1500px) translate3d(0,' + p.y.toFixed(1) + 'px,0) rotateX(' + p.r.toFixed(2) + 'deg) scale(' + p.s.toFixed(4) + ')'; }

  function ask(){ if (document.hidden) return setTimeout(ask, 1000); a.hidden = true; b.hidden = false; }
  function arrive(x){ if (x.classList.contains('go')) return; x.classList.add('go'); if (a && b && x.contains(a)) still ? ask() : setTimeout(ask, 4700); }
  function under(){ var n = names[Math.max(0, now)]; if (!n.offsetWidth) return; line.style.transform = 'translateX(' + n.offsetLeft + 'px) scaleX(' + n.offsetWidth / 100 + ')'; }
  function mark(i){                                                      // only when another feature takes over
    if (i === now) return; now = i;
    items.forEach(function(it, k){ it.x.classList.toggle('at', k === i); }); names.forEach(function(n, k){ n.classList.toggle('on', k === i); if (k === i) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current'); });
    under();
  }
  function frame(){
    due = 0; if (!pin) return;
    var s = (window.scrollY - top0) / seg;
    if (!native) items.forEach(function(it, i){ var p = pose(i, s); it.box.style.transform = css(p); it.box.style.opacity = p.o; });
    mark(Math.max(0, Math.min(last, Math.round(s - .04)))); if (s > -.4) arrive(items[now].x);   // a sample starts once its card is well in view
  }
  function ping(){ if (!due) due = requestAnimationFrame(frame); }
  function drop(){ moves.forEach(function(m){ m.cancel(); }); moves = []; items.forEach(function(it){ it.box.style.transform = it.box.style.opacity = ''; }); }
  function tie(){
    if (!native) return;
    if (pin){
      var all = last + END, N = Math.round(all * 24), line = new ViewTimeline({ subject:run, axis:'block', inset:[CSS.px(TOP), CSS.px(0)] });
      items.forEach(function(it, i){
        var f = []; for (var n = 0; n <= N; n++){ var p = pose(i, n / N * all); f.push({ transform:css(p), opacity:p.o, offset:n / N }); }
        moves.push(it.box.animate(f, { timeline:line, rangeStart:'contain 0%', rangeEnd:'contain 100%', fill:'both' }));
      });
      moves.push(items[0].x.animate([{ transform:'perspective(1500px) translate3d(0,40px,0) rotateX(-9deg) scale(.92)' }, { transform:'perspective(1500px) translate3d(0,0,0) rotateX(0deg) scale(1)' }], { timeline:new ViewTimeline({ subject:run, axis:'block', inset:[CSS.px(TOP), CSS.px(0)] }), rangeStart:'entry 0%', rangeEnd:'entry 100%', fill:'both' }));   // the first one straightens up as the page heading leaves
    } else items.forEach(function(it, i){ if (!i) return;
      moves.push(it.box.animate([{ transform:'translateY(56px) scale(.93)', opacity:.35 }, { transform:'none', opacity:1 }], { timeline:new ViewTimeline({ subject:it.x, axis:'block' }), rangeStart:'entry 0%', rangeEnd:'entry 60%', fill:'both' }));
    });
  }
  function to(i, how){ window.scrollTo({ top:top0 + i * seg, behavior:how || 'smooth' }); }
  function size(e){
    if (e && e.type === 'resize' && !pin && window.innerWidth === wide) return;       // a phone's address bar coming and going
    if (root.classList.contains('st-on')){ pin = false; drop(); return; }                // the laptop story is showing instead
    var on = !still && window.innerWidth > 1100 && window.innerHeight >= 600; wide = window.innerWidth; pin = on;
    root.classList.toggle('fx-pin', pin); drop(); run.style.height = '';
    if (pin){
      vh = stage.offsetHeight; seg = Math.round(vh * .96); top0 = run.offsetTop - TOP;
      run.style.height = Math.round(vh + (last + END) * seg) + 'px';
      now = -1; frame();
    }
    if (!still) tie();
  }
  function hash(how){ var i = items.map(function(it){ return '#' + it.x.id; }).indexOf(location.hash); if (i >= 0 && pin) to(i, how); }
  names.forEach(function(r, i){ r.addEventListener('click', function(e){ if (!pin) return; e.preventDefault(); history.replaceState(null, '', r.getAttribute('href')); to(i); }); });
  stage.addEventListener('focusin', function(e){ if (pin && e.target.matches(':focus-visible')) items.forEach(function(it, i){ if (i !== now && it.x.contains(e.target)){ stage.scrollTop = 0; to(i, 'instant'); } }); });  // keyboard only
  addEventListener('scroll', ping, { passive:true }); addEventListener('resize', size); addEventListener('hashchange', function(){ hash(); });
  if (window.IntersectionObserver) items.forEach(function(it){ new IntersectionObserver(function(e){ if (!pin && e[e.length - 1].isIntersecting) arrive(it.x); }, { threshold:.35 }).observe(it.box); });
  else items.forEach(function(it){ arrive(it.x); });
  size(); hash('instant'); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (pin) under(); });
})();
