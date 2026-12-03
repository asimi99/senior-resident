(function(){
  var ORIGIN = 'https://myseniorresident.com', APP = ORIGIN + '/app/?embed=1';
  var coach = document.getElementById('coach'), msg = document.getElementById('msg'), auto = document.getElementById('auto');
  var ready = false, queue = [], port;
  var ANKI_OK = ['version', 'requestPermission', 'createDeck', 'addNote', 'modelNames', 'createModel', 'updateModelStyling', 'updateModelTemplates', 'storeMediaFile'];
  chrome.storage.local.get({ iid: '' }, function(r){
    var iid = r.iid || (crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2));
    if (!r.iid) chrome.storage.local.set({ iid: iid });
    coach.src = APP + '&iid=' + encodeURIComponent(iid) + '&t=' + Date.now();
  });
  function connect(){
    port = chrome.runtime.connect({ name: 'sr-panel' });
    port.onMessage.addListener(onPort);
    port.onDisconnect.addListener(function(){ setTimeout(connect, 200); });
  }
  chrome.runtime.onMessage.addListener(function(m){ if (m && m.t === 'panel-close') window.close(); });
  chrome.storage.local.get({ auto: true }, function(r){ auto.checked = r.auto !== false; });
  auto.addEventListener('change', function(){ chrome.storage.local.set({ auto: auto.checked }); });
  var pop = document.getElementById('pop');
  chrome.storage.local.get({ pop: false }, function(r){ pop.checked = r.pop === true; });
  pop.addEventListener('change', function(){ chrome.storage.local.set({ pop: pop.checked }); });
  var beep = document.getElementById('beep');
  chrome.storage.local.get({ beep: true }, function(r){ beep.checked = r.beep !== false; });
  beep.addEventListener('change', function(){ chrome.storage.local.set({ beep: beep.checked }); });
  function say(t){ msg.textContent = t || ''; msg.title = t || ''; toCoach({ type: 'sr-status', text: t || '' }); }
  function toCoach(d){ if (ready) coach.contentWindow.postMessage(d, ORIGIN); else queue.push(d); }
  toCoach({ type: 'sr-ext', v: chrome.runtime.getManifest().version, apple: true });
  function blob(u){ var p = u.split(','), mime = (p[0].match(/:(.*?);/) || [])[1] || 'image/png', b = atob(p[1]), a = new Uint8Array(b.length); for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], { type: mime }); }
  function doGrab(manual, reread){
    say('Reading the question');
    chrome.runtime.sendMessage({ t: 'grab', manual: !!manual }, function(q){
      if (chrome.runtime.lastError || !q){ say('Could not reach the page. Refresh it once.'); showSetup(true); return; }
      if (q.err){ say(manual ? q.err : ''); return; }
      msg.textContent = (q.src || 'Question') + (q.num ? ' · Q' + q.num : '') + (q.qid && !/^h/.test(q.qid) ? ' · ID ' + q.qid : '') + (q.shot ? ' · from a screenshot' : '');
      if (!setup.hidden){ setup.hidden = true; chrome.storage.local.set({ setupSeen: true }); }
      if (q.needPic && !(q.images || []).length){ askPic(q, reread); return; }
      toCoach({ type: 'sr-question', qid: q.qid, num: q.num || '', struck: q.struck || [], reread: !!reread, src: q.src, key: q.key || '', mine: q.mine || '', text: q.text, images: (q.images || []).map(blob) });
    });
  }
  /* getting started: shown the first time, and whenever the page cannot be read yet */
  var setup = document.getElementById('setup');
  function showSetup(stuck){ document.getElementById('setupT').textContent = stuck ? 'Can\u2019t see your question yet' : 'Getting started'; setup.hidden = false; }
  chrome.storage.local.get({ setupSeen: false }, function(r){ if (!r.setupSeen) showSetup(false); });
  document.getElementById('setupOk').addEventListener('click', function(){ setup.hidden = true; chrome.storage.local.set({ setupSeen: true }); });
  document.getElementById('setupReload').addEventListener('click', function(){ chrome.runtime.sendMessage({ t: 'reload-tab' }); say('Refreshing the page'); setTimeout(function(){ doGrab(false); }, 2500); });
  chrome.runtime.onMessage.addListener(function(m){ if (m && m.t === 'site-perm' && m.ok){ setTimeout(function(){ doGrab(false); }, 800); } });
  /* the stem mentions a picture that could not be read: the student adds it before coaching starts */
  var pic = document.getElementById('pic'), picQ = null, picRe = false;
  function sendQ(q, imgs){ pic.hidden = true; picQ = null; toCoach({ type: 'sr-question', qid: q.qid, num: q.num || '', struck: q.struck || [], reread: !!picRe, src: q.src, key: q.key || '', mine: q.mine || '', text: q.text, images: imgs }); }
  function askPic(q, reread){ picQ = q; picRe = reread; pic.hidden = false; say('Add the picture to continue'); }
  function picFiles(files){ if (!picQ) return; var imgs = [].filter.call(files || [], function(f){ return /^image\//.test(f.type); }).slice(0, 4); if (imgs.length){ msg.textContent = (picQ.src || 'Question') + ' · with your picture'; sendQ(picQ, imgs); } }
  document.getElementById('picFile').addEventListener('change', function(e){ picFiles(e.target.files); e.target.value = ''; });
  document.getElementById('picSkip').addEventListener('click', function(){ if (picQ) sendQ(picQ, []); });
  document.addEventListener('paste', function(e){ if (picQ && e.clipboardData) picFiles(e.clipboardData.files); });
  var pd = document.getElementById('picDrop');
  ['dragover', 'dragenter'].forEach(function(n){ pd.addEventListener(n, function(e){ e.preventDefault(); }); });
  pd.addEventListener('drop', function(e){ e.preventDefault(); picFiles(e.dataTransfer.files); });
  setTimeout(function(){ doGrab(false); }, 300);
  function onPort(m){
    if (m.t === 'close') window.close();
    if (m.t === 'grab') doGrab(true);
    if (m.t === 'struck') toCoach({ type: 'sr-struck', struck: m.struck || [] });
    if (m.t === 'newq'){ clearTimeout(window.__srT); window.__srT = setTimeout(function(){ doGrab(false); }, 450); }
  }
  connect();
  window.addEventListener('message', function(e){
    if (e.source !== coach.contentWindow || e.origin !== ORIGIN) return;
    var d = e.data || {};
    if (d.type === 'sr-ready'){ ready = true; queue.splice(0).forEach(function(x){ coach.contentWindow.postMessage(x, ORIGIN); }); }
    if (d.type === 'sr-grab') doGrab(true, !!d.reread);
    if (d.type === 'sr-expl') chrome.runtime.sendMessage({ t: 'expl' }, function(r){ void chrome.runtime.lastError; toCoach({ type: 'sr-expl-res', id: d.id, text: (r && r.text) || '', mine: (r && r.mine) || '' }); });
    if (d.type === 'sr-anki' && ANKI_OK.indexOf(d.action) >= 0 && (d.action !== 'storeMediaFile' || /^sr_io_\d+\.jpg$/.test((d.params || {}).filename || ''))){
      fetch('http://127.0.0.1:8765', { method: 'POST', body: JSON.stringify({ action: d.action, version: 6, params: d.params || {} }) })
        .then(function(r){ return r.ok ? r.json() : { error: 'http ' + r.status }; })
        .then(function(j){ toCoach({ type: 'sr-anki-res', id: d.id, result: j.result, error: j.error || null }); })
        .catch(function(){ toCoach({ type: 'sr-anki-res', id: d.id, error: 'offline' }); });
    }
    if (d.type === 'sr-apple'){
      var ard = chrome.identity.getRedirectURL();
      var aurl = 'https://ldvuigiqzloupwpfucfh.supabase.co/auth/v1/authorize?provider=apple&redirect_to=' + encodeURIComponent(ard);
      chrome.identity.launchWebAuthFlow({ url: aurl, interactive: true }, function(back){
        var err = chrome.runtime.lastError, at = back && back.match(/[#&]access_token=([^&]+)/), rt = back && back.match(/[#&]refresh_token=([^&]+)/);
        toCoach({ type: 'sr-apple-token', at: at ? decodeURIComponent(at[1]) : '', rt: rt ? decodeURIComponent(rt[1]) : '', cancelled: !!(err && /cancel|closed|did not approve/i.test(err.message || '')), redirect: ard });
      });
    }
    if (d.type === 'sr-google' && d.clientId && /^[\w.-]+$/.test(d.clientId) && /^[0-9a-f]{64}$/.test(d.nonce || '')){
      var redirect = chrome.identity.getRedirectURL();
      var url = 'https://accounts.google.com/o/oauth2/v2/auth?client_id=' + encodeURIComponent(d.clientId) + '&response_type=id_token&redirect_uri=' + encodeURIComponent(redirect)
        + '&scope=' + encodeURIComponent('openid email profile') + '&nonce=' + d.nonce + '&prompt=select_account';
      chrome.identity.launchWebAuthFlow({ url: url, interactive: true }, function(back){
        var err = chrome.runtime.lastError, m = back && back.match(/[#&]id_token=([^&]+)/);
        if (m) toCoach({ type: 'sr-google-token', token: decodeURIComponent(m[1]) });
        else toCoach({ type: 'sr-google-token', token: '', cancelled: !!(err && /cancel|closed|did not approve/i.test(err.message || '')), redirect: redirect });
      });
    }
  });
})();
