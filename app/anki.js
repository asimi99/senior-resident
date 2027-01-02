/* ---------- Anki: one card per question, straight into Anki through AnkiConnect, or saved for export ---------- */
var ANKI = { status:'unknown', queue: lsGet('sr_anki_q', []), sent: lsGet('sr_anki_sent', 0), qid: lsGet('sr_anki_qid', true), type: lsGet('sr_anki_type', 'scloze') === 'basic' ? 'basic' : 'scloze', last: '', cfg: false, mode:'q', io:null };
var ANKI_DECK = 'My Senior Resident', ankiSeq = 0, ankiWait = {};
ANKI.queue = ANKI.queue.map(function(n){ return n.fields ? n : { type:'basic', fields:{ Front:n.front || '', Back:n.back || '', Source:'' }, tags:n.tags || ['SeniorResident'] }; });
function ankiSave(){ lsSet('sr_anki_q', ANKI.queue); lsSet('sr_anki_sent', ANKI.sent); }
window.addEventListener('storage', function(e){ if (SR.wiping) return; if (e.key === 'sr_anki_q') ANKI.queue = lsGet('sr_anki_q', []) || []; else if (e.key === 'sr_anki_sent') ANKI.sent = lsGet('sr_anki_sent', 0) || 0; });   // cards made in another tab

/* The look of a card: white, centred, one question or sentence. Bold is what to see first, the amber underline is what changes the answer, blue is the blank, red is the trap.
   SR_VER goes up when the look changes. Anki is only restyled then, so a student's own restyling stays. The classes after "older cards" are for notes made before version 3. */
var SR_VER = 4;
var SR_CSS = '/*sr-v4*/.card{font-family:-apple-system,BlinkMacSystemFont,"Segoe UI","Helvetica Neue",Arial,sans-serif;font-size:22px;line-height:1.5;text-align:center;background:#fff;color:#14202e;padding:20px 14px}'
  + '.wrap{max-width:620px;margin:0 auto}.f{text-wrap:balance}b{font-weight:700}.f b{color:#10316b}u{text-decoration:underline;text-decoration-color:#f0b400;text-decoration-thickness:3px;text-underline-offset:4px;text-decoration-skip-ink:none}'
  + '.cloze,.a{color:#00f;font-weight:700}.a{margin-bottom:10px}hr.ans{border:0;border-top:1px solid #c9cdd3;margin:18px 0 14px}'
  + '.extra{font-size:.82em;line-height:1.45;color:#333}.why,.trap{margin:0 0 8px;text-wrap:balance}.trap>b:first-child{color:#b3261e}'
  + '.pic{margin:14px 0 0}.pic img{max-width:100%;max-height:300px;width:auto;height:auto;border-radius:4px}.cap{font-size:14px;color:#4a5666;margin-top:5px}.cr{font-size:10px;font-style:italic;color:#8b96a3}.cr a{color:inherit;text-decoration:none}'
  + '.tt{margin:16px 0 0;font-weight:700;color:#10316b}.extra table.t{margin-top:6px;font-size:.92em}'
  + '.src{margin-top:14px;font-size:13px;line-height:1.5;color:#6a7685}.src b{font-weight:600}'
  + 'table.t{border-collapse:collapse;color:inherit;width:100%;margin:10px 0 0;font-size:.86em;text-align:left;table-layout:fixed}table.t td,table.t th{border:1px solid #d5dae1;padding:6px 10px;vertical-align:top;overflow-wrap:break-word}table.t th{background:#10316b;color:#fff;font-weight:600}table.t.lab td:first-child{width:32%;font-weight:600;background:#f4f6f9}table.t.lab tr:first-child>th:first-child{width:32%}'
  /* older cards */
  + '.red{color:#b3261e;font-weight:700}.red .cloze{color:#00f}.topic{font-size:13px;color:#6a7685}.topic:empty{display:none}.vd{font-weight:700;margin:4px 0 8px}.mist{font-size:.86em}.qt{font-size:13px;font-weight:700;color:#b3261e}.qok .qt{color:#10316b}.qpa,.qwhy,.qok{margin-bottom:5px}'
  /* dark mode */
  + ['.card', '.extra', '.cap', '.src', '.tt', '.f b', '.cloze', '.a', 'u', 'hr.ans', 'table.t td', 'table.t.lab td:first-child', '.trap>b:first-child', '.red', '.qt'].map(function(x, i){
      var css = ['background:#1e2329;color:#e9edf2', 'color:#d3d9e0', 'color:#aeb8c4', 'color:#97a3b1', 'color:#cfe0ff', 'color:#cfe0ff', 'color:#7db4ff', 'color:#7db4ff', 'text-decoration-color:#d9a400', 'border-color:#454e59', 'border-color:#454e59', 'background:#2a313a', 'color:#ff8a80', 'color:#ff8a80', 'color:#ff8a80'][i];
      return i ? '.nightMode ' + x + ',.night_mode ' + x + '{' + css + '}' : '.card.nightMode,.card.night_mode,.nightMode .card,.night_mode .card{' + css + '}';
    }).join('')
  + '.iohd{font-weight:700;margin-bottom:10px}.io{position:relative;display:inline-block;max-width:100%;line-height:0}.io img{display:block;max-width:100%;max-height:72vh;width:auto;height:auto}'
  + '.iob{position:absolute;box-sizing:border-box;background:#ffeba2;border:1px solid #212121;border-radius:2px}.iob.on{background:#ff8e8e}.iob.rv{background:none;border:0;box-shadow:0 0 0 2.5px #e5484d}';
var IO_JS = '<span id="iod" hidden>{{Occlusion}}</span><script>(function(){try{var d=document.getElementById("iod").textContent,io=document.getElementById("io"),back=!!document.getElementById("ioback");'
  + 'var cls=((document.querySelector(".card")||{}).className||"")+" "+document.body.className+" "+document.documentElement.className,m=cls.match(/\\bcard(\\d+)\\b/),cur=m?+m[1]:1;'
  /* Anki changes the class of the page after this runs, so the class can still be the last card's. The blank itself knows its number */
  + 'var z=document.getElementById("iocz"),k=z&&z.querySelector(".cloze"),raw=d.match(/\\{\\{c\\d+::[^}]*\\}\\}/g)||[];if(k){var o=k.getAttribute("data-ordinal"),i=-1,t=k.textContent.trim();if(!o){if(back)raw.forEach(function(v,j){if(i<0&&v.indexOf("::"+t+"}")>0)i=j;});else i=z.textContent.trim().split(/\\s+/).indexOf("[...]");if(i>=0)o=raw[i].match(/\\d+/)[0];}if(o)cur=+o;}'
  + 'var re=/\\{\\{c(\\d+)::([\\d.]+),([\\d.]+),([\\d.]+),([\\d.]+)\\}\\}/g,x;while((x=re.exec(d))){var n=+x[1],b=document.createElement("div");b.className="iob"+(n===cur?(back?" rv":" on"):"");'
  + 'b.style.left=x[2]*100+"%";b.style.top=x[3]*100+"%";b.style.width=x[4]*100+"%";b.style.height=x[5]*100+"%";io.appendChild(b);}}catch(e){}})();</script>';
var IO_FACE = '<div class="wrap" style="max-width:900px">{{#Header}}<div class="iohd">{{Header}}</div>{{/Header}}<div class="ioc"><div class="io" id="io">{{Image}}</div></div><div hidden id="iocz">{{cloze:Occlusion}}</div>';
var SR_MODELS = {
  cloze: { modelName:'My Senior Resident Cloze', inOrderFields:['Text','Extra','Source'], isCloze:true, css:SR_CSS,
    cardTemplates:[{ Name:'Cloze', Front:'<div class="wrap"><div class="f">{{cloze:Text}}</div></div>', Back:'<div class="wrap"><div class="f">{{cloze:Text}}</div><hr class="ans">{{#Extra}}<div class="extra">{{Extra}}</div>{{/Extra}}{{#Source}}<div class="src">{{Source}}</div>{{/Source}}</div>' }] },
  basic: { modelName:'My Senior Resident Basic', inOrderFields:['Front','Back','Source'], css:SR_CSS,
    cardTemplates:[{ Name:'Card 1', Front:'<div class="wrap"><div class="f">{{Front}}</div></div>', Back:'<div class="wrap"><div class="f">{{Front}}</div><hr class="ans">{{Back}}{{#Source}}<div class="src">{{Source}}</div>{{/Source}}</div>' }] },
  io: { modelName:'My Senior Resident Occlusion', inOrderFields:['Occlusion','Image','Header','Back Extra','Source'], isCloze:true, css:SR_CSS,
    cardTemplates:[{ Name:'Cloze', Front: IO_FACE + '</div>' + IO_JS, Back: IO_FACE + '<i id="ioback"></i>{{#Back Extra}}<hr class="ans"><div class="extra">{{Back Extra}}</div>{{/Back Extra}}{{#Source}}<div class="src">{{Source}}</div>{{/Source}}</div>' + IO_JS }] }
};
var TYPES = [['scloze','One fact','One short sentence with one blank.', 1], ['basic','Question and answer','A question on the front, the answer on the back.'], ['io','Image occlusion','Upload an image and hide its labels.']];

