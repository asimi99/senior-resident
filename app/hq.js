/* launch: new-user counts start here. Accounts made before stay listed. */
var HIDDEN = {}, ADMIN_IDS = {}, TAB = 'home', TODO_HTML = '', SITE_HTML = '', FX = 1.43;
var LAUNCH = new Date('2026-12-03T17:25:00Z');
/* running total: everything on the Anthropic console from day 1 up to BILL_AT (US dollars), plus every AI reply logged since */
var BILL_USD = 66.35, BILL_AT = '2026-12-03T16:09:00Z';   // went live 11:25 a.m. Winnipeg
/* MSR dashboard (used to be called HQ, the file names stayed so bookmarks keep working).
   One live page: accounts, new sign-ups, usage, feedback, exams, versions, to-do lists.
   Reads through row level security, so only emails in sr_admins see anything. Updates are pushed live, with a 30 second refresh as a backup. */
var CFG = window.SR_CONFIG || {};
var sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth:{ persistSession:true } });
var main = document.getElementById('main'), TZ = 'America/Winnipeg';
var D = null, SORT = { k:'seen', d:-1 }, Q = '', SEEN = null, LIVE = 'connecting', TIMER = null, FIRST = true, VER = null;
var FEAT = { coach:'Stem Coach questions', attending:'Paging the attending', followup:'Follow-ups', checkother:'Own reasoning check', morehelp:'Need more help', split:'Splitting pasted text', exam_read:'Exam: reading PDFs', exam_answers:'Exam: reading answers', exam_explain:'Exam: explanations', exam_parse:'Exam: text PDFs', anki:'Anki cards', occlusion:'Image occlusion', help:'Help chat', plan:'QBank planner', other:'Other' };
function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;' }[c]; }); }
function $m(n){ return '$' + (n || 0).toFixed(n >= 100 ? 0 : 2); }
var fDay = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, year:'numeric', month:'2-digit', day:'2-digit' });
var fShort = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, month:'short', day:'numeric' });
var fTime = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, hour:'numeric', minute:'2-digit' });
function ago(ts){ if (!ts) return 'never'; var m = (Date.now() - new Date(ts)) / 60000; return m < 1 ? 'just now' : m < 60 ? Math.round(m) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : Math.round(m / 1440) + ' d ago'; }
function when(ts){ return fDay.format(new Date(ts)) === fDay.format(new Date()) ? fTime.format(new Date(ts)) : fShort.format(new Date(ts)) + ', ' + fTime.format(new Date(ts)); }
/* what a call costs at today's list price (US dollars per million tokens, platform.claude.com/docs/en/about-claude/pricing, checked Dec 27, 2026).
   The log keeps the cost the server worked out when it ran, with older and higher prices, so it is worked out again here from the tokens. Anything not listed (Google's video reading) keeps the logged cost. */
var LIST = { 'claude-sonnet-5-5':[2, 10], 'claude-haiku-5-5':[0.1, 0.5] }, HAIKU_LONG = [0.5, 2.5];   // Haiku costs more once a prompt passes 100,000 tokens
var SAVED = '2026-12-28T06';   // from here the server logs the real cost, with the coach's fixed instructions reread at a twentieth of the price
function reprice(ev){ (ev || []).forEach(function(e){ var p = LIST[e.model]; if (!p || e.tin == null || e.tout == null) return; if (p === LIST['claude-haiku-5-5'] && e.tin > 1e5) p = HAIKU_LONG; var full = (e.tin * p[0] + e.tout * p[1]) / 1e6; if (!(e.cost > 0 && e.cost < full + e.tin * p[0] / 1e6 * 1.01 && e.ts > SAVED)) e.cost = full; }); return ev; }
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
  var sum = 0, n = 0; SURVEY.forEach(function(h){ var m = h.meta || {}; if (+m.r){ sum += +m.r; n++; } });
  return '<section id="survey"><h2>Survey answers <small>' + SURVEY.length + ' in' + (n ? ', average ' + (sum / n).toFixed(1) + ' out of 5' : '') + '</small></h2>' + SURVEY.map(function(h){ var m = h.meta || {}, who = SV_NAMES[m.u] || 'Someone without a link';
    var used = (m.used || []).join(', ') + (m.usedOther ? ' (' + m.usedOther + ')' : '');
    return '<div class="fi"><span class="tag' + (m.r && m.r <= 2 ? ' r' : '') + '">' + (+m.r ? +m.r + ' / 5' : 'No rating') + '</span><span class="ft"><b>' + esc(who) + '</b>' + (used ? '<br><span class="muted sm">Used: ' + esc(used) + '</span>' : '') + (m.fix ? '<br>Fix or add first: ' + esc(m.fix) : '') + (m.rec ? '<br><span class="muted sm">Would recommend: ' + esc(m.rec) + (m.recOther ? ' (' + esc(m.recOther) + ')' : '') + '</span>' : '') + '</span><span class="muted sm">' + ago(h.ts) + '</span></div>'; }).join('') + '</section>';
}
/* the database hands back at most 1000 rows per request: read big tables a page at a time, or the dashboard silently stops at the 1000th row */
async function pg(make, max){   // make() builds a fresh request, so pages can be asked for side by side: 1, then 6, then 12 at a time
  var out = [], at = 0, wave = 1;
  for (;;){
    var L = []; for (var k = 0; k < wave && at < max; k++, at += 1000) L.push(make().range(at, at + 999));
    var got = await Promise.all(L), end = at >= max;
    for (var n = 0; n < got.length; n++){ if (got[n].error) return out.length ? { data:out, part:true } : got[n]; var d = got[n].data || []; out = out.concat(d); if (d.length < 1000){ end = true; break; } }
    if (end) return { data:out.slice(0, max) };
    wave = wave === 1 ? 6 : 12;
  }
}
/* every visit since launch is by far the biggest read and only Traffic uses it. It loads on its own, so the rest never waits for it, and after the first time only newer visits are read. */
var HITS = null, HITTING = null;
function loadHits(){
  if (HITTING) return HITTING;
  var from = HITS && HITS.length ? HITS[0].ts : null;
  HITTING = pg(function(){ var b = sb.from('sr_hits').select('ts,vid,surface'); return (from ? b.gt('ts', from) : b.gte('ts', LAUNCH.toISOString())).order('ts', { ascending:false }); }, 50000)
    .catch(function(){ return { error:1 }; })
    .then(function(r){ HITTING = null; if (r.part) r = { error:1 }; if (!r.error) HITS = (r.data || []).concat(HITS || []); if (D){ D.hitsBad = !!r.error; if (TAB === 'traffic' && !busy()) render(); else stamp(); } });
  return HITTING;
}
/* the homepage, from the day its parts were first counted: who got how far, and what they pressed. Only Traffic uses it, so it loads on its own too. */
var HOME_FROM = new Date('2026-12-30T20:12:00Z'), HOMEV = null, HOMING = null, HDAYS = '7', HDEV = 'all';
function loadHome(){
  if (HOMING) return HOMING;
  var from = new Date(Math.max(+HOME_FROM, Date.now() - 30 * 864e5)).toISOString();
  HOMING = pg(function(){ return sb.from('sr_hits').select('ts,sid,vid,ev,target,dev,meta').eq('surface', 'site').eq('page', '/').in('ev', ['view', 'step', 'click']).gte('ts', from).order('ts', { ascending:false }); }, 30000)
    .catch(function(){ return { error:1 }; })
    .then(function(r){ HOMING = null; if (!r.error) HOMEV = r.data || []; else if (!HOMEV) HOMEV = false; if (D && TAB === 'traffic' && !busy()) render(); });
  return HOMING;
}
var READS = ['usage totals', 'accounts', 'reports', 'exams', 'plans', 'to-do', 'traffic', 'bill', 'AI replies', 'answer reminders', 'extension use', 'extension opens', 'emails', 'coached questions', 'Anki cards', 'free questions', 'visits', 'who is on now', 'exam saves', 'page signals', 'survey', 'visitors on now'];
async function load(){ try { await read(); } catch (e){ if (!D) main.innerHTML = '<p class="msg">Could not load. Check your connection, then press Refresh.</p>'; else { var st = document.getElementById('stamp'); st.textContent = 'Could not refresh. Showing ' + fTime.format(D.at); st.className = 'stamp off'; } } }
async function read(){
  var s = (await sb.auth.getSession()).data.session;
  if (!s){ main.innerHTML = '<p class="msg">Sign in to the app with your admin account in this browser, then come back.<br><a href="./#signin">Sign in</a></p>'; document.body.classList.add('noacc'); return; }
  document.body.classList.remove('noacc');
  if (FIRST) drawNav(0, 0);
  var ad = await sb.from('sr_admins').select('email');
  if (ad.error || !ad.data || !ad.data.length){ main.innerHTML = '<p class="msg">' + esc(s.user.email) + ' is not set up as an admin.</p>'; document.body.classList.add('noacc'); return; }
  var res = await Promise.all([
    sb.rpc('sr_admin_summary', { days:30 }),
    sb.rpc('sr_admin_users'),
    sb.from('sr_feedback').select('id,ts,user_id,kind,body,email,meta,status,triage').order('ts', { ascending:false }).limit(500),
    sb.rpc('sr_admin_exams'),
    sb.from('sr_profiles').select('user_id,plan,current_period_end,stripe_sub'),
    sb.from('sr_admin_todo').select('*').order('pos'),
    sb.rpc('sr_admin_traffic', { days:7 }),
    sb.from('sr_bill').select('day,usd,as_of'),
    pg(function(){ return sb.from('sr_events').select('ts,who,feature,ok,status,surface,user_id,cost,model,tin,tout').gte('ts', BILL_AT).order('ts', { ascending:false }); }, 50000),
    pg(function(){ return sb.from('sr_hits').select('ts,vid,target').eq('ev', 'nokey').gte('ts', LAUNCH.toISOString()).order('ts', { ascending:false }); }, 5000),
    pg(function(){ return sb.from('sr_events').select('ts,who,user_id,feature,ok,status,cost,model,tin,tout').eq('surface', 'ext').gte('ts', LAUNCH.toISOString()).order('ts', { ascending:false }); }, 10000),
    pg(function(){ return sb.from('sr_hits').select('ts,vid,ev').eq('surface', 'ext').gte('ts', LAUNCH.toISOString()).order('ts', { ascending:false }); }, 20000),
    sb.rpc('sr_admin_emails'),
    pg(function(){ return sb.from('stemcoach_history').select('*'); }, 10000),
    pg(function(){ return sb.from('sr_events').select('user_id,who,feature').in('feature', ['anki', 'occlusion']).eq('ok', true).gte('ts', new Date(Date.now() - 30 * 864e5).toISOString()); }, 10000),
    pg(function(){ return sb.from('sr_hits').select('vid,meta').eq('ev', 'case_done').gte('ts', LAUNCH.toISOString()); }, 10000),
    { data:[] },   // visits: see loadHits
    pg(function(){ return sb.from('sr_hits').select('ts,vid,surface,page,meta').gte('ts', new Date(Date.now() - 150000).toISOString()).order('ts', { ascending:false }); }, 5000),
    pg(function(){ return sb.from('sr_exams').select('user_id,updated_at').gte('updated_at', new Date(Date.now() - 14 * 864e5).toISOString()); }, 2000),
    pg(function(){ return sb.from('sr_hits').select('ts,vid,surface,meta').not('meta->u', 'is', null).gte('ts', new Date(Date.now() - 14 * 864e5).toISOString()).order('ts', { ascending:false }); }, 20000),
    sb.from('sr_hits').select('ts,vid,meta').eq('ev', 'survey').order('ts', { ascending:false }).limit(500),
    sb.from('sr_events').select('ts,who,feature,surface').is('user_id', null).gte('ts', new Date(Date.now() - 6 * 60000).toISOString()).order('ts', { ascending:false }).limit(200)
  ]);
  reprice(res[8].data); reprice(res[10].data);
  if (res[8].data) res[8].data.reverse();   // read newest first, used oldest first
  var S = res[0].data, setup = !!res[0].error;
  if (setup){   // before the setup SQL runs: a light read of the latest usage only
    var ev = (await sb.from('sr_events').select('ts,user_id,email,who,feature,cost,ok,status,model,tin,tout').order('ts', { ascending:false }).limit(3000)).data || [];
    S = summarise(reprice(ev));
  }
  /* admin accounts (the owner's own sign-ins) are not users: left out of every count, list and cost */
  var adm = {}; (ad.data || []).forEach(function(a){ adm[String(a.email || '').toLowerCase()] = 1; });
  var hid = {}; try { (JSON.parse(localStorage.getItem('hq_hidden') || '[]')).forEach(function(x){ hid[String(x).toLowerCase()] = 1; }); } catch (z) {}
  HIDDEN = hid;
  var allU = (res[1].data || []).filter(function(u){ return !hid[u.id] && !hid[String(u.email || '').toLowerCase()]; }), admIds = {}; allU.forEach(function(u){ if (adm[String(u.email || '').toLowerCase()]) admIds[u.id] = 1; });
  ADMIN_IDS = admIds;
  D = { S:S, setup:setup, users:allU.filter(function(u){ return !admIds[u.id]; }), fb:(res[2].data || []), exams:res[3].error ? [] : (res[3].data || []), prof:(res[4].data || []), todo:res[5].error ? null : (res[5].data || []), me:s.user, at:new Date(), T:res[6].error ? null : res[6].data, bill:res[7].error ? [] : (res[7].data || []), allEv:res[8].error ? [] : (res[8].data || []).filter(function(e){ return !hid[e.who]; }), launchEv:(res[8].data || []).filter(function(e){ return !hid[e.who] && new Date(e.ts) >= LAUNCH; }), liveHits:res[17] && !res[17].error ? (res[17].data || []) : [], exSaves:res[18] && !res[18].error ? (res[18].data || []) : [], seenHits:res[19] && !res[19].error ? (res[19].data || []) : [], emails:res[12] && !res[12].error ? (res[12].data || []) : null, hist:res[13] && !res[13].error ? (res[13].data || []) : [], ankiEv:res[14] && !res[14].error ? (res[14].data || []) : [], cases:res[15] && !res[15].error ? (res[15].data || []) : [], extEv:res[10] && !res[10].error ? (res[10].data || []).filter(function(e){ return !hid[e.who]; }) : [], extHits:res[11] && !res[11].error ? (res[11].data || []) : [], nokey:res[9] && !res[9].error ? (res[9].data || []) : [], anon:(res[8].data || []).filter(function(e){ return !hid[e.who] && !e.user_id && new Date(e.ts) >= LAUNCH; }) };
  /* real use since launch: no admin accounts, no deleted test accounts */
  var known = {}; D.users.forEach(function(u){ known[u.id] = 1; });
  D.real = D.launchEv.filter(function(e){ return e.ok && (!e.user_id || known[e.user_id]); });
  D.miss = READS.filter(function(n, i){ return res[i] && res[i].error; });
  D.guestEv = res[res.length - 1] && !res[res.length - 1].error ? (res[res.length - 1].data || []) : [];
  SURVEY = res[20].error ? [] : (res[20].data || []); SV_NAMES = {}; (res[1].data || []).forEach(function(u){ SV_NAMES[u.id] = u.name || u.email; });
  if (!VER) loadVersions();
  loadHits(); if (TAB === 'traffic' || HOMEV === null) loadHome();
  render(); FIRST = false;
}

