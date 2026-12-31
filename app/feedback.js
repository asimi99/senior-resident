/* Feedback portal. Every report lands in sr_feedback. On opening, each report that has no first read yet gets one:
   a back-end check of the facts (the student's converted exam, recent failed calls), then a short read from the senior resident model.
   Nothing here closes, resolves or deletes a report. Status changes only when an admin picks one by hand. */
var CFG = window.SR_CONFIG || {};
var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth:{ persistSession:true } });
var main = document.getElementById('main'), TZ = 'America/Winnipeg';
var WHO = {}, ROWS = [], F = { cat:'', verdict:'', status:'open', src:'', q:'' }, OPEN = {}, BUSY = 0;
var CATS = { exam_reading:'Exam Builder: reading', exam_answers:'Exam Builder: answers', exam_count:'Exam Builder: question count', coach:'Stem Coach', sign_in:'Sign in and account', billing:'Billing', extension:'Extension', site:'Website', idea:'Idea or request', praise:'Praise', spam:'Spam or empty', other:'Other' };
var VERD = { real:'Looks real', likely:'Probably real', unsure:'Unsure', not:'Probably not a bug', expected:'Working as intended' };
var STAT = { open:'Not looked at', looking:'Looking into it', real:'Confirmed bug', notbug:'Not a bug', fixed:'Fixed', wontfix:'Leaving as is', rejected:'Spam' };
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
var fmt = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, month:'short', day:'numeric', hour:'numeric', minute:'2-digit' });

async function load(){
  main.innerHTML = '<p class="msg">Loading</p>';
  var s = (await sb.auth.getSession()).data.session;
  if (!s){ main.innerHTML = '<p class="msg">Sign in to the app first with your admin account, then come back.<br><a href="./#signin">Sign in</a></p>'; return; }
  var ad = await sb.from('sr_admins').select('email').limit(1);
  if (ad.error || !ad.data || !ad.data.length){ main.innerHTML = '<p class="msg">' + esc(s.user.email) + ' is not set up as an admin.</p>'; return; }
  var r = await sb.from('sr_feedback').select('*').order('ts', { ascending:false }).limit(1000);
  if (r.error){ main.innerHTML = '<p class="msg">Could not read reports: ' + esc(r.error.message) + '</p>'; return; }
  ROWS = r.data || [];
  try { var us = await sb.rpc('sr_admin_users'); (us.data || []).forEach(function(u){ WHO[u.id] = u; }); } catch(e){}
  var hm = location.hash.match(/r=(\d+)/); if (hm){ OPEN[+hm[1]] = true; F.status = 'all'; }
  render(); triageAll();
  if (hm && /go=1/.test(location.hash)) deepLook(+hm[1]);
}