/* AnkiConnect only answers on this computer (127.0.0.1:8765). Only the Chrome extension can reach it, so the web app asks the side panel to call it. */
function ankiCall(action, params){
  if (PHONE) return Promise.resolve({ error:'offline' });   // no desktop Anki on a phone, and asking would raise a local network prompt
  return new Promise(function(res){
    if (!EMBED || window.parent === window){   // the website talks to the AnkiConnect add-on on this computer directly
      var ctl = new AbortController(), wait0 = action === 'requestPermission' ? 60000 : action === 'storeMediaFile' ? 20000 : 6000;
      setTimeout(function(){ ctl.abort(); }, wait0);
      fetch('http://127.0.0.1:8765', { method:'POST', body:JSON.stringify({ action:action, version:6, params:params || {} }), signal:ctl.signal })
        .then(function(r){ return r.json(); }).then(function(j){ res({ result:j.result, error:j.error || null }); })
        .catch(function(){ res({ error: action === 'requestPermission' ? 'timeout' : 'offline' }); });
      return;
    }
    var id = ++ankiSeq; ankiWait[id] = res;
    window.parent.postMessage({ type:'sr-anki', id:id, action:action, params:params || {} }, '*');
    var wait = action === 'requestPermission' ? 60000 : action === 'storeMediaFile' ? 20000 : 6000;
    setTimeout(function(){ if (ankiWait[id]){ delete ankiWait[id]; res({ error: action === 'requestPermission' ? 'timeout' : 'offline' }); } }, wait);
  });
}
window.addEventListener('message', function(e){
  if (!EMBED || !fromExt(e.origin)) return;
  var d = e.data || {};
  if (d.type === 'sr-anki-res' && ankiWait[d.id]){ var r = ankiWait[d.id]; delete ankiWait[d.id]; r({ result:d.result, error:d.error || null }); }
});
async function ankiCheck(){
  ANKI.status = 'checking';
  var r = await ankiCall('version');
  /* the website is refused until Anki has allowed it once */
  if (!EMBED && r.error === 'offline'){ var p0 = await ankiCall('requestPermission'); if (!p0.error && p0.result && p0.result.permission === 'granted') r = await ankiCall('version'); }
  ANKI.status = !r.error ? 'on' : (r.error === 'offline' ? 'off' : 'needs');
  if (ANKI.status === 'on') ankiFlush();
}
async function ankiAllow(){
  ANKI.status = 'asking'; renderStage();
  var r = await ankiCall('requestPermission');
  ANKI.status = (!r.error && r.result && r.result.permission === 'granted') ? 'on' : (r.error === 'offline' ? 'off' : 'needs');
  if (ANKI.status === 'on') ankiFlush();
  renderStage();
}
/* make the note type if it is missing, and bring an older copy up to the current look once, never again, so a student can restyle it */
async function ankiModel(type){
  var m = SR_MODELS[type], names = await ankiCall('modelNames'), look = lsGet('sr_anki_look', null) || {};
  if (names.error) return names.error;
  var has = (names.result || []).indexOf(m.modelName) >= 0, err = null;
  if (!has) err = (await ankiCall('createModel', m)).error;
  else if (look[type] !== SR_VER){
    var tpl = {}; m.cardTemplates.forEach(function(t){ tpl[t.Name] = { Front:t.Front, Back:t.Back }; });
    var a = await ankiCall('updateModelStyling', { model:{ name:m.modelName, css:m.css } }), b = await ankiCall('updateModelTemplates', { model:{ name:m.modelName, templates:tpl } });
    if (a.error || b.error) return a.error === 'offline' || b.error === 'offline' ? 'offline' : null;   // the card still goes in, and the look is tried again next time
  }
  if (!err && look[type] !== SR_VER){ look = lsGet('sr_anki_look', null) || {}; look[type] = SR_VER; lsSet('sr_anki_look', look); }
  return err || null;
}

/* the Anki icon and name, shown only where a card is sent to Anki */
var ANKI_LOGO = '<img class="ak-logo" src="../assets/anki-logo.png?v=2" alt="" width="20" height="20"><span>Anki</span>';
var IC_GEAR = '<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/></svg>';

function ankiStatusHTML(){
  var s = ANKI.status;
  if (PHONE) return '<p class="ak-st"><i></i>Cards wait here until you send them to the Anki app on this phone.</p>';
  if (s === 'on') return '<p class="ak-st on"><i></i>Connected to Anki. Cards go straight into the ' + esc(ANKI_DECK) + ' deck.</p>';
  if (s === 'checking' || s === 'unknown') return '<p class="ak-st"><i></i>Looking for Anki</p>';
  if (s === 'asking') return '<p class="ak-st"><i></i>Click Yes in the Anki window that just opened.</p>';
  if (s === 'needs') return '<p class="ak-st warn"><i></i>Anki is open but has not allowed My Senior Resident yet. <button type="button" class="lnk" data-anki="allow">Allow it</button></p>';
  var io = ANKI.mode === 'img';
  return '<p class="ak-st off"><i></i>' + (io ? 'Image cards go straight into Anki, so open Anki first.' : 'Anki is not open on this computer, so cards are saved for export.') + '</p>'
    + (true ? '<details class="ak-how"><summary>Send cards straight to Anki</summary><ol><li>In desktop Anki, go to Tools, Add-ons, Get Add-ons.</li><li>Paste the code <b>2055492159</b> (the free card-import add-on) and restart Anki.</li><li>Keep Anki open while you study, then press <button type="button" class="lnk" data-anki="recheck">Check again</button> and click Yes when Anki asks.</li></ol></details>' : '');
}
function ankiCfgHTML(c){
  var h = '<div class="ak-cfg"><b class="ak-lab">Card style</b>';
  TYPES.filter(function(t){ return !PHONE || t[0] !== 'io'; }).forEach(function(t){ h += '<label class="ak-opt"><input type="radio" name="aktype" data-anki="type" value="' + t[0] + '"' + ((t[0] === 'io' ? ANKI.mode === 'img' : ANKI.mode !== 'img' && ANKI.type === t[0]) ? ' checked' : '') + '><span><b>' + t[1] + (t[3] ? ' <i class="ak-rec">Recommended</i>' : '') + '</b><small>' + t[2] + '</small></span></label>'; });
  var can = isPro();
  h += '<label class="ak-chk' + (can ? '' : ' dis') + '"><input type="checkbox" data-anki="qid"' + (ANKI.qid && can ? ' checked' : '') + (can ? '' : ' disabled') + '> Add the question ID to each card' + (can ? '' : ' <span class="muted sm">Paid plans</span>') + '</label>';
  if (PHONE) return h + '</div>';
  return h + '<p class="muted sm">Cards sent to Anki use the My Senior Resident note types. Restyle them any time in Anki under Tools, Manage Note Types. Exported files use the types Anki comes with.</p></div>';
}
/* boxes with the same g are one card: a name printed twice is hidden twice, or the second one gives it away */
function ioGroups(io){ var g = []; (io.boxes || []).forEach(function(b){ if (g.indexOf(b.g) < 0) g.push(b.g); }); return g; }
function ioNum(io, b){ return ioGroups(io).indexOf(b.g) + 1; }
function ioCount(io){ return ioGroups(io).length; }
function ioNew(io){ return io.boxes.reduce(function(m, b){ return Math.max(m, b.g || 0); }, 0) + 1; }
function ankiIOHTML(){
  var io = ANKI.io;
  if (!io || !io.src) return (io && io.msg ? '<p class="ak-msg ok">' + esc(io.msg) + '</p>' : '') + '<label class="ak-drop" tabindex="0"><input type="file" accept="image/*" data-anki="file" hidden><b>Upload or paste an image</b><small>A screenshot, a diagram, an ECG or an X-ray. Then drag a box over each part to hide. It goes from this computer straight to Anki.</small></label>';
  var h = '<div class="ak-io" id="akIO"><img src="' + io.src + '" alt="" draggable="false">';
  io.boxes.forEach(function(b, i){ h += '<div class="ak-b" style="left:' + b.x * 100 + '%;top:' + b.y * 100 + '%;width:' + b.w * 100 + '%;height:' + b.h * 100 + '%"><span>' + ioNum(io, b) + '</span><button type="button" data-anki="rmbox" data-i="' + i + '" aria-label="Remove box ' + (i + 1) + '">×</button></div>'; });
  var cards = ioCount(io);
  h += '</div><p class="muted sm">' + (cards ? cards + ' card' + (cards > 1 ? 's' : '') + ', one for each number. Drag to add a box, press × to remove one.' : 'Drag across the image to hide a part.') + '</p>';
  h += '<div class="ak-row ak-hide"><input class="ak-in" id="akHide" placeholder="What to hide (empty picks the best labels)" value="' + esc(io.hide || '') + '"><button type="button" class="btn ghost sm" data-anki="ioauto"' + (io.auto || !isChief() ? ' disabled' : '') + (isChief() ? '' : ' title="Chief plan"') + '>' + (io.auto ? 'Boxing' : 'Box it for me') + (isChief() ? '' : ' <span class="muted sm">Chief</span>') + '</button></div>';
  if (io.msg) h += '<p class="ak-msg">' + esc(io.msg) + '</p>';
  if (!cards) h += '<div class="ak-lab">No labels on it? Ask about the whole picture</div><input class="ak-in" id="akQ" placeholder="Question, eg, What does this X-ray show?" value="' + esc(io.q || '') + '"><input class="ak-in" id="akA" placeholder="Answer" value="' + esc(io.a || '') + '">';
  else h += '<input class="ak-in" id="akHead" placeholder="Title on the card (optional)" value="' + esc(io.header || '') + '">';
  h += '<input class="ak-in" id="akExtra" placeholder="Note on the back (optional)" value="' + esc(io.extra || '') + '">';
  var n = cards || (io.q && io.a ? 1 : 0);
  h += '<div class="ak-row"><button type="button" class="btn ghost" data-anki="ioadd"' + (io.busy || !n ? ' disabled' : '') + '>' + (io.busy ? 'Adding to Anki' : n ? 'Add ' + n + ' card' + (n > 1 ? 's' : '') + ' to Anki' : 'Add to Anki') + '</button><button type="button" class="lnk" data-anki="ioclear">New image</button></div>';
  return h;
}
function ankiHTML(c){
  var n = ANKI.queue.length, h = '<div class="anki"><div class="ak-row">';
  h += '<button type="button" class="ak-ic' + (c.ankiOpen ? ' on' : '') + '" data-anki="' + (c.ankiOpen ? 'close' : 'open') + '" data-tip="' + (c.ankiDone ? 'Card added. Add another' : 'Make an Anki card') + '" aria-label="Make an Anki card">' + ANKI_LOGO + (c.ankiDone ? '<em>✓</em>' : '') + '</button>';
  if (c.ankiBusy && !c.ankiOpen) h += '<span class="ak-going"><i></i>Adding to Anki</span>';
  ankiPrefetch(c);
  h += '<button type="button" class="ibs' + (ANKI.cfg ? ' on' : '') + '" data-anki="cfg" data-tip="Card settings" aria-label="Card settings">' + IC_GEAR + '<em class="ibl">Card settings</em></button>';
  if (n && PHONE) h += '<button type="button" class="btn sm ak-send" data-anki="share">Send ' + n + ' card' + (n > 1 ? 's' : '') + ' to Anki</button>';
  else if (n) h += '<span class="spacer"></span><span class="muted sm">' + n + ' waiting</span><button type="button" class="lnk" data-anki="export">Export for Anki</button>';
  h += '</div>';
  if (ANKI.cfg) h += ankiCfgHTML(c);
  if (c.ankiOpen){
    h += '<div class="ak-box">' + (ANKI.mode === 'img' ? '<div class="ak-boxh"><b>Image occlusion</b><button type="button" class="lnk" data-anki="mode" data-m="q">Use question card</button></div>' : '');
    if (ANKI.mode === 'img') h += isChief() ? ankiIOHTML() : '<p class="ak-msg">Image occlusion cards are on the Chief plan. Box the labels yourself or have them boxed automatically.</p><button type="button" class="btn ghost sm" data-act="upgrade">See Chief</button>';
    else {
      var ol = ankiLetters(c);
      if (ol.length && c.key) h += '<div class="ak-lab">Your answer on the question bank</div><div class="ak-mine">' + ol.map(function(o){ var on = c.mine && String(c.mine).charAt(0) === o.k; return '<button type="button" data-anki="mine" data-v="' + esc(o.t) + '" class="' + (on ? 'on' : '') + '" title="' + esc(o.t) + '">' + o.k + '</button>'; }).join('') + '</div>';
      h += '<label class="ak-lab" for="ankiTxt">What should this card cover?</label>'
        + '<textarea id="ankiTxt" rows="2" placeholder="Describe what you want on this card, or leave it empty for a short summary of the learning objective">' + esc(c.ankiTxt || '') + '</textarea>';
      if (c.ankiMsg) h += '<p class="ak-msg">' + esc(c.ankiMsg) + '</p>';
      h += '<div class="ak-row"><button type="button" class="btn ghost" data-anki="make"' + (c.ankiBusy ? ' disabled' : '') + '>' + (c.ankiBusy ? 'Writing the card' : 'Make card') + '</button><button type="button" class="lnk" data-anki="close">Cancel</button></div>';
    }
    h += ankiStatusHTML() + '</div>';
  }
  if (ANKI.last && PHONE) h += '<p class="muted sm">Open the file in Anki to add your cards. <button type="button" class="lnk" data-anki="again">Send it again</button></p>';
  else if (ANKI.last) h += '<p class="muted sm">Exported. In Anki, use File, Import and pick the file. <button type="button" class="lnk" data-anki="again">Download again</button></p>';
  return h + '</div>';
}

