/* My Senior Resident exam mode: turn a PDF of practice questions into a sit-down exam with review and coaching.
   The PDF is read in the browser. Its text stays on this device unless the person asks for coaching or an answer key. */
var exams = lsGet('sr_exams_v1', []);
var EX = { id:null, screen:'home', mode:'tutor', run:null, rev:-1, busy:'', msg:'', sc:true, pick2:'' };
try { if (localStorage.getItem('sr_second') === '0') EX.sc = false; } catch(e){}
/* exams live in three places: memory, this device (light copy in localStorage, full copy in IndexedDB), and the account */
function exLight(){ return exams.map(function(e){ return Object.assign({}, e, { qs:e.qs.map(function(q){ if (!q.img) return q; var c = Object.assign({}, q); delete c.img; return c; }) }); }); }
function saveExams(){
  var own = ''; try { own = localStorage.getItem('sr_owner') || ''; } catch(z){}
  if (SR.ready && !SR.user && !own) return;   // a visitor: kept only until the page closes. A sign-in that ran out mid-exam still saves here, and joins the account at the next sign-in
  if (!lsSet('sr_exams_v1', exams)) lsSet('sr_exams_v1', exLight());
  try { idbPut('__exams', JSON.parse(JSON.stringify(exams))); } catch(e){}
  exSyncSoon();
}
/* one exam, two devices. Results from both are kept, the newer copy decides the rest, and a sitting already handed in is not open any more */
function exTidy(e){
  var by = {}, n = function(a){ return Object.keys(a.answers || {}).length; };
  e.attempts = (e.attempts || []).filter(function(a){ if (!a.run) return true; var o = by[a.run]; if (!o){ by[a.run] = a; return true; } if (n(a) > n(o)) Object.keys(a).forEach(function(k){ o[k] = a[k]; }); return false; });   // the same sitting handed in twice counts once, as the fuller one
  if (e.paused && e.paused.run && by[e.paused.run]) delete e.paused;
  return e;
}
/* the newest four sittings and the very first, because Statistics counts the first one as the honest score */
function exKeep(l){ return l.length > 5 ? l.slice(0, 4).concat(l[l.length - 1]) : l; }
function exMerge(a, b, aNew){
  var x = aNew ? a : b, o = aNew ? b : a, e = Object.assign({}, x), seen = {};
  e.attempts = (x.attempts || []).map(function(t){ seen[t.ts] = 1; var u = (o.attempts || []).filter(function(y){ return y.ts === t.ts; })[0]; return u ? Object.assign({}, t, { second:Object.assign({}, u.second, t.second) }) : t; })
    .concat((o.attempts || []).filter(function(t){ return !seen[t.ts]; })).sort(function(p, q){ return q.ts - p.ts; });
  if (!e.paused && o.paused && o.paused.run && (o.paused.at || 0) > (x.mod || 0)) e.paused = o.paused;
  else if (e.paused && o.paused && o.paused.run && e.paused.run === o.paused.run){   // the same sitting left open on two devices: nothing answered on either one is dropped
    var nw = (o.paused.at || 0) > (e.paused.at || 0) ? o.paused : e.paused, od = nw === e.paused ? o.paused : e.paused, p = Object.assign({}, nw);
    ['answers','flags','cross','shown','first','second','hl','dead','tries','qt'].forEach(function(k){ p[k] = Object.assign({}, od[k], nw[k]); });
    p.used = Math.max(nw.used || 0, od.used || 0); p.extra = Math.max(nw.extra || 0, od.extra || 0); if (p.limit) p.limit = Math.max(nw.limit || 0, od.limit || 0); e.paused = p;
  }
  e.got = Object.assign({}, o.got, x.got);
  e.qs = x.qs.map(function(q){ var y = o.qs.filter(function(z){ return z.n === q.n; })[0]; return !q.ans && y && y.ans && vqSame(y.stem, q.stem) ? Object.assign({}, q, { ans:y.ans, ai:y.ai, why:q.why || y.why, whyo:q.whyo || y.whyo }) : q; });
  exTidy(e); e.attempts = exKeep(e.attempts); return e;
}
function exPut(e){ var i = exams.findIndex(function(x){ return x.id === e.id; }); if (i < 0) exams.push(e); else exams[i] = e;
  var r = EX.run, p = e.paused; if (r && p && EX.id === e.id && r.run && r.run === p.run) ['answers','shown','first','second'].forEach(function(k){ r[k] = Object.assign({}, p[k], r[k]); }); }   // the sitting on screen takes in what the other device answered
/* a removed exam is remembered until the account has let go of it, so a refresh or a dropped connection never brings it back */
function exGone(id){ var g = lsGet('sr_ex_gone', {}); if (id){ g[id] = Date.now(); lsSet('sr_ex_gone', g); } return g; }
var exSynced = {}, exAt = {}, exSyncT = 0, exPulled = false;
function exSyncSoon(){ clearTimeout(exSyncT); exSyncT = setTimeout(exPush, 1500); }
async function exPush(){
  if (!(SR.sb && SR.user) || !exPulled) return;
  var uid = SR.user.id, rows = [], ids = {};
  exams.forEach(function(e){ if (!e.inc) exTidy(e); });
  /* another device may have saved the same exam since this one last looked: take its results in before writing over them */
  var due = exams.filter(function(e){ return !e.inc && exSynced[e.id] && exSynced[e.id] !== JSON.stringify(e); }).map(function(e){ return e.id; });
  if (due.length) try {
    var now = await SR.sb.from('sr_exams').select('id,updated_at').eq('user_id', uid).in('id', due); if (now.error) throw now.error;
    var still = now.data.map(function(r){ return r.id; });
    exams = exams.filter(function(e){ if (e.inc || !e.sv || due.indexOf(e.id) < 0 || still.indexOf(e.id) >= 0 || (EX.run && EX.id === e.id)) return true; delete exSynced[e.id]; return false; });   // removed on another device, and not being written here
    var moved = now.data.filter(function(r){ return Date.parse(r.updated_at) !== exAt[r.id]; }).map(function(r){ return r.id; });
    if (moved.length){
      var got = await SR.sb.from('sr_exams').select('id,data,updated_at').eq('user_id', uid).in('id', moved); if (got.error) throw got.error;
      got.data.forEach(function(r){ var l = exams.filter(function(x){ return x.id === r.id; })[0]; if (l){ exPut(exMerge(l, r.data, true)); exAt[r.id] = Date.parse(r.updated_at); } });
      lsSet('sr_exams_v1', exams) || lsSet('sr_exams_v1', exLight()); if (view === 'exam' && !EX.run && !EX.busy) renderStage();
    }
  } catch(z){ clearTimeout(exSyncT); exSyncT = setTimeout(exPush, 20000); return; }   // nothing is written until the account copy could be read
  if (!SR.user || SR.user.id !== uid) return;
  exams.forEach(function(e){ if (e.inc) return; ids[e.id] = 1; var s = JSON.stringify(e); if (exSynced[e.id] !== s){ e.mod = Date.now(); s = JSON.stringify(e); var up = new Date(); rows.push({ user_id:uid, id:e.id, data:e, updated_at:up.toISOString() }); exSynced[e.id] = s; exAt[e.id] = +up; } });
  var gone = Object.keys(Object.assign({}, exGone(), exSynced)).filter(function(id){ return !ids[id]; });
  try {
    for (var i = 0; i < rows.length; i++){ var r = await SR.sb.from('sr_exams').upsert(rows[i]); if (r.error){ delete exSynced[rows[i].id]; try { srTrack('exam_sync_fail', String(r.error.message || r.error.code || '').slice(0, 70)); } catch (z) {} } else { var ok1 = exams.filter(function(x){ return x.id === rows[i].id; })[0]; if (ok1) ok1.sv = 1; } }
    if (gone.length){ var dl = await SR.sb.from('sr_exams').delete().eq('user_id', uid).in('id', gone); if (dl.error) gone.forEach(function(id){ exGone(id); }); else { var g0 = exGone(); gone.forEach(function(id){ delete exSynced[id]; delete g0[id]; }); lsSet('sr_ex_gone', g0); } }
  } catch(e){}
}
/* everything sent and stored? asked before signing out, because signing out clears this browser */
SR.flush.push(async function(){
  if (!exams.some(function(e){ return !e.inc; })) return true;
  clearTimeout(exSyncT); if (EX.run && EX.screen === 'run') exSnap();
  if (!exPulled) await exPull(); clearTimeout(exSyncT);
  if (!exPulled) return false;
  await exPush();
  return exams.every(function(e){ return e.inc || exSynced[e.id]; });
});
async function exPull(){
  if (!(SR.sb && SR.user)) return;
  try {
    var r = await SR.sb.from('sr_exams').select('id,data,updated_at').eq('user_id', SR.user.id);
    if (r.error){ return; }
    var rid = exGone(); r.data = (r.data || []).filter(function(row){ return !rid[row.id]; });
    var mine = {}, there = {}; exams.forEach(function(e){ mine[e.id] = e; }); (r.data || []).forEach(function(row){ there[row.id] = 1; });
    /* an exam this device already sent to the account but the account no longer has was removed elsewhere: drop it here too */
    /* only an exam the account confirmed it stored (sv) can count as removed elsewhere. One that never reached the account stays. */
    exams = exams.filter(function(e){ return e.inc || !e.sv || there[e.id]; });
    (r.data || []).forEach(function(row){
      var d = row.data, l = mine[row.id]; d.sv = 1; exSynced[row.id] = JSON.stringify(d); exAt[row.id] = Date.parse(row.updated_at);
      if (!l){ exams.push(d); return; }
      if (JSON.stringify(l) !== exSynced[row.id]) exPut(exMerge(l, d, (l.mod || 0) >= (d.mod || 0)));
    });
    exams.sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); });
  } catch(e){}
  exPulled = true; saveExams();
  if (typeof view !== 'undefined' && (view === 'review' || view === 'exam' && !EX.run && !EX.busy)) renderStage();   // Statistics counts exams too
}
idbGet('__exams').then(function(v){ if (Array.isArray(v) && v.length){ var have = {}; exams.forEach(function(e){ have[e.id] = e; }); var rm = exGone(); v.forEach(function(e){ if (rm[e.id]) return; if (!have[e.id] || JSON.stringify(have[e.id]).length < JSON.stringify(e).length) { if (have[e.id]) exams[exams.indexOf(have[e.id])] = e; else exams.push(e); } }); } }, function(){});
var exOwner = false;
/* a guest who leaves for Google or Apple comes back to the exam they made */
function exHold(){ if (SR.user || !exams.length) return; var h = { at:Date.now(), exams:exams }; if (!lsSet('sr_exams_hold', h)) lsSet('sr_exams_hold', { at:h.at, exams:exLight() }); }
function exUnhold(){ var h = lsGet('sr_exams_hold', null); if (!h) return; try { localStorage.removeItem('sr_exams_hold'); } catch(z){} if (Date.now() - h.at < 36e5) (h.exams || []).forEach(function(e){ if (!e.inc && !exams.some(function(x){ return x.id === e.id; })) exams.unshift(e); }); }
function exWho(u){ if (u) exUnhold(); exPulled = false; exSynced = {}; exAt = {}; exOwner = false; if (!u) return; exPull(); try { SR.sb.rpc('sr_is_admin').then(function(r){ exOwner = !!(r && r.data === true); }, function(){}); } catch(e){} }
SR.onAuth(exWho);
/* coming back to a tab that sat open: look at what other devices did first */
var exLook = 0;
async function exFresh(){ if (!(SR.sb && SR.user) || !exPulled || EX.busy || Date.now() - exLook < 5000) return; exLook = Date.now(); clearTimeout(exSyncT); await Promise.race([exPull(), new Promise(function(r){ setTimeout(r, 3000); })]); }
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') exFresh(); });
function exGet(){ return exams.filter(function(e){ return e.id===EX.id; })[0] || null; }

/* ---------- reading the PDF ---------- */
var pdfP = null;
function pdfjs(){
  if (!pdfP) pdfP = new Promise(function(res, rej){
    var s = document.createElement('script');
    s.src = '../assets/vendor/pdf-3.11.174.min.js';
    s.onload = function(){ window.pdfjsLib.GlobalWorkerOptions.workerSrc = '../assets/vendor/pdf.worker-3.11.174.min.js'; res(window.pdfjsLib); };
    s.onerror = function(){ pdfP = null; rej(new Error('pdf')); };
    document.head.appendChild(s);
  });
  return pdfP;
}
/* a page printed in two columns: where the empty strip between them is, or 0. A few full-width lines, such as a title, are allowed. */
function pageGutter(its, w){
  var all = its.reduce(function(a, t){ return a + t.s.length; }, 0), best = 0, least = 1e9;
  if (all < 300) return 0;
  for (var s = w * 0.36; s < w * 0.64; s += w * 0.01){
    var cross = 0, left = 0, right = 0;
    its.forEach(function(t){ if (t.x < s - 1 && t.x + t.w > s + 1) cross += t.s.length; else if (t.x < s) left += t.s.length; else right += t.s.length; });
    if (cross < all * 0.06 && left > all * 0.2 && right > all * 0.2 && cross < least){ least = cross; best = s; }
  }
  return best;
}
var PDF_PAGES = 400;
async function pdfLines(buf, onPage){
  var lib = await pdfjs(), doc = await lib.getDocument({ data:buf, isEvalSupported:false }).promise, pages = [], seen = {};
  var n = Math.min(doc.numPages, PDF_PAGES);
  for (var p = 1; p <= n; p++){
    var page = await doc.getPage(p), tc = await page.getTextContent(), lines = [];
    var its = tc.items.filter(function(it){ return it.str; }).map(function(it){ return { x:it.transform[4], y:it.transform[5], w:it.width || 0, s:it.str }; });
    var gut = pageGutter(its, page.getViewport({ scale:1 }).width);
    (gut ? [its.filter(function(t){ return t.x < gut; }), its.filter(function(t){ return t.x >= gut; })] : [its]).forEach(function(col){
      var rows = {};
      col.forEach(function(t){ var y = Math.round(t.y / 3) * 3; (rows[y] = rows[y] || []).push(t); });
      Object.keys(rows).map(Number).sort(function(a, b){ return b - a; }).forEach(function(y){
        var t = rows[y].sort(function(a, b){ return a.x - b.x; }).map(function(i){ return i.s; }).join(' ').replace(/\s+/g, ' ').trim();
        if (t) lines.push({ p:p, t:t, y:y });
      });
    });
    pages.push(lines);
    if (onPage) onPage(p, n);
  }
  /* the same line at the top or bottom of page after page is a header or footer, never part of a question */
  var sig = function(l){ return l.t.replace(/\d+/g, '#').toLowerCase(); }, edge = function(ls){ var ys = ls.map(function(l){ return l.y; }).sort(function(a, b){ return a - b; }), lo = ys[Math.min(2, ys.length - 1)], hi = ys[Math.max(0, ys.length - 3)]; return ls.filter(function(l){ return (l.y <= lo || l.y >= hi) && !/^\(?[A-T]\s*[.)]\s|^\d{1,3}\s*[.)]\s/.test(l.t) && !/^(correct\s+)?answer/i.test(l.t); }); };
  pages.forEach(function(ls){ var got = {}; edge(ls).forEach(function(l){ var k = sig(l); if (!got[k]){ got[k] = 1; seen[k] = (seen[k] || 0) + 1; } }); });
  var out = [];
  pages.forEach(function(ls){ var ed = edge(ls); ls.forEach(function(l){ if (pages.length >= 3 && ed.indexOf(l) >= 0 && seen[sig(l)] >= Math.max(3, pages.length * 0.4)) return; out.push({ p:l.p, t:l.t }); }); });
  return { lines:out, pages:doc.numPages, cut:doc.numPages > n };
}
/* The answer key. A line made only of number and letter pairs is taken as it stands. A line that opens with a pair and goes on into an
   explanation counts only where the numbers run upward, so "a score of at least 4. A clot" inside an explanation is not read as question 4.
   parts holds one key for each block of numbers that starts again at 1. */
function keyPairs(lines, start){
  var parts = [], seg = null;
  function open(){ seg = { sure:{}, maybe:[] }; parts.push(seg); }
  open();
  for (var i = start; i < lines.length; i++){
    var t = lines[i].t.replace(/^.*\b(?:answer key|correct answers?|answers?|key)\b\s*:\s*(?=\d)/i, ''), got = [], m;
    if (/^(?:\(?\d{1,3}\s*[.):\-]?\s*\(?[A-T]\)?\s*[.,;|]?\s*)+$/.test(t)){ var re = /(\d{1,3})\s*[.):\-]?\s*\(?([A-T])\)?(?![A-Za-z])/g; while ((m = re.exec(t))) got.push([+m[1], m[2]]); }
    var pure = got.length > 0;
    if (!pure){
      m = t.match(/^(?:Question\s*|Item\s*|Q\s*)?(\d{1,3})\s*[.):\-]?\s*(?:(?:Correct\s+)?Answer\s*[:\-]?\s*)?\(?([A-T])\b\)?(\s*[.):,\-\u2013\u2014]|\s+(?=[A-Z(])|\s*$)/);
      if (m && !(m[2] === 'A' && /^\s+$/.test(m[3]))) got.push([+m[1], m[2]]);
    }
    got.forEach(function(g){
      if (g[0] < 1 || g[0] > 400) return;
      if (g[0] === 1 && (seg.sure[1] || seg.maybe.some(function(x){ return x[0] === 1; })) && Object.keys(seg.sure).length + seg.maybe.length >= 3) open();
      if (pure){ if (!seg.sure[g[0]]) seg.sure[g[0]] = g[1]; } else seg.maybe.push(g);
    });
  }
  return parts.map(function(p){
    /* the longest upward run of the uncertain ones */
    var a = p.maybe, best = [], from = [], top = -1, key = {};
    a.forEach(function(x, i){ best[i] = 1; from[i] = -1; for (var j = 0; j < i; j++) if (a[j][0] < x[0] && best[j] + (a[j][0] === x[0] - 1 ? 1.01 : 1) > best[i]){ best[i] = best[j] + (a[j][0] === x[0] - 1 ? 1.01 : 1); from[i] = j; } if (top < 0 || best[i] > best[top]) top = i; });
    for (var i = top; i >= 0; i = from[i]) key[a[i][0]] = a[i][1];
    Object.keys(p.sure).forEach(function(n){ key[n] = p.sure[n]; });
    return key;
  }).filter(function(k){ return Object.keys(k).length; });
}
function parseKey(lines, nQ){
  var best = { key:{}, parts:[], start:-1 }, most = 0, tried = 0;
  for (var i = lines.length - 1; i >= 0 && tried < 40; i--){
    if (!/^(answer key|answers?|key|correct answers?)\b[: ]*$/i.test(lines[i].t) && !/answer key/i.test(lines[i].t)) continue;
    tried++;
    var parts = keyPairs(lines, i), n = parts.reduce(function(a, k){ return a + Object.keys(k).length; }, 0);
    if (n > most){ most = n; best = { key:parts[0], parts:parts, start:i }; }
  }
  return most >= Math.max(2, nQ * 0.5) ? best : { key:{}, parts:[], start:-1 };
}
/* choices A and B come next, before another numbered line: this really is a question */
function hasChoices(lines, i){
  for (var j = i + 1, a = false; j < Math.min(lines.length, i + 60); j++){
    var t = lines[j].t;
    if (/^\(?A\s*[.)]\s*\S/.test(t)) a = true; else if (a && /^\(?B\s*[.)]\s*\S/.test(t)) return true;
    else if (!a && /^(?:Question\s*|Item\s*|Q\s*)?\d{1,3}\s*[.):]\s+\S/i.test(t)) return false;
  }
  return false;
}
/* the key for these questions, by their number in the exam. Blocks that each start at 1 use their own part of the key.
   One key for the whole file runs on across the blocks. When only one block has a key, only that block is certain. */
