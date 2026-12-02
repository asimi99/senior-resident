/* My Senior Resident exam mode: turn a PDF of practice questions into a sit-down exam with review and coaching.
   The PDF is read in the browser. Its text stays on this device unless the person asks for coaching or an answer key. */
var exams = lsGet('sr_exams_v1', []);
var EX = { id:null, screen:'home', mode:'tutor', run:null, rev:-1, busy:'', msg:'', sc:true, pick2:'' };
try { if (localStorage.getItem('sr_second') === '0') EX.sc = false; } catch(e){}
function saveExams(){
  while (!lsSet('sr_exams_v1', exams) && exams.length > 1) exams.pop();
}
function exGet(){ return exams.filter(function(e){ return e.id===EX.id; })[0] || null; }

/* ---------- reading the PDF ---------- */
var pdfP = null;
function pdfjs(){
  if (!pdfP) pdfP = new Promise(function(res, rej){
    var s = document.createElement('script');
    s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
    s.onload = function(){ window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js'; res(window.pdfjsLib); };
    s.onerror = function(){ pdfP = null; rej(new Error('pdf')); };
    document.head.appendChild(s);
  });
  return pdfP;
}
async function pdfLines(buf, onPage){
  var lib = await pdfjs(), doc = await lib.getDocument({ data:buf }).promise, out = [];
  var n = Math.min(doc.numPages, 200);
  for (var p = 1; p <= n; p++){
    var page = await doc.getPage(p), tc = await page.getTextContent(), rows = {};
    tc.items.forEach(function(it){
      if (!it.str) return;
      var y = Math.round(it.transform[5] / 3) * 3; (rows[y] = rows[y] || []).push({ x:it.transform[4], s:it.str });
    });
    Object.keys(rows).map(Number).sort(function(a, b){ return b - a; }).forEach(function(y){
      var t = rows[y].sort(function(a, b){ return a.x - b.x; }).map(function(i){ return i.s; }).join(' ').replace(/\s+/g, ' ').trim();
      if (t) out.push({ p:p, t:t });
    });
    if (onPage) onPage(p, n);
  }
  return { lines:out, pages:doc.numPages };
}
function parseKey(lines, nQ){
  var key = {}, start = -1;
  for (var i = 0; i < lines.length; i++) if (/^(answer key|answers?|key|correct answers?)\b[: ]*$/i.test(lines[i].t) || /answer key/i.test(lines[i].t)) start = i;
  if (start >= 0){
    var txt = lines.slice(start).map(function(l){ return l.t; }).join('  '), re = /(?:^|[\s,;])(\d{1,3})\s*[.):\-]?\s*\(?([A-T])\)?(?=[\s,;.]|$)/g, m;
    while ((m = re.exec(txt))) if (+m[1] >= 1 && +m[1] <= 400 && !key[+m[1]]) key[+m[1]] = m[2];
  }
  return Object.keys(key).length >= Math.max(2, nQ * 0.5) ? { key:key, start:start } : { key:{}, start:-1 };
}
function parseQuestions(lines){
  var k = parseKey(lines, 0), end = lines.length;
  var qs = [], cur = null, expect = null, opt = null;
  function tryKey(){ var kk = parseKey(lines, qs.length); return kk; }
  for (var i = 0; i < end; i++){
    var l = lines[i], t = l.t;
    var qm = t.match(/^(?:Question\s*|Item\s*|Q\s*)?(\d{1,3})\s*[.):]\s+(\S.*)$/i) || t.match(/^(?:Question|Item)\s+(\d{1,3})\s*(?:of\s+\d+)?\s*[:.]?\s*(.*)$/i);
    if (qm && (expect === null ? +qm[1] <= 3 : +qm[1] === expect) && !(cur && cur.opts.length < 2 && /^[A-T]$/.test(qm[2]))){
      /* a numbered line that continues the sequence starts a new question */
      if (cur && cur.opts.length < 2 && expect !== null && cur.stem.length < 40){ /* false start: fold into the stem */ }
      else {
        cur = { n:+qm[1], stem:qm[2] || '', opts:[], ans:'', page:l.p }; qs.push(cur); expect = +qm[1] + 1; opt = null; continue;
      }
    }
    if (!cur) continue;
    var am = t.match(/^(?:Correct\s+)?Answer\s*[:\-]\s*\(?([A-T])\)?\b/i);
    if (am){ cur.ans = am[1]; opt = null; continue; }
    var om = t.match(/^\(?([A-T])\s*[.)]\s+(\S.*)$/) || t.match(/^\(([A-T])\)\s*(\S.*)$/);
    if (om && (cur.opts.length ? om[1].charCodeAt(0) === cur.opts[cur.opts.length - 1].k.charCodeAt(0) + 1 : om[1] === 'A')){
      opt = { k:om[1], t:om[2] }; cur.opts.push(opt); continue;
    }
    if (/^(answer key|answers)\b/i.test(t) && cur.opts.length >= 2) break;
    if (opt){ if (t.length < 160 && !/^(page \d+|\d+)$/i.test(t)) opt.t += ' ' + t; }
    else cur.stem += (cur.stem ? ' ' : '') + t;
  }
  qs = qs.filter(function(q){ return q.stem.length >= 25 && q.opts.length >= 3; });
  var kk = parseKey(lines, qs.length);
  qs.forEach(function(q){ if (!q.ans && kk.key[q.n]) q.ans = kk.key[q.n]; if (q.ans && !q.opts.some(function(o){ return o.k === q.ans; })) q.ans = ''; });
  return qs;
}
async function aiParse(lines){
  var text = lines.map(function(l){ return l.t; }).join('\n'), chunks = [], qs = [];
  for (var i = 0; i < text.length && chunks.length < 12; i += 7000) chunks.push(text.slice(Math.max(0, i - 600), i + 7000));
  for (var c = 0; c < chunks.length; c++){
    EX.msg = 'Reading the questions, part ' + (c + 1) + ' of ' + chunks.length; renderStage();
    try {
      var r = await sample('Below is text taken from a PDF of multiple-choice exam questions. Extract every complete question you can see. Output JSON Lines only, one object per question, no other text: {"n":question number,"stem":"the full question text exactly as written","opts":["A. option text","B. option text"],"ans":"the correct letter if the text states it, otherwise empty"}. Do not invent or rewrite anything. Skip a question that is cut off at the start or end of the text.\n\n' + chunks[c], { modelTier:'quick', feat:'exam_parse' });
      r.text.split('\n').forEach(function(l){
        l = l.trim(); if (l.charAt(0) !== '{') return;
        try { var o = JSON.parse(l); } catch(e){ return; }
        if (!o.stem || !o.opts || o.opts.length < 3 || qs.some(function(q){ return q.n === +o.n; })) return;
        qs.push({ n:+o.n || qs.length + 1, stem:String(o.stem), page:0, ans:/^[A-T]$/.test(o.ans || '') ? o.ans : '',
          opts:o.opts.map(function(t, j){ var m = String(t).match(/^\(?([A-T])[.)]\s*(.*)$/); return { k:m ? m[1] : String.fromCharCode(65 + j), t:m ? m[2] : String(t) }; }) });
      });
    } catch(e){}
  }
  return qs.sort(function(a, b){ return a.n - b.n; });
}

