/* Private usage dashboard. Reads the usage log through row level security: only emails in sr_admins can see anything. */
var CFG = window.SR_CONFIG || {};
var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth:{ persistSession:true } });
var main = document.getElementById('main'), TZ = 'America/Winnipeg';
var FEAT = { coach:'Stem Coach questions', attending:'Paging the attending', followup:'Follow-up questions', checkother:'Own reasoning check', morehelp:'Need more help', split:'Splitting pasted text', exam_read:'Exam Builder: reading PDFs', exam_answers:'Exam Builder: reading answers', exam_explain:'Exam Builder: explanations', exam_parse:'Exam Builder: text PDFs', anki:'Anki cards', occlusion:'Image occlusion boxes', help:'Help chat', plan:'QBank planner', other:'Other' };
var SORT = { k:'cost', d:-1 }, DATA = null;
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
function $m(n){ return '$' + (n || 0).toFixed(n >= 100 ? 0 : 2); }
var fmtDay = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit' });
var fmtHW = new Intl.DateTimeFormat('en-US', { timeZone:TZ, hour:'numeric', hourCycle:'h23', weekday:'short' });
function local(ts){ var d = new Date(ts), p = fmtHW.formatToParts(d), h = 0, w = ''; p.forEach(function(x){ if (x.type === 'hour') h = +x.value % 24; if (x.type === 'weekday') w = x.value; }); return { day:fmtDay.format(d), h:h, w:w }; }
function ago(ts){ if (!ts) return 'never'; var m = (Date.now() - new Date(ts)) / 60000; return m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }

async function load(){
  main.innerHTML = '<p class="msg">Loading</p>';
  var s = (await sb.auth.getSession()).data.session;
  if (!s){ main.innerHTML = '<p class="msg">Sign in to the app first with your admin account, then come back.<br><a href="./#signin">Sign in</a></p>'; return; }
  var ad = await sb.from('sr_admins').select('email').limit(1);
  if (ad.error || !ad.data || !ad.data.length){ main.innerHTML = '<p class="msg">' + esc(s.user.email) + ' is not set up as an admin, or the usage tables have not been created yet.</p>'; return; }
  var days = +document.getElementById('range').value, since = new Date(Date.now() - days * 86400000);
  if (days === 1){ var t = new Date(); since = new Date(new Date(t.toLocaleString('en-US', { timeZone:TZ })).setHours(0, 0, 0, 0) - (new Date(t.toLocaleString('en-US', { timeZone:TZ })) - t)); }
  var ev = [], from = 0;
  for (;;){
    var r = await sb.from('sr_events').select('ts,user_id,email,name,plan,who,feature,surface,cost,tin,tout,ok,status').gte('ts', since.toISOString()).order('ts', { ascending:false }).range(from, from + 999);
    if (r.error){ main.innerHTML = '<p class="msg">Could not read the usage log: ' + esc(r.error.message) + '</p>'; return; }
    ev = ev.concat(r.data); if (r.data.length < 1000 || ev.length >= 50000) break; from += 1000;
  }
  var us = await sb.rpc('sr_admin_users'), fb = await sb.from('sr_feedback').select('ts,user_id,kind,body,email').gte('ts', since.toISOString()).order('ts', { ascending:false }).limit(200);
  DATA = { ev:ev, users:us.data || [], fb:(fb.data || []), days:days, since:since };
  render();
}