function keyFor(k, qs){
  var out = {}, bk = qs.some(function(q){ return q.bk; }), parts = k.parts || [], first = 0;
  qs.forEach(function(q){ if (!q.bk) first = Math.max(first, q.n); });
  if (bk && (parts.length > 1 || Object.keys(k.key).every(function(n){ return +n <= first; }))) qs.forEach(function(q){ var a = (parts[q.bk || 0] || {})[q.own || q.n]; if (a) out[q.n] = a; });
  else if (!bk && parts.length > 1){
    /* the exam runs 1 to 12 and its key comes as 1 to 6 twice: only when the parts add up to the exam */
    var at = 0, sizes = parts.map(function(p){ return Math.max.apply(null, Object.keys(p).map(Number)); }), sum = sizes.reduce(function(a, b){ return a + b; }, 0), last = qs.reduce(function(a, q){ return Math.max(a, q.n); }, 0);
    parts.forEach(function(p, i){ if (i && sum !== last) return; Object.keys(p).forEach(function(n){ out[+n + at] = p[n]; }); at += sizes[i]; });
  } else out = k.key;
  return out;
}
/* "Answer: B", "The correct answer is B. Because...", "Correct answer: Heparin" */
function answerLine(t, opts){
  var m = t.match(/^(?:The\s+)?(?:Correct\s+|Best\s+)?(?:Answer|Ans|Key)\b(?:\s+choice)?(?:\s+is)?\s*[.:\-\u2013]?\s*\(?([A-T])\)?(?=[\s.,:;)\-\u2013]|$)\s*[.,:;)\-\u2013]*\s*(.*)$/i);
  if (m && m[1] === m[1].toUpperCase() && opts.some(function(o){ return o.k === m[1]; }) && !(m[1] === 'A' && /^[a-z]/.test(m[2]))) return { k:m[1], rest:m[2] };
  m = t.match(/^(?:The\s+)?(?:Correct\s+|Best\s+)?Answer(?:\s+is\b|\s*[:\-\u2013])\s*(\S.*)$/i);
  if (!m) return null;
  var low = m[1].toLowerCase(), hit = opts.filter(function(o){ return o.t.length > 3 && low.indexOf(o.t.toLowerCase()) === 0; });
  return { k:hit.length === 1 ? hit[0].k : '', rest:hit.length === 1 ? m[1].slice(hit[0].t.length).replace(/^[\s.,:;]+/, '') : m[1] };
}
function parseQuestions(lines){
  var qs = [], cur = null, expect = null, opt = null, block = 0, inKey = false, why = false;
  for (var i = 0; i < lines.length; i++){
    var l = lines[i], t = l.t;
    var qm = t.match(/^(?:Question\s*|Item\s*|Q\s*)?(\d{1,3})\s*[.):]\s+(\S.*)$/i) || t.match(/^(?:Question|Item)\s+(\d{1,3})\s*(?:of\s+\d+)?\s*[:.]?\s*(.*)$/i);
    if (qm && !(cur && cur.opts.length < 2 && /^[A-T]$/.test(qm[2]))){
      var n = +qm[1], next = expect === null ? n <= 3 || hasChoices(lines, i) : n === expect && (!(inKey || why) || hasChoices(lines, i));
      /* the numbering may skip ahead, or start again at 1 for a second block. Both count only when choices follow. */
      var again = !next && expect !== null && n === 1 && cur && cur.opts.length >= 3 && hasChoices(lines, i);
      var skip = !next && !again && expect !== null && n > expect && cur && cur.opts.length >= 3 && hasChoices(lines, i);
      if (next && !inKey && cur && cur.opts.length < 2 && expect !== null && cur.stem.length < 40){ next = false; }   // false start: fold into the stem
      /* "2. Potassium 3.0" was a line inside question 1 after all: the real question 2 has turned up, so the two halves are joined again */
      var pre = qs[qs.length - 2];
      if (cur && n === cur.n && cur.opts.length >= 3 && pre && pre.n === n - 1 && pre.opts.length < 2 && hasChoices(lines, i)){ pre.stem += ' ' + n + '. ' + cur.stem; pre.opts = cur.opts; pre.ans = cur.ans; qs.pop(); next = true; }
      if (next || again || skip){
        if (again) block++;
        cur = { n:n, stem:qm[2] || '', opts:[], ans:'', page:l.p, b:block }; qs.push(cur); expect = n + 1; opt = null; inKey = why = false; continue;
      }
    }
    if (!cur || inKey) continue;
    if (cur.opts.length >= 2 && !/^(answer key|answers)\b/i.test(t)){
      /* from the answer on, everything up to the next question explains it. It is never shown before the student answers. */
      var al = why ? null : answerLine(t, cur.opts);
      if (al || (!why && /^(?:explanation|rationale)\b\s*:?/i.test(t))){ why = true; opt = null; if (al && al.k) cur.ans = al.k; t = al ? al.rest : t; }
      if (why){ t = t.replace(/^(?:explanation|rationale)\b\s*:?\s*/i, ''); if (t && !/^(page \d+|\d+)$/i.test(t)) cur.why = ((cur.why ? cur.why + ' ' : '') + t).slice(0, 1200); continue; }
    }
    var om = t.match(/^\(?([A-T])\s*[.)]\s+(\S.*)$/) || t.match(/^\(([A-T])\)\s*(\S.*)$/);
    if (om && (cur.opts.length ? om[1].charCodeAt(0) === cur.opts[cur.opts.length - 1].k.charCodeAt(0) + 1 : om[1] === 'A')){
      opt = { k:om[1], t:om[2] }; cur.opts.push(opt); continue;
    }
    if (/^(answer key|answers)\b/i.test(t) && cur.opts.length >= 2){ inKey = true; why = false; opt = null; continue; }   // a second block of questions may follow the key
    if (opt){ if (t.length < 160 && !/^(page \d+|\d+)$/i.test(t)) opt.t += ' ' + t; }
    else cur.stem += (cur.stem ? ' ' : '') + t;
  }
  qs = qs.filter(function(q){ return q.stem.length >= 25 && q.opts.length >= 3; });
  /* numbers the file skips, block by block, so the student is told instead of quietly getting a shorter exam */
  var blocks = [], miss = [], shift = 0, firstN = {};
  qs.forEach(function(q){ (blocks[q.b] = blocks[q.b] || []).push(q); });
  blocks = blocks.filter(Boolean);
  blocks.forEach(function(b, bi){
    var have = {}, last = 0, first = blocks.length > 1 ? 1 : b[0].n; b.forEach(function(q){ have[q.n] = 1; last = Math.max(last, q.n); });
    for (var n = first; n < last; n++) if (!have[n]) miss.push(n + shift);
    b.forEach(function(q){ if (bi){ q.bk = bi; q.own = q.n; } q.n += shift; });
    shift += last;
  });
  var kk = keyFor(parseKey(lines, qs.length), qs);
  qs.forEach(function(q){ delete q.b; if (!q.ans && kk[q.n]) q.ans = kk[q.n]; if (q.ans && !q.opts.some(function(o){ return o.k === q.ans; })) q.ans = ''; });
  qs.missing = miss.slice(0, 60);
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
var EX_CAP = (window.CFG && CFG.SCAN_EXAMS) || 10;   // scanned exams one account can convert
function exUsed(){ var u = SR.user, m = (u && u.user_metadata) || {}; return Math.max(+m.sr_exams || 0, +lsGet('sr_exn', 0) || 0); }
/* Resident comes with one exam to try, once. Its key is kept with the account, so the same PDF can be added again and its answers PDF still goes in */
function exOne(){ return billingLive() && !!SR.user && plan.name === 'pro' && !exOwner; }
function exTaste(){ var u = SR.user; return ((u && u.user_metadata) || {}).sr_taste || lsGet('sr_taste', '') || ''; }
function exTasteSet(k){ if (!exOne() || exTaste()) return; lsSet('sr_taste', k); try { if (SR.sb && SR.user) SR.sb.auth.updateUser({ data:{ sr_taste:k } }); } catch(e){} }
function exBump(){ var n = exUsed() + 1; lsSet('sr_exn', n); try { if (SR.sb && SR.user) SR.sb.auth.updateUser({ data:{ sr_exams:n } }); } catch(e){} }
async function pageBlob(doc, p, w){
  var page = await doc.getPage(p), v1 = page.getViewport({ scale:1 }), vp = page.getViewport({ scale:Math.min(3.2, (w || 1900) / v1.width) });
  var c = document.createElement('canvas'); c.width = Math.round(vp.width); c.height = Math.round(vp.height);
  var g = c.getContext('2d'); await page.render({ canvasContext:g, viewport:vp, intent:'print' }).promise;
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
/* a PDF made of page pictures (a scan, or screenshots) often carries a hidden text layer from the scanner.
   That layer is unreliable, so such pages are read as pictures. */
async function pdfIsPictures(buf){
  try {
    var lib = await pdfjs(), doc = await lib.getDocument({ data:buf, isEvalSupported:false }).promise, n = doc.numPages, hit = 0, seen = 0, step = Math.max(1, Math.floor(n / 6));
    var ops = lib.OPS || {}, imgOps = [ops.paintImageXObject, ops.paintJpegXObject, ops.paintInlineImageXObject, ops.paintImageXObjectRepeat].filter(function(x){ return x != null; });
    for (var p = 1; p <= n && seen < 6; p += step){
      var page = await doc.getPage(p), ol = await page.getOperatorList(), vp = page.getViewport({ scale:1 }), big = false, ctm = [1,0,0,1,0,0], stack = [];
      for (var i = 0; i < ol.fnArray.length && !big; i++){
        var f = ol.fnArray[i], a = ol.argsArray[i];
        if (f === ops.save) stack.push(ctm.slice());
        else if (f === ops.restore) ctm = stack.pop() || [1,0,0,1,0,0];
        else if (f === ops.transform && a) ctm = [ctm[0]*a[0] + ctm[2]*a[1], ctm[1]*a[0] + ctm[3]*a[1], ctm[0]*a[2] + ctm[2]*a[3], ctm[1]*a[2] + ctm[3]*a[3], ctm[0]*a[4] + ctm[2]*a[5] + ctm[4], ctm[1]*a[4] + ctm[3]*a[5] + ctm[5]];
        else if (imgOps.indexOf(f) >= 0){ var w = Math.abs(ctm[0]) + Math.abs(ctm[2]), h = Math.abs(ctm[1]) + Math.abs(ctm[3]); if (w * h >= 0.45 * vp.width * vp.height) big = true; }
      }
      seen++; if (big) hit++;
    }
    return seen > 0 && hit >= Math.ceil(seen * 0.7);
  } catch(e){ return false; }
}
function jsonLines(text){ var out = []; String(text || '').split('\n').forEach(function(l){ l = l.trim().replace(/,$/, ''); if (l.charAt(0) !== '{') return; try { out.push(JSON.parse(l)); } catch(e){} }); return out; }
function optList(arr){
  return (arr || []).map(function(t, j){ var m = String(t).match(/^\(?([A-T])\s*[.):]\s*([\s\S]*)$/); return { k:m ? m[1] : String.fromCharCode(65 + j), t:(m ? m[2] : String(t)).trim(), bare:!!m }; })
    .filter(function(o, j, a){ return (o.t || o.bare) && a.findIndex(function(x){ return x.k === o.k; }) === j; })   // a choice can be just its letter when it points at a labelled figure ("which point, A to E")
    .map(function(o){ return { k:o.k, t:o.t }; });
}
var READ_Q = 'This image is one page from a scan of a multiple-choice exam. Type out every question on it exactly as printed. Output JSON Lines only, one object per question, no other text:\n'
  + '{"p":1,"n":12,"hn":12,"stem":"...","opts":["A. ...","B. ..."],"fig":null,"cont":false}\n'
  + 'RULES\n- "p" is always 1.\n- "n" is the number printed in front of the question text itself, as in "36. A 62-year-old man...": use 36. 0 if no number is printed there. Never copy the header number into "n".\n- "hn" is the item number in the header bar, as in "Item 35 of 50": use 35. 0 if there is no header. Report both exactly as shown, even when they differ.\n- "of" is the total from that header (50 in "Item 12 of 50"), or 0 if not shown.\n- Every question on the page must be in the output. A page can hold two or more questions: output each one.\n- "stem" is the full question word for word, including the final question sentence. Keep every number and unit exactly. Put each lab value, vital sign list item or table row on its own line with \\n- A choice may be only its letter, with no words after it, when it points at labelled points or parts of a figure. Still list every such choice, for example \"A.\".\n, and separate table columns with " | ". Write subscripts and superscripts in plain text (PCO2, HCO3-, mm3).\n- "opts" has EVERY answer choice with its letter, however many there are. Some questions have 10 to 20 choices lettered A to T, sometimes in two columns: read down each column. Never drop, merge or reorder choices. If the choices are a table, write each row as one choice with columns separated by " | ", and add the column headings as the last line of the stem.\n- "fig": if the question has a photo, x-ray, ECG, graph or drawing, give its box as fractions of the page [left, top, right, bottom], for example [0.1,0.35,0.9,0.7]. Otherwise null.\n- "cont": true only when a page continues the question from the page before (the rest of its stem or its choices). Then give only the continued part.\n- The scan may be a screenshot of someone sitting the exam. Ignore the exam header bar, timer, dates, page labels, a filled-in answer bubble, crossed-out choices, highlighting and handwritten notes. Type crossed-out choices as normal text. Never say which choice was selected.\n- Do not answer, explain or correct anything. If the page has no question, output nothing.';
var READ_A = 'This image is one page from the answer key or answer explanations of a multiple-choice exam. For each question on the page, output JSON Lines only, one object per question, no other text:\n'
  + '{"n":12,"of":50,"ans":"C","anst":"","start":"first eight words of the question if it is shown","ex":"...","opts":{"A":"...","B":"..."}}\n'
  + 'RULES\n- "n" is the item number printed beside the question on this page, as in "24. A 27-year-old woman...": use 24. The header ("Item 23 of 50") can lag one item behind, so the number beside the question wins whenever the two differ. Use the header only when nothing is printed beside the question. 0 if neither is shown.\n- "of" is the total from that header, or 0.\n- "ans" is the letter stated as correct, for example in "Correct Answer: C", or the choice highlighted as correct. A red X or a filled bubble marks the test-taker\'s own pick: ignore it. Empty if the page does not say.\n- "anst": when the page gives the correct answer in words and no letter, as in "29) Pyloric stenosis", copy those words here and leave "ans" empty. Otherwise empty.\n- "ex": in 2 to 4 plain sentences, why the correct answer is right, based only on the explanation printed on the page. Empty if this page gives none.\n- "opts": for each other choice this page explains, one short sentence on why it is wrong. Leave out choices it does not explain.\n- A page may only continue the explanation of an item from the page before. Still output its object with the item number and whatever this page adds.\n- Canadian spelling. No em dashes or semicolons. Do not add medical facts that are not on the page.';
var EX_TIER = 'quick';
function exLimit(ms, p){ return Promise.race([p, new Promise(function(r){ setTimeout(r, ms); })]); }
async function visionRead(buf, prompt, label, only){
  var lib = await pdfjs(), doc = await lib.getDocument({ data:buf, isEvalSupported:false }).promise, n = Math.min(doc.numPages, 240), starts = [], res = [], done = 0, next = 0, stop = null, failed = [];
  if (only) only.forEach(function(p){ if (p >= 1 && p <= n) starts.push(p); }); else for (var p = 1; p <= n; p++) starts.push(p);
  var show = function(){ EX.msg = label + ', ' + done + ' of ' + starts.length + ' pages'; var el = document.getElementById('exMsg'); if (el) el.textContent = EX.msg; };
  var nap = function(ms){ return new Promise(function(r){ setTimeout(r, ms); }); };
  show();
  /* one page per call: a page that fails is retried with a pause, and again at the end */
  async function one(p, tries){
    var pb = await pageBlob(doc, p); if (!pb) return [];
    for (var t = 0; t < tries && !stop; t++){
      try {
        var ac = new AbortController(), tm = setTimeout(function(){ ac.abort(); }, 120000), r;   // a page request that never comes back is dropped and tried again
        try { r = await sample(prompt, { modelTier:EX_TIER, images:[pb.blob], feat:prompt === READ_A ? 'exam_answers' : 'exam_read', signal:ac.signal }); } finally { clearTimeout(tm); }
        var a = jsonLines(r.text);
        if (a.length || /^\s*(none|\[\s*\])?\s*$/i.test(r.text)){
          a.forEach(function(o){ o.page = p; if (Array.isArray(o.fig) && o.fig.length === 4){ var b = pb.box, f = o.fig.map(Number); o.fig = [b[0] + f[0] * (b[2] - b[0]), b[1] + f[1] * (b[3] - b[1]), b[0] + f[2] * (b[2] - b[0]), b[1] + f[3] * (b[3] - b[1])].map(function(v){ return Math.round(v * 1000) / 1000; }); } });
          return a;
        }
      } catch(e){ if (e && (e.code === 'rate_limited' || e.code === 'session_expired' || e.code === 'pro_only' || e.code === 'one_exam' || e.code === 'signup_required' || e.code === 'exam_cap')){ stop = e; break; } }
      await nap(1500 + t * 4000);
    }
    return null;
  }
  async function worker(){ while (next < starts.length && !stop){ var i = next++; var r = await one(starts[i], 3); if (r === null) failed.push(i); else res[i] = r; done++; show(); } }
  await Promise.all([worker(), worker(), worker(), worker(), worker()]);
  if (failed.length && !stop){ var again = failed.slice(); failed = []; for (var k = 0; k < again.length && !stop; k++){ var r2 = await one(starts[again[k]], 3); if (r2 === null) failed.push(again[k]); else res[again[k]] = r2; } }
  if (stop && !res.some(function(r){ return r && r.length; })) throw stop;
  var out = []; for (var j = 0; j < starts.length; j++) (res[j] || []).forEach(function(o){ out.push(o); });
  return { items:out, pages:doc.numPages, failed:failed.map(function(i){ return starts[i]; }), limited:!!stop };
}
/* the printed item number is the key: the same number seen twice is one question, so its parts are merged */
function vqWords(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(function(w){ return w.length > 2; }); }
/* two readings belong to the same question when one text is mostly inside the other */
function vqSame(a, b){
  var A = vqWords(a), B = vqWords(b); if (!A.length || !B.length) return true;
  var s = A.length <= B.length ? A : B, l = s === A ? B : A, set = {}; l.forEach(function(w){ set[w] = 1; });
  return s.filter(function(w){ return set[w]; }).length >= s.length * 0.7;
}
function vqSameQ(q, stem, opts){
  if (!vqSame(q.stem, stem)) return false;
  if (!opts || !opts.length || !q.opts.length) return true;
  var a = q.opts.map(function(x){ return x.t; }).join(' '), b = opts.map(function(x){ return x.t; }).join(' ');
  return vqSame(a, b);
}
/* NBME item sets share one vignette across two or three questions, so similar text alone never makes two questions one.
   Two complete questions (stem and choices) merge only when they carry the same printed number on the same or next page,
   or when stem and choices are word for word the same (a page read twice). */
function vqNorm(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9]/g, ''); }
function vqFull(x){ return !!(x.stem && x.opts && x.opts.length >= 2); }
/* the same question captured twice while scrolling: the same stem, and one screenshot's choices are the start of the other's (the rest were below the fold) */
function vqScroll(q, stem, opts){
  if (vqNorm(q.stem) !== vqNorm(stem) || !q.opts.length || !opts.length || q.opts.length === opts.length) return false;
  var s = q.opts.length < opts.length ? q.opts : opts, l = s === q.opts ? opts : q.opts;
  return s.every(function(x, j){ return l[j] && l[j].k === x.k && vqNorm(l[j].t) === vqNorm(x.t); });
}
function vqTwin(q, stem, opts){ return vqNorm(q.stem) === vqNorm(stem) && vqNorm(q.opts.map(function(x){ return x.t; }).join('')) === vqNorm(opts.map(function(x){ return x.t; }).join('')); }
/* every question is checked against both numbers: the one printed beside it and the one in the header. When one is missing or they disagree, the other takes over and the question is marked */
function vqNums(items){
  var real = items.filter(function(o){ return !o.cont && String(o.stem || '').length >= 20; }), printed = real.filter(function(o){ return Math.round(+o.n) > 0; }).length, hdr = real.length > 0 && printed < real.length * 0.2;
  items.forEach(function(o){
    if (o.numbered) return; o.numbered = 1;
    var n = Math.round(+o.n) || 0, h = Math.round(+o.hn) || 0;
    if (n && h){ if (n !== h && n !== h + 1) o.yl = 'The number beside this question (' + n + ') and the number in the header (' + h + ') did not agree. The number beside the question was used.'; }   // the header runs one behind on a loading screen: that is expected
    else if (!n && h && !o.cont){ o.n = h; if (!hdr) o.yl = 'No number was printed beside this question, so the header number was used.'; }
  });
}
function vqFrom(items, qs){
  vqNums(items);
  items.forEach(function(o){
    var last = qs[qs.length - 1], opts = optList(o.opts), n = Math.round(+o.n) || 0, stem = String(o.stem || '').replace(/\\n/g, '\n').trim();
    var amb = null, inc = { stem:stem, opts:opts }, near = function(q){ return Math.abs((q.page || 0) - (o.page || 0)) <= 1; }, into = null;
    if (o.cont && !stem) into = n > 0 ? (qs.filter(function(q){ return q.n === n; })[0] || last) : last;
    else {
      var hit = n > 0 ? qs.filter(function(q){ return q.n === n; })[0] : null;
      if (hit && !near(hit) && !hit.opts.length && opts.length && (o.page || 0) > (hit.page || 0) && (o.page || 0) - (hit.page || 0) <= 3){ into = hit; o.cont = true; }   // the stem, a full-page figure, then the choices
      if (!into && hit && near(hit)){
        if (vqFull(hit) && vqFull(inc)){ if (vqTwin(hit, stem, opts) || vqScroll(hit, stem, opts)) into = hit; else if (vqSameQ(hit, stem, opts)) amb = hit; }
        else if (!stem || vqSame(hit.stem, stem)) into = hit;
        else if (!hit.opts.length && opts.length && (o.page || 0) > (hit.page || 0)){ into = hit; o.cont = true; }   // one question on two pages: the stem, then the rest of it with the choices
      }
      if (!into && vqFull(inc)) into = qs.filter(function(q){ return near(q) && (vqTwin(q, stem, opts) || vqScroll(q, stem, opts)); })[0] || null;
      if (!into && !vqFull(inc) && stem) into = qs.filter(function(q){ return near(q) && !vqFull(q) && vqSame(q.stem, stem); })[0] || null;
      if (!into && o.cont && last && near(last)) into = last;
      /* choices that spill onto the next page: no number, and they carry on the question before */
      if (!into && n === 0 && last && near(last) && (o.page || 0) >= (last.page || 0)){
        var ls = vqNorm(last.stem), ts = vqNorm(stem), tail = !ts || (ts.length >= 12 && ls.indexOf(ts) >= 0) || (ts.length >= 12 && ts.length < 400 && !/\d-(year|month|week|day)-old/i.test(stem) && !opts.length);
        var same = function(x, y){ return x.k === y.k && vqNorm(x.t) === vqNorm(y.t); }, redo = last.opts.length && opts.length > last.opts.length && last.opts.every(function(y){ return opts.some(function(x){ return same(x, y); }); });
        var lk = last.opts.length ? last.opts[last.opts.length - 1].k : '', next = opts.length && lk && opts[0].k === String.fromCharCode(lk.charCodeAt(0) + 1), fresh = opts.length && !last.opts.length;
        if (opts.length ? ((tail || redo) && (redo || next || fresh)) || (!stem && (next || fresh)) : (tail && ts && ls.indexOf(ts) < 0 && !last.opts.length)){ into = last; o.cont = true; if (ts && ls.indexOf(ts) >= 0) stem = ''; }
      }
    }
    if (into){
      if (stem && stem.length > into.stem.length && (!into.opts.length || !opts.length || opts.length >= into.opts.length)) into.stem = stem;
      else if (stem && o.cont && !into.opts.length && into.stem.indexOf(stem) < 0) into.stem += '\n' + stem;
      opts.forEach(function(x){ if (!into.opts.some(function(y){ return y.k === x.k; })) into.opts.push(x); });
      if (Array.isArray(o.fig) && o.fig.length === 4 && !into.fig){ into.fig = o.fig.map(Number); into.figp = o.page; }
      if (!into.page) into.page = o.page;
      return;
    }
    if (!stem) return;
    var q = { n:n > 0 ? n : 0, stem:stem, opts:opts, ans:'', page:o.page, seq:qs.length };
    if (o.yl){ q.flag = 'y'; q.flagWhy = o.yl; }
    if (amb) q.amb = amb;   // same number and nearly the same text: a second item on a shared vignette, or the same item seen twice
    if (Array.isArray(o.fig) && o.fig.length === 4){ q.fig = o.fig.map(Number); q.figp = o.page; }
    qs.push(q);
  });
  return vqNumber(qs);
}
/* numbers follow page order: printed numbers that rise with the pages are kept, the rest take the gap they sit in */
function vqNumber(qs){
  var list = qs.slice().sort(function(x, y){ return ((x.page || 0) - (y.page || 0)) || ((x.n > 0 && y.n > 0) ? x.n - y.n : (x.seq || 0) - (y.seq || 0)); });
  var L = list.length, len = [], prev = [], best = -1;
  for (var i = 0; i < L; i++){
    len[i] = list[i].n > 0 ? 1 : 0; prev[i] = -1;
    if (!(list[i].n > 0)) continue;
    for (var j = 0; j < i; j++) if (list[j].n > 0 && list[j].n < list[i].n && len[j] + 1 > len[i]){ len[i] = len[j] + 1; prev[i] = j; }
    if (best < 0 || len[i] > len[best]) best = i;
  }
  var keep = {}; for (var k = best; k >= 0; k = prev[k]) keep[k] = 1;
  var used = {}; list.forEach(function(q, i){ if (keep[i]) used[q.n] = 1; });
  for (var i2 = 0; i2 < L; i2++){
    if (keep[i2]) continue;
    var lo = 0, hi = Infinity;
    for (var a = i2 - 1; a >= 0; a--) if (keep[a] || list[a].fixed){ lo = list[a].n; break; }
    for (var b = i2 + 1; b < L; b++) if (keep[b]){ hi = list[b].n; break; }
    var pick = 0, am = list[i2].amb, run = 1;
    for (var r1 = i2 - 1; r1 >= 0 && !keep[r1]; r1--) run++;
    for (var r2 = i2 + 1; r2 < L && !keep[r2]; r2++) run++;
    var loK = 0; for (var a4 = i2 - 1; a4 >= 0; a4--) if (keep[a4]){ loK = list[a4].n; break; }
    var sure = hi === Infinity ? true : run === hi - loK - 1;   // as many unnumbered questions as open numbers: only one way to number them

    if (am){ [am.n + 1, am.n - 1].forEach(function(c){ if (!pick && c > lo && c < hi && c > 0 && !used[c]) pick = c; }); }
    else for (var c = lo + 1; c < hi; c++) if (!used[c]){ pick = c; break; }
    if (!pick && !am && lo > 1 && !used[lo - 1]){   // no room: the question before it took this number by a misread, so that one steps back
      var pi = -1; for (var a2 = i2 - 1; a2 >= 0; a2--) if (list[a2].n === lo){ pi = a2; break; }
      var before = 0; for (var a3 = pi - 1; a3 >= 0; a3--) if (keep[a3] || list[a3].fixed){ before = list[a3].n; break; }
      if (pi >= 0 && lo - 1 > before){ delete used[lo]; list[pi].n = lo - 1; used[lo - 1] = 1; list[pi].flag = 'y'; list[pi].flagWhy = 'Its printed number read as ' + lo + ', which did not fit the order, so it was numbered ' + (lo - 1) + ' by its place in the PDF.'; pick = lo; sure = true; }
    }
    if (pick){ if (!list[i2].flag && !sure){ list[i2].flag = 'y'; list[i2].flagWhy = list[i2].n > 0 && list[i2].n !== pick ? 'Its printed number read as ' + list[i2].n + ', which did not fit the order, so it was numbered ' + pick + ' by its place in the PDF.' : 'No number could be read for this question, so it was numbered by its place in the PDF.'; } list[i2].n = pick; list[i2].fixed = true; used[pick] = 1; }
    else {
      list[i2].drop = true;
      if (am){ list[i2].opts.forEach(function(x){ if (!am.opts.some(function(y){ return y.k === x.k; })) am.opts.push(x); }); if (list[i2].stem.length > am.stem.length) am.stem = list[i2].stem; }
    }
  }
  var out = list.filter(function(q){ return !q.drop; });
  out.forEach(function(q){ delete q.fixed; delete q.amb; });
  out.sort(function(x, y){ return x.n - y.n; });
  qs.length = 0; out.forEach(function(q){ qs.push(q); });
  return qs;
}
/* which numbers should exist: the "Item x of N" total when the pages show it, else the highest number found */
function vqExpect(items, qs){
  var tally = {}; items.forEach(function(o){ var t = Math.round(+o.of) || 0; if (t >= 5 && t <= 400) tally[t] = (tally[t] || 0) + 1; });
  var best = 0, cnt = 0; Object.keys(tally).forEach(function(t){ if (tally[t] > cnt){ cnt = tally[t]; best = +t; } });
  var hi = qs.reduce(function(m, q){ return Math.max(m, q.n); }, 0);
  return Math.max(best, hi);
}
function vqMissing(qs, total){ var have = {}, out = []; qs.forEach(function(q){ have[q.n] = 1; }); for (var i = 1; i <= total; i++) if (!have[i]) out.push(i); return out; }
/* the pages a missing number must be on: between the pages of its nearest neighbours */
function vqPages(qs, miss, pages){
  var set = {};
  if (!qs.some(function(q){ return q.page; })){ var all = []; for (var k = 1; k <= Math.min(pages || 0, 60); k++) all.push(k); return all; }
  miss.forEach(function(n){
    var lo = 0, hi = 0;
    qs.forEach(function(q){ if (!q.page) return; if (q.n < n && (!lo || q.n > lo.n)) lo = q; if (q.n > n && (!hi || q.n < hi.n)) hi = q; });
    var a = lo ? lo.page : 1, b = hi ? hi.page : pages;
    if (b - a > 6){ a = lo ? lo.page : Math.max(1, b - 3); b = Math.min(b, a + 3); }
    for (var p = a; p <= b; p++) set[p] = 1;
  });
  return Object.keys(set).map(Number).sort(function(x, y){ return x - y; }).slice(0, 24);
}
async function visionParse(buf){
  var d = await visionRead(buf.slice(0), READ_Q, 'Reading the questions'), items = d.items.slice(), qs = vqFrom(d.items, []);
  var total = vqExpect(items, qs), miss = vqMissing(qs, total);
  /* double check: re-read the pages around any number that did not come back, one page at a time */
  for (var round = 0; round < 2 && miss.length && miss.length <= 40; round++){
    var pg = vqPages(qs, miss, d.pages); if (!pg.length) break;
    var r = await visionRead(buf.slice(0), READ_Q, 'Double-checking ' + miss.length + ' missing question' + (miss.length === 1 ? '' : 's'), pg);
    items = items.concat(r.items);
    vqNums(r.items); vqFrom(r.items.filter(function(o){ return Math.round(+o.n) > 0; }), qs);
    total = Math.max(total, vqExpect(items, qs)); miss = vqMissing(qs, total);
  }
  qs.forEach(function(q){ q.opts.sort(function(a, b){ return a.k < b.k ? -1 : 1; }); });
  qs = qs.filter(function(q){ return q.stem.length >= 20 && q.opts.length >= 2; });
  return { qs:qs, pages:d.pages, expect:total, missing:vqMissing(qs, total) };
}
/* the answers usually come as a second PDF */
/* an answer key may give the answer as a letter ("C"), a lettered line ("C) Impetigo") or only as words ("Pyloric stenosis") */
function exOptByText(q, text){
  var nm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }, t = nm(text); if (t.length < 3) return '';
  var eq = q.opts.filter(function(o){ return nm(o.t) === t; }); if (eq.length === 1) return eq[0].k;
  var inc = q.opts.filter(function(o){ var x = nm(o.t); return x.length >= 4 && (t.indexOf(x) >= 0 || (t.length >= 6 && x.indexOf(t) >= 0)); }); if (inc.length === 1) return inc[0].k;
  var tw = t.split(' ').filter(function(w){ return w.length > 2; }), best = '', b1 = 0, b2 = 0;
  q.opts.forEach(function(o){ var ow = nm(o.t).split(' ').filter(function(w){ return w.length > 2; }); if (!ow.length) return; var sc = ow.filter(function(w){ return tw.indexOf(w) >= 0; }).length / ow.length; if (sc > b1){ b2 = b1; b1 = sc; best = o.k; } else if (sc > b2) b2 = sc; });
  return b1 >= 0.75 && b1 - b2 >= 0.25 ? best : '';
}
function exAnsLetter(q, ans, anst){
  var raw = String(ans || '').trim(), m = raw.match(/^\(?([A-Ta-t])\)?[.):]?$/) || raw.match(/^\(?([A-T])[.):]\s/), k = m ? m[1].toUpperCase() : '';
  if (k && q.opts.some(function(x){ return x.k === k; })) return k;
  return exOptByText(q, anst) || (raw.length > 2 ? exOptByText(q, raw.replace(/^\(?[A-T][.):]\s+/, '')) : '');
}
/* typed answer keys: lines the other passes could not use, such as "5.b" or "29) Pyloric stenosis" with no letter */
/* an answer from the student's own PDF. An explanation written for another letter goes with the letter it explained. */
function exOfficial(q, a){ if (q.ans && q.ans !== a){ delete q.why; delete q.whyo; } q.ans = a; q.ai = false; delete q.aiAlt; delete q.aiChecked; }
function exKeyLines(e, lines, start){
  var hit = 0, nm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); };
  e.qs.filter(function(q){ return !q.ans || q.ai; }).forEach(function(q){
    for (var li = (start > 0 ? start : 0); li < (lines || []).length; li++){
      var mm = String(lines[li].t || '').match(/^\s*(\d{1,3})\s*[.):\-]\s*(.+)$/); if (!mm || +mm[1] !== q.n) continue;
      var rest = mm[2].trim(), k = '', lm = rest.match(/^\(?([A-Ta-t])\)?(?:[.):]|\s|$)/);
      if (lm && (rest.length <= 2 || /^\(?[A-Ta-t]\)?[.):\s]/.test(rest)) && q.opts.some(function(x){ return x.k === lm[1].toUpperCase(); })){ var tail = nm(rest.replace(/^\(?[A-Ta-t]\)?[.):]?\s*/, '')), ot = nm((q.opts.filter(function(x){ return x.k === lm[1].toUpperCase(); })[0] || {}).t); if (!tail || rest.length <= 3 || tail.indexOf(ot) >= 0 || ot.indexOf(tail) >= 0 || /^[a-t]$/.test(lm[1])) k = lm[1].toUpperCase(); }
      if (!k){ var t = nm(rest), full = q.opts.filter(function(x){ var o = nm(x.t); return o.length >= 4 && (t === o || t.indexOf(o) === 0); }); if (full.length === 1) k = full[0].k; }
      if (k){ exOfficial(q, k); hit++; break; }
    }
  });
  return hit;
}
function applyAnswers(e, items){
  var norm = function(t){ return String(t || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim(); }, hit = 0, seq = 0, lastN = 0, gotA = {}, gotW = {}, gotT = {};   // a fresh read of the answers replaces what an older read left behind
  items.forEach(function(o){
    var a = '', q = null, st = norm(o.start).split(' ').slice(0, 6).join(' '), n = Math.round(+o.n) || 0;
    seq++;
    if (n) q = e.qs.filter(function(x){ return x.n === n; })[0] || null;
    if (q && st.length > 14 && norm(q.stem).indexOf(st) < 0){ var alts = e.qs.filter(function(x){ return norm(x.stem).indexOf(st) === 0; }); if (alts.length === 1) q = alts[0]; }   // the numbered question wins when its stem holds these words anywhere (item sets open with a shared instruction line)
    if (!q && !n && st.length > 14){ var c2 = e.qs.filter(function(x){ return norm(x.stem).indexOf(st) >= 0; }); q = c2.filter(function(x){ return !x.ans; })[0] || c2[0] || null; }
    if (!q && !n && lastN) q = e.qs.filter(function(x){ return x.n === lastN; })[0] || null;   // a page that carries on the item before it
    if (!q) return;
    lastN = q.n; a = exAnsLetter(q, o.ans, o.anst);
    if (!gotT[q.n] && (o.ex || o.opts)){ q.whyo = {}; gotT[q.n] = 1; }
    if (/^[A-T]$/.test(a) && q.opts.some(function(x){ return x.k === a; }) && (!q.ans || q.ai || !gotA[q.n])){ if (!gotA[q.n]) hit++; exOfficial(q, a); gotA[q.n] = 1; }
    if (o.ex && (!q.why || q.whyAi || !gotW[q.n] || String(o.ex).length > q.why.length + 40)){ q.why = String(o.ex).slice(0, 1200); q.whyAi = false; gotW[q.n] = 1; }
    if (o.opts && typeof o.opts === 'object'){ q.whyo = q.whyo || {}; Object.keys(o.opts).forEach(function(k){ var K = k.toUpperCase().charAt(0), t = String(o.opts[k] || '').slice(0, 400); if (t && q.opts.some(function(x){ return x.k === K; }) && (!q.whyo[K] || t.length > q.whyo[K].length)) q.whyo[K] = t; }); }
  });
  return hit;
}
/* answers the PDF did not give: the student is told, cannot close the note without reporting it, and the report is sent either way */
var exGaps = [];
function exGapNote(e, qs){
  var filled = qs.filter(function(q){ return q.ans && q.ai; }).map(function(q){ return q.n; }), open = qs.filter(function(q){ return !q.ans; }).map(function(q){ return q.n; });
  if (!filled.length && !open.length) return;
  var row = { title:e.title, filled:filled, open:open, cut:[] }; exGaps.push(row);
  try { if (typeof sendTicket === 'function') sendTicket('error', 'Exam answers not found in the answers PDF. Exam: ' + e.title + '. Worked out by the coach: ' + (filled.join(', ') || 'none') + '. Still blank: ' + (open.join(', ') || 'none') + '.', '', { code:'exam_key_gap', exam:e.title, filled:filled, open:open, auto:true }); } catch(z){}
  exGapShow();
}
/* red: something probably went wrong, check the PDF. yellow: probably right, look if it seems off */
function exFlags(e, keyed){
  e.qs.forEach(function(q){
    var cut = q.opts.length < 3 || q.opts.some(function(o, j){ return o.k !== String.fromCharCode(65 + j); });
    if (cut){ q.flag = 'r'; q.flagWhy = 'Some answer choices may be missing or out of order.'; }
    else if (q.ai){ q.flag = 'r'; q.flagWhy = 'The answer was not found in your answers PDF. Your senior resident worked it out.'; }
    else if (keyed && !q.ans){ q.flag = 'r'; q.flagWhy = 'No answer was found for this question.'; }
    else if (q.flag === 'r') { delete q.flag; delete q.flagWhy; }
  });
  var red = e.qs.filter(function(q){ return q.flag === 'r'; }).map(function(q){ return q.n; }), yel = e.qs.filter(function(q){ return q.flag === 'y'; }).map(function(q){ return q.n; });
  var sig = red.join(',') + '|' + yel.join(',') + '|' + (e.missing || []).join(',');
  if ((red.length + yel.length + (e.missing || []).length > 2 || (e.missing || []).length) && e.flagSig !== sig){ e.flagSig = sig; try { if (typeof sendTicket === 'function') sendTicket('error', 'Exam flagged. ' + e.title + '. Red: ' + (red.join(', ') || 'none') + '. Yellow: ' + (yel.join(', ') || 'none') + '. Missing questions: ' + ((e.missing || []).join(', ') || 'none') + '.', '', { code:'exam_flagged', exam:e.title, red:red, yellow:yel, missing:e.missing || [], auto:true }); } catch(z){} }
  return { red:red, yellow:yel };
}
function exFlagHTML(q){ return q.flag ? '<p class="nb-flag ' + (q.flag === 'r' ? 'r' : 'y') + '"><b>' + (q.flag === 'r' ? 'This is likely wrong. Check your PDF.' : 'This may be off. We recommend checking your PDF.') + '</b> ' + esc(q.flagWhy || '') + '</p>' : ''; }
/* a question left with too few choices, or letters that skip: its choices were probably cut off at a page break */
function exCutNote(e){
  var cut = e.qs.filter(function(q){ return q.opts.length < 3 || q.opts.some(function(o, j){ return o.k !== String.fromCharCode(65 + j); }); }).map(function(q){ return q.n; });
  if (!cut.length || cut.length > 15) return;
  exGaps.push({ title:e.title, filled:[], open:[], cut:cut });
  try { if (typeof sendTicket === 'function') sendTicket('error', 'Exam questions with choices that look cut off. Exam: ' + e.title + '. Questions: ' + cut.join(', ') + '.', '', { code:'exam_opts_cut', exam:e.title, cut:cut, auto:true }); } catch(z){}
  exGapShow();
}
/* the file itself holds fewer questions than its numbering says: tell the student plainly, and let them agree or say it is not so. Either answer is recorded. */
var exCounts = [];
function exCountText(e){ var m = e.missing || [], n = e.qs.length; return 'This file contains ' + n + ' question' + (n === 1 ? '' : 's') + '. Question' + (m.length === 1 ? ' ' : 's ') + m.join(', ') + (m.length === 1 ? ' was' : ' were') + ' not found in it.'; }
function exCountNote(e){
  if (!e || !(e.missing || []).length || e.cntAck || exCounts.indexOf(e.id) >= 0) return;
  exCounts.push(e.id); exCountShow();
}
function exCountAns(id, ok, note){
  var e = exams.filter(function(x){ return x.id === id; })[0];
  exCounts = exCounts.filter(function(x){ return x !== id; });
  if (e){
    e.cntAck = ok ? 'ok' : 'no'; saveExams();
    try { if (typeof sendTicket === 'function') sendTicket('error', (ok ? 'Student confirmed the file is short. ' : 'Student says the question count is not right. ') + e.title + '. Read ' + e.qs.length + ' of ' + (e.expect || '?') + '. Not found: ' + (e.missing || []).join(', ') + '.' + (note ? ' Student wrote: ' + String(note).slice(0, 400) : ''), '', { code: ok ? 'exam_count_ok' : 'exam_count_wrong', exam:e.title, read:e.qs.length, expect:e.expect || 0, missing:e.missing || [] }); } catch(z){}
  }
  exCountShow(); try { renderStage(); } catch(z){}
}
function exCountShow(){
  var el = document.getElementById('exCnt');
  exCounts = exCounts.filter(function(id){ return exams.some(function(x){ return x.id === id && (x.missing || []).length && !x.cntAck; }); });
  if (!exCounts.length){ if (el) el.remove(); return; }
  var e = exams.filter(function(x){ return x.id === exCounts[0]; })[0];
  if (!el){ el = document.createElement('div'); el.id = 'exCnt'; el.className = 'modal exgap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  el.innerHTML = '<div class="sheet"><h2>A quick note about ' + esc(e.title) + '</h2><p>' + esc(exCountText(e)) + ' Please check your PDF, then confirm or report it before you start.</p>'
    + '<p class="excnt-more" id="exCntMore" hidden><label for="exCntTxt">What does your file show? (optional)</label><textarea id="exCntTxt" rows="2" maxlength="400"></textarea></p>'
    + '<div class="row"><button type="button" class="btn" id="exCntYes">Yes, that matches my file</button><button type="button" class="btn ghost" id="exCntNo">No, report it</button></div></div>';
  document.getElementById('exCntYes').onclick = function(){ exCountAns(e.id, true); };
  document.getElementById('exCntNo').onclick = function(){ var m = document.getElementById('exCntMore'); if (m.hidden){ m.hidden = false; this.textContent = 'Send report'; document.getElementById('exCntTxt').focus(); return; } exCountAns(e.id, false, document.getElementById('exCntTxt').value); };
}
function exGapShow(){
  var el = document.getElementById('exGap'); if (!exGaps.length){ if (el) el.remove(); return; }
  if (!el){ el = document.createElement('div'); el.id = 'exGap'; el.className = 'modal exgap'; el.setAttribute('role', 'alertdialog'); el.setAttribute('aria-modal', 'true'); document.body.appendChild(el); }
  var n = 0, c = 0; exGaps.forEach(function(g){ n += g.filled.length + g.open.length; c += (g.cut || []).length; });
  el.innerHTML = '<div class="sheet"><h2>Check ' + (n + c === 1 ? 'this question' : 'these questions') + ' against your PDF</h2>'
    + (n ? '<p>' + (n === 1 ? 'One answer was' : n + ' answers were') + ' not found in the answers PDF. Your senior resident worked ' + (n === 1 ? 'it' : 'them') + ' out and marked ' + (n === 1 ? 'it' : 'them') + ' in review. The PDF may be missing a page, or the page may have been misread.</p>' : '')
    + (c ? '<p>' + (c === 1 ? 'One question looks' : c + ' questions look') + ' like some answer choices were cut off at a page break.</p>' : '') + '<ul>'
    + exGaps.map(function(g){ var cu = g.cut || [], parts = []; if (g.filled.length) parts.push('Answer worked out: ' + g.filled.join(', ')); if (g.open.length) parts.push('Still blank: ' + g.open.join(', ')); if (cu.length) parts.push('Choices may be cut off: ' + cu.join(', ')); return '<li><b>' + esc(g.title) + '</b>. ' + parts.join('. ') + '</li>'; }).join('')
    + '</ul><div class="row"><button type="button" class="btn" id="exGapOk">Report and close</button></div></div>';
  document.getElementById('exGapOk').onclick = function(){ var rows = exGaps.slice(); exGaps = []; exGapShow(); try { if (typeof sendTicket === 'function') sendTicket('error', 'Student closed the missing-answers note. ' + rows.map(function(g){ return g.title + ' (' + g.filled.concat(g.open, g.cut || []).join(', ') + ')'; }).join('. '), '', { code:'exam_key_gap_ack' }); } catch(z){} };
}
async function answersFromPdf(e, file, quiet){
  if (!file || EX.busy) return;
  window.SR_EXAM_KEY = e.srKey || exKeyOf(exStem(e.title));
  EX.busy = 'ans'; EX.msg = 'Opening the answers'; renderStage();
  try {
    var buf = await file.arrayBuffer(), d = await pdfLines(buf.slice(0)), pics = await pdfIsPictures(buf.slice(0)), k = pics ? { key:{} } : parseKey(d.lines, e.qs.length), km = pics ? {} : keyFor(k, e.qs), hit = 0;
    if (Object.keys(km).length){ e.qs.forEach(function(q){ var a = km[q.n]; if (a && q.opts.some(function(x){ return x.k === a; })){ exOfficial(q, a); hit++; } }); 
      if ((k.parts || []).length < 2) hit += exKeyLines(e, d.lines, k.start);
    }
    else {
      var keepA = buf.slice(0), v = await visionRead(buf, READ_A, 'Reading the answers'); hit = applyAnswers(e, v.items);
      /* double check: re-read the answer pages around any question still without an answer */
      for (var rd = 0; rd < 2; rd++){
        var gaps = e.qs.filter(function(q){ return !q.ans; }).map(function(q){ return q.n; }); if (!gaps.length || gaps.length > 30 || v.limited) break;
        var seen = v.items.filter(function(o){ return +o.n && o.page; }).map(function(o){ return { n:Math.round(+o.n), page:o.page }; });
        var pg = vqPages(seen, gaps, v.pages); if (!pg.length) break;
        var r2 = await visionRead(keepA.slice(0), READ_A, 'Double-checking ' + gaps.length + ' missing answer' + (gaps.length === 1 ? '' : 's'), pg);
        hit += applyAnswers(e, r2.items.filter(function(o){ return gaps.indexOf(Math.round(+o.n)) >= 0; })); v.items = v.items.concat(r2.items);
      }
    }
    if (hit && (k.parts || []).length < 2 && e.qs.some(function(q){ return !q.ans || q.ai; })) hit += exKeyLines(e, d.lines, 0);
    if (hit){
      var blank = e.qs.filter(function(q){ return !q.ans; });
      if (blank.length && blank.length <= 12){ EX.msg = 'Working out ' + blank.length + ' answer' + (blank.length === 1 ? '' : 's') + ' the PDF does not give'; var em = document.getElementById('exMsg'); if (em) em.textContent = EX.msg; try { await aiKey(e, blank, true); } catch(z){} exGapNote(e, blank); }
      e.key = 'pdf'; exFlags(e, true); e.attempts.forEach(function(a){ a.score = exScore(e, a); }); saveExams(); EX.msg = ''; EXBG[e.id] = 0; setTimeout(function(){ exBgExplain(e); }, 500);
    }
    else EX.msg = 'No answers could be read from that PDF.';
  } catch(err){ EX.msg = fullCopy(err) ? fullCopy(err) : err && err.code === 'rate_limited' ? 'Your senior resident went home for the night. Add the answers again tomorrow.' : err && /^(exam_cap|one_exam|pro_only|signup_required|session_expired)$/.test(err.code) ? errCopy(err) : 'That file could not be read as a PDF.'; }
  EX.busy = ''; renderStage();
}
/* several PDFs at once: questions and answers are paired by name and read one after another */
function exClean(name){
  var t = String(name || '').replace(/\.pdf$/i, '').replace(/[(\[{](?:\s*(?:\d{1,2}|copy|final|new|scan|with|and|questions?|answers?|key|answer key|explanations?|solutions?)\s*)+[)\]}]/gi, ' ').replace(/[_]+/g, ' ').replace(/[\u2013\u2014]/g, '-').replace(/\s*&\s*/g, ' and ');
  for (var i = 0; i < 3; i++) t = t.replace(/[\s-]*\b(v|ver|version)\s*\d+\s*$/i, '').replace(/[\s-]*\b(copy|final|new|wide|scan|alt scan)\s*$/i, '').replace(/[\s-]*\b(questions?|question booklet|answers?(\s+and\s+explanations?)?|answer key|key|explanations?|solutions?)\s*$/i, '').replace(/[\s-]+(with|and|\+)\s*$/i, '');
  return t.replace(/\s+/g, ' ').replace(/[\s-]+$/, '').trim();
}
/* what the student sees: a file called only "questions-with-key" keeps its own name instead of ending up blank */
function exTitle(name){ var t = exClean(name); if (/[a-z0-9]/i.test(t)) return t; t = String(name || '').replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim(); return t ? t.charAt(0).toUpperCase() + t.slice(1) : 'Practice exam'; }
function exStem(name){ return exClean(name).toLowerCase().split(' ').map(function(w){ return w.length > 3 ? w.replace(/s$/, '') : w; }).join(' '); }
/* "Form 3 answers" is an answer sheet. "Form 3 questions and answers" and "Form 3 with key" hold the questions too */
function exIsAns(name){ name = name.replace(/\.pdf$/i, '').replace(/_/g, ' '); if (/questions?[\s\-(\[]*(answers?|answer key|answer sheet|key|explanations?|solutions?)[\s)\]]*$/i.test(name)) return true;   // "Cardio questions answers"
  return /(answer|explanation|solution|\bkey\b)/i.test(name) && !/question/i.test(name) && !/\b(with|w)\b[\s\/]*(the\s+)?(answer|explanation|solution|key)/i.test(name); }
/* the name says answers, but the text may still hold the whole exam. Text only, so this costs nothing */
async function exHasQs(file){ try { return parseQuestions((await pdfLines(await file.arrayBuffer())).lines).length >= 3; } catch(e){ return false; } }
/* two exams are the same one when most of their questions match, never because of the file name alone */
function exSame(a, b){ var n = a.qs.filter(function(q){ return b.qs.some(function(x){ return vqSame(x.stem, q.stem); }); }).length; return n >= Math.min(a.qs.length, b.qs.length) * 0.5; }
function exRaw(name){ return String(name || '').replace(/\.pdf$/i, '').replace(/_+/g, ' ').trim().slice(0, 70); }
EX.queue = null;
/* leaving or refreshing the page while exams are being read would lose the queue: the browser asks first */
window.addEventListener('beforeunload', function(e){
  var going = EX.busy || (EX.queue && EX.queue.some(function(q){ return /^(Waiting|Reading)/.test(String(q.st || '')); }));
  if (going){ e.preventDefault(); e.returnValue = 'Your exams are still being read. Leave anyway?'; return e.returnValue; }
});
async function exQueue(files){
  var got = (files || []).length;
  files = Array.prototype.filter.call(files || [], function(f){ return /\.pdf$/i.test(f.name) || f.type === 'application/pdf'; });
  if (got && !files.length){ EX.msg = 'Exam Builder reads PDFs. For a screenshot of one question, use Stem Coach.'; renderStage(); return; }
  if (!files.length || EX.sorting || (EX.busy && !EX.queue)) return;
  if (!SR.user){
    if (guestExamOut()){ exSignupModal('That was your free exam', exMoreText()); return; }
    var stem0 = exStem(files[0].name); files = files.length === 2 && exIsAns(files[0].name) !== exIsAns(files[1].name) ? files : files.filter(function(f){ return exStem(f.name) === stem0; }).slice(0, 2);   // one exam: its questions PDF and its answers PDF
    if (EX.queue) return;
  }
  if (exOne()){   // one exam: its questions PDF and its answers PDF, never a batch
    if (EX.queue) return;
    var stem1 = exStem(files[0].name); files = files.length === 2 && exIsAns(files[0].name) !== exIsAns(files[1].name) ? files : files.filter(function(f){ return exStem(f.name) === stem1; }).slice(0, 2);
  }
  var by = {}, order = [];
  /* one questions PDF and one answers PDF picked together belong together, whatever they are called */
  var qa = files.length === 2 && exIsAns(files[0].name) !== exIsAns(files[1].name) ? files[exIsAns(files[0].name) ? 1 : 0] : null, qa2 = qa && files[qa === files[0] ? 1 : 0];
  EX.sorting = true;
  if (qa && (exams.some(function(x){ return !x.inc && exStem(x.title) === exStem(qa2.name); }) || await exHasQs(qa2))) qa = null;
  EX.sorting = false;
  files.forEach(function(f){ var k = exStem((qa || f).name); if (!by[k]){ by[k] = { stem:k, name:'', q:null, a:null, st:'Waiting' }; order.push(k); } if (exIsAns(f.name)) by[k].a = f; else { if (by[k].q){ k = k + '|' + order.length; by[k] = { stem:exStem(f.name), name:exRaw(f.name), q:f, a:null, st:'Waiting' }; order.push(k); return; } by[k].q = f; by[k].name = exClean(f.name); } });
  var items = order.map(function(k){ var it = by[k]; if (!/[a-z0-9]/i.test(it.name)) it.name = exTitle(it.q ? it.q.name : it.a ? it.a.name : k); return it; });
  items.sort(function(x, y){ return x.name.localeCompare(y.name, undefined, { numeric:true }); });
  /* more files dropped while a batch is being read join the end of the same list */
  if (EX.queue){
    items.forEach(function(it){
      var have = EX.queue.filter(function(x, k){ return x.stem === it.stem && k > EX.qi; })[0];
      if (have){ if (it.q && !have.q){ have.q = it.q; have.name = it.name; } if (it.a && !have.a) have.a = it.a; }
      else EX.queue.push(it);
    });
    renderStage(); return;
  }
  items = (EX.done || []).concat(items); var first = (EX.done || []).length; EX.done = null;
  EX.queue = items; EX.screen = 'home'; EX.msg = ''; renderStage();
  for (var i = first; i < items.length; i++){
    var it = items[i], e = null; EX.qi = i;
    if (it.a && !it.q && !exams.some(function(x){ return exStem(x.title) === it.stem; }) && await exHasQs(it.a)){ it.q = it.a; it.a = null; }
    if (it.q){
      var old = exams.filter(function(x){ return !x.inc && exStem(x.title) === it.stem; })[0] || null;
      it.st = 'Reading the questions'; renderStage(); e = await examFromPdf(it.q, true); if (!e){ it.st = EX.msg || 'Could not be read'; EX.msg = ''; continue; }
      if (old && old !== e && (!exSame(old, e) || e.qs.length < old.qs.length * 0.8)){ e.title = exRaw(it.q.name) === old.title ? old.title + ' 2' : exRaw(it.q.name); it.name = e.title; it.stem = exStem(e.title); saveExams(); }   // a different exam that happens to share the name, or a shorter read of it: keep both
      else if (old && old !== e){
        e.title = old.title; e.attempts = old.attempts || []; e.key = e.key || old.key;
        ['toInc','got','pg'].forEach(function(k){ if (old[k]) e[k] = old[k]; });
        if (old.paused){ e.paused = old.paused; if (e.paused.limit && e.qs.length > old.qs.length) e.paused.limit += (e.qs.length - old.qs.length) * 90; }   // a sitting left halfway goes on, with time for the added questions
        if (e.qs.length > old.qs.length) e.attempts.forEach(function(a){ if (!a.only) a.only = old.qs.map(function(q){ return q.n; }); });   // questions added later were never in those sittings
        e.qs.forEach(function(q){ var o2 = old.qs.filter(function(x){ return x.n === q.n && vqSame(x.stem, q.stem); })[0] || old.qs.filter(function(x){ return vqSameQ(x, q.stem, q.opts); })[0]; if (o2){ if (!q.ans && o2.ans){ q.ans = o2.ans; q.ai = o2.ai; } if (!q.why && o2.why){ q.why = o2.why; q.whyAi = o2.whyAi; } if (!q.whyo && o2.whyo) q.whyo = o2.whyo; } });
        exams = exams.filter(function(x){ return x !== old; }); try { idbDel && idbDel(old.id); } catch(z){}
        saveExams();
      }
    }
    else { e = exams.find(function(x){ return exStem(x.title) === it.stem; }) || null; if (!e){ it.st = 'No questions PDF with this name'; continue; } }
    it.n = e.qs.length; it.exp = e.expect || 0; if ((e.missing || []).length) it.err = 'File contains ' + e.qs.length + ' questions. Not found: ' + e.missing.join(', ');
    if (it.a){ it.st = 'Reading the answers'; renderStage(); EX.msg = ''; await answersFromPdf(e, it.a, true); it.keyed = e.qs.filter(function(q){ return q.ans; }).length; if (EX.msg){ it.err = (it.err ? it.err + '. ' : '') + EX.msg; EX.msg = ''; } else if (it.keyed < it.n) it.err = (it.err ? it.err + '. ' : '') + (it.n - it.keyed) + ' without an answer'; }
    it.st = 'Done'; renderStage();
  }
  EX.qi = -1; EX.done = items; EX.queue = null; renderStage();
  if (!SR.user && items.some(function(it){ return it.st === 'Done'; })){ guestBump('ex'); try { srPopup('Guest used the free exam'); } catch (z) {} setTimeout(function(){ exSignupModal('Your exam is ready', 'You are not signed in, so your progress will not be saved after this attempt. Sign up now to save your exam and your results for later.'); }, 400); }
  /* questions came in without answers: ask for the answers PDF straight away, not only when the exam is opened */
  var noKey = items.map(function(it0){ return exams.find(function(x){ return exStem(x.title) === it0.stem; }); }).filter(function(x){ return x && !x.inc && !x.qs.some(function(q){ return q.ans; }); });
  if (noKey.length){ EX.id = noKey[0].id; noKey.forEach(function(x){ x.noKeyAsked = true; }); saveExams(); setTimeout(function(){ exNoKeyList(noKey); }, 300); }
}
function exNoKeyList(list){
  if (document.getElementById('exCnt') || document.getElementById('exGap')){ setTimeout(function(){ exNoKeyList(list); }, 400); return; }   // one window at a time
  EX.noKeys = list.map(function(x){ return x.id; });   // every exam named here gets its key
  try { srPopup('Answers PDF reminder after upload'); srTrack('nokey', 'Reminded to add the answers PDF', { n:list.length }); } catch (z) {}
  nbModal('<h3>Add the answers PDF' + (list.length > 1 ? 's' : '') + '</h3><p>' + (list.length > 1 ? 'These have the questions but no answers: <b>' + list.map(function(x){ return esc(x.title); }).join('</b>, <b>') + '</b>.' : '<b>' + esc(list[0].title) + '</b> has the questions but no answers.') + ' Add the answers PDF so every question gets graded and explained. Drop it in with the same name and it matches up on its own.</p>'
    + '<div class="row"><button type="button" class="btn" data-nbm="addansdrop">Add the answers PDF' + (list.length > 1 ? 's' : '') + '</button><button type="button" class="btn ghost" data-nbm="aikey">My senior writes the key</button></div>'
    + '<div class="row"><button type="button" class="btn ghost sm" data-nbm="close">Not now</button></div>');
}
function exQueueHTML(){
  var list = EX.queue || EX.done; if (!list) return '';
  return '<div class="exq">' + list.map(function(it, i){
    var live = EX.queue && i === EX.qi, info = it.st === 'Done' ? ((it.exp && it.exp !== it.n ? it.n + ' of ' + it.exp : it.n) + ' questions' + (it.a ? ', ' + (it.keyed || 0) + ' answers' : '') + (it.err ? '. ' + it.err : '')) : (live ? (EX.msg || it.st) : it.st);
    return '<div class="exqi' + (it.st === 'Done' ? (it.err ? ' bad' : ' ok') : live ? ' live' : '') + '"><b>' + esc(it.name) + '</b><span' + (live ? ' id="exMsg"' : '') + '>' + esc(info) + '</span></div>';
  }).join('') + '</div>' + (EX.queue ? '' : '<p class="muted sm"><button type="button" class="lnk" data-ex="qclear">Hide this list</button></p>');
}
async function exRefill(e){
  if (EX.busy || !e || !(e.missing || []).length) return;
  EX.busy = 'read'; EX.msg = 'Opening the PDF'; renderStage();
  try {
    var buf = await idbGet(e.id); if (!buf) throw { code:'nofile' };
    var miss = e.missing.slice(), pg = vqPages(e.qs, miss, e.pages || 999);
    var r = await visionRead(buf.slice(0), READ_Q, 'Double-checking ' + miss.length + ' missing question' + (miss.length === 1 ? '' : 's'), pg);
    vqNums(r.items); var add = vqFrom(r.items.filter(function(o){ return !o.cont && miss.indexOf(Math.round(+o.n)) >= 0; }), []).filter(function(q){ return q.stem.length >= 20 && q.opts.length >= 2; });
    add.forEach(function(q){ q.opts.sort(function(a, b){ return a.k < b.k ? -1 : 1; }); if (!e.qs.some(function(x){ return x.n === q.n; })) e.qs.push(q); });
    e.qs.sort(function(x, y){ return x.n - y.n; }); e.missing = vqMissing(e.qs, e.expect || 0);
    try { await exLimit(60000, cropFigs(buf.slice(0), add)); } catch(x){}
    if (!e.missing.length) delete e.cntAck; saveExams(); EX.msg = e.missing.length ? 'Still not found: ' + e.missing.join(', ') + '. The file may not contain ' + (e.missing.length === 1 ? 'it' : 'them') + '.' : '';
  } catch(err){ EX.msg = err && err.code === 'nofile' ? 'The PDF is not saved on this device. Add it again from the computer you used.' : 'That did not work. Try again in a minute.'; }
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
        var lib = await pdfjs(), doc = await lib.getDocument({ isEvalSupported:false, data:buf.slice(0) }).promise, page = await doc.getPage(+parts[1]), vp = page.getViewport({ scale:1.8 });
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
async function cropFigs(buf, qs){
  var need = qs.filter(function(q){ return q.fig && !q.img; }); if (!need.length) return;
  var lib = await pdfjs(), doc = await lib.getDocument({ isEvalSupported:false, data:buf.slice(0) }).promise, pages = {};
  for (var i = 0; i < need.length; i++){
    var q = need[i], pn = q.figp || q.page;
    try {
      if (!pages[pn]){ var page = await doc.getPage(pn), vp = page.getViewport({ scale:2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await page.render({ canvasContext:c.getContext('2d'), viewport:vp, intent:'print' }).promise; pages[pn] = c; }
      var cv = pages[pn], b = q.fig, x0 = Math.max(0, b[0]), y0 = Math.max(0, b[1]), x1 = Math.min(1, b[2]), y1 = Math.min(1, b[3]);
      try {   // pull each edge in to where the picture starts, so no blank margin is kept
        var px0 = Math.round(x0 * cv.width), py0 = Math.round(y0 * cv.height), pw = Math.round((x1 - x0) * cv.width), ph = Math.round((y1 - y0) * cv.height), dd = cv.getContext('2d').getImageData(px0, py0, pw, ph).data;
        var rowInk = function(y){ for (var x = 0; x < pw; x += 2){ var i = (y * pw + x) * 4; if (dd[i] < 225 || dd[i+1] < 225 || dd[i+2] < 225) return true; } return false; };
        var colInk = function(x){ for (var y = 0; y < ph; y += 2){ var i = (y * pw + x) * 4; if (dd[i] < 225 || dd[i+1] < 225 || dd[i+2] < 225) return true; } return false; };
        var t = 0, bt = ph - 1, l = 0, r = pw - 1;
        while (t < bt && !rowInk(t)) t++; while (bt > t && !rowInk(bt)) bt--; while (l < r && !colInk(l)) l++; while (r > l && !colInk(r)) r--;
        if (bt - t > ph * 0.4 && r - l > pw * 0.4){ x0 = (px0 + l) / cv.width; x1 = (px0 + r + 1) / cv.width; y0 = (py0 + t) / cv.height; y1 = (py0 + bt + 1) / cv.height; }
      } catch(e2){}
      if (!(x1 - x0 > 0.05 && y1 - y0 > 0.04)) continue;
      var w = Math.round((x1 - x0) * cv.width), h = Math.round((y1 - y0) * cv.height), k = Math.min(1, 1000 / w), o = document.createElement('canvas'); o.width = Math.round(w * k); o.height = Math.round(h * k);
      o.getContext('2d').drawImage(cv, x0 * cv.width, y0 * cv.height, w, h, 0, 0, o.width, o.height);
      q.img = o.toDataURL('image/jpeg', 0.82);
    } catch(e){}
  }
}
function figHTML(e, q){ if (q.img) return '<img class="exfig" alt="Figure for this question" src="' + q.img + '">'; if (!q.fig) return ''; var id = q.src ? q.src.id : e.id; return '<img class="exfig" hidden alt="Figure for this question" data-ex="page" data-fig="' + id + '|' + (q.figp || q.page) + '|' + q.fig.join(',') + '">'; }
async function examFromPdf(file, quiet){
  if (!file || EX.busy) return null;
  if (exams.filter(function(x){ return !x.inc; }).length >= 60){ EX.msg = 'Your list is full at 60 exams. Remove one to add another.'; renderStage(); return null; }
  window.SR_EXAM_KEY = exKeyOf(exStem(file.name));
  var made = null;
  EX.busy = 'read'; EX.msg = 'Opening the PDF'; renderStage();
  try {
    var buf = await file.arrayBuffer(), keep = buf.slice(0);
    var d = await pdfLines(buf, function(p, n){ if (p % 5 === 0 || p === n){ EX.msg = 'Reading page ' + p + ' of ' + n; var el = document.getElementById('exMsg'); if (el) el.textContent = EX.msg; } });
    var chars = d.lines.reduce(function(a, l){ return a + l.t.length; }, 0), pics = await pdfIsPictures(keep.slice(0)), scan = pics || chars < d.pages * 250, viaScan = false, capped = exUsed() >= EX_CAP && !exOwner;
    var qs = scan ? [] : parseQuestions(d.lines);
    if (qs.length < 3 && !scan) qs = await aiParse(d.lines);
    if (qs.length < 3 && !capped){
      var v = await visionParse(keep.slice(0)); if (v.qs.length > qs.length){ qs = v.qs; viaScan = true; var vExp = v.expect, vMiss = v.missing; }
    }
    if (qs.length < 3 && chars >= d.pages * 250){ var tq = parseQuestions(d.lines); if (tq.length < 3) tq = await aiParse(d.lines); if (tq.length > qs.length){ qs = tq; viaScan = false; } }
    if (qs.length < 1 && capped){ EX.busy = ''; EX.msg = 'This account has converted its ' + EX_CAP + ' scanned exams. Text PDFs still work.'; renderStage(); return null; }
    if (qs.length < 1){ EX.busy = ''; EX.msg = scan ? 'The scanned pages could not be read just now. Try this PDF again in a minute.' : 'No multiple-choice questions were found in this PDF.'; renderStage(); return; }
    if (viaScan){ exBump(); EX.msg = 'Saving the figures'; try { await exLimit(240000, cropFigs(keep, qs)); } catch(e){} }
    var locked = 0, cap = (window.CFG && CFG.TRIAL_EXAM_QS) || 10;
    if (plan.trial && qs.length > cap){ locked = qs.length - cap; qs = qs.slice(0, cap); vMiss = []; }   // a trial shows how it works without converting the whole PDF
    var e = { id:'x' + Date.now().toString(36), srKey:window.SR_EXAM_KEY, locked:locked, title:exTitle(file.name).slice(0, 70), ts:Date.now(), pages:d.pages, qs:qs, expect:(typeof vExp !== 'undefined' && vExp) || qs.length + (qs.missing || []).length, missing:(typeof vMiss !== 'undefined' && vMiss) || qs.missing || [], key:qs.some(function(q){ return q.ans; }) ? 'pdf' : '', attempts:[] };
    if (d.cut) e.cut = PDF_PAGES;
    exTasteSet(e.srKey);
    exams.unshift(e); saveExams(); setTimeout(function(){ exBgExplain(e); }, 3000);
    idbPut(e.id, keep); made = e;
    if (viaScan) exCutNote(e);
    exCountNote(e);
    exFlags(e, false); saveExams();
    if (!quiet){ EX.id = e.id; EX.screen = 'start'; } EX.busy = ''; EX.msg = '';
  } catch(err){ EX.busy = ''; EX.msg = fullCopy(err) ? fullCopy(err) : err && err.code === 'rate_limited' ? 'Your senior resident went home for the night. Try this PDF again tomorrow.' : err && /^(exam_cap|one_exam|pro_only|signup_required|session_expired)$/.test(err.code) ? errCopy(err) : 'That file could not be read as a PDF.'; }
  renderStage(); return made;
}
async function aiKey(e, only, quiet){
  if (EX.busy && !quiet) return;
  if (!quiet){ EX.busy = 'key'; renderStage(); }
  var todo = (only || e.qs).filter(function(q){ return !q.ans || !q.why || !woHas(q); });
  var parts = []; for (var i = 0; i < todo.length; i += 8) parts.push(todo.slice(i, i + 8));
  await lanes(parts, 4, async function(part){
    var more = true;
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
      await aiKeyCheck(part.filter(function(q){ return q.ai && !q.aiChecked; }));
    } catch(err){ if (err && err.code === 'rate_limited') more = false; }
    saveExams(); if (quiet && view === 'exam' && EX.screen === 'results' && !document.querySelector('.exstem mark')) renderStage();
    return more;
  });
  if (!e.key && e.qs.some(function(q){ return q.ai; })) e.key = 'ai';
  if (e.qs.some(function(q){ return q.ai; })) e.attempts.forEach(function(a){ a.score = exScore(e, a); });   // written after the key existed only on paper
  saveExams(); if (!quiet) EX.busy = ''; EX.writing = false; if (view === 'exam') renderStage();
}
/* answers the senior wrote (no answer sheet): Sonnet answers each one again on its own, without seeing the first answer.
   If the two agree the answer stands. If not, a third look weighs both and decides, and its explanation replaces the first. */
async function aiKeyCheck(list){
  if (!list.length) return;
  var qtext = function(q){ return q.n + '. ' + q.stem + '\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n'); };
  var r1 = await sample('Answer each multiple-choice question below. Think it through carefully, then output only one JSON object mapping the question number to the single best answer letter, like {"3":"C"}. No other text.\n\n' + list.map(qtext).join('\n\n'), { modelTier:'default', feat:'exam_explain' });
  var m1 = r1.text.match(/\{[\s\S]*\}/), o1 = m1 ? JSON.parse(m1[0]) : {};
  var split = [];
  list.forEach(function(q){ var a2 = String(o1[q.n] || '').toUpperCase().charAt(0); if (a2 === q.ans){ q.aiChecked = 'agree'; } else if (q.opts.some(function(x){ return x.k === a2; })){ q.aiAlt = a2; split.push(q); } });
  if (!split.length) return;
  var r2 = await sample('Two careful readers disagreed on each question below. Weigh both answers against the stem, then decide the single best answer. Output only one JSON object mapping the question number to {"a":"B","why":"2 or 3 plain sentences naming the concept and the deciding clue"}. No other text.\n\n'
    + split.map(function(q){ return qtext(q) + '\nProposed: ' + q.ans + ' or ' + q.aiAlt; }).join('\n\n'), { modelTier:'default', feat:'exam_explain' });
  var m2 = r2.text.match(/\{[\s\S]*\}/), o2 = m2 ? JSON.parse(m2[0]) : {};
  split.forEach(function(q){ var v = o2[q.n] || {}, a = String(v.a || '').toUpperCase().charAt(0);
    if (q.opts.some(function(x){ return x.k === a; })){ if (a !== q.ans){ q.ans = a; q.whyo = {}; } if (v.why) q.why = String(v.why).slice(0, 900); }
    q.aiChecked = 'reviewed'; delete q.aiAlt; });
}
function whyHTML(q, picked){
  if (!q.why && !(q.whyo && Object.keys(q.whyo).length)) return EX.writing ? '<div class="fb note"><b>Explanation</b>Writing the explanation for this one.</div>' : '';
  var h = '<div class="exwhy">' + (q.why ? '<b>Why ' + esc(q.ans) + ' is right</b><p>' + esc(q.why) + '</p>' : '');
  var rows = q.opts.filter(function(o){ return o.k !== q.ans && q.whyo && q.whyo[o.k]; });
  var pend = q.ans && !woHas(q) && EXWO[(exGet() || {}).id + ':' + q.n] === 1;
  if (rows.length || pend) h += '<b>Why the others are wrong</b>' + (pend ? '<p class="muted sm">Writing the rest of the choices.</p>' : '') + (rows.length ? '<ul>' + rows.map(function(o){ return '<li' + (o.k === picked ? ' class="mine"' : '') + '><kbd>' + o.k + '</kbd><span><em>' + esc(o.t.split('\n')[0].slice(0, 70)) + '</em>' + esc(q.whyo[o.k]) + '</span></li>'; }).join('') + '</ul>' : '');
  return h + '</div>';
}

/* ---------- the original pages, kept on this device ---------- */
function idb(){ return new Promise(function(res, rej){ try { var r = indexedDB.open('sr_pdfs', 1); r.onupgradeneeded = function(){ r.result.createObjectStore('f'); }; r.onsuccess = function(){ res(r.result); }; r.onerror = rej; } catch(e){ rej(e); } }); }
function idbPut(k, v){ idb().then(function(db){ db.transaction('f', 'readwrite').objectStore('f').put(v, k); }, function(){}); }
function idbGet(k){ return idb().then(function(db){ return new Promise(function(res){ var r = db.transaction('f').objectStore('f').get(k); r.onsuccess = function(){ res(r.result || null); }; r.onerror = function(){ res(null); }; }); }, function(){ return null; }); }
function idbDel(k){ idb().then(function(db){ db.transaction('f', 'readwrite').objectStore('f').delete(k); }, function(){}); }
async function showPage(e, p){
  var buf = await idbGet(e.id);
  if (!buf || !p){ exToast(!buf ? 'The original PDF is kept only on the device and browser you uploaded it from. Add it again here to see its pages.' : 'No page number was saved for this question.'); return; }
  var lib = await pdfjs(), doc = await lib.getDocument({ isEvalSupported:false, data:buf.slice(0) }).promise, page = await doc.getPage(p), vp = page.getViewport({ scale:1.6 });
  var c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
  await page.render({ canvasContext:c.getContext('2d'), viewport:vp }).promise;
  document.getElementById('zoomImg').src = c.toDataURL('image/jpeg', 0.85); document.getElementById('zoom').hidden = false;
}

/* ---------- sitting it ---------- */
/* only: the questions a sitting had, when more were added to the exam afterwards */
function exIn(a, q){ return !a.only || a.only.indexOf(q.n) >= 0; }
function exScore(e, a){ var keyed = e.qs.filter(function(q){ return q.ans && exIn(a, q); }), ok = keyed.filter(function(q){ return a.answers[q.n] === q.ans; }).length; return { keyed:keyed.length, ok:ok, pct:keyed.length ? Math.round(100 * ok / keyed.length) : null }; }
function exMissed(e, a){ return e.qs.filter(function(q){ return q.ans && exIn(a, q) && a.answers[q.n] !== q.ans; }); }
function exNextRetry(e, a, from){ var m = exMissed(e, a).filter(function(q){ return !a.second[q.n]; }); if (!m.length) return -1; var later = m.filter(function(q){ return e.qs.indexOf(q) > from; })[0] || m[0]; return e.qs.indexOf(later); }
function exClock(s){ s = Math.max(0, Math.round(s)); var m = Math.floor(s / 60), h = Math.floor(m / 60); return (h ? h + ':' + ('0' + (m % 60)).slice(-2) : m) + ':' + ('0' + (s % 60)).slice(-2); }
function exStart(resume){
  var e = exGet(); if (!e) return;
  if (!resume && !e.inc && (e.missing || []).length && !e.cntAck){ if (exCounts.indexOf(e.id) < 0) exCounts.push(e.id); exCountShow(); return; }
  var md = e.inc ? 'inc' : EX.mode;
  if (resume && e.paused){ EX.run = e.paused; EX.run.start = Date.now() - (EX.run.used || 0) * 1000; EX.mode = EX.run.mode; }
  else EX.run = { i:0, answers:{}, flags:{}, cross:{}, shown:{}, first:{}, second:{}, hl:{}, dead:{}, tries:{}, sc:false, run:Date.now(), start:Date.now(), limit:md === 'timed' ? e.qs.length * 90 : 0, mode:md };
  if (!resume) delete e.paused;
  saveExams();   // a resumed sitting stays saved until it is finished
  EX.rvs = false; EX.only = ''; EX.calc = false; EX.help = false; TXC = { show:'0', acc:null, op:'', fresh:true };
  EX.screen = 'run'; renderStage();
}
/* the sitting is saved as it goes, so a closed tab or another device can pick it up */
function exSnap(){ var e = exGet(), r = EX.run; if (!e || !r) return; var s = JSON.parse(JSON.stringify(r)); s.used = Math.round((Date.now() - r.start) / 1000); s.at = Date.now(); e.paused = s; saveExams(); }
/* every change is saved a moment later, and once more as the page goes away, so a refresh loses nothing */
var exSnapT = 0;
function exSnapSoon(){ clearTimeout(exSnapT); exSnapT = setTimeout(function(){ if (EX.screen === 'run') exSnap(); }, 600); }
window.addEventListener('pagehide', function(){ if (EX.run && EX.screen === 'run') exSnap(); });
function exPause(){ exSnap(); EX.run = null; EX.screen = 'start'; renderStage(); }
function exFinish(){
  var e = exGet(), r = EX.run; if (!e || !r) return;
  var ans = {}, k; for (k in r.answers) ans[k] = r.answers[k]; for (k in r.first) ans[k] = r.first[k];
  if (r.mode === 'inc') e.qs.forEach(function(q){ var d = (r.dead[q.n] || [])[0]; if (d) ans[q.n] = d; else if (r.shown[q.n]) ans[q.n] = q.ans; });
  var a = { ts:Date.now(), run:r.run, secs:Math.round((Date.now() - r.start) / 1000), answers:ans, flags:r.flags, cross:r.cross || {}, mode:r.mode, sc:r.mode === 'inc' ? false : EX.sc, second:{}, hl:r.hl || {}, extra:r.extra || 0, tries:r.tries || {}, qt:r.qt || {} };
  if (e.inc) e.qs.forEach(function(q){ var x = q.src && exams.filter(function(y){ return y.id === q.src.id; })[0]; if (!x || !q.ans || ans[q.n] !== q.ans) return; (x.got = x.got || {})[q.src.n] = a.ts; if (x.toInc) delete x.toInc[q.src.n]; });   // right the first time: it leaves the list
  a.score = exScore(e, a); e.attempts.unshift(a); delete e.paused; exTidy(e); a = e.attempts[0]; e.attempts = exKeep(e.attempts); saveExams();
  EX.run = null; EX.screen = 'results'; EX.rev = -1; renderStage(); window.scrollTo({ top:0 });
  var need = exMissed(e, a).filter(function(q){ return !q.why || !woHas(q); });
  if (need.length && !e.inc){ EX.writing = true; aiKey(e, need, true); }
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-exm]'); if (!b || !EX.run) return;
  if (b.dataset.exm === 'more'){ var m = Math.max(1, Math.min(60, Math.round(+((document.getElementById('exMoreMin') || {}).value) || 5))); EX.run.limit = Math.max(EX.run.limit, Math.floor((Date.now() - EX.run.start) / 1000)) + m * 60; EX.run.extra = (EX.run.extra || 0) + m; EX.run.asked = false; closeModal(); }
  else { closeModal(); exFinish(); }
});
setInterval(function(){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run) return;
  var r = EX.run, el = document.getElementById('exTimer'), used = (Date.now() - r.start) / 1000;
  if (document.visibilityState === 'visible'){ var qe = exGet(), qq = qe && qe.qs[r.i]; if (qq && !r.shown[qq.n] && !EX.rvs){ r.qt = r.qt || {}; r.qt[qq.n] = (r.qt[qq.n] || 0) + 1; } }
  if (Math.round(used) % 60 === 0 && used > 5) exSnap();
  if (r.limit && used >= r.limit){
    if (el) el.textContent = r.mode === 'timed' ? exLeft(r) : '0:00';
    if (!r.asked || modalEl.hidden){ r.asked = true; openModal('<div class="sheet extime-up" role="dialog" aria-label="Time is up"><h2>Time is up</h2><p class="muted">You have reached the time limit for this exam. Submit it now, or ask for more time.</p><label class="exmore"><span>Extra minutes</span><input type="number" id="exMoreMin" min="1" max="60" value="5" inputmode="numeric"></label><div class="row"><button type="button" class="btn" data-exm="more">Add time</button><span class="spacer"></span><button type="button" class="btn ghost" data-exm="submit">Submit exam</button></div></div>'); }
    return;
  }
  if (el){ el.textContent = r.mode === 'timed' ? exLeft(r) : r.limit ? exClock(r.limit - used) : exClock(used); el.classList.toggle('low', !!r.limit && r.limit - used < 300); }
}, 1000);
/* in review, the coach opens as a panel along the bottom of the exam instead of leaving it */
function coachFromExam(e, q){
  if (EX.run || EX.screen === 'review'){
    var tag = e.id + ':' + q.n, ix = cases.findIndex(function(x){ return x.exq === tag; });
    if (ix < 0){
      var opt = q.ans ? q.opts.filter(function(o){ return o.k === q.ans; })[0] : null;
      var nc = newCase({ src:e.title, num:String(q.n), title:'Question ' + q.n, exq:tag, struck:exCrossed(e, q), key:opt ? q.ans + '. ' + opt.t : '', text:q.stem + '\n\nAnswer choices:\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n') });
      cases.push(nc); ix = cases.length - 1; cur = ix; EX.drawer = nc.id; EX.dscroll = 1; renderStage(); gen(nc); return;
    }
    cur = ix; EX.drawer = cases[ix].id; EX.dscroll = 1; renderStage(); return;
  }
  var c = newCase({ src:e.title, num:String(q.n), text:q.stem + '\n\nAnswer choices:\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n') });
  cases.push(c); view = 'coach'; cur = cases.length - 1; renderAll(); window.scrollTo({ top:0 }); gen(c);
}