/* ---------- scanned PDFs: each page is read as a picture and typed out as real text ---------- */
var EX_CAP = (window.CFG && CFG.BETA_EXAMS) || 10;   // scanned exams one account can convert
function exUsed(){ var u = SR.user, m = (u && u.user_metadata) || {}; return Math.max(+m.sr_exams || 0, +lsGet('sr_exn', 0) || 0); }
function exBump(){ var n = exUsed() + 1; lsSet('sr_exn', n); try { if (SR.sb && SR.user) SR.sb.auth.updateUser({ data:{ sr_exams:n } }); } catch(e){} }
async function pageBlob(doc, p, w){
  var page = await doc.getPage(p), v1 = page.getViewport({ scale:1 }), vp = page.getViewport({ scale:Math.min(3.2, (w || 1900) / v1.width) });
  var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  var g = c.getContext('2d'); await page.render({ canvasContext:g, viewport:vp }).promise;
  /* scans are often a small clipping on a mostly blank page: cut the blank away so the text is read at full size */
  var W = c.width, H = c.height, x0 = W, y0 = H, x1 = 0, y1 = 0;
  try {
    var d = g.getImageData(0, 0, W, H).data;
    for (var y = 0; y < H; y += 3) for (var x = 0; x < W; x += 3){ var i = (y * W + x) * 4; if (d[i] < 225 || d[i+1] < 225 || d[i+2] < 225){ if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
  } catch(e){ x0 = 0; y0 = 0; x1 = W; y1 = H; }
  if (x1 - x0 < 40 || y1 - y0 < 40) return null;                       // a blank page
  x0 = Math.max(0, x0 - 12); y0 = Math.max(0, y0 - 12); x1 = Math.min(W, x1 + 12); y1 = Math.min(H, y1 + 12);
  var o = document.createElement('canvas'); o.width = x1 - x0; o.height = y1 - y0; o.getContext('2d').drawImage(c, x0, y0, o.width, o.height, 0, 0, o.width, o.height);
  var blob = await new Promise(function(res){ o.toBlob(function(b){ res(b); }, 'image/jpeg', 0.85); });
  return { blob:blob, box:[x0 / W, y0 / H, x1 / W, y1 / H] };
}
function jsonLines(text){ var out = []; String(text || '').split('\n').forEach(function(l){ l = l.trim().replace(/,$/, ''); if (l.charAt(0) !== '{') return; try { out.push(JSON.parse(l)); } catch(e){} }); return out; }
function optList(arr){
  return (arr || []).map(function(t, j){ var m = String(t).match(/^\(?([A-T])\s*[.):]\s*([\s\S]*)$/); return { k:m ? m[1] : String.fromCharCode(65 + j), t:(m ? m[2] : String(t)).trim() }; })
    .filter(function(o, j, a){ return o.t && a.findIndex(function(x){ return x.k === o.k; }) === j; });
}
var READ_Q = 'These images are consecutive pages, in order, from a scan of a multiple-choice exam. Type out every question exactly as printed. Output JSON Lines only, one object per question, no other text:\n'
  + '{"p":1,"n":12,"stem":"...","opts":["A. ...","B. ..."],"fig":null,"cont":false}\n'
  + 'RULES\n- "p" is which image the question starts on (1 for the first image).\n- "n" is the printed item number, or 0 if none is printed.\n- "stem" is the full question word for word, including the final question sentence. Keep every number and unit exactly. Put each lab value, vital sign list item or table row on its own line with \\n, and separate table columns with " | ". Write subscripts and superscripts in plain text (PCO2, HCO3-, mm3).\n- "opts" has EVERY answer choice with its letter, however many there are. Some questions have 10 to 20 choices lettered A to T, sometimes in two columns: read down each column. Never drop, merge or reorder choices. If the choices are a table, write each row as one choice with columns separated by " | ", and add the column headings as the last line of the stem.\n- "fig": if the question has a photo, x-ray, ECG, graph or drawing, give its box as fractions of the page [left, top, right, bottom], for example [0.1,0.35,0.9,0.7]. Otherwise null.\n- "cont": true only when a page continues the question from the page before (the rest of its stem or its choices). Then give only the continued part.\n- The scan may be a screenshot of someone sitting the exam. Ignore the exam header bar, timer, dates, page labels, a filled-in answer bubble, crossed-out choices, highlighting and handwritten notes. Type crossed-out choices as normal text. Never say which choice was selected.\n- Do not answer, explain or correct anything. Skip pages with no question.';
var READ_A = 'These images are consecutive pages, in order, from the answer key or answer explanations of a multiple-choice exam. For every question shown, output JSON Lines only, one object per question, no other text:\n'
  + '{"n":12,"ans":"C","start":"first eight words of the question if it is shown","ex":"...","opts":{"A":"...","B":"..."}}\n'
  + 'RULES\n- "n" is the printed item number, or 0 if none.\n- "ans" is the letter marked or stated as correct. Empty if you cannot tell.\n- "ex": in 2 to 4 plain sentences, why the correct answer is right, based only on the explanation printed on the page. Empty if the page gives none.\n- "opts": for each other choice the page explains, one short sentence on why it is wrong. Leave out choices it does not explain.\n- Canadian spelling. No em dashes or semicolons. Do not add medical facts that are not on the page.';
async function visionRead(buf, prompt, label){
  var lib = await pdfjs(), doc = await lib.getDocument({ data:buf }).promise, n = Math.min(doc.numPages, 240), starts = [], res = [], fails = 0, done = 0, next = 0, stop = null;
  for (var p = 1; p <= n; p += 4) starts.push(p);
  var show = function(){ EX.msg = label + ', ' + Math.min(n, done * 4) + ' of ' + n + ' pages'; var el = document.getElementById('exMsg'); if (el) el.textContent = EX.msg; };
  show();
  async function one(i){
    var p = starts[i], pgs = [];
    for (var k = p; k < p + 4 && k <= n; k++){ var pb = await pageBlob(doc, k); if (pb){ pb.p = k; pgs.push(pb); } }
    if (!pgs.length) return [];
    var blobs = pgs.map(function(x){ return x.blob; }), got = null;
    for (var t = 0; t < 3 && !got && !stop; t++){
      try { var r = await sample(prompt, { modelTier:'quick', images:blobs, feat:prompt === READ_A ? 'exam_answers' : 'exam_read' }); var a = jsonLines(r.text); if (a.length) got = a; }
      catch(e){ if (e && e.code === 'rate_limited'){ stop = e; break; } }
    }
    if (!got){ fails++; return []; }
    got.forEach(function(o){ var pg = pgs[Math.max(1, Math.min(pgs.length, +o.p || 1)) - 1]; o.page = pg.p; if (Array.isArray(o.fig) && o.fig.length === 4){ var b = pg.box, f = o.fig.map(Number); o.fig = [b[0] + f[0] * (b[2] - b[0]), b[1] + f[1] * (b[3] - b[1]), b[0] + f[2] * (b[2] - b[0]), b[1] + f[3] * (b[3] - b[1])].map(function(v){ return Math.round(v * 1000) / 1000; }); } });
    return got;
  }
  /* three batches at a time, results kept in page order */
  async function worker(){ while (next < starts.length && !stop){ var i = next++; res[i] = await one(i); done++; show(); } }
  await Promise.all([worker(), worker(), worker()]);
  if (stop && !res.some(function(r){ return r && r.length; })) throw stop;
  var out = []; res.forEach(function(r){ (r || []).forEach(function(o){ out.push(o); }); });
  return { items:out, pages:doc.numPages, failed:fails, limited:!!stop };
}
async function visionParse(buf){
  var d = await visionRead(buf, READ_Q, 'Reading the questions'), qs = [];
  d.items.forEach(function(o){
    var last = qs[qs.length - 1], opts = optList(o.opts);
    if (o.cont && last){
      if (o.stem && !last.opts.length) last.stem += '\n' + String(o.stem).trim();
      opts.forEach(function(x){ if (!last.opts.some(function(y){ return y.k === x.k; })) last.opts.push(x); });
      if (o.fig && !last.fig){ last.fig = o.fig; last.figp = o.page; }
      return;
    }
    if (!o.stem) return;
    var n = Math.round(+o.n) || 0; if (!(n > 0) || qs.some(function(q){ return q.n === n; })) n = (last ? last.n : 0) + 1;
    var q = { n:n, stem:String(o.stem).replace(/\\n/g, '\n').trim(), opts:opts, ans:'', page:o.page };
    if (Array.isArray(o.fig) && o.fig.length === 4){ q.fig = o.fig.map(Number); q.figp = o.page; }
    qs.push(q);
  });
  qs.forEach(function(q){ q.opts.sort(function(a, b){ return a.k < b.k ? -1 : 1; }); });
  return { qs:qs.filter(function(q){ return q.stem.length >= 20 && q.opts.length >= 2; }), pages:d.pages };
}
/* the answers usually come as a second PDF */
function applyAnswers(e, items){
  var norm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }, hit = 0, seq = 0;
  items.forEach(function(o){
    var a = String(o.ans || '').toUpperCase().trim().charAt(0), q = null, st = norm(o.start).split(' ').slice(0, 6).join(' ');
    seq++;
    if (st.length > 14) q = e.qs.filter(function(x){ return norm(x.stem).indexOf(st) === 0; })[0] || null;
    if (!q && +o.n) q = e.qs.filter(function(x){ return x.n === +o.n; })[0] || null;
    if (!q && !+o.n) q = e.qs[seq - 1] || null;
    if (!q) return;
    if (/^[A-T]$/.test(a) && q.opts.some(function(x){ return x.k === a; })){ q.ans = a; q.ai = false; hit++; }
    if (o.ex) q.why = String(o.ex).slice(0, 900);
    if (o.opts && typeof o.opts === 'object'){ q.whyo = {}; Object.keys(o.opts).forEach(function(k){ var K = k.toUpperCase().charAt(0); if (q.opts.some(function(x){ return x.k === K; })) q.whyo[K] = String(o.opts[k]).slice(0, 300); }); }
  });
  return hit;
}
async function answersFromPdf(e, file){
  if (!file || EX.busy) return;
  EX.busy = 'ans'; EX.msg = 'Opening the answers'; renderStage();
  try {
    var buf = await file.arrayBuffer(), d = await pdfLines(buf.slice(0)), k = parseKey(d.lines, e.qs.length), hit = 0;
    if (Object.keys(k.key).length){ e.qs.forEach(function(q){ var a = k.key[q.n]; if (a && q.opts.some(function(x){ return x.k === a; })){ q.ans = a; hit++; } }); }
    else { var v = await visionRead(buf, READ_A, 'Reading the answers'); hit = applyAnswers(e, v.items); }
    if (hit){ e.key = 'pdf'; e.attempts.forEach(function(a){ a.score = exScore(e, a); }); saveExams(); EX.msg = ''; }
    else EX.msg = 'No answers could be read from that PDF.';
  } catch(err){ EX.msg = err && err.code === 'rate_limited' ? 'Your senior resident went home for the night. Add the answers again tomorrow.' : 'That file could not be read as a PDF.'; }
  EX.busy = ''; renderStage();
}
/* figures are cut out of the student's own page, on this device */
var figCache = {};
async function paintFigs(){
  var els = stage.querySelectorAll('img[data-fig]');
  for (var i = 0; i < els.length; i++){
    var el = els[i], key = el.dataset.fig; if (el.src && el.dataset.done) continue;
    if (!figCache[key]){
      try {
        var parts = key.split('|'), buf = await idbGet(parts[0]); if (!buf) continue;
        var lib = await pdfjs(), doc = await lib.getDocument({ data:buf.slice(0) }).promise, page = await doc.getPage(+parts[1]), vp = page.getViewport({ scale:1.8 });
        var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext:c.getContext('2d'), viewport:vp }).promise;
        var b = parts[2].split(',').map(Number), pad = 0.02, x0 = Math.max(0, b[0] - pad), y0 = Math.max(0, b[1] - pad), x1 = Math.min(1, b[2] + pad), y1 = Math.min(1, b[3] + pad);
        if (!(x1 - x0 > 0.05 && y1 - y0 > 0.04)){ x0 = 0; y0 = 0; x1 = 1; y1 = 1; }
        var o = document.createElement('canvas'); o.width = Math.round((x1 - x0) * c.width); o.height = Math.round((y1 - y0) * c.height);
        o.getContext('2d').drawImage(c, x0 * c.width, y0 * c.height, o.width, o.height, 0, 0, o.width, o.height);
        figCache[key] = o.toDataURL('image/jpeg', 0.88);
      } catch(e){ continue; }
    }
    el.src = figCache[key]; el.dataset.done = '1'; el.hidden = false;
  }
}
function figHTML(e, q){ if (!q.fig) return ''; var id = q.src ? q.src.id : e.id; return '<img class="exfig" hidden alt="Figure for this question" data-ex="page" data-fig="' + id + '|' + (q.figp || q.page) + '|' + q.fig.join(',') + '">'; }
async function examFromPdf(file){
  if (!file || EX.busy) return;
  EX.busy = 'read'; EX.msg = 'Opening the PDF'; renderStage();
  try {
    var buf = await file.arrayBuffer(), keep = buf.slice(0);
    var d = await pdfLines(buf, function(p, n){ if (p % 5 === 0 || p === n){ EX.msg = 'Reading page ' + p + ' of ' + n; var el = document.getElementById('exMsg'); if (el) el.textContent = EX.msg; } });
    var qs = parseQuestions(d.lines), chars = d.lines.reduce(function(a, l){ return a + l.t.length; }, 0), scan = chars < d.pages * 250, viaScan = false;
    if (qs.length < 3 && !scan) qs = await aiParse(d.lines);
    if (qs.length < 3){
      if (exUsed() >= EX_CAP){ EX.busy = ''; EX.msg = 'This account has converted its ' + EX_CAP + ' scanned exams for the beta. Text PDFs still work.'; renderStage(); return; }
      var v = await visionParse(keep.slice(0)); if (v.qs.length > qs.length){ qs = v.qs; viaScan = true; }
    }
    if (qs.length < 1){ EX.busy = ''; EX.msg = scan ? 'The scanned pages could not be read just now. Try this PDF again in a minute.' : 'No multiple-choice questions were found in this PDF.'; renderStage(); return; }
    if (viaScan) exBump();
    var locked = 0, cap = (window.CFG && CFG.TRIAL_EXAM_QS) || 10;
    if (plan.trial && qs.length > cap){ locked = qs.length - cap; qs = qs.slice(0, cap); }   // a trial shows how it works without converting the whole PDF
    var e = { id:'x' + Date.now().toString(36), locked:locked, title:file.name.replace(/\.pdf$/i, '').slice(0, 70), ts:Date.now(), pages:d.pages, qs:qs, key:qs.some(function(q){ return q.ans; }) ? 'pdf' : '', attempts:[] };
    exams.unshift(e); exams = exams.slice(0, 21); saveExams();
    idbPut(e.id, keep);
    EX.id = e.id; EX.screen = 'start'; EX.busy = ''; EX.msg = '';
  } catch(err){ EX.busy = ''; EX.msg = err && err.code === 'rate_limited' ? 'Your senior resident went home for the night. Try this PDF again tomorrow.' : 'That file could not be read as a PDF.'; }
  renderStage();
}
async function aiKey(e, only, quiet){
  if (EX.busy && !quiet) return;
  if (!quiet){ EX.busy = 'key'; renderStage(); }
  var todo = (only || e.qs).filter(function(q){ return !q.ans || !q.why || !q.whyo; });
  for (var i = 0; i < todo.length; i += 8){
    var part = todo.slice(i, i + 8);
    try {
      var r = await sample('For each multiple-choice question below, write a short teaching explanation. Output only one JSON object mapping the question number to {"a":"B","why":"...","opts":{"A":"...","C":"..."}}. No other text.\n'
        + '- "a" is the single best answer letter. If the question says "Keyed answer", use that letter and explain it, never argue with it.\n- "why": 2 or 3 plain sentences. Name the diagnosis or concept, then the clue in the stem that decides it.\n- "opts": for EVERY other choice, one short sentence on why it is wrong for this patient (what finding it would need that is missing, or what in the stem rules it out).\n- Plain words a clerk can read fast. Canadian spelling. No em dashes or semicolons.\n\n'
        + part.map(function(q){ return q.n + '. ' + q.stem + '\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n') + (q.ans ? '\nKeyed answer: ' + q.ans : ''); }).join('\n\n'), { modelTier:'default', feat:'exam_explain' });
      var m = r.text.match(/\{[\s\S]*\}/), o = m ? JSON.parse(m[0]) : {};
      part.forEach(function(q){
        var v = o[q.n] || {}, a = String((typeof v === 'string' ? v : v.a) || '').toUpperCase();
        if (!q.ans && q.opts.some(function(x){ return x.k === a; })){ q.ans = a; q.ai = true; }
        if (q.ans !== a && !q.ai) return;                         // it disagreed with the key: keep nothing
        if (v.why && !q.why) q.why = String(v.why).slice(0, 900);
        if (v.opts && typeof v.opts === 'object'){ q.whyo = q.whyo || {}; Object.keys(v.opts).forEach(function(k){ var K = k.toUpperCase().charAt(0); if (K !== q.ans && !q.whyo[K] && q.opts.some(function(x){ return x.k === K; })) q.whyo[K] = String(v.opts[k]).slice(0, 300); }); }
        if (!q.whyo) q.whyo = {};
      });
    } catch(err){ if (err && err.code === 'rate_limited') break; }
    saveExams(); if (quiet && view === 'exam' && EX.screen === 'results' && !document.querySelector('.exstem mark')) renderStage();
  }
  if (!e.key && e.qs.some(function(q){ return q.ai; })) e.key = 'ai';
  saveExams(); if (!quiet) EX.busy = ''; EX.writing = false; if (view === 'exam') renderStage();
}
function whyHTML(q, picked){
  if (!q.why && !(q.whyo && Object.keys(q.whyo).length)) return EX.writing ? '<div class="fb note"><b>Explanation</b>Writing the explanation for this one.</div>' : '';
  var h = '<div class="exwhy"><b>Why ' + esc(q.ans) + ' is right</b><p>' + esc(q.why || '') + '</p>';
  var rows = q.opts.filter(function(o){ return o.k !== q.ans && q.whyo && q.whyo[o.k]; });
  if (rows.length) h += '<b>Why the others are wrong</b><ul>' + rows.map(function(o){ return '<li' + (o.k === picked ? ' class="mine"' : '') + '><kbd>' + o.k + '</kbd><span><em>' + esc(o.t.split('\n')[0].slice(0, 70)) + '</em>' + esc(q.whyo[o.k]) + '</span></li>'; }).join('') + '</ul>';
  return h + '</div>';
}