/* ---------- first read ---------- */
function who(r){ var u = WHO[r.user_id]; return u ? (u.name || u.email) + (u.name ? ' (' + u.email + ')' : '') : r.email || 'Signed-out visitor'; }
function isQuote(r){ return !!(r.meta && r.meta.quote); }
function metaSafe(r){ var m = Object.assign({}, r.meta || {}); delete m.contact; return m; }   // a quote request's name, phone and message stay on this page
function source(r){ var m = r.meta || {}; return m.auto || /^exam_/.test(m.code || '') ? (/count_(ok|wrong)|ack/.test(m.code || '') ? 'student' : 'auto') : r.kind === 'escalation' ? 'helper' : 'student'; }
async function backCheck(r){
  var m = r.meta || {}, out = [];
  if (m.exam && r.user_id){
    var ex = await sb.from('sr_exams').select('data,updated_at').eq('user_id', r.user_id);
    if (ex.error) out.push('Could not read the student\'s exams (' + ex.error.message + ').');
    else {
      var hit = (ex.data || []).map(function(x){ return x.data; }).filter(function(d){ return d && d.title === m.exam; })[0];
      if (!hit) out.push('No exam titled "' + m.exam + '" is saved on this account now. It may have been deleted or renamed.');
      else {
        var qs = hit.qs || [], nums = qs.map(function(q){ return q.n; });
        var red = qs.filter(function(q){ return q.flag === 'r'; }).map(function(q){ return q.n; }), yel = qs.filter(function(q){ return q.flag === 'y'; }).map(function(q){ return q.n; });
        var ai = qs.filter(function(q){ return q.ai; }).map(function(q){ return q.n; }), blank = qs.filter(function(q){ return !q.ans; }).map(function(q){ return q.n; });
        var cut = qs.filter(function(q){ var o = q.opts || []; return o.length < 3 || o.some(function(x, j){ return x.k !== String.fromCharCode(65 + j); }); }).map(function(q){ return q.n; });
        var dup = nums.filter(function(n, i){ return nums.indexOf(n) !== i; });
        out.push('Saved exam "' + m.exam + '": ' + qs.length + ' questions read' + (hit.expect ? ' of ' + hit.expect + ' expected' : '') + '. Not found: ' + ((hit.missing || []).join(', ') || 'none') + '. Answers worked out by the coach: ' + (ai.join(', ') || 'none') + '. Still blank: ' + (blank.join(', ') || 'none') + '. Choices look cut off: ' + (cut.join(', ') || 'none') + '. Duplicate numbers: ' + (dup.join(', ') || 'none') + '. Red marks: ' + (red.join(', ') || 'none') + '. Yellow marks: ' + (yel.join(', ') || 'none') + '. Student answered the count note: ' + (hit.cntAck || 'not yet') + '.');
        var asked = [].concat(m.missing || [], m.filled || [], m.open || [], m.cut || [], m.red || []).slice(0, 6);
        asked.forEach(function(n){ var q = qs.filter(function(x){ return x.n === n; })[0]; if (q) out.push('Q' + n + ': ' + String(q.stem || '').slice(0, 160) + ' | choices ' + (q.opts || []).map(function(o){ return o.k + ') ' + String(o.t).slice(0, 40); }).join('; ') + ' | answer ' + (q.ans || 'none') + (q.ai ? ' (coach)' : '')); });
      }
    }
    out.push('The PDF itself stays on the student\'s device, so the file cannot be checked from here.');
  }
  if (r.user_id){
    var since = new Date(new Date(r.ts) - 2 * 3600000).toISOString(), until = new Date(new Date(r.ts).getTime() + 600000).toISOString();
    var ev = await sb.from('sr_events').select('ts,feature,ok,status').eq('user_id', r.user_id).gte('ts', since).lte('ts', until).order('ts', { ascending:false }).limit(200);
    if (!ev.error){ var bad = (ev.data || []).filter(function(e){ return !e.ok; }); out.push('Calls in the 2 hours before: ' + (ev.data || []).length + ', failed: ' + bad.length + (bad.length ? ' (' + bad.slice(0, 6).map(function(e){ return e.feature + ' ' + e.status; }).join(', ') + ')' : '') + '.'); }
  }
  return out.join('\n');
}
async function ask(prompt){
  var tok = (await sb.auth.getSession()).data.session.access_token;
  var res = await fetch(CFG.SUPABASE_URL + '/functions/v1/resident', { method:'POST', headers:{ 'Content-Type':'application/json', apikey:CFG.SUPABASE_ANON_KEY, Authorization:'Bearer ' + tok },
    body:JSON.stringify({ input:[{ role:'user', content:prompt }], tier:'default', kind:'aux', feat:'other', where:'web', app:'sr' }) });
  if (!res.ok) throw new Error('status ' + res.status);
  var raw = await res.text(), text = '';
  raw.split('\n').forEach(function(l){ if (l.indexOf('data:') !== 0) return; try { var j = JSON.parse(l.slice(5).trim()); if (j.type === 'content_block_delta' && j.delta && j.delta.text) text += j.delta.text; } catch(e){} });
  return text || raw;
}
async function triage(r){
  var check = '';
  try { check = await backCheck(r); } catch(e){ check = 'Back-end check failed: ' + (e.message || e); }
  var meta = metaSafe(r); delete meta.ua;
  var prompt = 'You review reports sent to the team behind My Senior Resident, a study app for medical students (a reasoning coach for question banks, and an Exam Builder that turns practice exam PDFs into an exam portal). '
    + 'Give a first read of one report. Do not try to fix it. Say plainly whether you think it is a real problem in the app, using the back-end check below as evidence. If the check contradicts the report, say so. '
    + 'Reply with JSON only, no other text: {"category": one of ' + JSON.stringify(Object.keys(CATS)) + ', "verdict": one of ' + JSON.stringify(Object.keys(VERD)) + ', "severity": "high" | "medium" | "low", '
    + '"summary": one plain sentence on what the person reported, "impression": two or three plain sentences on what you think is going on and why, "checked": one or two sentences on what the back-end check confirmed or contradicted, "next": one short sentence on what the admin should look at first}.\n\n'
    + 'Sent by: ' + who(r) + '\nReport kind: ' + r.kind + '\nSource: ' + source(r) + '\nSent: ' + r.ts + '\nText: ' + String(r.body || '').slice(0, 3000) + '\nDetails: ' + JSON.stringify(meta).slice(0, 1500) + '\n\nBack-end check:\n' + (check || 'Nothing to check for this report.');
  var t = await ask(prompt), j = null;
  try { j = JSON.parse(t.slice(t.indexOf('{'), t.lastIndexOf('}') + 1)); } catch(e){}
  if (!j) j = { category:'other', verdict:'unsure', severity:'low', summary:String(r.body || '').slice(0, 140), impression:'The first read could not be parsed.', checked:'', next:'' };
  if (!CATS[j.category]) j.category = 'other'; if (!VERD[j.verdict]) j.verdict = 'unsure';
  j.facts = check; j.model = 'senior resident';
  var u = await sb.from('sr_feedback').update({ triage:j, triaged_at:new Date().toISOString() }).eq('id', r.id).select('id');
  r.triage = j; r.triaged_at = new Date().toISOString();
  if (u.error || !u.data || !u.data.length) r.triageUnsaved = true;
}
async function triageAll(force){
  var todo = ROWS.filter(function(r){ return !isQuote(r) && (force ? force === r.id : !r.triage); });
  for (var i = 0; i < todo.length; i++){
    BUSY = todo.length - i; render();
    try { await triage(todo[i]); } catch(e){ todo[i].triageErr = String(e.message || e); }
  }
  BUSY = 0; render();
}