/* **bold**, __underline__, //italic//, and a new line stays a new line */
function ankiMd(s){ return esc(String(s || '').trim().replace(/\s*[—;]\s*/g, ', ')).replace(/\/\/(.+?)\/\//g, '<i>$1</i>').replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/__(.+?)__/g, '<u>$1</u>').replace(/\*\*|__|\/\//g, '').replace(/\s*\n\s*/g, '<br>'); }
function ankiNoDot(s){ return String(s || '').trim().replace(/([^.])\.$/, '$1'); }
/* "give {{c1::Atropine}}": a capital in the middle of a sentence goes, when the question itself writes the word small */
function ankiLow(t, from){
  return String(t || '').replace(/(\S\s+)(\{\{c\d+::)([A-Z][a-z]+)/g, function(all, a, b, w){ return !/[.?!]\s+$/.test(a) && new RegExp('[a-z,] ' + w.toLowerCase() + '\\b').test(from) ? a + b + w.toLowerCase() : all; });
}
function ankiBare(s){ return String(s || '').replace(/^\s*[A-J][.)]\s*/, '').trim(); }
/* the student's own pick, only when it was wrong */
function ankiWrong(c){
  var m = String(c.mine || '').trim(), k = String(c.key || (c.reveal || {}).headline || '').trim(); if (!m || !k) return '';
  var a = m.match(/^([A-J])[.)]/), b = k.match(/^([A-J])(?:[.)]|$)/);
  if (a && b) return a[1] === b[1] ? '' : m;
  a = ankiBare(m).toLowerCase(); b = ankiBare(k).toLowerCase();   // one of them has no letter: compare the words
  return b.indexOf(a) === 0 || a.indexOf(b) === 0 ? '' : m;
}
/* which question the card came from: the question bank's own ID, or the exam and its question number */
function ankiRef(c){
  if (!c || !ANKI.qid || !isPro()) return '';
  if (c.qid && !/^h/.test(c.qid)) return c.exam ? String(c.qid) : (c.src && !/^qid$/i.test(c.src) ? c.src + ' ' : '') + 'QID ' + c.qid;
  return (c.exam || c.exq) && c.num ? (c.src || 'Practice exam') + ' Q' + c.num : '';
}
function ankiRefTag(c){ var r = ankiRef(c); return !r ? '' : c.qid && !c.exam && !/^h/.test(c.qid) ? 'QID::' + String(c.qid).replace(/\W+/g, '') : 'Exam::' + r.replace(/\W+/g, '_'); }
function srcHTML(c){
  var w = ankiWrong(c), r = ankiRef(c);
  return (r ? '<div class="qid"><b>' + esc(r) + '</b></div>' : '') + (w ? '<div class="pick">You picked ' + esc(ankiNoDot(ankiBare(w)).slice(0, 120)) + '</div>' : '');
}
/* A picture for the back of the card, from the same checked list as the video slides: only ours to use, each with its credit */
function ankiPics(c, expl){
  if (!window.VDP) return [];
  var r = c.reveal || {}, top = [c.key, r.headline, r.pearl].join(' '), low = [(c.meta || {}).stemSummary, String(c.text || '').split(/Answer choices:|\n\s*A[.)]\s/i)[0], String(expl || '').slice(0, 2500)].join(' ');
  return Object.keys(VDP).map(function(k, i){ return [k, (VDP[k][6].test(top) ? 2 : 0) + (VDP[k][6].test(low) ? 1 : 0), i]; }).filter(function(x){ return x[1]; })
    .sort(function(a, b){ return b[1] - a[1] || a[2] - b[2]; }).slice(0, 16).map(function(x){ return x[0]; });
}
/* the side panel only lets names like sr_io_123.jpg through to Anki. The number comes from the picture, so ten cards on one topic share one file */
function ankiPicName(k){ var h = 7; for (var i = 0; i < k.length; i++) h = (h * 131 + k.charCodeAt(i)) % 4503599627; return 'sr_io_' + h + '.jpg'; }
function ankiPicHTML(k){ return '<div class="pic"><img src="' + ankiPicName(k) + '"><div class="cap">' + esc(VDP[k][0]) + '</div><div class="cr">' + 'Source: ' + vdpCredit(k).replace(/ target="_blank" rel="noopener"/g, '') + '</div></div>'; }
function ankiPicData(k){
  return new Promise(function(res){
    var im = new Image(), t = setTimeout(function(){ im.src = ''; res(''); }, 9000);
    im.crossOrigin = 'anonymous';
    im.onerror = function(){ clearTimeout(t); res(''); };
    im.onload = function(){ clearTimeout(t); try {
      var q = Math.min(1, 960 / im.width, 960 / im.height), cv = document.createElement('canvas'); cv.width = Math.round(im.width * q); cv.height = Math.round(im.height * q);
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height); res(cv.toDataURL('image/jpeg', 0.86).split(',')[1]);
    } catch(e){ res(''); } };
    im.src = vdpUrl(k, 960);
  });
}
/* the explanation on the question bank page, read through the side panel. Cards are built only from it and the question itself. */
var explWait = {}, explSeq = 0;
function ankiExpl(c){
  if (c.explTxt || c.explNo) return Promise.resolve(c.explTxt || '');
  return new Promise(function(res){
    if (!EMBED || window.parent === window) return res('');
    var id = ++explSeq; explWait[id] = function(t, mi){ c.explTxt = t || ''; if (mi && !c.mine){ c.mine = String(mi).slice(0, 300); try { renderStage(); } catch(z){} } res(c.explTxt); };
    window.parent.postMessage({ type:'sr-expl', id:id }, '*');
    setTimeout(function(){ if (explWait[id]){ delete explWait[id]; c.explNo = 1; res(''); } }, 1200);   // an older extension never answers: stop asking
  });
}
window.addEventListener('message', function(e){ if (!EMBED || !fromExt(e.origin)) return; var d = e.data || {}; if (d.type === 'sr-expl-res' && explWait[d.id]){ var f = explWait[d.id]; delete explWait[d.id]; f(d.text, d.mine); } });
var ANKI_RULES = 'RULES\n'
  + '1. ONE fact. Pick the single thing that would have got this question right, and leave everything else out.\n'
  + '2. A general rule that is true for the next patient too. "a patient with", "an older patient with" and "a smoker with" are fine. Never this patient: no exact age, no name, no story, and none of their own numbers. A cutoff or a dose is fine when it is the rule itself.\n'
  + '3. Write it the way a good shared medical deck does: direct, plain and short. A question starts with the thing asked: "What is the likely //diagnosis// in a patient with", "What is the //next step// in", "What is the __first-line__ treatment for", "Which __drug class__", "What effect does". Never a yes or no question. A statement is one plain sentence that names the topic first. Never "think", "consider", "points to", "remember" or "classic for". No period at the end.\n'
  + '4. Short. Most cards are 8 to 18 words. A diagnosis or next step question may reach 28, with at most four findings, each a few words, in the order a doctor hears them.\n'
  + '5. Only one answer can be right. Put in the clue that rules out the look-alikes. When several drugs, tests or causes would fit, ask for the group they belong to (the drug class) or for the mechanism. The answer is exactly the kind of thing the question names: a question about an organism is answered with the organism, not with the infection. Do not use the answer, part of it or its abbreviation anywhere else on the front.\n'
  + '6. The answer is 1 to 5 words, and it is the thing an exam asks for: the diagnosis, the drug, the test, the next step, the mechanism or the cutoff. Never a filler word. An abbreviation may follow in brackets. Capital letters only for the first word of an answer on its own line, names and abbreviations.\n'
  + '7. Formatting carries meaning. **Bold** the words you would see first when you skim: the disease, the drug and each finding that matters, 1 to 4 short phrases and never a whole sentence. __Underline__ the one word or phrase that changes the answer: a direction (increased, low), a qualifier (stable, most common, first-line, without fever) or the kind of patient. //Italic// is for the thing asked (diagnosis, next step) and the names of organisms. One kind of mark per phrase. Never mark the answer.\n'
  + '8. "why" is one short line, 16 words or fewer: the mechanism or the reason. An arrow fits a chain, such as "low cortisol → high ACTH". "trap" is what fools people and how to tell, 18 words or fewer, such as "vs. X, which has". Bold one or two key words in each. Each must add something the front does not say. Leave one empty rather than repeat.\n'
  + '9. On the front, in "why" and in "trap", every fact must be in the source material. Do not add facts, numbers, drugs or associations that are not there, even if they are true. Use your own words, never a whole sentence from the source. No em dashes or semicolons.\n';