/* versions: what the live site is serving right now, plus recent changes */
/* creators: who used whose code, and who is owed what. Read when the tab is drawn, so nothing here can hold up the dashboard */
var CRE = null, CRE_AT = 0, CRE_MSG = '';
async function loadCreators(){
  CRE_AT = Date.now();
  try { var r = await sb.rpc('sr_admin_creators'); CRE = r.error ? 'off' : (r.data || []); } catch(e){ CRE = 'off'; }
  if (D) render();
}
function creCash(c, cur){ cur = String(cur || '').toLowerCase(); return (c < 0 ? '-' : '') + ({ cad:'CA$', usd:'US$' }[cur] || cur.toUpperCase() + ' ') + (Math.abs(c) / 100).toFixed(2); }
function creatorsHTML(){
  if (Date.now() - CRE_AT > 60000) loadCreators();
  if (!CRE) return '<section><h2>Creators</h2><p class="muted">Loading</p></section>';
  if (CRE === 'off') return '<section><h2>Creators</h2><p class="muted">Creator sales could not be read.</p></section>';
  var how = { paypal:'PayPal', wise:'Wise', interac:'Interac e-Transfer' };
  return '<section><h2>Creators <small>pay on the 1st, totals under $30 wait for the next month</small></h2>' + (CRE_MSG ? '<p class="bar" role="status">' + esc(CRE_MSG) + '</p>' : '')
    + (CRE.length ? '<table class="st"><thead><tr><th>Code</th><th>Owed now</th><th>Earned</th><th>Send it to</th><th></th></tr></thead><tbody>' + CRE.map(function(c, i){
      return '<tr><td>' + two(esc(c.code), num(c.uses, 'use')) + '</td><td>' + (c.cur ? two(creCash(c.owed, c.cur), c.later ? creCash(c.later, c.cur) + ' more next time' : '') : '') + '</td><td>' + (c.cur ? creCash(c.earned, c.cur) : '') + '</td><td>' + (c.pay_to ? two(esc(c.pay_to), esc(how[c.pay_how] || c.pay_how)) : two('Not set yet', esc(c.email || 'No account yet'))) + '</td><td>' + (c.cur && c.owed >= 3000 ? '<button type="button" class="btn ghost" data-crepaid="' + i + '">Mark paid</button>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nobody has used a creator code yet.</p>') + '</section>';
}
document.addEventListener('click', async function(e){
  var b = e.target.closest && e.target.closest('[data-crepaid]'); if (!b) return;
  var c = CRE[+b.dataset.crepaid]; if (!c) return;
  if (!b.dataset.sure){ b.dataset.sure = '1'; b.textContent = 'Sent ' + creCash(c.owed, c.cur) + '?'; return; }
  b.disabled = true; var r = null;
  try { r = await sb.rpc('sr_admin_creator_paid', { p_code:c.code, p_cur:c.cur, p_owed:c.owed }); } catch(x){}
  CRE_MSG = r && r.data === 'ok' ? c.code + ' marked paid and told by email.' : r && r.data === 'changed' ? 'The amount for ' + c.code + ' changed. Check it again before you send.' : 'Could not save. Try again.';
  loadCreators();
});
async function loadVersions(){
  VER = { files:{}, ext:'', fixes:[], commits:[] };
  try { var h = await (await fetch('./index.html?nc=' + Date.now(), { cache:'no-store' })).text(); (h.match(/(\w+)\.(js|css)\?v=(\d+)/g) || []).forEach(function(m){ var p = m.match(/(\w+)\.(js|css)\?v=(\d+)/); VER.files[p[1] + '.' + p[2]] = p[3]; }); } catch(e){}
  try { VER.ext = (await (await fetch('../extension/senior-resident/manifest.json?nc=' + Date.now(), { cache:'no-store' })).json()).version; } catch(e){}
  try { var md = await (await fetch('./fixlog.md?nc=' + Date.now(), { cache:'no-store' })).text(), area = '';
    md.split('\n').forEach(function(l){ var a = l.match(/^##\s+(.*)/); if (a) area = a[1]; var c = l.split('|').map(function(x){ return x.trim(); }); if (c.length >= 6 && /^\d{4}-/.test(c[1])) VER.fixes.push({ area:area, date:c[1], what:c[2], fix:c[4] }); }); } catch(e){}
  try { var r = await fetch('https://api.github.com/repos/asimi99/senior-resident/commits?per_page=12'); if (r.ok) VER.commits = (await r.json()).map(function(c){ return { ts:c.commit.author.date, msg:c.commit.message.split('\n')[0], sha:c.sha.slice(0, 7) }; }); } catch(e){}
  if (TAB === 'site' && !busy()) render();
}

function render(){
  if (!D) return;
  var S = D.S || {}, today = fDay.format(new Date()), wk = Date.now() - 7 * 86400000;
  var plans = {}, subs = {}; D.prof.forEach(function(p){ plans[p.user_id] = p.plan; if (p.stripe_sub) subs[p.user_id] = 1; });
  var acc = {};
  D.users.forEach(function(u){ acc[u.id] = { id:u.id, email:u.email, name:u.name, provider:u.provider, joined:u.created_at, signin:u.last_sign_in_at, plan:plans[u.id] || 'free', sub:!!subs[u.id], cost:0, today:0, q:0, reads:0, calls:0, fails:0, limits:0, last:null, exams:0, fb:0 }; });
  (S.users || []).forEach(function(x){ var a = acc[x.id]; if (!a) return; a.cost = +x.cost || 0; a.today = +x.today || 0; a.q = +x.q || 0; a.reads = +x.reads || 0; a.calls = +x.calls || 0; a.fails = +x.fails || 0; a.limits = +x.limits || 0; a.last = x.last; });
  if (D.allEv.length){   // the summary adds up the logged costs, so take them from the repriced calls instead
    var m30 = Date.now() - 30 * 864e5; Object.keys(acc).forEach(function(k){ acc[k].cost = 0; acc[k].today = 0; });
    D.allEv.forEach(function(e){ var a = acc[e.user_id]; if (!a || !e.ok || new Date(e.ts) < m30) return; a.cost += +e.cost || 0; if (fDay.format(new Date(e.ts)) === today) a.today += +e.cost || 0; });
  }
  var byDay = {}, feats = {};
  D.real.forEach(function(e){ var k = fDay.format(new Date(e.ts)), x = byDay[k] = byDay[k] || { who:{}, calls:0 }; x.who[e.user_id || e.who] = 1; x.calls++; var f = feats[e.feature] = feats[e.feature] || { n:0 }; f.n++; });
  var fails24 = S.fails24 || [];
  D.exams.forEach(function(x){ if (acc[x.user_id]) acc[x.user_id].exams++; });
  D.fb.forEach(function(f){ if (f.user_id && acc[f.user_id]) acc[f.user_id].fb++; });
  (D.hist || []).forEach(function(h0){ var a = acc[h0.user_id]; if (a) a.steps = (a.steps || 0) + (+h0.answered || 0); });
  (D.ankiEv || []).forEach(function(e){ var a = acc[e.user_id]; if (a) a.anki = (a.anki || 0) + 1; });
  var rows = Object.keys(acc).map(function(k){ return acc[k]; });
  var post = function(u){ return new Date(u.created_at) >= LAUNCH; };
  var newToday = D.users.filter(function(u){ return post(u) && fDay.format(new Date(u.created_at)) === today; }), new7 = D.users.filter(function(u){ return post(u) && new Date(u.created_at) > wk; }), newL = D.users.filter(post);
  var openFb = D.fb.filter(function(f){ return ['open', 'looking'].indexOf(f.status || 'open') >= 0; });
  var realFb = openFb.filter(function(f){ return f.triage && ['real', 'likely'].indexOf(f.triage.verdict) >= 0; });
  var wkNow = weekPeople(0), activeWeek = wkNow.length, usedToday = {}; D.real.forEach(function(e){ if (fDay.format(new Date(e.ts)) === today) usedToday[e.user_id || e.who] = 1; });

  var P = { home:'', users:'', cost:'', reports:'', exams:'', traffic:'' };
  var h = '<div class="kpis">'
    + kpi(D.users.length, 'Accounts', newToday.length ? '+' + newToday.length + ' today' : '') + kpi(newL.length, 'New since launch', new7.length + ' in the last 7 days')
    + kpi(anonList().length, 'Free tries, no account', 'since launch', '', '#freetries')
    + kpi(Object.keys(usedToday).length, 'Used it today') + kpi(activeWeek, 'Students this week')
    + '</div>'; P.cost = '<div class="kpis">' + launchCostKPI() + paceKPI() + startCostKPI() + '</div>'; P.plan = planHTML();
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
    else feed.push({ uid:e.user_id, who:e.who, at:e.ts, ts:e.ts, t:'fail', h:'<b>' + esc(who) + '</b> ' + esc(FEAT[e.feature] || e.feature) + ' broke. A ticket was opened in Feedback' }); });
  anonList().forEach(function(x){ feed.push({ who:x.who, ts:x.first, t:'free', h:'<b>Someone</b> tried it free on the ' + (x.surf.Extension ? 'extension' : 'web') + (x.q ? ', ' + x.q + ' question' + (x.q > 1 ? 's' : '') + ' so far' : '') }); });
  feed.sort(function(a, b){ return a.ts < b.ts ? 1 : -1; }); feed = feed.slice(0, 40);
  var lastSeen = SEEN; SEEN = feed.length ? feed[0].ts : SEEN;
  var tl = { signup:'Sign-up', fb:'Report', exam:'Exam', fail:'Error', limit:'Hit the limit', free:'Free try' };
  var feedH = '<section><h2>What just happened <small>newest first</small></h2><div class="feed">' + (feed.length ? feed.map(function(f){ return '<div class="fi go' + (lastSeen && f.ts > lastSeen ? ' new' : '') + '" role="button" tabindex="0"' + (f.fb ? ' data-fbgo="1"' : '') + (f.uid ? ' data-uid="' + esc(f.uid) + '"' : '') + (f.who ? ' data-who="' + esc(f.who) + '"' : '') + (f.at ? ' data-at="' + esc(f.at) + '"' : '') + '><span class="tag t-' + f.t + '">' + tl[f.t] + '</span><span class="ft">' + f.h + '</span><span class="muted sm">' + ago(f.ts) + '</span></div>'; }).join('') : '<p class="muted">Nothing yet.</p>') + '</div></section>';

  /* free tries */
  var triesH = '<section id="freetries"><h2>Free tries without an account <small>since launch, one row per device, no personal info</small></h2>' + anonHTML() + '</section>';

  /* to-dos */
  TODO_HTML = '<section><h2>To-do <small>edits save instantly</small></h2>' + (D.todo ? todoHTML() : '<p class="muted">To-do lists are not set up yet. ' + esc(D.todoErr || '') + '</p>') + '</section>';

  h += peopleHTML(rows, openFb, realFb) + triesH;

  /* feedback */
  P.reports += '<section id="reports"><h2>Waiting on you <small><a href="feedback.html">open the Feedback portal</a></small></h2>' + (openFb.length ? realFb.concat(openFb.filter(function(f){ return realFb.indexOf(f) < 0; })).slice(0, 12).map(function(f){ var u = acc[f.user_id] || {}, real = realFb.indexOf(f) >= 0; return repRow(f, real, u.name || u.email || f.email || 'Signed-out visitor'); }).join('') + (openFb.length > 12 ? '<p class="rest"><a href="feedback.html">' + (openFb.length - 12) + ' more</a></p>' : '') : '<p class="muted">Nothing waiting.</p>') + '</section>' + surveyHTML();

  /* charts */
  var dk = []; for (var j = 29; j >= 0; j--){ var t0 = new Date(Date.now() - j * 864e5); if (fDay.format(t0) >= fDay.format(LAUNCH)) dk.push(t0); }
  var cnt = function(d){ var x = byDay[fDay.format(d)]; return x ? Object.keys(x.who).length : 0; }, mx = Math.max.apply(null, [1].concat(dk.map(cnt)));
  var daysH = '<section><h2>People per day <small>not counting you</small></h2><div class="bars">' + dk.map(function(d, i){ var n = cnt(d), c = (byDay[fDay.format(d)] || {}).calls || 0; return '<div' + (i === dk.length - 1 ? ' class="on"' : '') + ' title="' + fShort.format(d) + ': ' + n + (n === 1 ? ' person, ' : ' people, ') + c + ' AI replies"><b>' + (n || '') + '</b><i style="height:' + (n / mx * 100) + '%"></i></div>'; }).join('') + '</div><div class="axis"><span>' + fShort.format(dk[0]) + '</span><span>Today</span></div></section>';
  var fk = Object.keys(feats).sort(function(a, b){ return feats[b].n - feats[a].n; }), fm = fk.length ? feats[fk[0]].n : 1;
  var featH = '<section><h2>What people use <small>AI replies since launch, not counting you</small></h2>' + (fk.length ? fk.map(function(k){ return '<div class="hbar"><span>' + esc(FEAT[k] || k) + '</span><div><i style="width:' + Math.max(1, feats[k].n / fm * 100) + '%"></i></div><em>' + feats[k].n + '</em></div>'; }).join('') : '<p class="muted">No usage yet.</p>') + '</section>';
  P.cost += costPeopleHTML(rows) + unusualHTML();

  /* traffic */
  var T = D.T;
  if (T){
    var tt = T.totals || {}, fu = T.funnel || {}, pct = function(a, b){ return b ? Math.round(a / b * 100) + '%' : '-'; };
    var lbl = { site:'Website', app:'Web app', ext:'Extension' };
    /* each column: [key, heading, is a number, detail underneath] */
    var tab = function(rows, cols){ return rows && rows.length ? '<table class="st"><thead><tr>' + cols.map(function(c){ return '<th' + (c[2] ? ' class="n"' : '') + '>' + c[1] + '</th>'; }).join('') + '</tr></thead><tbody>' + rows.map(function(r){ return '<tr>' + cols.map(function(c){ var v = r[c[0]]; if (c[0] === 'surface') v = lbl[v] || v; return '<td' + (c[2] ? ' class="n"' : '') + '>' + two(esc(v == null ? '' : v), c[3] ? esc(c[3](r)) : '', c[2] ? c[1].toLowerCase() : '') + '</td>'; }).join('') + '</tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing yet.</p>'; };
    var at = function(r){ return (lbl[r.surface] || r.surface || '') + (r.page ? ', ' + (r.page === '/' ? 'home page' : r.page) : ''); }, wh = function(r){ return lbl[r.surface] || r.surface || ''; };
    P.traffic += '<section><h2>Traffic <small>last 7 days · anonymous usage only</small></h2><div class="kpis">'
      + kpi(tt.live || 0, 'On the site right now') + kpi(tt.today || 0, 'Visitors today') + kpi(tt.visitors || 0, 'Visitors this week', (tt.new || 0) + ' first-time') + kpi(tt.views || 0, 'Pages viewed', (tt.clicks || 0) + ' clicks')
      + '</div><div class="funnel">' + [['Saw the website', fu.site], ['Clicked something there', fu.clicked, pct(fu.clicked, fu.site)], ['Opened the app or extension', fu.app], ['Signed in', fu.signed, pct(fu.signed, fu.app)]].map(function(x){ return '<div><b>' + (x[1] || 0) + '</b><span>' + x[0] + (x[2] ? ' · ' + x[2] : '') + '</span></div>'; }).join('<i>›</i>') + '</div>'
      + '<div class="two"><div><h3>First thing people click</h3>' + tab(T.first, [['target','First click',0,at],['n','Times',1],['secs','Seconds in',1]]) + '</div>'
      + '<div><h3>Most clicked</h3><div class="scroll">' + tab(T.clicks, [['target','Button or link',0,wh],['n','Clicks',1],['people','People',1]]) + '</div></div></div>'
      + '<div class="two"><div><h3>Pages and screens</h3>' + tab(T.pages, [['page','Page',0,wh],['visitors','People',1,function(r){ return num(+r.views || 0, 'view'); }],['secs','Avg seconds',1],['scroll','Scrolled %',1]]) + '</div>'
      + '<div><h3>Where they came from</h3>' + tab(T.refs, [['source','Source'],['visitors','People',1]]) + '<h3>Devices</h3>' + tab(T.devices, [['dev','Device',0,function(r){ return [r.os, r.br].filter(Boolean).join(', '); }],['visitors','People',1]]) + '<h3>By surface</h3>' + tab(T.surfaces, [['surface','Where'],['visitors','People',1],['views','Views',1]])
      + ((T.errors || []).length ? '<h3>App errors</h3>' + tab(T.errors, [['target','Error',0,function(r){ return [wh(r), r.src].filter(Boolean).join(', '); }],['n','Times',1]]) : '') + '</div></div></section>';
  } else P.traffic += '<section><h2>Traffic</h2><p class="muted">Traffic tracking is not set up yet.</p></section>';

  /* exams across accounts */
  var ex = D.exams.map(function(x){ var no = Math.max(0, x.n - x.answered), c = [x.missing ? x.missing + ' not in the file' : '', no ? no + ' without an answer' : '', x.red ? x.red + ' flagged red' : '', x.yellow ? x.yellow + ' flagged yellow' : ''].filter(Boolean);
    return { who:ADMIN_IDS[x.user_id] ? 'Me' : (acc[x.user_id] || {}).name || (acc[x.user_id] || {}).email || '', title:x.title, n:x.n, exp:x.expect, tries:x.attempts, ts:x.updated_at, c:c, bad:x.missing || x.red }; });
  var exBad = ex.filter(function(e){ return e.c.length; }), exL = XFILT === 'bad' ? exBad : ex;
  P.exams += '<section id="exams"><h2>Exams saved</h2>' + pills('xf', XFILT, [['all', 'All', ex.length], ['bad', 'To check', exBad.length]])
    + (exL.length ? '<table class="st"><thead><tr><th>Exam</th><th>Questions</th><th>To check</th><th>Saved</th></tr></thead><tbody>' + exL.map(function(e){ return '<tr><td>' + two(esc(e.title), esc(e.who)) + '</td><td>' + two(e.n + (e.exp && e.exp !== e.n ? ' of ' + e.exp : ''), e.tries ? num(e.tries, 'attempt') : '', 'questions') + '</td><td class="acts">' + (e.c.length ? '<span class="chk"><i class="' + (e.bad ? 'r' : 'w') + '"></i>' + e.c.join(', ') + '</span>' : '') + '</td><td>' + ago(e.ts) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nothing here.</p>') + '</section>';

  /* versions */
  var V = VER || { files:{}, fixes:[], commits:[] };
  SITE_HTML = '<div class="two"><section><h2>Versions live now</h2><div class="vers">' + (V.ext ? '<div><b>' + esc(V.ext) + '</b><span>Chrome extension</span></div>' : '') + Object.keys(V.files).map(function(k){ return '<div><b>v' + esc(V.files[k]) + '</b><span>' + esc(k) + '</span></div>'; }).join('') + '</div>'
    + (V.commits.length ? '<h3>Latest changes</h3>' + V.commits.map(function(c){ return '<div class="fi"><span class="muted sm mono">' + c.sha + '</span><span class="ft">' + esc(c.msg) + '</span><span class="muted sm">' + ago(c.ts) + '</span></div>'; }).join('') : '') + '</section>'
    + '<section><h2>Fix log <small>' + V.fixes.length + ' bugs fixed so far</small></h2>' + V.fixes.slice().reverse().slice(0, 14).map(function(f){ return '<div class="fi"><span class="tag">' + esc(f.area.replace('Exam Builder', 'Exam')) + '</span><span class="ft"><b>' + esc(f.what) + '.</b> ' + esc(f.fix) + '</span><span class="muted sm">' + esc(f.date.slice(5)) + '</span></div>'; }).join('') + '</section></div>';

  P.traffic = surfHTML() + homeHTML() + daysH + P.traffic;
  P.ext = extHTML(); P.emails = emailsHTML(); P.creators = creatorsHTML(); P.stems = stemsHTML(rows) + '<div class="two">' + featH + heatHTML() + '</div>';
  P.users = h; P.todo = TODO_HTML; P.site = SITE_HTML;
  P.home = stageHTML(rows, activeWeek)
    + planLinkHTML() + moneyHTML(rows) + '<div class="two"><div>' + needsHTML(openFb, realFb, acc) + quietHTML(rows) + '</div>' + feedH + '</div>';

  var was = MOVE && main.dataset.tab === TAB ? rowTops() : null; MOVE = false;
  /* redraw without losing your place: the search box, and how far each list was scrolled */
  var a0 = document.activeElement, qf = a0 && a0.id === 'q', same = main.dataset.tab === TAB, tops = same ? [].map.call(main.querySelectorAll('.feed,.scroll'), function(x){ return x.scrollTop; }) : [];
  drawNav(openFb.length, realFb.length);
  main.dataset.tab = TAB;
  main.innerHTML = (D.setup ? '<p class="bar">Setup is not finished. Run supabase/hq.sql in Supabase to see full 30-day totals, the exam table and the to-do lists.</p>' : '') + '<h1 class="ttl">' + TABS[TAB] + '</h1>' + P[TAB];
  if (same) [].forEach.call(main.querySelectorAll('.feed,.scroll'), function(x, i){ x.scrollTop = tops[i] || 0; });
  [].forEach.call(main.querySelectorAll('.go:not(a)'), function(x){ x.tabIndex = 0; });
  if (TAB === 'plan'){ drawPlan(); var pf = same && a0 && /^pl-/.test(a0.id) && document.getElementById(a0.id); if (pf) pf.focus({ preventScroll:true }); }
  if (qf){ var q = document.getElementById('q'); if (q){ q.focus(); q.setSelectionRange(q.value.length, q.value.length); } }
  stamp(); roll(same); if (was) travel(was);
}
function stamp(){
  var st = document.getElementById('stamp');
  var miss = D.miss.concat(D.hitsBad ? ['visits'] : []);
  st.textContent = (LIVE === 'live' ? 'Live' : LIVE === 'poll' ? 'Refreshing every 30 s' : 'Connecting') + ', updated ' + fTime.format(D.at) + (miss.length ? ' (could not load: ' + miss.join(', ') + ')' : '');
  st.className = 'stamp ' + (miss.length ? 'off' : LIVE);
}
/* Motion only where it explains something: a figure that counts to its new value, rows that travel when you sort. Short, and off when the system asks for less. */
var CALM = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches), SEENV = {}, MOVE = false;
function roll(same){
  [].forEach.call(main.querySelectorAll('.big b, .kpi b'), function(b){
    var key = b.parentNode.textContent.replace(b.textContent, '').slice(0, 24), txt = b.textContent, m = txt.match(/^(\D*)([\d,]+(?:\.\d+)?)(\D*)$/); if (!m) return;
    var to = +m[2].replace(/,/g, ''), dp = (m[2].split('.')[1] || '').length, first = !(key in SEENV), from = first ? 0 : SEENV[key]; SEENV[key] = to;
    if (CALM || from === to || (!first && !same) || document.visibilityState !== 'visible') return;
    var t0 = performance.now(), comma = m[2].indexOf(',') > 0;
    (function step(t){ if (!b.isConnected) return; var p = Math.min(1, Math.max(0, (t - t0) / 450)), v = from + (to - from) * (1 - Math.pow(1 - p, 3)); if (p < 1){ b.textContent = m[1] + (comma ? Math.round(v).toLocaleString('en-CA') : v.toFixed(dp)) + m[3]; requestAnimationFrame(step); } else b.textContent = txt; })(t0);
  });
}
function rowTops(){ var o = {}; [].forEach.call(main.querySelectorAll('#people tr[data-uid], #people tr[data-vid], #people tr[data-who]'), function(t){ o[t.dataset.uid || t.dataset.vid || t.dataset.who] = t.getBoundingClientRect().top; }); return o; }
function travel(was){ if (CALM) return; var now = rowTops(); [].forEach.call(main.querySelectorAll('#people tr[data-uid], #people tr[data-vid], #people tr[data-who]'), function(t){ var k = t.dataset.uid || t.dataset.vid || t.dataset.who; if (!t.animate) return; if (was[k] == null) t.animate([{ opacity:0 }, { opacity:1 }], { duration:180 }); else if (was[k] !== now[k]) t.animate([{ transform:'translateY(' + (was[k] - now[k]) + 'px)' }, { transform:'none' }], { duration:240, easing:'cubic-bezier(.2,.8,.2,1)' }); }); }
/* table cells: the main fact, the detail that belongs with it underneath. unit shows on a phone, where there are no headings. */
function two(main, sub, unit){ return (main === '' || main == null ? '' : '<b>' + main + (unit ? '<i class="u"> ' + unit + '</i>' : '') + '</b>') + (sub ? '<span class="sub">' + sub + '</span>' : ''); }
function num(n, one, many){ return n + ' ' + (n === 1 ? one : many || one + 's'); }
/* what to do about it, not what is wrong with it. Only the small mark carries colour: r = broken, w = worth a look */
function act(label, mark, at, tip){ var a = /href=/.test(at); return '<' + (a ? 'a' : 'button type="button"') + ' class="act" ' + at + (tip ? ' title="' + esc(tip) + '"' : '') + '>' + (mark ? '<i class="' + mark + '"></i>' : '') + label + '</' + (a ? 'a' : 'button') + '>'; }
function more(at, name){ return '<td class="more"><button type="button" class="dots" ' + at + ' aria-haspopup="menu" aria-label="More for ' + esc(name) + '">⋯</button></td>'; }
function firstName(n){ return String(n || '').split(' ')[0]; }
/* the ⋯ menu: one for the whole page, filled when it opens */
function closeMenu(){ var m = document.getElementById('menu'); if (m){ m.remove(); return true; } }
function openMenu(btn, items){
  closeMenu(); var m = document.createElement('div'); m.id = 'menu'; m.setAttribute('role', 'menu');
  items.filter(Boolean).forEach(function(x){ var b = document.createElement(x.href ? 'a' : 'button'); b.textContent = x.l; b.setAttribute('role', 'menuitem'); if (x.href) b.href = x.href; b.addEventListener('click', function(){ closeMenu(); if (x.f) x.f(); }); m.appendChild(b); });
  document.body.appendChild(m); var q = btn.getBoundingClientRect(); m.style.left = Math.max(8, q.right - m.offsetWidth) + 'px'; m.style.top = (q.bottom + m.offsetHeight + 8 > innerHeight ? q.top - m.offsetHeight - 4 : q.bottom + 4) + 'px'; m.style.transformOrigin = 'right ' + (q.bottom + m.offsetHeight + 8 > innerHeight ? 'bottom' : 'top'); if (CALM) m.style.animation = 'none'; m.firstChild.focus({ preventScroll:true });
  m.addEventListener('keydown', function(e){ var L = [].slice.call(m.children), i = L.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp'){ e.preventDefault(); L[(i + (e.key === 'ArrowDown' ? 1 : -1) + L.length) % L.length].focus(); } if (e.key === 'Escape' || e.key === 'Tab'){ e.stopPropagation(); closeMenu(); btn.focus(); } });
}
window.addEventListener('scroll', closeMenu, true);
document.addEventListener('click', function(e){ if (!e.target.closest) return;
  var see = e.target.closest('[data-see]'); if (see) return showPerson({ uid:see.dataset.see }); var sw = e.target.closest('[data-seewho]'); if (sw) return showPerson({ who:sw.dataset.seewho });
  var dm = e.target.closest('#dmore'); if (dm) return openMenu(dm, [].concat.apply([], GROUPS).filter(function(k){ return !DOCK[k]; }).map(function(k){ return { l:TABS[k], f:function(){ goTab(k); } }; }));
  var b = e.target.closest('.dots'); if (!b){ if (!e.target.closest('#menu')) closeMenu(); return; }
  if (b.dataset.rep){ var id = +b.dataset.rep, rp = D.fb.filter(function(x){ return x.id === id; })[0]; return openMenu(b, [{ l:'Open report', href:'feedback.html#r=' + id }, rp && rp.user_id && !ADMIN_IDS[rp.user_id] && { l:'See their activity', f:function(){ showPerson({ uid:rp.user_id }); } }, rp && { l:'Copy for Claude', f:function(){ navigator.clipboard.writeText(brief(rp)); } }]); }
  var u = D.users.filter(function(x){ return x.id === b.dataset.uid; })[0], fb = D.fb.filter(function(f){ return f.user_id === b.dataset.uid; })[0];
  openMenu(b, [{ l:'See activity', f:function(){ showPerson({ uid:b.dataset.uid, who:b.dataset.who || '' }); } }, fb && { l:'Open latest report', href:'feedback.html#r=' + fb.id },
    u && u.email && { l:'Write an email', href:'mailto:' + u.email + '?subject=' + encodeURIComponent('Your senior resident') }, u && u.email && { l:'Copy email address', f:function(){ navigator.clipboard.writeText(u.email); } }]);
});
function kpi(v, l, sub, cls, href){ var tag = href ? 'a' : 'div', at = href ? ' href="' + href + '"' + (/^http/.test(href) ? ' target="_blank" rel="noopener"' : '') : ''; return '<' + tag + at + ' class="kpi' + (cls ? ' ' + cls : '') + (href ? ' go' : '') + '"><b>' + v + '</b><span>' + l + '</span>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</' + tag + '>'; }

/* to-dos: each has a status, who it is on, and a short note on where it stands */
var LISTS = [['beta', 'Launch list'], ['running', 'Running list']];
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
main.addEventListener('click', function(e){ var ef = e.target.closest('[data-ef]'); if (ef){ EFILT = ef.dataset.ef; MOVE = true; render(); return; } var hd = e.target.closest('[data-hdays],[data-hdev]'); if (hd){ if (hd.dataset.hdays) HDAYS = hd.dataset.hdays; else HDEV = hd.dataset.hdev; render(); return; } var xf = e.target.closest('[data-xf]'); if (xf){ XFILT = xf.dataset.xf; render(); return; } var cp = e.target.closest('[data-copy]'); if (cp){ var r = D.fb.filter(function(x){ return x.id === +cp.dataset.copy; })[0]; if (r) navigator.clipboard.writeText(brief(r)).then(function(){ cp.textContent = 'Copied'; setTimeout(function(){ cp.textContent = 'Copy for Claude'; }, 1800); }); return; } var t = e.target.closest('th[data-k]'); if (!t) return; var k = t.dataset.k; SORT = { k:k, d:SORT.k === k ? -SORT.d : (/^(name|provider|plan)$/.test(k) ? 1 : -1) }; MOVE = true; render(); });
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
function busy(){ if (SLIDING) return true; if (document.getElementById('menu')) return true; var a = document.activeElement; return a && (a.isContentEditable || (a.tagName === 'INPUT' && a.type === 'text')); }
var due = null; function soon(){ clearTimeout(due); due = setTimeout(function(){ if (busy()) return soon(); load(); }, 1500); }
function goLive(){
  var ch = sb.channel('hq');
  ['sr_events', 'sr_feedback', 'sr_exams', 'sr_admin_todo'].forEach(function(t){ ch.on('postgres_changes', { event:'*', schema:'public', table:t }, soon); });
  ch.subscribe(function(st){ LIVE = st === 'SUBSCRIBED' ? 'live' : 'poll'; if (D) stamp(); });
}
setInterval(function(){ if (!busy() && document.visibilityState === 'visible') load(); }, 30000);
setInterval(function(){ VER = null; }, 10 * 60000);
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible') load(); });
document.getElementById('reload').onclick = function(){ VER = null; if (!HITTING) HITS = null; load(); };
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
  return '<table class="st"><thead><tr><th>Visitor</th><th>Last seen</th><th>Questions</th><th>Trouble</th></tr></thead><tbody>' + L.map(function(x, i){
    return '<tr class="go" data-who="' + esc(x.who) + '"><td>' + two('Visitor ' + (L.length - i), Object.keys(x.surf).join(', ')) + '</td><td>' + two(liveDot({ last:x.last }) + ago(x.last), x.calls > 1 ? 'First ' + ago(x.first) : '') + '</td><td>' + two(x.q, esc(Object.keys(x.feats).filter(function(f){ return f !== FEAT.coach; }).join(', ')), x.q === 1 ? 'question' : 'questions') + '</td><td class="acts">' + (x.fails ? '<span class="chk"><i class="w"></i>' + x.fails + ' did not go through</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>';
}

/* what everyone except the owner has cost since going live: summed from the token counts Anthropic returned on each call.
   Left out: the signed-in owner, and accounts that no longer exist (deleted test accounts). */
function launchCostKPI(){
  var tot = D.real.reduce(function(a, e){ return a + (+e.cost || 0); }, 0);
  return kpi(cad(tot), 'AI bill from students', 'since launch, not counting you');
}
/* the same bill as a month: on average, at the busiest seven days, and for the average student */
function paceKPI(){
  var days = Math.max(1, (Date.now() - LAUNCH) / 864e5), by = {}, tot = 0, best = 0;
  D.real.forEach(function(e){ var i = Math.floor((new Date(e.ts) - LAUNCH) / 864e5), c = +e.cost || 0; tot += c; by[i] = (by[i] || 0) + c; });
  for (var i = 0; i < days; i++){ var w = 0; for (var k = 0; k < 7; k++) w += by[i + k] || 0; if (w > best) best = w; }
  var n = planUsers().length;
  return kpi(cad(tot / days * 30), 'A month, on average', 'since launch') + kpi(cad(best / Math.min(7, days) * 30), 'A month at your busiest', 'the busiest 7 days, all month') + (n ? kpi(cad(tot / days * 30 / n), 'Average student, a month', num(n, 'student') + ' used the AI') : '');
}

/* the menu on the left (along the top on a phone) */
var TABS = { home:'Overview', users:'People', ext:'Extension', emails:'Emails', creators:'Creators', stems:'Stem Coach', exams:'Exams', traffic:'Traffic', plan:'Cost per student', cost:'AI bill', reports:'Reports', todo:'To-do', site:'Versions and fixes' };
var ANCHOR = { freetries:'users', people:'users' };   // sections inside a tab that a link can jump to
var SHORT = { plan:'Per student' };   // where the full name does not fit, under the phone icons
var GROUPS = [['home', 'plan'], ['users', 'ext', 'emails', 'creators'], ['stems', 'exams', 'traffic'], ['cost'], ['reports', 'todo', 'site']];
/* on a phone: the four you open most, within reach of a thumb, and More for the rest */
var DOCK = { home:'<path d="M4 11 12 4l8 7v9h-5v-6H9v6H4z"/>', users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c0-4 2.5-6 6.5-6s6.5 2 6.5 6M16 5a3.5 3.5 0 0 1 0 6.5M18 14.5c2.3.7 3.5 2.6 3.5 5.5"/>', plan:'<circle cx="12" cy="12" r="8.5"/><path d="M14.8 9.3c-.5-.9-1.5-1.3-2.8-1.3-1.6 0-2.7.7-2.7 1.9 0 2.8 5.6 1.3 5.6 4.2 0 1.2-1.2 2-2.9 2-1.4 0-2.5-.5-3-1.5M12 6.3v11.4"/>', reports:'<path d="M4 5h16v11h-8l-4.5 4v-4H4z"/>', more:'<path d="M5 12h.01M12 12h.01M19 12h.01" stroke-width="3"/>' };
/* the menu is built once and then only updated, so the highlight can slide from one tab to the next */
function drawNav(rep, real){
  var nav = document.getElementById('nav'), dock = document.getElementById('dock');
  if (!nav.firstChild){
    var b = function(k, inner){ return '<button type="button" data-hqtab="' + k + '"' + (inner && SHORT[k] ? ' aria-label="' + TABS[k] + '"' : '') + '>' + (inner || '') + '<em>' + (inner && SHORT[k] || TABS[k]) + '</em><span></span></button>'; };
    nav.innerHTML = '<i class="pill"></i>' + GROUPS.map(function(g){ return '<div>' + g.map(function(k){ return b(k); }).join('') + '</div>'; }).join('');
    var ic = function(k){ return '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">' + DOCK[k] + '</svg>'; };
    dock.innerHTML = '<i class="pill"></i>' + Object.keys(DOCK).map(function(k){ return k === 'more' ? '<button type="button" id="dmore" aria-haspopup="menu">' + ic(k) + '<em>More</em><span></span></button>' : b(k, ic(k)); }).join('');
  }
  var n = { reports:rep, todo:((D && D.todo) || []).filter(function(t){ return tst(t) !== 'done'; }).length };
  [].forEach.call(document.querySelectorAll('[data-hqtab]'), function(x){ var k = x.dataset.hqtab, sp = x.lastChild; x.classList.toggle('on', k === TAB); if (k === TAB) x.setAttribute('aria-current', 'page'); else x.removeAttribute('aria-current'); sp.textContent = n[k] || ''; sp.className = k === 'reports' && real ? 'r' : ''; });
  document.getElementById('dmore').classList.toggle('on', !DOCK[TAB]);
  slide();
}
function slide(){ ['nav', 'dock'].forEach(function(id){ var w = document.getElementById(id), on = w.querySelector('.on'), p = w.firstChild; if (!on || !on.offsetWidth) return; p.style.cssText = 'transform:translate(' + on.offsetLeft + 'px,' + on.offsetTop + 'px);width:' + on.offsetWidth + 'px;height:' + on.offsetHeight + 'px'; if (!w.classList.contains('go')) requestAnimationFrame(function(){ requestAnimationFrame(function(){ w.classList.add('go'); }); }); }); }
window.addEventListener('resize', slide); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (document.getElementById('nav').firstChild) slide(); });
function goTab(k, sec){ TAB = k; try { history.replaceState(null, '', '#' + k); } catch (e) {} if (D) render(); else drawNav(0, 0); var el = sec && document.getElementById(sec); if (el) el.scrollIntoView(); else window.scrollTo(0, 0); }
if (TABS[location.hash.slice(1)]) TAB = location.hash.slice(1);
window.addEventListener('hashchange', function(){ var k = location.hash.slice(1); if (TABS[k] && k !== TAB) goTab(k); });
document.addEventListener('click', function(e){ if (!e.target.closest) return; var b = e.target.closest('[data-hqtab]'); if (b) return goTab(b.dataset.hqtab);
  var a = e.target.closest('a[href^="#"]'), k = a && a.getAttribute('href').slice(1); if (k && (TABS[k] || ANCHOR[k])){ e.preventDefault(); goTab(ANCHOR[k] || k, ANCHOR[k] ? k : ''); } });

/* students who used it in a week: 0 is the last 7 days, 1 the 7 before that. Signed in, not you. */
function weekPeople(back){ var to = Date.now() - back * 7 * 864e5, from = to - 7 * 864e5, o = {}; D.real.forEach(function(e){ var t = +new Date(e.ts); if (e.user_id && t > from && t <= to) o[e.user_id] = 1; }); return Object.keys(o); }

/* Overview: the goal, how the weeks compare, and where people stop */
var GOAL = 25, GOAL_BY = '2027-01-31';
function useMap(){ var o = {}; D.real.forEach(function(e){ if (!e.user_id) return; var x = o[e.user_id] = o[e.user_id] || { n:0, q:0, d:{}, last:'' }; x.n++; if (e.feature === 'coach') x.q++; x.d[fDay.format(new Date(e.ts))] = 1; if (e.ts > x.last) x.last = e.ts; }); return o; }
function isQuiet(a){ return !!a.use && !a.on && Date.now() - new Date(a.use.last) > 7 * 864e5; }
function cad(n){ return 'CA$' + (n * FX).toFixed(2); }
function hbar(label, n, max, cls){ return '<div class="hbar' + (cls || '') + '"><span>' + label + '</span><div><i style="width:' + Math.min(100, n / Math.max(1, max) * 100) + '%"></i></div><em>' + n + '</em></div>'; }
function stageHTML(rows, n){
  var left = Math.floor((new Date(GOAL_BY + 'T23:59:59-06:00') - Date.now()) / 864e5), G = guestsNow();
  var on = rows.filter(isOn).map(function(a){ return '<li class="go" data-uid="' + esc(a.id) + '"><b>' + esc(a.name || a.email) + '</b><span>' + esc(whereNow(a)) + '</span></li>'; })
    .concat(G.map(function(g){ return '<li class="go" ' + (g.fromEv ? 'data-who' : 'data-vid') + '="' + esc(g.vid) + '"><b>No account</b><span>' + esc(g.where) + '</span></li>'; }));
  var more = on.length - 3; if (more > 0) on = on.slice(0, 3).concat('<li><a href="#users">' + more + ' more</a></li>');
  /* week by week, each bar against the goal */
  var wks = ''; for (var i = 0; i < 6 && Date.now() - i * 7 * 864e5 > +LAUNCH; i++){ var to = new Date(Date.now() - i * 7 * 864e5), from = new Date(Math.max(+LAUNCH, +to - 7 * 864e5 + 864e5)); wks += hbar(i ? fShort.format(from) + ' to ' + fShort.format(to) : 'Last 7 days', weekPeople(i).length, GOAL, i ? '' : ' on'); }
  var used = rows.filter(function(a){ return a.use; }), back = used.filter(function(a){ return Object.keys(a.use.d).length > 1; }).length, never = rows.length - used.length, quiet = used.filter(isQuiet).length;
  return '<section class="stage"><div class="lead"><p class="big"><b>' + n + '</b> student' + (n === 1 ? '' : 's') + ' in the last 7 days</p>'
    + '<p class="muted">' + (n >= GOAL ? 'Goal of ' + GOAL + ' reached.' : 'Goal is ' + GOAL + (left > 0 ? ', with ' + left + ' day' + (left === 1 ? '' : 's') + ' left.' : left === 0 ? ', and today is the last day.' : ', and the date has passed.')) + '</p>'
    + (on.length ? '<h2><i class="live"></i>On now</h2><ul class="onnow">' + on.join('') + '</ul>' : '<p class="muted">Nobody on right now.</p>') + '</div>'
    + '<div><h2>Week by week <small>a full bar is ' + GOAL + '</small></h2>' + wks + '</div>'
    + '<div><h2>Where people stop</h2>' + hbar('Signed up', rows.length, rows.length) + hbar('Used the AI', used.length, rows.length) + hbar('Came back another day', back, rows.length) + hbar('In the last 7 days', n, rows.length, ' on')
    + '<p class="sm links">' + [never ? '<button type="button" class="lnk" data-pf="none">' + never + ' never used it</button>' : '', quiet ? '<button type="button" class="lnk" data-pf="quiet">' + quiet + ' went quiet</button>' : ''].join('') + '</p></div></section>';
}
/* is it paying for itself: use, what it costs, and the one student who costs the most against the Resident price */
function moneyHTML(rows){
  var wk = Date.now() - 7 * 864e5, q7 = 0, q14 = 0, c7 = 0, cq = 0, q = 0, day = Math.max(1, Math.min(7, (Date.now() - LAUNCH) / 864e5));
  D.real.forEach(function(e){ var t = +new Date(e.ts), c = +e.cost || 0; if (e.feature === 'coach'){ q++; if (t > wk) q7++; else if (t > wk - 7 * 864e5) q14++; } if (/^(coach|followup|checkother|morehelp|attending|split)$/.test(e.feature)) cq += c; if (t > wk) c7 += c; });
  var top = rows.slice().sort(function(a, b){ return b.cost - a.cost; })[0], plan = function(re){ return rows.filter(function(a){ return a.sub && re.test(a.plan); }).length; }, trial = plan(/trial/);
  return '<div class="kpis">' + kpi(q7, 'Questions, last 7 days', q14 + ' the 7 days before', '', '#stems') + kpi(cad(c7), 'Cost, last 7 days', cad(c7 / day) + ' a day', '', '#cost') + kpi(q ? cad(cq / q) : 'None', 'Cost per question', 'follow-ups included', '', '#cost')
    + kpi(top && top.cost ? cad(top.cost) : 'None', 'Most expensive student', top && top.cost ? firstName(top.name || top.email) + ', 30 days. Resident is $20' : '', '', '#plan')
    + (CFG.BILLING_LIVE ? kpi(plan(/^(pro|resident|chief)$/), 'Paying', num(trial, 'trial') + ' running', '', '#users') : kpi('Off', 'Billing', 'nobody is charged yet')) + '</div>';
}
/* used it, then nothing for a week: the ones worth a personal email, heaviest users first */
function quietHTML(rows){
  var L = rows.filter(isQuiet).sort(function(a, b){ return b.use.n - a.use.n; }), days = function(a){ return Object.keys(a.use.d).length; };
  return '<section><h2>Went quiet <small>used it, then nothing for a week</small></h2>' + (L.slice(0, 5).map(function(a){ return '<div class="fi rp"><span class="ft"><b>' + esc(a.name || a.email) + '</b><span class="sub">' + (a.use.q ? num(a.use.q, 'question') : num(a.use.n, 'AI reply', 'AI replies')) + ' over ' + num(days(a), 'day') + ', last used ' + ago(a.use.last) + '</span></span>' + (a.email ? act('Write an email', '', 'href="mailto:' + esc(a.email) + '?subject=' + encodeURIComponent('Your senior resident') + '"') : '<span></span>') + '<button type="button" class="dots" data-uid="' + esc(a.id) + '" aria-haspopup="menu" aria-label="More for ' + esc(a.name || a.email) + '">⋯</button></div>'; }).join('') || '<p class="muted">Nobody. Everyone who tried it was back within the week.</p>')
    + (L.length > 5 ? '<p class="rest"><button type="button" class="lnk" data-pf="quiet">' + (L.length - 5) + ' more</button></p>' : '') + '</section>';
}
document.addEventListener('click', function(e){ var b = e.target.closest && e.target.closest('[data-pf]'); if (b){ EFILT = b.dataset.pf; Q = ''; goTab('users'); } });
var fHour = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, hour:'numeric', hour12:false });
function hourOf(d){ return parseInt(fHour.format(d), 10) % 24; }
/* Overview: only what needs Asim, or one line saying nothing does */
function needsHTML(openFb, realFb, acc){
  var L = [];
  realFb.concat(openFb.filter(function(f){ return realFb.indexOf(f) < 0; })).slice(0, 4).forEach(function(f){ var u = acc[f.user_id] || {}; L.push(repRow(f, realFb.indexOf(f) >= 0, u.name || u.email || f.email || 'Signed-out visitor')); });
  if (openFb.length > 4) L.push('<p class="rest"><a href="#reports">' + (openFb.length - 4) + ' more reports</a></p>');
  var row = function(b, sub, a){ return '<div class="fi rp"><span class="ft"><b>' + b + '</b><span class="sub">' + sub + '</span></span>' + a + '</div>'; };
  unusual().slice(0, 3).forEach(function(f){ L.push(row(esc(f.name), esc(f.why), act('Check use', 'w', f.uid ? 'data-see="' + esc(f.uid) + '"' : 'data-seewho="' + esc(f.who) + '"'))); });
  (D.emails || []).filter(function(e){ return e.status >= 300 && Date.now() - new Date(e.ts) < 7 * 864e5; }).slice(0, 2).forEach(function(e){ L.push(row(esc(e.kind) + ' email failed', esc(e.name || e.to_email || 'A visitor') + ', ' + ago(e.ts), act('Check email', 'r', 'href="#emails"'))); });
  return '<section class="needs"><h2>Needs you</h2>' + (L.join('') || '<p class="muted">Nothing. No open reports, failed emails or unusual use.</p>') + '</section>';
}
/* US dollars to Canadian: live rate, 1.43 if the rate service is down */
fetch('https://open.er-api.com/v6/latest/USD').then(function(r){ return r.json(); }).then(function(j){ var r = j && j.rates && +j.rates.CAD; if (r > 1 && r < 2){ FX = r; if (D) render(); } }).catch(function(){});

/* everything the project has cost on Anthropic since the first call, testing included: daily totals from the console */
function startCostKPI(){
  var since = (D.allEv || []).reduce(function(a, e){ return a + (+e.cost || 0); }, 0);
  return kpi('CA$' + ((BILL_USD + since) * FX).toFixed(2), 'Total since day 1', 'your testing included', '', 'https://platform.claude.com/cost');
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
function isOn(a){ return onNow(a.id) || !!(a.last && Date.now() - new Date(a.last) < 3 * 60000); }
function whereNow(a){ var lh = liveOf(a.id); return lh ? ((lh.meta && lh.meta.d) || SURF[lh.surface] || lh.surface) : savingNow(a.id) ? 'in an exam' : SURF[seenOf(a.id).surf] || ''; }
var EFILT = 'all', XFILT = 'all';
function pills(key, on, L){ return '<div class="efl">' + L.map(function(x){ return '<button type="button" data-' + key + '="' + x[0] + '" aria-pressed="' + (on === x[0]) + '"' + (on === x[0] ? ' class="on"' : '') + '>' + x[1] + ' <span>' + x[2] + '</span></button>'; }).join('') + '</div>'; }
var SURF = { app:'web app', ext:'extension', site:'website' };
/* what each person needs from you, as things to do */
function todosFor(rows, openFb, realFb){
  var odd = {}, err = {}, wk = Date.now() - 7 * 864e5; unusual().forEach(function(f){ if (f.uid) odd[f.uid] = f.why; });
  (D.launchEv || []).forEach(function(e){ if (e.user_id && !e.ok && +e.status !== 429 && +e.status !== 401 && new Date(e.ts) > wk) err[e.user_id] = (err[e.user_id] || 0) + 1; });
  rows.forEach(function(a){ var L = [], mine = openFb.filter(function(f){ return f.user_id === a.id; }), real = mine.filter(function(f){ return realFb.indexOf(f) >= 0; });
    if (mine.length) L.push(act(mine.length > 1 ? 'Read ' + mine.length + ' reports' : 'Read report', real.length ? 'r' : '', 'href="feedback.html#r=' + (real[0] || mine[0]).id + '"', real.length ? 'Looks like a real bug' : ''));
    else if (err[a.id]) L.push(act('Check errors', 'r', 'data-see="' + esc(a.id) + '"', num(err[a.id], 'error') + ' in the last 7 days'));
    if (odd[a.id]) L.push(act('Check use', 'w', 'data-see="' + esc(a.id) + '"', odd[a.id]));
    if ((D.emails || []).some(function(e){ return e.status >= 300 && e.to_email === a.email && new Date(e.ts) > wk; })) L.push(act('Check email', 'r', 'href="#emails"', 'An email to them failed'));
    a.acts = L; a.todo = L.length; });
}
/* one list of people: filter, search and sort. Whoever is on right now stays at the top. */
function peopleHTML(rows, openFb, realFb){
  var wk = Date.now() - 7 * 864e5, G = guestsNow(), U = useMap(); todosFor(rows, openFb, realFb);
  rows.forEach(function(a){ a.use = U[a.id]; a.on = isOn(a); a.seen = [seenOf(a.id).ts, a.last, a.signin, exSaveAt(a.id)].filter(Boolean).sort().pop() || ''; });
  var F = { all:['Everyone', function(){ return true; }], todo:['Needs you', function(a){ return a.todo; }], now:['On now', function(a){ return a.on; }], week:['Last 7 days', function(a){ return a.on || new Date(a.seen || 0) > wk; }], fresh:['New this week', function(a){ return new Date(a.joined) > wk; }], quiet:['Went quiet', isQuiet], none:['Never used the AI', function(a){ return !a.use; }] };
  var cols = [['name','Person'],['seen','Last seen'],['q','Questions'],['exams','Exams'],['todo','To do']], gOk = { all:1, now:1, week:1 };
  var list = rows.filter((F[EFILT] || F.all)[1]).filter(function(a){ return !Q || (a.name + ' ' + a.email).toLowerCase().indexOf(Q.toLowerCase()) >= 0; });
  list.sort(function(a, b){ if (a.on !== b.on) return a.on ? -1 : 1; var x = a[SORT.k], y = b[SORT.k]; if (typeof x === 'string') x = x.toLowerCase(); if (typeof y === 'string') y = y.toLowerCase(); if (x == null) x = typeof y === 'number' ? 0 : ''; if (y == null) y = typeof x === 'number' ? 0 : ''; return (x > y ? 1 : x < y ? -1 : 0) * SORT.d; });
  var guests = !gOk[EFILT] || Q ? [] : G, paid = { resident:'Resident plan', chief:'Chief plan', pro:'Resident plan', trial:'Resident trial', chief_trial:'Chief trial' };
  return '<section id="people"><div class="tools"><input id="q" type="search" aria-label="Search people" placeholder="Search name or email" value="' + esc(Q) + '">' + pills('ef', EFILT, Object.keys(F).map(function(k){ return [k, F[k][0], rows.filter(F[k][1]).length + (gOk[k] ? G.length : 0)]; })) + '</div>'
    + '<table class="st"><thead><tr>' + cols.map(function(c){ var on = SORT.k === c[0]; return '<th data-k="' + c[0] + '" tabindex="0"' + (on ? ' aria-sort="' + (SORT.d > 0 ? 'ascending' : 'descending') + '"' : '') + '>' + c[1] + (on ? (SORT.d > 0 ? ' ▲' : ' ▼') : '') + '</th>'; }).join('') + '<th><span class="vh">More</span></th></tr></thead><tbody>'
    + guests.map(function(g){ return '<tr class="go" ' + (g.fromEv ? 'data-who' : 'data-vid') + '="' + esc(g.vid) + '"><td>' + two('No account', 'Visitor ' + esc(String(g.vid || '').slice(-6))) + '</td><td>' + two('<span class="ok"><i class="live"></i>On now</span>', esc(g.where)) + '</td><td></td><td></td><td class="acts"></td><td class="more"></td></tr>'; }).join('')
    + list.map(function(a){ var st = [a.steps ? num(a.steps, 'step') : '', a.anki ? num(a.anki, 'Anki card') : ''].filter(Boolean).join(', ');
      return '<tr class="go" data-uid="' + esc(a.id) + '"><td>' + two(esc(a.name || a.email || 'No name'), (a.name ? esc(a.email || '') : '') + (paid[a.plan] ? ', ' + paid[a.plan] : '')) + '</td>'
        + '<td>' + (a.on ? two('<span class="ok"><i class="live"></i>On now</span>', esc(whereNow(a))) : two(ago(a.seen), a.joined ? 'Joined ' + fShort.format(new Date(a.joined)) : '')) + '</td>'
        + '<td>' + (a.q || st ? two(a.q || 0, st, a.q === 1 ? 'question' : 'questions') : '') + '</td>'
        + '<td>' + (a.exams || a.reads ? two(a.exams || 0, a.reads ? num(a.reads, 'page read', 'pages read') : '', a.exams === 1 ? 'exam' : 'exams') : '') + '</td>'
        + '<td class="acts">' + a.acts.join('') + '</td>' + more('data-uid="' + esc(a.id) + '"', a.name || a.email || 'this person') + '</tr>'; }).join('')
    + (list.length || guests.length ? '' : '<tr><td colspan="6" class="muted">' + (EFILT === 'todo' && !Q ? 'Nobody needs you right now.' : 'Nobody matches.') + '</td></tr>') + '</tbody></table></section>';
}
/* one report, in Reports and on the Overview: what happened, who and when underneath, what to do about it */
function repRow(f, real, who){ var t = f.triage; return '<div class="fi rp"><span class="ft"><b>' + esc((t && t.summary) || String(f.body || '').slice(0, 140) || 'No text') + '</b><span class="sub">' + esc(who) + ', ' + ago(f.ts) + '</span></span>' + act(real ? 'Look into bug' : 'Read report', real ? 'r' : '', 'href="feedback.html#r=' + f.id + (real ? '&go=1' : '') + '"') + '<button type="button" class="dots" data-rep="' + f.id + '" aria-haspopup="menu" aria-label="More for this report">⋯</button></div>'; }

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
function openPanel(html){ var m = document.getElementById('hqpanel'); if (!m){ m = document.createElement('div'); m.id = 'hqpanel'; m.setAttribute('role', 'dialog'); m.setAttribute('aria-modal', 'true'); m.setAttribute('aria-label', 'Details'); document.body.appendChild(m); m.offsetWidth; m.addEventListener('click', function(e){ if (e.target === m || (e.target.closest && e.target.closest('[data-close]'))) m.classList.remove('on'); }); }
  m.innerHTML = '<div class="pn"><button type="button" class="hb pnx" data-close="1" aria-label="Close">✕</button>' + html + '</div>'; m.classList.add('on'); }
async function showPerson(o){
  var u = o.uid ? (D.users.filter(function(x){ return x.id === o.uid; })[0] || null) : null, me = o.uid && ADMIN_IDS[o.uid];
  var title = me ? 'Me' : u ? (u.name || u.email) : (o.who || o.vid) ? 'Visitor without an account' : 'Someone';
  openPanel('<h2>' + esc(title) + '</h2><p class="muted">Loading…</p>');
  var q = sb.from('sr_events').select('*').order('ts', { ascending:false }).limit(60);
  q = o.uid ? q.eq('user_id', o.uid) : q.eq('who', o.who || '-');
  var r = await q, ev = reprice(r.data || []);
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
  h += '<h3>Recent activity <small class="muted sm">tap a question for details</small></h3>' + (ev.length ? '<table><thead><tr><th>What</th><th>How it went</th><th>When</th></tr></thead><tbody>' + ev.map(function(e){ var w = stWord(e), A = e.ok && e.feature === 'coach' ? att(e) : null;
    var how = !e.ok ? '<span class="' + (+e.status === 429 ? 'wrn' : 'bad') + '" title="' + esc(w[1]) + '">' + esc(w[0]) + '</span>' : A ? two(A.h ? (A.h.answered != null ? A.h.answered + (A.h.steps ? ' of ' + A.h.steps : '') + ' steps' : 'Finished') : '', A.anki ? num(A.anki, 'Anki card') : '') || '<span class="muted">Not worked through</span>' : '';
    return '<tr class="' + (e.ts === o.at ? 'flag ' : '') + (A ? 'pnq' : '') + '"' + (A ? ' data-det="' + esc(JSON.stringify({ t:A.h ? A.h.title : '', s:A.h ? A.h.steps : null, a:A.h ? A.h.answered : null, sl:A.h ? A.h.slips : null, k:A.anki })) + '"' : '') + '><td>' + two(esc(FEAT[e.feature] || e.feature), e.surface === 'ext' ? 'Extension' : 'Web') + '</td><td>' + how + '</td><td>' + when(e.ts) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No AI activity yet.</p>');
  /* exactly what they did on screen: every page and click, newest first */
  var hq2 = o.uid ? sb.from('sr_hits').select('ts,surface,page,ev,target,meta').eq('meta->>u', o.uid) : o.vid ? sb.from('sr_hits').select('ts,surface,page,ev,target,meta').eq('vid', o.vid) : null;
  if (hq2){ var hh = ((await hq2.order('ts', { ascending:false }).limit(150)).data || []).filter(function(x){ return x.ev !== 'beat' || (x.meta && x.meta.d); });
    var lastD = '', TL = [];
    hh.forEach(function(x){ var d = x.meta && x.meta.d; if (x.ev === 'beat'){ if (d && d !== lastD){ TL.push({ ts:x.ts, s:x.surface, w:d, t:'Working on it' }); lastD = d; } return; }
      var what = x.ev === 'view' ? 'Opened the page' : x.ev === 'leave' ? 'Left the page' : x.ev === 'click' || x.ev === 'first_click' ? 'Clicked ' + String(x.target || '').replace(/^[\w-]+: /, '') : x.ev === 'step' ? 'Scrolled to ' + partName(x.target) : x.ev === 'popup' ? 'Saw: ' + (x.target || '') : x.ev === 'jserr' ? 'Hit an error: ' + (x.target || '') : (x.target || x.ev);
      if (x.ev === 'first_click') return; TL.push({ ts:x.ts, s:x.surface, w:d || String(x.page || '').replace(/^\/app\/?/, 'app ').replace(/^\//, '') || 'home page', t:what }); });
    h += '<h3>What they did on screen <small class="muted sm">newest first</small></h3>' + (TL.length ? '<table><thead><tr><th>When</th><th>Where</th><th>What</th></tr></thead><tbody>' + TL.slice(0, 80).map(function(x){ return '<tr><td>' + new Date(x.ts).toLocaleTimeString('en-CA', { hour:'numeric', minute:'2-digit' }) + '<br><span class="muted sm">' + ago(x.ts) + '</span></td><td>' + esc((SURF[x.s] || x.s) + (x.w ? ' · ' + x.w : '')) + '</td><td>' + esc(x.t) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No page activity recorded.' + (o.who && !o.uid ? ' Their browser sends no page signals, so only the AI calls above show.' : '') + '</p>'); }
  openPanel(h);
}
document.addEventListener('click', function(e){
  if (!e.target.closest || e.target.closest('a,button,input,select,[contenteditable]')) return;
  var el = e.target.closest('.go[data-uid], .go[data-who], .go[data-vid], .go[data-fbgo]'); if (!el) return;
  if (el.dataset.fbgo){ location.href = 'feedback.html'; return; }
  showPerson({ uid:el.dataset.uid || '', who:el.dataset.who || '', vid:el.dataset.vid || '', at:el.dataset.at || '' });
});
document.addEventListener('keydown', function(e){
  if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('.go:not(a), th[data-k]')){ e.preventDefault(); e.target.click(); return; }
  if (e.key === 'Escape'){ var m = document.getElementById('hqpanel'); if (m) m.classList.remove('on'); } });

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
  h += '<section><h2>People on the extension <small>everyone since launch, green means on it right now, click a row for details</small></h2>' + (P.length ? '<table class="st"><thead><tr><th>Person</th><th>Last used</th><th>Questions</th><th>Trouble</th></tr></thead><tbody>' + P.map(function(x){
    var u = x.uid ? (D.users.filter(function(z){ return z.id === x.uid; })[0] || {}) : null, tr = [x.err ? num(x.err, 'error') : '', x.lim ? 'hit the limit ' + (x.lim === 1 ? 'once' : x.lim + ' times') : ''].filter(Boolean).join(', ');
    return '<tr class="go" ' + (x.uid ? 'data-uid="' + esc(x.uid) + '"' : 'data-who="' + esc(x.who) + '"') + '><td>' + two(esc(u ? u.name || u.email || 'A student' : 'No account'), esc(u ? (u.name ? u.email || '' : '') : 'Visitor ' + String(x.who).slice(-6))) + '</td><td>' + two(liveDot({ id:x.uid, last:x.last }) + ago(x.last), 'First ' + ago(x.first)) + '</td><td>' + two(x.q, num(x.rep, 'AI reply', 'AI replies'), x.q === 1 ? 'question' : 'questions') + '</td><td class="acts">' + (tr ? '<span class="chk"><i class="' + (x.err ? 'r' : 'w') + '"></i>' + tr + '</span>' : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">Nobody has used the extension yet.</p>') + '</section>';
  return h;
}

/* Cost per student tab: what a maxed-out student costs on each plan, next to what the heaviest real ones use.
   Only public facts are written here (plan prices, limits, list prices). What real students used is worked out from the signed-in data. */
/* u = US dollars each when too few calls were logged to measure it, on = the plans that have it (f, r, c), top = where the slider ends */
var PF = [
  { k:'q', n:'Stem Coach questions', u:0.04, m:'coach', on:'frc', g:'#2a2e32' },
  { k:'p', n:'Attending pages', u:0.007, m:'attending', on:'rc', top:600, g:'#5d646b' },
  { k:'h', n:'Follow-ups and more help', u:0.014, m:'side', on:'rc', top:600, g:'#737a81' },
  { k:'a', n:'Cloze Anki cards', u:0.0012, m:'anki', on:'frc', top:700, g:'#858c93' },
  { k:'v', n:'Hours of video to slides', u:0.062, on:'rc', top:60, g:'#a3a9af' },
  { k:'w', n:'Weak topics reviews', u:0.003, on:'rc', top:30, g:'#b7bcc1' },
  { k:'o', n:'Image occlusion cards', u:0.029, m:'occlusion', on:'c', top:120, g:'#6f767d' },
  { k:'e', n:'Exams built, 50 questions', u:0.19, on:'c', top:10, g:'#949ba1' }];
var PP = { f:{ n:'Free', d:0, day:3, m:30, vid:0 },
  r:{ n:'Resident', d:20, day:CFG.PRO_DAILY || 20, m:CFG.PRO_MONTHLY || 400, vid:20, vday:3 },
  c:{ n:'Chief', d:30, day:CFG.CHIEF_DAILY || 40, m:CFG.CHIEF_MONTHLY || 550, vid:60, vday:6 } };
/* the switches. live = the server does this today. Turn one off to see what it saves, or an idea on to see what it would */
var LIMS = [
  { k:'att', on:'rc', live:1, n:'Attending pages: 300 a month on Sonnet, then Haiku' },
  { k:'vid', on:'rc', live:1, n:'Video: 20 hours a month on Resident, 60 on Chief' },
  { k:'ex', on:'r', live:1, n:'Resident: one Exam Builder exam ever, to try it' },
  { k:'fu', on:'rc', live:0, n:'Follow-ups and more help: 300 a month on Sonnet, then Haiku' },
  { k:'th', on:'frc', live:0, n:'Coach: still Sonnet, with less hidden thinking' }];
var THINK = 0.42;   // the most that switch could save on a question, an estimate until it is tested
var LIGHT = 0.0005, SONNET_FIRST = 300;   // an attending page on Haiku, measured Dec 27
var PT = { avg:'Average', busy:'Heaviest real', max:'Maxed out', lim:'Every limit' }, OFFS = [0, 25, 50];
var PL = { p:'r', t:'max', off:0, lim:{}, n:25, cr:false, no:{}, q:{} }, SLIDING = false;
LIMS.forEach(function(l){ PL.lim[l.k] = !!l.live; });
function hasIt(f, p){ return f.on.indexOf(p) >= 0 || (f.k === 'e' && p === 'r' && PL.lim.ex); }
/* the most of a thing one month allows on a plan */
function mostOf(k, p){ return k === 'q' ? PP[p].m : k === 'e' ? (p === 'r' ? 1 : 10) : k === 'a' && p === 'f' ? 5 : k === 'v' ? (PL.lim.vid ? PP[p].vid : PP[p].vday * 30) : Infinity; }
/* US dollars for n of a thing. Past the first 300, pages (and follow-ups, if that switch is on) drop to Haiku, which costs a twentieth of Sonnet */
function costOf(k, n, U){ if (k === 'q' && PL.lim.th) return n * U.q * (1 - THINK); var low = k === 'p' && PL.lim.att ? LIGHT : k === 'h' && PL.lim.fu ? U.h / 20 : null; return low == null ? n * U[k] : Math.min(n, SONNET_FIRST) * U[k] + Math.max(0, n - SONNET_FIRST) * low; }
function planUsers(){ var o = {}; D.real.forEach(function(e){ if (e.user_id) o[e.user_id] = 1; }); return Object.keys(o); }
function grpOf(f){ return /^exam_/.test(f) ? 'e' : { attending:'p', anki:'a', occlusion:'o', video:'v', followup:'h', checkother:'h', morehelp:'h' }[f] || 'q'; }
/* what one of each costs: the average of the calls logged since launch, once there are ten */
function unitCosts(){ var by = {}, u = {}; D.launchEv.forEach(function(e){ if (!e.ok || (e.feature === 'attending' && /haiku/.test(e.model))) return; var g = grpOf(e.feature) === 'h' ? 'side' : e.feature, x = by[g] = by[g] || { n:0, c:0 }; x.n++; x.c += +e.cost || 0; }); PF.forEach(function(f){ var x = by[f.m]; f.live = !!x && x.n >= 10; u[f.k] = f.live ? x.c / x.n : f.u; }); return u; }
/* each real student at their own pace, stretched to 30 days. One day of use says nothing about a month, so those are left out, and nobody is stretched from less than a week. */
function planReal(){
  var by = {}; D.real.forEach(function(e){ if (!e.user_id) return; var x = by[e.user_id] = by[e.user_id] || { id:e.user_id, days:{}, a:e.ts, b:e.ts, n:{}, c:{} }, g = grpOf(e.feature); x.days[fDay.format(new Date(e.ts))] = 1; if (e.ts < x.a) x.a = e.ts; if (e.ts > x.b) x.b = e.ts; x.c[g] = (x.c[g] || 0) + (+e.cost || 0); if (g !== 'q' || e.feature === 'coach') x.n[g] = (x.n[g] || 0) + 1; });
  return Object.keys(by).map(function(k){ var x = by[k]; x.span = Math.round((new Date(fDay.format(new Date(x.b))) - new Date(fDay.format(new Date(x.a)))) / 864e5) + 1; x.f = 30 / Math.max(7, x.span); x.ex = D.exams.filter(function(e){ return e.user_id === k; }).length;
      x.month = Object.keys(x.c).reduce(function(t, g){ return t + x.c[g]; }, 0) * x.f; return x; })
    .filter(function(x){ return Object.keys(x.days).length > 1 && x.month > 0; }).sort(function(a, b){ return b.month - a.month; });
}
/* that student on this plan: what the plan does not have goes, what it limits is cut to the limit */
function onPlan(x, p, U){ return PF.reduce(function(t, f){ var g = f.k, c = (x.c[g] || 0) * x.f, n = g === 'e' || g === 'v' ? c / U[g] : (x.n[g] || 0) * x.f, m = Math.min(n, mostOf(g, p)); if (!c || !hasIt(f, p)) return t; return t + (n ? c * costOf(g, m, U) / (n * U[g]) : c); }, 0); }
function planQty(t, p, R, U){
  var M = PP[p].m, side = PP[p].day * 12 * 30, q, L;
  if (t === 'max') q = { q:M, p:M, h:0, a:M, v:30, w:30, o:60, e:10 };
  /* pages, follow-ups and more help share one daily limit, 12 times the questions. The worst case spends it on whatever costs most: follow-ups, unless they have their own monthly mark */
  else if (t === 'lim') q = PL.lim.fu ? { q:M, p:side - SONNET_FIRST, h:SONNET_FIRST, a:0, v:180, w:30, o:0, e:10 } : { q:M, p:0, h:side, a:0, v:180, w:30, o:0, e:10 };
  else { L = t === 'busy' ? R.slice(0, 1) : R; q = {}; if (t === 'busy' && L[0]) PF.forEach(function(f){ q[f.k] = f.k === 'e' || f.k === 'v' ? (L[0].c[f.k] || 0) * L[0].f / U[f.k] : (L[0].n[f.k] || 0) * L[0].f; });
    if (t === 'avg'){ var k = 30 / Math.max(1, (Date.now() - LAUNCH) / 864e5) / Math.max(1, planUsers().length); D.real.forEach(function(e){ if (!e.user_id) return; var g = grpOf(e.feature); if (g === 'e' || g === 'v') q[g] = (q[g] || 0) + (+e.cost || 0) / U[g] * k; else if (g !== 'q' || e.feature === 'coach') q[g] = (q[g] || 0) + k; }); } }
  PF.forEach(function(f){ q[f.k] = hasIt(f, p) ? Math.round(Math.min(q[f.k] || 0, mostOf(f.k, p))) : 0; });
  return q;
}
function qtyCost(q, U){ return PF.reduce(function(t, f){ return t + costOf(f.k, q[f.k] || 0, U); }, 0); }
/* what is left of the price after Stripe: 2.9% and 30 cents, plus 0.7% for subscriptions. Canadian dollars. */
function keeps(p, off){ var x = PP[p].d * (1 - off / 100); return x ? x - x * 0.036 - 0.3 : 0; }
function ca(n){ return (n < -0.004 ? '-' : '') + '$' + Math.abs(n).toFixed(2); }
function seg(label, k, list, on){ return '<div class="seg" role="group" aria-label="' + label + '"><span>' + label + '</span><div class="efl">' + list.map(function(x){ return '<button type="button" id="pl-' + k + '-' + x[0] + '" data-pl="' + k + '" data-v="' + x[0] + '" aria-pressed="' + (String(x[0]) === String(on)) + '"' + (String(x[0]) === String(on) ? ' class="on"' : '') + '>' + x[1] + '</button>'; }).join('') + '</div></div>'; }
function planHTML(){
  return '<section id="plan"><h2>What one student costs you a month <small>Canadian dollars</small></h2><div id="pl-pick"></div><p class="plh" id="pl-head" aria-live="polite"></p><p class="muted" id="pl-sub"></p><div id="pl-bars"></div></section>'
    + '<div class="two"><section><h2>Build a student <small>switch things off or drag them</small></h2><div id="pl-pre"></div>'
    + PF.map(function(f){ return '<div class="plr" id="pl-r-' + f.k + '"><label><input type="checkbox" id="pl-x-' + f.k + '" data-plx="' + f.k + '"><span><b>' + f.n + '</b><small></small></span></label><input type="range" min="0" id="pl-i-' + f.k + '" data-plq="' + f.k + '" aria-label="' + f.n + ' a month"><span class="pln"></span><b class="plc"></b></div>'; }).join('')
    + '<div class="plt"><span>AI cost a month</span><b id="pl-tot"></b></div>'
    + '<div class="plm"><label for="pl-n">Students like this one: <b id="pl-nv"></b></label><input type="range" id="pl-n" min="1" max="200"><label class="plk"><input type="checkbox" id="pl-cr"> Take off a US$100 monthly API credit</label><p id="pl-all"></p></div></section>'
    + '<section><h2>What you keep per student <small>after AI and card fees</small></h2><table class="st"><thead><tr><th>Pays</th><th>Average</th><th>Heaviest real</th><th>Maxed out</th></tr></thead><tbody id="pl-tb"></tbody></table>'
    + '<p class="muted sm plz">Measured: questions, attending pages, follow-ups and cards, from the calls logged since launch. Estimated: video hours, weak topics, image cards and exams. Maxed out means one attending page and one card per question, an hour of video a day, and every exam the plan allows. Follow-ups are left out of it, because students rarely use them. Exams count once per account, not every month. Not included: tax, hosting, foreign card fees and trials.</p></section></div>';
}
/* on the Overview: the one-line answer, and the way in */
function planLinkHTML(){
  var U = unitCosts(), g = function(p){ var n = keeps(p, 0) - qtyCost(planQty('max', p, [], U), U) * FX; return 'a ' + PP[p].n + ' student ' + (n < 0 ? 'loses' : 'makes') + ' you ' + ca(Math.abs(n)); };
  return '<a class="plink" href="#plan"><span><b>Cost per student</b><small>Maxed out, ' + g('r') + ' a month and ' + g('c') + '.</small></span><em>Open</em></a>';
}
function drawPlan(){
  var $ = function(i){ return document.getElementById('pl-' + i); }; if (!$('pick')) return;
  var p = PL.p, P = PP[p], M = P.m, U = unitCosts(), R = planReal(), one = function(f, q){ return costOf(f.k, q[f.k] || 0, U) * FX; };
  var mx = planQty('max', p, R, U), X = qtyCost(mx, U) * FX, N = keeps(p, PL.off), G = N - X;
  $('pick').innerHTML = seg('Plan', 'p', [['f', 'Free'], ['r', 'Resident $20'], ['c', 'Chief $30']], p) + (p === 'f' ? '' : seg('Discount', 'off', OFFS.map(function(x){ return [x, x ? x + '% off' : 'None']; }), PL.off))
    + '<div class="seg" role="group" aria-label="Limits"><span>Limits</span><div>' + LIMS.filter(function(l){ return l.on.indexOf(p) >= 0; }).map(function(l){ return '<label class="plk"><input type="checkbox" id="pl-l-' + l.k + '" data-pll="' + l.k + '"' + (PL.lim[l.k] ? ' checked' : '') + '><span>' + l.n + ' <small>' + (l.live ? 'Live' : l.k === 'th' ? 'Idea, not tested, best case' : 'Idea, not built') + '</small></span></label>'; }).join('') + '</div></div>';
  $('head').innerHTML = p === 'f' ? 'A maxed-out Free student costs you <b>' + ca(X) + '</b>.' : G < 0 ? 'A maxed-out ' + P.n + ' student loses you <b class="bad">' + ca(-G) + '</b>.' : 'A maxed-out ' + P.n + ' student still makes you <b>' + ca(G) + '</b>.';
  $('sub').innerHTML = P.day + ' questions a day, ' + M + ' a month' + (p === 'f' ? ', 5 cards in total, no video, no Exam Builder' : ', ' + (PL.lim.vid ? P.vid + ' hours of video a month' : P.vday + ' videos a day') + ', ' + (p === 'c' ? '10 exams per account' : PL.lim.ex ? 'one exam to try' : 'no Exam Builder')) + '.<br>Hitting every daily limit all month, at normal length: <b id="pl-worst">' + ca(qtyCost(planQty('lim', p, R, U), U) * FX) + '</b>. No student has come close.';
  var rows = []; if (N) rows.push({ n:'What you keep', s:'They pay ' + ca(P.d * (1 - PL.off / 100)) + ', then card fees', v:N, pay:1 });
  rows.push({ n:'Maxed out', s:'Every feature, used hard', v:X, parts:1 });
  R.slice(0, 4).sort(function(a, b){ return onPlan(b, p, U) - onPlan(a, p, U); }).forEach(function(x){ var u = D.users.filter(function(y){ return y.id === x.id; })[0] || {}, v = onPlan(x, p, U) * FX, real = x.month * FX, used = [x.n.q ? num(x.n.q, 'question') : '', x.n.a ? num(x.n.a, 'card') : '', x.ex ? num(x.ex, 'exam') : '', x.n.v ? num(x.n.v, 'video call') : ''].filter(Boolean).join(', ');
    rows.push({ uid:x.id, n:u.name || u.email || 'A student', s:(used ? used + ' in ' : 'Used it over ') + num(x.span, 'day') + (v < real * 0.98 ? '. ' + ca(real) + ' before this plan\'s limits' : ''), v:v }); });
  var sc = Math.max.apply(null, [0.01].concat(rows.map(function(r){ return r.v; })));
  $('bars').innerHTML = rows.map(function(r){ return '<div class="plb' + (r.pay ? ' pay' : '') + (r.uid ? ' go" tabindex="0" role="button" data-uid="' + esc(r.uid) : '') + '"><span><b>' + esc(r.n) + '</b><small>' + r.s + '</small></span><div>' + (r.parts ? PF.map(function(f){ var c = one(f, mx); return c ? '<i style="width:' + c / sc * 100 + '%;background:' + f.g + '" title="' + f.n + ' ' + ca(c) + '"></i>' : ''; }).join('') : '<i style="width:' + r.v / sc * 100 + '%"></i>') + '</div><em' + (N && !r.pay && r.v > N ? ' class="bad"' : '') + '>' + ca(r.v) + '</em></div>'
      + (r.parts ? '<p class="plkey">' + PF.filter(function(f){ return one(f, mx) >= 0.25; }).map(function(f){ return '<span><i style="background:' + f.g + '"></i>' + f.n + ' ' + ca(one(f, mx)) + '</span>'; }).join('') + '</p>' : ''); }).join('')
    + '<p class="muted sm">Real students are shown at the pace they kept while they were using it, stretched to 30 days. Anyone who used it on one day only is left out. Red means more than they would pay you.</p>';
  if (PL.t) PL.q = planQty(PL.t, p, R, U);
  $('pre').innerHTML = seg('Start from', 't', Object.keys(PT).map(function(k){ return [k, PT[k]]; }), PL.t);
  var Q = {}; PF.forEach(function(f){ var no = !hasIt(f, p), most = mostOf(f.k, p), off = no || !!PL.no[f.k], r = $('r-' + f.k), i = $('i-' + f.k), x = $('x-' + f.k); Q[f.k] = off ? 0 : Math.min(PL.q[f.k] || 0, most);
    i.max = most < Infinity ? most : Math.max(f.top, PL.t ? Q[f.k] : +i.max || 0); i.value = Q[f.k]; i.disabled = off; x.checked = !off; x.disabled = no; r.classList.toggle('off', off);
    r.querySelector('small').textContent = (f.live ? 'Measured, ' : 'Estimate, ') + (U[f.k] * FX * 100).toFixed(U[f.k] < 0.01 ? 2 : 1) + '¢ each'; r.querySelector('.pln').textContent = no ? 'Not on ' + P.n : Q[f.k]; r.querySelector('.plc').textContent = ca(one(f, Q)); });
  var C = qtyCost(Q, U) * FX, cred = PL.cr ? Math.min(100 * FX, PL.n * (C - one(PF.filter(function(f){ return f.k === 'v'; })[0], Q))) : 0, all = PL.n * (N - C) + cred;   // Google bills the video, so the credit does not touch it
  $('tot').textContent = ca(C); $('n').value = PL.n; $('nv').textContent = PL.n; $('cr').checked = PL.cr;
  $('all').innerHTML = 'You ' + (all < 0 ? 'lose' : 'keep') + ' <b' + (all < 0 ? ' class="bad"' : '') + '>' + ca(Math.abs(all)) + '</b> a month on ' + P.n + '. AI bill ' + ca(PL.n * C) + (cred ? ', the credit pays ' + ca(cred) + ' of it' : '') + '.';
  $('tb').innerHTML = [['f', 0]].concat(OFFS.map(function(o){ return ['r', o]; }), OFFS.map(function(o){ return ['c', o]; })).map(function(z){ var a = z[0], o = z[1], top = R[0];
    return '<tr><td>' + two(PP[a].n + (PP[a].d ? ' ' + ca(PP[a].d * (1 - o / 100)).replace('.00', '') : ''), PP[a].d ? (o ? o + '% off' : 'Full price') : 'Pays nothing') + '</td>' + [[qtyCost(planQty('avg', a, R, U), U), 'average'], [top ? onPlan(top, a, U) : null, 'heaviest real'], [qtyCost(planQty('max', a, R, U), U), 'maxed out']].map(function(c){ var g = keeps(a, o) - c[0] * FX; return '<td>' + (c[0] == null ? '' : two((g < -0.004 ? '<span class="bad">' + ca(g) + '</span>' : ca(g)), '', c[1])) + '</td>'; }).join('') + '</tr>'; }).join('');
}
main.addEventListener('click', function(e){ var b = e.target.closest('[data-pl]'); if (!b) return; var k = b.dataset.pl, v = b.dataset.v;
  if (k === 'off') PL.off = +v; else PL[k] = v; if (k === 't') PL.no = {};
  drawPlan(); var n = document.getElementById(b.id); if (n) n.focus({ preventScroll:true }); });
main.addEventListener('input', function(e){ var t = e.target, d = t.dataset; if (d.plq){ PL.q[d.plq] = +t.value; PL.t = ''; } else if (d.plx) PL.no[d.plx] = !t.checked; else if (d.pll){ PL.lim[d.pll] = t.checked; drawPlan(); var l = document.getElementById(t.id); if (l) l.focus({ preventScroll:true }); return; } else if (t.id === 'pl-n') PL.n = +t.value; else if (t.id === 'pl-cr') PL.cr = t.checked; else return; drawPlan(); });
main.addEventListener('pointerdown', function(e){ if (e.target.type === 'range') SLIDING = true; }); ['pointerup', 'pointercancel'].forEach(function(n){ window.addEventListener(n, function(){ SLIDING = false; }); });

/* who costs the most: every account plus visitors without one, last 30 days, highest first. Click a row for details. */
function costPeopleHTML(rows){
  var L = rows.filter(function(a){ return !ADMIN_IDS[a.id] && (a.cost || a.calls); }).map(function(a){ return { uid:a.id, name:a.name || a.email || 'A student', email:a.email || '', q:a.q || 0, rep:a.calls || 0, cost:a.cost || 0, last:a.last }; });
  anonList().forEach(function(x){ var c = (D.anon || []).filter(function(e){ return e.who === x.who; }).reduce(function(t, e){ return t + (+e.cost || 0); }, 0); if (c) L.push({ who:x.who, name:'Visitor without an account', email:'', q:x.q, rep:x.calls, cost:c, last:x.last }); });
  L.sort(function(a, b){ return b.cost - a.cost; });
  var tot = L.reduce(function(t, x){ return t + x.cost; }, 0);
  return '<section><h2>Cost per person <small>last 30 days, highest first, click a row for details</small></h2>' + (L.length ? '<table class="st"><thead><tr><th>Person</th><th>Cost</th><th>Questions</th><th>Last active</th><th><span class="vh">More</span></th></tr></thead><tbody>' + L.map(function(x){
    var pct = tot ? Math.round(x.cost / tot * 100) : 0;
    return '<tr class="go" ' + (x.uid ? 'data-uid="' + esc(x.uid) + '"' : 'data-who="' + esc(x.who) + '"') + '><td>' + two(esc(x.uid ? x.name : 'No account'), esc(x.uid ? (x.email === x.name ? '' : x.email) : 'Visitor ' + String(x.who).slice(-6))) + '</td><td>' + two('CA$' + (x.cost * FX).toFixed(2), '<span class="share"><i style="width:' + pct + '%"></i></span>' + pct + '%') + '</td><td>' + two(x.q, num(x.rep, 'AI reply', 'AI replies'), x.q === 1 ? 'question' : 'questions') + '</td><td>' + liveDot({ id:x.uid, last:x.last }) + ago(x.last) + '</td>' + more(x.uid ? 'data-uid="' + esc(x.uid) + '"' : 'data-who="' + esc(x.who) + '"', x.name) + '</tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No usage yet.</p>') + '</section>';
}

/* Emails tab: every email sent, who got it, when, and whether it went out */
function emailsHTML(){
  var L = D.emails;
  if (!L) return '<section><h2>Emails</h2><p class="muted">The email log turns on after the setup query is run in Supabase.</p></section>';
  var by = {}; L.forEach(function(e){ by[e.kind] = (by[e.kind] || 0) + 1; });
  var h = '<div class="kpis">' + kpi(L.length, 'Emails sent') + Object.keys(by).map(function(k){ return kpi(by[k], esc(MKIND[k] || k)); }).join('') + '</div>';
  return h + '<section><h2>Every email <small>newest first, click one to see it. All went out unless it says so</small></h2>' + (L.length ? '<table class="st"><thead><tr><th>Sent to</th><th>Email</th><th>When</th></tr></thead><tbody>' + L.map(function(e, i){
    var ok = (e.status && e.status < 300) || (!e.status && Date.now() - new Date(e.ts) > 10 * 60000);
    return '<tr class="go" data-mail="' + i + '"><td>' + (e.to_email ? two(esc(e.name || e.to_email), e.name ? esc(e.to_email) : '') : two('Visitor', 'Address not kept')) + '</td><td>' + two(esc(MKIND[e.kind] || e.kind), ok ? '' : e.status ? '<span class="bad">Failed, code ' + esc(e.status) + '</span>' : 'Sending') + '</td><td>' + when(e.ts) + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No emails yet.</p>') + '</section>';
}
/* click an email: what the student saw. New emails keep an exact copy in the log. Older ones are put back together from the wording used that day (emails/sent). */
var MAILS = { Welcome:['welcome-3', 'Welcome to My Senior Resident!'], Survey:['survey', "How's studying going? 📚"], 'Answers reminder':['answers-reminder', 'A quick note about your exams'], 'Check-in':['check-in', 'Glad you found us 👋'], back_up:['back-up', "We're back up"], back_up_copy:['back-up', "We're back up"], exam_checkin:['exam-checkin', 'How did your first exam go?'], 'Send to my computer':['send-link', 'Your My Senior Resident link'] };
var MKIND = { back_up:'Back up', back_up_copy:'Back up, your copy', exam_checkin:'Exam check-in' };
async function showMail(e){
  var head = function(subj, note){ return '<h2>' + esc(subj) + '</h2><p class="muted">To ' + esc(e.to_email ? (e.name && e.name !== e.to_email ? e.name + ', ' : '') + e.to_email : 'a visitor, address not kept') + '<br>' + fShort.format(new Date(e.ts)) + ', ' + fTime.format(new Date(e.ts)) + '</p>' + (note ? '<p class="muted sm">' + note + '</p>' : ''); };
  var M = MAILS[e.kind], tok = showMail.tok = {}, html = '', subj = M ? M[1] : MKIND[e.kind] || e.kind, note = '';
  openPanel(head(subj) + '<div class="sk mailsk" role="status" aria-label="Loading the email"></div>');
  try { var r = await sb.from('sr_email_log').select('subject,html,to_email').eq('ts', e.ts).limit(20), x = (r.data || []).filter(function(y){ return y.html && (y.to_email || '') === (e.to_email || ''); })[0]; if (x){ html = x.html; subj = x.subject || subj; } } catch (z) {}
  if (!html && M) try {
    var f = M[0]; if (e.kind === 'Welcome') f = e.ts < '2026-12-04' ? 'welcome-1' : e.ts < '2026-12-10' ? 'welcome-2' : f;
    var q = await fetch('../emails/sent/' + f + '.html'); if (!q.ok) throw 0; html = await q.text(); var nm = esc(firstName(e.name).trim());
    html = html.replace(/\{\{name_part\}\}/g, function(){ return nm ? ' ' + nm : ''; }).replace(/\{\{comma_name\}\}/g, function(){ return nm ? ', ' + nm : ''; }).replace(/\{\{first(_name)?\}\}/g, function(){ return nm || 'there'; }).replace(/\{\{exams\}\}/g, '[the names of their exams]');
    note = 'No copy was kept of this one, so it is rebuilt from the wording used that day.';
  } catch (z) { html = ''; }
  var m = document.getElementById('hqpanel'); if (showMail.tok !== tok || !m.classList.contains('on') || !m.querySelector('.mailsk')) return;
  openPanel(head(subj, note) + (html ? '<iframe class="mail" title="The email" sandbox="allow-same-origin"></iframe>' : '<p>Could not show this email. No copy of it was kept.</p>'));
  var fr = m.querySelector('iframe'); if (!fr) return;   // no scripts run in there and its links are off, so a look can never count as a student's click
  fr.onload = function(){ try { fr.style.height = fr.contentDocument.documentElement.scrollHeight + 'px'; } catch (z) {} };
  fr.srcdoc = html.replace(/<\/head>/i, '<style>a{pointer-events:none}</style></head>');
}
document.addEventListener('click', function(e){ var t = e.target.closest && e.target.closest('[data-mail]'); if (t && D.emails[+t.dataset.mail]) showMail(D.emails[+t.dataset.mail]); });
/* Stem Coach tab: steps clicked through and Anki cards, per person */
function stemsHTML(rows){
  var R = rows.filter(function(a){ return !ADMIN_IDS[a.id] && (a.q || a.steps || a.anki); }).sort(function(a, b){ return (b.q || 0) - (a.q || 0); });
  var g = D.cases || [], gs = g.filter(function(x){ return !(x.meta || {}).signed; });
  var tq = R.reduce(function(t, a){ return t + (a.q || 0); }, 0), ts = R.reduce(function(t, a){ return t + (a.steps || 0); }, 0), ta = R.reduce(function(t, a){ return t + (a.anki || 0); }, 0);
  var gSteps = gs.reduce(function(t, x){ return t + (+(x.meta || {}).answered || 0); }, 0);
  var h = '<div class="kpis">' + kpi(tq, 'Questions coached', 'signed-in students, 30 days') + kpi(ts, 'Steps clicked through') + kpi(tq ? (ts / tq).toFixed(1) : '0', 'Steps per question') + kpi(ta, 'Anki cards made') + kpi(tq ? (ta / tq).toFixed(2) : '0', 'Anki cards per question') + kpi(gs.length + ' / ' + gSteps, 'No-account questions / steps', 'since launch') + '</div>';
  return h + '<section><h2>Per person <small>click a row for details</small></h2>' + (R.length ? '<table class="st"><thead><tr><th>Person</th><th>Last active</th><th>Questions</th><th>Steps</th><th>Anki cards</th></tr></thead><tbody>' + R.map(function(a){ var per = function(n){ return a.q && n ? (n / a.q).toFixed(1) + ' per question' : ''; };
    return '<tr class="go" data-uid="' + esc(a.id) + '"><td>' + two(esc(a.name || a.email || ''), '') + '</td><td>' + liveDot(a) + ago(a.last) + '</td><td>' + two(a.q || 0, '', a.q === 1 ? 'question' : 'questions') + '</td><td>' + (a.steps ? two(a.steps, per(a.steps), 'steps') : '') + '</td><td>' + (a.anki ? two(a.anki, per(a.anki), a.anki === 1 ? 'Anki card' : 'Anki cards') : '') + '</td></tr>'; }).join('') + '</tbody></table>' : '<p class="muted">No Stem Coach use yet.</p>') + '<p class="muted sm">Steps count when a question is finished. Questions from before steps were tracked show 0.</p></section>';
}

/* tap a coached question in the panel: what happened on it */
document.addEventListener('click', function(e){
  var tr = e.target.closest && e.target.closest('#hqpanel tr.pnq'); if (!tr) return;
  var nx = tr.nextElementSibling; if (nx && nx.classList.contains('pndet')){ nx.remove(); return; }
  var d = {}; try { d = JSON.parse(tr.dataset.det || '{}'); } catch (z) {}
  var lines = [];
  lines.push(d.t ? '<b>' + esc(d.t) + '</b>' : '<b>Question not finished</b>');
  if (d.a != null) lines.push('Clicked through ' + d.a + (d.s ? ' of ' + d.s : '') + ' steps' + (d.sl ? ', ' + d.sl + ' wrong first try' : ', all right first try'));
  else if (d.t) lines.push('Finished. This one is from before steps were counted.');
  else lines.push('No steps clicked. The question was read and coached but never worked through.');
  lines.push(d.k ? d.k + ' Anki card' + (d.k > 1 ? 's' : '') + ' made' : 'No Anki cards made');
  var row = document.createElement('tr'); row.className = 'pndet'; row.innerHTML = '<td colspan="3">' + lines.join('<br>') + '</td>'; tr.after(row);
});

document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-me]'); if (!b) return;
  var L = []; try { L = JSON.parse(localStorage.getItem('hq_hidden') || '[]'); } catch (z) {}
  if (L.indexOf(b.dataset.me) < 0) L.push(b.dataset.me); localStorage.setItem('hq_hidden', JSON.stringify(L));
  var m = document.getElementById('hqpanel'); if (m) m.classList.remove('on'); load();
});

/* Traffic: people on the website, the web app and the extension, side by side */
function surfHTML(){
  if (!HITS) return '<section><h2>Website, web app and extension</h2>' + (D.hitsBad ? '<p class="muted">Could not load the visits. Press Refresh to try again.</p>' : '<div class="sk" style="height:120px" role="status" aria-label="Counting visits"></div>') + '</section>';
  var H = HITS, today = fDay.format(new Date()), wk = Date.now() - 7 * 864e5;
  var S = { site:['Website', 'People who visited the site'], app:['Web app', 'People who opened the app in a browser'], ext:['Extension', 'People who opened the Chrome extension'] };
  var out = {}; Object.keys(S).forEach(function(k){ out[k] = { l:{}, t:{}, w:{}, a:{} }; });
  (D.liveHits || []).forEach(function(r){ if (out[r.surface]) out[r.surface].l[r.vid] = 1; });
  H.forEach(function(r){ var o = out[r.surface]; if (!o) return; o.a[r.vid] = 1; var d = new Date(r.ts); if (d >= wk) o.w[r.vid] = 1; if (fDay.format(d) === today) o.t[r.vid] = 1; });
  var ai = {}; D.real.forEach(function(e){ var k = e.surface === 'ext' ? 'ext' : 'app'; ai[k] = ai[k] || {}; ai[k][e.user_id || e.who] = 1; });
  var n = function(o){ return Object.keys(o).length; };
  return '<section><h2>Website, web app and extension <small>right now means the page was open in the last 2 minutes</small></h2><div class="surf">' + Object.keys(S).map(function(k){ var o = out[k];
    return '<div class="sf"><h3>' + S[k][0] + '</h3><p class="muted sm">' + S[k][1] + '</p><div class="sflive"><b>' + (n(o.l) ? '<i class="live"></i>' : '') + n(o.l) + '</b> right now</div><div class="sfn"><div><b>' + n(o.t) + '</b><span>Today</span></div><div><b>' + n(o.w) + '</b><span>Last 7 days</span></div><div><b>' + n(o.a) + '</b><span>Since launch</span></div></div>'
      + (k !== 'site' ? '<p class="sm">' + n(ai[k] || {}) + ' used the AI since launch</p>' : '') + '</div>'; }).join('') + '</div></section>';
}

/* how far down the homepage people get. The parts in page order. One marked 1 shows only once somebody has reached it (it is not on every version of the page). */
var HOME_PARTS = [['get', 'What we do for you', 1], ['stuck', 'Story: stuck on a question'], ['chrome-extension', 'Story: Chrome extension'], ['phone-camera', 'Story: phone camera (phones only)'], ['stem-coach', 'Story: Stem Coach'], ['anki-cards', 'Story: Anki cards'], ['study-plan', 'Story: QBank planner'], ['exam-builder', 'Story: Exam Builder'], ['video-slides', 'Story: Video to slides'], ['end', 'Story: end, See plans'], ['close', 'Closing section', 1]];
function partName(k){ var p = HOME_PARTS.filter(function(x){ return x[0] === k; })[0]; return p ? p[1] : k; }
/* which of the main buttons a click was, or '' for anything else */
function homeBtn(r){
  var t = (r.meta && r.meta.t) || '', g = String(r.target || '');
  return t === 'demo: open' || /^hero: pick/.test(t) || /^Try (one|a) question/.test(g) ? 'demo' : /^pricing\.html|see plans/i.test(g + ' ' + t) ? 'plans' : /chromewebstore|Add to Chrome/i.test(g) ? 'store' : /^app\/(#(try|exam|plan|video|signup|signin))?(:|$)/.test(g) ? 'app' : '';
}
function homeHTML(){
  var top = '<section id="homepage"><h2>How far people get on the homepage <small>visits, not counting you, since ' + fShort.format(HOME_FROM) + '</small></h2>';
  if (HOMEV === null) return top + '<div class="sk" style="height:220px" role="status" aria-label="Counting homepage visits"></div></section>';
  if (HOMEV === false) return top + '<p class="muted">Could not load the homepage visits. Press Refresh to try again.</p></section>';
  var vu = vidUser(), since = Date.now() - HDAYS * 864e5, V = {};
  /* one visit is one sitting in one browser: the furthest part it stopped on, and the main buttons it pressed */
  HOMEV.forEach(function(r){
    if (ADMIN_IDS[vu[r.vid]] || HIDDEN[vu[r.vid]] || new Date(r.ts) < since || (HDEV !== 'all' && (r.dev === 'phone' ? 'phone' : 'big') !== HDEV)) return;
    var v = V[r.sid] = V[r.sid] || { far:-1, b:{} };
    if (r.ev === 'view') v.seen = 1;
    if (r.ev === 'step') HOME_PARTS.forEach(function(p, i){ if (p[0] === r.target && i > v.far) v.far = i; });
    if (r.ev === 'click'){ var b = homeBtn(r); if (b){ v.b[b] = 1; v.at = (r.meta && r.meta.s) || ''; } }   // newest first, so this ends on the first press
  });
  var L = Object.keys(V).map(function(k){ return V[k]; }).filter(function(v){ return v.seen; }), n = L.length, end = HOME_PARTS.map(function(p){ return p[0]; }).indexOf('end');
  var how = function(f){ return L.filter(f).length; }, bar = function(label, c){ return '<div class="hbar dep"><span>' + label + '</span><div><i style="width:' + (n ? c / n * 100 : 0) + '%"></i></div><em>' + c + (n ? ' · ' + Math.round(c / n * 100) + '%' : '') + '</em></div>'; };
  var picks = '<div class="tools">' + pills('hdays', HDAYS, [['7', 'Last 7 days', ''], ['30', 'Last 30 days', '']]) + pills('hdev', HDEV, [['all', 'All', ''], ['big', 'Computer', ''], ['phone', 'Phone', '']]) + '</div>';
  if (!n) return top + picks + '<p class="muted">No visits counted yet.</p></section>';
  var any = function(v){ return Object.keys(v.b).length; }, zone = function(v){ var i = HOME_PARTS.map(function(p){ return p[0]; }).indexOf(v.at); return i < 1 ? 'top' : i < end ? 'story' : 'end'; };
  return top + picks + '<div class="two"><div><h3>Got at least this far</h3>' + bar('Opened the homepage', n)
    + HOME_PARTS.map(function(p, i){ return p[2] && !how(function(v){ return v.far === i; }) ? '' : bar(p[1], how(function(v){ return v.far >= i; })); }).join('') + '</div>'
    + '<div><h3>Pressed a main button</h3>' + [['demo', 'Try a question (sample)'], ['app', 'Opened the app or sign up'], ['plans', 'Pricing or See plans'], ['store', 'Add to Chrome']].map(function(b){ return bar(b[1], how(function(v){ return v.b[b[0]]; })); }).join('') + bar('None of these', how(function(v){ return !any(v); }))
    + '<h3>Where the first press happened</h3>' + [['top', 'Before the laptop'], ['story', 'During the laptop story'], ['end', 'At the end']].map(function(z){ return bar(z[1], how(function(v){ return any(v) && zone(v) === z[0]; })); }).join('') + '</div></div></section>';
}

/* what the old Usage page showed, now split up: when people study (Stem Coach tab) and anything unusual (Overview and Cost) */
function heatHTML(){
  var fW = new Intl.DateTimeFormat('en-CA', { timeZone:TZ, weekday:'short' });
  var heat = {}, hm = 1, W = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
  D.real.forEach(function(e){ var d = new Date(e.ts), k = fW.format(d).slice(0, 3) + hourOf(d); heat[k] = (heat[k] || 0) + 1; if (heat[k] > hm) hm = heat[k]; });
  var hh = '<div class="heat"><div></div>' + Array.from({ length:24 }, function(_, x){ return '<div>' + (x % 3 ? '' : (x === 0 ? '12a' : x < 12 ? x + 'a' : x === 12 ? '12p' : (x - 12) + 'p')) + '</div>'; }).join('');
  W.forEach(function(w){ hh += '<div>' + w + '</div>'; for (var x = 0; x < 24; x++){ var v = heat[w + x] || 0; hh += '<div class="c" title="' + w + ' ' + x + ':00, ' + v + ' AI replies" style="opacity:' + (v ? 0.12 + 0.88 * v / hm : 0.04) + '"></div>'; } });
  return '<section><h2>When people study <small>since launch, Winnipeg time</small></h2><div class="wide">' + hh + '</div></div></section>';
}
  /* unusual use: a big day, a burst of exam reading, or many limit hits */
function unusual(){
  var ev = (D.launchEv || []).filter(function(e){ return !ADMIN_IDS[e.user_id]; });
  var per = {}; ev.forEach(function(e){ var k = e.user_id || e.who, p = per[k] = per[k] || { uid:e.user_id, who:e.who, day:{}, hr:{}, lim:0 }; var d = fDay.format(new Date(e.ts));
    if (!e.ok){ if (+e.status === 429) p.lim++; return; } p.day[d] = (p.day[d] || 0) + (+e.cost || 0); if (e.feature === 'exam_read'){ var hk = d + ' ' + hourOf(new Date(e.ts)); p.hr[hk] = (p.hr[hk] || 0) + 1; } });
  var acc = {}; (D.users || []).forEach(function(u){ acc[u.id] = u; });
  var flags = []; Object.keys(per).forEach(function(k){ var p = per[k], md = Math.max.apply(null, [0].concat(Object.values(p.day))), bh = Math.max.apply(null, [0].concat(Object.values(p.hr))), why = [];
    if (md > 3) why.push('CA$' + (md * FX).toFixed(2) + ' in one day'); if (bh > 26) why.push('about ' + Math.round(bh / 13) + ' exams in one hour'); if (p.lim > 5) why.push(p.lim + ' limit hits');
    if (why.length) flags.push({ uid:p.uid, who:p.who, name:p.uid ? ((acc[p.uid] || {}).name || (acc[p.uid] || {}).email || 'A student') : 'A visitor without an account', why:why.join(', ') }); });
  return flags;
}
function unusualHTML(){
  var L = unusual();
  return '<section><h2>Unusual use</h2>' + (L.length ? L.map(function(f){ return '<div class="fi go"' + (f.uid ? ' data-uid="' + esc(f.uid) + '"' : ' data-who="' + esc(f.who) + '"') + '><span class="tag w">Check</span><span class="ft"><b>' + esc(f.name) + '</b> ' + esc(f.why) + '</span></div>'; }).join('') : '<p class="muted">Nothing unusual: no one spent over CA$4 in a day, read a pile of exams in an hour, or kept hitting limits.</p>') + '</section>';
}
