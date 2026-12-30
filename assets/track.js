/* First-party usage analytics. No cookies, no third parties: a random visitor id kept in this browser, the account id while signed in,
   which page, which button, how long, which device type. Sent in small batches to our own database (sr_hits). */
(function(){
  if (window.__srTrack) return; window.__srTrack = 1;
  var C = window.SR_CONFIG || window.CFG || {}; if (!C.SUPABASE_URL || !C.SUPABASE_ANON_KEY) return;
  var off = false; try { off = localStorage.getItem('sr_noan') === '1'; } catch (z) {}
  if (off || navigator.globalPrivacyControl === true || navigator.doNotTrack === '1' || /bot|crawl|spider|headless|lighthouse/i.test(navigator.userAgent)){ window.srTrack = window.srPopup = function(){}; return; }
  function rid(){ return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }
  function ls(k, v){ try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch(e){ return null; } }
  function ss(k, v){ try { if (v === undefined) return sessionStorage.getItem(k); sessionStorage.setItem(k, v); } catch(e){ return null; } }
  var fresh = !ls('sr_vid'), vid = ls('sr_vid') || rid(); ls('sr_vid', vid);
  var last = +ls('sr_vlast') || 0, sid = ss('sr_sid'); if (!sid || Date.now() - last > 30 * 60000){ sid = rid(); ss('sr_sid', sid); } ls('sr_vlast', Date.now());
  if (/[?&]bg=1/.test(location.search)) return;   // the extension's hidden background copy is not a person
  var embed = /[?&]embed=1/.test(location.search), app = /\/app\//.test(location.pathname);
  var surface = embed ? 'ext' : app ? 'app' : 'site';
  var ua = navigator.userAgent, dev = /iPad|Tablet/i.test(ua) ? 'tablet' : /Mobi|iPhone|Android/i.test(ua) ? 'phone' : 'desktop';
  var br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : /Firefox\//.test(ua) ? 'Firefox' : 'Other';
  var os = /Mac OS X/.test(ua) && !/iPhone|iPad/.test(ua) ? 'Mac' : /Windows/.test(ua) ? 'Windows' : /iPhone|iPad/.test(ua) ? 'iOS' : /Android/.test(ua) ? 'Android' : /Linux|CrOS/.test(ua) ? 'Linux' : 'Other';
  var ref = ''; try { var r = document.referrer ? new URL(document.referrer) : null; if (r && r.host !== location.host) ref = r.host.replace(/^www\./, ''); } catch(e){}
  var q = new URLSearchParams(location.search), utm = [q.get('utm_source'), q.get('utm_campaign')].filter(Boolean).join('/') || q.get('ref') || '';
  function page(){ var p = location.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, ''); var h = (location.hash || '').replace(/[?&].*$/, ''); if (/token|code=|error/i.test(h) || h.length > 30) h = '#signin'; return (p + (app ? h : '')).slice(0, 80); }
  var home = surface === 'site' && page() === '/';
  function signed(){ try { return !!(window.SR && SR.user); } catch(e){ return false; } }
  var buf = [], firstDone = {}, t0 = Date.now(), active = 0, lastAct = Date.now(), maxScroll = 0, n = 0;
  /* on the app, tie the row to the signed-in account so HQ can show who is on right now */
  var n0 = Date.now();
  function uidMeta(){ try { if (!(window.SR && SR.user && SR.user.id)) return null; var m = { u:SR.user.id }; if (typeof window.srDoing === 'function'){ var d = srDoing(); if (d) m.d = String(d).slice(0, 80); } return m; } catch (e) { return null; } }
  function push(ev, target, extra){
    if (Date.now() - n0 > 600000){ n = 0; n0 = Date.now(); }
    if (n++ > 400) return;   // a runaway page never floods the table: at most 400 rows per 10 minutes, so a long exam is still tracked to the end
    buf.push(Object.assign({ vid:vid, sid:sid, surface:surface, page:page(), ev:ev, target:String(target || '').slice(0, 80), ref:ref, utm:utm.slice(0, 60), dev:dev, br:br, os:os, w:Math.round(innerWidth / 10) * 10, signed:signed(), fresh:fresh, secs:null, scroll:null, meta:uidMeta() }, extra || {}));
    if (buf.length >= 15) flush();
  }
  /* every row in one insert must carry the same columns, or the database refuses the whole batch. push() gives every row secs, scroll and meta. */
  function flush(keep){
    if (!buf.length) return; var rows = buf; buf = [];
    try { fetch(C.SUPABASE_URL + '/rest/'+'v1/sr_hits', { method:'POST', keepalive:!!keep, headers:{ 'Content-Type':'application/json', apikey:C.SUPABASE_ANON_KEY, Authorization:'Bearer ' + C.SUPABASE_ANON_KEY, Prefer:'return=minimal' }, body:JSON.stringify(rows) }).catch(function(){}); } catch(e){}
  }
  function label(el){
    var d = el.dataset || {};
    var k = d.act || d.ex || d.acct || d.nav || d.tab || d.go || d.f || el.id || el.getAttribute('aria-label') || '';
    if (/^(pick|strike|cross|open|other)$/.test(d.act || d.ex || '') || d.case != null) return d.act || d.ex || 'question tab';   // never the words of a question, a choice or an exam's name
    var t = (el.innerText || el.value || el.title || '').replace(/\s+/g, ' ').trim().slice(0, 40);
    if (el.tagName === 'A' && el.getAttribute('href')) k = k || el.getAttribute('href').replace(/^https?:\/\/(www\.)?myseniorresident\.com/, '').slice(0, 50);
    return (k && t && k !== t ? k + ': ' + t : (k || t || el.tagName.toLowerCase())).slice(0, 80);
  }
  document.addEventListener('click', function(e){
    var el = e.target.closest && e.target.closest('a,button,[data-act],[data-ex],[role=button],summary,input[type=checkbox],input[type=radio],select,label');
    if (!el || el.closest('[data-notrack]')) return;
    if (el.tagName === 'INPUT' && /password|email|text/.test(el.type)) return;
    var L = label(el), pg = page();
    if (!firstDone[pg]){ firstDone[pg] = 1; push('first_click', L, { secs:Math.round((Date.now() - t0) / 1000) }); }
    var tag = home ? el.closest('[data-track]') : null;   // on the homepage, also which button it was and which part was on screen
    push('click', L, home ? { meta:Object.assign({ s:part() }, tag ? { t:String(tag.dataset.track).slice(0, 40) } : null, uidMeta()) } : null);
    if (el.tagName === 'A' || el.tagName === 'BUTTON') flush(true);
  }, true);
  var lastPage = page(); push('view', '', { secs:0 });
  /* how far down the homepage a visit gets: each part someone stops on, about half a second or more, is noted once a page load. assets/story.js names the
     scenes of the laptop story (srScene). A section outside the story takes part with data-step="name", and its label goes in HOME_PARTS in app/hq.js. */
  function part(){
    var s = window.srScene ? srScene() : ''; if (s) return s;
    [].forEach.call(document.querySelectorAll('[data-step]'), function(e){ var b = e.getBoundingClientRect(); if (b.top < innerHeight * .6 && b.bottom > 0) s = e.dataset.step; });
    return s;
  }
  if (home){ var partT = 0, partWas = '', partDone = {};
    var look = function(){ partT = 0; var s = part(); if (s && !partDone[s]){ if (s === partWas){ partDone[s] = 1; push('step', s); } else partT = setTimeout(look, 500); } partWas = s; };
    addEventListener('scroll', function(){ if (!partT) partT = setTimeout(look, 100); }, { passive:true });
  }
  window.addEventListener('hashchange', function(){ var p = page(); if (p !== lastPage){ push('leave', lastPage, { secs:Math.round(active / 1000), scroll:maxScroll }); lastPage = p; active = 0; maxScroll = 0; t0 = Date.now(); push('view', ''); } });
  ['mousemove', 'keydown', 'scroll', 'touchstart'].forEach(function(t){ addEventListener(t, function(){ var now = Date.now(); if (now - lastAct < 30000) active += now - lastAct; lastAct = now; }, { passive:true }); });
  addEventListener('scroll', function(){ var h = document.documentElement, s = Math.round(100 * (h.scrollTop + innerHeight) / Math.max(1, h.scrollHeight)); if (s > maxScroll) maxScroll = Math.min(100, s); }, { passive:true });
  window.addEventListener('error', function(e){ push('jserr', String(e.message || 'error').slice(0, 80), { meta:{ src:String(e.filename || '').split('/').pop().slice(0, 40), line:e.lineno || 0 } }); });
  window.srTrack = function(ev, target, meta){ push(String(ev).slice(0, 30), target, meta ? { meta:meta } : null); };
  var popSeen = {};
  window.srPopup = function(name, meta){ name = String(name || '').slice(0, 80); if (!name || popSeen[name]) return; popSeen[name] = 1; push('popup', name, meta ? { meta:meta } : null); setTimeout(function(){ flush(); }, 300); };
  setInterval(function(){ flush(); }, 8000);
  setInterval(function(){ if (document.visibilityState === 'visible') push('beat'); }, 60000);   // live count: still here with the page open
  addEventListener('pagehide', function(){ push('leave', lastPage, { secs:Math.round(active / 1000), scroll:maxScroll }); flush(true); });
  document.addEventListener('visibilitychange', function(){ if (document.visibilityState === 'hidden') flush(true); });
})();