/* ---------- admin actions: always by hand, and every change can be undone ---------- */
async function saveRow(r, patch, label){
  var hist = ((r.triage && r.triage.hist) || []).slice(-30);
  hist.push({ at:new Date().toISOString(), status:r.status || 'open', note:r.admin_note || '', what:label });
  var tri = Object.assign({}, r.triage || {}, { hist:hist });
  var u = await sb.from('sr_feedback').update(Object.assign({ triage:tri, reviewed_at:new Date().toISOString() }, patch)).eq('id', r.id).select('id');
  if (u.error || !u.data || !u.data.length){ alertBar('Could not save. ' + (u.error ? u.error.message : '')); return false; }
  Object.assign(r, patch); r.triage = tri; r.reviewed_at = new Date().toISOString();
  UNDO = { id:r.id, what:label }; render(); return true;
}
var UNDO = null;
async function setStatus(id, st){ var r = byId(id); if (!r || (r.status || 'open') === st) return; await saveRow(r, { status:st }, 'Status set to ' + (STAT[st] || st)); }
async function setNote(id, note){ var r = byId(id); if (!r || (r.admin_note || '') === note) return; await saveRow(r, { admin_note:note }, 'Note edited'); }
async function undo(id){
  var r = byId(id), hist = r && r.triage && r.triage.hist; if (!hist || !hist.length) return;
  var last = hist[hist.length - 1], tri = Object.assign({}, r.triage, { hist:hist.slice(0, -1) });
  var u = await sb.from('sr_feedback').update({ status:last.status, admin_note:last.note, triage:tri }).eq('id', id).select('id');
  if (u.error || !u.data || !u.data.length){ alertBar('Could not undo. ' + (u.error ? u.error.message : '')); return; }
  r.status = last.status; r.admin_note = last.note; r.triage = tri; UNDO = null; render();
}
function byId(id){ return ROWS.filter(function(x){ return x.id === +id; })[0]; }
function alertBar(t){ var b = document.getElementById('bar'); if (b){ b.textContent = t; b.hidden = false; } }