/* ---------- the original pages, kept on this device ---------- */
function idb(){ return new Promise(function(res, rej){ try { var r = indexedDB.open('sr_pdfs', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('f'); }; r.onsuccess = function(){ res(r.result); }; r.onerror = rej; } catch(e){ rej(e); } }); }
function idbPut(k, v){ idb().then(function(db){ db.transaction('f', 'readwrite').objectStore('f').put(v, k); }, function(){}); }
function idbGet(k){ return idb().then(function(db){ return new Promise(function(res){ var r = db.transaction('f').objectStore('f').get(k); r.onsuccess = function(){ res(r.result || null); }; r.onerror = function(){ res(null); }; }); }, function(){ return null; }); }
function idbDel(k){ idb().then(function(db){ db.transaction('f', 'readwrite').objectStore('f').delete(k); }, function(){}); }
async function showPage(e, p){
  var buf = await idbGet(e.id); if (!buf || !p) return;
  var lib = await pdfjs(), doc = await lib.getDocument({ data:buf.slice(0) }).promise, page = await doc.getPage(p), vp = page.getViewport({ scale:1.6 });
  var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext:c.getContext('2d'), viewport:vp }).promise;
  document.getElementById('zoomImg').src = c.toDataURL('image/jpeg', 0.85); document.getElementById('zoom').hidden = false;
}

