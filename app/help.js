/* Help: an AI helper, feedback, and error reports. Tickets go to the sr_feedback table. */
var HELP = { tab:'fb', chat:[], busy:false, esc:false, sent:'', kind:'feedback', err:null, note:'', failed:false };
var HVER = (function(){ try { return (document.currentScript.src.match(/v=(\d+)/) || [0, '?'])[1]; } catch(e){ return '?'; } })();
var HELP_KB = window.SR_HELP_KB || '';
function helpMeta(){
  var c = (typeof cases !== 'undefined' && cur >= 0) ? cases[cur] : null;
  return { v:HVER, where:EMBED ? 'panel' : 'web', view:(typeof view !== 'undefined' ? view : ''), ua:navigator.userAgent.slice(0, 160), src:c ? (c.src || '') : '', qid:c ? (c.qid || '') : '', level:c ? (c.level || '') : '', plan:(typeof plan !== 'undefined' ? plan.name : '') };
}
function hq(){ return lsGet('sr_fbq', []) || []; }
async function pushTicket(row){
  if (!SR.sb) throw new Error('offline');
  if (['idea','problem','other','error','escalation'].indexOf(row.kind) < 0) row.kind = 'error';   // the table only takes these kinds; anything else was being refused and never arrived. Automatic reports stay 'error' so they never count as feedback credit
  var r = await SR.sb.from('sr_feedback').insert(row); if (r.error) throw r.error;
}
async function sendTicket(kind, body, email, extra){
  var meta = helpMeta(); if (extra) for (var k in extra) meta[k] = extra[k];
  var row = { kind:kind, body:String(body || '').slice(0, 6000), email:String((SR.user && SR.user.email) || email || '').slice(0, 200), meta:meta };
  try { await pushTicket(row); return true; }
  catch(e){ var q = hq(); q.push(row); lsSet('sr_fbq', q.slice(-20)); return false; }
}
async function flushTickets(){ var q = hq(); if (!q.length) return; var left = []; for (var i = 0; i < q.length; i++){ try { await pushTicket(q[i]); } catch(e){ left.push(q[i]); } } lsSet('sr_fbq', left); }
setTimeout(flushTickets, 4000);
/* something broke on our side: a ticket the owner's phone rings for. Once an hour per thing from one browser, so a retry loop is one ticket. Nothing a student typed is in it */
window.srFail = function(feature, detail, email){
  var seen = lsGet('sr_failed', {}) || {}, hour = new Date().toISOString().slice(0, 13);
  if (seen[feature] === hour) return; seen[feature] = hour; lsSet('sr_failed', seen);
  sendTicket('error', 'Automatic ticket: ' + String(detail || '').slice(0, 300), email, { auto:true, source:'error', feature:feature, tag:'app:' + feature + ':' + hour });
};
if (SR.backErr) srFail('signin', 'Google or Apple sign-in failed: ' + SR.backErr);

