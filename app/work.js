/* My Senior Resident, saved work: statistics, takeaways, missed steps and video slides follow the account (table sr_work).
   The text of a coached question is never sent: a missed step goes up as its type only. */
var WK = { p:Promise.resolve(true), t:0, quiet:false, look:0 };
var WK_LIVE = Date.parse('2026-12-30T00:00:00Z');   // accounts made later signed up under the new Privacy page, so they need no notice

/* ---------- small helpers ---------- */
function wkCanon(v){   // the database hands keys back in another order
  if (Array.isArray(v)) return '[' + v.map(wkCanon).join(',') + ']';
  if (v && typeof v === 'object') return '{' + Object.keys(v).sort().filter(function(k){ return v[k] !== undefined; }).map(function(k){ return JSON.stringify(k) + ':' + wkCanon(v[k]); }).join(',') + '}';
  return JSON.stringify(v === undefined ? null : v);
}
function wkHash(v){ var s = wkCanon(v), h = 5381; for (var i = 0; i < s.length; i++) h = (h * 33 ^ s.charCodeAt(i)) >>> 0; return s.length + '.' + h; }
/* a + sign * b, number by number, through nested objects */
function wkSum(a, b, sign){
  var o = {}; a = a || {}; b = b || {};
  Object.keys(Object.assign({}, a, b)).forEach(function(k){
    var x = a[k], y = b[k];
    if ((x && typeof x === 'object') || (y && typeof y === 'object')) o[k] = wkSum(x, y, sign);
    else o[k] = (+x || 0) + sign * (+y || 0);
  });
  return o;
}
function wkSome(o){ return Object.keys(o).some(function(k){ return o[k] && (typeof o[k] !== 'object' || wkSome(o[k])); }); }
function wkNums(s){ s = s || {}; return { days:s.days || {}, skills:s.skills || {}, acc:s.acc || {}, done:s.done || 0, first:s.first || 0 }; }
var WK_LIST = {
  hist:{ key:'sr_hist_v1', max:200 },
  pearls:{ key:'sr_pearls_v1', max:400 },
  miss:{ key:'sr_miss_v1', max:200, out:function(m){ return { id:m.id, src:m.src || '', num:m.num || '', qid:m.qid || '', ts:m.ts || 0, slips:(m.slips || []).map(function(s){ return { k:s.k }; }) }; } }
};
/* both lists, each item once. What this device holds wins, because it can carry more than the account does */
function wkMerge(mine, theirs, max){
  var have = {}; mine.forEach(function(x){ have[x.id] = 1; });
  return mine.concat(theirs.filter(function(x){ return !have[x.id]; })).sort(function(a, b){ return (b.ts || 0) - (a.ts || 0) || (a.id < b.id ? 1 : a.id > b.id ? -1 : 0); }).slice(0, max);
}
function wkMark(id, v){ var m = lsGet('sr_work_m', {}); if (v) m[id] = v; else delete m[id]; lsSet('sr_work_m', m); }
function wkGone(id, on){ var g = lsGet('sr_vid_gone', {}); if (on === undefined) return g; if (on) g[id] = 1; else delete g[id]; lsSet('sr_vid_gone', g); }

/* ---------- the notice ---------- */
function wkOk(){ return !!SR.user && (lsGet('sr_work_ok', '') === SR.user.id || Date.parse(SR.user.created_at) >= WK_LIVE); }
function wkAgree(){ if (SR.user) lsSet('sr_work_ok', SR.user.id); var n = document.getElementById('srWork'); if (n) n.remove(); }
function wkNotice(){
  if (document.getElementById('srWork') || (typeof EX !== 'undefined' && EX.run)) return;   // never over an exam
  var d = document.createElement('div'); d.id = 'srWork'; d.setAttribute('role', 'region'); d.setAttribute('aria-label', 'Your work now saves to your account');
  d.innerHTML = '<p><b>Your work now saves to your account.</b> Statistics, takeaways and video slides will follow you to every device. <a href="../privacy.html" target="_blank" rel="noopener">Privacy</a></p><button type="button" class="btn" data-wk="ok">Got it</button>';
  document.body.appendChild(d);
}
document.addEventListener('click', function(e){ if (e.target.closest('[data-wk="ok"]')){ wkAgree(); workSync(); } });

