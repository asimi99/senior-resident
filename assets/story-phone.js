/* The homepage story on a phone: the same scroll-driven story as story.js, told on a phone instead of a laptop. The camera catches the question, Stem Coach
   works through it, the card lands in Anki, then the plan, the exam and the slides. Scrolling plays it, forwards and backwards, transforms and opacity only.
   Loaded before story.js, which keeps tablets and computers. A phone on its side and reduced motion keep the plain cards (.fx-run). */
(function(){
  var host = document.querySelector('.fx-page'), cards = host && host.querySelector('.fx-run'); if (!cards || !Element.prototype.animate || !window.matchMedia) return;
  var calm = matchMedia('(prefers-reduced-motion: reduce)'), fits = matchMedia('(max-width:600px) and (min-height:440px)'), html = document.documentElement;
  var mock = cards.querySelector('.v-mock'), home = mock.parentNode, native = 'ViewTimeline' in window, LOGO = document.querySelector('.brand svg').outerHTML;
  var root, stage, box, ph, names, caps, moves = [], cam = null, on = false, top0 = 0, len = 1, now = -1, due = 0;
  var TOP = 56, END = 800, ALL = 890, FW = 414, FH = 734, SW = 390;            // the bar on top, where the last scene starts, the length in hundredths of a window height, the phone with its frame, and its screen
  var ANKI = '<img src="assets/anki-logo.png" alt="" width="30" height="30">', ARR = (cards.querySelector('#video-slides h2 .arr') || {}).outerHTML || '&rarr;';
  function cap(n, says){ return '<span class="k">' + n + '</span>' + says; }
  /* [from, heading, line, button, link, id, where a link to it lands] */
  var SC = [
    [0,   'Stuck on a question?', 'Don\'t guess. Page your senior resident.', '', '', '', 0],
    [34,  cap('On your phone', 'Snap the question.'), 'Right off your computer screen.', 'Take a photo', 'app/#snap', 'phone-camera', 62],
    [118, cap('Stem Coach', 'One step at a time.'), 'Pick wrong and it tells you why.', 'Try a question', 'app/#try', 'stem-coach', 168],
    [318, cap(ANKI + 'Anki cards', 'Now it is an Anki card.'), 'Send it to the Anki app on your phone.', 'Make a card', 'app/#try', 'anki-cards', 412],
    [446, cap('QBank planner', 'Know how many to do today.'), 'Built around your exams and days off.', 'Build a plan', 'app/#plan', 'study-plan', 500],
    [540, cap('Exam Builder', 'Your PDF, as a timed exam.'), 'Pick the file and start the clock.', 'Build an exam', 'app/#exam', 'exam-builder', 655],
    [694, cap('Video ' + ARR + ' Slides', 'Slides from a long lecture.'), 'The slides follow the video.', 'See plans', 'pricing.html', 'video-slides', 750]
  ];
  var CHOICE = ['Mesenteric adenitis', 'Acute appendicitis', 'Ureteric colic', 'Crohn disease', 'Gastroenteritis'];
  var STEM = 'A 19-year-old man has 18 hours of abdominal pain. It began near the umbilicus and moved to the right lower quadrant. Temperature is 38.6&deg;C. There is guarding and rebound tenderness.', ASK = 'Which of the following is the most likely diagnosis?';
  function bar(name){ return '<div class="m-bar">' + LOGO + '<b>' + name + '</b></div>'; }
  function steps(n, skill, done){ return '<div class="p-pr">' + [1, 2, 3, 4, 5].map(function(k){ return '<i class="' + (k < n || done ? 'on' : k === n ? 'now' : '') + '"></i>'; }).join('') + '</div><div class="p-st"><b>Step ' + n + ' of 5</b><span>' + skill + '</span></div>'; }
  function opts(a){ return '<ul class="s-op">' + a.map(function(t, i){ return '<li><i>' + 'ABCDE'[i] + '</i>' + t + '</li>'; }).join('') + '</ul>'; }
  function said(v, t){ return '<div class="p-fb"><b>' + v + '</b>' + t + '</div>'; }
  function foot(go){ return '<div class="p-ft"><span>Back</span><b>' + go + '</b></div>'; }
  function day(k, n, topic){ return '<div class="m-day ' + k + '"><i class="gl"></i><span><small></small><b>' + topic + '</b></span>' + (n ? '<em>' + n + '</em>' : '') + (k === 'y' || k === 't' ? '<span class="ck"><b>&#10003;</b><b class="y">&#10003;</b></span>' : '') + '</div>'; }
  function clock(){
    var d = new Date(), el = root.querySelector('.m-clk'), t = d.toLocaleTimeString('en-US', { hour:'numeric', minute:'2-digit' }).replace(/\s*[AP]M/i, ''); if (el.textContent === t) return; el.textContent = t;
    [].forEach.call(root.querySelectorAll('.m-day small'), function(s, i){ s.textContent = i === 2 ? 'Today' : new Date(d.getFullYear(), d.getMonth(), d.getDate() + i - 2).toLocaleDateString('en-US', { weekday:'short', month:'short', day:'numeric' }); });
  }
  function build(){
    root = document.createElement('div'); root.className = 'st stm'; root.innerHTML = '<div class="st-stage"><div class="st-caps">'
      + SC.map(function(s){ return '<div class="st-cap"' + (s[5] ? ' data-id="' + s[5] + '"' : '') + '><h2>' + s[1] + '</h2><p>' + s[2] + '</p>' + (s[3] ? '<a class="btn" href="' + s[4] + '" data-track="story: ' + s[5] + '">' + s[3] + '</a>' : '') + '</div>'; }).join('')
      + '</div><div class="m-fade"></div><div class="m-box"><div class="m-ph"><div class="m-scr">'
      /* the end: our own Plans page, as shapes only */
      + '<div class="m-app a-end" aria-hidden="true">' + bar('My Senior Resident') + '<div class="e-h"></div><div class="e-c e1"><i class="nm"></i><i class="pr"></i><i class="bt"></i><i class="ln"></i><i class="ln"></i></div><div class="e-c e2"><i class="nm"></i><i class="pr"></i><i class="bt"></i><i class="ln"></i><i class="ln"></i></div></div>'
      + '<div class="m-app a-vid" aria-hidden="true">' + bar('Video ' + ARR + ' Slides') + '<div class="s-vid"></div></div>'
      + '<div class="m-app a-exam" aria-hidden="true"><div class="m-up">' + bar('Exam Builder') + '<div class="m-drop"><div class="m-pdf"><b>PDF</b><span>Practice exam 1.pdf</span></div><div class="u-bar"><i></i></div><p><b class="u0">Choose your PDFs</b><b class="u1">Finding the questions</b></p></div></div>'
      + '<div class="m-ex"><div class="x-top"><div><b>Item: 1 of 50</b><span>Mark</span></div><div class="r"><span>Time Remaining:</span><b class="x-t"><em class="t0">74 min 52 sec</em><em class="t1">74 min 28 sec</em></b></div></div><div class="x-q"><p>' + STEM + '</p><p>' + ASK + '</p><ul>' + CHOICE.map(function(t, i){ return '<li><i>' + (i === 1 ? '<u></u>' : '') + '</i><b>' + 'ABCDE'[i] + ')</b> ' + t + '</li>'; }).join('') + '</ul></div><div class="x-ft"><span>&lsaquo;</span><span>&rsaquo;</span><span>Lab Values</span><span>Calculator</span><span>Review</span><span>Pause</span></div></div></div>'
      + '<div class="m-app a-plan" aria-hidden="true">' + bar('QBank planner') + '<div class="m-days">' + day('y', 30, 'Gastrointestinal') + day('f', '', 'Day off') + day('t', 30, 'Cardiovascular') + day('x', '', 'Practice exam 1') + day('n', '', 'Review only') + '</div></div>'
      + '<div class="m-app a-anki" aria-hidden="true"><div class="m-abar"><b>My Senior Resident</b><span>1 + 0 + 0</span></div><div class="k1"><p class="h">Pain that moves from the umbilicus to <b class="z">[landmark]</b>, with fever and rebound, is <b class="z">[diagnosis]</b> until proven otherwise.</p><p class="a">Pain that moves from the umbilicus to <b class="z">McBurney point</b>, with fever and rebound, is <b class="z">appendicitis</b> until proven otherwise.</p><div class="k-x"><b>Trap</b> Rebound tenderness is not mesenteric adenitis<div class="k-pic"><img src="assets/shots/appendix-ct.webp?v=1" alt="" width="881" height="390"><b>Appendicitis on CT</b></div></div></div><div class="m-ease h">Show Answer</div><div class="m-ease a"><span>Again<small>&lt;1m</small></span><span>Hard<small>&lt;6m</small></span><span>Good<small>&lt;10m</small></span><span>Easy<small>4d</small></span></div></div>'
      /* the coach, drawn like the real one: it asks, it checks, and it never says which choice is the answer */
      + '<div class="m-app a-coach" aria-hidden="true">' + bar('Stem Coach') + '<div class="p-card">'
      + '<div class="p2">' + steps(1, 'Localizing') + '<h3>The pain started at the umbilicus, then moved. Why?</h3>' + opts(['It spread to nearby bowel', 'The peritoneum is now inflamed', 'It is referred pain']) + '<div class="p-no"><div class="p-ok bad a"><i>A</i>It spread to nearby bowel</div>' + said('Not quite', 'Bowel pain stays vague and central. His is now in one spot, with guarding.') + '</div><div class="p-an"><div class="p-ok"><i>B</i>The peritoneum is now inflamed</div>' + said('Correct', 'The gut gives a vague ache. An inflamed lining gives sharp pain in one spot.') + '</div>' + foot('Continue') + '</div>'
      + '<div class="p3">' + steps(5, 'Solved', true) + '<h3>One choice is left standing. You ruled out the rest yourself.</h3><div class="p-tk"><small>Takeaway</small>Pain that shifts and turns sharp means the lining beside the organ is now inflamed.</div><span class="s-btn b3">' + ANKI + 'Make Anki card</span><span class="s-btn b4">' + ANKI + 'Send 1 card to Anki</span>' + foot('Next question') + '</div></div></div>'
      /* the camera in the app, over the question on a computer */
      + '<div class="m-app a-cam" aria-hidden="true"><div class="m-mon"><div class="q-top"><b>QBank Item 14 of 20</b></div><p>' + STEM + '</p><p>' + ASK + '</p><ol>' + CHOICE.slice(0, 4).map(function(t, i){ return '<li><i></i>' + 'ABCD'[i] + '. ' + t + '</li>'; }).join('') + '</ol></div><div class="m-frame"><i></i><i></i><i></i><i></i></div><div class="m-top">Point at a question on your computer screen</div><p class="m-tip">Fit the whole question inside the frame.</p><div class="m-shot"><i></i></div><div class="m-flash"></div></div>'
      + '<div class="m-tap"></div><div class="m-stat"><span class="m-clk"></span><u></u></div></div>'
      + '<a class="m-go" href="pricing.html" data-track="story: end, see plans">See plans</a></div></div>'
      + '<nav class="fx-rail st-rail" aria-label="Features">' + SC.slice(1).map(function(s){ return '<a href="#' + s[5] + '" aria-label="' + s[1].replace(/<span class="k">|<\/span>.*$/g, '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ') + '"></a>'; }).join('') + '</nav></div>';
    host.insertBefore(root, cards); stage = root.firstChild; box = root.querySelector('.m-box'); ph = root.querySelector('.m-ph');
    [].forEach.call(root.querySelectorAll('img'), function(m){ if (m.decode) m.decode().catch(function(){}); });
    clock(); setInterval(clock, 5000);
    names = [].slice.call(root.querySelectorAll('.st-rail a')); caps = [].slice.call(root.querySelectorAll('.st-cap'));
    names.forEach(function(a, k){ a.addEventListener('click', function(e){ e.preventDefault(); if (e.detail) a.blur(); history.replaceState(null, '', a.getAttribute('href')); to(SC[k + 1][6]); }); });
    root.addEventListener('focusin', function(e){ var i = caps.indexOf(e.target.closest('.st-cap')); if (i > 0 && i !== now && e.target.matches(':focus-visible')) to(SC[i][6], 'instant'); });
  }

  /* ---- the timeline, as in story.js: element, then [time, what changes]. Anything left out keeps its last value ---- */
  function T(sel, list){
    var el = typeof sel === 'string' ? root.querySelector(sel) : sel, v = { x:0, y:0, s:1, r:0, o:1 }, moving = false, fading = false, k = [];
    list.forEach(function(p){ for (var n in p[1]) n === 'o' ? fading = true : moving = true; });
    list.forEach(function(p){
      for (var n in p[1]) v[n] = p[1][n]; var f = { offset:Math.max(0, Math.min(1, p[0] / ALL)), easing:'cubic-bezier(.36,.14,.62,.88)' };
      if (moving) f.transform = 'translate3d(' + v.x + 'px,' + v.y + 'px,0) rotate(' + v.r + 'deg) scale(' + v.s + ')';
      if (fading) f.opacity = v.o; k.push(f);
    });
    function hold(f, at){ var c = {}; for (var n in f) c[n] = f[n]; c.offset = at; return c; }
    if (k[0].offset > 0) k.unshift(hold(k[0], 0)); if (k[k.length - 1].offset < 1) k.push(hold(k[k.length - 1], 1));
    if (native){ moves.push(el.animate(k, { timeline:new ViewTimeline({ subject:root, axis:'block', inset:[CSS.px(TOP), CSS.px(0)] }), rangeStart:'contain 0%', rangeEnd:'contain 100%', fill:'both' })); return; }
    var m = el.animate(k, { duration:1000, fill:'both' }); m.pause(); moves.push(m);
  }
  function fade(sel, a, b, c, d){ var k = []; if (a != null) k.push([a, { o:0 }], [b, { o:1 }]); else k.push([0, { o:1 }]); if (c != null) k.push([c, { o:1 }], [d, { o:0 }]); T(sel, k); }
  /* from one app to the next, like the phone does it: the one in use steps back and slides off, the next slides in and fills the screen */
  var SW1 = [[104, '.a-cam', '.a-coach'], [312, '.a-coach', '.a-anki'], [440, '.a-anki', '.a-plan'], [534, '.a-plan', '.a-exam'], [688, '.a-exam', '.a-vid'], [END - 4, '.a-vid', '.a-end']], LONG = 34;
  function direct(){
    caps.forEach(function(c, i){ var s = SC[i][0], e = i < SC.length - 1 ? SC[i + 1][0] : END, k = i ? [[s + 1, { o:0, y:20 }], [s + 13, { o:1, y:0 }]] : [[0, { o:1, y:0 }]]; k.push([e - 11, { o:1, y:0 }], [e, { o:0, y:-20 }]); T(c, k); });
    var life = {}; SW1.forEach(function(w){ var t = w[0]; (life[w[1]] = life[w[1]] || []).push([t, { x:0, s:1 }], [t + 9, { s:.84 }], [t + LONG - 9, { x:-SW * .98 }], [t + LONG - 8, { x:-SW * 1.4 }]); (life[w[2]] = life[w[2]] || []).push([t, { x:SW * 1.4, s:.84 }], [t + 6, { x:SW * .98 }], [t + LONG - 9, { x:0 }], [t + LONG, { s:1 }]); });
    for (var sel in life) T(sel, life[sel]);

    /* the camera moves over the question, holds still, and the shutter goes */
    T('.m-mon', [[0, { x:34, y:46, s:.74, r:-7 }], [30, { x:20, y:26, s:.84, r:-4 }], [66, { x:0, y:0, s:1, r:0 }]]); fade('.m-frame', 14, 40); fade('.m-tip', 30, 44); T('.m-shot i', [[80, { s:1 }], [86, { s:.82 }], [92, { s:1 }]]); T('.m-flash', [[86, { o:0 }], [89, { o:.9 }], [100, { o:0 }]]);

    /* step 1: a wrong pick and why, then the right one. Then solved, and the card */
    fade('.a-coach .p2', null, null, 246, 252); fade('.p-no', 160, 165, 198, 202); fade('.p-an', 202, 207); fade('.p3', 252, 260);
    T('.b3', [[276, { s:1, o:1 }], [280, { s:.95 }], [284, { s:1, o:1 }], [288, { o:0 }]]); T('.b4', [[284, { o:0, s:1 }], [288, { o:1 }], [300, { s:1 }], [304, { s:.95 }], [308, { s:1 }]]);

    /* the card: a tap turns it over */
    fade('.a-anki .h', null, null, 378, 379); fade('.a-anki .a', 378, 379); fade('.k-x', 378, 379); fade('.m-ease.h', null, null, 378, 379); fade('.m-ease.a', 378, 379);

    /* today gets its tick, then tomorrow's practice exam lights up */
    T('.m-day.t .y', [[498, { s:.5, o:0 }], [503, { s:1, o:1 }]]); fade('.m-day.x .gl', 512, 522);

    /* the file goes in, its questions are found, and question 1 opens on the clock */
    T('.m-pdf', [[578, { y:250, s:.9, o:0 }], [582, { o:1 }], [596, { y:0, s:1 }]]); fade('.u0', null, null, 576, 582); fade('.u1', 597, 602); fade('.m-drop .u-bar', 595, 600); T('.u-bar i', [[599, { x:-250 }], [620, { x:0 }]]);
    T('.m-ex', [[624, { o:0, s:.94 }], [636, { o:1, s:1 }]]); T('.x-q u', [[662, { s:.2, o:0 }], [666, { s:1, o:1 }]]); fade('.t0', null, null, 662, 663); fade('.t1', 662, 663);

    /* a finger, by its middle */
    T('.m-tap', [[72, { x:195, y:520, s:1, o:0 }], [76, { o:1 }], [84, { y:436 }], [86, { s:.78 }], [92, { s:1 }], [97, { o:0 }],
      [144, { x:230, y:330 }], [148, { o:1 }], [158, { x:250, y:254 }], [161, { s:.78 }], [165, { s:1 }], [184, {}], [196, { y:306 }], [200, { s:.78 }], [204, { s:1 }], [212, { o:1 }], [216, { o:0 }],
      [264, { x:240, y:470 }], [268, { o:1 }], [276, { y:384 }], [280, { s:.78 }], [284, { s:1 }], [298, {}], [304, { s:.78 }], [308, { s:1, o:1 }], [312, { o:0 }],
      [362, { x:250, y:470 }], [366, { o:1 }], [374, { y:380 }], [378, { s:.78 }], [382, { s:1, o:1 }], [388, { o:0 }],
      [484, { x:330, y:420 }], [488, { o:1 }], [496, { x:345, y:286 }], [500, { s:.78 }], [504, { s:1, o:1 }], [510, { o:0 }],
      [650, { x:120, y:500 }], [654, { o:1 }], [660, { x:60, y:412 }], [664, { s:.78 }], [668, { s:1, o:1 }], [674, { o:0 }]]);
    fade('.m-fade', 10, 40, END, END + 14); T('.m-go', [[END + 34, { y:22, o:0 }], [END + 50, { y:0, o:1 }]]); T('.st-rail', [[END, { o:1 }], [END + 12, { o:0 }]]);
  }
  /* whole phone at the start and the end. In between it is nearly as wide as the window, its lower part running off behind the button */
  function camera(){
    var w = stage.offsetWidth, h = stage.offsetHeight, c = caps[1].querySelector('p').getBoundingClientRect(), a = Math.ceil(c.bottom - caps[1].getBoundingClientRect().top + (cam && cam.lift || 0)) + 12; a = Math.max(92, Math.min(130, a));
    if (cam && cam.w === w && cam.h === h) return; if (cam){ cam.m.cancel(); moves.splice(moves.indexOf(cam.m), 1); }
    var all = Math.min((h - a - 40) / FH, w * .8 / FW), end = Math.min((h - 40) / FH, w * .8 / FW), near = Math.max(all, Math.min(w * .86 / FW, (h - a - 84) / 470));
    function pose(z, y){ return { x:(w - FW * z) / 2, y:y, s:z }; }
    T(ph, [[0, pose(all, a)], [8, pose(all, a)], [46, pose(near, a)], [END - 2, pose(near, a)], [END + 40, pose(end, (h - FH * end) / 2)]]); cam = { m:moves[moves.length - 1], w:w, h:h };
  }
  var SEEN = [['.a-cam', -99, 142], ['.a-coach', 100, 350], ['.a-anki', 308, 478], ['.a-plan', 436, 572], ['.a-exam', 530, 726], ['.a-vid', 684, 834], ['.a-end', END - 8, 9999]];
  function mark(t){
    SEEN.forEach(function(v){ var e = v.el || (v.el = root.querySelector(v[0])), n = t > v[1] && t < v[2]; if (n !== v.on){ v.on = n; e.style.visibility = n ? '' : 'hidden'; } });
    root.querySelector('.m-go').inert = t < END + 38; root.classList.toggle('dark', t < 121);
    var i = 0; SC.forEach(function(s, k){ if (t >= s[0]) i = k; }); if (t >= END) i = SC.length;
    if (i === now) return; now = i; caps.forEach(function(c, k){ c.classList.toggle('at', k === i); }); names.forEach(function(n, k){ n.classList.toggle('on', k === i - 1); if (k === i - 1) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current'); });
    if (mock.live) mock.live(i === 6, i > 3);
  }
  function frame(){ due = 0; if (!on) return; var y = window.scrollY - top0, p = Math.max(0, Math.min(1, y / len)); if (!native) moves.forEach(function(m){ m.currentTime = p * 1000; }); html.classList.toggle('st-now', y > -80 && y < len + 80); mark(p * ALL); }
  function ping(){ if (!due) due = requestAnimationFrame(frame); }
  function to(t, how){ window.scrollTo({ top:top0 + t / ALL * len, behavior:how || 'smooth' }); }
  function drop(){ moves.forEach(function(m){ m.cancel(); }); moves = []; cam = null; SEEN.forEach(function(v){ if (v.el) v.el.style.visibility = ''; v.on = null; }); }

  /* turning the phone swaps the story for the cards: go back to the feature that was on screen */
  var wasW = 0, spot = null;
  function list(){ return [].slice.call(document.querySelectorAll('.fx-run .fx, .fx-end')); }
  function where(){
    if (on){ var y = window.scrollY - top0; if (y < -80 || y > len + 200) return null; var t = y / len * ALL, n = 0; SC.forEach(function(c, i){ if (t >= c[0]) n = i; }); return { p:y / len, k:t >= END ? SC.length : n }; }
    var a = list(), k = -1; a.forEach(function(e, i){ if (e.getBoundingClientRect().top < window.innerHeight * .5) k = i; }); if (k < 0 || a[a.length - 1].getBoundingClientRect().bottom < 0) return null;
    var i = SC.length; SC.forEach(function(c, n){ if (c[5] === a[k].id || n === 1 && a[k].id === 'chrome-extension') i = n; }); return { k:i };
  }
  window.srPhone = function(){ var w = where(); return !w ? '' : w.k >= SC.length ? 'end' : SC[w.k][5] || 'stuck'; };
  function back(w, was){
    if (on) return window.scrollTo({ top:was && 'p' in w ? top0 + w.p * len : top0 + (w.k < SC.length ? SC[w.k][6] : END + 52) / ALL * len, behavior:'instant' });
    if (html.classList.contains('st-on')) return;
    var e = w.k < SC.length ? document.getElementById(w.k < 2 ? 'chrome-extension' : SC[w.k][5]) : document.querySelector('.fx-end'); if (e) window.scrollTo({ top:e.getBoundingClientRect().top + window.scrollY - TOP - 8, behavior:'instant' });
  }
  function size(){
    var turned = wasW && window.innerWidth !== wasW, was = on, w = turned ? spot : null; wasW = window.innerWidth; fit();
    if (w && (on || was)){ var go = function(){ back(w, was && on); spot = w; }; go(); requestAnimationFrame(go); clearTimeout(size.t); size.t = setTimeout(function(){ if (spot === w) go(); }, 250); }
  }
  function fit(){
    var want = fits.matches && !calm.matches;
    if (want !== on){
      on = want; if (on && !root) build(); html.classList.toggle('st-mob', on); html.classList.toggle('st-on', on); now = -1;
      if (on){ mock.querySelector('.v-face').loading = 'eager'; root.querySelector('.s-vid').appendChild(mock); mock.classList.add('off'); direct(); }
      else { if (root && root.contains(mock)){ home.appendChild(mock); mock.classList.remove('off'); if (mock.live) mock.live(false); } drop(); html.classList.remove('st-now'); }
    }
    if (!on) return;
    var tall = stage.offsetHeight + TOP; len = Math.round(tall * ALL / 100); root.style.height = len + stage.offsetHeight + 'px'; camera();
    var y = 0, e = root; while (e){ y += e.offsetTop; e = e.offsetParent; } top0 = y - TOP; now = -1; frame();
  }
  function hash(how){ var id = location.hash.slice(1); if (id === 'chrome-extension') id = 'phone-camera'; if (id && on) SC.forEach(function(s){ if (s[5] === id) to(s[6], how); }); }
  addEventListener('scroll', function(){ if (window.innerWidth === wasW) spot = where(); }, { passive:true }); addEventListener('scroll', ping, { passive:true }); addEventListener('resize', size); addEventListener('orientationchange', function(){ setTimeout(size, 300); }); addEventListener('hashchange', function(){ hash('instant'); });
  size(); hash('instant'); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (on) size(); });
})();
