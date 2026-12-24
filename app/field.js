/* The 3D view on the MSR dashboard: the last 14 days by hour, one bar per hour, height = AI replies.
   Plain canvas, no library. It only draws when something changes: new data, a drag, a hover, a resize.
   Field.set(days, onPick): days is oldest first, each { label, hours:[{ n, people }] x 24, now: hour or -1 } */
var Field = (function(){
  var box = document.createElement('div'); box.className = 'field';
  var cv = document.createElement('canvas'); cv.setAttribute('role', 'img'); box.appendChild(cv);
  var tip = document.createElement('div'); tip.className = 'ftip'; tip.hidden = true; box.appendChild(tip);
  var g = cv.getContext('2d'), DAYS = [], pick = null, W = 0, H = 0;
  var yaw = -0.36, pitch = 0.6, rise = 0, hover = null, hits = [], drag = null, raf = 0;
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var DZ = 1.15, TALL = 6, HRS = { 0:'12a', 6:'6a', 12:'noon', 18:'6p' };
  function hourName(h){ return (h % 12 || 12) + (h < 12 ? ' a.m.' : ' p.m.'); }
  /* bars fade toward the page colour with age: today is darkest, two weeks ago is palest */
  var PAGE = [236, 238, 239];
  function shade(c, k){ return 'rgb(' + c.map(function(v, i){ return Math.round(PAGE[i] + (v - PAGE[i]) * k); }).join(',') + ')'; }
  function cam(){
    var cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch), D = 62, zs = DAYS.length * DZ;
    function raw(x, y, z){ x -= 12; z -= zs / 2; var a = x * cy + z * sy, b = -x * sy + z * cy, depth = b * cp + y * sp, k = D / (D - depth); return [a * k, (b * sp - y * cp) * k, depth]; }
    var x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    [[0, 0], [24, 0], [0, zs], [24, zs]].forEach(function(c){ [0, TALL].forEach(function(y){ if (y && c[1]) return; var p = raw(c[0], y, c[1]); x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    var padX = 46, padT = 10, padB = 26, s = Math.min((W - padX * 2) / (x1 - x0), (H - padT - padB) / (y1 - y0));
    var ox = W / 2 - (x0 + x1) / 2 * s, oy = padT + (H - padT - padB) / 2 - (y0 + y1) / 2 * s;
    return function(x, y, z){ var p = raw(x, y, z); return [ox + p[0] * s, oy + p[1] * s, p[2]]; };
  }
  function poly(pts, fill){ g.beginPath(); g.moveTo(pts[0][0], pts[0][1]); for (var i = 1; i < pts.length; i++) g.lineTo(pts[i][0], pts[i][1]); g.closePath(); g.fillStyle = fill; g.fill(); }
  function draw(){
    raf = 0; if (!W || !H || !DAYS.length) return;
    var dpr = Math.min(2, window.devicePixelRatio || 1); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var P = cam(), max = 1, cells = []; hits = [];
    DAYS.forEach(function(d, z){ d.hours.forEach(function(c, x){ if (c.n > max) max = c.n; cells.push({ x:x, z:z, c:c, d:d, depth:P(x + .5, 0, z * DZ + .5)[2] }); }); });
    cells.sort(function(a, b){ return a.depth - b.depth; });
    var L = DAYS.length - 1, m = .14;
    /* floor first, so no tile is ever painted over a bar */
    cells.forEach(function(q){
      var x0 = q.x + m, x1 = q.x + 1 - m, z0 = q.z * DZ + m, z1 = q.z * DZ + 1 - m, on = hover && hover.x === q.x && hover.z === q.z, now = q.d.now === q.x;
      var ahead = q.d.now >= 0 && q.x > q.d.now;
      q.f = [P(x0, 0, z0), P(x1, 0, z0), P(x1, 0, z1), P(x0, 0, z1)]; q.b = [x0, x1, z0, z1];
      poly(q.f, now ? '#6fb591' : on ? '#b9bec3' : ahead ? '#e5e8e9' : '#dcdfe1');
      hits.push({ q:q, p:q.f });
    });
    cells.forEach(function(q){
      if (!q.c.n) return;
      var b = q.b, h = Math.max(.25, q.c.n / max * TALL) * rise, on = hover && hover.x === q.x && hover.z === q.z, now = q.d.now === q.x, age = on ? 1 : .45 + .55 * (q.z / L);
      var t = [P(b[0], h, b[2]), P(b[1], h, b[2]), P(b[1], h, b[3]), P(b[0], h, b[3])], f = q.f;
      var side = f[0][2] > f[1][2] ? [f[0], f[3], t[3], t[0]] : [f[1], f[2], t[2], t[1]], front = [f[3], f[2], t[2], t[3]];
      poly(side, now ? '#1d6b45' : shade([62, 68, 74], age));
      poly(front, now ? '#2f8c5f' : shade([98, 105, 112], age));
      poly(t, now ? '#69bd93' : shade([148, 155, 161], age));
      hits.push({ q:q, p:side }, { q:q, p:front }, { q:q, p:t });
    });
    g.font = '500 11px Inter, system-ui, sans-serif'; g.fillStyle = '#5d646b'; g.textBaseline = 'top'; g.textAlign = 'center';
    Object.keys(HRS).forEach(function(x){ var p = P(+x + .5, 0, DAYS.length * DZ + .7); g.fillText(HRS[x], p[0], p[1]); });
    g.textBaseline = 'middle'; g.textAlign = yaw < 0 ? 'left' : 'right';
    var lx = yaw < 0 ? 24.6 : -.6;
    DAYS.forEach(function(d, z){ if (z !== L && (L - z) % 4) return; var p = P(lx, 0, z * DZ + .5); g.fillStyle = z === L ? '#2a2e32' : '#5d646b'; g.fillText(d.label, p[0], p[1]); });
  }
  function ask(){ if (!raf) raf = requestAnimationFrame(draw); }
  function size(){ var w = box.clientWidth, h = box.clientHeight; if (!w || !h) return; var dpr = Math.min(2, window.devicePixelRatio || 1); if (w === W && h === H && cv.width === Math.round(w * dpr)) return; W = w; H = h; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); draw(); }
  function inside(pt, p){ var r = false; for (var i = 0, j = p.length - 1; i < p.length; j = i++) if ((p[i][1] > pt[1]) !== (p[j][1] > pt[1]) && pt[0] < (p[j][0] - p[i][0]) * (pt[1] - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) r = !r; return r; }
  function at(e){ var r = cv.getBoundingClientRect(), pt = [e.clientX - r.left, e.clientY - r.top]; for (var i = hits.length - 1; i >= 0; i--) if (inside(pt, hits[i].p)) return { q:hits[i].q, pt:pt }; return null; }
  function show(e){
    var a = at(e), q = a && a.q; hover = q ? { x:q.x, z:q.z } : null; cv.style.cursor = q && q.c.n ? 'pointer' : 'grab'; tip.hidden = !q;
    if (q){ tip.textContent = q.d.label + ', ' + hourName(q.x) + ': ' + (q.c.n ? q.c.n + (q.c.n === 1 ? ' reply, ' : ' replies, ') + q.c.people + (q.c.people === 1 ? ' person' : ' people') : 'nobody'); tip.style.left = Math.max(90, Math.min(W - 90, a.pt[0])) + 'px'; tip.style.top = Math.max(34, a.pt[1]) + 'px'; }
    ask();
  }
  cv.addEventListener('pointerdown', function(e){ drag = { x:e.clientX, y:e.clientY, yaw:yaw, pitch:pitch, far:0, touch:e.pointerType === 'touch' }; try { cv.setPointerCapture(e.pointerId); } catch (z) {} });
  cv.addEventListener('pointermove', function(e){
    if (!drag) return show(e);
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y; drag.far = Math.max(drag.far, Math.abs(dx) + Math.abs(dy)); if (drag.far < 5) return;
    tip.hidden = true; hover = null; cv.style.cursor = 'grabbing';
    yaw = Math.max(-1.1, Math.min(1.1, drag.yaw + dx * .006)); if (!drag.touch) pitch = Math.max(.3, Math.min(1.2, drag.pitch + dy * .005)); ask();
  });
  cv.addEventListener('pointerup', function(e){ var d = drag; drag = null; if (!d || d.far >= 5) return; show(e); var a = at(e); if (a && a.q.c.n && pick) pick(a.q.z, a.q.x); });
  cv.addEventListener('pointercancel', function(){ drag = null; });
  cv.addEventListener('pointerleave', function(){ if (drag) return; hover = null; tip.hidden = true; ask(); });
  if (window.ResizeObserver) new ResizeObserver(size).observe(box); else window.addEventListener('resize', size);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(ask);
  function grow(){ if (still || document.visibilityState !== 'visible'){ rise = 1; return draw(); } var t0 = performance.now(); (function step(t){ var k = Math.min(1, Math.max(0, (t - t0) / 700)); rise = 1 - Math.pow(1 - k, 3); draw(); if (k < 1) requestAnimationFrame(step); })(t0); }
  return {
    el:box, dragging:function(){ return !!drag; },
    set:function(days, onPick){ var first = !DAYS.length; DAYS = days; pick = onPick; var n = 0; days.forEach(function(d){ d.hours.forEach(function(c){ n += c.n; }); }); cv.setAttribute('aria-label', 'AI replies by hour over the last ' + days.length + ' days, ' + n + ' in total'); if (first) grow(); else ask(); }
  };
})();