/* the breakdown sits under the answer. It can go a little past the source, so it gets its own rule and the check below */
var ANKI_TABLE = '"table" is a small breakdown for the back of the card: {"title":"the disease, drug or topic","rows":[["Label","detail"]]}. Give 3 to 5 rows in the order a doctor thinks: what it is or its cause, key clues, diagnosis or best test, treatment, and one more that is worth knowing, such as the look-alike, a complication or what to avoid. Choose labels that fit the topic (a drug, a statistic or an ethics rule needs other labels). A detail is 3 to 12 words, one idea, no blanks, no bold. '
  + 'Take the facts from the source material first. A row the source does not cover may use a standard fact that every medical textbook agrees on. No numbers, doses or cutoffs unless the source gives them. When you are not fully certain of a row, leave it out. Do not repeat the "why" or the "trap".\n';
var ANKI_SHAPE = {
  scloze:'The front has exactly ONE blank, written {{c1::answer}}. Choose the form that fits:\n'
    + 'A. Question, then \\n, then the blank alone on the next line. Use it for a diagnosis, a test, a treatment, a next step, a cause or an organism. This is the usual form.\n'
    + 'B. One statement with the blank inside it. Use it for a mechanism, an association, a direction or a lab pattern.\n'
    + 'Add a hint, {{c1::answer::hint}}, only in form B and only when the reader could not tell what kind of word is missing. For a direction the hint gives both choices, such as high or low.\n'
    + 'Good A: {"text":"What is the //next step// for suspected **giant cell arteritis** with __vision loss__?\\n{{c1::High-dose glucocorticoids}}","why":"Waiting for tissue → risk of **permanent blindness**","trap":"**Biopsy** confirms it, but it stays useful for days after steroids start"}\n'
    + 'Good A: {"text":"What is the likely //diagnosis// in a __young woman__ with **drooping eyelids** and **double vision** that get **worse by evening**?\\n{{c1::Myasthenia gravis}}","why":"...","trap":"..."}\n'
    + 'Good B: {"text":"**Primary adrenal insufficiency** causes __low__ sodium and {{c1::high::high or low}} **potassium**","why":"...","trap":"..."}\n'
    + 'Bad: "In **fever and rigidity**, think {{c1::NMS}}" (not how anyone writes). Bad: "A 73-year-old with {{c1::3 weeks}} of headache and {{c2::jaw pain}} needs {{c3::steroids}}" (a story, three blanks, small details)\n'
    + 'Output only JSON: {"text":"...","why":"...","trap":"...","topic":"one to three words","table":{"title":"...","rows":[["...","..."]]},"pic":""}',
  basic:'The front is one short question. The answer is 1 to 6 words.\n'
    + 'Good: {"front":"What is the //next step// for suspected **giant cell arteritis** with __vision loss__?","answer":"High-dose glucocorticoids","why":"Waiting for tissue → risk of **permanent blindness**","trap":"**Biopsy** confirms it, but it stays useful for days after steroids start"}\n'
    + 'Output only JSON: {"front":"...","answer":"...","why":"...","trap":"...","topic":"one to three words","table":{"title":"...","rows":[["...","..."]]},"pic":""}'
};
var ANKI_CZ = /\{\{c(\d+)::([\s\S]+?)(?:::([^{}]*?))?\}\}/g;
/* what is wrong with a drafted card, in words the model can act on. Empty when it is good. "!" in front: not a card at all */
function ankiFault(card, type){
  if (!card) return '!It was not valid JSON.';
  var wc = function(x){ return String(x || '').trim().split(/\s+/).filter(Boolean).length; }, key = function(x){ return String(x || '').toLowerCase().replace(/[^a-z0-9 -]/g, ' ').split(/[ -]+/).filter(function(w){ return w.length > 4 && !/^(about|after|before|first|acute|chronic|severe|level|levels|blood|treat|treatment|therapy|disease|syndrome|increase|increased|decrease|decreased|within|under|above|below|early|urgent|immediate|immediately|emergency|serum|plasma|type)$/.test(w); }).map(function(w){ return w.slice(0, 6); }); };
  var one = function(txt, max){
    var cz = [], rest = String(txt).replace(ANKI_CZ, function(_, n, a, h){ cz.push([n, a, h || '']); return ' '; });
    if (!cz.length) return '!It has no blank.';
    if (cz.length > 1) return 'It has more than one blank. Keep only the most important one.';
    if (cz[0][1].trim().toLowerCase() === cz[0][2].trim().toLowerCase() || /^(the )?(answer|diagnosis|drug|treatment|test|next step|next test|mechanism|cause|finding)$/i.test(cz[0][1].trim())) return '!The blank holds a label and not the answer itself.';
    if (wc(cz[0][1]) > 7) return 'The blank is too long. Hide 1 to 5 words.';
    if (wc(rest) + wc(cz[0][1]) > max) return 'It is too long. Use fewer findings and say it in 28 words or fewer.';
    var r = key(rest), bad = key(cz[0][1]).filter(function(w){ return r.indexOf(w) >= 0; });
    return bad.length ? 'The front gives the answer away: it uses a word from the blank ("' + cz[0][1] + '") elsewhere.' : '';
  }, story = /\b\d+[- ](year|month|week|day)s?[- ]old\b|\bthis (patient|man|woman|boy|girl|child|infant)\b/i;
  if (type === 'basic'){
    if (!card.front || !card.answer) return '!The front or the answer is missing.';
    if (story.test(card.front)) return 'It tells the story of this patient. Write a general rule.';
    if (/^\W*(is|are|does|do|can|should|will|would|has|have)\b/i.test(card.front)) return 'It is a yes or no question. Ask what, which or why.';
    if (wc(card.answer) > 9) return 'The answer is too long. Use 1 to 6 words.';
    if (wc(card.front) > 34) return 'The question is too long. Use 28 words or fewer.';
    var fr = key(card.front); return key(card.answer).some(function(w){ return fr.indexOf(w) >= 0; }) ? 'The front gives the answer away: it uses a word from the answer.' : '';
  }
  if (!card.text) return '!The text is missing.';
  return one(card.text, 34) || (/^\W*(is|are|does|do|can|should|will|would|has|have)\b[^]*\?/i.test(card.text) ? 'It is a yes or no question. Ask what, which or how.' : '') || (story.test(card.text) ? 'It tells the story of this patient. Write a general rule.' : '');
}
/* one blank only: any extra blank goes back to plain words. A hint that holds the answer is dropped, unless it offers both choices.
   After a question the blank stands on its own line, starts with a capital and needs no hint. */