/* ---------- sitting it ---------- */
function exScore(e, a){ var keyed = e.qs.filter(function(q){ return q.ans; }), ok = keyed.filter(function(q){ return a.answers[q.n] === q.ans; }).length; return { keyed:keyed.length, ok:ok, pct:keyed.length ? Math.round(100 * ok / keyed.length) : null }; }
function exMissed(e, a){ return e.qs.filter(function(q){ return q.ans && a.answers[q.n] !== q.ans; }); }
function exNextRetry(e, a, from){ var m = exMissed(e, a).filter(function(q){ return !a.second[q.n]; }); if (!m.length) return -1; var later = m.filter(function(q){ return e.qs.indexOf(q) > from; })[0] || m[0]; return e.qs.indexOf(later); }
function exClock(s){ s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ':' + ('0' + (m % 60)).slice(-2) : m) + ':' + ('0' + (s % 60)).slice(-2); }
function exStart(){
  var e = exGet(); if (!e) return;
  var md = e.inc ? 'inc' : EX.mode;
  EX.run = { i:0, answers:{}, flags:{}, cross:{}, shown:{}, first:{}, second:{}, hl:{}, dead:{}, tries:{}, sc:e.inc ? false : EX.sc, start:Date.now(), limit:md === 'timed' ? e.qs.length * 90 : 0, mode:md };
  EX.screen = 'run'; renderStage(); window.scrollTo({ top:0 });
}
function exFinish(){
  var e = exGet(), r = EX.run; if (!e || !r) return;
  var ans = {}, k; for (k in r.answers) ans[k] = r.answers[k]; for (k in r.first) ans[k] = r.first[k];
  if (r.mode === 'inc') e.qs.forEach(function(q){ var d = (r.dead[q.n] || [])[0]; if (d) ans[q.n] = d; else if (r.shown[q.n]) ans[q.n] = q.ans; });
  var a = { ts:Date.now(), secs:Math.round((Date.now() - r.start) / 1000), answers:ans, flags:r.flags, mode:r.mode, sc:!!r.sc, second:r.second || {}, hl:r.hl || {}, extra:r.extra || 0, tries:r.tries || {} };
  a.score = exScore(e, a); e.attempts.unshift(a); e.attempts = e.attempts.slice(0, 5); saveExams();
  EX.run = null; EX.screen = 'results'; EX.rev = -1; renderStage(); window.scrollTo({ top:0 });
  var need = exMissed(e, a).filter(function(q){ return !q.why || !q.whyo; });
  if (need.length && !e.inc){ EX.writing = true; aiKey(e, need, true); }   // explanations for the misses are written while the student starts reviewing
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-exm]'); if (!b || !EX.run) return;
  if (b.dataset.exm === 'more'){ var m = Math.max(1, Math.min(60, Math.round(+((document.getElementById('exMoreMin') || {}).value) || 5))); EX.run.limit += m * 60; EX.run.extra = (EX.run.extra || 0) + m * 60; EX.run.asked = false; closeModal(); }
  else { closeModal(); exFinish(); }
});
setInterval(function(){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run) return;
  var r = EX.run, el = document.getElementById('exTimer'), used = (Date.now() - r.start) / 1000;
  if (r.limit && used >= r.limit){
    if (el) el.textContent = '0:00';
    if (!r.asked || modalEl.hidden){ r.asked = true; openModal('<div class="sheet extime-up" role="dialog" aria-label="Time is up"><h2>Time is up</h2><p class="muted">You have reached the time limit for this exam. Submit it now, or ask for more time.</p><label class="exmore"><span>Extra minutes</span><input type="number" id="exMoreMin" min="1" max="60" value="5" inputmode="numeric"></label><div class="row"><button type="button" class="btn" data-exm="more">Add time</button><span class="spacer"></span><button type="button" class="btn ghost" data-exm="submit">Submit exam</button></div></div>'); }
    return;
  }
  if (el){ el.textContent = r.limit ? exClock(r.limit - used) : exClock(used); el.classList.toggle('low', !!r.limit && r.limit - used < 300); }
}, 1000);
function coachFromExam(e, q){
  var c = newCase({ src:e.title, num:String(q.n), text:q.stem + '\n\nAnswer choices:\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n') });
  cases.push(c); view = 'coach'; cur = cases.length - 1; renderAll(); window.scrollTo({ top:0 }); gen(c);
}