/* ---------- screens ---------- */
var XI = {
  doc:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>',
  flag:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4h11l-1.5 4L16 12H5"/></svg>'
};
/* a set that was left halfway keeps its answers when the list around it changes */
function incKeep(cur, qs){
  var p = cur.paused, to = {}; if (!p) return;
  cur.qs.forEach(function(q){ var m = qs.filter(function(x){ return x.src.id === q.src.id && x.src.n === q.src.n; })[0]; if (m) to[q.n] = m.n; });
  ['answers','flags','cross','shown','first','second','hl','dead','tries','qt'].forEach(function(k){ var o = p[k] || {}, nu = {}; Object.keys(o).forEach(function(n){ if (to[n]) nu[to[n]] = o[n]; }); p[k] = nu; });
  var next = qs.findIndex(function(q){ return !p.shown[q.n]; }); p.i = next < 0 ? 0 : next;
  if (!Object.keys(p.shown).length && !Object.keys(p.dead).length) delete cur.paused;
}
function incBuild(){
  var qs = [];
  exams.slice().reverse().forEach(function(x){
    if (x.inc || !x.attempts.length) return; var a = x.attempts[0];   // the newest sitting: a question got right since then is off the list
    var want = x.toInc || {}, got = x.got || {};   // got: answered right in Retest later since that sitting
    x.qs.filter(function(q){ return (q.ans && exIn(a, q) && a.answers[q.n] !== q.ans && !(got[q.n] > a.ts)) || want[q.n]; }).forEach(function(q){ qs.push({ n:qs.length + 1, stem:q.stem, opts:q.opts, ans:q.ans, why:q.why, whyo:q.whyo, ai:q.ai, page:q.page, fig:q.fig, figp:q.figp, src:{ id:x.id, n:q.n, title:x.title }, firstPick:a.answers[q.n] || '' }); });
  });
  var cur = exams.filter(function(x){ return x.inc; })[0];
  if (!qs.length){ if (cur){ exams = exams.filter(function(x){ return !x.inc; }); saveExams(); } return null; }
  if (cur && cur.title !== 'Retest later') cur.title = 'Retest later';
  if (!cur){ cur = { id:'inc', inc:true, title:'Retest later', ts:Date.now(), qs:[], key:'pdf', attempts:[] }; exams.push(cur); }
  if (!(EX.run && EX.id === 'inc')){
    var sig = function(l){ return l.map(function(q){ return q.src.id + ':' + q.src.n; }).join(); };
    if (sig(cur.qs) !== sig(qs)){ cur.attempts = []; delete cur.pg; incKeep(cur, qs); }   // a different set of questions: the old result no longer lines up with it
    cur.qs = qs;
  }
  return cur;
}
function exHomeHTML(){
  var h = '', incE = SR.user ? incBuild() : null;
  if (!SR.user && guestExamOut() && !exams.filter(function(x){ return !x.inc; }).length && !EX.queue) return '<section class="panel hero"><h2>That was your free exam</h2><p class="muted">' + exMoreText() + '</p><div class="row"><button type="button" class="btn" data-acct="signup">Sign up free</button><button type="button" class="btn ghost" data-acct="signin">Sign in</button></div></section>';
  if (!SR.user) h += exGuestBar();
  h += '<section class="panel hero"><h2>Turn a PDF of practice questions into an exam</h2><p class="muted">Sit it timed or in tutor mode. Then review every miss with your senior.' + (SR.user ? ' Your exams and scores are saved to your account.' : '') + '</p>';
  if (exOne()) h += '<div class="fb note"><b>' + (exTaste() ? 'That was your one exam' : 'One exam to try') + '</b>' + (exTaste() ? 'You can keep using it. More exams come with Chief. ' : 'Resident includes one exam. More come with Chief. ') + '<button type="button" class="lnk" data-act="upgrade">See plans</button></div>';
  else if (SR.user && billingLive() && !isChief()) h += '<div class="fb note"><b>Chief plan</b>Exam Builder comes with Chief. <button type="button" class="lnk" data-act="upgrade">See plans</button></div>';
  var dropH = '<label class="drop" id="exDrop"><strong>' + EX_PICK + '</strong><span class="muted sm">Questions and answers together is fine. So is several exams at once.</span><input type="file" id="exFile" accept="application/pdf" multiple></label>';
  if (EX.queue) h += exQueueHTML() + dropH.replace(EX_PICK, 'Add more PDFs');
  else if (EX.busy === 'read') h += waitHTML(EX.msg || 'Reading the PDF').replace('<span>', '<span id="exMsg">');
  else h += (EX.done ? exQueueHTML() : '') + (!SR.user && guestExamOut() ? '<div class="fb note"><b>That was your free exam</b>' + exMoreText() + ' <button type="button" class="lnk" data-acct="signup">Sign up free</button></div>' : dropH)
    + (EX.msg ? '<p class="er">' + esc(EX.msg) + ' <button type="button" class="lnk" data-h="report" data-code="exam_pdf" data-where="exam" data-msg="' + esc(EX.msg) + '">Report this</button></p>' : '');
  h += '</section>';
  if (exams.length){
    var own = exams.filter(function(e){ return !e.inc; }).sort(function(x, y){ return x.title.localeCompare(y.title, undefined, { numeric:true, sensitivity:'base' }); });
    h += '<section class="panel"><h2>Your exams <span class="excount">' + own.length + '</span></h2><div class="exlist">' + (incE ? '<div class="exrow inc"><button type="button" class="exopen" data-ex="open" data-id="inc">' + XI.doc + '<span><b>Retest later</b><em>' + incE.qs.length + ' question' + (incE.qs.length === 1 ? '' : 's') + ' you got wrong or want to redo</em></span></button><span class="exsc new">Tutor</span></div>' : '') + own.map(function(e){
      var a = e.attempts[0], sc = a && a.score && a.score.pct !== null ? a.score.pct + '%' : (a ? 'Done' : 'New');
      /* asking first: the question lies over its own row, so the list keeps its place */
      var ask = EX.del === e.id, off = ask ? ' inert' : '';
      return '<div class="exrow' + (ask ? ' asking' : '') + '"><button type="button" class="exopen"' + off + ' data-ex="open" data-id="' + e.id + '">' + XI.doc + '<span><b>' + esc(e.title) + '</b><em>' + e.qs.length + ' question' + (e.qs.length === 1 ? '' : 's') + (e.key || e.qs.some(function(q){ return q.ans; }) ? '' : ' · <span class="exnokey">No answers yet, add the answers PDF</span>') + '</em></span></button><span class="exsc' + (a ? '' : ' new') + '">' + sc + '</span><button type="button" class="lnk" data-ex="delask"' + off + ' data-id="' + e.id + '" aria-label="Remove ' + esc(e.title) + '">Remove</button>'
        + (ask ? '<div class="exdel" role="group" aria-label="Remove ' + esc(e.title) + '?"><span><b>Remove this exam?</b><em>' + esc(e.title) + '</em></span><button type="button" class="btn ghost sm" data-ex="delno">Keep</button><button type="button" class="btn sm danger" data-ex="del" data-id="' + e.id + '">Remove</button></div>' : '') + '</div>';
    }).join('') + '</div></section>';
  }
  return h;
}
function exStartHTML(e){
  var a = e.attempts[0], keyed = e.qs.filter(function(q){ return q.ans; }).length, p = e.paused;
  var h = '<div class="qhead"><button type="button" class="lnk" data-ex="home">All exams</button></div><section class="panel"><h2>' + esc(e.title) + '</h2>'
    + (!SR.user ? exGuestBar() : '')
    + (e.locked ? '<div class="fb warn"><b>Free trial</b>This exam has the first ' + e.qs.length + ' of ' + (e.qs.length + e.locked) + ' questions. The other ' + e.locked + ' unlock when your trial ends and the plan starts. Add the PDF again then.</div>' : '')
    + '<p class="muted">' + e.qs.length + ' question' + (e.qs.length === 1 ? '' : 's') + (e.pages ? ' from ' + e.pages + ' pages' : '') + '. ' + (keyed === e.qs.length ? 'Answer key found.' : keyed ? 'Answer key found for ' + keyed + ' of them.' : 'No answer key in this PDF.') + (e.key === 'ai' ? ' Some answers were keyed by My Senior Resident, not the publisher.' : '') + '</p>';
  if (e.inc) return h + '<p class="muted">One question at a time. A wrong pick gets crossed out and you try again. Right the first time and it leaves this list. Your first answer from the original exam is shown beside each one.</p>' + (p ? '<div class="fb note"><b>Paused</b>' + Object.keys(p.shown || {}).length + ' of ' + e.qs.length + ' done.</div>' : '') + '<div class="row">' + (p ? '<button type="button" class="btn" data-ex="resume">Resume</button><button type="button" class="btn ghost" data-ex="start">Start over</button>' : '<button type="button" class="btn" data-ex="start">Start</button>') + (a ? '<button type="button" class="btn ghost" data-ex="results">Last result</button>' : '') + '</div></section>';
  var fR = e.qs.filter(function(q){ return q.flag === 'r'; }).map(function(q){ return q.n; }), fY = e.qs.filter(function(q){ return q.flag === 'y'; }).map(function(q){ return q.n; }), ck = [];
  if ((e.missing || []).length) ck.push('<p><i class="r"></i>' + esc(exCountText(e)) + ' ' + (e.cntAck === 'ok' ? 'You confirmed this.' : e.cntAck === 'no' ? 'You reported this.' : '<button type="button" class="lnk" data-ex="cnt">Confirm or report</button>') + ' ' + (EX.busy === 'read' ? '<span id="exMsg">' + esc(EX.msg || '') + '</span>' : '<button type="button" class="lnk" data-ex="refill">Read again</button>') + '</p>');
  if (e.cut) ck.push('<p><i class="r"></i>Only the first ' + e.cut + ' pages were read. Split the PDF to add the rest.</p>');
  if (fR.length) ck.push('<p><i class="r"></i>Likely wrong: question' + (fR.length === 1 ? ' ' : 's ') + fR.join(', ') + '. Check your PDF.</p>');
  if (fY.length) ck.push('<p><i class="y"></i>May be off: question' + (fY.length === 1 ? ' ' : 's ') + fY.join(', ') + '. Worth checking your PDF.</p>');
  if (ck.length) h += '<div class="exchk">' + ck.join('') + '</div>';
  if (p) h += '<div class="fb note"><b>Paused</b>Item ' + (p.i + 1) + ' of ' + e.qs.length + ', ' + Object.keys(p.answers || {}).length + ' answered' + (p.limit ? ', ' + exClock(p.limit - p.used) + ' left' : '') + '.</div><div class="row"><button type="button" class="btn" data-ex="resume">Resume</button><button type="button" class="btn ghost" data-ex="start">Start over</button></div></section>';
  if (p) return h;
  if (!keyed && !e.inc && !e.noKeyAsked && EX.busy !== 'ans') setTimeout(function(){ exNoKeyPrompt(e, false); }, 250);
  if (keyed < e.qs.length) h += (EX.busy === 'ans' ? waitHTML(EX.msg || 'Reading the answers').replace('<span>', '<span id="exMsg">') : '<label class="drop sm" id="exAnsDrop"><strong>Add the answers PDF</strong><span class="muted sm">If the answers came as a separate file, add it here. The key and explanations are matched to each question.</span><input type="file" id="exAnsFile" accept="application/pdf"></label>') + (EX.msg && EX.busy !== 'ans' ? '<p class="er">' + esc(EX.msg) + '</p>' : '');
  var noWhy = e.qs.some(function(q){ return !q.why; });
  if (keyed < e.qs.length || noWhy) h += '<div class="row"><button type="button" class="btn ghost sm" data-ex="key"' + (EX.busy ? ' disabled' : '') + '>' + (EX.busy === 'key' ? 'Writing' : (keyed < e.qs.length ? 'Key the rest and write explanations' : 'Write explanations with My Senior Resident')) + '</button><span class="muted sm">' + (keyed < e.qs.length ? 'Its best answers and explanations, clearly marked. Not an official key.' : 'A short explanation for every question, shown after you answer.') + '</span></div>';
  h += '<div class="seg" role="radiogroup" aria-label="Mode"><button type="button" role="radio" aria-checked="' + (EX.mode === 'timed') + '" data-ex="mode" data-m="timed">Timed</button><button type="button" role="radio" aria-checked="' + (EX.mode === 'tutor') + '" data-ex="mode" data-m="tutor">Tutor</button></div>'
    + '<p class="muted sm">' + (EX.mode === 'tutor' ? 'Submit each answer to see right away whether it was right, with the explanation beside it.' : '90 seconds a question, ' + Math.round(e.qs.length * 1.5) + ' minutes in total. When time runs out you choose: submit, or add minutes. Scored when you end the exam.') + '</p>'
    + '<div class="row"><button type="button" class="btn" data-ex="start">Start</button>' + (a ? '<button type="button" class="btn ghost" data-ex="results">Last result</button>' : '') + '</div></section>';
  return h;
}
/* ---------- the exam screen: laid out like the real thing ---------- */
/* lab values and other "name | value" lines are set out in columns, the way the exam shows them */
function exStemHTML(text){
  var lines = String(text || '').split('\n'), out = [], i = 0;
  var isRow = function(l){ return l.indexOf(' | ') > 0; }, isHead = function(l){ return l && l.length < 34 && !/[.?]$/.test(l.trim()) && !isRow(l); };
  while (i < lines.length){
    if (isRow(lines[i]) || (isHead(lines[i]) && i + 1 < lines.length && isRow(lines[i + 1]) && i > 0)){
      var rows = '', sub = false;
      while (i < lines.length && (isRow(lines[i]) || (isHead(lines[i]) && i + 1 < lines.length && isRow(lines[i + 1])))){
        var cells = lines[i].split(' | '); if (cells.length === 1) sub = true;
        rows += '<span class="lr' + (cells.length === 1 ? ' lh' : sub ? ' ls' : '') + '">' + cells.map(function(c){ return '<span>' + esc(c.trim()) + '</span>'; }).join('') + '</span>';
        i++;
      }
      out.push({ t:'<span class="lt">' + rows + '</span>', tab:true });
    } else { out.push({ t:esc(lines[i]) }); i++; }
  }
  var h = ''; out.forEach(function(o, k){ h += o.t; if (k < out.length - 1 && !o.tab && !out[k + 1].tab) h += '\n'; });
  return h;
}
function nbOpts(e, q, o){
  /* o: picked, reveal, cross, dead[], first, sec, live */
  var h = '<ul class="nb-opts">';
  q.opts.forEach(function(x){
    var k = x.k, cls = [], tag = '', isDead = o.dead.indexOf(k) >= 0;
    if ((o.cross && o.cross[k]) || (isDead && !o.reveal)) cls.push('strike');
    if (o.reveal && q.ans){
      if (k === q.ans){ cls.push('correct'); tag += '<span class="tag ok">&#10003; ' + (k === o.picked ? 'Your answer' : 'Correct') + '</span>'; }
      else if (k === o.picked){ cls.push('wrong'); tag += '<span class="tag bad">Your answer</span>'; }
      if (o.first && o.first === k && k !== o.picked) tag += '<span class="tag prev">First answer</span>';
      if (isDead && k !== q.ans && k !== o.picked && k !== o.first) cls.push('wrong');
    } else if (o.first === k) tag += '<span class="tag prev">First answer</span>';
    if (o.live && k === o.picked) cls.push('sel');
    h += '<li class="' + cls.join(' ') + '"' + (o.live && !isDead && k !== o.first ? ' data-ex="pick" data-k="' + k + '"' : (o.xo && !isDead ? ' data-xok="' + k + '"' : '')) + '><input type="radio" tabindex="-1" aria-label="Choice ' + k + '" name="nbopt"' + (k === o.picked ? ' checked' : '') + (o.live ? '' : ' disabled') + '><span class="L">' + k + ')</span><span class="T">' + esc(x.t).replace(/ \| /g, '<i class="osep"></i>') + '</span>' + tag + ((o.live || (o.xo && k !== q.ans)) && !isDead && k !== o.first ? '<button type="button" class="x" title="Cross out (or right-click)" data-ex="strike" data-k="' + k + '">&#10005;</button>' : '') + '</li>';
  });
  return h + '</ul>';
}
function nbExplain(e, q, picked, verdict){
  var h = verdict || '';
  exFillWrong(e, q);
  h += whyHTML(q, picked);
  var missed = q.ans && picked !== q.ans;
  if (missed) h += '<div class="row"><button type="button" class="btn ghost sm" data-ex="coach">Coach me through it</button></div>';
  if (q.ans){ var ac = exCase(e, q, picked); window.EX_ANKI_C = ac; h += '<div class="nb-anki">' + ankiHTML(ac) + '</div>'; }
  return h;
}
function nbVerdict(cls, title, body){ return '<div class="nb-verdict ' + cls + '"><b>' + title + '</b>' + (body ? ' ' + body : '') + '</div>'; }
var NB_GEAR = '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3h.1a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8v.1a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';
function nbGearMenu(r){ return '<div class="nb-menu" role="menu"><b>Mode</b><div class="nb-seg"><button type="button" data-ex="tmode" data-m="timed" aria-pressed="' + (r.mode === 'timed') + '">Timed</button><button type="button" data-ex="tmode" data-m="tutor" aria-pressed="' + (r.mode === 'tutor') + '">Tutor</button></div><p>' + (r.mode === 'tutor' ? 'Each answer is checked when you submit it.' : 'Answers are checked when you end the exam.') + '</p><b>Time</b><button type="button" class="nb-mi" data-ex="treset">Reset the clock</button>' + (r.limit ? '<button type="button" class="nb-mi" data-ex="tadd">Add 5 minutes</button>' : '') + '</div>'; }
function exRunHTML(e){ return nbHTML(e, false); }
function exReviewHTML(e){ return nbHTML(e, true); }
function nbHTML(e, rv){
  var r = EX.run, a = e.attempts[0] || {}, i = rv ? EX.rev : r.i, q = e.qs[i], N = e.qs.length, inc = !rv && r.mode === 'inc';
  if (!q) return '';
  var flags = rv ? (a.flags || {}) : r.flags, pane = '', body = '';
  var nav = e.qs.map(function(x, k){
    var c = k === i ? 'cur' : '';
    if (!rv){ if (r.answers[x.n] || r.first[x.n] || r.shown[x.n]) c += ' ans'; if (flags[x.n]) c += ' mk'; }
    else { var p = a.answers[x.n], s2 = (a.second || {})[x.n]; c += !x.ans ? ' rv-nk' : p === x.ans ? ' rv-ok' : (a.sc && !s2) ? ' rv-sc' : (s2 && s2.ok ? ' rv-two' : (p ? ' rv-bad' : ' rv-om')); if (flags[x.n]) c += ' mk'; }
    return '<button type="button" class="' + c + '" data-ex="' + (rv ? 'rev' : 'goto') + '" data-i="' + k + '">' + (k + 1) + '</button>';
  }).join('');
  var qsec = rv ? (a.qt || {})[q.n] : null;
  if (rv || r.mode !== 'timed') body += '<div class="nb-qnum">Question ' + (i + 1) + (q.src ? ' <span class="muted">from ' + esc(q.src.title) + ', question ' + q.src.n + '</span>' : '') + (qsec ? '<span class="nb-qt' + (qsec > 120 ? ' slow' : '') + '" title="Time you spent on this question before answering">' + exClock(qsec) + ' on this question</span>' : '') + '</div>';
  if (!rv){
    var picked = r.answers[q.n], reveal = (r.mode === 'tutor' || inc) && r.shown[q.n], dead = inc ? (r.dead[q.n] || []) : [];
    body += exFlagHTML(q) + '<div class="exstem nb-stem"' + (reveal ? '' : ' data-hl="' + q.n + '"') + '>' + (r.hl[q.n] || exStemHTML(q.stem)) + '</div>' + figHTML(e, q);
    body += nbOpts(e, q, { picked:picked, reveal:reveal, cross:r.cross[q.n], dead:dead, live:!reveal });
    if (inc && !reveal && dead.length) body += '<p class="nb-note bad">' + esc(dead[dead.length - 1]) + ' is not it. Go back to the stem and pick again.</p>';
    if (inc && q.firstPick && !reveal) body += '<p class="nb-note">The first time, you picked ' + esc(q.firstPick) + '.</p>';
    if ((r.mode === 'tutor' || inc) && !reveal) body += '<div class="nb-subrow"><button type="button" class="nb-sub" data-ex="check"' + (picked ? '' : ' disabled') + '>Submit answer</button></div>';
    if (!reveal && r.hl[q.n]) body += '<p class="nb-hint"><button type="button" class="lnk" data-ex="hlclear">Clear highlights</button></p>';
    if (reveal){
      var v = !q.ans ? nbVerdict('note', 'No key.', 'This PDF has no answer for this question.') : inc ? nbVerdict('ok', 'The answer is ' + esc(q.ans) + '.', dead.length ? 'You got there in ' + (dead.length + 1) + ' tries.' : 'First try this time.') : picked === q.ans ? nbVerdict('ok', 'Correct.', 'The answer is ' + esc(q.ans) + '.') : nbVerdict('bad', 'Incorrect.', 'The answer is ' + esc(q.ans) + '.');
      pane = nbExplain(e, q, inc ? dead[0] : picked, v);
      var dcr = typeof exDrawerCase === 'function' ? exDrawerCase() : null; if (dcr) pane += exDrawerHTML(dcr);
    }
  } else {
    a.second = a.second || {};
    var p0 = a.answers[q.n], miss = q.ans && exIn(a, q) && p0 !== q.ans, sec = a.second[q.n], hold = a.sc && miss && !sec;
    body += exFlagHTML(q) + '<div class="exstem nb-stem">' + ((a.hl || {})[q.n] || exStemHTML(q.stem)) + '</div>' + figHTML(e, q);
    if (hold){
      body += nbOpts(e, q, { picked:EX.pick2, reveal:false, cross:(a.cross || {})[q.n], dead:p0 ? [p0] : [], first:p0, live:true });
      body += '<div class="nb-scbox"><b>Second chance.</b> ' + (p0 ? esc(p0) + ' was not it.' : 'You left this one blank.') + ' The answer stays hidden. Read the stem again and commit to one.'
        + '<div class="row"><button type="button" class="nb-sub" data-ex="sccheck"' + (EX.pick2 ? '' : ' disabled') + '>Submit second answer</button>' + (onVacation() ? '' : '<button type="button" class="btn ghost sm" data-ex="sccoach">Coach me through it</button>') + '<span class="spacer"></span><button type="button" class="lnk" data-ex="scskip">Show me the answer</button></div></div>';
      var dch = typeof exDrawerCase === 'function' ? exDrawerCase() : null; if (dch) pane = exDrawerHTML(dch);
    } else {
      var shownPick = sec && sec.pick ? sec.pick : p0;
      body += nbOpts(e, q, { picked:shownPick, reveal:true, cross:(a.cross || {})[q.n], dead:[], first:sec && sec.pick ? p0 : '', live:false, xo:miss });
      var v2 = !q.ans ? nbVerdict('note', 'No key.', 'This PDF has no answer for this question.')
        : !miss ? nbVerdict('ok', 'Correct.', 'You picked ' + esc(p0) + '.')
        : sec ? (sec.skip ? nbVerdict('bad', 'Answer shown.', 'It is ' + esc(q.ans) + '.') : sec.coach ? nbVerdict('ok', 'Worked out with your senior resident.', 'The answer is ' + esc(q.ans) + '.') : sec.ok ? nbVerdict('two', 'Got it on the second try.', 'Now say which clue you read past the first time.') : nbVerdict('bad', 'Missed twice.', 'The answer is ' + esc(q.ans) + '. This one needs your senior.'))
        : nbVerdict('bad', p0 ? 'Incorrect.' : 'Left blank.', 'The answer is ' + esc(q.ans) + '.');
      pane = nbExplain(e, q, p0, v2);
      var dcx = typeof exDrawerCase === 'function' ? exDrawerCase() : null; var dcxh = dcx ? exDrawerHTML(dcx) : '';
      if (q.ai) pane += '<p class="nb-ainote">This answer was not found in your answers PDF. Your senior resident worked it out. Check it against the PDF.</p>';
      if (q.ans && !miss && !e.inc) pane += '<button type="button" class="nb-toinc' + ((e.toInc || {})[q.n] ? ' on' : '') + '" data-ex="toinc" data-tip="You got this one right, but want another go. It joins the questions you missed in your Retest later set, so it comes back in a later session." aria-pressed="' + !!(e.toInc || {})[q.n] + '">' + ((e.toInc || {})[q.n] ? '&#10003; In Retest later' : 'Add to Retest later') + '</button>';
      pane += dcxh;
    }
  }
  if (!rv && r.mode === 'timed') return txHTML(e, body);
  var timer = rv ? 'Time used ' + exClock(a.secs || 0) : (r.limit ? exClock(r.limit - (Date.now() - r.start) / 1000) : exClock((Date.now() - r.start) / 1000));
  var h = '<div class="nbx' + (pane ? ' haspane' : '') + '" role="application" aria-label="Exam">'
    + '<div class="nb-head"><div><div>Item ' + (i + 1) + ' of ' + N + '</div>' + (rv ? (flags[q.n] ? '<span class="nb-mk">Marked</span>' : '') : '<label><input type="checkbox" data-ex="flag"' + (flags[q.n] ? ' checked' : '') + '> Mark</label>') + '</div>'
    + '<div class="ttl"><b>' + esc(e.title) + '</b><span>' + (rv ? 'Review' : inc ? 'Retest later' : r.mode === 'timed' ? 'Timed' : 'Tutor') + '</span></div>'
    + '<div class="r"><div class="nb-tr">' + (!rv && !inc ? '<button type="button" class="nb-gear" data-ex="gear" aria-label="Exam settings" aria-expanded="' + !!EX.gear + '">' + NB_GEAR + '</button>' : '') + '<div class="nb-timer' + (!rv && r.limit && r.limit - (Date.now() - r.start) / 1000 < 300 ? ' low' : '') + '" id="exTimer">' + timer + '</div></div>' + (!rv && r.limit ? '<div class="nb-tl">Time remaining</div>' : '') + '</div></div>'
    + (!rv && !inc && EX.gear ? nbGearMenu(r) : '')
    + '<div class="nb-body"><nav class="nb-nav" aria-label="Questions">' + nav + '</nav><div class="nb-q" id="nbQ">' + body + '</div>' + (pane ? '<aside class="nb-rp">' + pane + '</aside>' : '') + (EX.labs ? '<aside class="nb-labs" aria-label="Laboratory values"><div class="nb-labh"><b>Lab Values</b><button type="button" class="nb-labx" data-ex="labs" aria-label="Close lab values">&#10005;</button></div><div class="nb-labwrap">' + (window.NB_LABS || '') + '</div></aside>' : '') + '</div>'
    + '<div class="nb-foot"><button type="button" class="nb-fb" aria-label="Previous" data-ex="' + (rv ? 'revprev' : 'prev') + '"' + (i === 0 ? ' disabled' : '') + '>&#9664;<span class="wd"> Previous</span></button><button type="button" class="nb-fb" aria-label="Next" data-ex="' + (rv ? 'revnext' : 'next') + '"' + (i === N - 1 ? ' disabled' : '') + '><span class="wd">Next </span>&#9654;</button><span class="sp"></span>'
    + '<button type="button" class="nb-fb' + (EX.labs ? ' on' : '') + '" data-ex="labs" aria-pressed="' + !!EX.labs + '">Lab Values</button>'
    + (rv ? '<button type="button" class="nb-fb" data-ex="toresults">Score</button><button type="button" class="nb-fb" data-ex="home">Exit</button>'
          : '<button type="button" class="nb-fb" data-ex="revmodal">Review</button>' + (inc ? '' : '<button type="button" class="nb-fb" data-ex="pause">Pause</button>') + '<button type="button" class="nb-fb" data-ex="endask">' + (inc ? 'Stop for now' : 'End Exam') + '</button>')
    + '</div>' + nbPagerHTML(e, q, rv ? !hold : !!reveal) + '</div>';
  return h;
}
/* ---------- timed mode: the exam-day screen. No side list of questions, tools along the bottom, a review screen before the end ---------- */
function exLeft(r){ var s = Math.max(0, Math.round(r.limit - (Date.now() - r.start) / 1000)); return Math.floor(s / 60) + ' min ' + (s % 60) + ' sec'; }
var EX_PICK = PHONE ? 'Choose your PDFs' : 'Drop your PDFs here, or choose files';
var TX_IC = { prev:'<path d="M15 5l-7 7 7 7"/>', next:'<path d="M9 5l7 7-7 7"/>', labs:'<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 2 3h10a2 2 0 0 0 2-3l-5-9V3"/>', calc:'<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>', review:'<path d="M4 12l5 5L20 6"/>', help:'<path d="M9 9a3 3 0 1 1 4 3c-.7.3-1 .8-1 2M12 18h.01"/>', pause:'<path d="M9 6v12M15 6v12"/>' };
function txBtn(act, ic, label, o){ o = o || {}; return '<button type="button" class="tx-b" data-ex="' + act + '"' + (o.off ? ' disabled' : '') + (o.on === undefined ? '' : ' aria-pressed="' + !!o.on + '"') + '><i><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + TX_IC[ic] + '</svg></i><span>' + label + '</span></button>'; }
function txHead(e, left, mid){
  var r = EX.run, low = r.limit - (Date.now() - r.start) / 1000 < 300;
  return '<div class="nb-head tx-head"><div>' + left + '</div><div class="ttl"><b>' + esc(e.title) + '</b><span>' + mid + '</span></div><div class="r">Time Remaining:<br><b class="nb-timer' + (low ? ' low' : '') + '" id="exTimer">' + exLeft(r) + '</b></div></div>';
}
function txExtras(){
  var h = '';
  if (EX.calc) h += '<div class="tx-calc" role="dialog" aria-label="Calculator"><div class="bar"><button type="button" data-ex="calc" aria-label="Close calculator">&#10005;</button></div><div class="pad"><output id="txOut">' + TXC.show + '</output>'
    + ['C', 'CE', 'back', 'sqrt', '/', '7', '8', '9', '*', '4', '5', '6', '-', '1', '2', '3', '+', 'neg', '0', '.', '='].map(function(k){ var f = { back:['&larr;', 'Backspace'], sqrt:['&radic;', 'Square root'], neg:['+/&minus;', 'Change sign'], '/':['/', 'Divide'], '*':['*', 'Multiply'], '-':['&minus;', 'Subtract'], '+':['+', 'Add'], C:['C', 'Clear'], CE:['CE', 'Clear entry'] }[k]; return '<button type="button" data-txk="' + k + '"' + (f ? ' aria-label="' + f[1] + '"' : '') + '>' + (f ? f[0] : k) + '</button>'; }).join('') + '</div></div>';
  if (EX.help) h += '<div class="tx-help" role="dialog" aria-label="Help"><b>Help</b><ul>' + (PHONE ? '<li>Tap a choice to pick it. Tap the &#10005; beside it to cross it out.</li><li>Press and hold words in the question to highlight them. Tap a highlight to remove it.</li>' : '<li>Press A to E to pick an answer. The arrow keys move between questions.</li><li>Use the &#10005; beside a choice, or right-click it, to cross it out.</li><li>Select words in the question to highlight them. Click a highlight to remove it.</li>') + '<li>Review shows what you marked or left blank. You end the exam from there.</li></ul><button type="button" class="btn ghost sm" data-ex="txhelp">Close</button></div>';
  return h;
}
function txHTML(e, body){
  var r = EX.run, i = r.i, N = e.qs.length, q = e.qs[i];
  if (EX.rvs) return txReviewHTML(e);
  var gear = '<button type="button" class="nb-gear" data-ex="gear" aria-label="Exam settings" aria-expanded="' + !!EX.gear + '">' + NB_GEAR + '</button>';
  return '<div class="nbx tx' + (EX.labs ? ' haslab' : '') + '" role="application" aria-label="Exam">'
    + txHead(e, 'Item: ' + (i + 1) + ' of ' + N + '<br><label><input type="checkbox" data-ex="flag"' + (r.flags[q.n] ? ' checked' : '') + '> Mark</label>', 'Timed ' + gear)
    + (EX.gear ? nbGearMenu(r) : '')
    + '<div class="nb-body"><div class="nb-q" id="nbQ" tabindex="0" role="region" aria-label="Question ' + (i + 1) + '">' + body + '</div>'
    + (EX.labs ? '<aside class="nb-labs" aria-label="Laboratory values"><div class="nb-labwrap" tabindex="0"><div class="tx-labh"><button type="button" data-ex="labs">Close</button><b>LABORATORY VALUES</b></div>' + (window.NB_LABS || '') + '</div></aside>' : '') + '</div>'
    + '<div class="nb-foot tx-foot">' + txBtn('prev', 'prev', 'Previous', { off:txStep(e, -1) < 0 }) + txBtn('next', 'next', 'Next') + '<span class="sp"></span>'
    + txBtn('labs', 'labs', 'Lab Values', { on:EX.labs }) + txBtn('calc', 'calc', 'Calculator', { on:EX.calc }) + txBtn('txreview', 'review', 'Review') + txBtn('txhelp', 'help', 'Help', { on:EX.help }) + txBtn('pause', 'pause', 'Pause') + '</div>' + txExtras() + '</div>';
}
function txReviewHTML(e){
  var r = EX.run, N = e.qs.length, per = Math.max(3, Math.ceil(N / 4)), cols = [], un = 0, mk = 0;
  e.qs.forEach(function(q, i){
    var a = r.answers[q.n], m = r.flags[q.n], c = Math.floor(i / per); if (!a) un++; if (m) mk++;
    (cols[c] = cols[c] || []).push('<tr data-ex="txgo" data-i="' + i + '"><td' + (m ? ' class="m"><span aria-hidden="true">M</span><span class="sr">Marked</span>' : '>') + '</td><td><button type="button" data-ex="txgo" data-i="' + i + '" aria-label="Go to question ' + (i + 1) + '">' + (i + 1) + '</button></td><td' + (a ? '>' + esc(a) : ' class="x"><span aria-hidden="true">I</span><span class="sr">Incomplete</span>') + '</td></tr>');
  });
  return '<div class="nbx tx" role="application" aria-label="Exam">' + txHead(e, 'Item: 1-' + N + ' of ' + N + '<br>' + N + ' items', 'Review Screen')
    + '<div class="nb-body"><div class="nb-q tx-rv" id="nbQ" tabindex="0" role="region" aria-label="Review screen"><h2>Before you end</h2><p>Once you choose <b>End</b> and confirm, you cannot go back or change an answer, even if there is time left.</p><p>To keep working, ' + (PHONE ? 'tap' : 'click') + ' any item number, or use the review buttons at the bottom.</p><div class="tx-cols">'
    + cols.map(function(c){ return '<table><thead><tr><th>Marked</th><th>Item<br>Number</th><th>Your<br>Answer</th></tr></thead><tbody>' + c.join('') + '</tbody></table>'; }).join('') + '</div></div></div>'
    + '<div class="nb-foot tx-foot rv"><div class="lg"><div><i class="m"></i>Marked<i class="x"></i>Incomplete</div><button type="button" class="tx-p" data-ex="txall">Review All</button><button type="button" class="tx-p" data-ex="txinc"' + (un ? '' : ' disabled') + '>Review Incomplete</button><button type="button" class="tx-p" data-ex="txmk"' + (mk ? '' : ' disabled') + '>Review Marked</button></div><span class="sp"></span><button type="button" class="tx-p" data-ex="txhelp">Help</button><button type="button" class="tx-p" data-ex="pause">Pause</button><button type="button" class="tx-p" data-ex="endask">End</button><label class="gt">Go to Question: <input id="txGo" inputmode="numeric" autocomplete="off"></label></div>' + txExtras() + '</div>';
}
/* next place to go from here. Review Incomplete and Review Marked skip the rest. -1 is nothing before, the question count is past the end */
function txStep(e, d){ var r = EX.run, N = e.qs.length, i = r.i + d; while (EX.only && i >= 0 && i < N && !(EX.only === 'inc' ? !r.answers[e.qs[i].n] : r.flags[e.qs[i].n])) i += d; return i; }
function txAct(act, el){
  var e = exGet(), r = EX.run, N = e.qs.length;
  if (act === 'calc') EX.calc = !EX.calc;
  else if (act === 'txhelp') EX.help = !EX.help;
  else if (act === 'txreview'){ EX.rvs = true; EX.only = ''; }
  else if (act === 'txgo'){ r.i = Math.max(0, Math.min(N - 1, +el.dataset.i)); EX.rvs = false; EX.only = ''; }
  else if (act === 'txall'){ r.i = 0; EX.rvs = false; EX.only = ''; }
  else if (act === 'txinc' || act === 'txmk'){ EX.only = act === 'txinc' ? 'inc' : 'mk'; r.i = -1; var f = txStep(e, 1); if (f < N){ r.i = f; EX.rvs = false; } else { r.i = 0; EX.only = ''; } }
  else if (act === 'next' || act === 'prev'){ var to = txStep(e, act === 'next' ? 1 : -1); if (to >= N){ EX.rvs = true; EX.only = ''; } else if (to >= 0) r.i = to; }
  else return false;
  return true;
}
/* the calculator works like a pocket one: each sign finishes the sum before it */
var TXC = { show:'0', acc:null, op:'', fresh:true };
function txKey(k){
  var n = function(){ return parseFloat(TXC.show) || 0; }, f = function(v){ return isFinite(v) ? String(+v.toPrecision(10)) : 'Error'; };
  if (/^[\d.]$/.test(k)){
    if (TXC.fresh){ TXC.show = k === '.' ? '0.' : k; TXC.fresh = false; }
    else if ((k !== '.' || TXC.show.indexOf('.') < 0) && TXC.show.length < 14) TXC.show = TXC.show === '0' && k !== '.' ? k : TXC.show + k;
  }
  else if (k === 'C') TXC = { show:'0', acc:null, op:'', fresh:true };
  else if (k === 'CE') { TXC.show = '0'; TXC.fresh = false; }
  else if (k === 'back'){ if (!TXC.fresh) TXC.show = /^-?\d$|^Error$/.test(TXC.show) ? '0' : TXC.show.slice(0, -1); }
  else if (k === 'sqrt'){ TXC.show = f(Math.sqrt(n())); TXC.fresh = false; }
  else if (k === 'neg'){ if (n()) TXC.show = f(-n()); }
  else {
    if (TXC.op && TXC.acc !== null && !TXC.fresh){ var a = TXC.acc, b = n(); TXC.show = f(TXC.op === '+' ? a + b : TXC.op === '-' ? a - b : TXC.op === '*' ? a * b : a / b); }
    TXC.acc = n(); TXC.op = k === '=' ? '' : k; TXC.fresh = true;
    if (TXC.show === 'Error'){ TXC.acc = null; TXC.op = ''; }
  }
  var o = document.getElementById('txOut'); if (o) o.textContent = TXC.show;
}
stage.addEventListener('click', function(ev){ var b = ev.target.closest('[data-txk]'); if (b) txKey(b.dataset.txk); });
stage.addEventListener('keydown', function(ev){ if (ev.target.id !== 'txGo' || ev.key !== 'Enter' || !EX.run) return; ev.preventDefault(); var n = Math.round(+ev.target.value); if (n >= 1 && n <= exGet().qs.length){ EX.run.i = n - 1; EX.rvs = false; EX.only = ''; renderStage(); } else ev.target.select(); });
function exResultsHTML(e){
  var a = e.attempts[0]; if (!a) return exStartHTML(e);
  a.second = a.second || {};
  var s = a.score, missed = exMissed(e, a), blank = e.qs.filter(function(q){ return exIn(a, q) && !a.answers[q.n]; }).length, added = e.qs.filter(function(q){ return !exIn(a, q); }).length;
  var tried = missed.filter(function(q){ return a.second[q.n]; }), won = tried.filter(function(q){ return a.second[q.n].ok; }).length, left = a.sc ? missed.length - tried.length : 0;
  var h = '<div class="qhead"><button type="button" class="lnk" data-ex="home">All exams</button><span class="spacer"></span><button type="button" class="lnk" data-ex="restart">Sit it again</button></div>';
  h += '<section class="panel exres"><div class="ring" style="--p:' + (s.pct === null ? 0 : s.pct) + '"><b>' + (s.pct === null ? '-' : s.pct + '%') + '</b></div><div><h2>' + esc(e.title) + '</h2><p class="muted">' + (s.pct === null ? 'No answer key, so there is no score.' : s.ok + ' of ' + s.keyed + ' correct') + ' · ' + exClock(a.secs) + (function(){ var v = Object.keys(a.qt || {}).map(function(k){ return a.qt[k]; }); return v.length ? ', about ' + exClock(Math.round(v.reduce(function(x, y){ return x + y; }, 0) / v.length)) + ' a question' : ''; })() + (blank ? ' · ' + blank + ' left blank' : '') + '</p>' + (added ? '<p class="muted sm">' + added + ' question' + (added === 1 ? ' was' : 's were') + ' added after this sitting. Sit it again to do ' + (added === 1 ? 'it' : 'them') + '.</p>' : '')
    + (a.sc && tried.length ? '<p class="scline"><b>' + (s.ok + won) + ' of ' + s.keyed + '</b> after second chance. ' + won + ' of ' + tried.length + ' misses recovered.</p>' : '')
    + (e.key === 'ai' ? '<p class="muted sm">* Some answers were written by your senior because no answer sheet was added. Each one was checked twice, but My Senior Resident can\u2019t guarantee the accuracy of answers that weren\u2019t provided with the exam.</p>' : '') + '</div></section>';
  h += '<section class="panel"><h2>Review</h2>'
    + (missed.length && !e.inc ? '<button type="button" class="sctog' + (a.sc ? ' on' : '') + '" role="switch" aria-checked="' + !!a.sc + '" data-ex="sc"><i></i><span><b>Second chance</b><em>Missed questions keep the answer hidden, so you get one more try before it is shown. Your score keeps your first answer.</em></span></button>' : '')
    + '<div class="row exacts"><button type="button" class="btn" data-ex="rev" data-i="0">Review exam</button></div>'
    + '<div class="exgrid">' + e.qs.map(function(q, k){
      var p = a.answers[q.n], st = !q.ans ? 'nk' : !exIn(a, q) ? 'bl' : (p === q.ans ? 'ok' : (a.second[q.n] && a.second[q.n].ok ? 'sc' : (p ? 'no' : 'bl')));
      return '<button type="button" class="' + st + (a.flags[q.n] ? ' flg' : '') + '" data-ex="rev" data-i="' + k + '">' + (k + 1) + '</button>'; }).join('') + '</div><p class="legend"><i class="ok"></i>Correct<i class="sc"></i>Second chance<i class="no"></i>Missed<i class="bl"></i>Blank<i class="nk"></i>No key</p></section>';
  return h;
}
function examHTML(){
  setTimeout(paintFigs, 0);
  var e = exGet(), on = false, out;
  if (!e || EX.screen === 'home') out = exHomeHTML();
  else if (EX.screen === 'run' && EX.run){ out = exRunHTML(e); on = true; }
  else if (EX.screen === 'review' && e.attempts[0] && e.qs[EX.rev]){ out = exReviewHTML(e); on = true; }
  else if (EX.screen === 'results') out = exResultsHTML(e);
  else out = exStartHTML(e);
  if (e && (EX.screen === 'results' || EX.screen === 'review') && EXBG[e.id] !== 1) setTimeout(function(){ exBgExplain(e); }, 300);
  document.documentElement.classList.toggle('nbon', on);
  return out;
}
function nbModal(h){ openModal('<div class="sheet nb-box">' + h + '</div>'); var b = modalEl.querySelector('button'); if (b) b.focus(); }
function nbReviewModal(){
  var e = exGet(), r = EX.run; if (!e || !r) return;
  var un = e.qs.filter(function(q){ return !r.answers[q.n] && !r.shown[q.n]; }).length;
  nbModal('<h3>Review</h3><p class="muted sm">Yellow is unanswered, red is marked. ' + (PHONE ? 'Tap' : 'Click') + ' a number to go to it.</p><div class="revgrid">' + e.qs.map(function(q, k){ return '<button type="button" class="' + (r.answers[q.n] || r.shown[q.n] ? '' : 'un') + (r.flags[q.n] ? ' rmk' : '') + '" data-nbm="goto" data-i="' + k + '">' + (k + 1) + '</button>'; }).join('') + '</div><p>' + un + ' unanswered.</p><div class="row"><button type="button" class="btn ghost" data-nbm="close">Back to exam</button><span class="spacer"></span><button type="button" class="btn red" data-nbm="end">End exam</button></div>');
}
function nbEndAsk(){
  var e = exGet(), r = EX.run; if (!e || !r) return;
  if (r.mode === 'inc'){ exFinish(); return; }
  var un = e.qs.filter(function(q){ return !r.answers[q.n] && !r.shown[q.n]; }).length;
  nbModal('<h3>End exam?</h3><p>' + (un ? un + ' unanswered question' + (un === 1 ? '' : 's') + ' will be scored as incorrect. ' : '') + 'You cannot change answers after this.</p><div class="row"><button type="button" class="btn ghost" data-nbm="close">Go back</button><span class="spacer"></span><button type="button" class="btn red" data-nbm="end">End and score</button></div>');
}
function nbLabs(){ nbModal('<div class="row"><h3>Laboratory Values</h3><span class="spacer"></span><button type="button" class="btn ghost sm" data-nbm="close">Close</button></div><p class="muted sm">Reference ranges, conventional units</p><div class="nb-labwrap">' + (window.NB_LABS || '') + '</div>'); }
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-nbm]'); if (!b) return;
  var m = b.dataset.nbm; closeModal();
  if (m === 'goto' && EX.run){ EX.run.i = +b.dataset.i; renderStage(); }
  else if (m === 'end') exFinish();
  else if (m === 'over'){ EX.over = true; var sb = stage.querySelector('[data-ex="start"]'); if (sb) sb.click(); EX.over = false; }
  else if (m === 'addansdrop'){ try { srTrack('nokey', 'Chose to add the answers PDF'); } catch (z) {} var fd = document.getElementById('exFile'); if (fd) fd.click(); }
  else if (m === 'addans'){ try { srTrack('nokey', 'Chose to add the answers PDF'); } catch (z) {} exPickAns(); }
  else if (m === 'aikey'){ try { srTrack('nokey', 'Chose senior writes the key'); } catch (z) {} var l1 = (EX.noKeys || []).map(function(id){ return exams.filter(function(x){ return x.id === id; })[0]; }).filter(Boolean), e1 = exGet(); if (!l1.length && e1) l1 = [e1]; EX.noKeys = null; if (l1.length && examGate(null, l1[0])) l1.reduce(function(p, x){ return p.then(function(){ return aiKey(x); }); }, Promise.resolve()); }
  else if (m === 'nokeygo'){ try { srTrack('nokey', 'Started without answers'); } catch (z) {} EX.noKeyGo = true; exStart(); }
});