function ankiOne(t){
  var n = 0;
  t = String(t || '').replace(ANKI_CZ, function(_, k, a, h){
    a = a.replace(/\*\*|__|\/\//g, ''); if (n++) return a;
    var low = a.toLowerCase(), hint = String(h || '').trim(), ws = hint.toLowerCase().split(/\W+/), both = /^\S+( \S+)? (or|vs\.?) \S+( \S+)?$/i.test(hint);
    if (!both && (ws.length > 3 || ws.some(function(w){ return w.length > 3 && low.indexOf(w) >= 0; }))) hint = '';   // more than three words is a description, not a kind of answer
    return '{{c1::' + a + (hint ? '::' + hint : '') + '}}';
  });
  return t.replace(/\?[*_\/\s]*\{\{c1::([^{}]*?)(?:::([^{}]*))?\}\}[*_\/\s.?]*$/, function(_, a, h){ return '?\n{{c1::' + a.replace(/^[a-z](?=[a-z]{2})/, function(x){ return x.toUpperCase(); }) + (/ (or|vs\.?) /i.test(h || '') ? '::' + h : '') + '}}'; });
}
/* the breakdown, tidied: plain text, short rows, five at most. Fewer than two rows is no table */
function ankiRows(t){
  var plain = function(x){ return String(x == null ? '' : x).replace(ANKI_CZ, '$2').replace(/\*\*|__|\/\/|[{}]/g, '').replace(/\s+/g, ' ').trim(); }, seen = {}, rows = (t && Array.isArray(t.rows) ? t.rows : []).filter(Array.isArray).map(function(x){ return [plain(x[0]), ankiNoDot(plain(x[1]))]; })
    .filter(function(x){ var k = x[0].toLowerCase(); if (!x[0] || !x[1] || x[1].split(' ').length > 18 || seen[k]) return false; return seen[k] = 1; }).slice(0, 5);
  return rows.length > 1 ? { title:plain(t.title).slice(0, 80), rows:rows } : null;
}
/* A second read of the finished card, as an examiner who did not write it. What is wrong in the back is taken off. A wrong front is written again. */
async function ankiCheckFacts(card, type, src){
  var t = card.table, out = await sample('You check flashcards for a medical school before students see them. A wrong card is worse than no card. Somebody else wrote this one.\n\nSOURCE:\n' + src + '\n\nCARD:\n'
    + 'front: ' + (type === 'basic' ? card.front + '\nanswer: ' + card.answer : String(card.text).replace(ANKI_CZ, '[$2]') + '\n(the words in square brackets are the hidden answer)') + '\nwhy: ' + (card.why || '') + '\ntrap: ' + (card.trap || '')
    + (t ? '\n' + t.rows.map(function(x, i){ return 'row ' + (i + 1) + ': ' + (t.title ? t.title + ', ' : '') + x[0] + ': ' + x[1]; }).join('\n') : '') + (card.pic ? '\npicture: ' + VDP[card.pic][0] : '')
    + '\n\nFor each part ask: is it medically true as written, does it agree with the source and the correct answer, and could it mislead on an exam? For the front also ask: is the hidden answer the only good answer, and is the rule true in general and not only for the patient in the source? For the picture ask: does it show the topic of the card and not another disease?\n'
    + 'Flag real errors only: a wrong fact, a wrong direction (high for low), a wrong drug or test, a claim far too broad, a clash with the source. Do not flag style, missing detail, or a true fact that the source does not mention.\n'
    + 'Output only JSON: {"wrong":[{"part":"front","reason":"one short sentence"}]}. "part" is front, why, trap, picture, or row 1, row 2 and so on. Nothing wrong: {"wrong":[]}', { modelTier:'quick', feat:'other' }), m = out.text.match(/\{[\s\S]*\}/);
  return (JSON.parse(m ? m[0] : out.text).wrong || []).filter(function(x){ return x && x.part; }).map(function(x){ return [String(x.part).toLowerCase().trim(), String(x.reason || '')]; });
}
async function ankiDraft(c, ask, type){
  var r = c.reveal || {}, expl = await ankiExpl(c), lo = (String(expl || '').match(/(?:educational|learning)\s+objective[:\s]*([\s\S]{20,700}?)(?:\n\s*\n|references?:|copyright|$)/i) || [])[1] || '', wrong = ankiBare(ankiWrong(c)), pics = ankiPics(c, expl);
  var prompt = 'Write one Anki card for a medical student who just did this exam question.\n\nSOURCE MATERIAL:\n'
    + 'Question as shown:\n' + String(c.text || '').slice(0, 5000) + '\n' + ctxText(c)
    + (expl ? '\n\nThe explanation for this question:\n' + expl.slice(0, 8000) : '')
    + '\nCorrect answer: ' + (r.headline || c.key || '') + (r.pearl ? '\nPearl: ' + r.pearl : '') + (r.trap ? '\nTrap: ' + r.trap : '')
    + (wrong ? '\nThe student picked this wrong answer: ' + wrong : '')
    + '\n\nWHAT THE CARD IS ABOUT: ' + (ask ? 'the student asked for this: ' + ask + '\nIf the material does not support that, cover the closest point it does support.'
      : 'the learning objective of this question' + (lo ? ' (stated as: ' + lo.trim().slice(0, 600) + ')' : '') + (wrong ? '. They fell for "' + wrong + '", so build the front around the clue that separates the correct answer from it' : ''))
    + (wrong ? '\n"trap" names ' + wrong + ' and says in a few words why it does not fit.' : '')
    + '\n\n' + ANKI_RULES + '10. ' + SPELL[REGION] + '\n'
    + (pics.length ? '11. "pic" is the picture for the back. Choose the one that helps most to remember this card: the condition itself, its finding, its test, how it works, or the body part. A diagram of the same topic is fine. Leave it empty only when every picture shows a different disease or has nothing to do with the card.\nPictures:\n' + pics.map(function(k){ return k + ': ' + VDP[k][0]; }).join('\n') + '\n' : '')
    + '12. ' + ANKI_TABLE + '\n' + ANKI_SHAPE[type];
  async function go(extra){ var out = await sample(prompt + (extra || ''), { modelTier:'quick', feat:'anki' }), m = out.text.match(/\{[\s\S]*\}/), o = null; try { o = JSON.parse(m ? m[0] : out.text); } catch(e){} return o; }
  var card = await go(), f = ankiFault(card, type);
  if (f && (isPro() || f.charAt(0) === '!')){   // Free and signed-out students have a few calls, so theirs is only redone when it is not a card
    var two = null; try { two = await go('\n\nYour last try was:\n' + JSON.stringify(card) + '\nWhat is wrong with it: ' + f.replace(/^!/, '') + ' Write it again with that fixed.'); } catch(e){ if (f.charAt(0) === '!') throw e; }
    var g = ankiFault(two, type); if (!g || (f.charAt(0) === '!' && g.charAt(0) !== '!')){ card = two; f = g; }
  }
  if (f.charAt(0) === '!') throw 0;
  card.table = ankiRows(card.table); if (pics.indexOf(card.pic) < 0) card.pic = '';
  var src = String(c.text || '').slice(0, 5000) + '\nCorrect answer: ' + (r.headline || c.key || '') + (r.pearl ? '\nPearl: ' + r.pearl : '') + (expl ? '\nExplanation: ' + expl.slice(0, 8000) : '');
  for (var pass = 0; pass < 2; pass++){
    var bad; try { bad = await ankiCheckFacts(card, type, src); } catch(e){ card.table = null; break; }   // no check, no extra facts: the front is from the source alone
    var fr = bad.filter(function(x){ return /^(front|answer|text)/.test(x[0]); })[0];
    if (!fr || pass){
      if (fr) throw 0;   // still wrong after a second try: no card is better
      bad.forEach(function(x){ if (x[0] === 'why' || x[0] === 'trap') card[x[0]] = ''; else if (/^pic/.test(x[0])) card.pic = ''; });
      if (card.table) card.table = ankiRows({ title:card.table.title, rows:card.table.rows.filter(function(_, i){ return !bad.some(function(x){ return x[0] === 'row ' + (i + 1); }); }) });
      break;
    }
    var three = await go('\n\nYour last try was:\n' + JSON.stringify(card) + '\nA checker found this mistake on the front: ' + fr[1] + ' Write the whole card again without it.');
    if (ankiFault(three, type).charAt(0) === '!') throw 0;
    card = three; card.table = ankiRows(card.table); if (pics.indexOf(card.pic) < 0) card.pic = '';
  }
  var from = [c.text, expl, r.headline, r.pearl, card.why, card.trap].join(' ');
  if (type === 'scloze') card.text = ankiLow(ankiOne(card.text), from);
  return card;
}
/* the default card is drafted in the background once the question is solved, so "Make card" is near instant */
function ankiPrefetch(c){
  if (!SR.user || !(SR.solvedNow && SR.solvedNow[c.id])) return;   // only for a signed-in student, on a question finished in this sitting (never for old questions reloaded from history)
  if (!isPro()) return;   // a Free account's 5 cards are only spent when asked for
  if (c.ankiPre || !c.reveal || !(c.st && c.st.solved) || !(ANKI.sent || ANKI.queue.length || ANKI.status === 'on')) return;
  var type = ANKI.type; c.ankiPre = { type:type, p:ankiDraft(c, '', type).catch(function(){ return null; }) };
}
async function ankiMake(c){
  if (!SR.user && guestCardsOut()){ try { srPopup('Anki sign-up wall: 5 free cards used'); } catch (z) {} c.ankiMsg = 'That is your 5 free Anki cards. Make a free account to keep making them. It takes a few seconds.'; renderStage(); setTimeout(function(){ try { authMode = 'up'; go('account'); } catch (z) {} }, 900); return; }
  if (freeCardsOut()){ proGate(); return; }
  var t = document.getElementById('ankiTxt'); c.ankiTxt = t ? t.value : (c.ankiTxt || '');
  var ask = (c.ankiTxt || '').trim(), type = ANKI.type;
  /* the box closes at once and the card finishes in the background. The tick only shows once Anki has it. */
  c.ankiBusy = true; c.ankiMsg = ''; c.ankiOpen = false; c.ankiTxt = ''; renderStage();
  var card = null, out = false;
  try {
    if (!ask && c.ankiPre && c.ankiPre.type === type) card = await c.ankiPre.p;
    if (!card) card = await ankiDraft(c, ask, type);
  } catch(e){ card = null; out = !!e && e.code === 'free_cards'; }
  c.ankiPre = null;
  if (!card){ c.ankiBusy = false; c.ankiOpen = true; c.ankiTxt = ask; c.ankiMsg = out ? 'That is your 5 free Anki cards. Resident and Chief keep making them.' : 'Could not write the card. Try again.'; renderStage(); return; }
  var res = await ankiDeliver(c, card, type);
  c.ankiBusy = false;
  if (res.dup){ c.ankiOpen = true; c.ankiMsg = res.msg; renderStage(); return; }
  c.ankiMsg = res.msg || ''; c.ankiOpen = !!c.ankiMsg; c.ankiDone = true;
  renderStage();
}
/* puts one note into Anki, with its picture. Returns what went wrong, or nothing */
async function ankiSend(note){
  var me = await ankiModel(note.type); if (me) return me;
  var f = Object.assign({}, note.fields), part = note.type === 'basic' ? 'Back' : 'Extra';
  if (note.pic && window.VDP && VDP[note.pic]){
    var d = await ankiPicData(note.pic), s = d ? await ankiCall('storeMediaFile', { filename: ankiPicName(note.pic), data: d }) : { error:'picture' };
    if (s.error) f[part] = String(f[part] || '').split(ankiPicHTML(note.pic)).join('');   // no picture beats a broken one
  }
  await ankiCall('createDeck', { deck: ANKI_DECK });
  return (await ankiCall('addNote', { note: { deckName: ANKI_DECK, modelName: SR_MODELS[note.type].modelName, fields: f, tags: note.tags, options: { allowDuplicate: false } } })).error || null;
}
/* cards made while Anki was closed go in by themselves once it is open */
var ankiFlushing = false;
async function ankiFlush(){
  if (ankiFlushing || PHONE || !ANKI.queue.length) return;
  ankiFlushing = true;
  try { for (var list = ANKI.queue.slice(), i = 0; i < list.length; i++){
    var err = await ankiSend(list[i]);
    if (err === 'offline') break;
    if (err && !/duplicate/i.test(err)) continue;
    var j = JSON.stringify(list[i]); ANKI.queue = ANKI.queue.filter(function(n){ return JSON.stringify(n) !== j; }); if (!err) ANKI.sent++; ankiSave();
  } } catch(e){}
  ankiFlushing = false; renderStage();
}
/* builds the note from a drafted card and sends it to Anki, or keeps it for export. Used by Stem Coach and by exam review. */
async function ankiDeliver(c, card, type){
  if (!SR.user){ guestBump('cards'); if (guestState().cards === GUEST_CARDS - 1){ try { srPopup('Anki guest nudge: 1 free card left'); } catch (z) {} } }
  else if (!isPro()) lsSet('sr_cards', lsGet('sr_cards', 0) + 1);
  var tags = ['SeniorResident'], rt = ankiRefTag(c), tag = function(x){ return String(x || '').trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, ''); };
  if (tag(card.topic)) tags.push('SR::' + (tag((c.reveal || {}).topic) ? tag(c.reveal.topic) + '::' : '') + tag(card.topic));
  if (rt) tags.push(rt);
  var back = (card.why ? '<div class="why">' + ankiMd(ankiNoDot(card.why)) + '</div>' : '') + (card.trap ? '<div class="trap"><b>Trap</b> ' + ankiMd(ankiNoDot(String(card.trap).replace(/^trap:?\s*/i, ''))) + '</div>' : '') 
    + (card.table ? '<div class="tt">' + ankiMd(card.table.title || card.topic) + '</div><table class="t lab">' + card.table.rows.map(function(x){ return '<tr><td>' + ankiMd(x[0]) + '</td><td>' + ankiMd(x[1]) + '</td></tr>'; }).join('') + '</table>' : '') + (card.pic ? ankiPicHTML(card.pic) : '');
  var src = srcHTML(c), fields = type === 'scloze'
    ? { Text: ankiMd(ankiNoDot(card.text)), Extra: back, Source: src }
    : { Front: ankiMd(card.front), Back: '<div class="a">' + ankiMd(ankiNoDot(card.answer)) + '</div>' + (back ? '<div class="extra">' + back + '</div>' : ''), Source: src };
  var note = { type: type === 'scloze' ? 'cloze' : type, fields: fields, tags: tags }, msg = '';
  if (card.pic) note.pic = card.pic;
  if (ANKI.status !== 'on') await ankiCheck();
  if (ANKI.status === 'on'){
    var err = await ankiSend(note);
    if (!err){ ANKI.sent++; ankiSave(); buzz(); return { sent:true, msg:'' }; }
    if (/duplicate/i.test(err)) return { dup:true, msg:'That card is already in Anki.' };
    if (err !== 'offline') msg = 'Anki said: ' + err + '. The card is saved for export instead.';
    else ANKI.status = 'off';
  }
  ANKI.queue.push(note); ankiSave(); buzz();
  return { queued:true, msg:msg };
}