/* ---------- sending and fetching ---------- */
function workSoon(){ if (WK.quiet || !SR.user) return; clearTimeout(WK.t); WK.t = setTimeout(workSync, 3000); }
/* one at a time, also across tabs of the same browser */
function workSync(){
  clearTimeout(WK.t);
  var go = function(){ return navigator.locks ? navigator.locks.request('sr_work', wkRun) : wkRun(); };
  return WK.p = WK.p.then(go, go).catch(function(){ return false; });
}
async function wkRun(){
  if (!(SR.sb && SR.user) || SR.wiping) return true;
  var uid = SR.user.id, T = function(){ return SR.sb.from('sr_work'); }, drew = false;
  function same(){ if (SR.wiping || !SR.user || SR.user.id !== uid) throw new Error('left'); }
  async function ask(q){ var r = await q; same(); if (r.error) throw r.error; return r.data || []; }
  var head = {}, rows = await ask(T().select('id,updated_at').eq('user_id', uid).order('updated_at', { ascending:false }));
  rows.forEach(function(r){ head[r.id] = r.updated_at; });
  if (!wkOk()){ if (rows.length) wkAgree(); else { wkNotice(); return false; } }   // rows mean the notice was read on another device
  async function get(id){ var d = await ask(T().select('data,updated_at').eq('user_id', uid).eq('id', id)); if (!d[0]){ delete head[id]; return null; } head[id] = d[0].updated_at; return d[0].data; }
  /* writes only over the copy that was read. false: another device got there first */
  async function put(id, data){
    var at = new Date().toISOString(), r;
    if (head[id]) r = await T().update({ data:data, updated_at:at }).eq('user_id', uid).eq('id', id).eq('updated_at', head[id]).select('id,updated_at');
    else r = await T().insert({ user_id:uid, id:id, data:data, updated_at:at }).select('id,updated_at');
    same();
    if (r.error){ if (r.error.code === '23505'){ head[id] = '?'; return false; } throw r.error; }
    if (!r.data || !r.data[0]){ head[id] = '?'; return false; }
    head[id] = r.data[0].updated_at; return true;
  }

  /* lists: both devices' items are kept */
  for (var id in WK_LIST){
    var L = WK_LIST[id], out = function(l){ return L.out ? l.map(L.out) : l; }, ok = false;
    for (var n = 0; n < 5 && !ok; n++){
      var m = lsGet('sr_work_m', {})[id] || {}, far = null;
      if (head[id] && head[id] !== m.at) far = await get(id) || [];
      var mine = lsGet(L.key, []);
      if (far){ var both = wkMerge(mine, far, L.max); if (wkCanon(both) !== wkCanon(mine)){ if (!lsSet(L.key, both)) return false; mine = both; drew = true; } }
      var send = out(mine), h = wkHash(send);
      if (far ? h === wkHash(far) : head[id] ? h === m.h : !send.length) ok = true;
      else ok = await put(id, send);
      if (ok && head[id]) wkMark(id, { at:head[id], h:h });
    }
    if (!ok) return false;
  }
  hist = lsGet('sr_hist_v1', hist); pearls = lsGet('sr_pearls_v1', pearls);

  /* statistics are counters, so only what was added here since the last save is added to the account.
     _b is what the account held then. _p is a save whose answer never came back: the account says whether it arrived. */
  var done = false;
  for (var k = 0; k < 5 && !done; k++){
    var mk = lsGet('sr_work_m', {}).stats || {}, R = null, st;
    if (head.stats && head.stats !== mk.at) R = await get('stats');
    st = lsGet('sr_stats_v1', {});
    if (R && st._p && (R.ops || {})[DEVICE] === st._p.id) st._b = st._p.b;
    if (R || !head.stats){
      var add = wkSum(wkNums(st), head.stats ? st._b : {}, -1);
      if (R && wkSome(wkSum(wkNums(R), st._b, -1))) drew = true;
      st = Object.assign(wkSum(wkNums(R), add, 1), { _b:wkNums(R), ops:(R && R.ops) || {} });
    }
    delete st._p;
    var now = JSON.parse(JSON.stringify(wkNums(st)));
    if (!wkSome(wkSum(now, st._b, -1))){ if (!lsSet('sr_stats_v1', st)) return false; if (head.stats) wkMark('stats', { at:head.stats }); done = true; break; }
    var op = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), ops = Object.assign({}, st.ops); ops[DEVICE] = op;
    st._p = { id:op, b:now }; if (!lsSet('sr_stats_v1', st)) return false;
    done = await put('stats', Object.assign({}, now, { ops:ops }));
    if (done){ st = lsGet('sr_stats_v1', st); st._b = now; st.ops = ops; delete st._p; if (!lsSet('sr_stats_v1', st)) return false; wkMark('stats', { at:head.stats }); }
  }
  stats = lsGet('sr_stats_v1', stats); if (!stats.acc) stats.acc = {};
  if (!done) return false;

  /* videos: one row each, the newer change wins, and one removed on any device is removed on all */
  var gone = Object.keys(wkGone()).filter(function(v){ if (vids.some(function(x){ return x.id === v; })){ wkGone(v, false); return false; } return true; });
  if (gone.length){ await ask(T().delete().eq('user_id', uid).in('id', gone.map(function(v){ return 'vid:' + v; }))); gone.forEach(function(v){ delete head['vid:' + v]; wkMark('vid:' + v); wkGone(v, false); }); }
  var M = lsGet('sr_work_m', {}), open = function(v){ return VD.busy === v || VD.id === v; }, all = vids.map(function(v){ return v.id; });
  Object.keys(head).forEach(function(r){ if (/^vid:/.test(r) && all.indexOf(r.slice(4)) < 0) all.push(r.slice(4)); });
  async function video(v){
    var key = 'vid:' + v, mm = M[key], l = vids.filter(function(x){ return x.id === v; })[0]; if (VD.busy === v) return true;   // still being written, saved when it is finished
    if (!l && mm) return true;                       // this browser had no room for it. The account keeps it
    if (l && mm && !head[key]){ if (!open(v)){ keep(vids.filter(function(x){ return x.id !== v; })); wkMark(key); } return true; }   // removed on another device
    var lh = l && wkHash(l), changed = l && (!mm || mm.h !== lh);
    if (head[key] && (!mm || mm.at !== head[key])){
      var f = await get(key); if (!f) return true;
      if (VD.busy === v || wkGone()[v]) return true;
      l = vids.filter(function(x){ return x.id === v; })[0];
      if (!l || (!open(v) && (!changed || (f.s || []).length > (l.s || []).length))){
        keep(vids.filter(function(x){ return x.id !== v; }).concat([f]).sort(function(a, b){ return (b.ts || 0) - (a.ts || 0); }));
        wkMark(key, { at:head[key], h:wkHash(f) }); return true;
      }
      if (wkHash(l) === wkHash(f)){ wkMark(key, { at:head[key], h:wkHash(l) }); return true; }
      changed = true;
    }
    if (!changed) return true;
    var copy = JSON.parse(JSON.stringify(l)), sent = await put(key, copy);
    if (sent) wkMark(key, { at:head[key], h:wkHash(copy) });
    return sent;
  }
  function keep(list){ var was = VD.msg; WK.quiet = true; vids = list; vdSave(); WK.quiet = false; VD.msg = was; drew = true; }
  var good = true;
  async function lane(){ while (all.length){ if (!await video(all.shift())) good = false; } }
  await Promise.all([lane(), lane(), lane(), lane()]);

  if (drew && typeof renderStage === 'function' && (view === 'review' || (view === 'video' && !VD.id && !VD.busy && !(document.activeElement && document.activeElement.id === 'vdUrl')))) try { renderStage(); } catch(e){}   // a drawing fault is not a failed save
  if (!good) workSoon();
  return good;
}

SR.flush.push(async function(){
  if (!SR.user || !(stats.done || pearls.length || hist.length || vids.length || Object.keys(wkGone()).length)) return true;
  return workSync();
});
SR.onAuth(function(u){ if (u) workSync(); else { var n = document.getElementById('srWork'); if (n) n.remove(); } });
window.addEventListener('online', workSoon);
document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'visible' && Date.now() - WK.look > 60000){ WK.look = Date.now(); workSoon(); } });
