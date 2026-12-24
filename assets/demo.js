/* Homepage demo: a question bank on the left, the senior resident beside it on the right, laid out like the real coach.
   One invented question, worked through to an Anki card. Everything is scripted in this file: nothing is sent and no AI is called. */
(function(){
  var fig = document.querySelector('.n-vis'); if (!fig) return;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LOGO = (fig.querySelector('svg.lg') || {}).outerHTML || '';
  var PAGER = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="13" height="10" rx="2"/><path d="M6.5 13h6M17 5.5a5 5 0 0 1 3.5 3.5M16 2a8.500 8.500 0 0 1 6 6"/></svg>';
  var CARDS = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="7" y="3" width="12" height="16" rx="2"/><path d="M5 7v12a2 2 0 0 0 2 2h9M10.500 8h5M10.500 12h5"/></svg>';

  var STEM = 'A 19-year-old man has 18 hours of abdominal pain that began near the umbilicus and moved to the right lower quadrant. Temperature is 38.6&deg;C. He lies still on the stretcher. There is guarding and rebound tenderness at McBurney point. Which of the following is the most likely diagnosis?';
  var CHOICES = [
    { t:'Mesenteric adenitis', why:'Swollen nodes do not give you guarding and rebound.' },
    { t:'Acute appendicitis', keep:1 },
    { t:'Ureteric colic', why:'A stone patient cannot lie still. This one will not move.' },
    { t:'Crohn disease', why:'Eighteen hours is too sudden for a first flare with this exam.' },
    { t:'Gastroenteritis', why:'A simple gut infection does not irritate the lining.' }
  ];
  var MISS = 0;   // the choice the student got wrong before paging
  var STEPS = [
    { tag:'Localizing', q:'The pain started in the middle, then settled in one spot. What does that move tell you?', hint:'Think about which layer is being irritated.',
      att:'Gut pain is felt in the midline because the gut cannot point. What can point?',
      a:[ { t:'It is spreading across the whole abdomen', n:'Spreading pain gets wider. This pain got narrower. What turns a vague ache into one sharp spot?' },
          { t:'The lining over one spot is now irritated', ok:1, n:'Yes. Vague midline pain comes from the gut itself. Sharp, fixed pain means the lining next to it is inflamed.' },
          { t:'It is referred from the ureter', n:'Stone pain runs from flank to groin and the patient writhes. Look at how this patient is lying.' } ] },
    { tag:'Anatomy', q:'Now add the fever, the guarding and the rebound. Which structure sits under that spot?', hint:'Picture what lies beneath McBurney point.',
      att:'Draw a line from the umbilicus to the right hip bone. What hangs off the cecum a third of the way up?',
      a:[ { t:'The gallbladder', n:'That lives under the right ribs. Where exactly is this patient tender?' },
          { t:'The appendix', ok:1, n:'Right. McBurney point sits over the base of the appendix.' },
          { t:'The sigmoid colon', n:'That is on the left side. Check which lower quadrant the stem gives you.' } ] }
  ];
  var N = STEPS.length + 1, TAKE = 'Pain that moves from the umbilicus to McBurney point, with fever and rebound, is appendicitis until proven otherwise.';
  var KEEP = 'The stem does not exclude this one. Leave it in play and rule out the others.';
  var CHIPS = [
    { q:'Why is my first pick wrong?', a:'Mesenteric adenitis hurts, but the belly stays soft. Which two findings in this stem are not soft?' },
    { q:'Give me a way to remember this', a:'Vague then sharp. The gut cannot point, the lining can. Where did the pain end up pointing?' }
  ];

  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, html, track){ var b = el('button', cls, html); b.type = 'button'; if (track) b.setAttribute('data-track', track); return b; }
  function later(fn, ms){ if (calm) fn(); else setTimeout(fn, ms); }
  function say(t){ live.textContent = ''; setTimeout(function(){ live.textContent = t; }, 30); }
  function letter(i){ return '<span class="d-l" aria-hidden="true">' + 'ABCDE'.charAt(i) + '</span>'; }

  var pane, bar, body, tray, live, qlist, st;

  function build(){
    fig.removeAttribute('aria-hidden'); fig.classList.add('n-demo');
    fig.setAttribute('aria-label', 'Sample question with the senior resident beside it');
    fig.textContent = '';
    var win = el('div', 'd-win');
    var qb = el('div', 'd-qb');
    qb.appendChild(el('div', 'd-qbh', '<span>Question 14 of 20</span><span class="d-miss">Incorrect</span>'));
    qb.appendChild(el('p', 'd-stem', STEM));
    qlist = el('ol', 'd-ch');
    CHOICES.forEach(function(c, i){ qlist.appendChild(el('li', i === MISS ? 'miss' : '', letter(i) + '<span>' + c.t + '</span>' + (i === MISS ? '<em>Your answer</em>' : ''))); });
    qb.appendChild(qlist); win.appendChild(qb);
    pane = el('div', 'd-sr');
    pane.appendChild(el('div', 'd-srh', LOGO + '<b>My Senior Resident</b>'));
    bar = el('div', 'd-bar'); bar.setAttribute('aria-hidden', 'true'); for (var i = 0; i < N; i++) bar.appendChild(el('i')); pane.appendChild(bar);
    body = el('div', 'd-body'); pane.appendChild(body);
    tray = el('div', 'd-tray'); pane.appendChild(tray);
    live = el('p', 'd-live'); live.setAttribute('role', 'status'); pane.appendChild(live);
    win.appendChild(pane); fig.appendChild(win);
    start();
  }

  function progress(n, done){ [].forEach.call(bar.children, function(x, i){ x.className = i < n ? 'on' : (i === n && !done ? 'now' : ''); }); }
  function fb(cls, lab, text){ return el('div', 'd-fb ' + cls, '<b>' + lab + '</b>' + text); }
  function syncQ(){ [].forEach.call(qlist.children, function(x, k){ x.classList.toggle('out', !!st.ruled[k]); }); }

  function start(){
    st = { i:-1, sel:[], cross:[{}, {}, {}], first:[], att:[], ruled:{}, solved:false, chat:[], anki:0 };
    syncQ(); progress(-1, true); bar.hidden = true; tray.hidden = true; body.textContent = '';
    body.classList.add('idle');
    body.appendChild(el('p', 'd-h', 'Missed this one?'));
    body.appendChild(el('p', 'd-sub', 'Work it out with your senior in three short steps.'));
    body.appendChild(el('p', 'd-try', '<span>Try it now</span><svg viewBox="0 0 64 56" width="58" height="50" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6c22 2 38 12 42 38"/><path d="M36 34l12 12 9-15"/></svg>'));
    var b = btn('btn wide d-page', PAGER + 'Page your senior resident', 'demo: page senior');
    b.addEventListener('click', function(){ body.classList.remove('idle'); bar.hidden = false; go(0, true); });
    body.appendChild(b);
    body.appendChild(el('ol', 'd-prev', '<li><b>Localize</b>Where is the pain coming from?</li><li><b>Anatomy</b>What sits under that spot?</li><li><b>Rule out</b>Cross off what the stem excludes</li><li><b>Anki</b>Save the takeaway as a card</li>'));
  }

  function go(i, think){
    st.i = i; progress(i, st.solved && i === N - 1);
    if (!think){ render(); return; }
    body.textContent = ''; tray.hidden = true;
    body.appendChild(el('div', 'd-wait', '<span class="d-dots"><i></i><i></i><i></i></span><span>' + (i ? 'Preparing the next step' : 'Reading the question') + '</span>'));
    later(function(){ render(); var h = body.querySelector('.d-h'); if (h) h.focus({ preventScroll:true }); }, 700);
  }

  /* one step, drawn from state the way the coach draws it: pick, feedback, cross out, page the attending, Back and Continue */
  function render(focusK){
    var i = st.i, fin = i === N - 1, s = fin ? null : STEPS[i];
    var opts = fin ? CHOICES.map(function(c){ return { t:c.t, ok:!c.keep, n:c.keep ? KEEP : c.why }; }) : s.a;
    body.textContent = ''; tray.hidden = false; drawTray();
    body.appendChild(el('div', 'd-top', '<span>Step ' + (i + 1) + ' of ' + N + '</span><span>' + (fin ? 'Final rule-out' : s.tag) + '</span>'));
    var q = el('h3', 'd-h', fin ? 'Rule out the choices the stem excludes' : s.q); q.tabIndex = -1; body.appendChild(q);
    if (!fin) body.appendChild(el('p', 'd-sub', s.hint));
    var list = el('div', 'd-opts'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', fin ? 'Answer choices' : 'Your answer');
    opts.forEach(function(o, k){
      var picked = st.sel[i] === k, ruled = fin && st.ruled[k], crossed = !ruled && st.cross[i][k];
      var cls = 'd-opt' + (picked && !ruled ? ' sel ' + (fin ? 'warn' : (o.ok ? 'good' : 'bad')) : '') + (ruled ? ' ruled' : '') + (crossed ? ' crossed' : '');
      var row = el('div', 'd-row');
      var b = btn(cls, letter(k) + '<span class="t">' + o.t + '</span>', 'demo: step ' + (i + 1) + ' pick');
      b.setAttribute('aria-pressed', picked || ruled ? 'true' : 'false');
      if (st.solved && fin) b.disabled = true;
      b.addEventListener('click', function(){ pick(k, o, fin); });
      row.appendChild(b);
      if (!(st.solved && fin)){
        var x = btn('d-x' + (crossed || ruled ? ' on' : ''), 'abc', 'demo: cross out'); x.setAttribute('aria-label', 'Cross out ' + o.t); x.title = 'Cross out';
        x.setAttribute('aria-pressed', crossed || ruled ? 'true' : 'false');
        x.addEventListener('click', function(){ fin ? pick(k, o, true) : (st.cross[i][k] = !st.cross[i][k], render()); });
        row.appendChild(x);
      }
      list.appendChild(row);
    });
    body.appendChild(list);
    var p = st.sel[i], o = p !== undefined ? opts[p] : null;
    if (o && !(st.solved && fin)) body.appendChild(fin ? (o.ok ? fb('good', 'Ruled out', o.n) : fb('warn', 'Keep in play', o.n)) : (o.ok ? fb('good', 'Correct', o.n) : fb('bad', 'Not quite', o.n)));
    if (st.solved && fin) reveal();
    else {
      if (st.att[i]) body.appendChild(el('div', 'd-chat', '<div class="d-chh">' + PAGER + '<b>Attending</b><span class="d-on">on call</span></div><p class="d-bub ai">' + (fin ? 'Go choice by choice. For each one, find the single line in the stem that it cannot explain.' : s.att) + '</p>'));
      else { var pg = btn('d-att', PAGER + '<span><b>Still stuck?</b> Page the attending</span>', 'demo: page attending'); pg.addEventListener('click', function(){ st.att[i] = 1; render(); say('Attending: ' + (fin ? 'Go choice by choice.' : s.att)); }); body.appendChild(pg); }
    }
    var f = el('div', 'd-foot'), back = btn('btn ghost sm', 'Back', 'demo: back');
    back.disabled = i === 0; back.addEventListener('click', function(){ go(i - 1); }); f.appendChild(back);
    var right = el('span', 'd-right');
    if (!fin){ var n = btn('btn sm', 'Continue', 'demo: continue ' + (i + 1)); n.disabled = st.sel[i] === undefined; n.addEventListener('click', function(){ go(i + 1, st.first[i + 1] === undefined); }); right.appendChild(n); }
    else if (st.solved){
      var redo = btn('btn ghost sm', 'Redo', 'demo: redo'); redo.addEventListener('click', function(){ start(); body.classList.remove('idle'); bar.hidden = false; go(0, true); }); right.appendChild(redo);
      var a = el('a', 'btn sm', 'Try your own question'); a.href = 'app/#try'; a.setAttribute('data-track', 'demo: try your own'); right.appendChild(a);
    }
    f.appendChild(right); body.appendChild(f);
    if (focusK !== undefined){ var t = list.children[focusK] && list.children[focusK].firstChild; if (t && !t.disabled) t.focus({ preventScroll:true }); }
  }

  function pick(k, o, fin){
    var i = st.i;
    if (fin){
      if (st.first[i] === undefined) st.first[i] = o.ok ? 'good' : 'bad';
      if (!o.ok){ st.sel[i] = st.sel[i] === k ? undefined : k; render(k); if (st.sel[i] === k) say(o.n); return; }
      if (st.ruled[k]){ delete st.ruled[k]; if (st.sel[i] === k) st.sel[i] = undefined; }
      else { st.ruled[k] = 1; st.sel[i] = k; say(o.n); }
      syncQ();
      if (Object.keys(st.ruled).length === CHOICES.length - 1){ st.solved = true; progress(N, true); render(); say('One choice is left standing. You ruled out the rest yourself.'); var r = body.querySelector('.d-stood'); if (r) r.focus({ preventScroll:true }); return; }
      render(k); return;
    }
    if (st.cross[i][k]){ st.cross[i][k] = false; render(k); return; }          // clicking a crossed-out option uncrosses it
    if (st.sel[i] === k){ st.sel[i] = undefined; render(k); return; }           // clicking the chosen option again takes it back
    st.sel[i] = k; if (st.first[i] === undefined) st.first[i] = o.ok ? 'good' : 'bad';
    render(k); say((o.ok ? 'Correct. ' : 'Not quite. ') + o.n);
  }

  function reveal(){
    var stood = el('p', 'd-stood', 'One choice is left standing. You ruled out the rest yourself.'); stood.tabIndex = -1; body.appendChild(stood);
    body.appendChild(el('div', 'd-take', '<b>Takeaway</b>' + TAKE));
    var ok = 0, slips = [];
    for (var i = 0; i < N; i++){ if (st.first[i] === 'good') ok++; else slips.push(i < STEPS.length ? STEPS[i].tag.toLowerCase() : 'the final rule-out'); }
    body.appendChild(el('p', 'd-score', '<b>' + ok + ' of ' + N + '</b> decisions right on the first try.' + (slips.length ? ' You slipped on ' + slips.join(' and ') + '.' : '')));
    var chat = el('div', 'd-chat', '<div class="d-chh">' + PAGER + '<b>Attending</b><span class="d-on">on call</span></div>');
    st.chat.forEach(function(c){ chat.appendChild(el('p', 'd-bub me', CHIPS[c].q)); chat.appendChild(el('p', 'd-bub ai', CHIPS[c].a)); });
    var chips = el('div', 'd-chips');
    CHIPS.forEach(function(c, k){ if (st.chat.indexOf(k) > -1) return; var b = btn('d-chip', c.q, 'demo: attending chip'); b.addEventListener('click', function(){ st.chat.push(k); render(); say('Attending: ' + c.a); }); chips.appendChild(b); });
    if (chips.children.length) chat.appendChild(chips);
    chat.appendChild(el('p', 'd-fine', 'For the full explanation, read the one in your question bank.'));
    body.appendChild(chat);
  }

  /* the Anki button under the coach, and the card it makes */
  function drawTray(){
    tray.textContent = '';
    if (st.anki === 0){
      var b = btn('btn ghost sm d-anki' + (st.solved ? ' ready' : ''), CARDS + 'Anki', 'demo: anki'); b.disabled = !st.solved;
      if (!st.solved) b.title = 'Finish the question to make a card';
      b.addEventListener('click', function(){ st.anki = 1; drawTray(); var a = tray.querySelector('.d-add'); if (a) a.focus({ preventScroll:true }); });
      tray.appendChild(b); if (st.solved) tray.appendChild(el('span', 'd-hint', 'Turn this miss into a card'));
      return;
    }
    var c = el('div', 'd-card');
    c.innerHTML = '<div class="d-cardh"><span><b>Cloze</b> &middot; My Senior Resident deck</span><span>Q14</span></div><p>Pain that moves from the umbilicus to <u>McBurney point</u>, with fever and rebound, is <u>appendicitis</u> until proven otherwise.</p><p class="d-trap"><b>Trap</b> Rebound tenderness is not mesenteric adenitis</p>';
    tray.appendChild(c);
    if (st.anki === 1){ var add = btn('btn sm d-add', 'Add to Anki', 'demo: add to deck'); add.addEventListener('click', function(){ st.anki = 2; drawTray(); say('Card added to your deck.'); var g = tray.querySelector('a'); if (g) g.focus({ preventScroll:true }); }); tray.appendChild(add); }
    else { var row = el('div', 'd-end'); row.appendChild(el('span', 'd-added', 'Added to your deck')); var go2 = el('a', 'btn sm', 'Now try one you missed'); go2.href = 'app/#try'; go2.setAttribute('data-track', 'demo: try your own after card'); row.appendChild(go2); tray.appendChild(row); }
  }

  build();

  /* Anki windows further down the page: Show Answer, then a rating puts the card back. Until someone clicks, they play by themselves. */
  var wins = [].slice.call(document.querySelectorAll('[data-ak]')), tick = 0, auto = !calm && wins.length ? setInterval(function(){
    if (document.hidden) return;
    var i = tick++ % 4, w = wins[i >> 1]; if (w) w.classList.toggle('shown', !(i & 1));
  }, 2600) : 0;
  wins.forEach(function(w){
    w.addEventListener('click', function(e){
      var b = e.target.closest('button'); if (!b) return;
      if (auto){ clearInterval(auto); auto = 0; }
      if (b.classList.contains('ak-show')){ w.classList.add('shown'); var g = w.querySelector('.ak-ease button:nth-child(3)'); if (g) g.focus({ preventScroll:true }); }
      else { w.classList.remove('shown'); var sh = w.querySelector('.ak-show'); if (sh) sh.focus({ preventScroll:true }); }
    });
  });
})();