function render(){
  var D = DATA, ev = D.ev, ok = ev.filter(function(e){ return e.ok; });
  var spend = ok.reduce(function(a, e){ return a + (+e.cost || 0); }, 0);
  var today = fmtDay.format(new Date()), todaySpend = 0, byDay = {}, heat = {}, feats = {}, acc = {};
  ev.forEach(function(e){
    var L = local(e.ts), c = +e.cost || 0, key = e.user_id || 'guest';
    var a = acc[key] = acc[key] || { id:e.user_id, email:e.user_id ? e.email : '', name:e.user_id ? e.name : 'Signed out visitors', plan:e.plan, cost:0, calls:0, q:0, exam:0, limits:0, last:null, ext:0, web:0, dayCost:{}, hourExam:{} };
    if (!a.last || e.ts > a.last) a.last = e.ts;
    if (!e.ok){ if (e.status === 429) a.limits++; return; }
    if (L.day === today) todaySpend += c;
    var d = byDay[L.day] = byDay[L.day] || { cost:0, who:{} }; d.cost += c; d.who[e.who] = 1;
    heat[L.w + L.h] = (heat[L.w + L.h] || 0) + 1;
    var f = feats[e.feature] = feats[e.feature] || { n:0, cost:0 }; f.n++; f.cost += c;
    a.cost += c; a.calls++; if (e.feature === 'coach') a.q++; if (e.feature === 'exam_read') a.exam++;
    if (e.surface === 'ext') a.ext++; else a.web++;
    a.dayCost[L.day] = (a.dayCost[L.day] || 0) + c;
    var hk = L.day + L.h; if (e.feature === 'exam_read') a.hourExam[hk] = (a.hourExam[hk] || 0) + 1;
  });
  D.users.forEach(function(u){ var a = acc[u.id]; if (!a) acc[u.id] = a = { id:u.id, email:u.email, name:u.name, plan:'', cost:0, calls:0, q:0, exam:0, limits:0, last:null, ext:0, web:0, dayCost:{}, hourExam:{} }; a.email = u.email; a.name = u.name || a.name; a.joined = u.created_at; a.provider = u.provider; a.signin = u.last_sign_in_at; });
  var fbBy = {}; D.fb.forEach(function(f){ if (f.user_id) fbBy[f.user_id] = (fbBy[f.user_id] || 0) + 1; });
  var rows = Object.keys(acc).map(function(k){ var a = acc[k]; a.fb = fbBy[a.id] || 0; a.maxDay = Math.max.apply(null, [0].concat(Object.values(a.dayCost))); a.burst = Math.max.apply(null, [0].concat(Object.values(a.hourExam)));
    a.flags = []; if (a.maxDay > 3) a.flags.push($m(a.maxDay) + ' in one day'); if (a.burst > 26) a.flags.push('about ' + Math.round(a.burst / 13) + ' exams in one hour'); if (a.limits > 5) a.flags.push(a.limits + ' limit hits'); return a; });
  var active = rows.filter(function(a){ return a.calls; }).length, people = Object.keys(ok.reduce(function(o, e){ o[e.who] = 1; return o; }, {})).length;
  var since = D.since, signups = D.users.filter(function(u){ return new Date(u.created_at) >= since; }).length;
  var limits = ev.filter(function(e){ return !e.ok && e.status === 429; }).length;
  var last7 = 0; for (var i = 0; i < 7; i++){ var k = fmtDay.format(new Date(Date.now() - i * 86400000)); last7 += (byDay[k] || {}).cost || 0; }
  var now = new Date(), dim = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  var h = '<div class="kpis">'
    + kpi($m(spend), 'Spent in this range') + kpi($m(todaySpend), 'Spent today') + kpi($m(last7 / 7 * dim), 'Month at this pace')
    + kpi(people, 'People using it') + kpi(signups, 'New sign-ups') + kpi(D.users.length, 'Accounts in total')
    + kpi(active ? $m(spend / active) : '$0', 'Cost per active account') + kpi(limits, 'Times someone hit a limit') + '</div>';
  /* daily spend */
  var dk = []; for (var j = Math.min(D.days, 90) - 1; j >= 0; j--) dk.push(fmtDay.format(new Date(Date.now() - j * 86400000)));
  var mx = Math.max.apply(null, [0.01].concat(dk.map(function(k){ return (byDay[k] || {}).cost || 0; })));
  h += '<section><h2>Spend per day <small>hover a bar for the numbers</small></h2><div class="bars">' + dk.map(function(k){ var d = byDay[k] || { cost:0, who:{} }; return '<i style="height:' + Math.max(1, d.cost / mx * 100) + '%" data-t="' + k + ': ' + $m(d.cost) + ', ' + Object.keys(d.who).length + ' people"></i>'; }).join('') + '</div><div class="axis"><span>' + dk[0] + '</span><span>' + dk[dk.length - 1] + '</span></div></section>';
  /* heat map */
  var W = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], hm = 1; W.forEach(function(w){ for (var x = 0; x < 24; x++) hm = Math.max(hm, heat[w + x] || 0); });
  var heatH = '<div class="heat"><div></div>' + Array.from({ length:24 }, function(_, x){ return '<div>' + (x % 3 ? '' : (x === 0 ? '12a' : x < 12 ? x + 'a' : x === 12 ? '12p' : (x - 12) + 'p')) + '</div>'; }).join('');
  W.forEach(function(w){ heatH += '<div>' + w + '</div>'; for (var x = 0; x < 24; x++){ var v = heat[w + x] || 0; heatH += '<div class="c" title="' + w + ' ' + x + ':00, ' + v + ' AI calls" style="opacity:' + (v ? 0.12 + 0.88 * v / hm : 0.04) + '"></div>'; } });
  /* features */
  var fk = Object.keys(feats).sort(function(a, b){ return feats[b].cost - feats[a].cost; }), fm = Math.max.apply(null, [0.0001].concat(fk.map(function(k){ return feats[k].cost; })));
  h += '<div class="two"><section><h2>When people study <small>Winnipeg time</small></h2>' + heatH + '</div></section><section><h2>Features <small>by cost</small></h2>'
    + (fk.length ? fk.map(function(k){ return '<div class="hbar"><span>' + esc(FEAT[k] || k) + '</span><i style="width:' + Math.max(2, feats[k].cost / fm * 100) + '%"></i><em>' + feats[k].n + ' · ' + $m(feats[k].cost) + '</em></div>'; }).join('') : '<p class="muted">Nothing yet.</p>') + '</section></div>';
  /* accounts */
  var cols = [['name','Name'],['email','Email'],['plan','Plan'],['joined','Signed up'],['last','Last active'],['q','Coached',1],['exam','Exam reads',1],['calls','AI calls',1],['limits','Limit hits',1],['fb','Feedback',1],['cost','Cost',1]];
  rows.sort(function(a, b){ var x = a[SORT.k], y = b[SORT.k]; if (x == null) x = ''; if (y == null) y = ''; return (x > y ? 1 : x < y ? -1 : 0) * SORT.d; });
  h += '<section><h2>Accounts <small>' + rows.length + ' · click a heading to sort · flagged rows are highlighted</small></h2><table><thead><tr>' + cols.map(function(c){ return '<th data-k="' + c[0] + '"' + (c[2] ? ' class="n"' : '') + '>' + c[1] + (SORT.k === c[0] ? (SORT.d > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('') + '<th>Where</th><th>Flags</th></tr></thead><tbody>'
    + rows.map(function(a){ return '<tr' + (a.flags.length ? ' class="flag"' : '') + '><td>' + esc(a.name || '') + '</td><td>' + esc(a.email || '') + '</td><td><span class="tag">' + esc(a.plan || 'free') + '</span></td><td>' + (a.joined ? fmtDay.format(new Date(a.joined)) : '') + '</td><td>' + ago(a.last) + '</td><td class="n">' + a.q + '</td><td class="n">' + a.exam + '</td><td class="n">' + a.calls + '</td><td class="n">' + a.limits + '</td><td class="n">' + a.fb + '</td><td class="n"><b>' + $m(a.cost) + '</b></td><td>' + (a.ext && a.web ? 'both' : a.ext ? 'extension' : a.web ? 'website' : '') + '</td><td>' + a.flags.map(function(f){ return '<span class="tag r">' + esc(f) + '</span>'; }).join(' ') + '</td></tr>'; }).join('') + '</tbody></table></section>';
  /* feedback */
  h += '<section><h2>Feedback <small>' + D.fb.length + ' in this range</small></h2>' + (D.fb.length ? D.fb.slice(0, 60).map(function(f){ return '<div class="fb"><b>' + esc(f.email || (acc[f.user_id] || {}).email || 'Signed out') + '</b> <span class="muted">' + esc(f.kind || '') + ' · ' + ago(f.ts) + '</span><p>' + esc(f.body || '') + '</p></div>'; }).join('') : '<p class="muted">None yet.</p>') + '</section>';
  h += '<p class="muted">Costs are estimates from token counts. Your Anthropic console shows the real bill. Question text and replies are never logged.</p>';
  main.innerHTML = h;
}
function kpi(v, l){ return '<div class="kpi"><b>' + v + '</b><span>' + l + '</span></div>'; }
document.addEventListener('click', function(e){ var t = e.target.closest('th[data-k]'); if (!t || !DATA) return; var k = t.dataset.k; SORT = { k:k, d:SORT.k === k ? -SORT.d : (/^(name|email|plan)$/.test(k) ? 1 : -1) }; render(); });
document.getElementById('range').addEventListener('change', load);
document.getElementById('reload').addEventListener('click', load);
load();