/* the answers PDF can be picked from any exam screen, also one without the drop box */
function exPickAns(){
  var f = document.getElementById('exAnsFile'); if (f){ f.click(); return; }
  f = document.createElement('input'); f.type = 'file'; f.accept = 'application/pdf,.pdf'; f.id = 'exAnsPick'; f.hidden = true;
  var old = document.getElementById('exAnsPick'); if (old) old.remove(); document.body.appendChild(f);
  f.onchange = function(){ var e = exGet(), x = f.files[0]; f.remove(); if (e && x && examGate(null, e)) answersFromPdf(e, x); };
  f.click();
}

/* only the questions PDF was added: remind them to add the answers PDF (counted in HQ) */
function exNoKeyPrompt(e, atStart){
  if (!e) return;
  EX.noKeys = null;
  if (!atStart){ if (e.noKeyAsked) return; e.noKeyAsked = true; try { saveExams(); } catch (z) {} }
  try { srTrack('nokey', atStart ? 'Reminded again at Start' : 'Reminded to add the answers PDF', { n:e.qs.length }); } catch (z) {}
  try { srPopup(atStart ? 'Answers PDF reminder at Start' : 'Answers PDF reminder'); } catch (z) {}
  nbModal('<h3>Add the answers PDF</h3><p>This PDF has the ' + e.qs.length + ' questions but no answers. Add the answers PDF too, so every question gets graded and explained.</p>'
    + '<div class="row"><button type="button" class="btn" data-nbm="addans">Add the answers PDF</button><button type="button" class="btn ghost" data-nbm="aikey">My senior writes the key</button></div>'
    + '<div class="row"><button type="button" class="btn ghost sm" data-nbm="' + (atStart ? 'nokeygo' : 'close') + '">' + (atStart ? 'Start without answers' : 'Not now') + '</button></div>');
}

