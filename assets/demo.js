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

  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, html, track){ var b = el('button', cls, html); b.type = 'button'; if (track) b.setAttribute('data-track', track); return b; }
  function later(fn, ms){ if (calm) fn(); else setTimeout(fn, ms); }
  function say(t){ live.textContent = ''; setTimeout(function(){ live.textContent = t; }, 30); }
  function letter(i){ return '<span class="d-l" aria-hidden="true">' + 'ABCDE'.charAt(i) + '</span>'; }

  var pane, bar, body, live, qlist, firstTry;

  function build(){
    fig.removeAttribute('aria-hidden'); fig.classList.add('n-demo');
    fig.setAttribute('aria-label', 'Sample question with the senior resident beside it');
    fig.textContent = '';
    var win = el('div', 'd-win');
    /* left: the question bank */
    var qb = el('div', 'd-qb');
    qb.appendChild(el('div', 'd-qbh', '<span>Question 14 of 20</span><span class="d-miss">Incorrect</span>'));
    qb.appendChild(el('p', 'd-stem', STEM));
    qlist = el('ol', 'd-ch');
    CHOICES.forEach(function(c, i){ qlist.appendChild(el('li', i === MISS ? 'miss' : '', letter(i) + '<span>' + c.t + '</span>' + (i === MISS ? '<em>Your answer</em>' : ''))); });
    qb.appendChild(qlist);
    win.appendChild(qb);
    /* right: the senior resident, as it sits beside the question */
    pane = el('div', 'd-sr');
    pane.appendChild(el('div', 'd-srh', LOGO + '<b>My Senior Resident</b>'));
    bar = el('div', 'd-bar'); bar.setAttribute('aria-hidden', 'true'); for (var i = 0; i < N; i++) bar.appendChild(el('i')); pane.appendChild(bar);
    body = el('div', 'd-body'); pane.appendChild(body);
    live = el('p', 'd-live'); live.setAttribute('role', 'status'); pane.appendChild(live);
    win.appendChild(pane); fig.appendChild(win);
    start();
  }

  function progress(n, done){ [].forEach.call(bar.children, function(x, i){ x.className = i < n ? 'on' : (i === n && !done ? 'now' : ''); }); }
  function head(i, tag){ return el('div', 'd-top', '<span>Step ' + (i + 1) + ' of ' + N + '</span><span>' + tag + '</span>'); }
  function foot(backFn, nextLabel, track){
    var f = el('div', 'd-foot'), b = btn('btn ghost sm', 'Back', 'demo: back'), n = btn('btn sm', nextLabel, track);
    b.addEventListener('click', backFn); n.disabled = true; f.appendChild(b); f.appendChild(n); body.appendChild(f); return n;
  }
  function attending(text){
    var b = btn('d-att', PAGER + '<span><b>Still stuck?</b> Page the attending</span>', 'demo: page attending');
    var out = el('p', 'd-attn');
    b.addEventListener('click', function(){ out.innerHTML = '<b>Attending</b> ' + text; say('Attending: ' + text); b.disabled = true; });
    body.appendChild(b); body.appendChild(out);
  }

  function start(){
    firstTry = 0; progress(-1, true); bar.hidden = true; body.textContent = '';
    body.appendChild(el('p', 'd-h', 'Missed this one?'));
    body.appendChild(el('p', 'd-sub', 'Your senior will not hand you the answer. You get three questions that lead you to it.'));
    var b = btn('btn wide d-page', PAGER + 'Page your senior resident', 'demo: page senior');
    b.addEventListener('click', function(){ bar.hidden = false; ask(0); });
    body.appendChild(b);
  }

  function ask(i){
    var s = STEPS[i], tried = false;
    progress(i); body.textContent = ''; body.appendChild(head(i, s.tag));
    var dots = el('p', 'd-dots', '<i></i><i></i><i></i>'); dots.setAttribute('aria-hidden', 'true'); body.appendChild(dots);
    later(function(){
      dots.remove();
      var q = el('h3', 'd-h', s.q); q.tabIndex = -1; body.appendChild(q);
      body.appendChild(el('p', 'd-sub', s.hint));
      var list = el('div', 'd-opts'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Your answer');
      var note = el('p', 'd-note');
      s.a.forEach(function(o, k){
        var b = btn('d-opt', letter(k) + '<span>' + o.t + '</span>', 'demo: step ' + (i + 1) + (o.ok ? ' right' : ' wrong'));
        b.addEventListener('click', function(){
          note.textContent = o.n; say(o.n);
          if (!o.ok){ tried = true; b.classList.add('no'); b.disabled = true; note.className = 'd-note try'; return; }
          if (!tried) firstTry++;
          b.classList.add('on'); note.className = 'd-note good';
          [].forEach.call(list.children, function(x){ x.disabled = true; });
          next.disabled = false; next.focus({ preventScroll:true });
        });
        list.appendChild(b);
      });
      body.appendChild(list); body.appendChild(note);
      attending(s.att);
      var next = foot(function(){ i ? ask(i - 1) : start(); }, 'Continue', 'demo: continue ' + (i + 1));
      next.addEventListener('click', function(){ i + 1 < STEPS.length ? ask(i + 1) : ruleOut(); });
      say(s.q); q.focus({ preventScroll:true });
    }, 600);
  }

  function ruleOut(){
    var i = STEPS.length, left = CHOICES.length, slipped = false;
    progress(i); body.textContent = ''; body.appendChild(head(i, 'Final rule-out'));
    var q = el('h3', 'd-h', 'Rule out the choices the stem excludes'); q.tabIndex = -1; body.appendChild(q);
    body.appendChild(el('p', 'd-sub', 'Tap a choice to cross it out.'));
    var list = el('div', 'd-opts'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Answer choices');
    var note = el('p', 'd-note');
    CHOICES.forEach(function(c, k){
      var b = btn('d-opt', letter(k) + '<span>' + c.t + '</span>', 'demo: rule out ' + (c.keep ? 'keeper' : 'ok'));
      b.addEventListener('click', function(){
        if (c.keep){ slipped = true; note.className = 'd-note try'; note.textContent = 'Before you cross that out, find the line in the stem that argues against it.'; say(note.textContent); return; }
        b.classList.add('no'); b.disabled = true; left--; note.className = 'd-note good'; note.textContent = c.why; say(c.why);
        if (qlist.children[k]) qlist.children[k].classList.add('out');
        if (left === 1){
          if (!slipped) firstTry++;
          [].forEach.call(list.children, function(x){ if (!x.disabled){ x.classList.add('on'); x.disabled = true; } });
          note.className = 'd-note good'; note.textContent = 'One choice is left standing. You ruled out the rest yourself.'; say(note.textContent);
          next.disabled = false; next.focus({ preventScroll:true });
        }
      });
      list.appendChild(b);
    });
    body.appendChild(list); body.appendChild(note);
    var next = foot(function(){ unmark(); ask(STEPS.length - 1); }, 'See your takeaway', 'demo: takeaway');
    next.addEventListener('click', done);
    say('Rule out the choices the stem excludes'); q.focus({ preventScroll:true });
  }
  function unmark(){ [].forEach.call(qlist.children, function(x){ x.classList.remove('out'); }); }

  function done(){
    progress(N, true); body.textContent = '';
    body.appendChild(el('div', 'd-top', '<span>Solved</span><span>Question 14</span>'));
    var box = el('div', 'd-take', '<b>Takeaway</b><p>' + TAKE + '</p>'); box.tabIndex = -1; body.appendChild(box);
    body.appendChild(el('p', 'd-score', '<b>' + firstTry + ' of ' + N + '</b> decisions right on the first try.'));
    var b = btn('btn ghost wide d-anki', CARDS + 'Make an Anki card', 'demo: make anki card');
    b.addEventListener('click', function(){ card(b); });
    body.appendChild(b); say('Solved. ' + TAKE); box.focus({ preventScroll:true });
  }

  function card(b){
    var c = el('div', 'd-card');
    c.innerHTML = '<div class="d-cardh"><span>Cloze deletion</span><span>Q14</span></div><p>Pain that moves from the umbilicus to <u>McBurney point</u>, with fever and rebound, is <u>appendicitis</u> until proven otherwise.</p>';
    var add = btn('btn wide', 'Add to my deck', 'demo: add to deck');
    b.replaceWith(c); body.appendChild(add); add.focus({ preventScroll:true });
    add.addEventListener('click', function(){
      var ok = el('p', 'd-added', 'Added to your deck'); add.replaceWith(ok);
      var row = el('div', 'd-end');
      var go = el('a', 'btn wide'); go.href = 'app/#try'; go.textContent = 'Now try one you missed'; go.setAttribute('data-track', 'demo: try your own');
      var again = btn('d-again', 'Run it again', 'demo: again'); again.addEventListener('click', function(){ unmark(); start(); });
      row.appendChild(go); row.appendChild(again); body.appendChild(row);
      say('Anki card added to your deck.'); go.focus({ preventScroll:true });
    });
  }

  build();
})();
