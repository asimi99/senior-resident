(function(){
  var VER = ''; try { VER = chrome.runtime.getManifest().version; } catch(e){ return; }
  if (window.top !== window || window.__srLoaded === VER) return;
  window.__srLoaded = VER;
  var stale = document.getElementById('sr-tab'); if (stale) stale.remove();

  var host = location.hostname, SRC = '';
  var IS_UW = /uworld\.com$/.test(host);   /* site with a known question layout */

  var tab = document.createElement('button'); tab.id = 'sr-tab'; tab.type = 'button';
  tab.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 11l7-6 7 6"/><path d="M5 19l7-6 7 6" opacity=".6"/></svg><span class="sr-label">My Senior Resident</span><span class="sr-arrow" aria-hidden="true">&#8250;</span>';
  tab.title = 'My Senior Resident (Alt+S)';
  document.documentElement.appendChild(tab);
  var isOpen = false, bgState = 'idle';
  function setOpen(v){ var was = isOpen; isOpen = v; if (v && !was) setTimeout(function(){ pushStruck(false); }, 600); tab.classList.remove('closing'); tab.classList.toggle('open', v); tab.title = v ? 'Close My Senior Resident' : 'My Senior Resident (Alt+S)'; }
  function send(m, cb){ try { chrome.runtime.sendMessage(m, function(r){ void chrome.runtime.lastError; if (cb) cb(r); }); } catch(e){ if (cb) cb(null); } }
  tab.addEventListener('click', function(){
    if (isOpen){ tab.classList.add('closing'); send({ t: 'close' }); setTimeout(function(){ setOpen(false); }, 280); return; }
    send({ t: 'open' }, function(r){ if (!r || !r.ok) tab.title = 'Click the My Senior Resident icon in the toolbar to open'; });
  });

  function clean(t){ return (t || '').replace(/ /g, ' ').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim(); }
  function hash(s){ var h = 5381; for (var i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0; return 'h' + (h >>> 0).toString(36); }
  function visible(el){ var r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; }

  /* known question layout */
  function uwQid(){ var m = (document.body.innerText || '').match(/Question Id:?\s*(\d{3,7})/i); return m ? m[1] : ''; }
  function itemNo(){
    var t = document.body.innerText || '';
    var m = t.match(/\b(?:Item|Question)\s*:?\s*#?\s*(\d{1,3})\s*(?:of|\/)\s*\d{1,3}\b/i); if (m) return m[1];
    var k = t.search(/Question\s*Id/i);
    if (k >= 0){ m = t.slice(Math.max(0, k - 200), k + 200).replace(/Question\s*Id:?\s*\d+/i, ' ').match(/\b(\d{1,3})\s*(?:of|\/)\s*(\d{1,3})\b/); if (m) return m[1]; }
    var els = document.querySelectorAll('tr[class*="selected" i],tr[class*="active" i],tr[class*="current" i],li[class*="selected" i],li[class*="active" i],[aria-current="true"],[aria-current="page"]');
    for (var i = 0; i < els.length; i++){ var x = clean(els[i].innerText).match(/^(\d{1,3})(?!\d)/); if (x) return x[1]; }
    return '';
  }
  function uwStem(){ return document.querySelector('.question-content') || document.querySelector('#questionText') || document.querySelector('[class*="question-content"]') || document.querySelector('[id*="questionText"]'); }
  function isStruck(row){
    if (!row) return false;
    var els = [row].concat(Array.prototype.slice.call(row.querySelectorAll('*'), 0, 40));
    for (var i = 0; i < els.length; i++){ try { if ((getComputedStyle(els[i]).textDecorationLine || '').indexOf('line-through') >= 0) return true; } catch(e){} }
    return false;
  }
  /* after the student submits, the question bank marks the right choice (a check icon with a 'correct' class) */
  function isKey(row){ if (!row) return false; try { return !!row.querySelector('.correctanswer, [class*="correct-answer" i], [class~="correct"]') && !row.querySelector('[class*="wronganswer" i]'); } catch(e){ return false; } }
  function bankKey(){ var k = choiceRows().filter(function(o){ return o.key; }); return k.length === 1 ? k[0].t : ''; }
  /* the choice the student picked: the checked radio, or the row the bank marks as their wrong answer */
  function bankMine(){ var k = choiceRows().filter(function(o){ return o.mine; }); return k.length === 1 ? k[0].t : ''; }
  function isMine(r, row){
    try {
      if (r.checked || r.getAttribute('aria-checked') === 'true') return true;
      if (row && row.querySelector('[class*="wronganswer" i], [class*="incorrect" i], [class*="radio-checked" i], [aria-checked="true"]')) return true;
      for (var p = r, i = 0; i < 4 && p; i++, p = p.parentElement){ if (/radio-checked|\bchecked\b|\bchosen\b|useranswer|user-answer/i.test(typeof p.className === 'string' ? p.className : '')) return true; }
      return false;
    } catch(e){ return false; }
  }
  function choiceRows(){
    var out = [];
    document.querySelectorAll('input[type=radio]').forEach(function(r){
      var el = r, best = '', row = null;
      for (var k = 0; k < 7 && el.parentElement; k++){
        el = el.parentElement;
        if (el.querySelectorAll('input[type=radio]').length > 1) break;
        var t = clean(el.innerText); if (t.length > 1){ best = t; row = el; }
      }
      best = best.replace(/\s*\(\d{1,3}%\)\s*$/, '').replace(/\s*\n\s*/g, ' ');
      if (best) out.push({ t:best, struck:isStruck(row), key:isKey(row), mine:isMine(r, row) });
    });
    out.forEach(function(o, i){ if (!/^[A-J][.)]\s/.test(o.t)) o.t = String.fromCharCode(65 + i) + '. ' + o.t; });
    return out;
  }
  function radioChoices(){ return choiceRows().map(function(o){ return o.t; }); }
  function struckChoices(){ return choiceRows().filter(function(o){ return o.struck; }).map(function(o){ return o.t; }); }

  /* Any other question bank: find the answer choices, then the block that holds them and the stem */
  function choiceEls(){
    var sets = ['input[type=radio]', '[role=radio]', '[role=option]', '[data-testid*="answer" i],[class*="answer-option" i],[class*="answerOption" i],[class*="answer-choice" i],[class*="AnswerChoice" i]'];
    for (var i = 0; i < sets.length; i++){
      var els = Array.prototype.filter.call(document.querySelectorAll(sets[i]), function(e){ return visible(e) || (e.parentElement && visible(e.parentElement)); });
      if (els.length >= 3 && els.length <= 16) return els;
    }
    return [];
  }
  function questionBlock(){
    var els = choiceEls(); if (!els.length) return null;
    var anc = els[0];
    while (anc && !els.every(function(e){ return anc.contains(e); })) anc = anc.parentElement;
    for (var k = 0; anc && anc.parentElement && anc.parentElement !== document.documentElement && k < 8; k++){
      var len = clean(anc.innerText).length, choicesLen = els.reduce(function(a, e){ return a + clean((e.closest('label,li,button,[role=radio],[role=option]') || e.parentElement || e).innerText).length; }, 0);
      if (len - choicesLen > 220) break;
      anc = anc.parentElement;
    }
    return anc;
  }
  function stemKey(){
    if (IS_UW) return uwQid();
    var b = questionBlock(); if (!b) return '';
    var t = clean(b.innerText); return t.length > 120 ? hash(t.slice(0, 400)) : '';
  }
  /* pictures in the question. Each one is fetched as a file; if the site blocks that, it is copied from the page,
     and if that is blocked too its spot on screen is kept so a screenshot can be cropped to it. */
  var MISS = [];
  function picEls(el){
    var out = [], seen = new Set(), roots = el ? [el] : [];
    if (el && el.parentElement) roots.push(el.parentElement);
    roots.forEach(function(r){ r.querySelectorAll('img, canvas, svg image, [style*="background-image"]').forEach(function(x){ if (!seen.has(x) && visible(x)){ seen.add(x); out.push(x); } }); });
    return out;
  }
  async function images(el){
    var list = []; MISS = [];
    var els = picEls(el);
    for (var i = 0; i < els.length && list.length < 4; i++){
      var im = els[i], r = im.getBoundingClientRect();
      if (r.width < 80 || r.height < 60) continue;
      var got = null;
      if (im.tagName === 'IMG'){
        try { var b = await (await fetch(im.currentSrc || im.src, { credentials: 'include' })).blob(); if (/^image\//.test(b.type)) got = b; } catch(e){}
        if (!got){ try { var cv = document.createElement('canvas'); cv.width = im.naturalWidth || r.width; cv.height = im.naturalHeight || r.height; cv.getContext('2d').drawImage(im, 0, 0, cv.width, cv.height); got = await new Promise(function(res){ cv.toBlob(res, 'image/png'); }); } catch(e){ got = null; } }
      } else if (im.tagName === 'CANVAS'){
        try { got = await new Promise(function(res){ im.toBlob(res, 'image/png'); }); } catch(e){ got = null; }
      }
      if (got) list.push(got); else MISS.push(im);
    }
    return list;
  }
  /* the stem talks about a picture but none could be read: screenshot the screen and crop to the pictures, or to the question */
  var PIC_WORDS = /\b(image|images|photo|photograph|picture|figure|exhibit|x-?ray|radiograph|ultrasound image|ecg|ekg|electrocardiogram|peripheral (blood )?smear|biopsy (specimen|is shown)|histolog\w*|micrograph|fundus|dermatoscop\w*|(is|are) shown (below|here|in the))\b/i;
  async function shotOf(els){
    try {
      els[0].scrollIntoView({ block: 'center' }); await new Promise(function(r){ setTimeout(r, 250); });
      var url = await chrome.runtime.sendMessage({ t: 'shot' }); if (!url) return [];
      var img = new Image(); await new Promise(function(r){ img.onload = r; img.onerror = r; img.src = url; });
      var k = img.width / innerWidth, out = [];
      for (var i = 0; i < els.length && out.length < 3; i++){
        var r = els[i].getBoundingClientRect(); if (r.width < 40 || r.height < 40) continue;
        var cv = document.createElement('canvas'); cv.width = Math.round(r.width * k); cv.height = Math.round(Math.min(r.height, innerHeight) * k);
        cv.getContext('2d').drawImage(img, Math.max(0, r.left * k), Math.max(0, r.top * k), cv.width, cv.height, 0, 0, cv.width, cv.height);
        var b = await new Promise(function(res){ cv.toBlob(res, 'image/png'); }); if (b) out.push(b);
      }
      return out;
    } catch(e){ return []; }
  }
  /* A picture is missing only when the page points to one: a link or button to an exhibit, an image box that did not load,
     or the stem saying something is shown. A finding written out in words ("Chest x-ray demonstrates an opacity") is not a picture. */
  var MEDIA = /\b(image|images|photo|photograph|picture|figure|exhibit|x-?ray|radiograph|ct|mri|ultrasound|ecg|ekg|electrocardiogram|smear|micrograph|fundus|slide|media)\b/i;
  var SHOWN = /\b(is|are) shown\b|\bshown (below|above|here|in the)\b|\b(see|view|refer to) (the )?(image|exhibit|figure|picture|photograph)\b|\b(following|accompanying) (image|exhibit|figure|picture|photograph|radiograph|ecg|ekg)\b/i;
  function picLinks(el){
    if (!el) return 0; var n = 0;
    el.querySelectorAll('a,button,[role=link],[role=button],[onclick],u,span,em,strong').forEach(function(x){
      var t = (x.innerText || '').trim(); if (!t || t.length > 60 || !MEDIA.test(t)) return;
      if (x.closest('label,[role=radio]')) return;   // an answer choice that names a test is not a link to a picture
      var cs = getComputedStyle(x), bg = cs.backgroundColor, clear = !bg || bg === 'transparent' || /rgba\(.*,\s*0\)$/.test(bg);
      if (!clear || /highlight|mark/i.test(x.className || '')) return;   // the student's own highlights are not links
      var link = /^(A|BUTTON)$/.test(x.tagName) || x.getAttribute('role') || x.hasAttribute('onclick') || /underline/.test(cs.textDecorationLine) || (cs.cursor === 'pointer' && x.children.length === 0);
      if (link) n++;
    });
    return n;
  }
  function picNeeded(q, el){ return !!(picLinks(el) || SHOWN.test(q.text)); }
  async function withPics(q, el){
    if (!q) return q;
    if (MISS.length){ var s = await shotOf(MISS); if (s.length){ q.images = q.images.concat(s); q.shot = true; } }
    else if (!q.images.length && el && picNeeded(q, el)){ var s2 = await shotOf([el]); if (s2.length){ q.images = s2; q.shot = true; } }
    if (!q.images.length && picNeeded(q, el)) q.needPic = true;
    return q;
  }
  /* the explanation shown after answering, for Anki cards built only from it */
  function explanation(){
    var sel = ['#explanation-container', '.explanation-container', '[class*="explanation-container" i]', '#explanation', '.explanation', '[id*="explanation" i]', '[class*="explanation" i]'];
    for (var i = 0; i < sel.length; i++){ var els = document.querySelectorAll(sel[i]); for (var j = 0; j < els.length; j++){ var t = clean(els[j].innerText); if (t.length > 200 && visible(els[j])) return t.slice(0, 9000); } }
    var all = clean(document.body.innerText || ''), a = all.search(/\bExplanation\b/), b = all.search(/Educational objective/i);
    if (a >= 0) return all.slice(a, b > a ? Math.min(all.length, b + 600) : a + 6000).slice(0, 9000);
    return '';
  }
  async function grab(){
    var sel = clean(String(window.getSelection ? window.getSelection() : ''));
    if (sel.length > 80) return { qid: hash(sel.slice(0, 400)), src: SRC, text: sel.slice(0, 12000), images: [] };
    if (IS_UW){
      var el = uwStem();
      if (el){ var ch = radioChoices(); return await withPics({ qid: uwQid(), src: SRC, key: bankKey(), mine: bankMine(), text: clean(el.innerText) + (ch.length ? '\n\nAnswer choices:\n' + ch.join('\n') : ''), images: await images(el) }, el); }
    }
    var b = questionBlock();
    if (b){ var t = clean(b.innerText); if (t.length > 120) return await withPics({ qid: hash(t.slice(0, 400)), src: SRC, key: bankKey(), mine: bankMine(), text: t.slice(0, 12000), images: await images(b) }, b); }
    return null;
  }
  function dataUrl(b){ return new Promise(function(res){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.readAsDataURL(b); }); }

  chrome.runtime.onMessage.addListener(function(m, sender, reply){
    if (m.t === 'ping'){ reply({ ok: true }); return; }
    if (m.t === 'state'){ setOpen(!!m.open); if (m.open) setBg('idle'); }
    if (m.t === 'bg') setBg(m.state);
    if (m.t === 'expl'){ var mi = ''; try { mi = OFF ? '' : bankMine(); } catch(e){} reply({ text: OFF ? '' : explanation(), mine: mi, key: OFF ? '' : bankKey() }); return; }
    if (m.t === 'grab'){
      if (OFF){ reply({ text: '', src: SRC }); return; }
      grab().then(async function(q){
        if (!q){ reply({ text: '', src: SRC }); return; }
        reply({ qid: q.qid, num: itemNo(), struck: struckChoices(), src: q.src, text: q.text, shot: !!q.shot, needPic: !!q.needPic, images: await Promise.all(q.images.slice(0, 5).map(dataUrl)) });
      }, function(){ reply({ text: '', src: SRC }); });
      return true;
    }
  });
  // One short pager chirp when the coaching is ready. "Pager sound" in the panel footer turns it off.
  var BEEP = true, actx = null;
  try { chrome.storage.local.get({ beep: true }, function(r){ BEEP = !(r && r.beep === false); }); chrome.storage.onChanged.addListener(function(ch, area){ if (area === 'local' && ch.beep) BEEP = ch.beep.newValue !== false; }); } catch(e){}
  function page(){
    if (!BEEP) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)(); if (actx.state === 'suspended') actx.resume();
      var t = actx.currentTime + 0.02;
      [0, 0.11].forEach(function(d){
        var o = actx.createOscillator(), g = actx.createGain(); o.type = 'square'; o.frequency.value = 2900;
        g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.05, t + d + 0.005); g.gain.setValueAtTime(0.05, t + d + 0.07); g.gain.linearRampToValueAtTime(0, t + d + 0.08);
        o.connect(g); g.connect(actx.destination); o.start(t + d); o.stop(t + d + 0.09);
      });
    } catch(e){}
  }
  function setBg(state){
    if (state === 'ready' && bgState !== 'ready') page();
    bgState = state; tab.classList.toggle('reading', state === 'reading'); tab.classList.toggle('ready', state === 'ready');
    tab.querySelector('.sr-label').textContent = state === 'reading' ? 'Reading…' : (state === 'ready' ? "Let's review" : 'My Senior Resident');
  }
  // By default the panel never opens on its own: the tab says it is ready and pulses. "Open when ready" in the panel footer turns the pop-out on.
  var POP = false;
  try { chrome.storage.local.get({ pop: false }, function(r){ POP = !!(r && r.pop === true); }); chrome.storage.onChanged.addListener(function(ch, area){ if (area === 'local' && ch.pop) POP = ch.pop.newValue === true; }); } catch(e){}
  function popIfReady(e){
    if (!POP || isOpen || bgState !== 'ready' || (e && tab.contains(e.target))) return;
    setBg('idle'); send({ t: 'open' });
  }
  document.addEventListener('click', popIfReady, true);
  document.addEventListener('keydown', popIfReady, true);

  var last = '', lastStruck = '', tmr = null, OFF = false, MANUAL = false;
  // Tell the panel what is crossed out. Only counts as sent while the panel is open, so cross-outs made while it was closed still reach it when it opens.
  function pushStruck(force){
    if (OFF || !isOpen || !stemKey()) return;
    var sc = struckChoices(), sk = sc.join('|');
    if (force || sk !== lastStruck){ lastStruck = sk; send({ t: 'struck', struck: sc }); }
  }
  function check(){
    if (OFF) return; var id = stemKey();
    if (!MANUAL && id && id !== last){ last = id; lastStruck = struckChoices().join('|'); send({ t: 'newq', qid: id }); return; }
    if (id) pushStruck(false);
  }
  new MutationObserver(function(){ if (!tmr) tmr = setTimeout(function(){ tmr = null; check(); }, IS_UW ? 250 : 700); })
    .observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['class', 'style', 'aria-checked'] });   // crossing out usually only changes a class
  setInterval(check, IS_UW ? 1500 : 2500);
  setInterval(function(){ pushStruck(true); }, 45000);   // check-in every 45 seconds in case a cross-out was missed
  setTimeout(check, 800);
  send({ t: 'hello' }, function(r){
    if (r && r.mode === 'off'){ OFF = true; tab.remove(); return; }
    if (r && r.mode === 'manual') MANUAL = true;
    if (r && r.open) setOpen(true);
  });
})();