/* ---------- Page the attending: a quick helper on any question whose answer is already showing ---------- */
var NB_PAGER = '<svg class="pgr" viewBox="0 0 64 64" width="38" height="38" aria-hidden="true"><g class="arc" fill="none" stroke="#14263d" stroke-width="2.8" stroke-linecap="round"><path d="M10.5 24.5q-3.6 8.5 0.4 17"/><path d="M5.5 21.5q-5.8 12 0.6 23.5"/><path d="M53.5 21q3.6 8.5-0.4 17"/><path d="M58.5 18q5.8 12-0.6 23.5"/></g><g class="bd"><g transform="rotate(-14 32 32)"><rect x="16" y="23.5" width="35" height="24" rx="7" fill="#1f3a5f"/><rect x="36" y="16.5" width="7.5" height="7" rx="2" fill="#3d7fc0"/><rect x="13.5" y="20.5" width="35" height="24" rx="7" fill="#4a8bd0"/><rect x="17.5" y="24.5" width="17" height="10" rx="2.2" fill="#14263d"/><rect x="20" y="27" width="9" height="2.2" rx="1.1" fill="#d4e6f8"/><rect x="20" y="30.6" width="5.5" height="1.9" rx=".95" fill="#d4e6f8" opacity=".7"/><circle cx="41.5" cy="28.5" r="2.5" fill="#14263d"/><rect x="18" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/><rect x="30" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/></g></g></svg>';
var NBPG = { open:false, busy:false, live:'', draft:'', key:'' };
function nbPagerHTML(e, q, ok){
  if (!ok || !q || !q.ans){ NBPG.open = false; return ''; }
  var k = exAnkiKey(e, q); if (NBPG.key !== k){ NBPG.key = k; NBPG.draft = ''; }
  var th = ((e.pg || {})[q.n]) || [];   // e.pages is the number of pages in the PDF
  var h = '<button type="button" class="nb-pager' + (NBPG.open ? ' on' : '') + '" data-ex="pgopen" aria-label="Page the attending" title="Page the attending">' + NB_PAGER + '</button>';
  if (!isPro() && !th.length) return h;
  if (!NBPG.open) return h;
  h += '<div class="nb-pg" role="dialog" aria-label="Page the attending"><div class="nb-pgh"><b>Page the attending</b><span>Question ' + (e.qs.indexOf(q) + 1) + '</span><button type="button" class="nb-pgx" data-ex="pgclose" aria-label="Close">&#10005;</button></div><div class="nb-pglog" id="nbPgLog">';
  if (!th.length && !NBPG.busy) h += '<p class="nb-pghint">Ask anything about this question. You can also select words in the question or explanation and page about them.</p>';
  th.forEach(function(m){ h += '<div class="hm ' + (m.role === 'user' ? 'me' : 'ai') + '">' + esc(m.content) + '</div>'; });
  if (NBPG.busy) h += '<div class="hm ai" id="nbPgLive">' + (NBPG.live ? esc(NBPG.live) : '<span class="dotsw"><i></i><i></i><i></i></span>') + '</div>';
  if (!isPro()) return h + '</div><div class="hrow"><button type="button" class="btn wide" data-act="upgrade">See plans to page again</button></div></div>';
  h += '</div><div class="hrow"><textarea id="nbPgIn" rows="2" placeholder="Why is it not B?">' + esc(NBPG.draft) + '</textarea><button type="button" class="nb-sub" data-ex="pgsend"' + (NBPG.busy ? ' disabled' : '') + '>Send</button></div></div>';
  return h;
}
function nbPgScroll(){ var lg = document.getElementById('nbPgLog'); if (lg) lg.scrollTop = lg.scrollHeight; }
async function nbPage(e, q, msg){
  msg = String(msg || '').trim(); if (!msg || NBPG.busy || !e || !q || !proGate()) return;
  e.pg = e.pg || {}; var th = e.pg[q.n] = e.pg[q.n] || [];
  var a = e.attempts[0] || {}, pick = a.answers ? a.answers[q.n] : '', sec = (a.second || {})[q.n];
  th.push({ role:'user', content:msg }); NBPG.busy = true; NBPG.live = ''; NBPG.draft = ''; NBPG.open = true;
  var kp = nbKeep(); renderStage(); nbRestore(kp); nbPgScroll();
  var why = q.why ? '\nExplanation the student has read: ' + String(q.why).slice(0, 2500) : '';
  var whyo = q.whyo ? '\nNotes on the other choices: ' + Object.keys(q.whyo).map(function(k){ return k + ': ' + q.whyo[k]; }).join(' | ').slice(0, 2500) : '';
  var rules = 'If the student says anything about wanting to die, suicide or hurting themselves, stop teaching and reply only with a short, warm message that they are not alone and that they can call or text 9-8-8 any time, or call 9-1-1 if they are in danger now. You are the attending on a teaching service. A medical student is reviewing a practice exam question they have already answered, and the answer is showing. They paged you with a quick question. Reply as a page back: no greeting, no sign-off, no markdown, no lists. ' + attStyle(th.length > 2)
    + ' Answer the exact question first, using the stem. You may discuss the correct answer freely. Keep to the facts the explanation already gives, and if it is wrong, say so plainly and give the corrected fact. ' + SPELL[REGION] + ' No em dashes or semicolons.\n\n'
    + 'Question: ' + q.stem + '\nChoices:\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n')
    + '\nCorrect answer: ' + q.ans + (q.ai ? ' (worked out by the app, not from the answers PDF)' : '')
    + '\nStudent picked: ' + (pick || 'nothing') + (sec && sec.pick ? ', then ' + sec.pick + ' on a second try' : '') + why + whyo;
  var turns = [{ role:'user', content:rules + '\n\nStudent page: ' + th[0].content }].concat(th.slice(1).slice(-6));
  try {
    var r = await sample(turns, { modelTier:'quick', feat:'attending', onText:function(u){
      NBPG.live = u.text; var el = document.getElementById('nbPgLive'); if (el){ el.textContent = u.text; nbPgScroll(); }
    }});
    th.push({ role:'assistant', content:r.text.trim() });
  } catch (z){ if (z && z.code === 'rate_limited') th.push({ role:'assistant', content:fullCopy(z) || 'You have hit the limit for today. Pages open up again tomorrow.' }); else if (z && z.code === 'signup_required') th.push({ role:'assistant', content:'Make a free account to page the attending.' }); else th.push({ role:'assistant', content:'The page did not go through. Try again in a moment.' }); }
  NBPG.busy = false; NBPG.live = ''; saveExams();
  try { srTrack('attending', 'Paged from Exam Builder', { n:q.n }); } catch (z2) {}
  if (view === 'exam' && exGet() === e){ var kp2 = nbKeep(); renderStage(); nbRestore(kp2); nbPgScroll(); }
}
function nbPgQ(){ var e = exGet(); if (!e) return null; var i = EX.run ? EX.run.i : EX.rev; return e.qs[i] || null; }
stage.addEventListener('input', function(ev){ if (ev.target.id === 'nbPgIn') NBPG.draft = ev.target.value; });
stage.addEventListener('keydown', function(ev){ if (ev.target.id === 'nbPgIn' && ev.key === 'Enter' && !ev.shiftKey){ ev.preventDefault(); var b = stage.querySelector('[data-ex="pgsend"]'); if (b && !b.disabled) b.click(); } });
/* select words in a revealed question or its explanation, then page about them */
document.addEventListener('mouseup', function(ev){
  var old = document.getElementById('nbPgSel'); if (old && !(ev.target.closest && ev.target.closest('#nbPgSel'))) old.remove();
  if (view !== 'exam' || !document.querySelector('.nb-pager')) return;
  if (EX.screen === 'run' && EX.run && document.querySelector('.exstem[data-hl]')) return;   // still answering: selecting highlights
  setTimeout(function(){
    var sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
    var t = String(sel).replace(/\s+/g, ' ').trim(); if (t.length < 2 || t.length > 600) return;
    var rg = sel.getRangeAt(0), box = rg.commonAncestorContainer; box = box.nodeType === 1 ? box : box.parentNode;
    if (!box || !box.closest || !box.closest('.nb-q, .nb-rp') || box.closest('.nb-pg')) return;
    var rc = rg.getBoundingClientRect(), b = document.createElement('button');
    b.type = 'button'; b.id = 'nbPgSel'; b.className = 'nb-pgsel'; b.textContent = 'Page about this'; b.dataset.t = t;
    b.style.top = Math.max(8, rc.top - 40) + 'px'; b.style.left = Math.min(window.innerWidth - 150, Math.max(8, rc.left + rc.width / 2 - 64)) + 'px';
    document.body.appendChild(b);
  }, 0);
});
document.addEventListener('mousedown', function(ev){ var b = ev.target.closest && ev.target.closest('#nbPgSel'); if (b) ev.preventDefault(); });
document.addEventListener('click', function(ev){
  var b = ev.target.closest && ev.target.closest('#nbPgSel'); if (!b) return;
  var t = b.dataset.t; b.remove(); try { window.getSelection().removeAllRanges(); } catch (z) {}
  var e = exGet(), q = nbPgQ(); if (e && q) nbPage(e, q, 'Explain "' + t + '"');
});