/* hand a report to Claude: a ready-to-paste brief, or a deeper look right here */
function claudeBrief(r){
  var t = r.triage || {};
  return 'Look into this report from My Senior Resident (repo asimi99/senior-resident, site myseniorresident.com).\n\n'
    + 'Report #' + r.id + ' from ' + who(r) + ', sent ' + r.ts + ', kind ' + r.kind + (r.meta && r.meta.code ? ', code ' + r.meta.code : '') + '\n'
    + 'What came in:\n' + (r.body || '(no text)') + '\n\nDetails sent with it:\n' + JSON.stringify(metaSafe(r), null, 1) + '\n'
    + (t.impression ? '\nFirst read: ' + t.impression + '\n' : '') + (t.checked ? 'Back-end check: ' + t.checked + '\n' : '') + (t.facts ? 'Raw facts:\n' + t.facts + '\n' : '') + (t.deep ? '\nEarlier deeper look:\n' + t.deep.text + '\n' : '')
    + (r.admin_note ? '\nMy notes: ' + r.admin_note + '\n' : '')
    + '\nFind the cause in the code. If it is a real bug: fix it, add a regression test, add a row to app/fixlog.md, push, and tell me in plain words what was wrong and what changed. If it is not a bug, tell me why. Do not change the report status yourself.';
}
async function copyBrief(id, btn){ var r = byId(id); if (!r) return; try { await navigator.clipboard.writeText(claudeBrief(r)); if (btn){ btn.textContent = 'Copied'; setTimeout(function(){ btn.textContent = 'Copy for Claude'; }, 1800); } } catch(e){ alertBar('Could not copy. Select the text in "Details" instead.'); } }
var SRCFILE = { exam_reading:'exam.js', exam_answers:'exam.js', exam_count:'exam.js', coach:'core.js', sign_in:'ui.js', billing:'ui.js', extension:'help.js', site:'help.js' };
async function deepLook(id){
  var r = byId(id); if (!r || r.deepBusy) return; r.deepBusy = true; OPEN[id] = true; render();
  try {
    if (!r.triage) await triage(r);
    var t = r.triage || {}, file = SRCFILE[t.category] || '', code = '';
    if (file){ try { code = (await (await fetch('./' + file + '?nc=' + Date.now(), { cache:'no-store' })).text()).slice(0, 120000); } catch(e){} }
    var prompt = 'You are debugging a web app called My Senior Resident from one report. Work out the most likely cause and the fix. Be concrete and plain. Do not invent code that is not shown.\n\n'
      + 'REPORT\n' + (r.body || '') + '\nDetails: ' + JSON.stringify(metaSafe(r)).slice(0, 2000) + '\nBack-end facts:\n' + (t.facts || 'none') + '\nFirst read: ' + (t.impression || '') + '\n'
      + (code ? '\nSOURCE OF ' + file + ' (live version):\n' + code : '')
      + '\n\nAnswer in plain English, under 250 words, with these headings on their own lines: Verdict (real bug, not a bug, or cannot tell), What is happening, Where in the code (function names), Suggested fix, How to confirm it is fixed.';
    var txt = await ask(prompt);
    t.deep = { text:txt.trim(), at:new Date().toISOString(), file:file };
    await sb.from('sr_feedback').update({ triage:t }).eq('id', r.id);
    r.triage = t;
  } catch(e){ alertBar('The deeper look failed: ' + (e.message || e)); }
  r.deepBusy = false; render();
}