/* ---------- screens ---------- */
var XI = {
  doc:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  flag:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>'
};
function incBuild(){
  var qs = [];
  exams.slice().reverse().forEach(function(x){
    if (x.inc || !x.attempts.length) return; var a = x.attempts[x.attempts.length - 1];
    exMissed(x, a).forEach(function(q){ qs.push({ n:qs.length + 1, stem:q.stem, opts:q.opts, ans:q.ans, why:q.why, whyo:q.whyo, ai:q.ai, page:q.page, fig:q.fig, figp:q.figp, src:{ id:x.id, n:q.n, title:x.title }, firstPick:a.answers[q.n] || '' }); });
  });
  var cur = exams.filter(function(x){ return x.inc; })[0];
  if (!qs.length){ if (cur){ exams = exams.filter(function(x){ return !x.inc; }); saveExams(); } return null; }
  if (!cur){ cur = { id:'inc', inc:true, title:'All incorrects', ts:Date.now(), qs:[], key:'pdf', attempts:[] }; exams.push(cur); }
  if (!(EX.run && EX.id === 'inc')) cur.qs = qs;
  return cur;
}
function exHomeHTML(){
  var h = '', incE = SR.user ? incBuild() : null;
  if (!SR.user) return '<section class="panel hero"><h2>Turn a PDF of practice questions into an exam</h2><p class="muted">Drop in a PDF, sit it timed or in tutor mode, then review every miss with your senior. Sign in to use exam mode.</p><div class="row"><button type="button" class="btn" data-go="account">Sign in</button></div></section>';
  h += '<section class="panel hero"><h2>Turn a PDF of practice questions into an exam</h2><p class="muted">Sit it timed or in tutor mode. Then review every miss with your senior. The PDF is read in your browser and stays on this device.</p>';
  if (EX.busy === 'read') h += waitHTML(EX.msg || 'Reading the PDF').replace('<span>', '<span id="exMsg">');
  else h += '<label class="drop" id="exDrop"><strong>Drop a PDF here, or choose a file</strong><span class="muted sm">Text PDFs with lettered answer choices work best. An answer key at the end is picked up on its own.</span><input type="file" id="exFile" accept="application/pdf"></label>'
    + (EX.msg ? '<p class="er">' + esc(EX.msg) + ' <button type="button" class="lnk" data-h="report" data-code="exam_pdf" data-where="exam" data-msg="' + esc(EX.msg) + '">Report this</button></p>' : '');
  h += '</section>';
  if (exams.length){
    h += '<section class="panel"><h2>Your exams</h2><div class="exlist">' + (incE ? '<div class="exrow inc"><button type="button" class="exopen" data-ex="open" data-id="inc">' + XI.doc + '<span><b>All incorrects</b><em>' + incE.qs.length + ' questions you missed, one at a time, until you get each one right</em></span></button><span class="exsc new">Tutor</span></div>' : '') + exams.filter(function(e){ return !e.inc; }).map(function(e){
      var a = e.attempts[0], sc = a && a.score && a.score.pct !== null ? a.score.pct + '%' : (a ? 'Done' : 'New');
      return '<div class="exrow"><button type="button" class="exopen" data-ex="open" data-id="' + e.id + '">' + XI.doc + '<span><b>' + esc(e.title) + '</b><em>' + e.qs.length + ' questions' + (e.key ? '' : ' · no answer key') + '</em></span></button><span class="exsc' + (a ? '' : ' new') + '">' + sc + '</span><button type="button" class="lnk" data-ex="del" data-id="' + e.id + '">Remove</button></div>';
    }).join('') + '</div></section>';
  }
  return h;
}
function exStartHTML(e){
  var a = e.attempts[0], keyed = e.qs.filter(function(q){ return q.ans; }).length;
  var h = '<div class="qhead"><button type="button" class="lnk" data-ex="home">All exams</button></div><section class="panel"><h2>' + esc(e.title) + '</h2>'
    + (e.locked ? '<div class="fb warn"><b>Free trial</b>This exam has the first ' + e.qs.length + ' of ' + (e.qs.length + e.locked) + ' questions. The other ' + e.locked + ' unlock on the PGY3 tier after your trial. Add the PDF again then.</div>' : '')
    + '<p class="muted">' + e.qs.length + ' questions' + (e.pages ? ' from ' + e.pages + ' pages' : '') + '. ' + (keyed === e.qs.length ? 'Answer key found.' : keyed ? 'Answer key found for ' + keyed + ' of them.' : 'No answer key in this PDF.') + (e.key === 'ai' ? ' Some answers were keyed by My Senior Resident, not the publisher.' : '') + '</p>';
  if (e.inc) return h + '<p class="muted">One question at a time. A wrong pick gets crossed out and you try again, so you cannot move on until you reach the answer. Your first answer from the original exam is shown beside each one.</p><div class="row"><button type="button" class="btn" data-ex="start">Start</button>' + (a ? '<button type="button" class="btn ghost" data-ex="results">Last result</button>' : '') + '</div></section>';
  if (keyed < e.qs.length) h += (EX.busy === 'ans' ? waitHTML(EX.msg || 'Reading the answers').replace('<span>', '<span id="exMsg">') : '<label class="drop sm" id="exAnsDrop"><strong>Add the answers PDF</strong><span class="muted sm">If the answers came as a separate file, add it here. The key and explanations are matched to each question.</span><input type="file" id="exAnsFile" accept="application/pdf"></label>') + (EX.msg && EX.busy !== 'ans' ? '<p class="er">' + esc(EX.msg) + '</p>' : '');
  var noWhy = e.qs.some(function(q){ return !q.why; });
  if (keyed < e.qs.length || noWhy) h += '<div class="row"><button type="button" class="btn ghost sm" data-ex="key"' + (EX.busy ? ' disabled' : '') + '>' + (EX.busy === 'key' ? 'Writing' : (keyed < e.qs.length ? 'Key the rest and write explanations' : 'Write explanations with My Senior Resident')) + '</button><span class="muted sm">' + (keyed < e.qs.length ? 'Its best answers and explanations, clearly marked. Not an official key.' : 'A short explanation for every question, shown after you answer.') + '</span></div>';
  h += '<div class="seg" role="radiogroup" aria-label="Mode"><button type="button" role="radio" aria-checked="' + (EX.mode === 'tutor') + '" data-ex="mode" data-m="tutor">Tutor</button><button type="button" role="radio" aria-checked="' + (EX.mode === 'timed') + '" data-ex="mode" data-m="timed">Timed</button></div>'
    + '<p class="muted sm">' + (EX.mode === 'tutor' ? 'See whether you were right after each question, with coaching one tap away.' : '90 seconds a question, ' + Math.round(e.qs.length * 1.5) + ' minutes in total. When time runs out you choose: submit, or ask for more minutes. Scored when you submit.') + '</p>'
    + '<button type="button" class="sctog' + (EX.sc ? ' on' : '') + '" role="switch" aria-checked="' + EX.sc + '" data-ex="sc"><i></i><span><b>Second chance</b><em>Miss a question and the answer stays hidden. You get one more try first, in tutor mode straight away and in timed mode during review. Your score still counts your first answer only.</em></span></button>'
    + '<div class="row"><button type="button" class="btn" data-ex="start">Start</button>' + (a ? '<button type="button" class="btn ghost" data-ex="results">Last result</button>' : '') + '</div></section>';
  return h;
}
function exQHTML(e, q, picked, reveal, cross, dead, hl, canHl){
  var deadL = Array.isArray(dead) ? dead : (dead ? [dead] : []);
  var h = '<h2 class="exstem"' + (canHl ? ' data-hl="' + q.n + '"' : '') + '>' + (hl || esc(q.stem)) + '</h2>' + figHTML(e, q) + '<div class="opts' + (q.opts.length > 8 ? ' many' : '') + '">';
  q.opts.forEach(function(o){
    var cls = '', isDead = deadL.indexOf(o.k) >= 0;
    if (reveal && q.ans){ if (o.k === q.ans) cls = ' r-good sel'; else if (o.k === picked) cls = ' r-bad sel'; }
    else if (o.k === picked) cls = ' on';
    if (cross && cross[o.k] && o.k !== picked) cls += ' crossed';
    if (isDead && !reveal) cls += ' crossed r-bad';
    else if (isDead && reveal && o.k !== q.ans) cls += ' r-bad';
    h += '<button type="button" class="opt' + cls + '" data-ex="pick" data-k="' + o.k + '"' + (reveal || isDead ? ' disabled' : '') + '><kbd>' + o.k + '</kbd><span class="t">' + esc(o.t) + '</span></button>';
  });
  return h + '</div>';
}
function exRunHTML(e){
  var r = EX.run, q = e.qs[r.i], picked = r.answers[q.n], inc = r.mode === 'inc', reveal = (r.mode === 'tutor' || inc) && r.shown[q.n];
  var h = '<div class="exbar"><b>' + esc(e.title) + '</b><span class="spacer"></span><span class="extime" id="exTimer">' + (r.limit ? exClock(r.limit - (Date.now() - r.start) / 1000) : exClock((Date.now() - r.start) / 1000)) + '</span><button type="button" class="btn ghost sm" data-ex="end">' + (inc ? 'Stop for now' : 'End exam') + '</button></div>';
  var f1 = r.first[q.n], dead = inc ? (r.dead[q.n] || []) : f1;
  h += '<div class="exlay">' + '<nav class="exnav" aria-label="Questions">' + e.qs.map(function(x, k){ return '<button type="button" class="' + (k === r.i ? 'cur ' : '') + (r.answers[x.n] || r.first[x.n] || r.shown[x.n] ? 'ans ' : '') + (r.flags[x.n] ? 'flg' : '') + '" data-ex="goto" data-i="' + k + '">' + (k + 1) + '</button>'; }).join('') + '</nav>';
  h += '<main class="card"><div class="step"><span>Question ' + (r.i + 1) + ' of ' + e.qs.length + (q.src ? ' · from ' + esc(q.src.title) + ', question ' + q.src.n : '') + '</span>' + (r.hl[q.n] ? '<button type="button" class="lnk" data-ex="hlclear">Clear highlights</button>' : '') + '<button type="button" class="flagb' + (r.flags[q.n] ? ' on' : '') + '" data-ex="flag">' + XI.flag + (r.flags[q.n] ? 'Flagged' : 'Flag') + '</button></div>' + exQHTML(e, q, picked, reveal, r.cross[q.n], dead, r.hl[q.n], !reveal);
  if (inc && !reveal && dead.length) h += fbHtml('warn', esc(dead[dead.length - 1]) + ' is not it. It is crossed out. Go back to the stem and pick again.', 'Not yet');
  if (inc && q.firstPick) h += '<p class="muted sm">The first time, you picked ' + esc(q.firstPick) + '.</p>';
  if (!inc && f1 && !reveal) h += fbHtml('warn', esc(f1) + ' is not it. The answer stays hidden. Go back to the stem, find the clue that rules ' + esc(f1) + ' out, and pick again.', 'Second chance');
  if (reveal){
    if (inc) h += fbHtml('good', 'The answer is ' + esc(q.ans) + '. ' + (dead.length ? 'You got there in ' + (dead.length + 1) + ' tries.' : 'First try this time.'), dead.length ? 'Got it' : 'Correct');
    else h += q.ans ? fbHtml(picked === q.ans ? 'good' : 'bad', 'The answer is ' + esc(q.ans) + '.' + (f1 ? (picked === q.ans ? ' You got there on your second chance. Your score counts the first answer.' : ' Two tries. This one is worth working through with your senior.') : '') + (q.ai ? ' Keyed by My Senior Resident, not the publisher.' : ''), picked === q.ans ? (f1 ? 'Got it on the second try' : 'Correct') : 'Not quite') : fbHtml('note', 'This PDF has no answer for this question. Work it through with your senior.', 'No key');
    h += whyHTML(q, inc ? dead[0] : (f1 || picked));
    h += '<div class="row"><button type="button" class="btn ghost sm" data-ex="coach">Coach me through it</button>' + (q.page ? '<button type="button" class="btn ghost sm" data-ex="page">Original page</button>' : '') + '</div>';
  } else if (q.page) h += '<div class="row"><button type="button" class="lnk" data-ex="page">See the original page</button></div>';
  h += '<div class="row foot"><button type="button" class="btn ghost" data-ex="prev"' + (r.i === 0 ? ' disabled' : '') + '>Back</button><span class="spacer"></span>';
  if ((r.mode === 'tutor' || inc) && !reveal) h += '<button type="button" class="btn" data-ex="check"' + (picked ? '' : ' disabled') + '>' + (f1 ? 'Check second chance' : 'Check') + '</button>';
  else h += r.i < e.qs.length - 1 ? '<button type="button" class="btn" data-ex="next">Next</button>' : '<button type="button" class="btn" data-ex="end">Finish</button>';
  h += '</div></main></div>';
  return h;
}
function exResultsHTML(e){
  var a = e.attempts[0]; if (!a) return exStartHTML(e);
  a.second = a.second || {};
  var s = a.score, missed = exMissed(e, a), blank = e.qs.filter(function(q){ return !a.answers[q.n]; }).length;
  var tried = missed.filter(function(q){ return a.second[q.n]; }), won = tried.filter(function(q){ return a.second[q.n].ok; }).length, left = a.sc ? missed.length - tried.length : 0;
  var h = '<div class="qhead"><button type="button" class="lnk" data-ex="home">All exams</button><span class="spacer"></span><button type="button" class="lnk" data-ex="restart">Sit it again</button></div>';
  h += '<section class="panel exres"><div class="ring" style="--p:' + (s.pct === null ? 0 : s.pct) + '"><b>' + (s.pct === null ? '—' : s.pct + '%') + '</b></div><div><h2>' + esc(e.title) + '</h2><p class="muted">' + (s.pct === null ? 'No answer key, so there is no score. Review each question with your senior.' : s.ok + ' of ' + s.keyed + ' correct on the first pass') + ' · ' + exClock(a.secs) + (blank ? ' · ' + blank + ' left blank' : '') + '</p>'
    + (a.sc && tried.length ? '<p class="scline"><b>' + (s.ok + won) + ' of ' + s.keyed + '</b> after second chance. ' + won + ' of ' + tried.length + ' misses recovered.</p>' : '')
    + (e.key === 'ai' ? '<p class="muted sm">Some answers were keyed by My Senior Resident, not the publisher.</p>' : '') + '</div></section>';
  if (missed.length) h += '<section class="panel revkey"><div><h2>The score is the start. The review is the point.</h2><p class="muted">' + (left ? left + ' missed ' + (left === 1 ? 'question is' : 'questions are') + ' waiting. The answers stay hidden until you have taken your second chance on each one.' : (a.sc ? 'Every miss has had its second chance. Now work the ones you missed twice with your senior.' : 'Go through every miss and ask what clue you read past.')) + '</p></div>' + (left ? '<button type="button" class="btn" data-ex="scnext">Start second chance review</button>' : '') + '</section>';
  if (EX.rev >= 0 && e.qs[EX.rev]){
    var q = e.qs[EX.rev], picked = a.answers[q.n], isMiss = q.ans && picked !== q.ans, sec = a.second[q.n], hold = a.sc && isMiss && !sec;
    h += '<main class="card"><div class="step"><span>Question ' + (EX.rev + 1) + ' of ' + e.qs.length + '</span><em>' + (picked ? 'You picked ' + esc(picked) : 'Left blank') + (sec ? ', then ' + esc(sec.pick) : '') + '</em></div>';
    if (hold){
      h += exQHTML(e, q, EX.pick2, false, null, picked || '-', (a.hl || {})[q.n])
        + fbHtml('warn', (picked ? esc(picked) + ' was not it.' : 'You left this one blank.') + ' The answer stays hidden. Read the stem again and commit to one, or work it through with your senior resident.', 'Second chance')
        + '<div class="row">' + (onVacation() ? '' : '<button type="button" class="btn ghost" data-ex="sccoach">Work it with my senior resident</button>') + '<button type="button" class="btn" data-ex="sccheck"' + (EX.pick2 ? '' : ' disabled') + '>Check second chance</button><span class="spacer"></span><button type="button" class="lnk" data-ex="scskip">Show me the answer</button><button type="button" class="btn ghost" data-ex="revclose">Close</button></div></main>';
    } else {
      var nx = a.sc ? exNextRetry(e, a, EX.rev) : -1;
      h += exQHTML(e, q, sec ? (sec.pick || q.ans) : picked, true, null, sec ? picked : null, (a.hl || {})[q.n])
        + (sec ? fbHtml(sec.ok ? 'good' : 'bad', sec.skip ? 'You asked to see the answer. It is ' + esc(q.ans) + '.' : sec.coach ? 'You worked it through with your senior resident and reached ' + esc(q.ans) + '.' : sec.ok ? 'You found ' + esc(q.ans) + ' on your second chance. Now say out loud which clue you read past the first time.' : 'The answer is ' + esc(q.ans) + '. Two misses on one question means this one needs your senior.', sec.skip ? 'Answer shown' : sec.ok ? 'Got it on the second try' : 'Missed twice') : '')
        + (q.ans ? '' : fbHtml('note', 'This PDF has no answer for this question.', 'No key'))
        + whyHTML(q, picked)
        + '<div class="row"><button type="button" class="btn' + (nx >= 0 && !(sec && !sec.ok) ? ' ghost' : '') + '" data-ex="coach">Coach me through it</button>' + (q.page ? '<button type="button" class="btn ghost" data-ex="page">Original page</button>' : '') + '<span class="spacer"></span>' + (nx >= 0 ? '<button type="button" class="btn' + (sec && !sec.ok ? ' ghost' : '') + '" data-ex="scnext">Next miss</button>' : '') + '<button type="button" class="btn ghost" data-ex="revclose">Close</button></div></main>';
    }
  }
  h += '<section class="panel"><div class="row"><h2>Review</h2><span class="spacer"></span><span class="muted sm">' + missed.length + ' to go over</span></div><div class="exgrid">' + e.qs.map(function(q, k){
    var p = a.answers[q.n], st = !q.ans ? 'nk' : (p === q.ans ? 'ok' : (a.second[q.n] && a.second[q.n].ok ? 'sc' : (p ? 'no' : 'bl')));
    return '<button type="button" class="' + st + (k === EX.rev ? ' cur' : '') + (a.flags[q.n] ? ' flg' : '') + '" data-ex="rev" data-i="' + k + '">' + (k + 1) + '</button>'; }).join('') + '</div><p class="legend"><i class="ok"></i>Correct<i class="sc"></i>Second chance<i class="no"></i>Missed<i class="bl"></i>Blank<i class="nk"></i>No key</p></section>';
  return h;
}
function examHTML(){
  setTimeout(paintFigs, 0);
  var e = exGet();
  if (!e || EX.screen === 'home') return exHomeHTML();
  if (EX.screen === 'run' && EX.run) return exRunHTML(e);
  if (EX.screen === 'results') return exResultsHTML(e);
  return exStartHTML(e);
}