/* ---------- input ---------- */
stage.addEventListener('change', function(ev){ if (ev.target.id === 'exFile'){ if (!examGate(ev.target.files)) return; exQueue(ev.target.files); } else if (ev.target.id === 'exAnsFile'){ var e0 = exGet(); if (e0 && examGate(null, e0)) answersFromPdf(e0, ev.target.files[0]); } });
stage.addEventListener('drop', function(ev){ if (ev.target.closest('#exDrop')){ ev.preventDefault(); if (ev.dataTransfer.files.length && examGate(ev.dataTransfer.files)) exQueue(ev.dataTransfer.files); } else if (ev.target.closest('#exAnsDrop')){ ev.preventDefault(); var e1 = exGet(), f1 = ev.dataTransfer.files[0]; if (e1 && f1 && examGate(null, e1)) answersFromPdf(e1, f1); } });
['dragover','dragenter'].forEach(function(n){ stage.addEventListener(n, function(ev){ var d = ev.target.closest('#exDrop, #exAnsDrop'); if (d){ ev.preventDefault(); d.classList.add('over'); } }); });
stage.addEventListener('contextmenu', function(ev){
  if (view === 'exam' && !EX.run && EX.screen === 'review'){ var ro = ev.target.closest('[data-ex="pick"], [data-xok]'); if (!ro) return; ev.preventDefault(); var re = exGet(), rq = re && re.qs[EX.rev], ra = re && re.attempts[0]; if (!rq || !ra) return; var rk = ro.dataset.k || ro.dataset.xok; ra.cross = ra.cross || {}; var rc = ra.cross[rq.n] = ra.cross[rq.n] || {}; rc[rk] = !rc[rk]; saveExams(); var rkp = nbKeep(); exCrossSync(re, rq, rc); renderStage(); nbRestore(rkp); return; }
  var o = ev.target.closest('[data-ex="pick"]'); if (!o || view !== 'exam' || !EX.run) return;
  ev.preventDefault(); var kp = nbKeep(), e = exGet(), q = e.qs[EX.run.i], c = EX.run.cross[q.n] = EX.run.cross[q.n] || {}; c[o.dataset.k] = !c[o.dataset.k]; exCrossSync(e, q, c); renderStage(); nbRestore(kp);
});
function nbKeep(){ var qn = document.getElementById('nbQ'), lw = document.querySelector('.nb-labs .nb-labwrap'); return { i:EX.run ? EX.run.i : EX.rev, t:qn ? qn.scrollTop : 0, s:EX.screen, lab:lw ? lw.scrollTop : 0 }; }
/* on a phone the question numbers are a strip: keep the current one in sight */
function nbStrip(){ var nv = document.querySelector('.nb-nav'), cu = nv && nv.querySelector('.cur'); if (cu && nv.scrollWidth > nv.clientWidth) nv.scrollLeft = cu.offsetLeft - nv.offsetLeft - (nv.clientWidth - cu.offsetWidth) / 2; }
function nbRestore(k){ var lw = document.querySelector('.nb-labs .nb-labwrap'); if (lw && k.lab) lw.scrollTop = k.lab; var qn = document.getElementById('nbQ'); if (qn && k.s === EX.screen && k.i === (EX.run ? EX.run.i : EX.rev)) qn.scrollTop = k.t; }
stage.addEventListener('click', function(ev){
  var el = ev.target.closest('[data-ex]'); if (!el || view !== 'exam') return;
  var act = el.dataset.ex, e = exGet(), r = EX.run;
  if (r) exSnapSoon();
  if (act === 'anki'){ var qa = e && e.qs[EX.screen === 'review' ? EX.rev : (EX.run || {}).i]; if (qa) exAnki(e, qa); return; }
  if (act === 'pgsend'){ var pin = document.getElementById('nbPgIn'), pq = nbPgQ(); if (pin && pq) nbPage(e, pq, pin.value); return; }
  if (act === 'pgopen' && !isPro()){ var lq = nbPgQ(), le = exGet(); if (!lq || !((le.pg || {})[lq.n] || []).length){ proGate(); return; } }
  if (act === 'pgopen' || act === 'pgclose'){ var pk0 = nbKeep(); NBPG.open = act === 'pgopen' ? !NBPG.open : false; renderStage(); nbRestore(pk0); if (NBPG.open){ nbPgScroll(); var pi = document.getElementById('nbPgIn'); if (pi) pi.focus(); } return; }
  if (act === 'delask'){ EX.del = el.dataset.id; renderStage(); var kb = stage.querySelector('[data-ex="delno"]'); if (kb) kb.focus({ preventScroll:true }); return; }
  if (act === 'delno'){ var was = EX.del; EX.del = ''; renderStage(); [].forEach.call(stage.querySelectorAll('[data-ex="delask"]'), function(b){ if (b.dataset.id === was) b.focus({ preventScroll:true }); }); return; }
  if (act === 'del' && EX.del !== el.dataset.id) return;
  EX.del = '';
  var keep = nbKeep();
  if (act !== 'gear' && act !== 'tmode' && act !== 'treset' && act !== 'tadd') EX.gear = false;
  if (act === 'open'){ setTimeout(function(){ exBgExplain(exGet()); exNotice(exGet()); }, 1500); EX.id = el.dataset.id; if (EX.id === 'inc') incBuild(); EX.screen = exGet() && exGet().attempts.length && !exGet().paused ? 'results' : 'start'; EX.rev = -1; EX.msg = ''; }
  else if (act === 'del'){ exGone(el.dataset.id); exams = exams.filter(function(x){ return x.id !== el.dataset.id; }); saveExams(); idbDel(el.dataset.id); }
  else if (act === 'home'){ EX.screen = 'home'; EX.msg = ''; }
  else if (act === 'mode'){ EX.mode = el.dataset.m; }
  else if (act === 'sc'){ var at = e && e.attempts[0]; EX.sc = at ? !at.sc : !EX.sc; if (at){ at.sc = EX.sc; saveExams(); } try { localStorage.setItem('sr_second', EX.sc ? '1' : '0'); } catch(x){} }
  else if (act === 'resume'){ el.disabled = true; exLook = 0; exFresh().then(function(){ var e2 = exGet(); if (e2 && e2.paused) exStart(true); else { EX.msg = e2 ? '' : 'That exam was removed on another device.'; EX.screen = !e2 ? 'home' : e2.attempts[0] ? 'results' : 'start'; renderStage(); } }); return; }
  else if (act === 'qclear'){ EX.done = null; }
  else if (act === 'toinc' && e && e.qs[EX.rev]){ var tq = e.qs[EX.rev]; e.toInc = e.toInc || {}; if (e.toInc[tq.n]) delete e.toInc[tq.n]; else e.toInc[tq.n] = 1; saveExams(); }
  else if (act === 'refill'){ exRefill(e); return; }
  else if (act === 'cnt'){ if (e){ delete e.cntAck; exCountNote(e); } return; }
  else if (act === 'labs'){ var lw = document.querySelector('.nb-labs .nb-labwrap'); EX.labScroll = lw ? lw.scrollTop : (EX.labScroll || 0); EX.labs = !EX.labs; }
  else if (act === 'gear'){ EX.gear = !EX.gear; }
  else if (act === 'treset' && r){ var keepI = r.i; r.start = Date.now(); r.asked = false; EX.gear = false; exSnap(); }
  else if (act === 'tadd' && r && r.limit){ r.limit += 300; r.extra = (r.extra || 0) + 5; r.asked = false; EX.gear = false; exSnap(); }
  else if (act === 'tmode' && r && r.mode !== 'inc'){ var md2 = el.dataset.m === 'tutor' ? 'tutor' : 'timed'; if (md2 !== r.mode){ EX.rvs = false; EX.only = ''; var us = Math.floor((Date.now() - r.start) / 1000); if (md2 === 'tutor') r.left = Math.max(60, r.limit - us); r.mode = md2; EX.mode = md2; r.limit = md2 === 'timed' ? us + (r.left || e.qs.length * 90) : 0;   /* time spent in tutor never eats the timed clock */ r.asked = false; exSnap(); } EX.gear = false; }
  else if (act === 'toresults'){ EX.screen = 'results'; EX.rev = -1; }
  else if ((act === 'revnext' || act === 'revprev') && e){ EX.rev = Math.max(0, Math.min(e.qs.length - 1, EX.rev + (act === 'revnext' ? 1 : -1))); EX.pick2 = ''; }
  else if (!r && e && e.attempts[0] && (act === 'pick' || act === 'sccheck' || act === 'scskip' || act === 'scnext' || act === 'sccoach' || act === 'strike')){
    var a0 = e.attempts[0], qv = e.qs[EX.rev]; a0.second = a0.second || {};
    if (act === 'sccoach'){ if (qv) coachFromExam(e, qv); return; }
    if (act === 'strike' && qv){ a0.cross = a0.cross || {}; var cr = a0.cross[qv.n] = a0.cross[qv.n] || {}; cr[el.dataset.k] = !cr[el.dataset.k]; saveExams(); exCrossSync(e, qv, cr); }
    if (act === 'scnext'){ var ni = exNextRetry(e, a0, EX.rev); EX.pick2 = ''; if (ni >= 0){ EX.rev = ni; EX.screen = 'review'; if (!onVacation() && !e.inc){ coachFromExam(e, e.qs[ni]); return; } } }
    else if (qv && act === 'pick'){ EX.pick2 = EX.pick2 === el.dataset.k ? '' : el.dataset.k; }
    else if (qv && act === 'sccheck' && EX.pick2){ buzz(); a0.second[qv.n] = { pick:EX.pick2, ok:EX.pick2 === qv.ans }; EX.pick2 = ''; saveExams(); }
    else if (qv && act === 'scskip'){ a0.second[qv.n] = { pick:'', ok:false, skip:true }; EX.pick2 = ''; saveExams(); }
  }
  else if (act === 'key'){ if (e && examGate(null, e)) aiKey(e); return; }
  else if (act === 'start' && e && e.paused && !EX.over && Object.keys(Object.assign({}, e.paused.answers, e.paused.shown, e.paused.dead)).length){ var pn = Object.keys(Object.assign({}, e.paused.answers, e.paused.shown, e.paused.dead)).length; nbModal('<h3>Start over?</h3><p>Your ' + pn + ' answer' + (pn === 1 ? '' : 's') + ' so far will be cleared.</p><div class="row"><button type="button" class="btn ghost" data-nbm="close">Keep my place</button><span class="spacer"></span><button type="button" class="btn red" data-nbm="over">Start over</button></div>'); return; }
  else if (act === 'start' || act === 'restart'){ EX.over = false; if (e && EXBG[e.id] !== 1) { EXBG[e.id] = 0; setTimeout(function(){ exBgExplain(e); }, 2000); } if (e && !e.inc && !e.qs.some(function(q){ return q.ans; }) && !EX.noKeyGo){ exNoKeyPrompt(e, true); return; } EX.noKeyGo = false; exStart(); return; }
  else if (act === 'results'){ EX.screen = 'results'; }
  else if (act === 'rev'){ EX.rev = Math.max(0, +el.dataset.i); EX.pick2 = ''; EX.screen = 'review'; }
  else if (act === 'coach'){ var q0 = r ? e.qs[r.i] : e.qs[EX.rev]; if (q0) coachFromExam(e, q0); return; }
  else if (act === 'page'){ var q1 = r ? e.qs[r.i] : e.qs[EX.rev]; if (q1) showPage(q1.src ? { id:q1.src.id } : e, q1.figp && el.dataset.fig ? q1.figp : q1.page); return; }
  else if (act === 'hlclear' && r && e){ delete r.hl[e.qs[r.i].n]; }
  else if (r && e){
    var q = e.qs[r.i];
    if (r.mode === 'timed' && txAct(act, el)){ renderStage(); if (/^(calc|txhelp|labs)$/.test(act)) nbRestore(keep); return; }
    if (act === 'pick'){ if (r.shown[q.n]) return;   // seen the answer: locked, in timed mode too
      if (r.first[q.n] === el.dataset.k || (r.dead[q.n] || []).indexOf(el.dataset.k) >= 0) return; r.answers[q.n] = r.answers[q.n] === el.dataset.k ? undefined : el.dataset.k; if (!r.answers[q.n]) delete r.answers[q.n]; }
    else if (act === 'check'){
      var pk = r.answers[q.n]; if (!pk) return; buzz();
      if (r.mode === 'inc'){ if (pk === q.ans || !q.ans) r.shown[q.n] = true; else { (r.dead[q.n] = r.dead[q.n] || []).push(pk); delete r.answers[q.n]; } }
      else if (r.sc && q.ans && pk && pk !== q.ans && !r.first[q.n]){ r.first[q.n] = pk; delete r.answers[q.n]; }
      else { if (r.first[q.n]) r.second[q.n] = { pick:pk, ok:pk === q.ans }; r.shown[q.n] = true; }
    }
    else if (act === 'strike'){ var cz = r.cross[q.n] = r.cross[q.n] || {}; cz[el.dataset.k] = !cz[el.dataset.k]; exCrossSync(e, q, cz); }
    else if (act === 'revmodal'){ nbReviewModal(); return; }
    else if (act === 'endask'){ nbEndAsk(); return; }
    else if (act === 'pause'){ exPause(); return; }
    else if (act === 'flag'){ r.flags[q.n] = !r.flags[q.n]; if (!r.flags[q.n]) delete r.flags[q.n]; }
    else if (act === 'next'){ if (r.mode === 'inc' && !r.shown[q.n]) return; r.i = Math.min(e.qs.length - 1, r.i + 1); window.scrollTo({ top:0 }); }
    else if (act === 'prev'){ r.i = Math.max(0, r.i - 1); window.scrollTo({ top:0 }); }
    else if (act === 'goto'){ r.i = +el.dataset.i; window.scrollTo({ top:0 }); }
    else if (act === 'end'){ exFinish(); return; }
  }
  renderStage(); nbRestore(keep);
});
/* a second chance takes the same keys as the exam: letters pick, Shift and a letter cross out, Enter submits, arrows move */
document.addEventListener('keydown', function(ev){
  if (view !== 'exam' || EX.screen !== 'review' || EX.run || ev.metaKey || ev.ctrlKey || ev.altKey || !modalEl.hidden) return;
  if ((ev.target && /^(INPUT|TEXTAREA)$/.test(ev.target.tagName)) || keyOnControl(ev, '.sel')) return;
  var b = null, live = stage.querySelector('[data-ex="sccheck"]');
  if (/^[a-t]$/i.test(ev.key)) b = live && stage.querySelector('[data-ex="' + (ev.shiftKey ? 'strike' : 'pick') + '"][data-k="' + ev.key.toUpperCase() + '"]');
  else if (ev.key === 'Enter') b = live ? stage.querySelector('[data-ex="sccheck"]:not([disabled])') : stage.querySelector('[data-ex="scnext"],[data-ex="revnext"]:not([disabled])');
  else if (ev.key === 'ArrowRight') b = stage.querySelector('[data-ex="revnext"]:not([disabled])');
  else if (ev.key === 'ArrowLeft') b = stage.querySelector('[data-ex="revprev"]:not([disabled])');
  if (b){ ev.preventDefault(); b.click(); }
});
document.addEventListener('keydown', function(ev){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run || ev.metaKey || ev.ctrlKey || ev.altKey) return;
  var tg = ev.target; if (tg && /^(INPUT|TEXTAREA)$/.test(tg.tagName)) return;
  if (!modalEl.hidden || (!(EX.calc && EX.run.mode === 'timed') && keyOnControl(ev, '.sel'))) return;   // with the calculator open, Enter is its equals sign
  var e = exGet(), r = EX.run, q = e.qs[r.i];
  if (r.mode === 'timed' && EX.calc){ var ck = ev.key === 'Enter' ? '=' : ev.key === 'Backspace' ? 'back' : ev.key; if (/^([\d.+*\/=-]|back)$/.test(ck)){ ev.preventDefault(); txKey(ck); return; } }
  if (r.mode === 'timed' && EX.rvs) return;
  if (ev.shiftKey && /^[a-t]$/i.test(ev.key)){ var xk = ev.key.toUpperCase(); if (q.opts.some(function(o){ return o.k === xk; }) && !(r.mode !== 'timed' && r.shown[q.n])){ var xc = r.cross[q.n] = r.cross[q.n] || {}; xc[xk] = !xc[xk]; exCrossSync(e, q, xc); renderStage(); exSnapSoon(); } return; }
  if (/^[a-t]$/i.test(ev.key)){ var k = ev.key.toUpperCase(); if (q.opts.some(function(o){ return o.k === k; }) && !r.shown[q.n] && r.first[q.n] !== k && (r.dead[q.n] || []).indexOf(k) < 0){ r.answers[q.n] = k; renderStage(); exSnapSoon(); } }
  else if (ev.key === 'Enter' || ev.key === 'ArrowRight'){ var b = stage.querySelector('[data-ex="check"]:not([disabled]),[data-ex="next"]'); if (b){ ev.preventDefault(); b.click(); } }
  else if (ev.key === 'ArrowLeft'){ var p = stage.querySelector('[data-ex="prev"]:not([disabled])'); if (p) p.click(); }
});

