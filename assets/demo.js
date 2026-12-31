/* Homepage demo: a question bank on the left, the senior resident beside it on the right, laid out like the real coach.
   It opens as a popup over the page from the button in the hero.
   One invented question, worked through to an Anki card. Everything is scripted in this file: nothing is sent and no AI is called. */
(function(){
  var fig = document.querySelector('.n-vis'), open = document.querySelector('.n-hero .d-open'); if (!fig || !open) return;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LOGO = (fig.querySelector('svg.lg') || {}).outerHTML || '';
  var PAGER = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="13" height="10" rx="2"/><path d="M6.5 13h6M17 5.5a5 5 0 0 1 3.5 3.5M16 2a8.500 8.500 0 0 1 6 6"/></svg>';
  var ANKI_LOGO = '<img class="ak-logo" src="assets/anki-logo.png?v=2" alt="" width="20" height="20"><span>Anki</span>';

  var STEM = 'A 19-year-old man has 18 hours of abdominal pain that began near the umbilicus and moved to the right lower quadrant. Temperature is 38.6&deg;C. He lies still on the stretcher. There is guarding and rebound tenderness at McBurney point.\n\nWhich of the following is the most likely diagnosis?';
  var CHOICES = [
    { t:'Mesenteric adenitis', why:'It follows a viral illness and the tenderness shifts when the patient rolls. It does not give guarding and rebound.' },
    { t:'Acute appendicitis', keep:1 },
    { t:'Ureteric colic', why:'Colicky flank-to-groin pain in a patient who cannot lie still. This one will not move and has rebound.' },
    { t:'Crohn disease', why:'A first presentation builds over weeks, usually with diarrhea and weight loss, not over 18 hours.' },
    { t:'Gastroenteritis', why:'Vomiting and diarrhea lead the story and the abdomen stays soft.' }
  ];
  var STEPS = [
    { tag:'Localizing', q:'The pain started at the umbilicus, then moved to the right lower quadrant. Why?', hint:'Think about what is being irritated now.',
      att:'The gut itself cannot point to where it hurts. What sits next to it that can?',
      a:[ { t:'The inflammation spread to nearby bowel', n:'Where gut pain is felt depends on the organ, not its neighbours. What changes when a dull ache turns sharp and fixed?' },
          { t:'The peritoneum over it is now inflamed', ok:1, n:'Yes. The gut gives a vague midline ache. Once the lining beside it is inflamed, the pain becomes sharp and stays in one spot.' },
          { t:'Referred pain moved to a new dermatome', n:'Referred pain stays where it started. Something new is being irritated. What is it?' } ] },
    { tag:'Deciding finding', q:'Which finding best separates this from its closest look-alike?', hint:'Two of these fit more than one choice.',
      att:'Fever and pain in this spot are shared by more than one choice. Which finding needs an inflamed lining?',
      a:[ { t:'Fever of 38.6\u00b0C', n:'Fever says something is inflamed, but several choices can do that. Which finding is more specific?' },
          { t:'Guarding and rebound', ok:1, n:'Right. Those need the lining at that spot to be inflamed, and the look-alikes do not do that.' },
          { t:'Pain for 18 hours', n:'The timing fits, but it fits other sudden causes too. Look at the examination.' } ] }
  ];
  var N = STEPS.length + 1, TAKE = 'Pain that shifts and turns sharp means the lining beside the organ is now inflamed.';
  var KEEP = 'The stem does not exclude this one. Leave it in play and rule out the others.';

  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, html, track){ var b = el('button', cls, html); b.type = 'button'; if (track) b.setAttribute('data-track', track); return b; }
  function say(t){ live.textContent = ''; setTimeout(function(){ live.textContent = t; }, 30); }
  function letter(i){ return '<span class="d-l" aria-hidden="true">' + 'ABCDE'.charAt(i) + '</span>'; }

  var ICONS = '<span class="p-ic" aria-hidden="true">' + ['M4 20v-7M10 20V5M16 20v-10M2 20h18', 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 16.8v.1', 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4.5 20.5c.8-4 3.6-5.5 7.5-5.5s6.7 1.5 7.5 5.5'].map(function(d){ return '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; }).join('') + '</span>';
  var pane, bar, tab, body, foot, tray, live, qlist, qend, st, pop, stem;

  /* Paging the attending for real: the typed question goes to the same coach the app uses. If it cannot be reached, the written hint is shown. */
  var CFGX = window.SR_CONFIG || {}, PAGES_MAX = 5, pagesUsed = 0;
  var CRISIS = /\b(kill(ing)?\s+myself|end(ing)?\s+my\s+(own\s+)?life|(want|wanna|wanted|wanting)\s+to\s+die|don'?t\s+want\s+to\s+(live|be\s+alive|be\s+here\s+anymore|wake\s+up)|no\s+reason\s+to\s+(live|go\s+on)|better\s+off\s+dead|(hurt|cut|harm)(ing)?\s+myself|i'?\s*a?m\s+(feeling\s+|so\s+)?suicidal|i\s+feel\s+(so\s+)?suicidal|(thinking|thoughts)\s+(about|of)\s+(suicide|killing\s+myself|ending\s+(it|my\s+life)))\b/i;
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
  /* the attending block on a step: the thread so far and a box to type in */
  /* the attending stays tucked behind this button until it is pressed */
  function attPill(key){
    var b = btn('d-att', PAGER + '<span><b>Still stuck?</b> Page the attending</span><span class="d-on">on call</span>', 'demo: page attending');
    b.addEventListener('click', function(){ st.att[key] = 1; render(); show('.d-chat'); var inp = body.querySelector('.d-ask input'); if (inp) inp.focus({ preventScroll:true }); });
    return b;
  }
  function attBlock(i, fin, fallback){
    var th = st.pages[i] = st.pages[i] || [], box = el('div', 'd-chat');
    box.appendChild(el('div', 'd-chh', PAGER + '<b>Attending</b><span class="d-on">on call</span>'));
    th.forEach(function(m){ var p = el('p', 'd-bub ' + (m.role === 'user' ? 'me' : 'ai')); p.textContent = m.content; box.appendChild(p); });
    if (st.busy === i) box.appendChild(el('p', 'd-bub ai live', '<span class="d-dots"><i></i><i></i><i></i></span>'));
    function send(msg){
      msg = String(msg || '').replace(/\s+/g, ' ').trim().slice(0, 280); if (!msg || st.busy != null) return;
      if (CRISIS.test(msg.replace(/[\u2018\u2019]/g, "'"))){ th.push({ role:'user', content:msg }, { role:'assistant', content:HELPLINE }); render(); show('.d-chat'); say(HELPLINE); return; }
      th.push({ role:'user', content:msg }); st.busy = i; render(); show('.d-chat');
      var done = function(t){ th.push({ role:'assistant', content:t }); st.busy = null; render(); show('.d-chat'); say('Attending: ' + t); var inp = body.querySelector('.d-ask input'); if (inp) inp.focus({ preventScroll:true }); };
      if (pagesUsed >= PAGES_MAX){ done('That is all the pages I can take on this sample. Open the coach and page me on your own question.'); return; }
      pagesUsed++;
      pageLive(i, fin, th, function(t){ var l = body.querySelector('.d-chat .live'); if (l && st.i === i && st.busy === i){ l.textContent = t; show('.d-chat'); } })
        .then(done, function(code){ done(code === 429 ? 'I have been paged a lot today. Here is the short version. ' + fallback : fallback); });
    }
    var f = el('form', 'd-ask'); f.setAttribute('novalidate', '');
    f.innerHTML = '<input type="text" maxlength="280" autocomplete="off" enterkeyhint="send" aria-label="Your question for the attending" placeholder="' + (st.solved ? 'Still have a question?' : 'What is confusing you on this step?') + '"><button type="submit" class="btn sm" data-track="demo: attending typed ask">Page</button>';
    if (st.busy != null){ f.firstChild.disabled = true; f.lastChild.disabled = true; }
    f.addEventListener('submit', function(e){ e.preventDefault(); send(f.firstChild.value); });
    box.appendChild(f);
    if (st.solved) box.appendChild(el('p', 'd-fine', 'For the full explanation, read the one in your question bank.'));
    return box;
  }

  function build(){
    fig.remove();
    /* the card in the hero grows into the popup, and the popup shrinks back into it. Only transform and opacity move */
    var card = document.querySelector('.o-hero .o-card'), run = null;
    function move(from, shut){
      var z = pop.getBoundingClientRect(), c = card.cloneNode(true), end = function(){ run.a.forEach(function(x){ x.cancel(); }); c.remove(); run = null; };
      c.className = 'o-card fly'; c.inert = true; c.setAttribute('aria-hidden', 'true'); c.style.width = from.width + 'px'; c.style.height = from.height + 'px'; c.style.boxSizing = 'border-box';
      c.style.transform = 'scale(' + pop.clientWidth / from.width + ',' + pop.clientHeight / from.height + ')'; pop.appendChild(c); card.classList.add('gone');
      var t = { duration:shut ? 340 : 480, easing:'cubic-bezier(.3,0,.15,1)', fill:'both', direction:shut ? 'reverse' : 'normal' }, f = { duration:t.duration, fill:'both', direction:t.direction };
      run = { shut:shut, a:[
        pop.animate([{ transformOrigin:'0 0', transform:'translate(' + (from.left - z.left) + 'px,' + (from.top - z.top) + 'px) scale(' + from.width / z.width + ',' + from.height / z.height + ')' }, { transformOrigin:'0 0', transform:'none' }], t),
        c.animate([{ opacity:1 }, { opacity:1, offset:.26 }, { opacity:0, offset:.5 }, { opacity:0 }], f),
        pop.animate([{ opacity:0 }, { opacity:1 }], { duration:t.duration, fill:'both', direction:t.direction, pseudoElement:'::backdrop' })] };
      run.a[0].onfinish = function(){ var s = run.shut; if (s) pop.close(); end(); };
    }
    function turn(){ run.shut = !run.shut; run.a.forEach(function(x){ x.reverse(); }); }
    function up(){
      if (pop.open){ if (run && run.shut) turn(); return; }
      var from = card && !calm && pop.animate && card.getBoundingClientRect();
      pop.showModal(); st.t0 = st.t0 || Date.now(); document.documentElement.classList.add('d-lock');
      if (card && st.i < 0) begin();          // the card shows step 1, so the popup opens on step 1
      if (from) move(from, false);
    }
    function down(){
      if (run){ if (!run.shut) turn(); return; }
      if (!card || calm || !pop.animate) pop.close(); else move(card.getBoundingClientRect(), true);
    }
    open.addEventListener('click', up);
    if (card) card.addEventListener('click', function(e){ if (!e.target.closest('button')) up(); });
    /* the hero shows step 1 for real: picking a choice there opens the sample with that choice made */
    [].forEach.call(document.querySelectorAll('.n-hero [data-pick]'), function(b){ b.addEventListener('click', function(){
      var k = +b.getAttribute('data-pick'); up(); if (st.solved) return;
      if (st.i !== 0) go(0); if (st.sel[0] !== k){ st.cross[0][k] = false; pick(k, STEPS[0].a[k], false); }
    }); });

    pop = el('dialog', 'd-pop n-demo'); pop.setAttribute('aria-label', 'Sample question with the senior resident beside it');
    var x = btn('d-close', '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>', 'demo: close'); x.setAttribute('aria-label', 'Close the sample question');
    x.addEventListener('click', down); pop.appendChild(x);
    var downOn = null; pop.addEventListener('mousedown', function(e){ downOn = e.target; });          // a drag that starts on the stem and ends outside is a highlight, not a close
    pop.addEventListener('click', function(e){ if (e.target === pop && downOn === pop) down(); });          // a click on the dimmed page behind it. Closing keeps the place
    pop.addEventListener('cancel', function(e){ if (e.target === pop && e.cancelable){ e.preventDefault(); down(); } });
    pop.addEventListener('close', function(){ document.documentElement.classList.remove('d-lock'); if (card) card.classList.remove('gone'); });
    var win = el('div', 'd-win');
    var qb = el('div', 'd-qb');
    var top = el('div', 'd-qt', '<span><b>QBank Item 14 of 20</b><small>Question ID 4821</small></span><span class="r" aria-hidden="true"><span>Previous</span><span>Next</span><span>Lab values</span><span>Calculator</span></span>'); qb.appendChild(top);
    var mid = el('div', 'd-qm'), nos = el('div', 'd-qno'), page = el('div', 'd-qp'); nos.setAttribute('aria-hidden', 'true');
    for (var n = 1; n <= 20; n++) nos.appendChild(el('i', n === 14 ? 'on' : '', n));
    stem = el('p', 'd-stem'); page.appendChild(stem);
    /* the question bank's own answer: the visitor picks one and submits it, whenever they like. The coach never does it for them */
    qlist = el('ol', 'd-ch'); qlist.setAttribute('role', 'radiogroup'); qlist.setAttribute('aria-label', 'Answer choices');
    CHOICES.forEach(function(c, i){
      var li = el('li', '', '<label><input type="radio" name="d-ans" data-track="demo: answer picked">' + 'ABCDE'.charAt(i) + '. ' + c.t + '</label>'); li.setAttribute('role', 'presentation');
      li.querySelector('input').addEventListener('change', function(){ if (st.right) return; st.ans = i; st.wrong = false; drawEnd(); }); qlist.appendChild(li);
    });
    page.appendChild(qlist); qend = el('div', 'd-qe'); page.appendChild(qend);
    mid.appendChild(nos); mid.appendChild(page); qb.appendChild(mid);
    var end = el('div', 'd-qf', '<span>Suspend</span><span>End block</span>'); end.setAttribute('aria-hidden', 'true'); qb.appendChild(end); win.appendChild(qb);
    pane = el('div', 'd-sr');
    pane.appendChild(el('div', 'd-srh', LOGO + '<b>My Senior Resident</b>' + ICONS));
    tab = el('span', 'd-tab', '<i></i>19 years, abdominal pain'); pane.appendChild(tab);
    bar = el('div', 'd-bar'); bar.setAttribute('aria-hidden', 'true'); for (var i = 0; i < N; i++) bar.appendChild(el('i')); pane.appendChild(bar);
    body = el('div', 'd-body'); pane.appendChild(body);
    foot = el('div', 'd-foot'); pane.appendChild(foot); tray = el('div', 'd-tray');
    live = el('p', 'd-live'); live.setAttribute('role', 'status'); pane.appendChild(live);
    win.appendChild(pane); pop.appendChild(win); document.body.appendChild(pop);
    start();
    document.addEventListener('mouseup', function(){ setTimeout(markSel, 0); });
    if (window.matchMedia && matchMedia('(pointer:coarse)').matches){          // on a phone the selection handles send no mouse events, so wait until they rest
      var rest; document.addEventListener('selectionchange', function(){ clearTimeout(rest); rest = setTimeout(markSel, 900); });
    }
    stem.addEventListener('click', function(e){
      var m = e.target.closest('mark'); if (!m || !getSelection().isCollapsed) return;
      for (var i = +m.dataset.a; i < +m.dataset.b; i++) st.hl[i] = 0;
      drawStem();
    });
  }

  /* highlighting: drag over the stem to mark it yellow, click a mark to remove it. st.hl holds one flag for each character */
  function drawStem(){
    var t = plain(STEM), i = 0; stem.textContent = '';
    while (i < t.length){
      var a = i, on = !!st.hl[i]; while (i < t.length && !!st.hl[i] === on) i++;
      if (on){ var m = el('mark'); m.textContent = t.slice(a, i); m.dataset.a = a; m.dataset.b = i; stem.appendChild(m); }
      else stem.appendChild(document.createTextNode(t.slice(a, i)));
    }
  }
  function markSel(){
    var sel = window.getSelection(); if (!pop.open || !sel || sel.isCollapsed || !sel.rangeCount) return;
    var r = sel.getRangeAt(0); if (!r.intersectsNode(stem)) return;
    function at(node, off, end){          // the character this end of the selection sits on, held inside the stem
      if (!stem.contains(node)) return end;
      var x = document.createRange(); x.selectNodeContents(stem); x.setEnd(node, off); return x.toString().length;
    }
    var t = plain(STEM), a = at(r.startContainer, r.startOffset, 0), b = at(r.endContainer, r.endOffset, t.length);
    var gap = function(i){ return /\s/.test(t.charAt(i)); };
    while (a < b && gap(a)) a++; while (b > a && gap(b - 1)) b--;
    if (a >= b) return;
    while (a > 0 && !gap(a - 1)) a--; while (b < t.length && !gap(b)) b++;          // whole words
    if (/[.,?]/.test(t.charAt(b - 1))) b--;
    for (var i = a; i < b; i++) st.hl[i] = 1;
    sel.removeAllRanges(); drawStem();
  }

  function progress(n, done){ [].forEach.call(bar.children, function(x, i){ x.className = i < n ? 'on' : (i === n && !done ? 'now' : ''); }); }
  function fb(cls, lab, text){ return el('div', 'd-fb ' + cls, '<b>' + lab + '</b>' + text); }

  /* under the choices: Submit, then what the question bank says. A wrong answer is marked, never corrected, and can be changed */
  function drawEnd(){
    [].forEach.call(qlist.children, function(x, k){ var b = x.querySelector('input'); x.className = k === st.ans ? (st.right ? 'yes' : st.wrong ? 'no' : '') : ''; b.checked = k === st.ans; b.disabled = !!st.right && k !== st.ans; });
    qend.textContent = '';
    if (st.right || st.wrong){
      var sec = Math.max(1, Math.round((Date.now() - (st.t0 || Date.now())) / 1000)); st.took = st.took || (sec >= 60 ? Math.floor(sec / 60) + ' min ' : '') + sec % 60 + ' sec';
      qend.appendChild(el('div', 'd-res' + (st.right ? '' : ' no'), st.right ? '<span><b>Correct</b>' + (st.solved ? 'You worked it out' : 'Page your senior resident to see why') + '</span><span><b>' + st.took + '</b>Time spent</span>' : '<span><b>Incorrect</b>Page your senior resident, then pick again</span>'));
      return;
    }
    var b = btn('d-go', 'Submit', 'demo: submit answer'); b.disabled = st.ans == null;
    b.addEventListener('click', function(){ st.right = !!CHOICES[st.ans].keep; st.wrong = !st.right; drawEnd(); say(qend.textContent); qlist.children[st.ans].querySelector('input').focus({ preventScroll:true }); if (qend.scrollIntoView) qend.scrollIntoView({ block:'nearest' }); });
    qend.appendChild(b);
  }

  function start(){
    st = { i:-1, sel:[], cross:[{}, {}, {}], first:[], att:[], pages:[], busy:null, ruled:{}, solved:false, anki:0, hl:[], ans:null, t0:pop && pop.open ? Date.now() : 0 };
    drawStem();
    drawEnd(); progress(-1, true); bar.hidden = true; tab.hidden = true; foot.hidden = true; body.textContent = ''; body.scrollTop = 0;
    body.classList.add('idle');
    body.appendChild(el('p', 'd-h', 'Stuck?'));
    body.appendChild(el('p', 'd-sub', 'Do not guess. Page your senior resident.'));
    body.appendChild(el('p', 'd-try', '<span>Try it now</span><svg viewBox="0 0 64 56" width="58" height="50" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 6c22 2 38 12 42 38"/><path d="M36 34l12 12 9-15"/></svg>'));
    var b = btn('btn wide d-page', PAGER + 'Page your senior resident', 'demo: page senior');
    b.addEventListener('click', begin);
    body.appendChild(b);
  }

  function begin(){ body.classList.remove('idle'); bar.hidden = false; tab.hidden = false; go(0); }
  function go(i){
    st.i = i; tab.classList.toggle('ok', st.solved); progress(i, st.solved && i === N - 1); render(); body.scrollTop = 0;
    var h = body.querySelector('.d-h'); if (h) h.focus({ preventScroll:true });
  }

  /* the popup keeps one size, so the coach scrolls inside itself. This brings a part that has just appeared into view */
  function show(sel){
    var e = body.querySelector(sel); if (!e) return;
    var over = e.getBoundingClientRect().bottom + 12 - body.getBoundingClientRect().bottom; if (over > 0) body.scrollTop += over;
  }

  /* one step, drawn from state the way the coach draws it: pick, feedback, cross out, page the attending, Back and Continue */
  function render(focusK){
    var i = st.i, fin = i === N - 1, s = fin ? null : STEPS[i];
    var opts = fin ? CHOICES.map(function(c){ return { t:c.t, ok:!c.keep, n:c.keep ? KEEP : c.why }; }) : s.a;
    var done = st.solved && fin, at = body.scrollTop;
    body.textContent = '';
    body.appendChild(el('div', 'd-top', '<span>Step ' + (i + 1) + ' of ' + N + '</span><span>' + (done ? 'Solved' : fin ? 'Final rule-out' : s.tag) + '</span>'));
    if (done) reveal(); else drawStep();
    drawFoot(); body.scrollTop = at;

    function drawStep(){
      var q = el('h3', 'd-h', fin ? 'Rule out the choices the stem excludes' : s.q); q.tabIndex = -1; body.appendChild(q);
      if (!fin) body.appendChild(el('p', 'd-sub', s.hint));
      var list = el('div', 'd-opts'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', fin ? 'Answer choices' : 'Your answer');
      opts.forEach(function(o, k){
        var picked = st.sel[i] === k, ruled = fin && st.ruled[k], crossed = !ruled && st.cross[i][k];
        var cls = 'd-opt' + (picked && !ruled ? ' sel ' + (fin ? 'warn' : (o.ok ? 'good' : 'bad')) : '') + (ruled ? ' ruled' : '') + (crossed ? ' crossed' : '');
        var row = el('div', 'd-row');
        var b = btn(cls, letter(k) + '<span class="t">' + o.t + '</span>', 'demo: step ' + (i + 1) + ' pick');
        b.setAttribute('aria-pressed', picked || ruled ? 'true' : 'false');
        b.addEventListener('click', function(){ pick(k, o, fin); });
        row.appendChild(b);
        var x = btn('d-x' + (crossed || ruled ? ' on' : ''), 'abc', 'demo: cross out'); x.setAttribute('aria-label', 'Cross out ' + o.t); x.title = 'Cross out';
        x.setAttribute('aria-pressed', crossed || ruled ? 'true' : 'false');
        x.addEventListener('click', function(){ fin ? pick(k, o, true) : (st.cross[i][k] = !st.cross[i][k], render()); });
        row.appendChild(x);
        list.appendChild(row);
      });
      body.appendChild(list);
      var p = st.sel[i], o = p !== undefined ? opts[p] : null;
      if (o) body.appendChild(fin ? (o.ok ? fb('good', 'Ruled out', o.n) : fb('warn', 'Keep in play', o.n)) : (o.ok ? fb('good', 'Correct', o.n) : fb('bad', 'Not quite', o.n)));
      var fb0 = fin ? 'Go choice by choice. For each one, find the single line in the stem that it cannot explain.' : s.att;
      if (st.att[i]) body.appendChild(attBlock(i, fin, fb0));
      else body.appendChild(attPill(i));
      if (focusK !== undefined){ var t = list.children[focusK] && list.children[focusK].firstChild; if (t) t.focus({ preventScroll:true }); }
    }
    function drawFoot(){
      foot.textContent = ''; foot.hidden = false;
      var back = btn('btn ghost sm', 'Back', 'demo: back');
      back.disabled = i === 0; back.addEventListener('click', function(){ go(i - 1); }); foot.appendChild(back);
      var right = el('span', 'd-right');
      if (!fin){ var n = btn('btn sm', 'Continue', 'demo: continue ' + (i + 1)); n.disabled = st.sel[i] === undefined; n.addEventListener('click', function(){ go(i + 1); }); right.appendChild(n); }
      else if (done){
        var redo = btn('btn ghost sm', 'Redo', 'demo: redo'); redo.addEventListener('click', function(){ start(); body.classList.remove('idle'); bar.hidden = false; tab.hidden = false; go(0); }); right.appendChild(redo);
        var a = el('a', 'btn sm', 'Try your own question'); a.href = 'app/#try'; a.setAttribute('data-track', 'demo: try your own'); right.appendChild(a);
      }
      foot.appendChild(right);
    }
  }

  function pick(k, o, fin){
    var i = st.i;
    if (fin){
      if (st.first[i] === undefined) st.first[i] = o.ok ? 'good' : 'bad';
      if (!o.ok){ st.sel[i] = st.sel[i] === k ? undefined : k; render(k); show('.d-fb'); if (st.sel[i] === k) say(o.n); return; }
      if (st.ruled[k]){ delete st.ruled[k]; if (st.sel[i] === k) st.sel[i] = undefined; }
      else { st.ruled[k] = 1; st.sel[i] = k; say(o.n); }
      if (Object.keys(st.ruled).length === CHOICES.length - 1){ st.solved = true; tab.classList.add('ok'); progress(N, true); render(); body.scrollTop = 0; say('One choice is left standing. You ruled out the rest yourself.'); var r = body.querySelector('.d-stood'); if (r) r.focus({ preventScroll:true }); return; }
      render(k); show('.d-fb'); return;
    }
    if (st.cross[i][k]){ st.cross[i][k] = false; render(k); return; }          // clicking a crossed-out option uncrosses it
    if (st.sel[i] === k){ st.sel[i] = undefined; render(k); return; }           // clicking the chosen option again takes it back
    st.sel[i] = k; if (st.first[i] === undefined) st.first[i] = o.ok ? 'good' : 'bad';
    render(k); show('.d-fb'); say((o.ok ? 'Correct. ' : 'Not quite. ') + o.n);
  }

  function reveal(){
    var stood = el('p', 'd-stood', 'One choice is left standing. You ruled out the rest yourself.'); stood.tabIndex = -1; body.appendChild(stood);
    body.appendChild(el('div', 'd-take', '<b>Takeaway</b>' + TAKE));
    drawTray(); body.appendChild(tray);
    var ok = 0, slips = [];
    for (var i = 0; i < N; i++){ if (st.first[i] === 'good') ok++; else slips.push(i < STEPS.length ? STEPS[i].tag.toLowerCase() : 'the final rule-out'); }
    body.appendChild(el('p', 'd-score', '<b>' + ok + ' of ' + N + '</b> decisions right on the first try.' + (slips.length ? ' You slipped on ' + slips.join(' and ') + '.' : '')));
    body.appendChild(!st.att[N] ? attPill(N) : attBlock(N - 1, true, 'Vague then sharp. Visceral fibres cannot point, somatic fibres can. That shift, plus rebound at one point, is the whole question.'));
  }

  /* the payoff once the question is solved: the Anki button, and the card it makes */
  function drawTray(){
    tray.textContent = '';
    var take = body.querySelector('.d-take'); if (take) take.hidden = st.anki > 0;          // the card says the same thing
    if (st.anki === 0){
      var b = btn('btn d-anki', ANKI_LOGO, 'demo: anki');
      b.addEventListener('click', function(){ st.anki = 1; drawTray(); show('.d-tray'); var a = tray.querySelector('.d-add'); if (a) a.focus({ preventScroll:true }); });
      tray.appendChild(el('b', 'd-hint', 'Turn this into a card')); tray.appendChild(b);
      return;
    }
    var c = document.querySelector('.ak-cloze').cloneNode(true); c.classList.add('shown');          // the same Anki window the page shows further down
    tray.appendChild(c);
    if (st.anki === 1){ var add = btn('btn sm d-add', 'Add to Anki', 'demo: add to deck'); add.addEventListener('click', function(){ st.anki = 2; drawTray(); show('.d-tray'); say('Card added to your deck.'); var g = tray.querySelector('a'); if (g) g.focus({ preventScroll:true }); }); tray.appendChild(add); }
    else { var row = el('div', 'd-end'); row.appendChild(el('span', 'd-added', 'Added to your deck')); var go2 = el('a', 'btn sm', 'Now try your own question'); go2.href = 'app/#try'; go2.setAttribute('data-track', 'demo: try your own after card'); row.appendChild(go2); tray.appendChild(row); }
  }

  build();
})();