/* ---------- input ---------- */
stage.addEventListener('change', function(ev){ if (ev.target.id === 'exFile'){ if (!proGate()) return; examFromPdf(ev.target.files[0]); } else if (ev.target.id === 'exAnsFile'){ var e0 = exGet(); if (e0 && proGate()) answersFromPdf(e0, ev.target.files[0]); } });
stage.addEventListener('drop', function(ev){ if (ev.target.closest('#exDrop')){ ev.preventDefault(); var f = ev.dataTransfer.files[0]; if (f && proGate()) examFromPdf(f); } });
['dragover','dragenter'].forEach(function(n){ stage.addEventListener(n, function(ev){ var d = ev.target.closest('#exDrop'); if (d){ ev.preventDefault(); d.classList.add('over'); } }); });
stage.addEventListener('contextmenu', function(ev){
  var o = ev.target.closest('[data-ex="pick"]'); if (!o || view !== 'exam' || !EX.run) return;
  ev.preventDefault(); var e = exGet(), q = e.qs[EX.run.i], c = EX.run.cross[q.n] = EX.run.cross[q.n] || {}; c[o.dataset.k] = !c[o.dataset.k]; renderStage();
});
stage.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-ex]'); if (!el || view !== 'exam') return;
  var act = el.dataset.ex, e = exGet(), r = EX.run;
  if (act === 'open'){ EX.id = el.dataset.id; if (EX.id === 'inc') incBuild(); EX.screen = exGet() && exGet().attempts.length ? 'results' : 'start'; EX.rev = -1; EX.msg = ''; }
  else if (act === 'del'){ exams = exams.filter(function(x){ return x.id !== el.dataset.id; }); saveExams(); idbDel(el.dataset.id); }
  else if (act === 'home'){ EX.screen = 'home'; EX.msg = ''; }
  else if (act === 'mode'){ EX.mode = el.dataset.m; }
  else if (act === 'sc'){ EX.sc = !EX.sc; try { localStorage.setItem('sr_second', EX.sc ? '1' : '0'); } catch(x){} }
  else if (!r && e && e.attempts[0] && (act === 'pick' || act === 'sccheck' || act === 'scskip' || act === 'scnext' || act === 'sccoach')){
    var a0 = e.attempts[0], qv = e.qs[EX.rev]; a0.second = a0.second || {};
    if (act === 'sccoach'){ if (qv) coachSecond(e, qv); return; }
    if (act === 'scnext'){ var ni = exNextRetry(e, a0, EX.rev); EX.pick2 = ''; if (ni >= 0){ EX.rev = ni; if (!onVacation() && !e.inc){ coachSecond(e, e.qs[ni]); return; } renderStage(); var c2 = stage.querySelector('main.card'); if (c2) c2.scrollIntoView({ block:'start', behavior:'smooth' }); return; } }
    else if (qv && act === 'pick'){ EX.pick2 = EX.pick2 === el.dataset.k ? '' : el.dataset.k; }
    else if (qv && act === 'sccheck' && EX.pick2){ a0.second[qv.n] = { pick:EX.pick2, ok:EX.pick2 === qv.ans }; EX.pick2 = ''; saveExams(); }
    else if (qv && act === 'scskip'){ a0.second[qv.n] = { pick:'', ok:false, skip:true }; EX.pick2 = ''; saveExams(); }
  }
  else if (act === 'key'){ if (e && proGate()) aiKey(e); return; }
  else if (act === 'start' || act === 'restart'){ exStart(); return; }
  else if (act === 'results'){ EX.screen = 'results'; }
  else if (act === 'rev'){ EX.rev = +el.dataset.i; EX.pick2 = ''; renderStage(); var cd = stage.querySelector('main.card'); if (cd) cd.scrollIntoView({ block:'start', behavior:'smooth' }); return; }
  else if (act === 'revclose'){ EX.rev = -1; }
  else if (act === 'coach'){ var q0 = r ? e.qs[r.i] : e.qs[EX.rev]; if (q0) coachFromExam(e, q0); return; }
  else if (act === 'page'){ var q1 = r ? e.qs[r.i] : e.qs[EX.rev]; if (q1) showPage(q1.src ? { id:q1.src.id } : e, q1.figp && el.dataset.fig ? q1.figp : q1.page); return; }
  else if (act === 'hlclear' && r && e){ delete r.hl[e.qs[r.i].n]; }
  else if (r && e){
    var q = e.qs[r.i];
    if (act === 'pick'){ if (r.shown[q.n] && r.mode !== 'timed') return; if (r.first[q.n] === el.dataset.k || (r.dead[q.n] || []).indexOf(el.dataset.k) >= 0) return; r.answers[q.n] = r.answers[q.n] === el.dataset.k ? undefined : el.dataset.k; if (!r.answers[q.n]) delete r.answers[q.n]; }
    else if (act === 'check'){
      var pk = r.answers[q.n]; if (!pk) return;
      if (r.mode === 'inc'){ if (pk === q.ans || !q.ans) r.shown[q.n] = true; else { (r.dead[q.n] = r.dead[q.n] || []).push(pk); delete r.answers[q.n]; } }
      else if (r.sc && q.ans && pk && pk !== q.ans && !r.first[q.n]){ r.first[q.n] = pk; delete r.answers[q.n]; }
      else { if (r.first[q.n]) r.second[q.n] = { pick:pk, ok:pk === q.ans }; r.shown[q.n] = true; }
    }
    else if (act === 'flag'){ r.flags[q.n] = !r.flags[q.n]; if (!r.flags[q.n]) delete r.flags[q.n]; }
    else if (act === 'next'){ if (r.mode === 'inc' && !r.shown[q.n]) return; r.i = Math.min(e.qs.length - 1, r.i + 1); window.scrollTo({ top:0 }); }
    else if (act === 'prev'){ r.i = Math.max(0, r.i - 1); window.scrollTo({ top:0 }); }
    else if (act === 'goto'){ r.i = +el.dataset.i; window.scrollTo({ top:0 }); }
    else if (act === 'end'){ exFinish(); return; }
  }
  renderStage();
});
document.addEventListener('keydown', function(ev){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  var tg = ev.target; if (tg && /^(INPUT|TEXTAREA)$/.test(tg.tagName)) return;
  var e = exGet(), r = EX.run, q = e.qs[r.i];
  if (/^[a-t]$/i.test(ev.key)){ var k = ev.key.toUpperCase(); if (q.opts.some(function(o){ return o.k === k; }) && !(r.mode !== 'timed' && r.shown[q.n]) && r.first[q.n] !== k && (r.dead[q.n] || []).indexOf(k) < 0){ r.answers[q.n] = k; renderStage(); } }
  else if (ev.key === 'Enter' || ev.key === 'ArrowRight'){ var b = stage.querySelector('[data-ex="check"]:not([disabled]),[data-ex="next"]'); if (b){ ev.preventDefault(); b.click(); } }
  else if (ev.key === 'ArrowLeft'){ var p = stage.querySelector('[data-ex="prev"]:not([disabled])'); if (p) p.click(); }
});

