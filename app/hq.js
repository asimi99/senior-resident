/* launch: new-user counts start here. Accounts made before stay listed. */
var HIDDEN = {}, ADMIN_IDS = {}, TAB = 'users', TODO_HTML = '', SITE_HTML = '', FX = 1.37;
var LAUNCH = new Date('2026-12-03T17:25:00Z');
/* running total: everything on the Anthropic console from day 1 up to BILL_AT (US dollars), plus every AI reply logged since */
var BILL_USD = 66.35, BILL_AT = '2026-12-03T16:09:00Z';   // went live 11:25 a.m. Winnipeg
/* Admin HQ. One live page: accounts, new sign-ups, usage, feedback, exams, versions, to-do lists.
   Reads through row level security, so only emails in sr_admins see anything. Updates are pushed live, with a 30 second refresh as a backup. */
var CFG = window.SR_CONFIG || {};
var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth:{ persistSession:true } });
var main = document.getElementById('main'), TZ = 'America/Winnipeg';
var D = null, SORT = { k:'last', d:-1 }, Q = '', SEEN = null, LIVE = 'connecting', TIMER = null, FIRST = true, VER = null;
var FEAT = { coach:'Stem Coach questions', attending:'Paging the attending', followup:'Follow-ups', checkother:'Own reasoning check', morehelp:'Need more help', split:'Splitting pasted text', exam_read:'Exam: reading PDFs', exam_answers:'Exam: reading answers', exam_explain:'Exam: explanations', exam_parse:'Exam: text PDFs', anki:'Anki cards', occlusion:'Image occlusion', help:'Help chat', plan:'Study plan', other:'Other' };
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
function $m(n){ return '$' + (n || 0).toFixed(n >= 100 ? 0 : 2); }
var fDay = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit' });
var fShort = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, month:'short', day:'numeric' });
var fTime = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, hour:'numeric', minute:'2-digit' });
function ago(ts){ if (!ts) return 'never'; var m = (Date.now() - new Date(ts)) / 60000; return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function when(ts){ return fDay.format(new Date(ts)) === fDay.format(new Date()) ? fTime.format(new Date(ts)) : fShort.format(new Date(ts)) + ', ' + fTime.format(new Date(ts)); }
function summarise(ev){
  var u = {}, d = {}, f = {}, today = fDay.format(new Date()), tw = {}, tc = 0, wk = {}, sp = 0, fails = [];
  ev.forEach(function(e){ var dk = fDay.format(new Date(e.ts)), c = +e.cost || 0;
    if (e.user_id){ var a = u[e.user_id] = u[e.user_id] || { id:e.user_id, cost:0, calls:0, q:0, reads:0, fails:0, limits:0, today:0, last:null }; if (!a.last || e.ts > a.last) a.last = e.ts; if (Date.now() - new Date(e.ts) < 7 * 864e5) wk[e.user_id] = 1;
      if (!e.ok){ a.fails++; if (e.status === 429) a.limits++; } else { a.cost += c; a.calls++; if (e.feature === 'coach') a.q++; if (e.feature === 'exam_read') a.reads++; if (dk === today) a.today += c; } }
    if (!e.ok){ if (Date.now() - new Date(e.ts) < 864e5) fails.push(e); return; }
    sp += c; if (dk === today){ tc += c; tw[e.who] = 1; }
    var x = d[dk] = d[dk] || { day:dk, cost:0, people:{}, calls:0 }; x.cost += c; x.people[e.who] = 1; x.calls++;
    var y = f[e.feature] = f[e.feature] || { feature:e.feature, n:0, cost:0 }; y.n++; y.cost += c; });
  return { users:Object.values(u), days:Object.values(d).map(function(x){ x.people = Object.keys(x.people).length; return x; }), feats:Object.values(f), today:{ cost:tc, people:Object.keys(tw).length }, week_active:Object.keys(wk).length, spend:sp, fails24:fails.slice(0, 40), fails24n:fails.length, partial:true };
}

var SURVEY = [], SV_NAMES = {};
function surveyHTML(){
  if (!SURVEY.length) return '<section id="survey"><h2>Survey answers</h2><p class="muted">No answers yet.</p></section>';
  var sum = 0, n = 0; SURVEY.forEach(function(h){ var m = h.meta || {}; if (m.r){ sum += m.r; n++; } });
  return '<section id="survey"><h2>Survey answers <small>' + SURVEY.length + ' in' + (n ? ', average ' + (sum / n).toFixed(1) + ' out of 5' : '') + '</small></h2>' + SURVEY.map(function(h){ var m = h.meta || {}, who = SV_NAMES[m.u] || 'Someone without a link';
    var used = (m.used || []).join(', ') + (m.usedOther ? ' (' + m.usedOther + ')' : '');
    return '<div class="fi"><span class="tag' + (m.r && m.r <= 2 ? ' r' : '') + '">' + (m.r ? m.r + ' / 5' : 'No rating') + '</span><span class="ft"><b>' + esc(who) + '</b>' + (used ? '<br><span class="muted sm">Used: ' + esc(used) + '</span>' : '') + (m.fix ? '<br>Fix or add first: ' + esc(m.fix) : '') + (m.rec ? '<br><span class="muted sm">Would recommend: ' + esc(m.rec) + (m.recOther ? ' (' + esc(m.recOther) + ')' : '') + '</span>' : '') + '</span><span class="muted sm">' + ago(h.ts) + '</span></div>'; }).join('') + '</section>';
}
/* the database hands back at most 1000 rows per request: read big tables a page at a time, or HQ silently stops at the 1000th row */
async function pg(b, max){ var out = [], i = 0; for (;;){ var r = await b.range(i, i + 999); if (r.error) return out.length ? { data:out } : r; out = out.concat(r.data || []); if (!r.data || r.data.length < 1000 || out.length >= max) return { data:out.slice(0, max) }; i += 1000; } }
async function load(){
  if (FIRST) main.innerHTML = '<p class="msg">Loading</p>';
  var s = (await sb.auth.getSession()).data.session;
  if (!s){ main.innerHTML = '<p class="msg">Sign in to the app with your admin account in this browser, then come back.<br><a href="./#signin">Sign in</a></p>'; return; }
  var ad = await sb.from('sr_admins').select('email');
  if (ad.error || !ad.data || !ad.data.length){ main.innerHTML = '<p class="msg">' + esc(s.user.email) + ' is not set up as an admin.</p>'; return; }
  var res = await Promise.all([
    sb.rpc('sr_admin_summary', { days:30 }),
    sb.rpc('sr_admin_users'),
    sb.from('sr_feedback').select('id,ts,user_id,kind,body,email,meta,status,triage').order('ts', { ascending:false }).limit(500),
    sb.rpc('sr_admin_exams'),
    sb.from('sr_profiles').select('user_id,plan,current_period_end'),
    sb.from('sr_admin_todo').select('*').order('pos'),
    sb.rpc('sr_admin_traffic', { days:7 }),
    sb.from('sr_bill').select('day,usd,as_of'),
    pg(sb.from('sr_events').select('ts,who,feature,ok,surface,user_id,cost').gte('ts', BILL_AT).order('ts', { ascending:true }).limit(20000), 20000),
    pg(sb.from('sr_hits').select('ts,vid,target').eq('ev', 'nokey').gte('ts', LAUNCH.toISOString()).limit(5000), 5000),
    pg(sb.from('sr_events').select('ts,who,user_id,feature,ok,status,cost').eq('surface', 'ext').gte('ts', LAUNCH.toISOString()).order('ts', { ascending:false }).limit(10000), 10000),
    pg(sb.from('sr_hits').select('ts,vid,ev').eq('surface', 'ext').gte('ts', LAUNCH.toISOString()).limit(20000), 20000),
    sb.rpc('sr_admin_emails'),
    pg(sb.from('stemcoach_history').select('*').limit(10000), 10000),
    pg(sb.from('sr_events').select('user_id,who,feature').in('feature', ['anki', 'occlusion']).eq('ok', true).gte('ts', new Date(Date.now() - 30 * 864e5).toISOString()).limit(10000), 10000),
    pg(sb.from('sr_hits').select('vid,meta').eq('ev', 'case_done').gte('ts', LAUNCH.toISOString()).limit(10000), 10000),
    pg(sb.from('sr_hits').select('ts,vid,surface').gte('ts', LAUNCH.toISOString()).limit(50000), 50000),
    pg(sb.from('sr_hits').select('ts,vid,surface,page,meta').gte('ts', new Date(Date.now() - 150000).toISOString()).order('ts', { ascending:false }).limit(5000), 5000),
    pg(sb.from('sr_exams').select('user_id,updated_at').gte('updated_at', new Date(Date.now() - 14 * 864e5).toISOString()).limit(2000), 2000),
    pg(sb.from('sr_hits').select('ts,vid,surface,meta').not('meta->u', 'is', null).gte('ts', new Date(Date.now() - 14 * 864e5).toISOString()).order('ts', { ascending:false }).limit(20000), 20000),
    sb.from('sr_hits').select('ts,vid,meta').eq('ev', 'survey').order('ts', { ascending:false }).limit(500),
    sb.from('sr_events').select('ts,who,feature,surface').is('user_id', null).gte('ts', new Date(Date.now() - 6 * 60000).toISOString()).order('ts', { ascending:false }).limit(200)
  ]);
  var S = res[0].data, setup = !!res[0].error;
  if (setup){   // before the setup SQL runs: a light read of the latest usage only
    var ev = (await sb.from('sr_events').select('ts,user_id,email,who,feature,cost,ok,status').order('ts', { ascending:false }).limit(3000)).data || [];
    S = summarise(ev);
  }
  /* admin accounts (the owner's own sign-ins) are not users: left out of every count, list and cost */
  var adm = {}; (ad.data || []).forEach(function(a){ adm[String(a.email || '').toLowerCase()] = 1; });
  var hid = {}; try { (JSON.parse(localStorage.getItem('hq_hidden') || '[]')).forEach(function(x){ hid[String(x).toLowerCase()] = 1; }); } catch (z) {}
  HIDDEN = hid;
  var allU = (res[1].data || []).filter(function(u){ return !hid[u.id] && !hid[String(u.email || '').toLowerCase()]; }), admIds = {}; allU.forEach(function(u){ if (adm[String(u.email || '').toLowerCase()]) admIds[u.id] = 1; });
  ADMIN_IDS = admIds;
  D = { S:S, setup:setup, users:allU.filter(function(u){ return !admIds[u.id]; }), fb:(res[2].data || []), exams:res[3].error ? [] : (res[3].data || []), prof:(res[4].data || []), todo:res[5].error ? null : (res[5].data || []), me:s.user, at:new Date(), T:res[6].error ? null : res[6].data, bill:res[7].error ? [] : (res[7].data || []), allEv:res[8].error ? [] : (res[8].data || []).filter(function(e){ return !hid[e.who]; }), launchEv:(res[8].data || []).filter(function(e){ return !hid[e.who] && new Date(e.ts) >= LAUNCH; }), surfHits:res[16] && !res[16].error ? (res[16].data || []) : [], liveHits:res[17] && !res[17].error ? (res[17].data || []) : [], exSaves:res[18] && !res[18].error ? (res[18].data || []) : [], seenHits:res[19] && !res[19].error ? (res[19].data || []) : [], emails:res[12] && !res[12].error ? (res[12].data || []) : null, hist:res[13] && !res[13].error ? (res[13].data || []) : [], ankiEv:res[14] && !res[14].error ? (res[14].data || []) : [], cases:res[15] && !res[15].error ? (res[15].data || []) : [], extEv:res[10] && !res[10].error ? (res[10].data || []).filter(function(e){ return !hid[e.who]; }) : [], extHits:res[11] && !res[11].error ? (res[11].data || []) : [], nokey:res[9] && !res[9].error ? (res[9].data || []) : [], anon:(res[8].data || []).filter(function(e){ return !hid[e.who] && !e.user_id && new Date(e.ts) >= LAUNCH; }) };
  D.guestEv = res[res.length - 1] && !res[res.length - 1].error ? (res[res.length - 1].data || []) : [];
  SURVEY = res[20].error ? [] : (res[20].data || []); SV_NAMES = {}; (res[1].data || []).forEach(function(u){ SV_NAMES[u.id] = u.name || u.email; });
  if (!VER) loadVersions();
  render(); FIRST = false;
}

/* versions: what the live site is serving right now, plus recent changes */
async function loadVersions(){
  VER = { files:{}, ext:'', fixes:[], commits:[] };
  try { var h = await (await fetch('./index.html?nc=' + Date.now(), { cache:'no-store' })).text(); (h.match(/(\w+)\.(js|css)\?v=(\d+)/g) || []).forEach(function(m){ var p = m.match(/(\w+)\.(js|css)\?v=(\d+)/); VER.files[p[1] + '.' + p[2]] = p[3]; }); } catch(e){}
  try { VER.ext = (await (await fetch('../extension/senior-resident/manifest.json?nc=' + Date.now(), { cache:'no-store' })).json()).version; } catch(e){}
  try { var md = await (await fetch('./fixlog.md?nc=' + Date.now(), { cache:'no-store' })).text(), area = '';
    md.split('\n').forEach(function(l){ var a = l.match(/^##\s+(.*)/); if (a) area = a[1]; var c = l.split('|').map(function(x){ return x.trim(); }); if (c.length >= 6 && /^\d{4}-/.test(c[1])) VER.fixes.push({ area:area, date:c[1], what:c[2], fix:c[4] }); }); } catch(e){}
  try { var r = await fetch('https://api.github.com/repos/asimi99/senior-resident/commits?per_page=12'); if (r.ok) VER.commits = (await r.json()).map(function(c){ return { ts:c.commit.author.date, msg:c.commit.message.split('\n')[0], sha:c.sha.slice(0, 7) }; }); } catch(e){}
  render();
}

function render(){
  if (!D) return;
  var S = D.S || {}, today = fDay.format(new Date()), wk = Date.now() - 7 * 86400000;
  var plans = {}; D.prof.forEach(function(p){ plans[p.user_id] = p.plan; });
  var acc = {};
  D.users.forEach(function(u){ acc[u.id] = { id:u.id, email:u.email, name:u.name, provider:u.provider, joined:u.created_at, signin:u.last_sign_in_at, plan:plans[u.id] || 'beta', cost:0, today:0, q:0, reads:0, calls:0, fails:0, limits:0, last:null, exams:0, fb:0 }; });
  (S.users || []).forEach(function(x){ var a = acc[x.id]; if (!a) return; a.cost = +x.cost || 0; a.today = +x.today || 0; a.q = +x.q || 0; a.reads = +x.reads || 0; a.calls = +x.calls || 0; a.fails = +x.fails || 0; a.limits = +x.limits || 0; a.last = x.last; });
  var byDay = {}; (S.days || []).forEach(function(x){ byDay[x.day] = x; });
  var feats = {}; (S.feats || []).forEach(function(x){ feats[x.feature] = { n:+x.n, cost:+x.cost || 0 }; });
  var fails24 = S.fails24 || [], spendToday = (S.today || {}).cost || 0, spend30 = S.spend || 0;
  D.exams.forEach(function(x){ if (acc[x.user_id]) acc[x.user_id].exams++; });
  D.fb.forEach(function(f){ if (f.user_id && acc[f.user_id]) acc[f.user_id].fb++; });
  (D.hist || []).forEach(function(h0){ var a = acc[h0.user_id]; if (a) a.steps = (a.steps || 0) + (+h0.answered || 0); });
  (D.ankiEv || []).forEach(function(e){ var a = acc[e.user_id]; if (a) a.anki = (a.anki || 0) + 1; });
  var rows = Object.keys(acc).map(function(k){ return acc[k]; });
  var post = function(u){ return new Date(u.created_at) >= LAUNCH; };
  var newToday = D.users.filter(function(u){ return post(u) && fDay.format(new Date(u.created_at)) === today; }), new7 = D.users.filter(function(u){ return post(u) && new Date(u.created_at) > wk; }), newL = D.users.filter(post);
  var openFb = D.fb.filter(function(f){ return ['open', 'looking'].indexOf(f.status || 'open') >= 0; });
  var realFb = openFb.filter(function(f){ return f.triage && ['real', 'likely'].indexOf(f.triage.verdict) >= 0; });
  var activeWeek = S.week_active || 0;

  var P = { users:'', cost:'', reports:'', exams:'', traffic:'' };
  var h = (D.setup ? '<p class="bar">Setup is not finished. Run the HQ setup in Supabase to see full 30-day totals, the exam table and the to-do lists.</p>' : '') + '<div class="kpis">'
    + kpi(D.users.length, 'Accounts', newToday.length ? '+' + newToday.length + ' today' : '', '', '#accounts') + kpi(newL.length, 'New since launch', new7.length + ' in the last 7 days', '', '#signups')
    + kpi(anonList().length, 'Free tries, no account', 'since launch', '', '#freetries')
    + kpi((S.today || {}).people || 0, 'Using it today', '', '', '#accounts') + kpi(activeWeek, 'Active this week', '', '', '#accounts')
    + '</div>'; P.cost = '<div class="kpis">' + launchCostKPI() + startCostKPI() + '</div>';
  P.reports = '<div class="kpis">' + kpi(openFb.length, 'Reports waiting on you', realFb.length ? realFb.length + ' look real' : '', realFb.length ? 'r' : '', 'feedback.html') + '</div>'; P.exams = '<div class="kpis">' + kpi(D.exams.filter(function(x){ return !ADMIN_IDS[x.user_id]; }).length, 'Exams saved', '', '', '#exams') + noKeyKPIs() + '</div>';

  /* live feed */
  var feed = [];
  D.users.filter(post).forEach(function(u){ feed.push({ uid:u.id, ts:u.created_at, t:'signup', h:'<b>' + esc(u.name || u.email) + '</b> signed up' + (u.provider && u.provider !== 'email' ? ' with ' + esc(u.provider) : '') }); });
  D.fb.slice(0, 60).forEach(function(f){ var a = ADMIN_IDS[f.user_id] ? { name:'Me' } : (acc[f.user_id] || {}); feed.push({ fb:1, ts:f.ts, t:'fb', h:'<b>' + esc(a.name || f.email || 'Someone') + '</b> ' + (f.meta && f.meta.auto ? 'triggered a flag' : 'sent a report') + ': ' + esc((f.triage && f.triage.summary) || String(f.body || '').slice(0, 110)) }); });
  D.exams.slice(0, 60).forEach(function(x){ var a = ADMIN_IDS[x.user_id] ? { name:'Me' } : (acc[x.user_id] || {}); feed.push({ uid:x.user_id, ts:x.updated_at, t:'exam', h:'<b>' + esc(a.name || a.email || 'Someone') + '</b> saved <i>' + esc(x.title) + '</i> (' + x.n + ' questions)' }); });
  /* 429 = someone used up their allowance (a free try or the daily limit). Not a bug: shown as "Hit the limit". Anything else is a real error and becomes an automatic ticket. */
  var whoAt = {}; (D.allEv || []).forEach(function(x){ whoAt[Math.round(new Date(x.ts) / 1000)] = x.who; });
  fails24 = fails24.filter(function(e){ if (!e.who) e.who = whoAt[Math.round(new Date(e.ts) / 1000)] || ''; return !HIDDEN[e.who]; });
  fails24.slice(0, 40).forEach(function(e){ var a = ADMIN_IDS[e.user_id] ? { name:'Me' } : (acc[e.user_id] || {}), who = a.name || e.email || (e.user_id ? 'A student' : 'A visitor without an account');
    if (+e.status === 429) feed.push({ uid:e.user_id, who:e.who, at:e.ts, ts:e.ts, t:'limit', h:'<b>' + esc(who) + '</b> ' + (e.user_id ? 'hit the daily limit on ' : 'used up the free try and wanted more on ') + esc(FEAT[e.feature] || e.feature) });
    else feed.push({ uid:e.user_id, who:e.who, at:e.ts, ts:e.ts, t:'fail', h:'<b>' + esc(who) + '</b>: ' + esc(FEAT[e.feature] || e.feature) + ' broke. A ticket was opened in Feedback' }); });
  anonList().forEach(function(x){ feed.push({ who:x.who, ts:x.first, t:'free', h:'<b>Someone</b> tried it free on the ' + (x.surf.Extension ? 'extension' : 'web') + (x.q ? ', ' + x.q + ' question' + (x.q > 1 ? 's' : '') + ' so far' : '') }); });
  feed.sort(function(a, b){ return a.ts < b.ts ? 1 : -1; }); feed = feed.slice(0, 40);
  var lastSeen = SEEN; SEEN = feed.length ? feed[0].ts : SEEN;
  var tl = { signup:'Sign-up', fb:'Report', exam:'Exam', fail:'Error', limit:'Hit the limit', free:'Free try' };
  h += '<div class="two"><section><h2>Live feed <small>newest first</small></h2><div class="feed">' + (feed.length ? feed.map(function(f){ return '<div class="fi go' + (lastSeen && f.ts > lastSeen ? ' new' : '') + '" role="button" tabindex="0"' + (f.fb ? ' data-fbgo="1"' : '') + (f.uid ? ' data-uid="' + esc(f.uid) + '"' : '') + (f.who ? ' data-who="' + esc(f.who) + '"' : '') + (f.at ? ' data-at="' + esc(f.at) + '"' : '') + '><span class="tag t-' + f.t + '">' + tl[f.t] + '</span><span class="ft">' + f.h + '</span><span class="muted sm">' + ago(f.ts) + '</span></div>'; }).join('') : '<p class="muted">Nothing yet.</p>') + '</div></section>';

  /* to-dos */
  h += '<section id="freetries"><h2>Free tries without an account <small>since launch, one row per device, no personal info</small></h2>' + anonHTML() + '</section>' + '</div>';

  /* free tries */
  TODO_HTML = '<section><h2>To-do <small>edits save instantly</small></h2>' + (D.todo ? todoHTML() : '<p class="muted">To-do lists are not set up yet. ' + esc(D.todoErr || '') + '</p>') + '</section>';

  /* new users */
  h += '<section id="signups"><h2>New sign-ups <small>last 7 days</small></h2>' + (new7.length ? '<table><tbody>' + new7.map(function(u){ var a = acc[u.id]; return '<tr class="go" data-uid="' + esc(u.id) + '"><td>' + liveDot(a) + '<b>' + esc(u.name || '') + '</b><br><span class="muted sm">' + esc(u.email) + '</span></td><td>' + esc(u.provider || '') + '</td><td>' + when(u.created_at) + '</td><td class="n">' + (a.calls ? a.calls + ' AI replies · ' + a.exams + ' exams' : '<span class="muted">not used yet</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No new sign-ups this week.</p>') + '</section>';

  /* feedback */
  P.reports += '<section id="reports"><h2>Reports waiting on you <small><a href="feedback.html">open the Feedback portal</a></small></h2>' + (openFb.length ? openFb.slice(0, 10).map(function(f){ var t = f.triage; return '<div class="fi"><span class="tag' + (t && ['real', 'likely'].indexOf(t.verdict) >= 0 ? ' r' : '') + '">' + esc(t ? ({ real:'Looks real', likely:'Probably real', unsure:'Unsure', not:'Probably not', expected:'As intended' })[t.verdict] || t.verdict : 'No first read') + '</span><span class="ft"><b>' + esc((acc[f.user_id] || {}).name || (acc[f.user_id] || {}).email || f.email || 'Signed-out visitor') + ':</b> ' + esc((t && t.summary) || String(f.body || '').slice(0, 140)) + '<span class="racts"><button type="button" class="lnk" data-copy="' + f.id + '">Copy for Claude</button><a href="feedback.html#r=' + f.id + '&go=1">Look into it</a><a href="feedback.html#r=' + f.id + '">Open</a></span></span><span class="muted sm">' + ago(f.ts) + '</span></div>'; }).join('') : '<p class="muted">Nothing waiting.</p>') + '</section>' + surveyHTML();

  /* spend and features */
  var dk = []; for (var j = 29; j >= 0; j--) dk.push(fDay.format(new Date(Date.now() - j * 86400000)));
  var mx = Math.max.apply(null, [1].concat(dk.map(function(k){ return +(byDay[k] || {}).people || 0; })));
  var fk = Object.keys(feats).sort(function(a, b){ return feats[b].n - feats[a].n; }), fm = Math.max.apply(null, [1].concat(fk.map(function(k){ return feats[k].n; })));
  P.cost += costPeopleHTML(rows);
  P.cost += '<div class="two"><section id="spend"><h2>People per day <small>last 30 days, hover for numbers</small></h2><div class="bars">' + dk.map(function(k){ var d = byDay[k] || { cost:0, people:0, calls:0 }; return '<i style="height:' + Math.max(1, (+d.people || 0) / mx * 100) + '%" data-t="' + k + ': ' + (d.people || 0) + ' people, ' + (d.calls || 0) + ' AI replies"></i>'; }).join('') + '</div><div class="axis"><span>' + dk[0] + '</span><span>today</span></div></section>'
    + '<section><h2>What people use <small>30 days, by number of AI replies</small></h2>' + (fk.length ? fk.map(function(k){ return '<div class="hbar"><span>' + esc(FEAT[k] || k) + '</span><i style="width:' + Math.max(2, feats[k].n / fm * 100) + '%"></i><em>' + feats[k].n + '</em></div>'; }).join('') : '<p class="muted">No usage yet.</p>') + '</section></div>';

  /* traffic */
  var T = D.T;
  if (T){
    var tt = T.totals || {}, fu = T.funnel || {}, pct = function(a, b){ return b ? Math.round(a / b * 100) + '%' : '-'; };
    var lbl = { site:'Website', app:'Web app', ext:'Extension' };
    var tab = function(rows, cols){ return rows && rows.length ? '<table><thead><tr>' + cols.map(function(c){ return '<th' + (c[2] ? ' class="n"' : '') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function(r){ return '<tr>' + cols.map(function(c){ var v = r[c[0]]; if (c[0] === 'surface') v = lbl[v] || v; return '<td' + (c[2] ? ' class="n"' : '') + '>' + esc(v == null ? '' : v) + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing yet.</p>'; };
    P.traffic += '<section><h2>Traffic <small>last 7 days · anonymous usage only</small></h2><div class="kpis">'
      + kpi(tt.live || 0, 'On the site right now') + kpi(tt.today || 0, 'Visitors today') + kpi(tt.visitors || 0, 'Visitors this week', (tt.new || 0) + ' first-time') + kpi(tt.views || 0, 'Pages viewed', (tt.clicks || 0) + ' clicks')
      + '</div><div class="funnel">' + [['Saw the website', fu.site], ['Clicked something there', fu.clicked, pct(fu.clicked, fu.site)], ['Opened the app or extension', fu.app], ['Signed in', fu.signed, pct(fu.signed, fu.app)]].map(function(x){ return '<div><b>' + (x[1] || 0) + '</b><span>' + x[0] + (x[2] ? ' · ' + x[2] : '') + '</span></div>'; }).join('<i>›</i>') + '</div>'
      + '<div class="two"><div><h3>First thing people click</h3>' + tab(T.first, [['surface','Where'],['page','Page'],['target','First click'],['n','Times',1],['secs','Seconds in',1]]) + '</div>'
      + '<div><h3>Most clicked</h3><div class="scroll">' + tab(T.clicks, [['surface','Where'],['target','Button or link'],['n','Clicks',1],['people','People',1]]) + '</div></div></div>'
      + '<div class="two"><div><h3>Pages and screens</h3>' + tab(T.pages, [['surface','Where'],['page','Page'],['visitors','People',1],['views','Views',1],['secs','Avg seconds',1],['scroll','Scrolled %',1]]) + '</div>'
      + '<div><h3>Where they came from</h3>' + tab(T.refs, [['source','Source'],['visitors','People',1]]) + '<h3>Devices</h3>' + tab(T.devices, [['dev','Device'],['os','System'],['br','Browser'],['visitors','People',1]]) + '<h3>By surface</h3>' + tab(T.surfaces, [['surface','Where'],['visitors','People',1],['views','Views',1]])
      + ((T.errors || []).length ? '<h3>App errors</h3>' + tab(T.errors, [['surface','Where'],['target','Error'],['src','File'],['n','Times',1]]) : '') + '</div></div></section>';
  } else P.traffic += '<section><h2>Traffic</h2><p class="muted">Traffic tracking is not set up yet.</p></section>';

  /* accounts */
  var cols = [['name','Name'],['provider','Sign-in'],['plan','Plan'],['joined','Signed up'],['last','Last active'],['q','Coached',1],['steps','Steps',1],['anki','Anki cards',1],['reads','Exam reads',1],['exams','Exams',1],['fb','Reports',1],['fails','Failed',1]];
  var list = rows.filter(function(a){ return !Q || (a.name + ' ' + a.email).toLowerCase().indexOf(Q.toLowerCase()) >= 0; });
  list.sort(function(a, b){ var x = a[SORT.k], y = b[SORT.k]; if (x == null) x = ''; if (y == null) y = ''; return (x > y ? 1 : x < y ? -1 : 0) * SORT.d; });
  h += '<section id="accounts"><h2>Every account <small>' + rows.length + ' · click a heading to sort</small><input id="q" type="search" placeholder="Search name or email" value="' + esc(Q) + '"></h2><table><thead><tr>' + cols.map(function(c){ return '<th data-k="' + c[0] + '"' + (c[2] ? ' class="n"' : '') + '>' + c[1] + (SORT.k === c[0] ? (SORT.d > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('') + '</tr></thead><tbody>'
    + list.map(function(a){ return '<tr class="go' + (a.limits > 5 ? ' flag' : '') + '" data-uid="' + esc(a.id) + '"><td>' + liveDot(a) + '<b>' + esc(a.name || '') + '</b><br><span class="muted sm">' + esc(a.email || '') + '</span></td><td>' + esc(a.provider || '') + '</td><td><span class="tag">' + esc(a.plan) + '</span></td><td>' + (a.joined ? fShort.format(new Date(a.joined)) : '') + '</td><td>' + ago(a.last || a.signin) + '</td><td class="n">' + a.q + '</td><td class="n">' + (a.steps || '') + '</td><td class="n">' + (a.anki || '') + '</td><td class="n">' + a.reads + '</td><td class="n">' + a.exams + '</td><td class="n">' + a.fb + '</td><td class="n">' + (a.fails || '') + '</td></tr>'; }).join('') + '</tbody></table></section>';

  /* exams across accounts */
  var ex = D.exams.map(function(x){ return { who:ADMIN_IDS[x.user_id] ? 'Me' : (acc[x.user_id] || {}).name || (acc[x.user_id] || {}).email || '', title:x.title, n:x.n, exp:x.expect, miss:x.missing, ans:x.answered, red:x.red, yel:x.yellow, tries:x.attempts, ts:x.updated_at }; });
  var exBad = ex.filter(function(e){ return e.miss || e.red || e.yel || e.ans < e.n; }).length;
  P.exams += '<section id="exams"><h2>Exams saved <small>' + ex.length + ' across all accounts · ' + exBad + ' with something to check</small></h2><div class="scroll"><table><thead><tr><th>Account</th><th>Exam</th><th class="n">Questions</th><th class="n">Answers</th><th class="n">Not in file</th><th class="n">Red</th><th class="n">Yellow</th><th class="n">Attempts</th><th>Saved</th></tr></thead><tbody>'
    + ex.map(function(e){ var bad = e.miss || e.red || e.yel || e.ans < e.n; return '<tr' + (bad ? ' class="flag"' : '') + '><td>' + esc(e.who) + '</td><td>' + esc(e.title) + '</td><td class="n">' + e.n + (e.exp && e.exp !== e.n ? ' / ' + e.exp : '') + '</td><td class="n">' + e.ans + '</td><td class="n">' + (e.miss || '') + '</td><td class="n">' + (e.red || '') + '</td><td class="n">' + (e.yel || '') + '</td><td class="n">' + (e.tries || '') + '</td><td>' + ago(e.ts) + '</td></tr>'; }).join('') + '</tbody></table></div></section>';

  /* versions */
  var V = VER || { files:{}, fixes:[], commits:[] };
  SITE_HTML = '<div class="two"><section><h2>Versions live now</h2><div class="vers">' + (V.ext ? '<div><b>' + esc(V.ext) + '</b><span>Chrome extension</span></div>' : '') + Object.keys(V.files).map(function(k){ return '<div><b>v' + esc(V.files[k]) + '</b><span>' + esc(k) + '</span></div>'; }).join('') + '</div>'
    + (V.commits.length ? '<h3>Latest changes</h3>' + V.commits.map(function(c){ return '<div class="fi"><span class="muted sm mono">' + c.sha + '</span><span class="ft">' + esc(c.msg) + '</span><span class="muted sm">' + ago(c.ts) + '</span></div>'; }).join('') : '') + '</section>'
    + '<section><h2>Fix log <small>' + V.fixes.length + ' bugs fixed so far</small></h2>' + V.fixes.slice().reverse().slice(0, 14).map(function(f){ return '<div class="fi"><span class="tag">' + esc(f.area.replace('Exam Builder', 'Exam')) + '</span><span class="ft"><b>' + esc(f.what) + '.</b> ' + esc(f.fix) + '</span><span class="muted sm">' + esc(f.date.slice(5)) + '</span></div>'; }).join('') + '</section></div>';

  var qf = document.activeElement && document.activeElement.id === 'q', tf = document.activeElement && document.activeElement.dataset && document.activeElement.dataset.td;
  P.traffic = surfHTML() + P.traffic;
  P.cost += usageHTML();
  P.ext = extHTML(); P.emails = emailsHTML(); P.stems = stemsHTML(rows);
  P.users = everyoneHTML(rows) + h;
  main.innerHTML = tabsHTML() + (TAB === 'todo' ? TODO_HTML : TAB === 'site' ? SITE_HTML : (P[TAB] || P.users));
  if (qf){ var q = document.getElementById('q'); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }
  document.getElementById('stamp').textContent = (LIVE === 'live' ? '● Live' : LIVE === 'poll' ? '● Refreshing every 30 s' : '○ Connecting') + ' · updated ' + fTime.format(D.at);
  document.getElementById('stamp').className = 'stamp ' + LIVE;
}
function kpi(v, l, sub, cls, href){ var tag = href ? 'a' : 'div', at = href ? ' href="' + href + '"' + (/^http/.test(href) ? ' target="_blank" rel="noopener"' : '') : ''; return '<' + tag + at + ' class="kpi' + (cls ? ' ' + cls : '') + (href ? ' go' : '') + '"><b>' + v + '</b><span>' + l + '</span>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</' + tag + '>'; }

/* to-dos: each has a status, who it is on, and a short note on where it stands */
var LISTS = [['beta', 'Before the beta launch'], ['running', 'Running list']];
var TST = { todo:'Not started', doing:'In progress', blocked:'Waiting on someone', done:'Done' };
function tst(t){ return t.status || (t.done ? 'done' : 'todo'); }
function launchHTML(){
  if (!D.todo) return '';
  var it = D.todo.filter(function(t){ return t.list === 'beta'; }); if (!it.length) return '';
  var done = it.filter(function(t){ return tst(t) === 'done'; }).length, pct = Math.round(done / it.length * 100);
  var left = it.filter(function(t){ return tst(t) !== 'done'; }).sort(function(a, b){ return a.pos - b.pos; });
  var mine = left.filter(function(t){ return /asim/i.test(t.who || ''); }).length;
  return '<section class="launch"><div class="lh"><h2>Ready to launch <small>' + done + ' of ' + it.length + ' done' + (mine ? ' · ' + mine + ' waiting on you' : '') + '</small></h2><b>' + pct + '%</b></div>'
    + '<div class="lbar"><i style="width:' + pct + '%"></i></div>'
    + (left.length ? '<ul class="left">' + left.map(function(t){ return '<li><span class="tag st-' + tst(t) + '">' + TST[tst(t)] + '</span>' + (t.who ? '<span class="tag">' + esc(t.who) + '</span>' : '') + '<span>' + esc(t.text) + (t.note ? '<em>' + esc(t.note) + '</em>' : '') + '</span></li>'; }).join('') + '</ul>' : '<p><b>Everything on the launch list is done.</b></p>') + '</section>';
}
function todoRow(t){
  var st = tst(t);
  return '<li class="' + (st === 'done' ? 'done' : '') + '"><input type="checkbox" data-tdc="' + t.id + '"' + (st === 'done' ? ' checked' : '') + ' aria-label="Done"><div class="tb"><span contenteditable="true" data-td="' + t.id + '">' + esc(t.text) + '</span>'
    + ('status' in t ? '<div class="tm"><select data-tds="' + t.id + '" class="st-' + st + '">' + Object.keys(TST).map(function(k){ return '<option value="' + k + '"' + (k === st ? ' selected' : '') + '>' + TST[k] + '</option>'; }).join('') + '</select>'
      + '<span contenteditable="true" class="who" data-tdw="' + t.id + '" data-ph="who">' + esc(t.who || '') + '</span><span contenteditable="true" class="note" data-tdn="' + t.id + '" data-ph="where it stands">' + esc(t.note || '') + '</span></div>' : '')
    + '</div></li>';
}
function todoHTML(){
  return LISTS.map(function(L){
    var it = D.todo.filter(function(t){ return t.list === L[0]; }).sort(function(a, b){ return a.pos - b.pos; }), open = it.filter(function(t){ return tst(t) !== 'done'; }), done = it.filter(function(t){ return tst(t) === 'done'; });
    return '<h3>' + L[1] + ' <small class="muted">' + open.length + ' open · ' + done.length + ' done</small></h3><ul class="todo">' + open.concat(done.slice(-6)).map(todoRow).join('')
      + '<li class="add"><input type="text" placeholder="Add a task" data-add="' + L[0] + '"></li></ul>';
  }).join('');
}
async function todoSave(id, patch){ var r = await sb.from('sr_admin_todo').update(patch).eq('id', id); if (r.error) alert('Could not save: ' + r.error.message); var t = D.todo.filter(function(x){ return x.id === id; })[0]; if (t) Object.assign(t, patch); }
async function todoAdd(list, text){ var pos = Math.max.apply(null, [0].concat(D.todo.filter(function(t){ return t.list === list; }).map(function(t){ return t.pos; }))) + 1; var r = await sb.from('sr_admin_todo').insert({ list:list, text:text, pos:pos }).select('*'); if (r.error){ alert('Could not add: ' + r.error.message); return; } D.todo.push(r.data[0]); render(); var i = document.querySelector('[data-add="' + list + '"]'); if (i) i.focus(); }

function brief(r){ var t = r.triage || {}; return 'Look into this report from My Senior Resident (repo asimi99/senior-resident, site myseniorresident.com).\n\nReport #' + r.id + ' from ' + ((D.users.filter(function(u){ return u.id === r.user_id; })[0] || {}).name || r.email || 'a signed-out visitor') + ', sent ' + r.ts + ', kind ' + r.kind + (r.meta && r.meta.code ? ', code ' + r.meta.code : '') + '\nWhat came in:\n' + (r.body || '(no text)') + '\n\nDetails sent with it:\n' + JSON.stringify(r.meta || {}, null, 1) + '\n' + (t.impression ? '\nFirst read: ' + t.impression + '\n' : '') + (t.checked ? 'Back-end check: ' + t.checked + '\n' : '') + (t.facts ? 'Raw facts:\n' + t.facts + '\n' : '') + (t.deep ? '\nEarlier deeper look:\n' + t.deep.text + '\n' : '') + '\nFind the cause in the code. If it is a real bug: fix it, add a regression test, add a row to app/fixlog.md, push, and tell me in plain words what was wrong and what changed. If it is not a bug, tell me why. Do not change the report status yourself.'; }
main.addEventListener('click', function(e){ var ef = e.target.closest('[data-ef]'); if (ef){ EFILT = ef.dataset.ef; render(); return; } var cp = e.target.closest('[data-copy]'); if (cp){ var r = D.fb.filter(function(x){ return x.id === +cp.dataset.copy; })[0]; if (r) navigator.clipboard.writeText(brief(r)).then(function(){ cp.textContent = 'Copied'; setTimeout(function(){ cp.textContent = 'Copy for Claude'; }, 1800); }); return; } var t = e.target.closest('th[data-k]'); if (!t) return; var k = t.dataset.k; SORT = { k:k, d:SORT.k === k ? -SORT.d : (/^(name|provider|plan)$/.test(k) ? 1 : -1) }; render(); });
main.addEventListener('input', function(e){ if (e.target.id === 'q'){ Q = e.target.value; render(); } });
main.addEventListener('change', function(e){ var c = e.target.dataset.tdc, ts = e.target.dataset.tds;
  if (c){ var d = e.target.checked, t = D.todo.filter(function(x){ return x.id === +c; })[0], p = { done:d, done_at:d ? new Date().toISOString() : null }; if (t && 'status' in t) p.status = d ? 'done' : 'todo'; todoSave(+c, p).then(render); }
  if (ts){ var v = e.target.value; todoSave(+ts, { status:v, done:v === 'done', done_at:v === 'done' ? new Date().toISOString() : null }).then(render); } });
main.addEventListener('keydown', function(e){
  if (e.target.dataset.add && e.key === 'Enter' && e.target.value.trim()){ todoAdd(e.target.dataset.add, e.target.value.trim()); }
  if ((e.target.dataset.td || e.target.dataset.tdw || e.target.dataset.tdn) && e.key === 'Enter'){ e.preventDefault(); e.target.blur(); }
});
main.addEventListener('focusout', function(e){ var ds = e.target.dataset || {}; if (ds.tdw || ds.tdn){ var k = ds.tdw ? 'who' : 'note', iid = +(ds.tdw || ds.tdn), tt = D.todo.filter(function(x){ return x.id === iid; })[0], vv = e.target.textContent.trim(); if (tt && vv !== (tt[k] || '')){ var pp = {}; pp[k] = vv; todoSave(iid, pp); } return; } var id = e.target.dataset && e.target.dataset.td; if (!id) return; var t = D.todo.filter(function(x){ return x.id === +id; })[0], v = e.target.textContent.trim(); if (t && v !== t.text){ if (!v){ if (confirm('Remove this task?')) sb.from('sr_admin_todo').delete().eq('id', +id).then(function(){ D.todo = D.todo.filter(function(x){ return x.id !== +id; }); render(); }); else render(); } else todoSave(+id, { text:v }); } });

/* live: realtime pushes when it can, a 30 second refresh always. Never re-render while you are typing. */
function busy(){ var a = document.activeElement; return a && (a.isContentEditable || (a.tagName === 'INPUT' && a.type === 'text')); }
var due = null; function soon(){ clearTimeout(due); due = setTimeout(function(){ if (busy()) return soon(); load(); }, 1500); }
function goLive(){
  var ch = sb.channel('hq');
  ['sr_events', 'sr_feedback', 'sr_exams', 'sr_admin_todo'].forEach(function(t){ ch.on('postgres_changes', { event:'*', schema:'public', table:t }, soon); });
  ch.subscribe(function(st){ LIVE = st === 'SUBSCRIBED' ? 'live' : 'poll'; if (D) render(); });
}
setInterval(function(){ if (!busy() && document.visibilityState === 'visible') load(); }, 30000);
setInterval(function(){ VER = null; }, 10 * 60000);
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') load(); });
document.getElementById('reload').onclick = function(){ VER = null; load(); };
load().then(goLive);

/* Anthropic bill since launch: real daily totals from the Anthropic console (UTC days), kept in sr_bill */
function billKPI(){
  var rows = (D.bill || []).filter(function(r){ return r.day >= '2026-12-03'; });
  if (!rows.length) return kpi('Open', 'Anthropic bill', 'Anthropic billing page', '', 'https://platform.claude.com/cost');
  var tot = rows.reduce(function(a, r){ return a + (+r.usd || 0); }, 0), asOf = rows.reduce(function(a, r){ return r.as_of > a ? r.as_of : a; }, '');
  var when = asOf ? new Date(asOf).toLocaleString('en-CA', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) : '';
  return kpi('$' + tot.toFixed(2), 'Anthropic bill since launch (USD)', 'As of ' + when + ', from the console', '', 'https://platform.claude.com/cost');
}

/* free tries without an account, since launch: one row per device */
function anonList(){
  var g = {};
  (D.anon || []).forEach(function(e){ var x = g[e.who] = g[e.who] || { who:e.who, first:e.ts, last:e.ts, q:0, calls:0, fails:0, surf:{}, feats:{} };
    x.last = e.ts; x.calls++; if (!e.ok) x.fails++; else if (e.feature === 'coach') x.q++; x.surf[e.surface === 'ext' ? 'Extension' : 'Web'] = 1; x.feats[FEAT[e.feature] || e.feature] = 1; });
  return Object.keys(g).map(function(k){ return g[k]; }).sort(function(a, b){ return a.last < b.last ? 1 : -1; });
}
function anonHTML(){
  var L = anonList();
  if (!L.length) return '<p class="muted">No free tries since launch yet.</p>';
  return '<table><thead><tr><th>Visitor</th><th>Where</th><th>Questions</th><th>Used</th><th>Last seen</th><th>First seen</th></tr></thead><tbody>' + L.map(function(x, i){
    return '<tr class="go" data-who="' + esc(x.who) + '"><td>' + liveDot({ last:x.last }) + '<b>Visitor ' + (L.length - i) + '</b><br><span class="muted sm">' + esc(String(x.who).slice(-6)) + '</span></td><td>' + Object.keys(x.surf).join(', ') + '</td><td>' + x.q + (x.fails ? ' <span class="tag r">' + x.fails + ' failed</span>' : '') + '</td><td class="sm">' + esc(Object.keys(x.feats).join(', ')) + '</td><td>' + ago(x.last) + '</td><td>' + ago(x.first) + '</td></tr>'; }).join('') + '</tbody></table>';
}

/* what everyone except the owner has cost since going live: summed from the token counts Anthropic returned on each call.
   Left out: the signed-in owner, and accounts that no longer exist (deleted test accounts). */
function launchCostKPI(){
  var live = {}; D.users.forEach(function(u){ live[u.id] = 1; });
  var ev = (D.launchEv || []).filter(function(e){ return !e.user_id || (e.user_id !== D.me.id && !ADMIN_IDS[e.user_id] && live[e.user_id]); });
  var tot = ev.reduce(function(a, e){ return a + (+e.cost || 0); }, 0), people = {};
  ev.forEach(function(e){ people[e.user_id || e.who] = 1; });
  return kpi('CA$' + (tot * FX).toFixed(2), 'Cost since launch', '', '', 'https://platform.claude.com/cost');
}

/* tabs across the top of HQ */
function tabsHTML(){
  var open = (D.todo || []).filter(function(t){ return tst(t) !== 'done'; }).length, rep = D.fb.filter(function(f){ return ['open', 'looking'].indexOf(f.status || 'open') >= 0; }).length;
  return '<nav class="hqtabs">' + [['users','Users'],['ext','Extension'],['emails','Emails'],['stems','Stem Coach'],['traffic','Traffic'],['cost','Cost'],['exams','Exams'],['reports','Reports' + (rep ? ' <span class="tag r">' + rep + '</span>' : '')],['site','Versions and fixes'],['todo','To-do' + (open ? ' <span class="tag">' + open + '</span>' : '')]].map(function(t){ return '<button type="button" data-hqtab="' + t[0] + '" class="' + (TAB === t[0] ? 'on' : '') + '">' + t[1] + '</button>'; }).join('') + '</nav>';
}
document.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-hqtab]'); if (!b) return; TAB = b.dataset.hqtab; render(); window.scrollTo(0, 0); });
/* US dollars to Canadian: live rate, 1.37 if the rate service is down */
fetch('https://open.er-api.com/v6/latest/USD').then(function(r){ return r.json(); }).then(function(j){ var r = j && j.rates && +j.rates.CAD; if (r > 1 && r < 2){ FX = r; if (D) render(); } }).catch(function(){});

/* everything the project has cost on Anthropic since the first call, testing included: daily totals from the console */
function startCostKPI(){
  var since = (D.allEv || []).reduce(function(a, e){ return a + (+e.cost || 0); }, 0);
  return kpi('CA$' + ((BILL_USD + since) * FX).toFixed(2), 'Total cost since day 1', '', '', 'https://platform.claude.com/cost');
}


/* green dot: this account got an AI reply in the last 10 minutes, so they are using it right now */
function liveDot(a){ return a && (onNow(a.id) || (a.last && Date.now() - new Date(a.last) < 3 * 60000)) ? '<i class="live" title="Using it right now"></i>' : ''; }
/* who has the app open: page rows carry the account id, and an open page sends one every minute */
/* a page opened before the tracker named its account still counts: its browser id was tied to the account by any later row */
function vidUser(){ if (D._vu) return D._vu; var m = {}; (D.seenHits || []).forEach(function(r){ if (r.vid && r.meta && r.meta.u && !m[r.vid]) m[r.vid] = r.meta.u; }); return (D._vu = m); }
function liveOf(id){ if (!id) return null; var vu = vidUser(), hit = null; (D.liveHits || []).forEach(function(r){ var u = (r.meta && r.meta.u) || vu[r.vid]; if (u === id && (!hit || (r.meta && r.meta.d))) hit = r; }); return hit; }
/* saving exam progress is activity too, even from a page opened before the tracker named its account */
function exSaveAt(id){ var t = ''; (D.exSaves || []).forEach(function(r){ if (r.user_id === id && r.updated_at > t) t = r.updated_at; }); return t; }
function savingNow(id){ var t = id && exSaveAt(id); return !!t && Date.now() - new Date(t) < 4 * 60000; }
function onNow(id){ return !!liveOf(id) || savingNow(id); }
function seenOf(id){ var w = '', t = ''; (D.seenHits || []).some(function(r){ if (r.meta && r.meta.u === id){ t = r.ts; w = r.surface; return true; } }); return { ts:t, surf:w }; }
/* people on the site right now who are not signed in: their page sends a signal every minute but names no account */
function guestsNow(){
  var vu = vidUser(), by = {};
  (D.liveHits || []).forEach(function(r){ if (!r.vid || (r.meta && r.meta.u) || vu[r.vid]) return; var g = by[r.vid] = by[r.vid] || { vid:r.vid, ts:'', where:'', surf:r.surface };
    var w = (r.meta && r.meta.d) || (r.surface === 'site' ? 'website' + (r.page && r.page !== '/' ? ', ' + String(r.page).replace(/^\//, '').replace(/\.html$/, '') : ', home page') : SURF[r.surface] || r.surface || '');
    if (!g.ts || r.ts > g.ts){ g.ts = r.ts; g.where = w; } });
  /* a free try with no page signal (for example a browser that blocks tracking) still counts, from the question it sent */
  var FN = { coach:'asked a free question', followup:'asked a follow-up', attending:'paged the attending', anki:'made an Anki card' };
  (D.guestEv || []).forEach(function(e){ if (!e.who || by['ev:' + e.who]) return; if (Object.keys(by).length && Object.keys(by).some(function(k){ return by[k].surf === e.surface && !by[k].fromEv; })) return;
    by['ev:' + e.who] = { vid:String(e.who), ts:e.ts, where:(e.surface === 'ext' ? 'extension' : 'web app') + ', ' + (FN[e.feature] || 'using it'), surf:e.surface, fromEv:1 }; });
  return Object.keys(by).map(function(k){ return by[k]; }).sort(function(a, b){ return a.ts < b.ts ? 1 : -1; });
}
var EFILT = 'all';
var SURF = { app:'web app', ext:'extension', site:'website' };
function everyoneHTML(rows){
  var L = rows.map(function(a){ var s = seenOf(a.id), last = [s.ts, a.last, a.signin, exSaveAt(a.id)].filter(Boolean).sort().pop() || '', now = onNow(a.id) || (a.last && Date.now() - new Date(a.last) < 3 * 60000);
    var lh = liveOf(a.id), where = lh ? ((lh.meta && lh.meta.d) || SURF[lh.surface] || lh.surface) : savingNow(a.id) ? 'in an exam' : '';
    return { a:a, now:now, last:last, where:where || SURF[s.surf] || '' }; });
  L.sort(function(x, y){ return (y.now - x.now) || (x.last < y.last ? 1 : x.last > y.last ? -1 : 0); });
  var nOn = L.filter(function(x){ return x.now; }).length, day = Date.now() - 864e5, wk = Date.now() - 7 * 864e5;
  var F = { all:['Everyone', function(){ return true; }], now:['On now', function(x){ return x.now; }], day:['Last 24 hours', function(x){ return x.now || (x.last && new Date(x.last) > day); }], week:['Last 7 days', function(x){ return x.now || (x.last && new Date(x.last) > wk); }], none:['Not used yet', function(x){ return !x.now && !x.last; }] };
  var G = guestsNow();
  var cnt = {}; Object.keys(F).forEach(function(k){ cnt[k] = L.filter(F[k][1]).length + (k === 'now' || k === 'all' || k === 'day' || k === 'week' ? G.length : 0); });
  L = L.filter(F[EFILT] ? F[EFILT][1] : F.all[1]);
  var showG = EFILT !== 'none';
  return '<section id="everyone"><h2>Everyone <small>' + rows.length + ' accounts · ' + (nOn + G.length) + ' on right now' + (G.length ? ' (' + G.length + ' without an account)' : '') + ' · newest activity first</small></h2>'
    + '<div class="efl">' + Object.keys(F).map(function(k){ return '<button type="button" data-ef="' + k + '"' + (EFILT === k ? ' class="on"' : '') + '>' + F[k][0] + ' <span>' + cnt[k] + '</span></button>'; }).join('') + '</div><div class="ppl">'
    + L.filter(function(x){ return x.now; }).map(function(x){ var a = x.a; return '<div class="pp go' + (x.now ? ' on' : '') + '" data-uid="' + esc(a.id) + '"><span class="ppd">' + (x.now ? '<i class="live"></i>' : '<i class="off"></i>') + '</span><span class="ppn"><b>' + esc(a.name || a.email || 'No name') + '</b><span class="muted sm">' + esc(a.email || '') + '</span></span>'
      + '<span class="pps">' + (x.now ? '<b class="ok">On now</b>' + (x.where ? ' · ' + esc(x.where) : '') : (x.last ? 'Last seen ' + ago(x.last) + (x.where ? ' · ' + esc(x.where) : '') : '<span class="muted">Not used yet</span>')) + '</span></div>'; }).join('')
    + (showG ? G.map(function(g, i){ return '<div class="pp on go" ' + (g.fromEv ? 'data-who' : 'data-vid') + '="' + esc(g.vid) + '"><span class="ppd"><i class="live"></i></span><span class="ppn"><b>Visitor without an account' + (G.length > 1 ? ' ' + (i + 1) : '') + '</b><span class="muted sm">' + esc(String(g.vid || '').slice(-6)) + '</span></span><span class="pps"><b class="ok">On now</b> · ' + esc(g.where) + '</span></div>'; }).join('') : '')
    + L.filter(function(x){ return !x.now; }).map(function(x){ var a = x.a; return '<div class="pp go' + (x.now ? ' on' : '') + '" data-uid="' + esc(a.id) + '"><span class="ppd">' + (x.now ? '<i class="live"></i>' : '<i class="off"></i>') + '</span><span class="ppn"><b>' + esc(a.name || a.email || 'No name') + '</b><span class="muted sm">' + esc(a.email || '') + '</span></span>'
      + '<span class="pps">' + (x.now ? '<b class="ok">On now</b>' + (x.where ? ' · ' + esc(x.where) : '') : (x.last ? 'Last seen ' + ago(x.last) + (x.where ? ' · ' + esc(x.where) : '') : '<span class="muted">Not used yet</span>')) + '</span></div>'; }).join('')
    + '</div></section>';
}

/* click anything in the feed or a table row: a panel with what happened, in plain words, and that person's recent activity */
var STATUS = { 429:['Hit the limit', 'They used up their allowance (the free try, or the daily cap). Not a bug. It means they wanted more.'],
  401:['Not signed in', 'Their sign-in had run out, so the AI was not asked. Usually fixes itself when they sign in again.'],
  403:['Blocked', 'The request was refused on purpose (wrong account or a blocked action).'],
  400:['Bad request', 'Something the app sent was not accepted. Likely a bug on our side. Worth a look.'],
  413:['Too big', 'The upload was larger than allowed (often a very large PDF or image).'],
  500:['Server error', 'Our server broke while answering. This is a bug.'],
  502:['AI service error', 'Anthropic did not answer properly. Usually brief, on their side.'],
  503:['AI busy', 'Anthropic was overloaded for a moment. Usually brief, on their side.'],
  504:['Timed out', 'The answer took too long and was cut off. Often a big PDF page.'],
  529:['AI overloaded', 'Anthropic was overloaded for a moment. Usually brief, on their side.'] };
function stWord(e){ if (e.ok) return ['Worked', '']; var x = STATUS[+e.status]; return x || ['Error ' + (e.status || ''), 'Something went wrong. Worth a look.']; }
function openPanel(html){ var m = document.getElementById('hqpanel'); if (!m){ m = document.createElement('div'); m.id = 'hqpanel'; document.body.appendChild(m); m.addEventListener('click', function(e){ if (e.target === m || (e.target.closest && e.target.closest('[data-close]'))) m.classList.remove('on'); }); }
  m.innerHTML = '<div class="pn"><button type="button" class="hb pnx" data-close="1" aria-label="Close">✕</button>' + html + '</div>'; m.classList.add('on'); }
async function showPerson(o){
  var u = o.uid ? (D.users.filter(function(x){ return x.id === o.uid; })[0] || null) : null, me = o.uid && ADMIN_IDS[o.uid];
  var title = me ? 'Me' : u ? (u.name || u.email) : (o.who || o.vid) ? 'Visitor without an account' : 'Someone';
  openPanel('<h2>' + esc(title) + '</h2><p class="muted">Loading…</p>');
  var q = sb.from('sr_events').select('*').order('ts', { ascending:false }).limit(60);
  q = o.uid ? q.eq('user_id', o.uid) : q.eq('who', o.who || '-');
  var r = await q, ev = r.data || [];
  var hr = o.uid ? await sb.from('stemcoach_history').select('*').eq('user_id', o.uid).limit(500) : { data:[] }, H = (hr.data || []).map(function(x){ return { ts:x.ts || x.created_at || x.at, title:x.title, steps:x.steps, answered:x.answered, slips:x.slips, tries:x.tries }; }).filter(function(x){ return x.ts; });
  /* each coached question: the steps clicked and Anki cards made before the next question started */
  var asc = ev.slice().sort(function(a, b){ return a.ts < b.ts ? -1 : 1; }), coachTs = asc.filter(function(e){ return e.ok && e.feature === 'coach'; }).map(function(e){ return e.ts; });
  function win(ts){ var i = coachTs.indexOf(ts), end = i >= 0 && i + 1 < coachTs.length ? coachTs[i + 1] : '9999'; return [ts, end]; }
  function att(e){ var w = win(e.ts), h0 = H.filter(function(x){ return x.ts >= w[0] && x.ts < w[1]; })[0], ak = asc.filter(function(x){ return x.ok && (x.feature === 'anki' || x.feature === 'occlusion') && x.ts >= w[0] && x.ts < w[1]; }).length;
    return { h:h0, anki:ak }; }
  var h = '<h2>' + esc(title) + '</h2>' + (u ? '<p class="muted">' + esc(u.email || '') + ' · ' + esc(u.provider || 'email') + ' · signed up ' + ago(u.created_at) + '</p>' : o.who ? '<p class="muted">No account. Device ' + esc(String(o.who).slice(-6)) + ' <button type="button" class="hb sm" data-me="' + esc(o.who) + '">This was me, hide it</button></p>' : '');
  if (o.at){ var hit = ev.filter(function(e){ return e.ts === o.at; })[0]; if (hit){ var w = stWord(hit); h += '<div class="pnbox ' + (hit.ok ? '' : +hit.status === 429 ? 'warn' : 'bad') + '"><b>' + esc(w[0]) + '</b><p>' + esc(w[1]) + '</p><p class="muted sm">' + esc(FEAT[hit.feature] || hit.feature) + ' · ' + (hit.surface === 'ext' ? 'Chrome extension' : 'web app') + ' · ' + new Date(hit.ts).toLocaleString('en-CA') + (hit.status ? ' · code ' + esc(hit.status) : '') + '</p></div>'; } }
  var ok = ev.filter(function(e){ return e.ok; }), bad = ev.filter(function(e){ return !e.ok; });
  if (ev.length){ var fs = ev[ev.length - 1].ts, ls = ev[0].ts, fl = function(t){ return new Date(t).toLocaleString('en-CA', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }); }; h += '<p class="muted">Started ' + fl(fs) + ' · last active ' + ago(ls) + (Date.now() - new Date(ls) < 10 * 60000 ? ' <i class="live"></i>' : '') + (ev.some(function(e){ return e.surface === 'ext'; }) ? ' · uses the extension' : '') + (ev.some(function(e){ return e.surface !== 'ext'; }) ? ' · uses the website' : '') + '</p>'; }
  h += '<div class="pnk"><div><b>' + ok.filter(function(e){ return e.feature === 'coach'; }).length + '</b><span>Questions</span></div><div><b>' + ok.length + '</b><span>AI replies</span></div><div><b>' + bad.length + '</b><span>Problems</span></div><div><b>CA$' + (ev.reduce(function(a, e){ return a + (+e.cost || 0); }, 0) * FX).toFixed(2) + '</b><span>Cost</span></div></div>';
  h += '<h3>Recent activity <small class="muted sm">tap a question for details</small></h3>' + (ev.length ? '<table><thead><tr><th>When</th><th>What</th><th>Where</th><th>Steps</th><th>Anki</th><th>Result</th></tr></thead><tbody>' + ev.map(function(e){ var w = stWord(e), A = e.ok && e.feature === 'coach' ? att(e) : null; return '<tr class="' + (e.ts === o.at ? 'flag ' : '') + (A ? 'pnq' : '') + '"' + (A ? ' data-det="' + esc(JSON.stringify({ t:A.h ? A.h.title : '', s:A.h ? A.h.steps : null, a:A.h ? A.h.answered : null, sl:A.h ? A.h.slips : null, k:A.anki })) + '"' : '') + '><td>' + new Date(e.ts).toLocaleString('en-CA', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) + '</td><td>' + esc(FEAT[e.feature] || e.feature) + '</td><td>' + (e.surface === 'ext' ? 'Extension' : 'Web') + '</td><td>' + (A ? (A.h ? (A.h.answered != null ? A.h.answered + (A.h.steps ? ' of ' + A.h.steps : '') : 'Finished') : '<span class="muted">0</span>') : '') + '</td><td>' + (A ? (A.anki || '<span class="muted">0</span>') : '') + '</td><td>' + (e.ok ? '<span class="tag">Worked</span>' : '<span class="tag r" title="' + esc(w[1]) + '">' + esc(w[0]) + '</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No AI activity yet.</p>');
  /* exactly what they did on screen: every page and click, newest first */
  var hq2 = o.uid ? sb.from('sr_hits').select('ts,surface,page,ev,target,meta').eq('meta->>u', o.uid) : o.vid ? sb.from('sr_hits').select('ts,surface,page,ev,target,meta').eq('vid', o.vid) : null;
  if (hq2){ var hh = ((await hq2.order('ts', { ascending:false }).limit(150)).data || []).filter(function(x){ return x.ev !== 'beat' || (x.meta && x.meta.d); });
    var lastD = '', TL = [];
    hh.forEach(function(x){ var d = x.meta && x.meta.d; if (x.ev === 'beat'){ if (d && d !== lastD){ TL.push({ ts:x.ts, s:x.surface, w:d, t:'Working on it' }); lastD = d; } return; }
      var what = x.ev === 'view' ? 'Opened the page' : x.ev === 'leave' ? 'Left the page' : x.ev === 'click' || x.ev === 'first_click' ? 'Clicked ' + String(x.target || '').replace(/^[\w-]+: /, '') : x.ev === 'popup' ? 'Saw: ' + (x.target || '') : x.ev === 'jserr' ? 'Hit an error: ' + (x.target || '') : (x.target || x.ev);
      if (x.ev === 'first_click') return; TL.push({ ts:x.ts, s:x.surface, w:d || String(x.page || '').replace(/^\/app\/?/, 'app ').replace(/^\//, '') || 'home page', t:what }); });
    h += '<h3>What they did on screen <small class="muted sm">newest first</small></h3>' + (TL.length ? '<table><thead><tr><th>When</th><th>Where</th><th>What</th></tr></thead><tbody>' + TL.slice(0, 80).map(function(x){ return '<tr><td>' + new Date(x.ts).toLocaleTimeString('en-CA', { hour:'numeric', minute:'2-digit' }) + '<br><span class="muted sm">' + ago(x.ts) + '</span></td><td>' + esc((SURF[x.s] || x.s) + (x.w ? ' · ' + x.w : '')) + '</td><td>' + esc(x.t) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No page activity recorded.' + (o.who && !o.uid ? ' Their browser sends no page signals, so only the AI calls above show.' : '') + '</p>'); }
  openPanel(h);
}
document.addEventListener('click', function(e){
  if (!e.target.closest || e.target.closest('#hqpanel') || e.target.closest('a,button,input,select,[contenteditable]')) return;
  var el = e.target.closest('.go[data-uid], .go[data-who], .go[data-vid], .go[data-fbgo]'); if (!el) return;
  if (el.dataset.fbgo){ location.href = 'feedback.html'; return; }
  showPerson({ uid:el.dataset.uid || '', who:el.dataset.who || '', vid:el.dataset.vid || '', at:el.dataset.at || '' });
});
document.addEventListener('keydown', function(e){ if (e.key === 'Escape'){ var m = document.getElementById('hqpanel'); if (m) m.classList.remove('on'); } });

/* people who added only the questions PDF and were reminded to add the answers PDF, and what they chose */
function noKeyKPIs(){
  var rows = D.nokey || [], ppl = function(re){ var o = {}; rows.forEach(function(r){ if (re.test(r.target || '')) o[r.vid] = 1; }); return Object.keys(o).length; };
  return kpi(ppl(/^Reminded/), 'Reminded to add the answers PDF', '', '', '#exams') + kpi(ppl(/^Chose to add/), 'Added the answers after the reminder', '', '', '#exams') + kpi(ppl(/^(Chose senior|Started without)/), 'Went on without the answers PDF', '', '', '#exams');
}

/* Extension tab: who uses the Chrome extension and how much (AI use from the extension, plus panel opens since launch) */
function extHTML(){
  var ev = (D.extEv || []).filter(function(e){ return !ADMIN_IDS[e.user_id]; }), hits = D.extHits || [];
  var L = new Date(LAUNCH), byP = {};
  ev.forEach(function(e){ var k = e.user_id || e.who, x = byP[k] = byP[k] || { uid:e.user_id, who:e.who, q:0, rep:0, lim:0, err:0, cost:0, first:e.ts, last:e.ts };
    if (e.ts > x.last) x.last = e.ts; if (e.ts < x.first) x.first = e.ts;
    if (e.ok){ x.rep++; x.cost += +e.cost || 0; if (e.feature === 'coach') x.q++; } else if (+e.status === 429) x.lim++; else x.err++; });
  var P = Object.keys(byP).map(function(k){ return byP[k]; }).sort(function(a, b){ return a.last < b.last ? 1 : -1; });
  var since = P.filter(function(x){ return new Date(x.last) >= L; }), now = P.filter(function(x){ return Date.now() - new Date(x.last) < 10 * 60000; });
  var signed = since.filter(function(x){ return x.uid; }).length, opens = {}; hits.forEach(function(r){ opens[r.vid] = 1; });
  var qs = since.reduce(function(a, x){ return a + x.q; }, 0), today = fDay.format(new Date()), tq = ev.filter(function(e){ return e.ok && e.feature === 'coach' && fDay.format(new Date(e.ts)) === today; }).length;
  var h = '<div class="kpis">' + kpi(since.length, 'People using the extension', 'since launch') + kpi(now.length, 'Using it right now') + kpi(Object.keys(opens).length, 'Opened the panel', 'since launch, includes people who only looked')
    + kpi(signed + ' / ' + (since.length - signed), 'Signed in / no account') + kpi(qs, 'Questions coached on it', 'since launch') + kpi(tq, 'Questions today') + kpi('CA$' + (since.reduce(function(a, x){ return a + x.cost; }, 0) * FX).toFixed(2), 'Extension cost since launch') + '</div>';
  h += '<section><h2>People on the extension <small>everyone since launch, green means on it right now, click a row for details</small></h2>' + (P.length ? '<table><thead><tr><th>Who</th><th>Questions</th><th>AI replies</th><th>Hit the limit</th><th>Errors</th><th>Last used</th><th>First used</th></tr></thead><tbody>' + P.map(function(x){
    var u = x.uid ? (D.users.filter(function(z){ return z.id === x.uid; })[0] || {}) : null, nm = u ? (u.name || u.email || 'A student') : 'Visitor without an account';
    return '<tr class="go" ' + (x.uid ? 'data-uid="' + esc(x.uid) + '"' : 'data-who="' + esc(x.who) + '"') + '><td>' + liveDot({ id:x.uid, last:x.last }) + '<b>' + esc(nm) + '</b>' + (u && u.email ? '<br><span class="muted sm">' + esc(u.email) + '</span>' : '') + '</td><td>' + x.q + '</td><td>' + x.rep + '</td><td>' + (x.lim || '') + '</td><td>' + (x.err ? '<span class="tag r">' + x.err + '</span>' : '') + '</td><td>' + ago(x.last) + '</td><td>' + ago(x.first) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nobody has used the extension yet.</p>') + '</section>';
  return h;
}

/* who costs the most: every account plus visitors without one, last 30 days, highest first. Click a row for details. */
function costPeopleHTML(rows){
  var L = rows.filter(function(a){ return !ADMIN_IDS[a.id] && (a.cost || a.calls); }).map(function(a){ return { uid:a.id, name:a.name || a.email || 'A student', email:a.email || '', q:a.q || 0, rep:a.calls || 0, cost:a.cost || 0, last:a.last }; });
  anonList().forEach(function(x){ var c = (D.anon || []).filter(function(e){ return e.who === x.who; }).reduce(function(t, e){ return t + (+e.cost || 0); }, 0); if (c) L.push({ who:x.who, name:'Visitor without an account', email:'', q:x.q, rep:x.calls, cost:c, last:x.last }); });
  L.sort(function(a, b){ return b.cost - a.cost; });
  var tot = L.reduce(function(t, x){ return t + x.cost; }, 0);
  return '<section><h2>Cost per person <small>last 30 days, highest first, click a row for details</small></h2>' + (L.length ? '<table><thead><tr><th>Person</th><th>Questions</th><th>AI replies</th><th>Cost</th><th>Share</th><th>Last active</th><th></th></tr></thead><tbody>' + L.map(function(x){
    var pct = tot ? Math.round(x.cost / tot * 100) : 0;
    return '<tr class="go" ' + (x.uid ? 'data-uid="' + esc(x.uid) + '"' : 'data-who="' + esc(x.who) + '"') + '><td>' + liveDot({ id:x.uid, last:x.last }) + '<b>' + esc(x.name) + '</b>' + (x.email ? '<br><span class="muted sm">' + esc(x.email) + '</span>' : '') + '</td><td>' + x.q + '</td><td>' + x.rep + '</td><td><b>CA$' + (x.cost * FX).toFixed(2) + '</b></td><td><div class="share"><i style="width:' + pct + '%"></i></div><span class="muted sm">' + pct + '%</span></td><td>' + ago(x.last) + '</td><td>'
      + (x.email ? '<a class="hb sm" href="mailto:' + esc(x.email) + '?subject=' + encodeURIComponent('Your senior resident') + '&body=' + encodeURIComponent('Hey ' + String(x.name).split(' ')[0] + ',\n\nI saw you have been using My Senior Resident a lot, thank you! Would you be up for telling me what is working and what is not? As a thank you, ') + '">Email</a>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No usage yet.</p>') + '</section>';
}

/* Emails tab: every email sent, who got it, when, and whether it went out */
function emailsHTML(){
  var L = D.emails;
  if (!L) return '<section><h2>Emails</h2><p class="muted">The email log turns on after the setup query is run in Supabase.</p></section>';
  var by = {}; L.forEach(function(e){ by[e.kind] = (by[e.kind] || 0) + 1; });
  var h = '<div class="kpis">' + kpi(L.length, 'Emails sent') + Object.keys(by).map(function(k){ return kpi(by[k], k); }).join('') + '</div>';
  return h + '<section><h2>Every email <small>newest first</small></h2>' + (L.length ? '<table><thead><tr><th>When</th><th>Who</th><th>Email</th><th>Result</th></tr></thead><tbody>' + L.map(function(e){
    var ok = (e.status && e.status < 300) || (!e.status && Date.now() - new Date(e.ts) > 10 * 60000);
    return '<tr><td>' + new Date(e.ts).toLocaleString('en-CA', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' }) + '</td><td>' + (e.to_email ? '<b>' + esc(e.name || e.to_email) + '</b>' + (e.name ? '<br><span class="muted sm">' + esc(e.to_email) + '</span>' : '') : '<span class="muted">Visitor (address not kept)</span>') + '</td><td>' + esc(e.kind) + '</td><td>' + (ok ? '<span class="tag">Sent</span>' : e.status ? '<span class="tag r">Failed (' + e.status + ')</span>' : '<span class="muted sm">Sending</span>') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No emails yet.</p>') + '</section>';
}
/* Stem Coach tab: steps clicked through and Anki cards, per person */
function stemsHTML(rows){
  var R = rows.filter(function(a){ return !ADMIN_IDS[a.id] && (a.q || a.steps || a.anki); }).sort(function(a, b){ return (b.q || 0) - (a.q || 0); });
  var g = D.cases || [], gs = g.filter(function(x){ return !(x.meta || {}).signed; });
  var tq = R.reduce(function(t, a){ return t + (a.q || 0); }, 0), ts = R.reduce(function(t, a){ return t + (a.steps || 0); }, 0), ta = R.reduce(function(t, a){ return t + (a.anki || 0); }, 0);
  var gSteps = gs.reduce(function(t, x){ return t + (+(x.meta || {}).answered || 0); }, 0);
  var h = '<div class="kpis">' + kpi(tq, 'Questions coached', 'signed-in students, 30 days') + kpi(ts, 'Steps clicked through') + kpi(tq ? (ts / tq).toFixed(1) : '0', 'Steps per question') + kpi(ta, 'Anki cards made') + kpi(tq ? (ta / tq).toFixed(2) : '0', 'Anki cards per question') + kpi(gs.length + ' / ' + gSteps, 'No-account questions / steps', 'since launch') + '</div>';
  return h + '<section><h2>Per person <small>click a row for details</small></h2>' + (R.length ? '<table><thead><tr><th>Person</th><th>Questions</th><th>Steps</th><th>Steps per question</th><th>Anki cards</th><th>Cards per question</th><th>Last active</th></tr></thead><tbody>' + R.map(function(a){
    return '<tr class="go" data-uid="' + esc(a.id) + '"><td>' + liveDot(a) + '<b>' + esc(a.name || a.email || '') + '</b></td><td>' + (a.q || 0) + '</td><td>' + (a.steps || 0) + '</td><td>' + (a.q ? ((a.steps || 0) / a.q).toFixed(1) : '') + '</td><td>' + (a.anki || 0) + '</td><td>' + (a.q ? ((a.anki || 0) / a.q).toFixed(2) : '') + '</td><td>' + ago(a.last) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No Stem Coach use yet.</p>') + '<p class="muted sm">Steps are counted from now on, when a question is finished. Questions before today show 0 steps.</p></section>';
}

/* tap a coached question in the panel: what happened on it */
document.addEventListener('click', function(e){
  var tr = e.target.closest && e.target.closest('#hqpanel tr.pnq'); if (!tr) return;
  var nx = tr.nextElementSibling; if (nx && nx.classList.contains('pndet')){ nx.remove(); return; }
  var d = {}; try { d = JSON.parse(tr.dataset.det || '{}'); } catch (z) {}
  var lines = [];
  lines.push(d.t ? '<b>' + esc(d.t) + '</b>' : '<b>Question not finished</b>');
  if (d.a != null) lines.push('Clicked through ' + d.a + (d.s ? ' of ' + d.s : '') + ' steps' + (d.sl ? ', ' + d.sl + ' wrong first try' : ', all right first try'));
  else if (d.t) lines.push('Finished. Step count started being recorded today, after this one.');
  else lines.push('No steps clicked. The question was read and coached but never worked through.');
  lines.push(d.k ? d.k + ' Anki card' + (d.k > 1 ? 's' : '') + ' made' : 'No Anki cards made');
  var row = document.createElement('tr'); row.className = 'pndet'; row.innerHTML = '<td colspan="6">' + lines.join('<br>') + '</td>'; tr.after(row);
});

document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-me]'); if (!b) return;
  var L = []; try { L = JSON.parse(localStorage.getItem('hq_hidden') || '[]'); } catch (z) {}
  if (L.indexOf(b.dataset.me) < 0) L.push(b.dataset.me); localStorage.setItem('hq_hidden', JSON.stringify(L));
  var m = document.getElementById('hqpanel'); if (m) m.classList.remove('on'); load();
});

/* Traffic: people on the website, the web app and the extension, side by side */
function surfHTML(){
  var H = D.surfHits || [], today = fDay.format(new Date()), wk = Date.now() - 7 * 864e5;
  var S = { site:['Website', 'People who visited the site'], app:['Web app', 'People who opened the app in a browser'], ext:['Extension', 'People who opened the Chrome extension'] };
  var out = {}; Object.keys(S).forEach(function(k){ out[k] = { l:{}, t:{}, w:{}, a:{} }; });
  (D.liveHits || []).forEach(function(r){ if (out[r.surface]) out[r.surface].l[r.vid] = 1; });
  H.forEach(function(r){ var o = out[r.surface]; if (!o) return; o.a[r.vid] = 1; var d = new Date(r.ts); if (d >= wk) o.w[r.vid] = 1; if (fDay.format(d) === today) o.t[r.vid] = 1; });
  var ai = {}; (D.launchEv || []).forEach(function(e){ var k = e.surface === 'ext' ? 'ext' : 'app'; ai[k] = ai[k] || {}; ai[k][e.user_id || e.who] = 1; });
  var n = function(o){ return Object.keys(o).length; };
  return '<section><h2>Website, web app and extension <small>right now means the page was open in the last 2 minutes</small></h2><div class="surf">' + Object.keys(S).map(function(k){ var o = out[k];
    return '<div class="sf"><h3>' + S[k][0] + '</h3><p class="muted sm">' + S[k][1] + '</p><div class="sflive"><b>' + (n(o.l) ? '<i class="live"></i>' : '') + n(o.l) + '</b> right now</div><div class="sfn"><div><b>' + n(o.t) + '</b><span>Today</span></div><div><b>' + n(o.w) + '</b><span>Last 7 days</span></div><div><b>' + n(o.a) + '</b><span>Since launch</span></div></div>'
      + (k !== 'site' ? '<p class="sm">' + n(ai[k] || {}) + ' used the AI since launch</p>' : '') + '</div>'; }).join('') + '</div></section>';
}

/* what the old Usage page showed, now on the Cost tab: monthly pace, when people study, and anything unusual */
function usageHTML(){
  var ev = (D.launchEv || []).filter(function(e){ return !ADMIN_IDS[e.user_id]; }), ok = ev.filter(function(e){ return e.ok; });
  var wk = Date.now() - 7 * 864e5, last7 = 0; ok.forEach(function(e){ if (new Date(e.ts) > wk) last7 += +e.cost || 0; });
  var days = Math.max(1, Math.min(7, (Date.now() - new Date(BILL_AT)) / 864e5)), pace = last7 / days * 30;
  var fW = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, weekday:'short' }), fH = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, hour:'numeric', hour12:false });
  var heat = {}, hm = 1, W = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  ok.forEach(function(e){ var d = new Date(e.ts), k = fW.format(d).slice(0, 3) + (+fH.format(d) % 24); heat[k] = (heat[k] || 0) + 1; if (heat[k] > hm) hm = heat[k]; });
  var hh = '<div class="heat"><div></div>' + Array.from({ length:24 }, function(_, x){ return '<div>' + (x % 3 ? '' : (x === 0 ? '12a' : x < 12 ? x + 'a' : x === 12 ? '12p' : (x - 12) + 'p')) + '</div>'; }).join('');
  W.forEach(function(w){ hh += '<div>' + w + '</div>'; for (var x = 0; x < 24; x++){ var v = heat[w + x] || 0; hh += '<div class="c" title="' + w + ' ' + x + ':00, ' + v + ' AI replies" style="opacity:' + (v ? 0.12 + 0.88 * v / hm : 0.04) + '"></div>'; } });
  hh += '</div>';
  /* unusual use: a big day, a burst of exam reading, or many limit hits */
  var per = {}; ev.forEach(function(e){ var k = e.user_id || e.who, p = per[k] = per[k] || { uid:e.user_id, who:e.who, day:{}, hr:{}, lim:0 }; var d = fDay.format(new Date(e.ts));
    if (!e.ok){ if (+e.status === 429) p.lim++; return; } p.day[d] = (p.day[d] || 0) + (+e.cost || 0); if (e.feature === 'exam_read'){ var hk = d + fH.format(new Date(e.ts)); p.hr[hk] = (p.hr[hk] || 0) + 1; } });
  var acc = {}; (D.users || []).forEach(function(u){ acc[u.id] = u; });
  var flags = []; Object.keys(per).forEach(function(k){ var p = per[k], md = Math.max.apply(null, [0].concat(Object.values(p.day))), bh = Math.max.apply(null, [0].concat(Object.values(p.hr))), why = [];
    if (md > 3) why.push('CA$' + (md * FX).toFixed(2) + ' in one day'); if (bh > 26) why.push('about ' + Math.round(bh / 13) + ' exams in one hour'); if (p.lim > 5) why.push(p.lim + ' limit hits');
    if (why.length) flags.push({ uid:p.uid, who:p.who, name:p.uid ? ((acc[p.uid] || {}).name || (acc[p.uid] || {}).email || 'A student') : 'A visitor without an account', why:why.join(', ') }); });
  return '<div class="two"><section><h2>When people study <small>Winnipeg time, since launch</small></h2>' + hh + '</section>'
    + '<section><h2>Pace and unusual use</h2><div class="kpis">' + kpi('CA$' + (pace * FX).toFixed(2), 'Month at this pace', 'from the last ' + Math.round(days) + ' days, not counting you') + '</div>'
    + (flags.length ? flags.map(function(f){ return '<div class="fi go"' + (f.uid ? ' data-uid="' + esc(f.uid) + '"' : ' data-who="' + esc(f.who) + '"') + '><span class="tag">Check</span><span class="ft"><b>' + esc(f.name) + '</b> ' + esc(f.why) + '</span></div>'; }).join('') : '<p class="muted">Nothing unusual: no one spent over CA$4 in a day, read a pile of exams in an hour, or kept hitting limits.</p>')
    + '</section></div>';
}
