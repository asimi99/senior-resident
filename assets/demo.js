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
    { t:'Mesenteric adenitis', why:'It follows a viral illness and the tenderness shifts when the patient rolls. It does not give guarding and rebound.' },
    { t:'Acute appendicitis', keep:1 },
    { t:'Ureteric colic', why:'Colicky flank-to-groin pain in a patient who cannot lie still. This one will not move and has rebound.' },
    { t:'Crohn disease', why:'A first presentation builds over weeks, usually with diarrhea and weight loss, not over 18 hours.' },
    { t:'Gastroenteritis', why:'Vomiting and diarrhea lead the story and the abdomen stays soft.' }
  ];
  var MISS = 0;   // the choice the student got wrong before paging
  var STEPS = [
    { tag:'Localizing', q:'The pain began around the umbilicus, then moved to the right lower quadrant. What explains the move?', hint:'Think about which nerve fibres carry each kind of pain.',
      att:'Visceral fibres from the midgut enter at about T10 and cannot localize. Which fibres can point to one spot, and what do they supply?',
      a:[ { t:'Inflammation has spread from the small bowel to the colon', n:'Where visceral pain is felt follows the embryologic origin of the organ, not which organ sits next door. What changes when a dull ache turns sharp and fixed?' },
          { t:'Visceral midgut pain has given way to irritation of the parietal peritoneum', ok:1, n:'Yes. Stretch of a midgut organ is felt vaguely at the umbilicus. Once the overlying parietal peritoneum is inflamed, somatic fibres localize it exactly.' },
          { t:'Referred pain has shifted from the T10 to the L1 dermatome', n:'Referred visceral pain stays in the dermatome it started in. It does not walk down the cord. What new structure is now being irritated?' },
          { t:'The organ has perforated and decompressed', n:'Perforation tends to bring brief relief and then diffuse pain with a rigid abdomen. This pain became more focal. What does focal, sharp pain mean?' } ] },
    { tag:'Deciding finding', q:'Which finding in this stem does the most to separate the diagnosis from its closest look-alike?', hint:'Several findings fit more than one choice. Find the one that does not.',
      att:'Fever and right lower quadrant pain are shared by more than one choice here. Which finding needs an inflamed peritoneal surface to exist?',
      a:[ { t:'Temperature of 38.6\u00b0C', n:'Fever tells you something is inflamed, but nodes, bowel and appendix can all do that. Which finding is more specific?' },
          { t:'Guarding and rebound at McBurney point', ok:1, n:'Right. Peritoneal signs at a fixed point need local peritoneal inflammation, which the look-alikes do not produce.' },
          { t:'Duration of 18 hours', n:'The time course fits, but it fits other acute causes too. Look for the examination finding.' },
          { t:'The patient is a 19-year-old man', n:'Age shifts the odds and removes a few causes, but it does not decide between what is left. What does the examination add?' } ] }
  ];
  var N = STEPS.length + 1, TAKE = 'Pain that moves from the umbilicus to McBurney point, with fever and rebound, is appendicitis until proven otherwise.';
  var KEEP = 'The stem does not exclude this one. Leave it in play and rule out the others.';

  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, html, track){ var b = el('button', cls, html); b.type = 'button'; if (track) b.setAttribute('data-track', track); return b; }
  function later(fn, ms){ if (calm) fn(); else setTimeout(fn, ms); }
  function say(t){ live.textContent = ''; setTimeout(function(){ live.textContent = t; }, 30); }
  function letter(i){ return '<span class="d-l" aria-hidden="true">' + 'ABCDE'.charAt(i) + '</span>'; }

  var pane, bar, body, tray, live, qlist, st;

  /* Paging the attending for real: the typed question goes to the same coach the app uses. If it cannot be reached, the written hint is shown. */
  var CFGX = window.SR_CONFIG || {}, PAGES_MAX = 5, pagesUsed = 0;
  var CRISIS = /\b(kill(ing)?\s+myself|end(ing)?\s+my\s+(own\s+)?life|(want|wanna|wanted|wanting)\s+to\s+die|don'?t\s+want\s+to\s+(live|be\s+alive|be\s+here\s+anymore|wake\s+up)|no\s+reason\s+to\s+(live|go\s+on)|better\s+off\s+dead|(hurt|cut|harm)(ing)?\s+myself|i'?\s*a?m\s+(feeling\s+|so\s+)?suicidal|(thinking|thoughts)\s+(about|of)\s+(suicide|killing\s+myself|ending\s+(it|my\s+life)))\b/i;
  var HELPLINE = 'You do not have to carry this alone. You can call or text 9-8-8 any time, day or night, anywhere in Canada. If you are in danger right now, call 9-1-1.';
  function devId(){ try { var k = 'sr_demo_dev', v = localStorage.getItem(k); if (!v){ v = 'demo-' + Math.random().toString(36).slice(2) + Date.now().toString(36); localStorage.setItem(k, v); } return v; } catch (e) { return 'demo-none'; } }
  function plain(t){ return String(t).replace(/<[^>]+>/g, '').replace(/&deg;/g, '\u00b0'); }
  function pagePrompt(i, fin){
    var s = fin ? null : STEPS[i], sel = st.sel[i], opts = fin ? CHOICES : s.a, picked = sel !== undefined ? opts[sel] : null;
    return 'If the student says anything about wanting to die, suicide or hurting themselves, stop teaching and reply only with a short, warm message that they are not alone and that they can call or text 9-8-8 any time, or call 9-1-1 if they are in danger now. '
      + 'You are the attending physician on a teaching service. A medical student working through an exam question one step at a time is stuck on a step and has paged you. Reply as a page back: no greeting, no sign-off, no markdown, no lists.\n'
      + 'STYLE: a busy attending on rounds. Direct and neutral. 2 to 4 short sentences, 70 words at most. One idea only.\n'
      + (st.solved ? 'The student has already solved the question, so you may discuss the answer openly.\n' : 'NEVER name the diagnosis, the correct answer choice, or which option of this step is right. The student must still make the decision.\n')
      + 'Answer the exact question the student asked, first and directly, using the stem. Stay on this question and on medicine: if asked about anything else, say you only have a minute and bring them back to the stem. Use Canadian spelling. No em dashes or semicolons.\n\n'
      + 'QUESTION: ' + plain(STEM) + '\nCHOICES: ' + CHOICES.map(function(c, k){ return 'ABCDE'.charAt(k) + '. ' + c.t; }).join(' | ')
      + '\nCurrent step asks: ' + (fin ? 'Rule out the choices the stem excludes' : s.q) + (fin ? '' : '\nOptions on this step: ' + s.a.map(function(o){ return o.t; }).join(' | '))
      + (picked ? '\nThe student last picked: ' + picked.t : '\nThe student has not picked yet.');
  }
  async function pageLive(i, fin, thread, onText){
    if (!CFGX.SUPABASE_URL || !window.fetch || !window.TextDecoder) throw 0;
    var turns = [{ role:'user', content:pagePrompt(i, fin) + '\n\nStudent page: ' + thread[0].content }].concat(thread.slice(1).slice(-6));
    var res = await fetch(CFGX.SUPABASE_URL + '/functions/v1/resident', { method:'POST',
      headers:{ 'Content-Type':'application/json', 'apikey':CFGX.SUPABASE_ANON_KEY, 'Authorization':'Bearer ' + CFGX.SUPABASE_ANON_KEY },
      body:JSON.stringify({ input:turns, tier:'default', kind:'aux', feat:'attending', where:'web', app:'sr', dev:devId() }) });
    if (!res.ok) throw res.status;
    var rd = res.body.getReader(), dec = new TextDecoder(), buf = '', text = '';
    for (;;){
      var r = await rd.read(); if (r.done) break;
      buf += dec.decode(r.value, { stream:true }); var ls = buf.split('\n'); buf = ls.pop();
      ls.forEach(function(l){ if (l.indexOf('data:') !== 0) return; try { var j = JSON.parse(l.slice(5).trim()); if (j.type === 'content_block_delta' && j.delta && j.delta.type === 'text_delta'){ text += j.delta.text; onText(text); } } catch (e) {} });
    }
    if (!text.trim()) throw 0;
    return text.trim();
  }
  /* the attending block on a step: the thread so far, quick asks, and a box to type in */
  function attBlock(i, fin, fallback){
    var th = st.pages[i] = st.pages[i] || [], box = el('div', 'd-chat');
    box.appendChild(el('div', 'd-chh', PAGER + '<b>Attending</b><span class="d-on">on call</span>'));
    th.forEach(function(m){ var p = el('p', 'd-bub ' + (m.role === 'user' ? 'me' : 'ai')); p.textContent = m.content; box.appendChild(p); });
    if (st.busy === i) box.appendChild(el('p', 'd-bub ai live', '<span class="d-dots"><i></i><i></i><i></i></span>'));
    function send(msg){
      msg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 280); if (!msg || st.busy != null) return;
      if (CRISIS.test(msg)){ th.push({ role:'user', content:msg }, { role:'assistant', content:HELPLINE }); render(); say(HELPLINE); return; }
      th.push({ role:'user', content:msg }); st.busy = i; render();
      var done = function(t){ th.push({ role:'assistant', content:t }); st.busy = null; if (!body.querySelector('.d-wait')) render(); say('Attending: ' + t); var inp = body.querySelector('.d-ask input'); if (inp) inp.focus({ preventScroll:true }); };
      if (pagesUsed >= PAGES_MAX){ done('That is all the pages I can take on this sample. Open the coach and page me on your own question.'); return; }
      pagesUsed++;
      pageLive(i, fin, th, function(t){ var l = body.querySelector('.d-chat .live'); if (l && st.i === i && st.busy === i) l.textContent = t; })
        .then(done, function(code){ done(code === 429 ? 'I have been paged a lot today. Here is the short version. ' + fallback : fallback); });
    }
    var quick = (st.solved ? ['Why is my first pick wrong?', 'Give me a way to remember this'] : ['Give me a hint', 'What am I missing in the stem?']).filter(function(q){ return !th.some(function(m){ return m.content === q; }); });
    if (quick.length && st.busy == null){ var chips = el('div', 'd-chips'); quick.forEach(function(q){ var b = btn('d-chip', q, 'demo: attending quick ask'); b.addEventListener('click', function(){ send(q); }); chips.appendChild(b); }); box.appendChild(chips); }
    var f = el('form', 'd-ask'); f.setAttribute('novalidate', '');
    f.innerHTML = '<input type="text" maxlength="280" autocomplete="off" enterkeyhint="send" aria-label="Your question for the attending" placeholder="Ask the attending about this step"><button type="submit" class="btn sm" data-track="demo: attending typed ask">Send</button>';
    if (st.busy != null){ f.firstChild.disabled = true; f.lastChild.disabled = true; }
    f.addEventListener('submit', function(e){ e.preventDefault(); send(f.firstChild.value); });
    box.appendChild(f);
    if (st.solved) box.appendChild(el('p', 'd-fine', 'For the full explanation, read the one in your question bank.'));
    return box;
  }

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
    st = { i:-1, sel:[], cross:[{}, {}, {}], first:[], att:[], pages:[], busy:null, ruled:{}, solved:false, anki:0 };
    syncQ(); progress(-1, true); bar.hidden = true; tray.hidden = true; body.textContent = '';
    body.classList.add('idle');
    body.appendChild(el('p', 'd-h', 'Missed this one?'));
    body.appendChild(el('p', 'd-sub', 'Work it out with your senior in three short steps.'));
    body.appendChild(el('p', 'd-try', '<span>Try it now</span><svg viewBox="0 0 64 56" width="58" height="50" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6c22 2 38 12 42 38"/><path d="M36 34l12 12 9-15"/></svg>'));
    var b = btn('btn wide d-page', PAGER + 'Page your senior resident', 'demo: page senior');
    b.addEventListener('click', function(){ body.classList.remove('idle'); bar.hidden = false; go(0, true); });
    body.appendChild(b);
    body.appendChild(el('ol', 'd-prev', '<li><b>Localize</b>Why did the pain move?</li><li><b>Decide</b>Which finding settles it?</li><li><b>Rule out</b>Cross off what the stem excludes</li><li><b>Anki</b>Save the takeaway as a card</li>'));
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
      var fb0 = fin ? 'Go choice by choice. For each one, find the single line in the stem that it cannot explain.' : s.att;
      if (st.att[i]) body.appendChild(attBlock(i, fin, fb0));
      else { var pg = btn('d-att', PAGER + '<span><b>Still stuck?</b> Page the attending</span>', 'demo: page attending'); pg.addEventListener('click', function(){ st.att[i] = 1; render(); var inp = body.querySelector('.d-ask input'); if (inp) inp.focus({ preventScroll:true }); }); body.appendChild(pg); }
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
    body.appendChild(attBlock(N - 1, true, 'Vague then sharp. Visceral fibres cannot point, somatic fibres can. That shift, plus rebound at one point, is the whole question.'));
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