/* ---------- highlighting: select text in the question to mark it, click a mark to remove it ---------- */
document.addEventListener('mouseup', function(){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run) return;
  var sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
  var stem = stage.querySelector('.exstem[data-hl]'); if (!stem) return;
  var rg = sel.getRangeAt(0); if (!stem.contains(rg.commonAncestorContainer)) return;
  try { var m = document.createElement('mark'); rg.surroundContents(m); }
  catch(e){ try { var frag = rg.extractContents(), m2 = document.createElement('mark'); m2.appendChild(frag); rg.insertNode(m2); } catch(e2){ return; } }
  sel.removeAllRanges(); stem.normalize();
  EX.run.hl[+stem.dataset.hl] = stem.innerHTML;
});
stage.addEventListener('click', function(ev){
  var m = ev.target.closest && ev.target.closest('.exstem[data-hl] mark'); if (!m || !EX.run) return;
  var stem = m.closest('.exstem'); m.replaceWith.apply(m, Array.prototype.slice.call(m.childNodes)); stem.normalize();
  if (stem.querySelector('mark')) EX.run.hl[+stem.dataset.hl] = stem.innerHTML; else delete EX.run.hl[+stem.dataset.hl];
});

/* ---------- second chance with the senior resident: a miss is coached, never just shown ---------- */
function coachSecond(e, q){
  var opt = q.opts.filter(function(o){ return o.k === q.ans; })[0];
  var had = cases.findIndex(function(c){ return c.exam && c.exam.id === e.id && c.exam.n === q.n; });
  if (had < 0){
    var c = newCase({ src:e.title, num:String(q.n), title:'Question ' + q.n, key:opt ? q.ans + '. ' + opt.t : '', exam:{ id:e.id, n:q.n }, text:q.stem + '\n\nAnswer choices:\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n') });
    cases.push(c); had = cases.length - 1; view = 'coach'; cur = had; renderAll(); window.scrollTo({ top:0 }); gen(c); return;
  }
  view = 'coach'; cur = had; renderAll(); window.scrollTo({ top:0 });
}
function examBarHTML(c){
  if (!c.exam) return '';
  var e = exams.filter(function(x){ return x.id === c.exam.id; })[0]; if (!e) return '';
  return '<div class="exback"><span><b>Second chance</b> Question ' + c.exam.n + ' of ' + esc(e.title) + '. The answer stays hidden while you work it out.</span><span class="spacer"></span><button type="button" class="btn ghost sm" data-exb="back">Back to review</button><button type="button" class="btn sm" data-exb="next">Next miss</button></div>';
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-exb]'); if (!b) return; var c = cases[cur]; if (!c || !c.exam) return;
  var e = exams.filter(function(x){ return x.id === c.exam.id; })[0]; if (!e || !e.attempts[0]){ go('exam'); return; }
  var i = e.qs.findIndex(function(q){ return q.n === c.exam.n; });
  EX.id = e.id; EX.screen = 'results'; EX.rev = i; EX.pick2 = ''; EX.run = null;
  if (b.dataset.exb === 'next'){ var ni = exNextRetry(e, e.attempts[0], i); if (ni >= 0 && ni !== i && !onVacation()){ EX.rev = ni; coachSecond(e, e.qs[ni]); return; } }
  go('exam');
});
(function(){
  var done = saveDone;
  saveDone = function(c){
    done(c);
    if (!c.exam) return;
    var e = exams.filter(function(x){ return x.id === c.exam.id; })[0], a = e && e.attempts[0]; if (!a) return;
    var q = e.qs.filter(function(x){ return x.n === c.exam.n; })[0]; if (!q) return;
    a.second = a.second || {}; if (!a.second[q.n]){ a.second[q.n] = { pick:q.ans, ok:true, coach:true }; saveExams(); }
  };
})();

if (location.hash==='#exam'){ history.replaceState(null, '', location.pathname + location.search); go('exam'); }