/* ---------- view ---------- */
function cat(r){ return (r.triage && r.triage.category) || (r.triage ? 'other' : 'pending'); }
function verdict(r){ return (r.triage && r.triage.verdict) || 'pending'; }
function shown(){
  return ROWS.filter(function(r){
    if (F.status === 'open' && ['open', 'looking'].indexOf(r.status || 'open') < 0) return false;
    if (F.status && F.status !== 'open' && F.status !== 'all' && (r.status || 'open') !== F.status) return false;
    if (F.cat && cat(r) !== F.cat) return false;
    if (F.verdict && verdict(r) !== F.verdict) return false;
    if (F.src && source(r) !== F.src) return false;
    if (F.q){ var hay = (r.body + ' ' + JSON.stringify(r.meta || {}) + ' ' + JSON.stringify(r.triage || {}) + ' ' + (r.email || '') + ' ' + (r.admin_note || '')).toLowerCase(); if (hay.indexOf(F.q.toLowerCase()) < 0) return false; }
    return true;
  });
}
function chips(key, labels, getter){
  var base = ROWS.filter(function(r){ var keep = F[key]; F[key] = ''; var ok = shown().indexOf(r) >= 0; F[key] = keep; return ok; }), n = {};
  base.forEach(function(r){ var k = getter(r); n[k] = (n[k] || 0) + 1; });
  return '<button class="chip' + (F[key] ? '' : ' on') + '" data-f="' + key + '" data-v="">All <i>' + base.length + '</i></button>'
    + Object.keys(n).sort(function(a, b){ return n[b] - n[a]; }).map(function(k){ return '<button class="chip' + (F[key] === k ? ' on' : '') + '" data-f="' + key + '" data-v="' + esc(k) + '">' + esc(labels[k] || (k === 'pending' ? 'Not read yet' : k)) + ' <i>' + n[k] + '</i></button>'; }).join('');
}
function render(){
  var list = shown(), openN = ROWS.filter(function(r){ return ['open', 'looking'].indexOf(r.status || 'open') >= 0; }).length;
  var realN = ROWS.filter(function(r){ return ['open', 'looking'].indexOf(r.status || 'open') >= 0 && ['real', 'likely'].indexOf(verdict(r)) >= 0; }).length;
  var ur = UNDO && byId(UNDO.id);
  var h = (ur ? '<p class="undo">' + esc(UNDO.what) + ' on “' + esc(((ur.triage && ur.triage.summary) || ur.body || '').slice(0, 60)) + '”. <button class="lnk" data-undo="' + ur.id + '">Undo</button></p>' : '') + '<p id="bar" class="bar" hidden></p><div class="kpis"><div class="kpi"><b>' + ROWS.length + '</b><span>All reports</span></div><div class="kpi"><b>' + openN + '</b><span>Waiting on you</span></div><div class="kpi"><b>' + realN + '</b><span>Waiting, and look real</span></div><div class="kpi"><b>' + (BUSY ? BUSY : ROWS.filter(function(r){ return !r.triage; }).length) + '</b><span>' + (BUSY ? 'Being read now' : 'Without a first read') + '</span></div></div>';
  h += '<section class="filters"><div class="frow"><span>Status</span><button class="chip' + (F.status === 'open' ? ' on' : '') + '" data-f="status" data-v="open">Waiting on you</button><button class="chip' + (F.status === 'all' ? ' on' : '') + '" data-f="status" data-v="all">Everything</button>'
    + Object.keys(STAT).filter(function(k){ return k !== 'open'; }).map(function(k){ return '<button class="chip' + (F.status === k ? ' on' : '') + '" data-f="status" data-v="' + k + '">' + STAT[k] + '</button>'; }).join('') + '</div>'
    + '<div class="frow"><span>Area</span>' + chips('cat', CATS, cat) + '</div><div class="frow"><span>First read</span>' + chips('verdict', VERD, verdict) + '</div>'
    + '<div class="frow"><span>From</span>' + chips('src', { auto:'Automatic flag', student:'Student', helper:'Help chat' }, source) + '<input id="q" type="search" placeholder="Search reports" value="' + esc(F.q) + '"></div></section>';
  h += '<section class="list">' + (list.length ? list.map(row).join('') : '<p class="muted">Nothing here with these filters.</p>') + '</section>';
  var fy = document.activeElement && document.activeElement.id === 'q'; main.innerHTML = h;
  if (fy){ var q = document.getElementById('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
}
function row(r){
  var t = r.triage, o = OPEN[r.id], st = r.status || 'open', sev = t && t.severity;
  var h = '<article class="rep' + (o ? ' open' : '') + '"><button class="head" data-open="' + r.id + '"><span class="when">' + esc(fmt.format(new Date(r.ts))) + '</span>'
    + '<span class="sum"><b>' + esc(who(r)) + ':</b> ' + esc(t ? t.summary : String(r.body || '(no text)').slice(0, 140)) + '</span>'
    + (t ? '<span class="tag v-' + esc(t.verdict) + '">' + esc(VERD[t.verdict]) + '</span><span class="tag">' + esc(CATS[t.category] || t.category) + '</span>' + (sev === 'high' ? '<span class="tag v-real">High</span>' : '') : '<span class="tag">' + (isQuote(r) ? 'Quote request' : r.triageErr ? 'First read failed' : 'Not read yet') + '</span>')
    + '<span class="tag s-' + (STAT[st] ? st : 'open') + '">' + esc(STAT[st] || st) + '</span></button>';
  if (!o) return h + '</article>';
  h += '<div class="body"><div class="col"><h3>What came in</h3><p class="pre">' + esc(r.body || '(no text)') + (r.meta && r.meta.contact ? esc('\nName: ' + (r.meta.contact.name || '') + '\nPhone: ' + (r.meta.contact.phone || 'not given') + '\nMessage: ' + (r.meta.contact.message || '')) : '') + '</p><p class="muted sm">' + esc(r.kind) + ' · ' + esc(source(r)) + (r.email ? ' · ' + esc(r.email) : '') + (r.meta && r.meta.code ? ' · ' + esc(r.meta.code) : '') + '</p>'
    + '<details><summary>Details sent with it</summary><pre>' + esc(JSON.stringify(r.meta || {}, null, 1)) + '</pre></details></div>';
  h += '<div class="col"><h3>First read</h3>' + (t ? '<p>' + esc(t.impression) + '</p>' + (t.checked ? '<p><b>Back-end check.</b> ' + esc(t.checked) + '</p>' : '') + (t.next ? '<p><b>Look at first.</b> ' + esc(t.next) + '</p>' : '')
    + (t.facts ? '<details><summary>Raw facts checked</summary><pre>' + esc(t.facts) + '</pre></details>' : '') : '<p class="muted">' + esc(isQuote(r) ? 'Quote requests are not sent to the AI. Reply to the email above.' : r.triageErr || 'Not read yet.') + '</p>')
    + (t && t.deep ? '<h3>Deeper look</h3><p class="pre">' + esc(t.deep.text) + '</p>' : '')
    + '<p class="acts"><button class="chip" data-deep="' + r.id + '">' + (r.deepBusy ? 'Looking into it…' : t && t.deep ? 'Look again' : 'Look into it') + '</button><button class="chip" data-copy="' + r.id + '">Copy for Claude</button><button class="lnk" data-redo="' + r.id + '">Redo first read</button></p></div>';
  h += '<div class="col"><h3>Your call</h3><div class="stat">' + Object.keys(STAT).map(function(k){ return '<button class="chip' + (st === k ? ' on' : '') + '" data-st="' + k + '" data-id="' + r.id + '">' + STAT[k] + '</button>'; }).join('') + '</div>'
    + '<textarea data-note="' + r.id + '" rows="3" placeholder="Your notes">' + esc(r.admin_note || '') + '</textarea>' + (r.triage && r.triage.hist && r.triage.hist.length ? '<p><button class="lnk" data-undo="' + r.id + '">Undo: ' + esc(r.triage.hist[r.triage.hist.length - 1].what || 'last change') + '</button></p>' : '') + (r.reviewed_at ? '<p class="muted sm">Last changed ' + esc(fmt.format(new Date(r.reviewed_at))) + '</p>' : '') + '</div></div>';
  return h + '</article>';
}
main.addEventListener('click', function(e){
  var b = e.target.closest('button'); if (!b) return;
  if (b.dataset.f){ F[b.dataset.f] = b.dataset.v; render(); }
  else if (b.dataset.open){ OPEN[b.dataset.open] = !OPEN[b.dataset.open]; render(); }
  else if (b.dataset.st){ setStatus(+b.dataset.id, b.dataset.st); }
  else if (b.dataset.redo){ var id = +b.dataset.redo; triageAll(id); }
  else if (b.dataset.undo){ undo(+b.dataset.undo); }
  else if (b.dataset.copy){ copyBrief(+b.dataset.copy, b); }
  else if (b.dataset.deep){ deepLook(+b.dataset.deep); }
});
main.addEventListener('input', function(e){ if (e.target.id === 'q'){ F.q = e.target.value; render(); } });
main.addEventListener('change', function(e){ if (e.target.dataset.note) setNote(+e.target.dataset.note, e.target.value); });
document.getElementById('reload').onclick = load;
load();