/* ---------- highlighting: select text in the question to mark it, click a mark to remove it ---------- */
/* a finger drags the ends of the selection and no mouse button ever lifts, so there it marks once the selection has been still for a moment */
var hlT = 0; document.addEventListener('selectionchange', function(){ clearTimeout(hlT); if (matchMedia('(pointer:coarse)').matches) hlT = setTimeout(hlMark, 1100); });
document.addEventListener('mouseup', hlMark);
function hlMark(){
  if (view !== 'exam' || EX.screen !== 'run' || !EX.run) return;
  var sel = window.getSelection(); if (!sel || sel.isCollapsed) return;
  var stem = stage.querySelector('.exstem[data-hl]'); if (!stem) return;
  var rg = sel.getRangeAt(0); if (!stem.contains(rg.commonAncestorContainer)) return;
  try { var m = document.createElement('mark'); rg.surroundContents(m); }
  catch(e){ try { var frag = rg.extractContents(), m2 = document.createElement('mark'); m2.appendChild(frag); rg.insertNode(m2); } catch(e2){ return; } }
  sel.removeAllRanges(); stem.normalize();
  EX.run.hl[+stem.dataset.hl] = stem.innerHTML;
}
stage.addEventListener('click', function(ev){
  var m = ev.target.closest && ev.target.closest('.exstem[data-hl] mark'); if (!m || !EX.run) return;
  var stem = m.closest('.exstem'); m.replaceWith.apply(m, Array.prototype.slice.call(m.childNodes)); stem.normalize();
  if (stem.querySelector('mark')) EX.run.hl[+stem.dataset.hl] = stem.innerHTML; else delete EX.run.hl[+stem.dataset.hl];
});