async function helpAsk(q){
  HELP.chat.push({ role:'user', content:q }); HELP.busy = true; helpRender();
  var rules = window.SR_HELP_RULES((EMBED ? 'Chrome side panel' : 'web app') + ', signed ' + (SR.user ? 'in' : 'out'));
  var turns = [{ role:'user', content:rules }].concat(HELP.chat.slice(-10));
  try {
    var r = await sample(turns, { modelTier:'default', feat:'help', onText:function(u){ var el = document.getElementById('hlive'); if (el){ el.hidden = false; el.textContent = u.text.replace(/\[\[ESC[A-Z\]]*$/, ''); el.scrollIntoView({ block:'end' }); } } });
    var t = String(r.text || '').trim(); if (/\[\[ESCALATE\]\]/.test(t)){ HELP.esc = true; t = t.replace(/\s*\[\[ESCALATE\]\]\s*/g, '').trim(); }
    HELP.chat.push({ role:'assistant', content:t || 'I am passing this to the team.' }); if (!t) HELP.esc = true;
  } catch(e){ HELP.chat.push({ role:'assistant', content:'I could not answer just now. You can send this straight to the team instead.' }); HELP.esc = true; }
  HELP.busy = false; helpRender();
  var lg = document.getElementById('hlog'); if (lg) lg.scrollTop = lg.scrollHeight;
}
function helpHTML(){
  var h = '<div class="sheet help" role="dialog" aria-label="Help"><button type="button" class="close" data-act="closemodal" aria-label="Close">×</button><div class="ph2"><h2>Feedback</h2></div>';
  var needEmail = !SR.user, em = needEmail ? '<input class="inp" id="hemail" type="email" placeholder="Email for the reply" autocomplete="email">' : '';
  if (HELP.sent){
    return h + '<p class="okline">' + IC.check + ' ' + esc(HELP.sent) + '</p><div class="row"><button type="button" class="btn ghost" data-h="reset">Done</button></div></div>';
  }
  if (HELP.tab === 'ask'){
    h += '<div class="hlog" id="hlog">' + (HELP.chat.length ? '' : '<p class="muted sm">Ask how something works or describe what went wrong. If it cannot be solved here, it goes to a person, who replies within 24 hours.</p>')
      + HELP.chat.map(function(m){ return '<div class="hm ' + (m.role === 'user' ? 'me' : 'ai') + '">' + esc(m.content) + '</div>'; }).join('')
      + '<div class="hm ai" id="hlive" hidden></div>' + (HELP.busy ? '<div class="hm ai dotsw" id="hwait"><i></i><i></i><i></i></div>' : '') + '</div>';
    if (HELP.esc) h += '<div class="hesc"><b>This one needs a person.</b><span>Send the conversation to the team. A person replies by email within 24 hours.</span>' + em + '<button type="button" class="btn wide" data-h="escalate">Send to the team</button></div>';
    h += '<form id="hform" class="hrow"><textarea id="hq" rows="2" placeholder="Type your question" maxlength="1200"></textarea><button type="submit" class="btn' + (HELP.esc ? ' ghost' : '') + '"' + (HELP.busy ? ' disabled' : '') + '>Send</button></form>'
      + (HELP.esc || !HELP.chat.length ? '' : '<button type="button" class="lnk" data-h="wantperson">Not solved? Send it to a person</button>');
  } else {
    var kinds = [['feedback', 'Feedback'], ['idea', 'Idea'], ['problem', 'Problem'], ['other', 'Other']];
    h += (HELP.err && HELP.err.code === 'looks_wrong' ? '<p class="muted sm">What looks wrong? The takeaway is attached, not your question.</p>' : HELP.err ? '<p class="muted sm">The error details are attached: ' + esc(HELP.err.code || 'error') + '. Add what you were doing if you can.</p>' : '<p class="muted sm">What should be better? Every message is read.'+((typeof CFG!=='undefined' && CFG.BETA && SR.user) ? ' During the beta, each note of a couple of sentences unlocks '+(CFG.BETA_PER_FEEDBACK||5)+' more questions a day.' : '')+'</p>')
      + '<div class="seg" role="radiogroup" aria-label="Type">' + kinds.map(function(k){ return '<button type="button" role="radio" aria-checked="' + (HELP.kind === k[0]) + '" data-h="kind" data-k="' + k[0] + '">' + k[1] + '</button>'; }).join('') + '</div>'
      + '<textarea id="hfb" rows="5" placeholder="' + (HELP.kind === 'problem' ? 'What happened, and what did you expect?' : 'Tell us in your own words') + '" maxlength="4000">' + esc(HELP.note) + '</textarea>' + em
      + '<button type="button" class="btn wide" data-h="sendfb">Send</button>';
  }
  return h + '</div>';
}
function helpRender(){ openModal(helpHTML()); }
function openHelp(tab, err){ HELP.tab = 'fb'; HELP.err = err || null; if (err) HELP.kind = 'problem'; HELP.sent = ''; helpRender(); var f = document.getElementById('hfb'); if (f && !('ontouchstart' in window)) f.focus(); }
function reportError(err, where){ openHelp('fb', { code:(err && err.code) || 'error', message:String((err && err.message) || err || '').slice(0, 500), where:where || '' }); }
function sentCopy(ok, person){ return ok ? (person ? 'Sent. A person will reply by email within 24 hours.' : 'Thank you. It has been sent.') : 'It could not be sent right now. It is saved on this device and will send the next time you open My Senior Resident.'; }

document.addEventListener('click', async function(ev){
  var el = ev.target.closest('[data-h]'); if (!el) return; var act = el.dataset.h;
  var keep = function(){ var a = document.getElementById('hfb'); if (a) HELP.note = a.value; };
  if (act === 'open'){ HELP.kind = HELP.kind || 'feedback'; openHelp('fb'); }
  if (act === 'open-fb'){ HELP.kind = 'feedback'; openHelp('fb'); return; }
  else if (act === 'report'){ var c = cases[cur]; reportError(!el.dataset.code && c && c.error || { code:el.dataset.code || 'error', message:el.dataset.msg || '' }, el.dataset.where || 'case'); }
  else if (act === 'tab'){ keep(); HELP.tab = el.dataset.t; helpRender(); }
  else if (act === 'kind'){ keep(); HELP.kind = el.dataset.k;
    var sg = el.closest('.seg'); if (sg) [].forEach.call(sg.querySelectorAll('[data-h="kind"]'), function(b){ b.setAttribute('aria-checked', String(b === el)); });
    var ta = document.getElementById('hfb'); if (ta) ta.placeholder = HELP.kind === 'problem' ? 'What happened, and what did you expect?' : 'Tell us in your own words';
    if (!sg || !ta) helpRender(); }
  else if (act === 'wantperson'){ HELP.esc = true; helpRender(); }
  else if (act === 'reset'){ HELP.sent = ''; HELP.esc = false; HELP.chat = []; HELP.note = ''; HELP.err = null; closeModal(); }
  else if (act === 'escalate' || act === 'sendfb'){
    var e = document.getElementById('hemail'), email = e ? e.value.trim() : '';
    if (act === 'escalate' && !SR.user && !/^\S+@\S+\.\S+$/.test(email)){ if (e){ e.focus(); e.placeholder = 'An email is needed for the reply'; } return; }
    var body, ok;
    el.disabled = true; el.textContent = 'Sending';
    if (act === 'escalate'){ body = HELP.chat.map(function(m){ return (m.role === 'user' ? 'USER: ' : 'HELPER: ') + m.content; }).join('\n\n'); ok = await sendTicket('escalation', body, email); HELP.sent = sentCopy(ok, true); }
    else { keep(); if (!HELP.note.trim() && !HELP.err){ el.disabled = false; el.textContent = 'Send'; var a = document.getElementById('hfb'); if (a) a.focus(); return; }
      ok = await sendTicket(HELP.err ? 'error' : HELP.kind === 'feedback' ? 'other' : HELP.kind, HELP.note, email, HELP.err ? { err:HELP.err } : { type:HELP.kind }); HELP.sent = sentCopy(ok, false); }
    helpRender();
  }
});
document.addEventListener('submit', function(ev){
  if (ev.target.id !== 'hform') return; ev.preventDefault();
  var t = document.getElementById('hq'), q = t.value.trim(); if (!q || HELP.busy) return; helpAsk(q);
});
document.addEventListener('keydown', function(ev){ if (ev.target.id === 'hq' && ev.key === 'Enter' && !ev.shiftKey){ ev.preventDefault(); ev.target.form.requestSubmit(); } });

/* unexpected errors: a small bar with a report button, once per load */
var crashed = false;
function crashBar(msg){
  if (crashed || BG) return; crashed = true;
  var b = document.createElement('div'); b.className = 'crash'; b.setAttribute('role', 'alert');
  b.innerHTML = '<span>Something went wrong.</span><button type="button" class="btn sm" data-h="report" data-code="crash" data-where="app">Report it</button><button type="button" class="lnk" id="crashx">Dismiss</button>';
  b.querySelector('[data-h]').dataset.msg = String(msg || '').slice(0, 400);
  document.body.appendChild(b); b.querySelector('#crashx').onclick = function(){ b.remove(); };
}
window.addEventListener('error', function(e){ if (e && e.filename && e.filename.indexOf(location.origin) === 0) crashBar((e.message || '') + ' @' + (e.filename || '').split('/').pop() + ':' + e.lineno); });
window.addEventListener('unhandledrejection', function(e){ var r = e && e.reason; if (r && r.stack && !r.code) crashBar(r.message || String(r)); });

(function(){ var b = document.createElement('button'); b.type = 'button'; b.className = 'helpfab'; b.dataset.h = 'open'; b.setAttribute('aria-label', 'Help and feedback');
  b.innerHTML = '<svg class="pgr" viewBox="0 0 64 64" width="38" height="38" aria-hidden="true"><g class="arc" fill="none" stroke="#14263d" stroke-width="2.8" stroke-linecap="round"><path d="M10.5 24.5q-3.6 8.5 0.4 17"/><path d="M5.5 21.5q-5.8 12 0.6 23.5"/><path d="M53.5 21q3.6 8.5-0.4 17"/><path d="M58.5 18q5.8 12-0.6 23.5"/></g><g class="bd"><g transform="rotate(-14 32 32)"><rect x="16" y="23.5" width="35" height="24" rx="7" fill="#1f3a5f"/><rect x="36" y="16.5" width="7.5" height="7" rx="2" fill="#3d7fc0"/><rect x="13.5" y="20.5" width="35" height="24" rx="7" fill="#4a8bd0"/><rect x="17.5" y="24.5" width="17" height="10" rx="2.2" fill="#14263d"/><rect x="20" y="27" width="9" height="2.2" rx="1.1" fill="#d4e6f8"/><rect x="20" y="30.6" width="5.5" height="1.9" rx=".95" fill="#d4e6f8" opacity=".7"/><circle cx="41.5" cy="28.5" r="2.5" fill="#14263d"/><rect x="18" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/><rect x="30" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/></g></g></svg>'; b.title = 'Page us for help';
  if (!BG && !EMBED) document.body.appendChild(b);
  /* on a phone it steps aside while reading down the page, and whenever it would sit on something to press */
  var y0 = 0, down = false, t = 0, hits = function(){
    var r = { l:innerWidth - 70, t:innerHeight - 70 };
    return [].some.call(document.querySelectorAll('#stage button, #stage a, #stage input, #stage textarea, #stage select'), function(x){ var q = x.getBoundingClientRect(); return q.width && q.right > r.l && q.bottom > r.t && q.left < innerWidth && q.top < innerHeight; });
  }, place = function(){ t = 0; if (innerWidth <= 1000) b.classList.toggle('away', down || document.documentElement.classList.contains('nbon') || hits()); }, soon = function(){ if (!t) t = setTimeout(place, 120); };
  window.addEventListener('scroll', function(){ var y = Math.max(0, window.scrollY); if (Math.abs(y - y0) >= 8){ down = y > y0 && y > 40; y0 = y; } soon(); }, { passive:true });
  window.addEventListener('resize', soon); soon();
  var st = document.getElementById('stage'); if (st && window.MutationObserver) new MutationObserver(soon).observe(st, { childList:true, subtree:true }); })();   // in the side panel Help lives in the top bar, so nothing covers Continue
if (location.hash === '#help'){ history.replaceState(null, '', location.pathname + location.search); setTimeout(function(){ openHelp('fb'); }, 300); }