/* image occlusion: the picture stays on this computer and goes straight into Anki. Each box is one cloze, stored as fractions of the picture size. */
function ioLoad(file){
  var bad = function(){ ANKI.io = { msg:'That file could not be opened as a picture. Try a PNG or JPG, or paste a screenshot.' }; renderStage(); };
  if (!file) return; if (!/^image\//.test(file.type)) return bad();
  var fr = new FileReader();
  fr.onload = function(){
    var im = new Image();
    im.onload = function(){
      if (!im.width || !im.height) return bad();
      var k = Math.min(1, 1600 / Math.max(im.width, im.height)), cv = document.createElement('canvas');
      cv.width = Math.round(im.width * k); cv.height = Math.round(im.height * k);
      var g = cv.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(im, 0, 0, cv.width, cv.height);
      ANKI.io = { src: cv.toDataURL('image/jpeg', 0.9), boxes: [], header: '', extra: '', w: cv.width, h: cv.height };
      renderStage();
    };
    im.onerror = bad; im.src = fr.result;
  };
  fr.readAsDataURL(file);
}
function ioKeep(){ var io = ANKI.io; if (!io) return; [['akHead', 'header'], ['akExtra', 'extra'], ['akHide', 'hide'], ['akQ', 'q'], ['akA', 'a']].forEach(function(x){ var e = document.getElementById(x[0]); if (e) io[x[1]] = e.value; }); }
/* The model reads places best in real pixels of a picture that is not shrunk on the way: at most 1568 a side and 1568 squares of 28 */
function ioFit(w, h){
  var ok = function(k){ var a = Math.ceil(w * k / 28), b = Math.ceil(h * k / 28); return a <= 56 && b <= 56 && a * b <= 1568; }, k = 2;   // a small picture is drawn up to twice as large, so small print can be read
  while (k > 0.05 && !ok(k)) k -= 0.01;
  return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))];
}
var IO_ASK = 'You prepare an image occlusion card for a medical student. Boxes hide parts of the image, and the student recalls what is under each box.\n'
  + 'First decide what the image is.\n'
  + '- "labels": a drawing, scan, graph or chart with names printed on it. Hide the printed names. Never hide the structure itself, its arrow or its line, because those are the question.\n'
  + '- "table": a table or list. Hide the cells that hold the facts. Leave the headings and the first column, because they are the question. Every cell is its own item, even when two cells say the same thing. Hide whole columns, never only part of one.\n'
  + '- "picture": no printed names of parts, such as a plain X-ray, ECG, rash or slide. There is nothing to hide, so give no items. Write "q", one short question about what it shows, and "a", the answer in 6 words or fewer. Leave "a" empty unless you are certain.\n'
  + 'What to hide: names and values a student is tested on, each one its own item.\n'
  + '- Never hide: the title, headings, figure numbers, source and copyright lines, watermarks, axis numbers and units, scale bars, side markers (R, L), page numbers, text printed sideways, or sentences of explanation.\n'
  + '- If a name to hide is printed in more than one place (a legend, a caption, a second label), list every place under the same item, or the other one gives it away. Leave out a name that is printed in more than four places.\n'
  + '- A label on two lines is one box. One box never covers two labels.\n'
  + '- A box covers the whole printed text, from the first letter to the last, with 3 pixels to spare, and not the line or arrow next to it.\n'
  + '- Work in reading order.\n'
  + '"t" is the text under the box exactly as printed. "title" says what the image is in 6 words or fewer and must not use any hidden name.\n'
  + 'Output only JSON: {"kind":"labels","title":"...","items":[{"t":"printed text","boxes":[[x1,y1,x2,y2]]}],"q":"","a":""}. x1,y1 is the top left corner and x2,y2 the bottom right, in pixels.\n';