/* ---------- second chance with the senior resident: a miss is coached, never just shown ---------- */
function coachSecond(e, q){
  if (typeof coachFromExam === 'function'){ EX.id = e.id; EX.screen = 'review'; EX.rev = e.qs.indexOf(q); EX.run = null; view = 'exam'; coachFromExam(e, q); return; }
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
  return '<div class="exback"><span><b>Second chance</b> Question ' + c.exam.n + ' of ' + esc(e.title) + '. The answer stays hidden while you work it out.</span><span class="spacer"></span><button type="button" class="btn ghost sm" data-exb="back">Back to review</button><button type="button" class="btn ghost sm" data-exb="next">Next miss</button></div>';
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-exb]'); if (!b) return; var c = cases[cur]; if (!c || !c.exam) return;
  var e = exams.filter(function(x){ return x.id === c.exam.id; })[0]; if (!e || !e.attempts[0]){ go('exam'); return; }
  var i = e.qs.findIndex(function(q){ return q.n === c.exam.n; });
  EX.id = e.id; EX.screen = 'review'; EX.rev = i; EX.pick2 = ''; EX.run = null;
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

function exDrawerCase(){
  if (!EX.drawer || (!EX.run && EX.screen !== 'review')) return null;
  var e = exGet(), q = e && e.qs[EX.run ? EX.run.i : EX.rev]; if (!q) return null;
  var c = cases.filter(function(x){ return x.id === EX.drawer; })[0];
  return c && c.exq === e.id + ':' + q.n ? c : null;
}
function exDrawerHTML(c){
  return '<div class="exdpane" id="exdpane" role="region" aria-label="My Senior Resident"><div class="exdh"><b>My Senior Resident</b><span>Question ' + esc(c.num || '') + '</span><span class="spacer"></span><button type="button" class="exdx" data-exd="close" aria-label="Close">&#10005;</button></div><div class="exdb">' + caseHTML(c) + '</div></div>';
}
document.addEventListener('click', function(ev){ var b = ev.target.closest && ev.target.closest('[data-exd]'); if (!b) return; EX.drawer = null; renderStage(); });

function exToast(t){ var d = document.getElementById('exToast'); if (!d){ d = document.createElement('div'); d.id = 'exToast'; d.className = 'extoast'; document.body.appendChild(d); } d.textContent = t; d.hidden = false; clearTimeout(exToast.t); exToast.t = setTimeout(function(){ d.hidden = true; }, 5000); }

/* cross-outs on an exam question feed the coach on that question: it offers to narrow its steps */
function exCrossed(e, q){ var a = EX.run || e.attempts[0] || {}, cr = (a.cross || {})[q.n] || {}; return q.opts.filter(function(o){ return cr[o.k]; }).map(function(o){ return o.k + '. ' + o.t; }); }
function exCrossSync(e, q, cr){
  var c = cases.filter(function(x){ return x.exq === e.id + ':' + q.n; })[0]; if (!c) return;
  var ns = q.opts.filter(function(o){ return cr[o.k]; }).map(function(o){ return o.k + '. ' + o.t; }), sig = ns.join('|');
  c.live = ns; c.pending = (sig === (c.struck || []).join('|') || sig === c.skipped) ? null : ns;
}

/* signed out: exams work once, and are not kept after this attempt */
function exGuestBar(){ return '<div class="fb warn"><b>Not signed in</b>Your progress will not be saved after this attempt. Sign up now to save your progress for later. <button type="button" class="lnk" data-acct="signup">Sign up free</button></div>'; }
function exMoreText(){ return billingLive() ? 'More exams come with the Chief plan, 7 day free trial. Make an account first.' : 'Make a free account to add more practice exam PDFs. It takes a few seconds.'; }
function exSignupModal(head, body){
  try { srPopup('Exam sign-up prompt: ' + head); } catch (z) {}
  nbModal('<h3>' + esc(head) + '</h3><p>' + esc(body) + '</p><div class="row"><button type="button" class="btn" data-acct="signup" data-nbm="close">Sign up free</button><button type="button" class="btn ghost" data-nbm="close">Not now</button></div>');
}
SR.onAuth(function(){ if (SR.user && exams.length) saveExams(); });

/* each exam gets a short key so the server can count exams (10 per account), not pages */
function exKeyOf(stem){ var h = 0, t = String(stem || 'exam'); for (var i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) | 0; return 'k' + (h >>> 0).toString(36); }

/* exam review: turn a question into an Anki card, built from the question, its answer and its explanation */
var EXAK = {};
function exAnkiKey(e, q){ return (e.id || e.title) + ':' + q.n; }
function exAnkiHTML(e, q){
  var st = EXAK[exAnkiKey(e, q)] || {};
  if (st.st === 'busy') return '<button type="button" class="btn ghost sm" disabled>Making the Anki card</button>';
  if (st.st === 'done' || st.st === 'queued'){ var f = st.fresh; st.fresh = false; return '<button type="button" class="btn ghost sm' + (f ? ' ok-pulse swap-in' : '') + '" disabled>&#10003; Anki card made</button>'; }
  return '<button type="button" class="btn ghost sm" data-ex="anki"><span>Add to</span>' + ANKI_LOGO + '</button>';
}
async function exAnki(e, q){
  var key = exAnkiKey(e, q), a = (e.attempts || [])[0] || {}, r = EX.screen === 'run' ? EX.run : null;
  var picked = (r && r.answers ? r.answers[q.n] : '') || ((a.second || {})[q.n] || {}).pick || (a.answers || {})[q.n] || '';
  if (!SR.user && guestCardsOut()){ EXAK[key] = { st:'err', msg:'That is your 5 free Anki cards. Make a free account to keep making them.' }; try { srPopup('Exam Anki: free cards used'); } catch (z) {} renderStage(); return; }
  if (freeCardsOut()){ proGate(); return; }
  EXAK[key] = { st:'busy' }; renderStage();
  var opt = function(k){ var o = q.opts.filter(function(x){ return x.k === k; })[0]; return o ? k + '. ' + o.t : k; };
  var expl = (q.why ? 'Why ' + q.ans + ' is right: ' + q.why : '') + (q.whyo ? '\n' + Object.keys(q.whyo).map(function(k){ return 'Why not ' + k + ': ' + q.whyo[k]; }).join('\n') : '');
  var c = { id:'ex' + key, qid:'', src:e.title || 'Practice exam', text:q.stem + '\n\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n'), meta:{}, key:opt(q.ans), mine:picked ? opt(picked) : '', reveal:{ headline:opt(q.ans) }, explTxt:expl, explNo:expl ? 0 : 1 };
  try {
    var card = await ankiDraft(c, '', ANKI.type);
    var res = await ankiDeliver(c, card, ANKI.type);
    EXAK[key] = res.dup ? { st:'done', msg:res.msg } : res.sent ? { st:'done', msg:'Added to your Anki deck.', fresh:true } : { st:'queued', msg:res.msg || 'Card saved.', fresh:true };
    try { srTrack('exam_anki', res.sent ? 'sent' : 'saved'); } catch (z) {}
  } catch (err) { EXAK[key] = { st:'err', msg:err && err.code === 'free_cards' ? 'That is your 5 free Anki cards. Resident and Chief keep making them.' : 'Could not make the card. Try again.' }; }
  renderStage();
}

/* an answers PDF often explains only the right answer. The wrong choices still get a line each, so an empty set counts as missing. */
function woHas(q){ return !!q.whyo && q.opts.every(function(o){ return o.k === q.ans || q.whyo[o.k]; }); }
/* a question opened in review or tutor mode with some wrong choices unexplained: write the missing lines once, then show them */
var EXWO = {};
function exFillWrong(e, q){
  var k = (e.id || e.title) + ':' + q.n;
  if (!q.ans || woHas(q) || EXWO[k] || e.inc) return;
  EXWO[k] = 1;
  var miss = q.opts.filter(function(o){ return o.k !== q.ans && !(q.whyo && q.whyo[o.k]); });
  var opt = function(x){ return x.k + '. ' + x.t; }, right = q.opts.filter(function(o){ return o.k === q.ans; })[0];
  sample('A medical student is reviewing an exam question. The answer key is final: the correct answer is ' + (right ? opt(right) : q.ans) + '. Do not argue with it.\n\n'
    + 'Question:\n' + q.stem + '\n' + q.opts.map(opt).join('\n') + (q.why ? '\n\nWhy the key is right: ' + q.why : '')
    + '\n\nFor each of these choices, write ONE plain sentence on why it is not the best answer, pointing to the clue in the stem that rules it out: ' + miss.map(function(o){ return o.k; }).join(', ')
    + '\nOutput only JSON like {"A":"...","C":"..."}. No other text.', { modelTier:'quick', feat:'exam_explain' })
    .then(function(r){ var m = r.text.match(/\{[\s\S]*\}/), o = m ? JSON.parse(m[0]) : {}; q.whyo = q.whyo || {};
      Object.keys(o).forEach(function(x){ var K = x.toUpperCase().charAt(0); if (K !== q.ans && !q.whyo[K] && q.opts.some(function(y){ return y.k === K; })) q.whyo[K] = String(o[x]).slice(0, 300); });
      EXWO[k] = 2; saveExams(); })
    .catch(function(){ EXWO[k] = 2; })
    .then(function(){ if (view === 'exam') renderStage(); });
}

/* the same Anki panel as Stem Coach, fed by the exam question, its answer and its explanation */
var EXC = {};
function exCase(e, q, picked){
  var key = (e.id || e.title) + ':' + q.n, c = EXC[key];
  var opt = function(k){ var o = q.opts.filter(function(x){ return x.k === k; })[0]; return o ? k + '. ' + o.t : k; };
  var expl = (q.why ? 'Why ' + q.ans + ' is right: ' + q.why : '') + (q.whyo ? '\n' + Object.keys(q.whyo).map(function(k){ return 'Why not ' + k + ': ' + q.whyo[k]; }).join('\n') : '');
  if (!c) c = EXC[key] = { id:'ex' + key, exam:1, qid:(e.title || 'Exam') + ' Q' + q.n, src:e.title || 'Practice exam', meta:{}, steps:[], st:{} };
  c.text = q.stem + '\n\n' + q.opts.map(function(o){ return o.k + '. ' + o.t; }).join('\n');
  c.key = opt(q.ans); c.reveal = { headline:opt(q.ans) }; c.mine = picked ? opt(picked) : ''; c.explTxt = expl; c.explNo = expl ? 0 : 1;
  return c;
}

/* what the student is doing right now, sent with the page's once-a-minute signal so HQ can show it */
window.srDoing = function(){
  try {
    if (typeof view === 'undefined') return '';
    if (view === 'exam'){
      var e = exGet(), t = e ? ' (' + String(e.title || '').slice(0, 30) + ')' : '';
      if (EX.screen === 'run' && EX.run){ var mode = EX.run.mode === 'tutor' ? 'Tutor' : EX.run.mode === 'inc' ? 'Retest' : 'Timed'; return mode + ' exam, question ' + ((EX.run.i || 0) + 1) + ' of ' + (e ? e.qs.length : '?') + t; }
      if (EX.screen === 'review') return 'Reviewing an exam, question ' + ((EX.rev || 0) + 1) + t;
      if (EX.screen === 'results') return 'Exam results' + t;
      if (EX.screen === 'start') return 'About to start an exam' + t;
      if (EX.busy || EX.queue) return 'Uploading an exam';
      return 'Exam Builder';
    }
    if (view === 'coach') return cur >= 0 && cases[cur] ? 'Stem Coach, on a question' : 'Stem Coach';
    return String(view);
  } catch (z) { return ''; }
};

/* right after an exam is added (or opened), write the missing wrong-choice lines in the background, a few questions per call,
   so review never waits. It never touches the test the student is sitting. */
var EXBG = {};
var EXBGN = {};
async function exBgExplain(e){
  if (!e || e.inc || EXBG[e.id] === 1 || !SR.user && guestExamOut()) return;
  EXBGN[e.id] = (EXBGN[e.id] || 0) + 1; if (EXBGN[e.id] > 3) return;   // a few passes per visit, never a loop
  var att = e.attempts[0], missed = function(q){ return att && att.answers[q.n] !== q.ans ? 0 : 1; };
  var need = e.qs.filter(function(q){ return q.ans && !woHas(q); }).sort(function(x, y){ return missed(x) - missed(y) || x.n - y.n; });   // questions you missed come first
  if (!need.length){ EXBG[e.id] = 2; return; }
  EXBG[e.id] = 1;
  var opt = function(x){ return x.k + '. ' + x.t; }, parts = [];
  for (var i = 0; i < need.length; i += 4) parts.push(need.slice(i, i + 4));
  var stop = false;
  async function one(part){
    part = part.filter(function(q){ return !woHas(q); }); if (!part.length || stop) return;
    try {
      var r = await sample('A medical student will review these exam questions. Each answer key is final. Do not argue with it.\n'
        + 'For every question, write ONE plain sentence for each listed wrong choice on why it is not the best answer, pointing to the clue in the stem that rules it out.\n'
        + 'Output only JSON like {"12":{"A":"...","C":"..."},"13":{...}}. No other text.\n\n'
        + part.map(function(q){ var right = q.opts.filter(function(o){ return o.k === q.ans; })[0];
            return q.n + '. ' + q.stem + '\n' + q.opts.map(opt).join('\n') + '\nCorrect answer: ' + (right ? opt(right) : q.ans) + (q.why ? '\nWhy: ' + q.why : '') + '\nExplain these wrong choices: ' + q.opts.filter(function(o){ return o.k !== q.ans && !(q.whyo && q.whyo[o.k]); }).map(function(o){ return o.k; }).join(', '); }).join('\n\n'),
        { modelTier:'quick', feat:'exam_explain' });
      var m = r.text.match(/\{[\s\S]*\}/), o = m ? JSON.parse(m[0]) : {};
      part.forEach(function(q){ var v = o[q.n] || {}; q.whyo = q.whyo || {};
        Object.keys(v).forEach(function(x){ var K = x.toUpperCase().charAt(0); if (K !== q.ans && !q.whyo[K] && q.opts.some(function(y){ return y.k === K; })) q.whyo[K] = String(v[x]).slice(0, 300); }); });
      saveExams();
      if (view === 'exam' && EX.screen === 'review' && part.some(function(q){ return e.qs[EX.rev] === q; })) renderStage();
    } catch (err) { if (err && (err.code === 'rate_limited' || err.code === 'signup_required')) stop = true; }
  }
  var next = 0;
  async function lane(){ while (next < parts.length && !stop) await one(parts[next++]); }
  await Promise.all([lane(), lane(), lane()]);   // three requests at a time
  EXBG[e.id] = 2;
}

/* a one-time note left for this student about one of their exams (sr_notices), shown when they open that exam */
async function exNotice(e){
  if (!e || !(SR.sb && SR.user)) return;
  try {
    var r = await SR.sb.from('sr_notices').select('id,title,body').eq('exam', e.title).is('seen_at', null).order('id').limit(1);
    var n = r && r.data && r.data[0]; if (!n || !modalEl.hidden) return;
    openModal('<div class="sheet" role="dialog" aria-label="' + esc(n.title) + '"><h2>' + esc(n.title) + '</h2>' + String(n.body).split(/\n\n+/).map(function(p){ return '<p>' + esc(p) + '</p>'; }).join('') + '<div class="row"><button type="button" class="btn" id="exNoticeOk">Got it</button></div></div>');
    document.getElementById('exNoticeOk').onclick = function(){ closeModal(); SR.sb.from('sr_notices').update({ seen_at:new Date().toISOString() }).eq('id', n.id).then(function(){}); try { srTrack('notice_seen', String(n.id)); } catch (z) {} };
  } catch (z) {}
}