/* The model finds the label. The picture itself says where the letters end: each side moves out while it cuts through ink, then in to the ink */
function ioSnap(px, W, H, b){
  var x0 = Math.max(0, Math.floor(b[0])), y0 = Math.max(0, Math.floor(b[1])), x1 = Math.min(W - 1, Math.ceil(b[2])), y1 = Math.min(H - 1, Math.ceil(b[3])), h = y1 - y0, w = x1 - x0;
  if (w < 4 || h < 4) return null;
  var at = function(x, y){ var i = (y * W + x) * 4; return [px[i], px[i + 1], px[i + 2]]; }, tally = {}, best = '', x, y;
  for (y = y0; y <= y1; y += 2) for (x = x0; x <= x1; x += 2){ var c = at(x, y), k = (c[0] >> 4) + ',' + (c[1] >> 4) + ',' + (c[2] >> 4); tally[k] = (tally[k] || 0) + 1; if (!best || tally[k] > tally[best]) best = k; }
  var all = Object.keys(tally).reduce(function(a, k){ return a + tally[k]; }, 0);
  if (tally[best] < all * 0.3) return [x0, y0, x1, y1];   // a photo behind the words: nothing to measure against
  var bg = best.split(',').map(function(v){ return v * 16 + 8; }), far = function(x, y){ var c = at(x, y); return Math.abs(c[0] - bg[0]) + Math.abs(c[1] - bg[1]) + Math.abs(c[2] - bg[2]); }, top = 0;
  for (y = y0; y <= y1; y++) for (x = x0; x <= x1; x++) top = Math.max(top, far(x, y));
  var cut = Math.max(45, Math.min(120, top * 0.35)), ink = function(x, y){ return far(x, y) > cut; };   // pale print on white still counts as ink
  var col = function(x){ for (var y = y0; y <= y1; y++) if (ink(x, y)) return true; return false; }, row = function(y){ for (var x = x0; x <= x1; x++) if (ink(x, y)) return true; return false; };
  var mx = Math.min(h, 40), my = Math.round(Math.min(h, 40) * 0.35), gap = Math.max(2, Math.round(Math.min(h, 40) * 0.12)), n;
  var out = function(edge, step, max, line){ var clear = 0, e = edge, last = edge; for (n = 0; n <= max && clear < gap; n++){ if (line(e)){ last = e; clear = 0; } else clear++; e += step; if (e < 0 || (line === col ? e >= W : e >= H)) break; } return clear >= gap ? last : edge; };   // still cutting ink at the end means a line or a border, so stay
  if (col(x0)) x0 = out(x0, -1, mx, col); if (col(x1)) x1 = out(x1, 1, mx, col);
  if (row(y0)) y0 = out(y0, -1, my, row); if (row(y1)) y1 = out(y1, 1, my, row);
  var a = x0, z = x1, t = y0, d = y1; while (a < z && !col(a)) a++; while (z > a && !col(z)) z--; while (t < d && !row(t)) t++; while (d > t && !row(d)) d--;
  if (z - a < w * 0.5 || d - t < h * 0.4) return [x0, y0, x1, y1];   // trimmed too far: the model saw more than we did
  return [Math.max(0, a - 4), Math.max(0, t - 4), Math.min(W - 1, z + 4), Math.min(H - 1, d + 4)];
}
/* what the model sent back, as boxes in parts of the picture */
function ioRead(text, W, H, px){
  var m = String(text).match(/\{[\s\S]*\}/), o = JSON.parse(m ? m[0] : text), items = Array.isArray(o.items) ? o.items : [], out = [], seen = {};
  items.forEach(function(it){
    var name = String((it || {}).t || '').toLowerCase().replace(/\W+/g, ' ').trim(), g = name && seen[name] && o.kind !== 'table' ? seen[name] : ++ioRead.g; if (name) seen[name] = g;   // the same words twice are one card
    (Array.isArray(it.boxes) ? it.boxes : []).forEach(function(b){
      if (!Array.isArray(b) || b.length !== 4 || b.some(function(v){ return !isFinite(+v); })) return;
      b = b.map(Number); b = [Math.min(b[0], b[2]), Math.min(b[1], b[3]), Math.max(b[0], b[2]), Math.max(b[1], b[3])].map(function(v, i){ return Math.max(0, Math.min(i % 2 ? H : W, v)); });
      if ((b[2] - b[0]) * (b[3] - b[1]) > W * H * 0.3) return;   // that would hide the picture itself
      if (px) b = ioSnap(px, W, H, b); if (!b || b[2] - b[0] < 5 || b[3] - b[1] < 5) return;
      out.push({ x:b[0] / W, y:b[1] / H, w:(b[2] - b[0]) / W, h:(b[3] - b[1]) / H, g:g, ai:1 });
    });
  });
  out = out.filter(function(b, i){ return !out.slice(0, i).some(function(p){ return ioOver(p, b) > 0.6; }); });
  if (o.kind === 'table') ioCols(out);
  return { boxes:out, kind:o.kind, title:String(o.title || '').slice(0, 80), q:String(o.q || '').slice(0, 200), a:String(o.a || '').slice(0, 120) };
}
ioRead.g = 0;
/* in a table a short box says "Low" and a long one says "High", so every box in a column gets the same size */
function ioCols(bs){
  var cols = [];
  bs.forEach(function(b){ var c = cols.find(function(k){ return Math.min(k.z, b.x + b.w) - Math.max(k.a, b.x) > Math.min(k.z - k.a, b.w) * 0.5; }); if (c){ c.a = Math.min(c.a, b.x); c.z = Math.max(c.z, b.x + b.w); c.l.push(b); } else cols.push({ a:b.x, z:b.x + b.w, l:[b] }); });
  cols.forEach(function(c){ if (!cols.some(function(k){ return k !== c && k.a < c.z && c.a < k.z; })) { var t = Math.max.apply(null, c.l.map(function(b){ return b.h; })); c.l.forEach(function(b){ b.x = c.a; b.w = c.z - c.a; if (b.h > t * 0.6) b.h = Math.min(t, 1 - b.y); }); } });
}
function ioOver(a, b){ var w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y); return w > 0 && h > 0 ? w * h / Math.min(a.w * a.h, b.w * b.h) : 0; }
/* The model places the boxes. They land as normal boxes, so any can be removed or redrawn. */
async function ioAuto(){
  var io = ANKI.io; if (!io || !io.src || io.auto || !isChief()) return;
  ioKeep(); var want = String(io.hide || '').trim();
  io.auto = true; io.msg = ''; renderStage();
  try {
    var im = new Image(); await new Promise(function(ok, no){ im.onload = ok; im.onerror = no; im.src = io.src; });
    var d = ioFit(im.width, im.height), cv = document.createElement('canvas'); cv.width = d[0]; cv.height = d[1];
    var g = cv.getContext('2d', { willReadFrequently:true }); g.fillStyle = '#fff'; g.fillRect(0, 0, d[0], d[1]); g.drawImage(im, 0, 0, d[0], d[1]);
    var r = await sample(IO_ASK + 'The image is ' + d[0] + ' pixels wide and ' + d[1] + ' pixels high.\n'
      + (want ? 'The student asked to hide: "' + want.replace(/"/g, "'") + '". Hide exactly that and nothing else, at most 40 items. Give no items when nothing in the image matches.' : 'Pick at most 12 items, or 24 cells in a table. When there are more, take the ones exams ask about most.'),
      { images:[toBlob(cv.toDataURL('image/jpeg', 0.92))], modelTier:'default', feat:'occlusion' });
    if (ANKI.io !== io) return;   // a new picture was opened while this one was being read
    ioKeep(); ioRead.g = ioNew(io);
    var o = ioRead(r.text, d[0], d[1], g.getImageData(0, 0, d[0], d[1]).data), mine = io.boxes.filter(function(b){ return !b.ai; });
    var add = o.boxes.filter(function(b){ return !mine.some(function(p){ return ioOver(p, b) > 0.5; }); });
    if (add.length){ io.boxes = mine.concat(add); if (!io.header && o.kind !== 'picture') io.header = o.title; io.msg = 'Check the boxes before you add them.'; }
    else if (o.q && !mine.length){ if (!io.q) io.q = o.q; if (!io.a) io.a = o.a; io.msg = io.a ? 'There are no labels to hide, so this is a question about the picture. Check the answer.' : 'There are no labels to hide. Write the answer to the question below.'; }
    else io.msg = 'Nothing matched. Try describing it another way, or drag the boxes yourself.';
  } catch(e){ io.msg = e && e.code === 'pro_only' ? 'Box it for me is on the Chief plan.' : 'Could not place boxes right now. Drag them yourself or try again.'; }
  io.auto = false; renderStage();
}
async function ioAdd(c){
  var io = ANKI.io; if (!io || !io.src || io.busy) return;
  ioKeep(); var n = ioCount(io), whole = !n; if (whole && !(String(io.q || '').trim() && String(io.a || '').trim())) return;
  io.busy = true; io.msg = ''; renderStage();
  function done(msg){ io.busy = false; io.msg = msg || ''; renderStage(); }
  if (ANKI.status !== 'on') await ankiCheck();
  if (ANKI.status !== 'on') return done('Open Anki on this computer, then try again.');
  var me = await ankiModel(whole ? 'basic' : 'io'); if (me) return done(me === 'offline' ? 'Lost Anki. Check it is still open.' : 'Anki said: ' + me);
  var fn = 'sr_io_' + Date.now() + '.jpg';
  var s = await ankiCall('storeMediaFile', { filename: fn, data: io.src.split(',')[1] });
  if (s.error) return done('Anki could not save the image: ' + s.error);
  function f(v){ return Math.max(0, Math.min(1, v)).toFixed(4); }
  var ref = ankiRef(c), rt = ankiRefTag(c || {}), tags = ['SeniorResident', whole ? 'SR::Picture' : 'SR::ImageOcclusion']; if (rt && ref) tags.push(rt);
  var img = '<img src="' + fn + '">', src = ref ? '<div class="qid"><b>' + esc(ref) + '</b></div>' : '';
  await ankiCall('createDeck', { deck: ANKI_DECK });
  var a = await ankiCall('addNote', { note: whole
    ? { deckName: ANKI_DECK, modelName: SR_MODELS.basic.modelName, tags: tags, options: { allowDuplicate: true }, fields: { Front: ankiMd(io.q) + '<div class="pic">' + img + '</div>', Back: '<div class="a">' + ankiMd(io.a) + '</div>' + (io.extra ? '<div class="extra"><div class="why">' + esc(io.extra) + '</div></div>' : ''), Source: src } }
    : { deckName: ANKI_DECK, modelName: SR_MODELS.io.modelName, tags: tags, options: { allowDuplicate: true },
      fields: { Occlusion: io.boxes.map(function(b){ return '{{c' + ioNum(io, b) + '::' + f(b.x) + ',' + f(b.y) + ',' + f(b.w) + ',' + f(b.h) + '}}'; }).join(' '), Image: img, Header: esc(io.header || ''), 'Back Extra': esc(io.extra || ''), Source: src } } });
  if (a.error) return done('Anki said: ' + a.error);
  ANKI.sent++; ankiSave(); buzz();
  n = n || 1; if (c) c.ankiDone = true;
  ANKI.io = { msg: n + ' card' + (n > 1 ? 's' : '') + ' added to Anki. Upload or paste another image any time.' };
  renderStage();
}
var ioDrag = null;
stage.addEventListener('pointerdown', function(e){
  var box = e.target.closest('#akIO'); if (!box || e.target.closest('button') || !ANKI.io) return;
  e.preventDefault();
  var r = box.getBoundingClientRect(), t = document.createElement('div'); t.className = 'ak-b tmp'; box.appendChild(t);
  ioDrag = { r: r, x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height, el: t, box: box };
  try { box.setPointerCapture(e.pointerId); } catch(x){}
});
stage.addEventListener('pointermove', function(e){
  if (!ioDrag) return;
  var d = ioDrag, x = Math.max(0, Math.min(1, (e.clientX - d.r.left) / d.r.width)), y = Math.max(0, Math.min(1, (e.clientY - d.r.top) / d.r.height));
  d.b = { x: Math.min(d.x, x), y: Math.min(d.y, y), w: Math.abs(x - d.x), h: Math.abs(y - d.y) };
  d.el.style.cssText = 'left:' + d.b.x * 100 + '%;top:' + d.b.y * 100 + '%;width:' + d.b.w * 100 + '%;height:' + d.b.h * 100 + '%';
});
function ioEnd(){ if (!ioDrag) return; var d = ioDrag; ioDrag = null; if (d.b && d.b.w > 0.012 && d.b.h > 0.012 && ANKI.io && ANKI.io.boxes){ ioKeep(); d.b.g = ioNew(ANKI.io); ANKI.io.boxes.push(d.b); ANKI.io.msg = ''; renderStage(); } else d.el.remove(); }
stage.addEventListener('pointerup', ioEnd); stage.addEventListener('pointercancel', ioEnd);
stage.addEventListener('change', function(e){ if (e.target && e.target.dataset && e.target.dataset.anki === 'file') ioLoad(e.target.files && e.target.files[0]); });
function ankiCase(){ return typeof view !== 'undefined' && view === 'exam' && window.EX_ANKI_C ? EX_ANKI_C : cases[cur]; }
/* the image box is open, so a pasted picture is for it and not a new question */
function ioWants(){ var c = ankiCase(); return !!(c && c.ankiOpen && ANKI.mode === 'img' && isChief() && document.querySelector('.ak-drop, #akIO')); }
document.addEventListener('paste', function(e){
  if (!ioWants()) return;
  var it = [].slice.call((e.clipboardData || {}).items || []).find(function(i){ return /^image\//.test(i.type); });
  if (it){ e.preventDefault(); ioLoad(it.getAsFile()); }
});
stage.addEventListener('dragover', function(e){ if (e.target.closest && e.target.closest('.ak-drop')) e.preventDefault(); });
stage.addEventListener('drop', function(e){ if (e.target.closest && e.target.closest('.ak-drop')){ e.preventDefault(); ioLoad(e.dataTransfer.files[0]); } });
/* export: Anki's own Cloze and Basic note types, so the file imports anywhere. The question ID goes in the extra field, small. */
function ankiFile(cards){
  /* Anki's own note types do not know our look, so it is written into the card. Pictures load from their own address there */
  var ST = { why:'margin-bottom:6px', tt:'margin-top:14px;font-weight:700', trap:'margin-bottom:6px', a:'color:#00f;font-weight:700', extra:'font-size:.85em', cap:'font-size:14px;color:#4a5666', cr:'font-size:10px;font-style:italic;color:#8b96a3', pic:'margin-top:12px', red:'color:#c0392b;font-weight:700', qid:'font-size:13px;color:#6a7685', pick:'font-size:13px;color:#6a7685', 't lab':'border-collapse:collapse;margin:10px auto 0;text-align:left' };
  function cell(s, n){
    if (n && n.pic && window.VDP && VDP[n.pic]) s = String(s).split('"' + ankiPicName(n.pic) + '"').join('"' + vdpUrl(n.pic, 960) + '" style="max-width:100%;max-height:300px"');
    return String(s || '').replace(/[\t\r\n]+/g, ' ').replace(/<u>/g, '<u style="text-decoration-color:#f0b400;text-decoration-thickness:3px">').replace(/<div class="trap"><b>/g, '<div class="trap"><b style="color:#b3261e">').replace(/<td>/g, '<td style="border:1px solid #d5dae1;padding:5px 9px">')
      .replace(/class="([a-z ]+)"/g, function(m, k){ return ST[k] ? m + ' style="' + ST[k] + '"' : m; });
  }
  function src(n){ return n.fields.Source ? '<div style="margin-top:12px">' + n.fields.Source + '</div>' : ''; }
  var out = '', cl = cards.filter(function(n){ return n.type === 'cloze'; }), ba = cards.filter(function(n){ return n.type !== 'cloze'; });
  if (cl.length) out += '#separator:tab\n#html:true\n#notetype:Cloze\n#deck:' + ANKI_DECK + '\n#tags column:3\n' + cl.map(function(n){ return [cell(n.fields.Text), cell(n.fields.Extra + src(n), n), cell(n.tags.join(' '))].join('\t'); }).join('\n') + '\n';
  return { cloze: out, basic: ba.length ? '#separator:tab\n#html:true\n#notetype:Basic\n#deck:' + ANKI_DECK + '\n#tags column:3\n' + ba.map(function(n){ return [cell(n.fields.Front), cell(n.fields.Back + src(n), n), cell(n.tags.join(' '))].join('\t'); }).join('\n') + '\n' : '' };
}
function ankiDownload(f){
  var day = new Date().toISOString().slice(0, 10);
  [['cloze', f.cloze], ['basic', f.basic]].forEach(function(p){
    if (!p[1]) return;
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([p[1]], { type:'text/plain' }));
    a.download = 'senior-resident-anki-' + p[0] + '-' + day + '.txt'; document.body.appendChild(a); a.click(); a.remove();
  });
}
/* phones: one file with every card, handed to the Anki app through the share sheet. AnkiMobile and AnkiDroid read a .csv, each row naming its own note type.
   The cards leave the waiting list only once the file has been handed over, so closing the sheet loses nothing. */
function ankiPhoneFile(cards){
  var f = ankiFile(cards), rows = [];
  [['Cloze', f.cloze], ['Basic', f.basic]].forEach(function(p){ p[1].split('\n').forEach(function(l){ if (l && l.charAt(0) !== '#') rows.push(p[0] + '\t' + l); }); });
  return new File(['#separator:tab\n#html:true\n#notetype column:1\n#deck:' + ANKI_DECK + '\n#tags column:4\n' + rows.join('\n') + '\n'], 'my-senior-resident-' + new Date().toISOString().slice(0, 10) + '.csv', { type:'text/csv' });
}
function ankiShare(cards, done){
  var f = ankiPhoneFile(cards);
  if (navigator.canShare && navigator.canShare({ files:[f] })){ navigator.share({ files:[f] }).then(done, function(e){ if (e && e.name !== 'AbortError') save(); }); return; }
  save();
  function save(){ var a = document.createElement('a'), u = URL.createObjectURL(f); a.href = u; a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(function(){ URL.revokeObjectURL(u); }, 60000); done(); }
}
stage.addEventListener('click', function(e){
  var el = e.target.closest('[data-anki]'); if (!el) return;
  var c = ankiCase(), k = el.dataset.anki;
  if (k === 'qid'){ ANKI.qid = el.checked; lsSet('sr_anki_qid', ANKI.qid); return; }
  if (k === 'type'){ var tx3 = document.getElementById('ankiTxt'); if (tx3 && c) c.ankiTxt = tx3.value; if (el.value === 'io'){ ANKI.mode = 'img'; c.ankiOpen = true; ANKI.cfg = false; } else { ioKeep(); ANKI.mode = 'q'; ANKI.type = el.value; lsSet('sr_anki_type', ANKI.type); } renderStage(); return; }
  if (k === 'cfg'){ ANKI.cfg = !ANKI.cfg; renderStage(); return; }
  if (k === 'export'){ if (!ANKI.queue.length) return; ANKI.last = ankiFile(ANKI.queue); ankiDownload(ANKI.last); ANKI.queue = []; ankiSave(); renderStage(); return; }
  if (k === 'share'){ if (!ANKI.queue.length) return; var going = ANKI.queue.slice(); ankiShare(going, function(){ ANKI.lastCards = going; ANKI.last = 1; ANKI.queue = ANKI.queue.filter(function(n){ return going.indexOf(n) < 0; }); ANKI.sent += going.length; ankiSave(); renderStage(); }); return; }
  if (k === 'again' && PHONE){ if (ANKI.lastCards) ankiShare(ANKI.lastCards, function(){}); return; }
  if (k === 'again'){ if (ANKI.last) ankiDownload(ANKI.last); return; }
  if (k === 'allow'){ ankiAllow(); return; }
  if (k === 'recheck'){ ankiCheck().then(renderStage); renderStage(); return; }
  if (!c) return;
  if (k === 'open'){ if (freeCardsOut() && !proGate()) return;   /* signed out and Free have 5 cards, counted when a card is made */ c.ankiOpen = true; c.ankiMsg = ''; if (!c.mine && EMBED && !c.exam){ c.explTxt = ''; c.explNo = 0; ankiExpl(c); } renderStage(); var t = document.getElementById('ankiTxt'); if (t) t.focus({ preventScroll:true }); if (ANKI.status !== 'on') ankiCheck().then(function(){ if (c.ankiOpen) renderStage(); }); return; }
  if (k === 'close'){ var tx = document.getElementById('ankiTxt'); c.ankiTxt = tx ? tx.value : ''; c.ankiOpen = false; renderStage(); return; }
  if (k === 'mine'){ var tx2 = document.getElementById('ankiTxt'); c.ankiTxt = tx2 ? tx2.value : c.ankiTxt; c.mine = c.mine === el.dataset.v ? '' : el.dataset.v; c.ankiPre = null; renderStage(); persist(); return; }
  if (k === 'make'){
    if (c.ankiBusy) return;
    /* exam builder: if Anki is not reachable, offer to connect it before the card is made */
    if (c.exam && ANKI.status !== 'on' && !ANKI.skipConnect && !PHONE){
      var tx4 = document.getElementById('ankiTxt'); c.ankiTxt = tx4 ? tx4.value : c.ankiTxt;
      ankiCheck().then(function(){ if (ANKI.status === 'on') ankiMake(c); else ankiConnectAsk(c); });
      return;
    }
    ankiMake(c); return; }
  if (k === 'mode'){ var tx2 = document.getElementById('ankiTxt'); if (tx2) c.ankiTxt = tx2.value; ioKeep(); ANKI.mode = el.dataset.m; renderStage(); return; }
  if (k === 'rmbox'){ ioKeep(); if (ANKI.io && ANKI.io.boxes) ANKI.io.boxes.splice(+el.dataset.i, 1); renderStage(); return; }
  if (k === 'ioclear'){ ANKI.io = null; renderStage(); return; }
  if (k === 'ioadd'){ ioAdd(c); return; }
  if (k === 'ioauto'){ ioAuto(); return; }
});
stage.addEventListener('input', function(e){ var c = ankiCase(); if (e.target && e.target.id === 'ankiTxt' && c) c.ankiTxt = e.target.value;
  if (e.target && /^ak[QA]$/.test(e.target.id) && ANKI.io){ ioKeep(); var b = stage.querySelector('[data-anki="ioadd"]'); if (b){ var go = ANKI.io.q.trim() && ANKI.io.a.trim(); b.disabled = !go; b.textContent = go ? 'Add 1 card to Anki' : 'Add to Anki'; } } });
/* a hover label should not hang around while the page scrolls under a still cursor */
window.addEventListener('scroll', function(){ document.documentElement.classList.add('notip'); }, { passive:true });
window.addEventListener('mousemove', function(){ document.documentElement.classList.remove('notip'); }, { passive:true });

/* the answer choices of the question, as letters, so a student can say which one they picked when the page did not tell us */
function ankiLetters(c){
  var opts = ((c.meta || {}).options || []).slice();
  if (!opts.length){ var m = String(c.text || '').split(/Answer choices:\s*/i)[1]; if (m) opts = m.split(/\n+/).filter(function(l){ return /^\s*[A-J][.)]\s/.test(l); }); }
  return opts.map(function(t){ t = String(t).trim(); var z = t.match(/^([A-J])[.)]\s*/); return z ? { k:z[1], t:t } : null; }).filter(Boolean);
}

/* the connect prompt shown when a card is made and Anki cannot be reached */
var ANKI_PENDING = null;
function ankiConnectAsk(c, note){
  ANKI_PENDING = c;
  try { srPopup('Anki connect prompt'); } catch (z) {}
  openModal('<div class="sheet nb-box ak-connect"><h3>Send cards straight to your Anki</h3>'
    + (note ? '<p class="ak-msg">' + esc(note) + '</p>' : '<p>Connect once and every card lands in your Anki deck the moment you make it.</p>')
    + '<ol><li>Open the Anki app on this computer.</li><li>First time only: in Anki, go to Tools, Add-ons, Get Add-ons, paste <b>2055492159</b>, then restart Anki.</li><li>Click <b>Connect</b> below, then click <b>Yes</b> in the window Anki opens.</li></ol>'
    + '<div class="row"><button type="button" class="btn" data-akc="connect">Connect</button><button type="button" class="btn ghost" data-akc="save">Save the card for export instead</button></div></div>');
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-akc]'); if (!b) return;
  var m = b.dataset.akc, c = ANKI_PENDING;
  if (m === 'save'){ closeModal(); ANKI.skipConnect = true; ANKI_PENDING = null; try { srTrack('anki_connect', 'Saved for export'); } catch (z) {} if (c) ankiMake(c); return; }
  if (m === 'connect'){
    b.disabled = true; b.textContent = 'Click Yes in Anki';
    ankiAllow().then(function(){
      if (ANKI.status === 'on'){ closeModal(); ANKI_PENDING = null; try { srTrack('anki_connect', 'Connected'); } catch (z) {} if (c) ankiMake(c); }
      else { closeModal(); ankiConnectAsk(c, ANKI.status === 'needs' ? 'Anki is open but did not allow the connection. Click Connect and then Yes in Anki.' : 'Could not find Anki. Check that Anki is open and the add-on is installed, then click Connect again.'); }
    });
  }
});
