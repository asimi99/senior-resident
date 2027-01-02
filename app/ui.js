/* My Senior Resident interface */
var stage = document.getElementById('stage'), tabsEl = document.getElementById('tabs'), topEl = document.getElementById('top'), modalEl = document.getElementById('modal');
var statusMsg = '', LABEL = { good:'Correct', warn:'Partly', bad:'Not quite', note:'Noted' };
var IC = {
  plus:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
  chart:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>',
  user:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7"/></svg>',
  read:'<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 4v5h-5"/></svg>',
  check:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  x:'<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  pager:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="14" height="11" rx="2.5"/><path d="M6.5 13h7M6.5 16.5h4"/><path d="M16 5.5a5 5 0 0 1 4.5 4.5M16 2a8.5 8.5 0 0 1 8 8" transform="translate(-1.5 .5)"/></svg>',
  bolt:'<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor"><path d="M13 2 4 14h6l-1 8 9-12h-6z"/></svg>',
  logo:'<svg class="lg" viewBox="0 0 64 64" width="34" height="34" aria-hidden="true"><g fill="none" stroke="#14263d" stroke-width="2.8" stroke-linecap="round"><path d="M10.5 24.5q-3.6 8.5 0.4 17"/><path d="M5.5 21.5q-5.8 12 0.6 23.5"/><path d="M53.5 21q3.6 8.5-0.4 17"/><path d="M58.5 18q5.8 12-0.6 23.5"/></g><g transform="rotate(-14 32 32)"><rect x="16" y="23.5" width="35" height="24" rx="7" fill="#1f3a5f"/><rect x="36" y="16.5" width="7.5" height="7" rx="2" fill="#3d7fc0"/><rect x="13.5" y="20.5" width="35" height="24" rx="7" fill="#4a8bd0"/><rect x="17.5" y="24.5" width="17" height="10" rx="2.2" fill="#14263d"/><rect x="20" y="27" width="9" height="2.2" rx="1.1" fill="#d4e6f8"/><rect x="20" y="30.6" width="5.5" height="1.9" rx=".95" fill="#d4e6f8" opacity=".7"/><circle cx="41.5" cy="28.5" r="2.5" fill="#14263d"/><rect x="18" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/><rect x="30" y="38" width="9" height="2.8" rx="1.4" fill="#14263d"/></g></svg>'
};
function fbHtml(cls, text, lab){ return '<div class="fb '+cls+'"><b>'+esc(lab||LABEL[cls])+'</b>'+text+'</div>'; }
/* A wait names what is being done and moves through its stages, so the time reads as work. Past 15 seconds it says so. */
var WAIT_STAGES = {
  'Reading the question': ['Reading the question', 'Finding the clues in the stem', 'Writing your first step'],
  'Preparing the next step': ['Preparing the next step', 'Checking it against the stem'],
  'Preparing the explanation': ['Preparing the explanation', 'Writing your takeaway'],
  'Writing new steps': ['Rereading where you got stuck', 'Writing new steps'],
  'Paging': ['Paging the attending', 'The attending is reading your question']
}, waitT0 = {};
function waitLabel(k){ var st = WAIT_STAGES[k], el = waitT0[k] ? Date.now() - waitT0[k] : 0; return st[Math.min(st.length - 1, Math.floor(el / 3500))] + (el > 15000 ? '. Still working, long questions take a little longer' : ''); }
setInterval(function(){
  var seen = {};
  [].forEach.call(document.querySelectorAll('.wait[data-w]'), function(w){
    var k = w.getAttribute('data-w'); if (!WAIT_STAGES[k]) return; seen[k] = 1;
    if (!waitT0[k]) waitT0[k] = Date.now();
    var lab = w.querySelector('.wl'), txt = waitLabel(k); if (lab && lab.textContent !== txt) lab.textContent = txt;
  });
  for (var k in waitT0) if (!seen[k]) delete waitT0[k];
}, 400);
function waitHTML(t, stop){ var st = WAIT_STAGES[t]; return '<div class="wait"'+(st?' data-w="'+esc(t)+'"':'')+'><span class="dots"><i></i><i></i><i></i></span>'+(st?'<span class="wl">'+esc(waitLabel(t))+'</span>':'<span>'+esc(t)+'</span>')+(stop?'<span class="spacer"></span><button type="button" class="btn ghost sm" data-act="stop">Stop</button>':'')+'</div>'; }
function money(n){ return '$' + n; }

/* ---------- top bar ---------- */
function pillHTML(){
  if (SR.user && (plan.name==='pro' || plan.name==='chief')) return '';   // paid members see their tier in the account menu and account page, not the top bar
  if (SR.ready && !SR.user && !EMBED) return guestOut() ? '<button type="button" class="pill out" data-acct="signup">Create free account</button>' : '';
  if (!billingLive()) return '';
  if (plan.name==='pro' || plan.name==='chief') return '';
  if (!SR.user) return '<button type="button" class="pill'+(guestLeft()?'':' out')+'" data-go="plan">'+numHTML('left',guestLeft())+' free left</button>';   // signed out, the count is per browser and in total
  var left = Math.max(0, plan.limit - plan.used);
  return '<button type="button" class="pill'+(left?'':' out')+'" data-go="plan">'+numHTML('left',left)+' left '+(vacMonth()?'this month':'today')+'</button>';
}
/* a number that rolls: only the digits that changed since it was last on screen move. The text itself is always the new number */
var NUMS = {};
function numHTML(key, v){
  v = String(v); var was = NUMS[key], now = Date.now();
  if (!was) was = NUMS[key] = { v:v, from:v, t:0 };
  else if (was.v !== v) was = NUMS[key] = { v:v, from:was.v, t:now };
  var age = now - was.t, from = was.from;
  if (age > 380 || from === v) return '<span class="num">' + esc(v) + '</span>';   // a redraw during the roll picks it up where it was
  var pad = v.length - from.length;
  return '<span class="num">' + v.split('').map(function(d, i){ var o = from.charAt(i - pad); return o === d ? esc(d) : '<span class="rn" data-o="' + esc(o) + '" style="--rd:-' + age + 'ms"><b>' + esc(d) + '</b></span>'; }).join('') + '</span>';
}
/* a light tap on phones that have one, when an answer is checked or a card is made */
function buzz(){ try { if (navigator.vibrate && matchMedia('(pointer:coarse)').matches) navigator.vibrate(10); } catch(e){} }
function userInitials(u){
  if (!u) return '';
  var n = String(((u.user_metadata||{}).full_name || (u.user_metadata||{}).name || '')).trim();
  if (n){ var p = n.split(/\s+/); return esc((p[0].charAt(0) + (p.length > 1 ? p[p.length-1].charAt(0) : '')).toUpperCase()); }
  return esc((u.email||'?').charAt(0).toUpperCase());
}
var EXAM_IC = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>';
var PLAN_IC = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15l2 2 4-4"/></svg>';
var HELP_IC = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9.5"/><path d="M9.3 9.2a2.8 2.8 0 0 1 5.4.9c0 1.9-2.7 2.4-2.7 4"/><circle cx="12" cy="17.3" r=".6" fill="currentColor"/></svg>';
var acctOpen = false;
/* which kind of member this is: Free, Resident, Resident trial or Chief */
function tierKey(){ return plan.name==='chief' ? 'chief' : plan.name==='pro' ? (plan.trial ? 'trial' : 'resident') : 'free'; }
function tierName(){ var k = tierKey(); return k==='chief' ? (plan.trial?'Chief trial':'Chief') : k==='resident' ? 'Resident' : k==='trial' ? 'Resident trial' : 'Free'; }
var CROWN = '<svg viewBox="0 0 24 18" aria-hidden="true"><path d="M2 3.2l5.2 4.6L12 1l4.8 6.8L22 3.2 20 14H4z"/><rect x="4" y="15.4" width="16" height="2.2" rx=".6"/></svg>';
function tierBadge(small){ return '<span class="tier t-'+tierKey()+(small?' sm':'')+'">'+(tierKey()==='chief'?CROWN:'')+tierName()+'</span>'; }
/* the account picture with the plan on it */
function planPic(u){ var k = tierKey(); return '<span class="avt t-'+k+'">'+userInitials(u)+'<i>'+(k==='chief'?'Chief':k==='free'?'Free':'Resident')+'</i></span>'; }
function acctMenuHTML(){
  var u = SR.user, pl = plan.name==='chief' ? (plan.trial ? 'Chief (free trial)' : 'Chief') : plan.name==='pro' ? (plan.trial ? 'Resident (free trial)' : 'Resident') : 'Free';
  if (!u) return '<div class="acmenu" role="menu"><button type="button" role="menuitem" data-acct="signin">Sign in</button><button type="button" role="menuitem" data-acct="signup">Create account</button><hr role="separator"><button type="button" role="menuitem" data-acct="review">Statistics</button></div>';
  var nm = (u.user_metadata||{}).full_name || '';
  return '<div class="acmenu" role="menu"><div class="achd">'+planPic(u)+'<div>'+(nm?'<b>'+esc(nm)+'</b>':'')+'<span>'+esc(u.email||'')+'</span></div></div>'
    + '<hr role="separator">' + (billingLive() ? (plan.name==='pro'||plan.name==='chief' ? '<button type="button" role="menuitem" data-acct="manage">Manage subscription</button>' : '<button type="button" role="menuitem" data-acct="pricing">Upgrade</button>') : '')
    + '<button type="button" role="menuitem" data-acct="review">Statistics</button><button type="button" role="menuitem" data-acct="account">Account and preferences</button>'
    + '<hr role="separator"><button type="button" role="menuitem" data-acct="signout">Sign out</button></div>';
}
var THEMES = [['navy','Navy','#1c4872','#e3e6f0'],['rose','Rose','#7e3453','#b6567d'],['forest','Forest','#2d5443','#438a69'],['mono','Black and white','#2f3338','#f6f6f7'],['plum','Plum','#493b66','#7d66a9'],['teal','Teal','#1f545e','#2c8997']];
function curTheme(){ return document.documentElement.dataset.sr || 'navy'; }
function themesHTML(){ var c = curTheme(); return '<div class="themes" role="radiogroup" aria-label="Colour">' + THEMES.map(function(t){ return '<button type="button" role="radio" aria-checked="'+(t[0]===c)+'" data-theme-pick="'+t[0]+'" title="'+t[1]+'"><i style="background:linear-gradient(135deg,'+t[2]+' 50%,'+t[3]+' 50%)"></i><span>'+t[1]+'</span></button>'; }).join('') + '</div>'; }
document.addEventListener('click', function(e){
  var b = e.target.closest('[data-theme-pick]'); if (!b) return;
  var t = b.dataset.themePick; document.documentElement.dataset.sr = t;
  try { localStorage.setItem('sr_theme', t); } catch(_){}
  document.querySelectorAll('[data-theme-pick]').forEach(function(x){ x.setAttribute('aria-checked', String(x.dataset.themePick===t)); });
});
/* the tools sit in one menu beside the account button, and its button names the one that is open */
var toolsOpen = false;
var CHEV_IC = '<svg class="chev" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
var VTS = 'Video <svg class="arr" viewBox="0 0 24 24" aria-label="to" role="img"><path d="M4 12h15M13 6l6 6-6 6"/></svg> Slides';   // the name of the feature, arrow drawn in the icon style
function toolsHTML(tools){
  var now = tools.filter(function(t){ return t[3]; })[0];
  return '<div class="acwrap toolwrap"><button type="button" class="toolbtn" data-tools="toggle" aria-label="Study'+(now ? ', '+now[1].replace(/<svg.*<\/svg>/, 'to') : '')+'" aria-expanded="'+toolsOpen+'">'+(now ? now[2] : '')+'<span>'+(now ? now[1] : 'Study')+'</span>'+CHEV_IC+'</button>'
    + (toolsOpen ? '<nav class="acmenu toolmenu" aria-label="Study">' + tools.map(function(t){ return '<button type="button" data-go="'+t[0]+'"'+(t[3] ? ' class="on" aria-current="page"' : '')+'>'+t[2]+'<span>'+t[1]+'</span></button>'; }).join('') + '</nav>' : '') + '</div>';
}
function setTools(open){ toolsOpen = open; renderTop(); var b = topEl.querySelector('.toolbtn'); if (b) b.focus({ preventScroll:true }); }
document.addEventListener('click', function(e){
  if (e.target.closest('[data-tools]')) setTools(!toolsOpen);
  else if (toolsOpen && (!e.target.closest('.toolmenu') || e.target.closest('[data-go]'))){ toolsOpen = false; renderTop(); }
});
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && toolsOpen) setTools(false); });
function renderTop(){
  var u = SR.user, ini = userInitials(u);
  document.body.classList.toggle('site', !EMBED);
  var onCoach = view==='coach';
  if (EMBED){
    topEl.innerHTML = '<a class="brand" href="#" data-go="coach">'+IC.logo+'<span>My Senior Resident</span></a><span class="spacer"></span>' + pillHTML()
      + '<nav class="nav" aria-label="Sections"><button type="button" class="ib'+(view==='review'?' on':'')+'" data-go="review" title="Your progress" aria-label="Your progress">'+IC.chart+'</button>'
      + '<button type="button" class="ib" data-h="open" title="Feedback" aria-label="Feedback">'+HELP_IC+'</button>'
      + '<button type="button" class="ib'+(view==='account'?' on':'')+(u?' av t-'+tierKey():'')+'" data-go="account" title="Account" aria-label="Account">'+(u?ini:IC.user)+'</button></nav>';
    return;
  }
  var tools = [['new','Stem Coach',IC.plus,onCoach],['exam','Exam Builder',EXAM_IC,view==='exam'],['schedule','QBank planner',PLAN_IC,view==='schedule'],['video',VTS,VD_IC,view==='video']];
  /* Visitors who came from the website can always get back to it. Members land in the portal. */
  topEl.innerHTML = '<a class="brand" href="../" title="My Senior Resident home">'+IC.logo+'<span>My Senior Resident</span></a>'
    + (u ? '' : '<nav class="sitelinks" aria-label="Website"><a href="../">Home</a><a href="../pricing.html">Pricing</a><a href="../support.html">Get started</a></nav>')
    + '<span class="spacer"></span>'
    + pillHTML()
    + toolsHTML(tools)
    + '<div class="acwrap"><button type="button" class="ib'+(acctOpen?' on':'')+(u?' av t-'+tierKey():'')+'" data-acct="toggle" title="Account" aria-label="Account" aria-haspopup="menu" aria-expanded="'+acctOpen+'">'+(u?ini:IC.user)+'</button>'+(acctOpen?acctMenuHTML():'')+'</div>';
}
document.addEventListener('click', function(e){
  var b = e.target.closest('[data-acct]');
  if (!b){ if (acctOpen && !e.target.closest('.acmenu')){ acctOpen = false; renderTop(); } return; }
  var a = b.dataset.acct;
  if (a === 'toggle'){ acctOpen = !acctOpen; renderTop(); return; }
  acctOpen = false;
  if (a === 'signin'){ authMode = 'in'; go('account'); }
  else if (a === 'signup'){ authMode = 'up'; go('account'); }
  else if (a === 'pricing'){ go('pricing'); }
  else if (a === 'manage'){ renderTop(); openPortal(b); }
  else if (a === 'help'){ renderTop(); var h = document.querySelector('[data-h="open"]'); if (h) h.click(); else if (typeof openHelp === 'function') openHelp(); }
  else if (a === 'signout'){ renderTop(); signOutAsk(); }
  else go(a);
});
document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && acctOpen){ acctOpen = false; renderTop(); } });
var lastPlanKey = '';
window.onPlan = function(){
  renderTop(); if ((view==='account' && !stage.querySelector('form:not(#giftform):not(#payform)') && !(document.getElementById('payto') || {}).value && !(plan.name==='free' && (document.getElementById('gfc') || {}).value)) || (view==='video' && !EMBED)) renderStage();
  var w = SR.user && planLoaded ? lsGet('sr_want', null) : null;
  if (w){ try { localStorage.removeItem('sr_want'); } catch(e){} if (!EMBED && Date.now() - w.at < 36e5 && !(billingLive() && isPro())) openModal(pricingHTML(w.p)); }
  /* questions that hit a limit before the plan was known get another go once a paid plan loads */
  /* only when the plan really changed since the limit was hit, and only once per question: a retry that hits the limit again must never loop */
  var pk = plan.name + '|' + (plan.until || '');
  if (isPro() && pk !== lastPlanKey) cases.forEach(function(c){ if (c.error && c.error.code==='rate_limited' && !c.limitRetried){ c.limitRetried = true; c.error = null; c.auto = 0; if (!c.steps.length) gen(c); else if (cases[cur]===c) renderStage(); } });
  lastPlanKey = pk;
};
function tabLabel(c){ var id = c.qid && !/^h/.test(c.qid) ? esc(c.qid) : ''; if (c.num) return 'Q' + esc(c.num) + (id ? '<em> - QID' + id + '</em>' : ''); if (id) return '<em>QID' + id + '</em>'; return esc(c.title || (c.queued ? 'Queued' : 'Reading')); }
/* a question coached from inside an exam belongs to that exam, not to the Stem Coach list */
function exCaseOf(c){ return !!(c && (c.exq || (c.exam && typeof c.exam === 'object' && c.exam.id))); }
function renderTabs(){
  if (view === 'coach' && cases[cur] && exCaseOf(cases[cur])){ cur = -1; for (var k0 = cases.length - 1; k0 >= 0; k0--) if (!exCaseOf(cases[k0])){ cur = k0; break; } }
  if (view!=='coach' || !cases.some(function(c){ return !exCaseOf(c); })){ tabsEl.innerHTML = ''; tabsEl.hidden = true; return; }
  tabsEl.hidden = false;
  tabsEl.innerHTML = cases.map(function(c,k){
    if (exCaseOf(c)) return '';
    var state = c.st.solved ? 'done' : (c.generating || c.queued ? 'busy' : '');
    return '<button type="button" class="tab '+state+'" role="tab" aria-selected="'+(k===cur)+'" data-case="'+k+'"><i></i><span>'+tabLabel(c)+'</span></button>';
  }).join('');
  var a = tabsEl.querySelector('[aria-selected="true"]');
  /* scroll only the tab strip sideways, never the page */
  if (a){ var l = a.offsetLeft - tabsEl.offsetLeft, r = l + a.offsetWidth; if (l < tabsEl.scrollLeft) tabsEl.scrollLeft = l; else if (r > tabsEl.scrollLeft + tabsEl.clientWidth) tabsEl.scrollLeft = r - tabsEl.clientWidth; }
}

/* ---------- new question ---------- */
function levelHTML(){
  return '<div class="seg" role="radiogroup" aria-label="Difficulty">'+LEVELS.map(function(l){
    var lock = false;
    return '<button type="button" role="radio" aria-checked="'+(l[0]===LEVEL)+'" data-act="lvl" data-l="'+l[0]+'">'+l[1]+(lock?' '+IC.bolt:'')+'</button>'; }).join('')+'</div>'
    + '<p class="muted sm">'+esc(LEVELS.filter(function(l){return l[0]===LEVEL})[0][2])+'</p>';
}
var upMsg = '';
var IC_CAM = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 8h3l2-3h6l2 3h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1z"/><circle cx="12" cy="13" r="3.6"/></svg>';
function uploadHTML(){
  var h = '';
  if (EMBED){
    h += '<section class="panel hero"><h2>Stuck on a question?</h2><p class="muted">Open it in your question bank. My Senior Resident reads it, images included, and guides you through it step by step.</p>'
      + '<div class="row"><button type="button" class="btn" data-act="grab">'+IC.read+'Read the question on screen</button></div>'
      + (statusMsg?'<p class="muted sm" id="status">'+esc(statusMsg)+'</p>':'') + '</section>';
  }
  h += '<section class="panel"><h2>'+(EMBED?'Or add one yourself':'Add a question')+'</h2>';
  if (!EMBED && !PHONE) h += '<details class="sendmini apponly"><summary>On your phone? Send it to your computer</summary><form class="sendpc" novalidate><div class="sendrow"><input type="email" inputmode="email" autocomplete="email" placeholder="Your email" aria-label="Your email" required><button type="submit" class="btn ghost sm" data-track="Send to my computer">Send</button></div><p class="sendmsg" role="status"></p></form></details>';
  /* on the web app the page asks for one thing, a screenshot. Start coaching shows up once there is something to start */
  var has = !!(up.files.length || up.text.trim()), pick = '<input type="file" id="file" accept="image/png,image/jpeg,image/webp" multiple></label>';
  if (EMBED) h += '<label class="drop" id="drop"><strong>Drop screenshots here, or choose files</strong><span class="muted sm">Paste works too. Any question bank, PDF page or textbook.</span>' + pick;
  else h += (PHONE && !has ? '<button type="button" class="btn snapbtn" data-snap="open" data-track="Coach: take a photo">'+IC_CAM+'Take a photo of a question</button>' : '')
    + '<label class="drop one'+(has?' more':'')+(PHONE?' ph':'')+'" id="drop"><span class="btn'+(has?' ghost sm':PHONE?' ghost':'')+'">'+(has?'Add another screenshot':'Choose a screenshot')+'</span>'+(has?'':'<span class="muted sm byhand">or drop it here, or paste it</span>') + pick;
  if (up.files.length){
    h += '<div class="thumbs">'+up.files.map(function(f,k){
      return '<div class="thumb"><img src="'+f.url+'" alt="Screenshot '+(k+1)+'" data-zoomurl="'+f.url+'"><button type="button" data-act="rm" data-k="'+k+'" aria-label="Remove screenshot '+(k+1)+'">×</button><span>'+(k+1)+'</span></div>';
    }).join('')+'</div>';
  }
  if (up.files.length>1){
    var M=[['each','Each screenshot is its own question'],['one','All of them are one question'],['custom','Other: group them myself']];
    h += '<div class="modes" role="radiogroup" aria-label="How the screenshots group">'+M.map(function(m){ return '<label class="check"><input type="radio" name="mode" data-mode="'+m[0]+'"'+(up.mode===m[0]?' checked':'')+'><span>'+m[1]+'</span></label>'; }).join('')+'</div>';
    if (up.mode==='custom') h += '<input type="text" id="groups" class="inp" placeholder="Screenshot numbers, for example 1+2, 3, 4+5" value="'+esc(up.groups)+'">';
  }
  if (upMsg) h += '<p class="er" role="alert">' + (upMsg==='four' ? 'One question reads up to 4 screenshots. Remove the extras or group them differently.' : upMsg==='many' ? 'Up to 20 screenshots at a time. The rest were not added.' : upMsg==='pdf' ? 'PDFs go in <button type="button" class="lnk" data-go="exam">Exam Builder</button>. For one question, add a screenshot of it.' : 'That file is not a screenshot. Use a PNG, JPG or WebP image.') + '</p>';
  if (up.text && up.more) h += '<p class="muted sm">These did not fit in the last batch.</p>';
  if (EMBED) h += '<textarea id="qtext" placeholder="Or paste one or more questions with their answer choices">'+esc(up.text)+'</textarea>';
  else if (up.text.trim()) h += '<p class="pasted"><span>'+esc(up.text.trim().slice(0, 160))+'</span><button type="button" class="lnk" data-act="rmtext">Remove</button></p>';
  if (EMBED || has) h += '<div class="row"><button type="button" class="btn" data-act="start"'+(has?'':' disabled')+'>Start coaching</button></div>';
  if (!EMBED && !cases.length && !has) h += '<p class="muted sm addfoot"><span class="tryone">No question handy? <button type="button" class="lnk" data-snap="sample" data-track="Coach: try a sample question">Try a sample</button></span></p>';
  if (PHONE && !has) h += '<details class="sendmini apponly"><summary>On a computer too? Email yourself the link</summary><form class="sendpc" novalidate><div class="sendrow"><input type="email" inputmode="email" autocomplete="email" placeholder="Your email" aria-label="Your email" required><button type="submit" class="btn ghost sm" data-track="Send to my computer">Send</button></div><p class="sendmsg" role="status"></p></form></details>';
  h += '</section>';
  return h;
}

/* ---------- a question ---------- */
function progressTotal(c){ if (c.steps.some(function(x){ return x.type==='final'; })) return c.steps.length; return Math.max(c.steps.length + 1, Math.min(5, (c.meta&&+c.meta.stepCount)||5)); }
function barHTML(c){
  var n = progressTotal(c), h='';
  for (var k=0;k<n;k++){
    var f = c.st.first[k], cls = (k<c.st.i||c.st.solved) ? ('done'+(f && f!=='good' ? ' slip' : '')) : (k===c.st.i?'now':'');
    h += '<i class="'+cls+'"></i>';
  }
  return h;
}
function renderBar(c){ var b=document.getElementById('bar'); if (b) b.innerHTML = barHTML(c); }
function stemHTML(c){
  if (EMBED || (!c.files.length && !c.text)) return '';
  var h = '<details class="stem"><summary>Your question</summary>';
  if (c.files.length) h += '<div class="thumbs">'+c.files.map(function(f,k){ return '<div class="thumb"><img src="'+f.url+'" alt="Screenshot '+(k+1)+'" data-zoomurl="'+f.url+'"></div>'; }).join('')+'</div>';
  if (c.text) h += '<div class="txt">'+esc(c.text)+'</div>';
  return h + '</details>';
}
function otherBlock(c, i){
  var st=c.st, open=st.otherOpen[i];
  var h = '<button type="button" class="othl'+(open?' on':'')+'" data-act="other">'+(open?'Hide my own reasoning':'Other: explain it in your own words')+'</button>';
  if (open){
    h += '<textarea id="otherTxt" placeholder="Write your reasoning here">'+esc((st.other[i]&&st.other[i].text)||'')+'</textarea>'
      +  '<div class="row"><button type="button" class="btn ghost sm" data-act="saveother"'+(st.otherBusy[i]?' disabled':'')+'>'+(st.otherBusy[i]?'Checking':'Check my reasoning')+'</button></div>';
  }
  return h;
}
var attOpen = false;
function attGear(){ return '<button type="button" class="ibs'+(attOpen?' on':'')+'" data-act="attcfg" data-tip="Customize your attending" aria-label="Customize your attending" aria-expanded="'+attOpen+'"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.700 1.700 0 0 0 .3 1.800l.1.100a2 2 0 1 1-2.800 2.800l-.1-.1a1.700 1.700 0 0 0-1.800-.3 1.700 1.700 0 0 0-1 1.500V21a2 2 0 1 1-4 0v-.1a1.700 1.700 0 0 0-1.100-1.500 1.700 1.700 0 0 0-1.800.3l-.1.100a2 2 0 1 1-2.800-2.800l.1-.1a1.700 1.700 0 0 0 .3-1.800 1.700 1.700 0 0 0-1.500-1H3a2 2 0 1 1 0-4h.1a1.700 1.700 0 0 0 1.500-1.100 1.700 1.700 0 0 0-.3-1.800l-.1-.1a2 2 0 1 1 2.800-2.800l.1.100a1.700 1.700 0 0 0 1.800.3H9a1.700 1.700 0 0 0 1-1.500V3a2 2 0 1 1 4 0v.1a1.700 1.700 0 0 0 1 1.500 1.700 1.700 0 0 0 1.800-.3l.1-.1a2 2 0 1 1 2.800 2.800l-.1.100a1.700 1.700 0 0 0-.3 1.800V9a1.700 1.700 0 0 0 1.500 1H21a2 2 0 1 1 0 4h-.1a1.700 1.700 0 0 0-1.500 1z"/></svg><em class="ibl">Settings</em></button>'.replace(/(\d)\.(\d)00/g, '$1.$2'); }
function attPickHTML(){
  if (!attOpen) return '';
  var cur = ATTS.filter(function(a){ return a[0]===ATT; })[0] || ATTS[1];
  return '<div class="attpick"><div class="seg" role="radiogroup" aria-label="Who is on call">' + ATTS.map(function(a){ return '<button type="button" role="radio" aria-checked="'+(a[0]===ATT)+'" data-act="att" data-a="'+a[0]+'">'+esc(a[1])+'</button>'; }).join('') + '</div><span>'+esc(cur[2])+'</span></div>';
}
/* on Free the attending is a locked button that opens the plans. Pages written earlier can still be read */
function attLock(t){ return '<button type="button" class="pagebtn" data-act="upgrade">'+IC.pager+'<span><b>'+t+'</b> Page the attending</span>'+IC.bolt+'</button>'; }
function pageHTML(c, i){
  var st = c.st, th = (st.pages && st.pages[i]) || [], open = st.pageOpen && st.pageOpen[i];
  if (!isPro() && !th.length) return attLock('Still stuck?');
  if (!open) return '<button type="button" class="pagebtn" data-act="pageopen">'+IC.pager+'<span><b>Still stuck?</b> '+(attOut(c) ? 'The attending went home' : 'Page the attending')+'</span></button>';
  var h = '<div class="pagebox"><div class="pagehd">'+IC.pager+'<b>Attending</b>'+attTag(c) + attGear() + '<span class="spacer"></span><button type="button" class="lnk" data-act="pageopen">Hide</button></div>' + attPickHTML();
  th.forEach(function(m){ h += '<div class="pg '+(m.role==='user'?'me':'att')+'">'+(m.role==='user'?'':'<i>Attending</i>')+'<span>'+esc(m.content)+'</span></div>'; });
  h += '<div class="pg att" id="pageLive"'+(c.pageBusy?'':' hidden')+'><i>Attending</i><span>'+esc(c.pageLive||'')+'</span></div>';
  if (c.pageBusy && !c.pageLive) h += waitHTML('Paging');
  h += (!isPro() ? attLock('Still stuck?') : attOut(c) && !c.pageBusy ? attVacHTML() : '<div class="askrow"><textarea id="pageTxt" rows="1" placeholder="What is confusing you on this step?"></textarea><button type="button" class="btn ghost sm" data-act="pagesend"'+(c.pageBusy?' disabled':'')+'>Page</button></div>') + '</div>';
  return h;
}
function narbarHTML(c){
  if (c.note) return '<div class="narbar quiet"><span>'+esc(c.note)+'</span></div>';
  if (!c.pending || c.generating) return '';
  var n = c.pending.length, was = (c.struck||[]).length;
  var msg = n ? 'You have '+n+' choice'+(n===1?'':'s')+' crossed out.' : 'You uncrossed your choices.';
  return '<div class="narbar"><span>'+msg+'</span><button type="button" class="btn ghost sm" data-act="narrow">'+(n ? 'Narrow the steps' : 'Rebuild the steps')+(isPro() ? '' : ' '+IC.bolt)+'</button><button type="button" class="ibs" data-act="narrowx" aria-label="Dismiss"><svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
}
function narrowTo(c, struck){
  c.builds = Math.min(c.builds||0, 4); c.struck = struck; c.pending = null; c.note = ''; c.steps = []; c.meta = null; c.reveal = null; c.st = fresh(); c.error = null; c.saved = false; renderAll(); gen(c);
}
function flashNote(c, t){ c.note = t; renderStage(); setTimeout(function(){ if (c.note === t){ c.note = ''; renderStage(); } }, 2400); }
function recapHTML(c){
  var n = 0, ok = 0, slips = [];
  c.steps.forEach(function(s, i){ var f = c.st.first[i]; if (f===undefined) return; n++; if (f==='good') ok++; else { var k = SKILLS[s.skill] || 'a step'; if (slips.indexOf(k) < 0) slips.push(k); } });
  if (!n) return '';
  return '<p class="recapline"><b>'+ok+' of '+n+'</b> decisions right on the first try.'+(slips.length?' You slipped on '+esc(slips.join(', ').toLowerCase())+'.':'')+'</p>';
}
function revealHTML(c){
  var r = c.reveal, h = '<div class="reveal"><p class="stood">One choice is left standing. You ruled out the rest yourself.</p>';
  if (r.pearl) h += '<div class="pearl"><b>Takeaway</b>'+esc(r.pearl)+'</div>';
  h += recapHTML(c);
  h += '<button type="button" class="lnk sm" data-h="report" data-code="looks_wrong" data-where="explanation" data-msg="' + esc([r.headline, r.pearl, r.trap].filter(Boolean).join(' | ')) + '">This looks wrong</button>';
  return h + '</div>';
}
function chatHTML(c){
  var full = '<p class="muted sm">For the full explanation, read the one in your question bank.</p>';
  if (!isPro() && !c.chat.length) return '<div class="chat">'+attLock('Still have a question?')+full+'</div>';
  var h = '<div class="chat"><div class="pagehd">'+IC.pager+'<b>Attending</b>'+attTag(c) + attGear() + '</div>' + attPickHTML();
  c.chat.forEach(function(m){ h += '<div class="bub '+(m.role==='user'?'me':'ai')+'">'+esc(m.content)+'</div>'; });
  h += '<div class="bub ai" id="chatLive"'+(c.chatBusy?'':' hidden')+'>'+esc(c.chatLive||'')+'</div>';
  h += (!isPro() ? attLock('Still have a question?') : attOut(c) && !c.chatBusy ? attVacHTML() : '<div class="askrow"><textarea id="chatTxt" rows="1" placeholder="Still have a question?" aria-label="Page the attending"></textarea><button type="button" class="btn ghost" data-act="ask"'+(c.chatBusy?' disabled':'')+'>Page</button></div>')
    + full + '</div>';
  return h;
}
/* Out of questions: the senior resident and the attending go home until the allowance comes back. */
function onVacation(){ return guestOut() || (!!SR.user && !!plan.metered && plan.limit > 0 && plan.used >= plan.limit); }
/* a question already started today keeps its attending. The limit is on new questions. */
function attOut(c){ var d = new Date(c && c.ts || 0), n = new Date(); return onVacation() && !(c && c.steps && c.steps.length && d.toDateString() === n.toDateString()); }
function vacMonth(){ return plan.period==='month'; }
function vacCTA(sm){
  var b = 'btn' + (sm ? ' sm' : '');
  if (!SR.user) return '<button type="button" class="'+b+'" data-acct="signup">Get paired with a resident</button>';
  if (plan.name==='pro' || plan.name==='chief') return '';
  return '<button type="button" class="'+b+'" data-act="upgrade">Bring them back</button>';
}
var MOON = '<svg class="moon" viewBox="0 0 24 24" width="30" height="30" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';
/* limits reset at midnight Winnipeg time, and on the first of the next month */
function nextFirst(){ var t = new Date(new Date().toLocaleString('en-US', { timeZone:'America/Winnipeg' })); return new Date(t.getFullYear(), t.getMonth() + 1, 1).toLocaleDateString('en-CA', { month:'long', day:'numeric' }); }
var MIDNIGHT = 'midnight Winnipeg time';
function paywallHTML(){
  try { srPopup(!SR.user ? 'Sign-up wall: 10 free questions used' : (vacMonth() ? 'Monthly limit reached' : 'Daily limit reached')); } catch (z) {}
  if (!SR.user && guestLeft() > 0) return '<div class="paywall vac">'+MOON+'<h2>Too many visitors today</h2><p class="muted">A free account gets its own questions, starting now.</p><div class="row c">'+vacCTA()+'</div></div>';
  if (!SR.user) return '<div class="paywall vac">'+MOON+'<h2>That is your 10 free questions</h2><p class="muted">Make a free account to keep going. Your resident, your exams and your Anki cards stay saved. It takes a few seconds.</p>'
    + '<div class="row c'+(SR.user?'':' eq2')+'">'+(SR.user?vacCTA():'<button type="button" class="btn" data-acct="signin">I have an account, sign in</button>'+vacCTA().replace('class="btn"','class="btn ghost"'))+(SR.user?'<button type="button" class="btn ghost" data-acct="signin">Sign in</button>':'')+'</div></div>';
  var paid = (plan.name==='pro' || plan.name==='chief');
  var head = vacMonth() ? '<h2>Your senior resident is off until '+nextFirst()+'</h2>' : '<h2>Your senior resident went home for the night</h2>';
  var body;
  if (vacMonth()) body = 'Back on the 1st with a fresh month.';
  else body = paid ? 'Back at '+MIDNIGHT+'.' : 'Back at '+MIDNIGHT+'. Resident keeps them on up to '+(CFG.PRO_DAILY||20)+' a day.';
  return '<div class="paywall vac">'+MOON+head+'<p class="muted">'+body+'</p><div class="row c">'+vacCTA()+'<button type="button" class="btn ghost" data-act="retry">Try again</button></div></div>';
}
function attVacHTML(){
  var when = !SR.user ? ' Sign up to page them.' : (vacMonth() ? ' Back on '+nextFirst()+'.' : ' Back at '+MIDNIGHT+'.');
  return '<div class="attvac"><p><b>Gone home.</b>'+when+'</p>'+vacCTA(true)+'</div>';
}
function attTag(c){ return attOut(c) ? '<span class="off">gone home</span>' : '<span>on call</span>'; }
function optKey(o, k){ var m = String(o.t||'').match(/^\s*([A-J])[.)]\s+/); return m ? m[1] : String.fromCharCode(65 + k); }
function optText(o){ return String(o.t||'').replace(/^\s*[A-J][.)]\s+/, ''); }
function cardHTML(c){
  if (c.held && !c.steps.length) return '<div class="held"><button type="button" class="heldgo" data-act="coachheld"><svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg><span>Coach this question</span></button><p class="muted sm">Your senior has read it. One tap and it starts.</p></div>';
  var st=c.st, i=st.i, s=c.steps[i], h='';
  if (!s){
    if (c.error && c.error.full) return '<div class="paywall vac">'+MOON+'<h2>The coach is full '+(c.error.full==='month'?'this month':'for today')+'</h2><p class="muted">Your question is saved here. Try again '+(c.error.full==='month'?'on the 1st':'after '+MIDNIGHT)+'.</p><div class="row c"><button type="button" class="btn ghost" data-act="retry">Try again</button></div></div>';
    if (c.error && c.error.code==='rate_limited') return paywallHTML();
    if (c.error) return fbHtml('bad', esc(errCopy(c.error)), 'Could not continue') + '<div class="row"><button type="button" class="btn" data-act="retry">Try again</button><button type="button" class="btn ghost" data-h="report" data-where="case">Report this</button></div>';
    if (c.stopped) return fbHtml('note','Stopped. Start again when you are ready.','Stopped') + '<div class="row"><button type="button" class="btn" data-act="retry">Try again</button><button type="button" class="btn ghost" data-h="report" data-where="case">Report this</button></div>';
    if (c.queued) return waitHTML('Waiting for the questions before it');
    if (!c.generating) return fbHtml('note','This step is not ready yet.','One moment') + '<div class="row"><button type="button" class="btn" data-act="retry">Rebuild this question</button></div>';
    return (i===0 ? '<div class="skel"><i style="width:38%"></i><i style="width:92%"></i><i style="width:74%"></i><b></b><b></b><b></b></div>' : '')
      + waitHTML(i===0?'Reading the question':'Preparing the next step', true)
      + (i>0?'<div class="row"><button type="button" class="btn ghost" data-act="back">Back</button></div>':'');
  }
  if (s.type==='final') syncFinal(c);
  var elimLike = (s.type==='final'||s.kind2==='elim');
  h += '<div class="step"><span>Step '+(i+1)+' of '+progressTotal(c)+'</span><em>'+esc(SKILLS[s.skill]||'')+'</em></div><h2>'+esc(s.q)+'</h2>';
  var sub = s.sub || '';
  if (s.type==='final' && c.meta && c.meta.optionsFromImage===false) sub = (sub?sub+' ':'') + 'The answer choices were not visible, so these are written for you.';
  if (sub) h += '<p class="sub">'+esc(sub)+'</p>';
  h += '<div class="opts">';
  s.opts.forEach(function(o,k){
    var rk = String(o.t||'').trim().toLowerCase();
    var ruled = elimLike && o.v==='good' && ((st.sel[i]===k) || (st.ruled && st.ruled[rk]));
    var picked = st.sel[i]===k, crossed = !ruled && st.cross && st.cross[i] && st.cross[i][k];   // a picked keep-in-play choice can still be crossed out, it just stays orange
    h += '<button type="button" class="opt'+(picked?' sel r-'+(o.v==='good'?'good':(o.v==='warn'?'warn':'bad')):'')+(ruled&&!picked?' r-good':'')+(crossed?' crossed':'')+(ruled?' ruled':'')+'" data-act="pick" data-k="'+k+'"><kbd>'+optKey(o,k)+'</kbd><span class="t">'+esc(optText(o))+'</span><span class="x" data-act="cross" data-k="'+k+'" role="button" aria-label="Cross out" title="Cross out">abc</span></button>';
  });
  h += '</div>';
  var p = st.sel[i];
  if (p!==undefined){ var o = s.opts[p]; h += fbHtml(o.v==='good'?'good':(o.v==='warn'?'warn':'bad'), esc(o.fb), o.lab); }
  if (st.otherFb[i]) h += fbHtml('note', esc(st.otherFb[i]), 'On your reasoning');
  if (st.helpErr === i + 1 && !c.helpBusy && !st.solved) h += fbHtml('warn', 'Could not write more steps right now. Try again in a moment.', 'Need more help');
  if (c.helpBusy) h += '<div class="skel" style="margin-top:12px"><i style="width:38%"></i><i style="width:92%"></i><i style="width:74%"></i><b></b><b></b></div>' + waitHTML('Writing new steps', true);
  if (!(st.solved && s.type==='final')) h += pageHTML(c, i);
  if (st.solved && s.type==='final'){
    if (c.reveal){ h += revealHTML(c); c.revealShown = true; h += chatHTML(c); h += (typeof snapAnkiHTML === 'function' ? snapAnkiHTML(c) : '') + nudgeHTML(c); }
    else if (c.generating || c.queued) h += waitHTML(c.queued?'Waiting for the questions before it':'Preparing the explanation');
    else h += fbHtml('bad','The explanation did not come through.','Cut off') + '<div class="row"><button type="button" class="btn" data-act="retry">Try again</button><button type="button" class="btn ghost" data-h="report" data-where="case">Report this</button></div>';
  }
  h += '<div class="row foot"><button type="button" class="btn ghost" data-act="back"'+(i===0?' disabled':'')+'>Back</button><span class="spacer"></span>';
  if (s.type==='final'){
    if (!st.solved) h += c.helpBusy ? '' : '<button type="button" class="btn" data-act="morehelp">Need more help'+(isPro()?'':' '+IC.bolt)+'</button>';
    else h += '<button type="button" class="btn ghost" data-act="restart">Redo</button>'+(EMBED?'':'<button type="button" class="btn'+(typeof snapAnkiHTML === 'function' && snapAnkiHTML(c) ? ' ghost' : '')+'" data-go="new">Next question</button>');
  } else {
    var hold = '';
    var anyRuled = s.kind2==='elim' && st.ruled && s.opts.some(function(o){ return o.v==='good' && st.ruled[String(o.t||'').trim().toLowerCase()]; });   // options struck through on this step count as an answer
    var can = st.sel[i]!==undefined || anyRuled || (st.other[i]&&st.other[i].saved) || (s.kind2==='elim' && st.cross && st.cross[i] && Object.keys(st.cross[i]).some(function(x){ return st.cross[i][x]; }));
    if (s.kind2==='elim'){   // eliminating a choice the coach said to keep in play does not move you on
      var cx = (st.cross && st.cross[i]) || {};
      var keptCrossed = s.opts.some(function(o,k){ return o.v!=='good' && cx[k]; });
      var pickedKeep = st.sel[i]!==undefined && s.opts[st.sel[i]] && s.opts[st.sel[i]].v!=='good';
      var goodCrossed = s.opts.some(function(o,k){ return o.v==='good' && cx[k]; });
      if (keptCrossed){ can = false; hold = 'Uncross the orange choice to continue. The stem keeps it in play.'; }
      else if (pickedKeep && !anyRuled && !goodCrossed){ can = false; hold = 'Rule out a choice the stem excludes to continue.'; }
    }
    h += '<button type="button" class="btn" data-act="next"'+(can?'':' disabled')+'>Continue</button>';
    if (hold) h = h.replace('<div class="row foot">', '<p class="hold">'+hold+'</p><div class="row foot">');
  }
  return h + '</div>';
}
function caseHTML(c){
  var head = EMBED ? '' : '<div class="qhead"><span class="spacer"></span><button type="button" class="ibs" data-act="closecase" title="Close this question" aria-label="Close this question"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg></button></div>';
  return head
    + (typeof examBarHTML === 'function' ? examBarHTML(c) : '')
    + narbarHTML(c)
    + stemHTML(c) + '<div class="bar" id="bar" aria-hidden="true">'+barHTML(c)+'</div><main class="card" id="card">'+cardHTML(c)+'</main>' + (c.steps.length && typeof ankiHTML === 'function' ? ankiHTML(c) : '');
}

/* ---------- review ---------- */
var pearlQ = '';
function reviewHTML(){
  var rate = stats.done ? Math.round(100*stats.first/stats.done) : 0;
  var h = isPro() ? focusHTML() : '';
  var keys = Object.keys(SKILLS).filter(function(k){ return stats.skills[k] && stats.skills[k].n; });
  h += '<section class="panel"><h2>Reasoning profile</h2>';
  if (!isPro()) h += '<p class="muted">See your weakest topics, the kind of decision that costs you the most marks, and a night-before review of your mistakes. Part of the Resident and Chief plans.</p><button type="button" class="btn" data-act="upgrade">See plans</button>';
  else if (!keys.length) h += '<p class="muted">Finish a question and this shows which kind of decision costs you the most marks.</p>';
  else {
    keys.sort(function(a,b){ return stats.skills[a].ok/stats.skills[a].n - stats.skills[b].ok/stats.skills[b].n; });
    h += '<p class="muted sm">First-try accuracy by type of decision, weakest first.</p><div class="prof">'+keys.map(function(k){ var b = stats.skills[k], p = Math.round(100*b.ok/b.n);
      return '<div><span>'+esc(SKILLS[k])+'</span><i><u class="'+(p<50?'lo':(p<75?'mid':'hi'))+'" style="width:'+Math.max(4,p)+'%"></u></i><em>'+numHTML('sk-'+k, p)+'%</em><small>'+numHTML('sn-'+k, b.n)+'</small></div>'; }).join('')+'</div>';
  }
  h += '</section>' + progressHTML();
  return h;
}
/* Accuracy over time: first-try accuracy on reasoning steps, by day (or by week once there are more than 21 study days). */
function progressSeries(){
  var days = Object.keys(stats.acc || {}).sort().filter(function(k){ return stats.acc[k].n; });
  if (days.length > 21){
    var wk = {}, order = [];
    days.forEach(function(k){
      var d = new Date(k + 'T12:00:00'); d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
      var w = d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2);
      if (!wk[w]){ wk[w] = { n:0, ok:0, q:0 }; order.push(w); }
      var a = stats.acc[k]; wk[w].n += a.n; wk[w].ok += a.ok; wk[w].q += a.q;
    });
    return { by:'week', pts: order.slice(-16).map(function(w){ return { k:w, n:wk[w].n, ok:wk[w].ok, q:wk[w].q }; }) };
  }
  return { by:'day', pts: days.map(function(k){ var a = stats.acc[k]; return { k:k, n:a.n, ok:a.ok, q:a.q }; }) };
}
function progressHTML(){
  var s = progressSeries(), pts = s.pts;
  var h = '<section class="panel"><h2>Accuracy over time</h2>';
  if (pts.length < 2) return h + '<p class="muted">Your first-try accuracy on each reasoning step, plotted by day. It shows up after questions on two different days.</p></section>';
  var W = 420, H = 200, L = 36, R = 12, T = 12, B = 26, iw = W - L - R, ih = H - T - B;
  var x = function(i){ return L + (pts.length === 1 ? iw/2 : iw * i / (pts.length - 1)); };
  var y = function(p){ return T + ih * (1 - p/100); };
  var maxQ = Math.max.apply(null, pts.map(function(p){ return p.q; })) || 1, bw = Math.max(3, Math.min(18, iw / pts.length * 0.5));
  var pct = pts.map(function(p){ return Math.round(100 * p.ok / p.n); });
  var lab = function(k){ return new Date(k + 'T12:00:00').toLocaleDateString(undefined, { month:'short', day:'numeric' }); };
  var g = '';
  [0, 50, 75, 100].forEach(function(v){ g += '<line x1="'+L+'" x2="'+(W-R)+'" y1="'+y(v)+'" y2="'+y(v)+'" class="pg-grid'+(v===75?' pg-goal':'')+'"/><text x="'+(L-6)+'" y="'+(y(v)+4)+'" class="pg-ax" text-anchor="end">'+v+'%</text>'; });
  pts.forEach(function(p, i){ var bh = ih * 0.35 * p.q / maxQ; g += '<rect x="'+(x(i)-bw/2)+'" y="'+(T+ih-bh)+'" width="'+bw+'" height="'+bh+'" class="pg-bar"><title>'+p.q+' question'+(p.q===1?'':'s')+'</title></rect>'; });
  g += '<polyline class="pg-line" points="'+pct.map(function(v, i){ return x(i)+','+y(v); }).join(' ')+'"/>';
  pct.forEach(function(v, i){ g += '<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3.5" class="pg-dot"><title>'+(s.by==='week'?'Week of ':'')+lab(pts[i].k)+': '+v+'% of '+pts[i].n+' steps</title></circle>'; });
  var step = Math.ceil(pts.length / 4);
  pts.forEach(function(p, i){ if (i % step === 0 || i === pts.length - 1) g += '<text x="'+x(i)+'" y="'+(H-8)+'" class="pg-ax" text-anchor="'+(i===0?'start':(i===pts.length-1?'end':'middle'))+'">'+lab(p.k)+'</text>'; });
  var half = Math.max(1, Math.floor(pts.length / 2)), sum = function(a){ return a.reduce(function(t, p){ return [t[0]+p.ok, t[1]+p.n]; }, [0,0]); };
  var e = sum(pts.slice(0, half)), l = sum(pts.slice(half)), d = Math.round(100*l[0]/l[1]) - Math.round(100*e[0]/e[1]);
  var trend = d > 2 ? 'Up '+d+' points from your first '+(s.by==='week'?'weeks':'days')+' here.' : (d < -2 ? 'Down '+(-d)+' points from your first '+(s.by==='week'?'weeks':'days')+' here. Harder material, or a tired stretch?' : 'Holding steady.');
  return h + '<p class="muted sm">First-try accuracy on reasoning steps, by '+s.by+'. Bars are questions coached. The dashed line is 75%.</p>'
    + '<div class="pg-wrap"><svg class="pg" viewBox="0 0 '+W+' '+H+'" role="img" aria-label="First-try accuracy by '+s.by+', latest '+pct[pct.length-1]+'%">'+g+'</svg></div>'
    + '<p class="sm"><b>Latest: '+numHTML('latest', pct[pct.length-1])+'%.</b> '+trend+'</p></section>';
}
function pearlListHTML(){
  var q = pearlQ.trim().toLowerCase();
  var list = pearls.filter(function(p){ return !q || (p.pearl+' '+p.trap+' '+p.title+' '+p.topic).toLowerCase().indexOf(q)>=0; }).slice(0, 60);
  if (!list.length) return '<p class="muted">Nothing matches.</p>';
  return list.map(function(p){ return '<article><div class="ph">'+(p.topic?'<span>'+esc(p.topic)+'</span>':'')+'<em>'+esc(p.title)+'</em></div><p>'+esc(p.pearl)+'</p>'+(p.trap?'<p class="trap"><b>Trap</b>'+esc(p.trap)+'</p>':'')+'</article>'; }).join('');
}
function pearlsText(){ return pearls.map(function(p){ return (p.topic?'['+p.topic+'] ':'')+p.pearl+(p.trap?'\n  Trap: '+p.trap:''); }).join('\n\n'); }
function pearlsCSV(){
  function q(s){ return '"'+String(s||'').replace(/"/g,'""')+'"'; }
  return pearls.map(function(p){ return [q(p.title+(p.topic?' ('+p.topic+')':'')+': what is the rule?'), q(p.pearl+(p.trap?'<br><br><b>Trap:</b> '+p.trap:'')), q('SeniorResident '+(p.topic||'').replace(/\s+/g,'_'))].join(','); }).join('\n');
}

/* ---------- account and plan ---------- */
/* the address waiting for its emailed code survives a phone that drops the page while the student is in the mail app */
function confirmKept(){ var k = lsGet('sr_confirm', null); return k && k.e && Date.now() - k.at < 36e5 ? k.e : ''; }
function confirmSet(e){ confirmFor = e; if (e) lsSet('sr_confirm', { e:e, at:Date.now() }); else try { localStorage.removeItem('sr_confirm'); } catch(x){} }
var authMode = window.SR_AUTH0 || 'in', resetSent = false, confirmFor = confirmKept(), waitlisted = lsGet('sr_waitlist', false);
function planCardHTML(){
  var h = '<section class="panel plan"><h2>Plan</h2>';
  if (!billingLive() && plan.name==='free'){
    h += '<p>Everything is unlocked on this account for now.</p>'
      + '<p class="muted sm">Resident is '+money(CFG.PRICE_MONTH)+' '+CFG.CURRENCY+' a month with a 7 day free trial.</p>'
      + '<div class="row"><button type="button" class="btn" data-act="upgrade">See plans</button></div>';
  } else if (plan.name==='pro' || plan.name==='chief'){
    var nm = plan.name==='chief' ? (plan.trial ? 'Chief, free trial' : 'Chief') : plan.trial ? 'Resident, free trial' : 'Resident';
    if (plan.beta){ h += '<p>'+tierBadge()+' <b>Every feature is open for now.</b></p>'; return h + '</section>'; }
    h += (BILLING_TEST?'<p class="muted sm">Stripe test mode</p>':'')+'<p>'+tierBadge()+' '+(plan.until?(plan.gift?'Free until ':plan.trial?'Trial ends ':'Paid until ')+esc(new Date(plan.until).toLocaleDateString())+'.':'')+'</p>';
    if (plan.gift) return h + '<p class="muted sm">It ends by itself. There is no card on file and nothing to cancel.</p></section>';   // opened with a code
    h += '<p class="muted sm">Cancel, switch plans, change your card or download receipts. <a href="../refunds.html" target="_blank" rel="noopener">How refunds work</a></p>'
      + '<div class="row"><button type="button" class="btn ghost" data-act="portal">Manage subscription</button></div><p class="er" id="portalerr"></p>';
  } else {
    h += !SR.user ? '<p>'+(guestLeft() ? guestLeft()+' free question'+(guestLeft()===1?'':'s')+' left without an account.' : 'Your free questions are used up. Make a free account to keep going.')+'</p><div class="row"><button type="button" class="btn" data-act="upgrade">See plans</button></div>' : '<p><b>Free.</b> '+Math.max(0,plan.limit-plan.used)+' left '+(vacMonth()?'this month':'today')+'.</p><div class="row"><button type="button" class="btn" data-act="upgrade">See plans</button></div>';
    if (SR.user) h += '<form id="giftform" class="gift"><label for="gfc">Have a code?</label><div class="row"><input class="inp" id="gfc" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" required><button type="submit" class="btn ghost">Apply</button></div><p class="er" id="gfcerr" role="status"></p></form>';
  }
  return h + '</section>';
}
/* a creator's own page: every use of their code and what they earned, straight from Stripe. Nobody else sees it */
var MYCODE = null, MYCODE_FOR = '', PAY_HOW = { paypal:'PayPal', wise:'Wise', interac:'Interac e-Transfer' };
function cash(c, cur){ cur = String(cur || '').toLowerCase(); return (c < 0 ? '-' : '') + ({ cad:'CA$', usd:'US$' }[cur] || cur.toUpperCase() + ' ') + (Math.abs(c) / 100).toFixed(2); }
function loadMyCode(again){
  var id = SR.user && SR.user.id; if (!id || !SR.sb || (MYCODE_FOR === id && !again)) return;
  if (MYCODE_FOR !== id) MYCODE = null;
  MYCODE_FOR = id;
  SR.sb.rpc('sr_my_code').then(function(r){ if (MYCODE_FOR !== id) return; if (r.error){ MYCODE_FOR = ''; return; } MYCODE = r.data; var el = document.getElementById('mycode'); if (el && !(document.getElementById('payto') || {}).value) el.innerHTML = myCodeHTML(); }, function(){ MYCODE_FOR = ''; });
}
function myCodeHTML(){
  var m = MYCODE; if (!m || !m.code || !SR.user || MYCODE_FOR !== SR.user.id) return '';
  var tot = function(k){ return m.totals.length ? m.totals.map(function(t){ return cash(k === 'due' ? t.earned - t.paid : t[k], t.cur); }).join(' + ') : '$0.00'; };
  return '<section class="panel mycode"><h2>Your code: '+esc(m.code)+'</h2><p class="muted">You earn '+m.pct+'% of what each student pays for their first '+m.months+' months. Every use shows up here by itself, from our payment system.</p>'
    + '<dl class="mcs"><div><dt>Times used</dt><dd>'+m.uses+'</dd></div><div><dt>Earned</dt><dd>'+tot('earned')+'</dd></div><div><dt>Still to be paid</dt><dd>'+tot('due')+'</dd></div></dl>'
    + (m.log.length ? '<ul class="mcl">'+m.log.map(function(l){
        var pl = l.plan === 'chief' ? 'Chief' : 'Resident', d = esc(new Date(l.at).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' }));
        return l.kind === 'use' ? '<li><span><b>Someone used your code</b><small>'+d+', started '+pl+'</small></span></li>'
          : '<li><span><b>A student paid '+cash(l.amount, l.cur)+'</b><small>'+d+', '+pl+(l.refunded ? ', '+(l.refunded >= l.amount ? 'refunded' : cash(l.refunded, l.cur)+' refunded') : '')+(l.paid ? ', paid to you' : '')+'</small></span><b class="amt">'+(l.cut > 0 ? '+' : '')+cash(l.cut, l.cur)+'</b></li>';
      }).join('')+'</ul>' : '<p class="muted sm">Nobody has used it yet. We email you the moment someone does.</p>')
    + '<form id="payform" class="gift"><label for="payto">Where should we send your money?</label><div class="row"><select class="inp" id="payhow" aria-label="How to pay you">'+Object.keys(PAY_HOW).map(function(k){ return '<option value="'+k+'"'+(m.how===k?' selected':'')+'>'+PAY_HOW[k]+'</option>'; }).join('')+'</select><input class="inp" id="payto" type="email" autocomplete="email" maxlength="200" placeholder="Email for that account" aria-describedby="paynote" required><button type="submit" class="btn ghost">Save</button></div><p class="er" id="payerr" role="status"></p><p class="muted sm" id="paynote">'+(m.to ? 'Now set to '+esc(PAY_HOW[m.how])+', '+esc(m.to)+'. ' : '')+'We pay on the 1st of every month. Sales from the last 2 days of a month go in the next payment, because students have 48 hours to ask for a refund. Totals under $30 roll over too.</p></form></section>';
}
function accountHTML(){
  var u = SR.user, h = '';
  if (!SR.ready) h += '<section class="panel"><h2>Accounts are not switched on</h2><p class="muted">Everything still works without one.</p></section>';
  else if (u && SR.recovery){
    h += '<section class="panel auth"><h2>Set a new password</h2><p class="muted">Pick a new password for '+esc(u.email||'your account')+'.</p><form id="newpwform"><div class="fld"><label for="npw">New password <small>6 or more characters</small></label><input class="inp" id="npw" type="password" minlength="6" autocomplete="new-password" required></div><button type="submit" class="btn">Save password</button><p class="er" id="npwerr"></p></form></section>';
  }
  else if (u){
    h += '<section class="panel"><h2>Account</h2><div class="acid"><span class="pav">'+userInitials(u)+'</span><div>'+((u.user_metadata||{}).full_name?'<p class="nm"><b>'+esc(u.user_metadata.full_name)+'</b>'+tierBadge(true)+'</p>':'')+'<p>'+esc(u.email||'')+'</p></div></div><div class="row"><button type="button" class="btn ghost" data-act="signout">Sign out</button></div></section>';
  } else {
    if (authMode==='reset') h += '<section class="panel auth"><h2>Reset your password</h2>'+(SR.linkBad?'<p class="er">That link has expired or was already used. Send yourself a new one.</p>':'')+'<p class="muted">Enter your email and we will send you a link to set a new password.</p>'
      + (resetSent ? '<p class="ok">Check your email for the reset link. It can take a minute, and check spam too.</p>' : '<form id="resetform"><div class="fld"><label for="rse">Email</label><input class="inp" id="rse" type="email" autocomplete="email" required></div><button type="submit" class="btn">Send reset link</button><p class="er" id="rserr"></p></form>')
      + '<button type="button" class="lnk" data-act="authin">Back to sign in</button></section>';
    else if (confirmFor) h += '<section class="panel auth"><h2>Check your email</h2><p class="muted">We sent a code to <b>'+esc(confirmFor)+'</b>. Type it here to finish. Check spam too.</p>'
      + '<form id="codeform"><div class="fld"><label for="cfc">Code</label><input class="inp" id="cfc" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></div><p class="er" id="cfcerr" role="status"></p><button type="submit" class="btn wide">Confirm</button></form>'
      + '<button type="button" class="lnk" data-act="recode">Send a new code</button><button type="button" class="lnk" data-act="uncode">Use a different email</button></section>';
    else h += '<section class="panel auth"><h2>'+(authMode==='in'?'Sign in':'Create your account')+'</h2><p class="muted">'+(authMode==='in'?'Your plan, exams and QBank planner follow you to any device.':'Takes a few seconds.')+'</p>'
      + '<div id="gis"></div><div class="or"><span>or</span></div>'
      + '<form id="authform">'+(authMode==='in'?'':'<div class="nm2"><div class="fld"><label for="aunf">First name</label><input class="inp" id="aunf" type="text" autocomplete="given-name" required maxlength="40"></div><div class="fld"><label for="aunl">Last name</label><input class="inp" id="aunl" type="text" autocomplete="family-name" required maxlength="40"></div></div>')+'<div class="fld"><label for="aue">Email</label><input class="inp" id="aue" type="email" autocomplete="email" required></div><div class="fld"><label for="aup">Password'+(authMode==='in'?'':' <small>6 or more characters</small>')+'</label><input class="inp" id="aup" type="password" minlength="6" autocomplete="'+(authMode==='in'?'current-password':'new-password')+'" required></div>'+(authMode==='in'?'':'<label class="agree"><input type="checkbox" id="auok" required><span>I am 18 or older and agree to the <a href="../terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="../privacy.html" target="_blank" rel="noopener">Privacy Policy</a>. I will use My Senior Resident in line with my question bank\'s own terms.</span></label>')+'<p class="er" id="auerr"></p><button class="btn wide" type="submit">'+(authMode==='in'?'Sign in':'Create account')+'</button></form>'
      + '<p class="muted sm consent">By continuing with Google or Apple you agree to the <a href="../terms.html" target="_blank" rel="noopener">Terms of Use</a> and <a href="../privacy.html" target="_blank" rel="noopener">Privacy Policy</a>.</p>'
      + (authMode==='in' ? '<button type="button" class="lnk" data-act="forgot">Forgot password?</button>' : '')
      + '<button type="button" class="lnk" data-act="authsw">'+(authMode==='in'?'New here? Create an account':'Already have an account? Sign in')+'</button></section>';
  }
  h += planCardHTML();
  if (u && !EMBED){ h += '<div id="mycode">'+myCodeHTML()+'</div>'; loadMyCode(); }
  var R = [['US','American'],['CA','Canadian'],['UK','British']];
  if (u) h += '<section class="panel"><h2>Preferences</h2>'
    + (EMBED ? '<div class="pref"><span>Colour</span>'+themesHTML()+'</div>' : '')
    + '<p class="muted sm keysonly">Keys: press an option letter to pick it, Enter continues, Backspace goes back. Shift and the letter, or right-click, crosses it out.</p>'
    + (EMBED ? '' : '<button type="button" class="lnk" data-act="delacct">Delete my account</button>') + '</section>';
  h += '<p class="legal"><a href="../privacy.html" target="_blank" rel="noopener">Privacy</a><a href="../terms.html" target="_blank" rel="noopener">Terms</a><span>Study aid only. Not medical advice. Independent and not affiliated with any question bank, app or exam body. Follow the terms of the services you use.</span></p>';
  return h;
}
var gsiP = null;
function gsi(){ if (!gsiP) gsiP = new Promise(function(res, rej){ if (window.google && google.accounts && google.accounts.id) return res(); var sc = document.createElement('script'); sc.src = 'https://accounts.google.com/gsi/client'; sc.async = true; sc.onload = function(){ res(); }; sc.onerror = rej; document.head.appendChild(sc); setTimeout(rej, 6000); }); return gsiP; }
async function sha256hex(t){ var b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return Array.prototype.map.call(new Uint8Array(b), function(x){ return ('0'+x.toString(16)).slice(-2); }).join(''); }
var ssoApple = null;
async function appleOn(){
  if (ssoApple !== null) return ssoApple;
  try { var r = await fetch(CFG.SUPABASE_URL + '/auth/v1/settings', { headers:{ apikey:CFG.SUPABASE_ANON_KEY } }), j = await r.json(); ssoApple = !!(j && j.external && j.external.apple); lsSet('sr_apple', ssoApple); } catch(e){ ssoApple = false; }
  return ssoApple;
}
var SSO_G = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.2c0-.8-.1-1.5-.2-2.2H12v4.2h5.900a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.900 3.2-4.800 3.2-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.300 1.1-3.700 1.1-2.9 0-5.3-1.900-6.2-4.500H2.1v2.800A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.800 14.200a6.600 6.600 0 0 1 0-4.400V7H2.100a11 11 0 0 0 0 10z"/><path fill="#EA4335" d="M12 5.300c1.600 0 3.100.6 4.200 1.700l3.200-3.200A11 11 0 0 0 2.100 7l3.700 2.800C6.700 7.200 9.100 5.300 12 5.300z"/></svg>', SSO_A = '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M16.4 12.700c0-2.300 1.900-3.400 2-3.500-1.100-1.600-2.800-1.800-3.400-1.800-1.400-.1-2.800.9-3.500.9-.7 0-1.800-.8-3-.8-1.500 0-3 .9-3.800 2.300-1.600 2.800-.4 7 1.200 9.300.8 1.100 1.700 2.400 2.900 2.300 1.200 0 1.600-.7 3-.7s1.800.7 3 .7c1.200 0 2-1.100 2.800-2.200.9-1.300 1.200-2.500 1.300-2.600-.1 0-2.500-1-2.500-3.900zM14.100 5.900c.6-.8 1.100-1.900.9-2.900-.9 0-2 .6-2.700 1.400-.6.7-1.100 1.800-1 2.800 1 .1 2.100-.5 2.800-1.300z"/></svg>';
async function mountGoogle(){
  var box = document.getElementById('gis'); if (!box) return;
  var inExt = EMBED && window.parent !== window && !PORTAL;
  var h = INAPP ? '<p class="muted sm">To use Google, open this page in your own browser first. Tap the menu at the top, then Open in browser. Or use your email below.</p>' : CFG.GOOGLE_CLIENT_ID ? '<div class="sso-g"><button type="button" class="sso" data-act="' + (inExt ? 'goext' : 'goauth') + '">' + SSO_G + '<span>Continue with Google</span></button>' + (inExt ? '' : '<div class="sso-over" id="gisOver"></div>') + '</div>' : '';
  var showApple = (!inExt || window.EXT_APPLE) && CFG.APPLE_SIGNIN === true && lsGet('sr_apple', true) !== false;   // APPLE_SIGNIN in config.js: turn on only once Apple sign-in is fully set up in Supabase   // shown at once with Google, then hidden only if the server says Apple is off
  h += '<button type="button" class="sso apple" data-act="' + (inExt ? 'appleext' : 'appleauth') + '" id="ssoApple"' + (showApple ? '' : ' hidden') + '>' + SSO_A + '<span>Continue with Apple</span></button>';
  box.innerHTML = h;
  if (!inExt && CFG.APPLE_SIGNIN === true) appleOn().then(function(on){ var b = document.getElementById('ssoApple'); if (b) b.hidden = !on; });
  if (inExt || INAPP || !CFG.GOOGLE_CLIENT_ID) return;   // inside the extension, Google's own button cannot run, so the extension opens the Google window itself
  try {
    await gsi();
    var raw = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function(x){ return ('0'+x.toString(16)).slice(-2); }).join('');
    var hashed = await sha256hex(raw);
    google.accounts.id.initialize({ client_id:CFG.GOOGLE_CLIENT_ID, nonce:hashed, use_fedcm_for_button:true, callback: async function(resp){
      var r = await SR.sb.auth.signInWithIdToken({ provider:'google', token:resp.credential, nonce:raw });
      authFail('signin', 'Google sign-in', r); var er = document.getElementById('auerr'); if (r.error && er) er.textContent = 'Google sign in did not go through. Try again or use email.';
    }});
    /* Google's own button sits invisibly over ours, so the click goes to Google and the look stays ours */
    var over = document.getElementById('gisOver'); if (!over) return;
    google.accounts.id.renderButton(over, { theme:'outline', size:'large', text:'continue_with', shape:'rectangular', width: Math.max(200, Math.min(400, over.clientWidth || 300)), logo_alignment:'center' });
  } catch(e){}
}
var wantP = '';
function pricingHTML(want){
  wantP = want || '';
  var perks = [(CFG.PRO_MONTHLY||400)+' questions a month, up to '+(CFG.PRO_DAILY||20)+' a day','Page the attending','Stats on your weak topics','One tap cloze Anki cards, with question IDs','One Exam Builder exam to try'];
  var ch = want === 'chief', price = ch ? (CFG.PRICE_FELLOW||30) : CFG.PRICE_MONTH;
  if (ch) perks = ['Everything in Resident',(CFG.CHIEF_MONTHLY||550)+' questions a month, up to '+(CFG.CHIEF_DAILY||40)+' a day','Exam Builder for your PDFs','Image occlusion Anki cards','Video to slides, any length'];
  if (billingLive() && isPro() && !plan.beta) return '<div class="sheet upg" role="dialog" aria-label="Plans"><button type="button" class="close" data-act="closemodal" aria-label="Close">×</button>'   // already a member: a switch, never a new trial
    + '<div class="ph2">'+IC.logo+'<h2>'+(isChief() ? 'You are on Chief' : 'Switch to Chief')+'</h2></div><ul class="perks">'+['Everything in Resident',(CFG.CHIEF_MONTHLY||550)+' questions a month, up to '+(CFG.CHIEF_DAILY||40)+' a day','Exam Builder for your PDFs','Image occlusion Anki cards','Video to slides, any length'].map(function(p){ return '<li>'+IC.check+esc(p)+'</li>'; }).join('')+'</ul>'
    + '<div class="prices one"><div class="price"><b>'+money(CFG.PRICE_FELLOW||30)+'</b><span>a month</span><em>Cancel anytime</em></div></div>'
    + '<button type="button" class="btn wide" data-act="buy" data-p="chief">'+(isChief() ? 'Manage subscription' : 'Switch to Chief')+'</button>'
    + '<p class="muted sm c" id="buymsg">'+(isChief() ? '' : 'You see what you pay before you confirm. ')+'Prices in '+esc(CFG.CURRENCY)+'.</p></div>';
  return '<div class="sheet upg" role="dialog" aria-label="Plans"><button type="button" class="close" data-act="closemodal" aria-label="Close">×</button>'
    + '<div class="ph2">'+IC.logo+'<h2>My Senior Resident: '+(ch?'Chief':'Resident')+' plan</h2></div><ul class="perks">'+perks.map(function(p){ return '<li>'+IC.check+esc(p)+'</li>'; }).join('')+'</ul>'
    + '<div class="prices one"><div class="price"><b>'+money(price)+'</b><span>a month</span><em>Cancel anytime</em></div></div>'
    + (ch && !plan.had ? '<p class="muted sm c">A Chief trial turns the first '+(CFG.TRIAL_EXAM_QS||10)+' questions of a PDF into an exam.</p>' : '')
    + '<button type="button" class="btn wide" data-act="buy" data-p="'+(ch?'chief':'month')+'">'+(plan.had ? 'Start '+(ch?'Chief':'Resident') : 'Start 7 day free trial')+'</button>'   // one plan, one button, and the other plan is a quiet link
    + (ch || CFG.STRIPE_LINK_CHIEF ? '<button type="button" class="lnk upg-alt" data-p="'+(ch?'':'chief')+'">'+(ch ? 'See Resident, '+money(CFG.PRICE_MONTH) : 'See Chief, '+money(CFG.PRICE_FELLOW||30))+' a month</button>' : '')
    + '<p class="muted sm c" id="buymsg">'+esc(plan.had ? HAD_NOTE : trialNote())+' Prices in '+esc(CFG.CURRENCY)+'.'+'</p></div>';
}
/* phones: Continue stays at the bottom of the screen while a step runs past it, and the help bubble steps aside meanwhile */
function footStuck(){
  var f = !EMBED && matchMedia('(max-width:560px)').matches && stage.querySelector('.card>.row.foot:has([data-act="next"])');
  document.body.classList.toggle('footstuck', !!f && f.parentNode.getBoundingClientRect().bottom > innerHeight + 1 && f.getBoundingClientRect().bottom >= innerHeight - 1);
}
addEventListener('scroll', footStuck, { passive:true }); addEventListener('resize', footStuck);
new MutationObserver(footStuck).observe(stage, { childList:true, subtree:true });
/* signing out clears this browser, so everything goes to the account first. Cards waiting for Anki are only here */
function signOutAsk(){
  var nq = ANKI.queue.length, told = !SR.user || wkOk() || !(stats.done || pearls.length || (window.vids && vids.length));
  if (told && !nq){ signOutGo(); return; }
  openModal('<div class="sheet" role="dialog" aria-modal="true" aria-label="Sign out"><h2>Sign out?</h2>' + (nq ? '<p><b>' + nq + ' Anki card' + (nq === 1 ? ' is' : 's are') + ' still waiting to be exported.</b> Signing out erases ' + (nq === 1 ? 'it' : 'them') + '.</p>' : '') + (told ? '' : '<p>Your statistics, takeaways and video slides will be saved to your account first, so they are here when you sign back in. <a href="../privacy.html" target="_blank" rel="noopener">Privacy</a></p>') + '<div class="row"><button type="button" class="btn" data-act="closemodal">Stay signed in</button><button type="button" class="btn ghost" data-act="signoutgo">' + (nq ? 'Sign out and erase' : 'Save and sign out') + '</button></div></div>');
}
async function signOutGo(){
  wkAgree();   // told on the sheet, or before
  openModal('<div class="sheet" role="dialog" aria-modal="true" aria-label="Signing out">' + waitHTML('Saving your work') + '</div>');
  if (await SR.saved()){ closeModal(); SR.signOut(); return; }
  openModal('<div class="sheet" role="dialog" aria-modal="true" aria-label="Not saved"><h2>Your latest work is not saved yet</h2><p>Your account could not be reached. Check your connection and try again. Signing out now erases what has not been saved.</p><div class="row"><button type="button" class="btn" data-act="signoutgo">Try again</button><button type="button" class="btn ghost" data-act="signoutany">Sign out anyway</button><button type="button" class="btn ghost" data-act="closemodal">Stay signed in</button></div></div>');
}
/* a key pressed on a button, a link or a list belongs to that control. except: the choice already picked, where Enter goes on. */
function keyOnControl(ev, except){
  var b = (ev.key === 'Enter' || ev.key === ' ') && ev.target && ev.target.closest && ev.target.closest('button,a,summary,select,label,[role="button"]');
  return !!b && !(except && b.matches(except));
}
/* drawing a screen again keeps the keyboard where it was, or puts it on the first choice of the new one */
function keepFocus(draw){
  var a = document.activeElement, on = a && a.matches && stage.contains(a) && a.matches('button:focus-visible') ? a : null;
  var id = on && ['act', 'ex', 'k', 'i', 'id', 'm', 'a', 'spd', 'sps', 'sp'].filter(function(k){ return on.dataset[k] != null; }).map(function(k){ return '[data-' + k + '="' + CSS.escape(on.dataset[k]) + '"]'; }).join('');
  /* words being typed stay, with the cursor where it was */
  var tx = a && a.id && stage.contains(a) && /^(TEXTAREA|INPUT)$/.test(a.tagName) && !/^(checkbox|radio|file)$/.test(a.type) ? { id:a.id, v:a.value, s:a.selectionStart, e:a.selectionEnd } : null;
  draw();
  if (tx){ var nt = document.getElementById(tx.id); if (nt && nt !== document.activeElement && stage.contains(nt) && !nt.disabled){ if (!nt.value) nt.value = tx.v; nt.focus({ preventScroll:true }); try { nt.setSelectionRange(tx.s, tx.e); } catch(z){} } return; }
  if (!id || stage.contains(document.activeElement)) return;
  var t = stage.querySelector('button' + id + ':not([disabled])') || stage.querySelector('button.opt, button[data-ex="pick"], [data-ex="pick"]');
  if (t && t.focus) t.focus({ preventScroll:true, focusVisible:true });
}
function delAcctHTML(){
  return '<div class="sheet" role="dialog" aria-modal="true" aria-label="Delete account"><h2>Delete your account?</h2><p>This erases your account, exams, QBank planner, statistics, takeaways and video slides for good, and cancels any subscription right away. It cannot be undone.</p><div class="fld"><label for="delok">Type DELETE to confirm</label><input class="inp" id="delok" autocomplete="off" autocapitalize="characters"></div><p class="er" id="delerr" role="alert"></p><div class="row"><button type="button" class="btn ghost" data-act="closemodal">Keep my account</button><button type="button" class="btn danger" data-act="delacctgo">Delete my account</button></div></div>';
}
async function delAcct(btn){
  var er = document.getElementById('delerr'); if (String(document.getElementById('delok').value).trim().toUpperCase() !== 'DELETE'){ er.textContent = 'Type DELETE first.'; return; }
  btn.disabled = true; er.textContent = '';
  try {
    var r = await fetch(CFG.SUPABASE_URL + '/functions/v1/sr-delete-account', { method:'POST', headers:{ 'apikey':CFG.SUPABASE_ANON_KEY, 'Authorization':'Bearer ' + await SR.token() } });
    if (!r.ok) throw r.status;
    closeModal(); SR.signOut();
  } catch(e){ btn.disabled = false; er.textContent = 'Your account was not deleted. Try again in a minute, or email hello@myseniorresident.com.'; }
}
/* statistics from another open tab */
window.addEventListener('storage', function(e){ if (e.key === 'sr_stats_v1') stats = lsGet('sr_stats_v1', stats); else if (e.key === 'sr_hist_v1') hist = lsGet('sr_hist_v1', hist); else if (e.key === 'sr_pearls_v1') pearls = lsGet('sr_pearls_v1', pearls); });
/* a window takes the keyboard while it is open and gives it back when it closes */
var modalFrom = null, FOCUSABLE = 'button:not([disabled]),a[href],input:not([disabled]):not([type=hidden]),textarea,select,[tabindex="0"]';
function openModal(html){ if (modalEl.hidden) modalFrom = document.activeElement; modalEl.innerHTML = html; modalEl.hidden = false; var s = modalEl.firstElementChild; if (s && !modalEl.contains(document.activeElement)){ s.tabIndex = -1; s.style.outline = 'none'; s.focus({ preventScroll:true }); } }
function closeModal(){ var had = !modalEl.hidden && (modalEl.contains(document.activeElement) || document.activeElement === document.body); modalEl.hidden = true; modalEl.innerHTML = ''; if (had && modalFrom && document.contains(modalFrom)) modalFrom.focus({ preventScroll:true }); modalFrom = null; }
document.addEventListener('keydown', function(e){
  if (e.key !== 'Tab' || modalEl.hidden || modalEl.querySelector('.sheet.help')) return;   // Help sits beside the page, not over it
  var f = [].filter.call(modalEl.querySelectorAll(FOCUSABLE), function(x){ return x.offsetParent; }); if (!f.length) return;
  var at = f.indexOf(document.activeElement); if (at < 0 || (e.shiftKey ? at === 0 : at === f.length - 1)){ e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
});
async function joinWaitlist(period){
  waitlisted = true; lsSet('sr_waitlist', true);
  if (SR.user && SR.sb){ try { await SR.sb.from('sr_waitlist').insert({ email:SR.user.email, period:period||'' }); } catch(e){} }
}
async function openPortal(btn){
  var er = document.getElementById('portalerr'), tok = await SR.token();
  if (!tok){ view = 'account'; renderAll(); return; }
  var w = window.open('', '_blank'); if (btn){ btn.disabled = true; btn.textContent = 'Opening'; }
  try {
    var r = await fetch(CFG.SUPABASE_URL + '/functions/v1/sr-portal', { method:'POST', headers:{ 'apikey':CFG.SUPABASE_ANON_KEY, 'Authorization':'Bearer '+tok } });
    var j = await r.json();
    if (!j.url){ if (r.status >= 500) srFail('payment', 'The Manage subscription page did not open: ' + (j.error || r.status)); throw j.error || 'x'; }
    if (w) w.location = j.url; else location.href = j.url;
  } catch(e){
    if (w) w.close();
    if (er) er.textContent = e === 'nosub' ? 'No subscription found on this account. If you paid with another email, sign in with that one.' : 'Could not open billing right now. Try again in a minute.';
  }
  if (btn){ btn.disabled = false; btn.textContent = 'Manage subscription'; }
}
document.addEventListener('sr-currency', function(){ if (modalEl.querySelector('.upg')) openModal(pricingHTML(wantP)); });   // the popup was already open when the country came back
async function buy(period){
  var us = CFG.CURRENCY === 'USD' && CFG.STRIPE_LINK_USD, ch = period === 'chief', msg = document.getElementById('buymsg');
  var link = us ? (ch ? CFG.STRIPE_LINK_CHIEF_USD : CFG.STRIPE_LINK_USD) : ch ? (CFG.STRIPE_LINK_CHIEF || CFG.STRIPE_LINK) : CFG.STRIPE_LINK;   // the checkout always matches the currency on screen
  if (!link){ if (msg) msg.textContent = 'Checkout is not available right now. Try again soon.'; return; }
  if (!SR.user){ lsSet('sr_want', { p:period, at:Date.now() }); closeModal(); authMode = 'up'; view = 'account'; renderAll(); return; }   // the plan they picked is waiting once the account is made
  if (billingLive() && isPro()){ closeModal(); view = 'account'; renderAll(); openPortal(document.querySelector('[data-act="portal"]')); return; }   // already paying: switch plans in Stripe, never a second subscription
  if (!billingLive()){ joinWaitlist(period); if (msg) msg.textContent = 'Paid plans open in the next few days. Your spot is saved and we will email you when your free trial is ready.'; return; }
  var to = link + (link.indexOf('?')<0?'?':'&') + 'client_reference_id=' + encodeURIComponent(SR.user.id) + '&prefilled_email=' + encodeURIComponent(SR.user.email||'');
  if (INAPP){ location.href = to; return; }
  window.open(to, '_blank', 'noopener');
  if (msg) msg.textContent = 'Checkout opened in a new tab. Come back here when you are done.';
}

/* ---------- render ---------- */
function progress(c){
  renderTabs();
  if (cases[cur]!==c) return;
  if (view==='exam' && window.EX && EX.drawer===c.id){ renderStage(); return; }
  if (view!=='coach') return;
  if (!c.steps[c.st.i] || (c.reveal && c.st.solved && !c.revealShown)) renderStage(); else renderBar(c);
}
function renderStage(){ keepFocus(drawStage); }
function drawStage(){
  renderTabs();
  if (!EMBED) srHist();
  var hm = typeof showHome === 'function' && showHome(); document.body.classList.toggle('home', !!hm);
  if (hm){ stage.innerHTML = homeHTML(); return; }
  if (view==='schedule' && !EMBED){ stage.innerHTML = scheduleHTML(); return; }
  if (view==='video' && !EMBED){ vdStage(); return; }
  if (view==='review'){ stage.innerHTML = reviewHTML(); return; }
  if (view==='exam'){
    var orp = document.querySelector('.nb-rp'), ry = orp ? orp.scrollTop : 0, nk = window.EX && EX.drawer && typeof nbKeep === 'function' ? nbKeep() : null;
    stage.innerHTML = typeof examHTML === 'function' ? examHTML() : ''; if (typeof nbStrip === 'function') nbStrip();
    if (nk && typeof nbRestore === 'function') nbRestore(nk);
    var nrp = document.querySelector('.nb-rp'); if (nrp && ry) nrp.scrollTop = ry;
    if (window.EX && EX.dscroll){ var dc = cases[cur]; if (!dc || dc.steps.length || dc.error) EX.dscroll = 0;   /* still being written: too short to reach the top, so look again on the next draw */
      var dp = document.getElementById('exdpane'); if (dp) dp.scrollIntoView({ block:'start' }); }
    return;
  }
  if (view==='account'){ stage.innerHTML = accountHTML(); mountGoogle(); return; }
  if (cur===-1 || !cases[cur]){ cur = -1; stage.innerHTML = uploadHTML(); return; }
  var c = cases[cur]; c.revealShown = false;
  /* a question that has nothing yet and is not being built gets built, quietly, instead of showing an error */
  if (!c.held && !c.steps.length && !c.generating && !c.queued && !c.error && !c.stopped && (c.auto||0) < 2 && (c.text || c.files.length)){ c.auto = (c.auto||0) + 1; gen(c); return; }
  var keep = document.getElementById('chatTxt'), val = keep ? keep.value : '';
  /* hold the page where it is: re-rendering swaps the images, and for a moment the page is too short to keep its scroll */
  var y = window.scrollY, hgt = stage.offsetHeight; stage.style.minHeight = hgt + 'px';
  if (stage._case === c && stage.firstChild) morph(stage, caseHTML(c)); else { stage.innerHTML = caseHTML(c); stage._case = c; }
  if (val){ var t = document.getElementById('chatTxt'); if (t) t.value = val; }
  if (y) window.scrollTo(0, y);
  var imgs = Array.prototype.slice.call(stage.querySelectorAll('img')).filter(function(im){ return !im.complete; });
  var release = function(){ stage.style.minHeight = ''; };
  if (!imgs.length) requestAnimationFrame(function(){ requestAnimationFrame(release); });
  else Promise.all(imgs.map(function(im){ return new Promise(function(r){ im.addEventListener('load', r, { once:true }); im.addEventListener('error', r, { once:true }); }); })).then(release);
}
/* update the page in place: only the parts that changed are replaced, so banners, images and animations do not flash */
function morph(root, html){
  var t = document.createElement('div'); t.innerHTML = html; sync(root, t);
  function sync(a, b){
    var ac = a.childNodes, bc = b.childNodes, i;
    for (i = 0; i < bc.length; i++){
      var x = ac[i], y = bc[i];
      if (!x){ a.appendChild(y.cloneNode(true)); continue; }
      if (x.isEqualNode(y)) continue;
      if (x.nodeType !== y.nodeType || x.nodeName !== y.nodeName || (x.nodeType === 1 && x.id !== y.id)){ a.replaceChild(y.cloneNode(true), x); continue; }
      if (x.nodeType !== 1){ if (x.nodeValue !== y.nodeValue) x.nodeValue = y.nodeValue; continue; }
      var j, at = x.attributes, bt = y.attributes;
      for (j = at.length - 1; j >= 0; j--) if (!y.hasAttribute(at[j].name)) x.removeAttribute(at[j].name);
      for (j = 0; j < bt.length; j++) if (x.getAttribute(bt[j].name) !== bt[j].value) x.setAttribute(bt[j].name, bt[j].value);
      sync(x, y);
    }
    while (ac.length > bc.length) a.removeChild(a.lastChild);
  }
}
var SITE_URL = { home:'../', how:'../#features', pricing:'../pricing.html', support:'../support.html' };
function renderAll(){ renderTop(); renderStage(); }
function go(v){
  if (!EMBED && SITE_URL[v] !== undefined){ location.href = SITE_URL[v]; return; }
  if (v==='new'){ view = 'coach'; cur = -1; }
  else if (v==='plan'){ if (billingLive() && !isPro()){ openModal(pricingHTML()); return; } view = 'account'; }
  else view = v;
  renderAll(); window.scrollTo({ top:0 });
}

/* ---------- input ---------- */
function addFiles(list){
  var got = Array.prototype.slice.call(list||[]); upMsg = '';
  if (got.length && !got.some(function(f){ return /^image\//.test(f.type); })){ upMsg = got.some(function(f){ return /\.pdf$/i.test(f.name); }) ? 'pdf' : 'type'; view = 'coach'; cur = -1; renderAll(); return; }
  var arr = Array.prototype.slice.call(list||[]).filter(function(f){ return /^image\//.test(f.type); });
  if (!arr.length) return;
  if (up.files.length + arr.length > MAXIMG) upMsg = 'many';
  arr.forEach(function(f){ if (up.files.length<MAXIMG) up.files.push({ blob:f, url:URL.createObjectURL(f) }); });
  view = 'coach'; cur = -1; renderAll();
}
document.addEventListener('paste', function(e){ if (typeof ioWants === 'function' && ioWants()) return; var items = e.clipboardData && e.clipboardData.files; if (items && items.length){ addFiles(items); return; }
  /* copied question text works from the keyboard too, with no box for it on the page */
  if (EMBED || view !== 'coach' || !document.getElementById('drop') || (e.target.closest && e.target.closest('input,textarea,[contenteditable]'))) return;
  var t = ((e.clipboardData && e.clipboardData.getData('text/plain')) || '').trim(); if (!t) return;
  e.preventDefault(); up.text = up.text.trim() ? up.text.trim() + '\n\n' + t : t; lsSet('sr_qdraft', { t:up.text, at:Date.now() }); renderStage(); });
stage.addEventListener('change', function(e){
  if (e.target.id==='file') addFiles(e.target.files);
  if (e.target.dataset && e.target.dataset.mode){ up.mode = e.target.dataset.mode; upMsg = ''; renderStage(); }
});
stage.addEventListener('input', function(e){
  var c = cases[cur];
  if (e.target.id==='groups') up.groups = e.target.value;
  if (e.target.id==='qtext'){ up.text = e.target.value; if (up.text.trim()) lsSet('sr_qdraft', { t:up.text, at:Date.now() }); else try { localStorage.removeItem('sr_qdraft'); } catch(x){} var b=stage.querySelector('[data-act="start"]'); if (b) b.disabled = !(up.files.length||up.text.trim()); }
  if (e.target.id==='otherTxt' && c) c.st.other[c.st.i] = { text:e.target.value, saved:false };
  if (e.target.id==='pearlQ'){ pearlQ = e.target.value; var l = document.getElementById('pearlList'); if (l) l.innerHTML = pearlListHTML(); }
  if (e.target.id==='chatTxt' || e.target.id==='pageTxt'){ e.target.style.height = 'auto'; e.target.style.height = Math.min(140, e.target.scrollHeight) + 'px'; }
});
['dragover','dragenter'].forEach(function(n){ stage.addEventListener(n, function(e){ var d=e.target.closest('#drop'); if(d){ e.preventDefault(); d.classList.add('over'); } }); });
['dragleave','drop'].forEach(function(n){ stage.addEventListener(n, function(e){ var d=e.target.closest('#drop'); if(d) d.classList.remove('over'); }); });
stage.addEventListener('drop', function(e){ if (e.target.closest('#drop')){ e.preventDefault(); addFiles(e.dataTransfer.files); } });
tabsEl.addEventListener('click', function(e){ var b = e.target.closest('[data-case]'); if(!b) return; cur = +b.dataset.case; renderStage(); window.scrollTo({top:0}); persist(); });
var zoomEl = document.getElementById('zoom');
zoomEl.addEventListener('click', function(){ zoomEl.hidden = true; });
modalEl.addEventListener('click', function(e){
  if (e.target===modalEl || e.target.closest('[data-act="closemodal"]')){ closeModal(); return; }
  var b = e.target.closest('[data-act="buy"]'); if (b) buy(b.dataset.p);
  var o = e.target.closest('.upg-alt'); if (o){ modalEl.firstElementChild.focus({ preventScroll:true }); openModal(pricingHTML(o.dataset.p)); return; }   // the other plan, in the same popup
  if (e.target.closest('[data-act="signoutgo"]')) signOutGo();
  if (e.target.closest('[data-act="signoutany"]')){ closeModal(); SR.signOut(); }
  var dg = e.target.closest('[data-act="delacctgo"]'); if (dg) delAcct(dg);
});
document.addEventListener('click', function(e){
  var g = e.target.closest('[data-go]'); if (!g) return;
  e.preventDefault(); go(g.dataset.go);
});
/* ---------- forms: take the input however it is typed, and say what is wrong beside the field as it happens ---------- */
var EMAIL_FIX = { 'gmial.com':'gmail.com', 'gmai.com':'gmail.com', 'gmal.com':'gmail.com', 'gnail.com':'gmail.com', 'gmail.con':'gmail.com', 'gmail.co':'gmail.com', 'gmail.cmo':'gmail.com', 'gmail.om':'gmail.com',
  'hotmial.com':'hotmail.com', 'hotmai.com':'hotmail.com', 'hotmail.con':'hotmail.com', 'outlok.com':'outlook.com', 'outloo.com':'outlook.com', 'outlook.con':'outlook.com',
  'yaho.com':'yahoo.com', 'yahooo.com':'yahoo.com', 'yahoo.con':'yahoo.com', 'icloud.con':'icloud.com', 'iclod.com':'icloud.com', 'icoud.com':'icloud.com' };
function fixEmail(v){ v = String(v || '').replace(/\s+/g, '').replace(/^mailto:/i, '').replace(/[<>"']/g, ''); var at = v.lastIndexOf('@'); if (at < 0) return v; return v.slice(0, at + 1) + v.slice(at + 1).toLowerCase().replace(/,/g, '.').replace(/\.+$/, ''); }
function emailOK(v){ return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(v); }
function emailWhy(v){ if (!v) return 'Enter your email.'; if (v.indexOf('@') < 0) return 'That is missing the @.'; var d = v.split('@').pop(); if (!d) return 'Add the part after the @.'; if (d.indexOf('.') < 0) return 'That is missing a dot, like ' + d + '.com.'; return 'Check the email for a typo.'; }
function emailGuess(v){ var at = v.lastIndexOf('@'); if (at < 0) return ''; var d = v.slice(at + 1).toLowerCase(); return EMAIL_FIX[d] ? v.slice(0, at + 1) + EMAIL_FIX[d] : ''; }
function fieldMsg(id, msg, fix){
  var inp = document.getElementById(id); if (!inp) return;
  var m = document.getElementById(id + 'M'); if (!m){ m = document.createElement('p'); m.id = id + 'M'; m.className = 'fmsg'; m.setAttribute('role', 'status'); inp.insertAdjacentElement('afterend', m); inp.setAttribute('aria-describedby', m.id); }
  m.textContent = msg || ''; m.className = 'fmsg' + (msg ? '' : ' none') + (fix ? ' hint' : '');
  if (msg && !fix) inp.setAttribute('aria-invalid', 'true'); else inp.removeAttribute('aria-invalid');
  if (fix){ var b = document.createElement('button'); b.type = 'button'; b.className = 'lnk'; b.textContent = 'Use ' + fix; b.addEventListener('click', function(){ inp.value = fix; fieldMsg(id, ''); inp.focus(); }); m.appendChild(document.createTextNode(' ')); m.appendChild(b); }
}
function checkEmailField(inp){ var v = fixEmail(inp.value); if (v !== inp.value) inp.value = v; if (!v){ fieldMsg(inp.id, ''); return; } if (!emailOK(v)){ fieldMsg(inp.id, emailWhy(v)); return; } var g = emailGuess(v); fieldMsg(inp.id, g ? 'Did you mean ' + g + '?' : '', g); }
document.addEventListener('focusout', function(e){
  var t = e.target; if (!t || !t.id) return;
  if (t.id === 'aue' || t.id === 'rse') checkEmailField(t);
  else if (t.id === 'aunf' || t.id === 'aunl') t.value = t.value.replace(/\s+/g, ' ').trim();
});
document.addEventListener('input', function(e){
  var t = e.target; if (!t || !t.id) return;
  if ((t.id === 'aue' || t.id === 'rse') && t.getAttribute('aria-invalid')){ if (emailOK(fixEmail(t.value))) fieldMsg(t.id, ''); }
  else if ((t.id === 'aup' && authMode !== 'in') || t.id === 'npw'){ var n = t.value.length; fieldMsg(t.id, n && n < 6 ? (6 - n) + ' more character' + (6 - n === 1 ? '' : 's') + ' needed.' : ''); }
});
stage.addEventListener('submit', async function(e){
  if (e.target.id==='resetform'){
    e.preventDefault();
    var re = fixEmail(document.getElementById('rse').value), rer = document.getElementById('rserr'), rb = e.target.querySelector('button');
    document.getElementById('rse').value = re;
    if (!emailOK(re)){ rer.textContent = emailWhy(re); return; }
    var rl0 = rb.textContent; rb.disabled = true; rb.textContent = 'Sending the link'; rer.textContent = '';
    var rr = await SR.resetPw(re); authFail('code', 'Sending a password reset email', rr, re);
    rb.disabled = false; rb.textContent = rl0;
    if (rr.error && !/rate|seconds/i.test(rr.error.message)){ rer.textContent = rr.error.message; return; }
    if (rr.error){ rer.textContent = 'Please wait a minute before asking for another link.'; return; }
    resetSent = true; renderStage(); return;
  }
  if (e.target.id==='codeform'){
    e.preventDefault();
    var cc = document.getElementById('cfc').value.replace(/\D/g, ''), cer = document.getElementById('cfcerr'), cb = e.target.querySelector('button');
    if (cc.length < 6){ cer.className = 'er'; cer.textContent = 'The code in the email is longer than that.'; return; }
    cb.disabled = true; cb.textContent = 'Confirming'; cer.className = 'er'; cer.textContent = '';
    var cr; try { cr = await SR.confirmCode(confirmFor, cc); } catch(x){ cr = { error:{ message:String(x && x.message || x) } }; }
    authFail('code', 'Checking a sign-up code', cr, confirmFor);
    if (!cr.error){ confirmSet(''); renderAll(); return; }
    cb.disabled = false; cb.textContent = 'Confirm';
    cer.textContent = /fetch|network|load failed/i.test(cr.error.message) ? 'No connection to the server. Check your internet and try again.' : 'That code is wrong or has expired. Try again or send a new one.'; return;
  }
  if (e.target.id==='giftform'){
    e.preventDefault();
    var gc = document.getElementById('gfc').value.trim(), ger = document.getElementById('gfcerr'), gb = e.target.querySelector('button'), gr = null;
    gb.disabled = true; gb.textContent = 'Applying'; ger.textContent = '';
    try { gr = await SR.sb.rpc('sr_redeem', { c:gc }); } catch(x){}
    var gd = gr && !gr.error && gr.data;
    if (gd && gd.ok){ MYCODE_FOR = ''; await loadPlan(); renderAll(); return; }
    gb.disabled = false; gb.textContent = 'Apply';
    ger.textContent = { unknown:'We do not know that code. A discount code goes on the payment page, after you pick a plan.', used:'That code has already been used.', had:'This account has already used a code.', plan:'This account already has a plan.', tries:'Too many tries today. Try again tomorrow.', signin:'Sign in first, then try the code again.' }[gd && gd.error] || 'Could not check the code. Try again in a minute.'; return;
  }
  if (e.target.id==='payform'){
    e.preventDefault();
    var ph = document.getElementById('payhow').value, pt = document.getElementById('payto').value.trim(), per = document.getElementById('payerr'), pb = e.target.querySelector('button'), pr = null;
    pb.disabled = true; pb.textContent = 'Saving'; per.textContent = '';
    try { pr = await SR.sb.rpc('sr_my_payout', { p_how:ph, p_to:pt }); } catch(x){}
    if (pr && !pr.error && pr.data === 'ok'){ MYCODE.how = ph; MYCODE.to = pt.toLowerCase(); document.getElementById('mycode').innerHTML = myCodeHTML(); return; }
    pb.disabled = false; pb.textContent = 'Save';
    per.textContent = pr && pr.data === 'bad' ? 'That email does not look right.' : 'Could not save. Try again in a minute.'; return;
  }
  if (e.target.id==='newpwform'){
    e.preventDefault();
    var np = document.getElementById('npw').value, ner = document.getElementById('npwerr'), nb = e.target.querySelector('button');
    var nl0 = nb.textContent; nb.disabled = true; nb.textContent = 'Saving'; ner.textContent = '';
    var nr = await SR.newPw(np);
    nb.disabled = false; nb.textContent = nl0;
    if (nr.error){ ner.textContent = /different/i.test(nr.error.message) ? 'Pick a password different from your old one.' : nr.error.message; return; }
    SR.recovery = false; history.replaceState(null, '', location.pathname + location.search); view = 'coach'; renderAll(); return;
  }
  if (e.target.id!=='authform') return;
  e.preventDefault();
  var em = document.getElementById('aue').value.trim(), pw = document.getElementById('aup').value, er = document.getElementById('auerr'), btn = e.target.querySelector('button');
  var nmF = document.getElementById('aunf'), nmL = document.getElementById('aunl'), nmEl = nmF && !nmF.value.trim() ? nmF : nmL, nm = nmF ? (nmF.value.trim() + ' ' + nmL.value.trim()).replace(/\s+/g, ' ').trim() : '';
  var okEl = document.getElementById('auok'); if (authMode!=='in' && okEl && !okEl.checked){ er.textContent = 'Please accept the Terms of Use and Privacy Policy to create an account.'; return; }
  if (authMode!=='in' && nmF && (!nmF.value.trim() || !nmL.value.trim())){ er.textContent = 'Please enter your first and last name.'; if (nmEl) nmEl.focus(); return; }
  var em2 = fixEmail(em); if (em2 !== em){ em = em2; document.getElementById('aue').value = em; }
  if (!emailOK(em)){ fieldMsg('aue', emailWhy(em)); document.getElementById('aue').focus(); return; }
  if (authMode!=='in' && pw.length < 6){ fieldMsg('aup', (6 - pw.length) + ' more character' + (6 - pw.length === 1 ? '' : 's') + ' needed.'); document.getElementById('aup').focus(); return; }
  var lab0 = btn.textContent; btn.disabled = true; btn.textContent = authMode==='in' ? 'Signing in' : 'Creating your account'; er.textContent = '';
  var r = await (authMode==='in' ? SR.signIn(em, pw) : SR.signUp(em, pw, nm)); if (authMode==='in') authFail('signin', 'Sign-in', r, em);
  btn.disabled = false; btn.textContent = lab0;
  if (r.error && /not confirmed/i.test(r.error.message)){ confirmSet(em); if (authMode==='in') SR.resendCode(em).catch(function(){}); renderStage(); return; }   // signing in before confirming: a fresh code goes out
  if (r.error) er.textContent = /invalid login/i.test(r.error.message) ? (authMode==='in' ? 'That email and password do not match.' : 'That email already has an account. Sign in instead.') : (/registered/i.test(r.error.message) ? 'That email already has an account. Sign in instead.' : (/fetch|network|load failed/i.test(r.error.message) ? 'No connection to the server. Check your internet and try again.' : (/rate limit|too many/i.test(r.error.message) ? 'Too many tries right now. Wait a minute and try again.' : r.error.message)));
});
function crossToggle(c, i, k){
  var st = c.st;
  if (st.sel[i]===k){                                    // crossing out the choice you just picked: allowed when it was not a clean rule-out (orange), it stays orange
    var po = c.steps[i] && c.steps[i].opts[k]; if (!po || po.v==='good') return;
    st.cross = st.cross || {}; st.cross[i] = st.cross[i] || {}; st.cross[i][k] = !st.cross[i][k]; renderStage(); persist(); return;
  }
  var sk = c.steps[i]; if (sk && sk.kind2==='elim' && st.sel[i]===undefined && !(st.cross && st.cross[i] && st.cross[i][k])){ pick(c, k); return; }   // on the elimination step, crossing out IS the answer
  if (markRuled(c, i, k, true)){ renderStage(); return; }
  st.cross = st.cross || {}; st.cross[i] = st.cross[i] || {}; st.cross[i][k] = !st.cross[i][k]; renderStage();
}
stage.addEventListener('contextmenu', function(e){
  var o = e.target.closest('.opt[data-act="pick"]'); var c = cases[cur]; if (!o || !c) return;
  e.preventDefault(); crossToggle(c, c.st.i, +o.dataset.k);
});
function pick(c, k){
  var st = c.st, i = st.i, s = c.steps[i]; if (!s || !s.opts[k]) return;
  var rk0 = String(s.opts[k].t||'').trim().toLowerCase();
  if (st.sel[i] !== k && st.cross && st.cross[i] && st.cross[i][k]){ st.cross[i][k] = false; renderStage(); persist(); return; }   // clicking a crossed-out option uncrosses it
  if (st.sel[i] !== k && st.ruled && st.ruled[rk0] && !(st.solved && s.type==='final')){ delete st.ruled[rk0]; renderStage(); persist(); return; }
  if (st.sel[i] === k){                                   // clicking the chosen option again takes it back
    if (st.solved && s.type==='final') return;
    st.sel[i] = undefined; if (st.ruled) delete st.ruled[String(s.opts[k].t||'').trim().toLowerCase()];
    renderStage(); persist(); return;
  }
  st.sel[i] = k; buzz();
  if (st.first[i]===undefined){ st.first[i] = s.opts[k].v; (st.pick1 = st.pick1 || {})[i] = k; }
  if (st.cross && st.cross[i]) st.cross[i][k] = false;
  markRuled(c, i, k, false);
  if (s.type==='final'){
    c.tries = (c.tries||0) + 1;
    st.solved = finalSolved(c, s);
    if (st.solved) saveDone(c);
  }
  renderStage(); persist();
  var fb = stage.querySelector('.fb'); if (fb && fb.scrollIntoView) fb.scrollIntoView({ block:'nearest', behavior:'smooth' });
}
function proGate(){ if (isPro()) return true; openModal(pricingHTML()); return false; }
/* Exam Builder is on Chief. Signed out keeps its one free exam, counted in exam.js. */
function examGate(files, e){ if (!billingLive() || plan.name==='chief' || !SR.user) return true;
  if (exOne()){ var k = exTaste(); if (e ? e.srKey === k : !k || Array.prototype.some.call(files || [], function(f){ return exKeyOf(exStem(f.name)) === k; })) return true; }   // the one exam Resident comes with
  openModal(pricingHTML('chief')); return false; }
stage.addEventListener('click', async function(e){
  var z = e.target.closest('[data-zoomurl]');
  if (z){ document.getElementById('zoomImg').src = z.dataset.zoomurl; zoomEl.hidden = false; return; }
  var el = e.target.closest('[data-act]'); if(!el) return;
  var act = el.dataset.act;
  if (act==='lvl'){ LEVEL=el.dataset.l; try{ localStorage.setItem('sr_level', LEVEL); }catch(x){} renderStage(); return; }
  if (act==='region'){ REGION = el.dataset.r; try{ localStorage.setItem('sr_region', REGION); }catch(x){} renderStage(); return; }
  if (act==='rmtext'){ up.text = ''; up.more = false; try { localStorage.removeItem('sr_qdraft'); } catch(x){} renderStage(); return; }
  if (act==='rm'){ var f=up.files.splice(+el.dataset.k,1)[0]; if(f) URL.revokeObjectURL(f.url); upMsg = ''; renderStage(); return; }
  if (act==='grab'){ statusMsg = 'Reading the question'; renderStage(); if (window.parent!==window) window.parent.postMessage({ type:'sr-grab' }, '*'); return; }
  if (act==='upgrade'){ openModal(pricingHTML()); return; }
  if (act==='waitlist'){ await joinWaitlist(''); renderStage(); return; }
  if (act==='signout'){ signOutAsk(); return; }
  if (act==='delacct'){ openModal(delAcctHTML()); return; }
  if (act==='portal'){ openPortal(el); return; }
  if (act==='buy'){ buy(el.dataset.p); return; }
  if (act==='uncode'){ confirmSet(''); renderStage(); return; }
  if (act==='recode'){ var rcb = e.target.closest('button'), rce = document.getElementById('cfcerr'); rcb.disabled = true; rce.textContent = '';
    var rc; try { rc = await SR.resendCode(confirmFor); } catch(x){ rc = { error:{ message:String(x && x.message || x) } }; }
    authFail('code', 'Sending a sign-up code', rc, confirmFor);
    rcb.disabled = false; rce.className = rc.error ? 'er' : 'ok'; rce.textContent = !rc.error ? 'A new code is on its way.' : (/rate|seconds/i.test(rc.error.message) ? 'Please wait a minute before asking for another code.' : 'The code could not be sent. Try again in a minute.'); return; }
  if (act==='authsw'){ authMode = authMode==='in' ? 'up' : 'in'; renderStage(); return; }
  if (act==='forgot'){ authMode = 'reset'; resetSent = false; renderStage(); return; }
  if (act==='authin'){ authMode = 'in'; renderStage(); return; }
  if (act==='goext'){
    var gr = Array.prototype.map.call(crypto.getRandomValues(new Uint8Array(16)), function(x){ return ('0'+x.toString(16)).slice(-2); }).join('');
    window.__gRaw = gr; ssoBusy(el, 'Opening Google'); el.disabled = true; var ge = document.getElementById('auerr'); if (ge) ge.textContent = '';
    window.parent.postMessage({ type:'sr-google', clientId:CFG.GOOGLE_CLIENT_ID, nonce:await sha256hex(gr) }, '*'); return;
  }
  if (act==='appleext'){ ssoBusy(el, 'Opening Apple'); el.disabled = true; var ae = document.getElementById('auerr'); if (ae) ae.textContent = ''; window.parent.postMessage({ type:'sr-apple' }, '*'); return; }
  if (act==='appleauth'){ exHold(); SR.sb.auth.signInWithOAuth({ provider:'apple', options:{ redirectTo: location.href.split('#')[0] } }); return; }
  if (act==='goauth'){ exHold(); SR.sb.auth.signInWithOAuth({ provider:'google', options:{ redirectTo: location.href.split('#')[0] } }); return; }
  if (act==='copypearls'){ try { await navigator.clipboard.writeText(pearlsText()); el.textContent = 'Copied'; el.classList.remove('ok-pulse','swap-in'); void el.offsetWidth; el.classList.add('ok-pulse','swap-in'); } catch(x){ el.textContent = 'Copy blocked'; } return; }
  if (act==='exportpearls'){
    if (!proGate()) return;
    var a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([pearlsCSV()], { type:'text/csv' })); a.download = 'senior-resident-pearls.csv'; document.body.appendChild(a); a.click(); a.remove(); return;
  }
  if (act==='coachheld'){ var hc = cases[cur]; if (hc){ hc.held = false; gen(hc); } return; }
  if (act==='start'){
    upMsg = groupOver(up) ? 'four' : ''; if (upMsg){ renderStage(); return; }
    var groups = groupFiles(up), text = up.text.trim(), lvl = LEVEL;
    up = { files:[], text:'', mode:up.mode, groups:'' };
    el.disabled = true; el.textContent = 'Reading your questions';
    var texts = text ? await splitText(text) : [];
    var jobs = groups.map(function(g){ return { files:g, text:'' }; }).concat(texts.map(function(t){ return { files:[], text:t }; }));
    if (!jobs.length) return;
    var made = jobs.map(function(j){ var c = newCase({ files:j.files, text:j.text, level:lvl, queued:true }); cases.push(c); return c; });
    cur = cases.length - made.length;
    if (texts.rest){ up.text = texts.rest; up.more = true; lsSet('sr_qdraft', { t:up.text, at:Date.now() }); var moreMsg = 'The first ' + texts.length + ' question' + (texts.length === 1 ? ' was' : 's were') + ' added. The rest is waiting in Stem Coach, under New.'; }
    renderStage(); window.scrollTo({top:0}); await persistNow(); if (!texts.rest) try { localStorage.removeItem('sr_qdraft'); } catch(x){}   // the typed text is let go only once the questions themselves are saved
    if (texts.rest){ made[0].note = moreMsg; renderStage(); setTimeout(function(){ if (made[0].note === moreMsg){ made[0].note = ''; renderStage(); } }, 15000); }
    /* five at once, two on Free: the server sets aside the most each could cost, and a Free day holds three */
    await lanes(made, isPro() ? 5 : 2, function(c){ if (cases.indexOf(c) < 0) return; c.queued = false; return gen(c); });   // one closed while it waited is never sent
    return;
  }
  var c2 = cases[cur]; if (!c2) return;
  var st = c2.st, i = st.i;
  if (act==='reread'){ statusMsg = ''; if (window.parent!==window) window.parent.postMessage({ type:'sr-grab', reread:true }, '*'); el.classList.add('spin'); return; }
  if (act==='narrow'){ var nc = cases[cur]; if (nc && nc.pending && proGate()) narrowTo(nc, nc.pending); return; }
  if (act==='narrowx'){ var xc = cases[cur]; if (xc){ xc.skipped = (xc.pending||[]).join('|'); xc.pending = null; renderStage(); } return; }
  if (act==='closecase'){ if (c2.ctl) c2.ctl.abort(); cases.splice(cur, 1); cur = Math.min(cur, cases.length-1); renderStage(); persist(); return; }
  if (act==='cross'){ e.stopPropagation(); crossToggle(c2, i, +el.dataset.k); return; }
  if (act==='pick') pick(c2, +el.dataset.k);
  else if (act==='other'){ st.otherOpen[i] = !st.otherOpen[i]; renderStage(); var t = document.getElementById('otherTxt'); if (t) t.focus(); }
  else if (act==='saveother'){
    var txt = (document.getElementById('otherTxt').value||'').trim(); if (!txt) return;
    st.other[i] = { text:txt, saved:true }; st.otherOpen[i] = true; checkOther(c2, i, txt);
  }
  else if (act==='next'){ if (el.disabled) return; delete st.helpErr; st.i++; renderStage(); window.scrollTo({top:0}); persist(); }
  else if (act==='back'){ if (st.i>0){ st.i--; renderStage(); } }
  else if (act==='morehelp'){ if (proGate()) moreHelp(c2); }
  else if (act==='restart'){ c2.st = fresh(); renderStage(); window.scrollTo({top:0}); }
  else if (act==='stop'){ if (c2.ctl) c2.ctl.abort(); }
  else if (act==='retry'){ c2.builds = Math.min(c2.builds||0, 4); c2.steps=[]; c2.reveal=null; c2.meta=null; c2.st=fresh(); c2.error=null; c2.stopped=false; renderStage(); gen(c2); }
  else if (act==='attcfg'){ attOpen = !attOpen; var kp = (document.getElementById('pageTxt')||document.getElementById('chatTxt')||{}).value || ''; renderStage(); var tg = document.getElementById('pageTxt')||document.getElementById('chatTxt'); if (tg) tg.value = kp; }
  else if (act==='att'){ attOpen = false; ATT = el.dataset.a; try{ localStorage.setItem('sr_att', ATT); }catch(x){} var keep = (document.getElementById('pageTxt')||document.getElementById('chatTxt')||{}).value || ''; renderStage(); var tf = document.getElementById('pageTxt')||document.getElementById('chatTxt'); if (tf){ tf.value = keep; tf.focus(); } }
  else if (act==='pageopen'){ st.pageOpen = st.pageOpen || {}; st.pageOpen[i] = !st.pageOpen[i]; renderStage(); var pf = document.getElementById('pageTxt'); if (pf) pf.focus(); }
  else if (act==='pagesend'){ var pt = (document.getElementById('pageTxt').value||'').trim(); if (pt && proGate()) pageAttending(c2, i, pt); }
  else if (act==='chip'){ if (!c2.chatBusy && proGate()) ask(c2, el.textContent); }
  else if (act==='ask'){ var q2 = (document.getElementById('chatTxt').value||'').trim(); if (q2 && !c2.chatBusy && proGate()){ document.getElementById('chatTxt').value = ''; ask(c2, q2); } }
});
document.addEventListener('keydown', function(e){
  if (e.key==='Escape'){ zoomEl.hidden = true; if (!modalEl.hidden) closeModal(); return; }
  var tg = e.target, typing = tg && (/^(INPUT|TEXTAREA|SELECT)$/.test(tg.tagName) || tg.isContentEditable);
  if (typing){ if ((tg.id==='chatTxt' || tg.id==='pageTxt') && e.key==='Enter' && !e.shiftKey){ e.preventDefault(); var b = stage.querySelector(tg.id==='chatTxt' ? '[data-act="ask"]' : '[data-act="pagesend"]'); if (b) b.click(); } return; }
  if (e.metaKey || e.ctrlKey || e.altKey || view!=='coach' || !modalEl.hidden) return;
  if (keyOnControl(e, '.opt.sel')) return;
  var c = cases[cur]; if (!c || !c.steps[c.st.i]) return;
  var os = c.steps[c.st.i].opts;
  if (/^[1-9]$/.test(e.key)){ var k = +e.key - 1; if (os[k]){ e.preventDefault(); pick(c, k); } }
  else if (/^[a-j]$/i.test(e.key)){ var L = e.key.toUpperCase(), ix = os.findIndex(function(o, j){ return optKey(o, j)===L; }); if (ix>=0){ e.preventDefault(); if (e.shiftKey) crossToggle(c, c.st.i, ix); else pick(c, ix); } }
  else if (e.key==='Enter' || e.key==='ArrowRight'){ var n = stage.querySelector('[data-act="next"]:not([disabled])'); if (n){ e.preventDefault(); n.click(); } }
  else if (e.key==='Backspace' || e.key==='ArrowLeft'){ var bk = stage.querySelector('.foot [data-act="back"]:not([disabled])'); if (bk){ e.preventDefault(); bk.click(); } }
});

/* ---------- question bank side panel (Chrome extension) ---------- */
var SR_EXT_IDS = ['ekfkdeefejkgipmbbgkgnlnmopiibbpp','jpdkccjobconoekpieabpggcgmmjcgnm'];   // store build, and the pinned key used for unpacked builds
function fromExt(o){ var m = /^chrome-extension:\/\/([a-p]{32})$/.exec(o || ''); return !!m && SR_EXT_IDS.indexOf(m[1]) >= 0; }
function fromPortal(e){ return PORTAL && e.origin === 'null' && e.source === window.parent; }
window.addEventListener('message', async function(e){
  if (!EMBED) return;
  var viaPortal = !fromExt(e.origin) && fromPortal(e);
  if (!fromExt(e.origin) && !viaPortal) return;
  var d = e.data || {};
  if (viaPortal && ['sr-question','sr-struck','sr-status'].indexOf(d.type) < 0) return;
  if (d.type==='sr-ext'){ window.EXT_APPLE = !!d.apple; var sa = document.getElementById('ssoApple'); if (sa && CFG.APPLE_SIGNIN === true) sa.hidden = !window.EXT_APPLE; return; }
  if (d.type==='sr-apple-token'){
    var ab = stage.querySelector('[data-act="appleext"]'), aer = document.getElementById('auerr'); if (ab){ ab.disabled = false; ssoDone(ab); }
    if (!d.at || !d.rt){ if (aer) aer.textContent = d.cancelled ? '' : 'Apple sign in did not go through. Sign in with email for now.'; return; }
    var ar2 = await SR.sb.auth.setSession({ access_token:String(d.at), refresh_token:String(d.rt) });
    authFail('signin', 'Apple sign-in', ar2); if (ar2.error && aer) aer.textContent = 'Apple sign in did not go through. Sign in with email for now.';
    return;
  }
  if (d.type==='sr-google-token'){
    var gb = stage.querySelector('[data-act="goext"]'), ger = document.getElementById('auerr'); if (gb){ gb.disabled = false; ssoDone(gb); }
    if (!d.token){ if (ger) ger.textContent = d.cancelled ? '' : 'Google sign in did not go through. Sign in with email for now.' + (d.redirect ? ' Setup: authorize ' + d.redirect + ' as a redirect URI for the Google sign-in client.' : ''); return; }
    var gr2 = await SR.sb.auth.signInWithIdToken({ provider:'google', token:String(d.token), nonce:window.__gRaw || '' });
    authFail('signin', 'Google sign-in', gr2); if (gr2.error && ger) ger.textContent = 'Google sign in did not go through. Sign in with email for now.';
    return;
  }
  if (d.type==='sr-struck'){
    var sc0 = cases[cur]; if (!sc0 || view!=='coach' || !sc0.qid) return;
    var ns = (Array.isArray(d.struck) ? d.struck : []).slice(0, 8).map(function(x){ return String(x).slice(0, 200); }), sig = ns.join('|');
    sc0.live = ns;   // the final step always works on what is actually still open
    sc0.pending = (sig === (sc0.struck||[]).join('|') || sig === sc0.skipped) ? null : ns;
    if (!sc0.generating) renderStage(); return;
  }
  if (d.type==='sr-status'){ statusMsg = String(d.text||'');
    /* the panel is asking for a picture of a NEW question: never leave the previous question's steps showing under it */
    if (/^Add the picture/.test(statusMsg) && view==='coach' && cur!==-1){ cur = -1; renderAll(); return; }
    if (view==='coach' && cur===-1) renderStage(); return; }
  if (d.type!=='sr-question') return;
  statusMsg = '';
  var struck = (Array.isArray(d.struck) ? d.struck : []).slice(0, 8).map(function(x){ return String(x).slice(0, 200); });
  if (d.qid){
    var ex = cases.findIndex(function(c){ return c.qid===d.qid; });
    if (ex>=0){
      var oc = cases[ex]; if (d.num) oc.num = String(d.num); if (d.key) oc.key = String(d.key).slice(0,300); if (d.mine) oc.mine = String(d.mine).slice(0,300);
      view = 'coach'; cur = ex;
      if (d.reread && !isPro()){ oc.live = struck; oc.pending = struck.length ? struck : null; statusMsg = ''; renderAll(); if (!struck.length) flashNote(oc, 'Nothing is crossed out yet.'); return; }   // narrowing is offered, locked
      if (d.reread && !oc.generating && struck.join('|') !== (oc.struck||[]).join('|')){ narrowTo(oc, struck); return; }
      renderAll(); if (d.reread){ statusMsg = ''; flashNote(oc, struck.length ? 'Same cross-outs as before. Nothing to change.' : 'Nothing is crossed out yet.'); }
      if (!oc.generating) done(oc); return;
    }
  }
  var files = (d.images||[]).slice(0, 4).map(function(b){ return { blob:b, url:URL.createObjectURL(b) }; });
  var c = newCase({ qid:d.qid||'', num:String(d.num||''), struck:struck, src:d.src||'', key:String(d.key||'').slice(0,300), mine:String(d.mine||'').slice(0,300), files:files, text:d.text||'' });
  /* auto-read costs nothing until someone actually works a question:
     the background copy never asks the AI, and in the panel a new question waits for a click if the last one was never touched */
  if (BG){ if (window.parent !== window) window.parent.postMessage({ type:'sr-done', qid:c.qid||'', ok:false }, '*'); return; }
  var prevX = null; for (var pi = cases.length - 1; pi >= 0; pi--){ if (cases[pi].fromExt){ prevX = cases[pi]; break; } }
  c.fromExt = true;
  if (prevX && prevX.steps.length && !Object.keys(prevX.st.first || {}).length && !Object.keys(prevX.st.sel || {}).length) c.held = true;
  cases.push(c); view = 'coach'; cur = cases.length-1; renderAll(); window.scrollTo({top:0});
  if (c.held){ try { srTrack('held', 'Waited for a click (last question untouched)'); } catch (z) {} return; }
  await gen(c);
});

/* ---------- start ---------- */
if (EMBED) document.documentElement.classList.add('embed');
restore();
var wasUser = SR.user, authSeen = false;
/* every account needs a first and last name. Google usually gives one, Apple sometimes does not, and older accounts may have none */
function needName(){ var u = SR.user; if (!u) return false; var m = u.user_metadata || {}; return String(m.full_name || m.name || '').trim().split(/\s+/).length < 2; }
function nameGate(){
  var el = document.getElementById('nameGate');
  if (!needName()){ if (el) el.remove(); return; }
  if (el) return;
  el = document.createElement('div'); el.id = 'nameGate'; el.className = 'modal exgap'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true');
  var m = SR.user.user_metadata || {};
  el.innerHTML = '<form class="sheet" id="nameForm"><h2>What is your name?</h2><p>Your first and last name, so your account and any reports you send are linked to you.</p>'
    + '<input id="ngName" autocomplete="name" placeholder="First and last name" value="' + esc(m.full_name || m.name || '') + '" style="width:100%;box-sizing:border-box;padding:10px 12px;border:1px solid #c9cfda;border-radius:8px;font:inherit;margin-bottom:8px">'
    + '<p class="er" id="ngErr"></p><div class="row"><button type="submit" class="btn">Save</button></div></form>';
  document.body.appendChild(el);
  document.getElementById('nameForm').onsubmit = async function(e){
    e.preventDefault(); var v = document.getElementById('ngName').value.trim().replace(/\s+/g, ' '), er = document.getElementById('ngErr');
    if (v.split(' ').length < 2){ er.textContent = 'Please enter your first and last name.'; return; }
    var r = await SR.sb.auth.updateUser({ data:{ full_name:v, name:v } });
    if (r.error){ er.textContent = 'Could not save that. Try again.'; return; }
    if (r.data && r.data.user) SR.user = r.data.user; el.remove(); renderAll();
  };
  setTimeout(function(){ var i = document.getElementById('ngName'); if (i) i.focus(); }, 50);
}
if (SR.linkBad && !SR.recovery){ authMode = 'reset'; resetSent = false; view = 'account'; history.replaceState(null, '', location.pathname + '#account'); }
SR.onAuth(function(){ setTimeout(nameGate, 400); setTimeout(signedOutBar, 600); if (SR.recovery && SR.user) view = 'account'; else if (SR.user && !wasUser && authSeen && view==='account') view = 'coach'; wasUser = SR.user; authSeen = true; loadPlan(); renderAll(); });
renderAll();
if (EMBED && window.parent !== window) window.parent.postMessage({ type:'sr-ready' }, '*');
if (/[?&]paid=1/.test(location.search)){
  history.replaceState(null, '', location.pathname + location.search.replace(/[?&]paid=1/, '').replace(/^&/, '?'));
  view = 'account';
  (function poll(n){ setTimeout(async function(){ await loadPlan(); renderAll(); if (plan.name!=='free') return; if (n < 30) poll(n + 1); else if (SR.user) srFail('payment', 'Someone came back from the Stripe checkout and still has no plan a minute later. Check the customer in Stripe and the webhook sr-stripe.'); }, 2000); })(0);   // help.js is loaded long before this can end
}
if (/^#(pro|chief)$/.test(location.hash)){ var want0 = location.hash.slice(1); history.replaceState(null, '', location.pathname + location.search); openModal(pricingHTML(want0)); }

/* browser Back and Forward move between the app's screens (exam list, an exam, its results and review) instead of leaving the app */
var SR_HV = { home:'', how:'#how', pricing:'#pricing', schedule:'#plan', coach:'#coach', exam:'#exam', review:'#stats', video:'#video', account:'#account' };
function srSig(){ var ex = view === 'exam' && window.EX ? { id:EX.id || '', s:EX.screen || '', run:!!EX.run } : null; var vd = view === 'video' ? VD.id : ''; return { sig:view + (vd ? '|' + vd : '') + (ex ? '|' + ex.id + '|' + ex.s + '|' + (ex.run ? 1 : 0) : ''), v:view, ex:ex, vd:vd }; }
function srHist(){
  try {
    var st = srSig(), h = history.state; if (h && h.sr === st.sig) return;
    var url = location.pathname + location.search + (SR_HV[view] !== undefined ? SR_HV[view] : location.hash);
    var data = { sr:st.sig, v:st.v, ex:st.ex, vd:st.vd };
    if (!h || !h.sr) history.replaceState(data, '', url); else history.pushState(data, '', url);
  } catch(e){}
}
window.addEventListener('popstate', function(ev){
  var s = ev.state; if (!s || !s.sr || EMBED) return;
  if (window.EX && EX.run && !(s.ex && s.ex.run)){ var c0 = srSig(); try { history.pushState({ sr:c0.sig, v:c0.v, ex:c0.ex }, '', location.pathname + location.search + '#exam'); } catch(e){} if (typeof flashMsg === 'function') flashMsg('Use Pause or End Exam to leave the exam.'); return; }
  view = s.v; if (view === 'video') VD.id = s.vd || '';
  if (s.ex && window.EX){ EX.id = s.ex.id; EX.screen = s.ex.s; if (!s.ex.run) EX.run = null; EX.drawer = null; }
  renderAll(); window.scrollTo(0, 0);
});

/* Chrome loads the Google or Apple page before it shows the sign-in window, which takes a few seconds. Show that it is on its way. */
function ssoBusy(el, t){ var sp = el.querySelector('span'); if (!sp) return; if (!el.dataset.orig) el.dataset.orig = sp.textContent; sp.textContent = t + '\u2026'; el.classList.add('busy'); clearTimeout(el._sso); el._sso = setTimeout(function(){ el.disabled = false; ssoDone(el); }, 45000); }
function ssoDone(el){ var sp = el.querySelector('span'); if (sp && el.dataset.orig) sp.textContent = el.dataset.orig; el.classList.remove('busy'); clearTimeout(el._sso); }

/* after the 3rd and the 10th finished question: a short, skippable "how is it going" card under the explanation */
function nudgeHTML(c){
  if (SR.ready && !SR.user){ var gt = guestState().t; if (gt >= GUEST_NUDGE && gt < GUEST_FREE){ if (!c.guestNudged){ c.guestNudged = 1; try { srPopup('Guest nudge: ' + guestLeft() + ' free left'); } catch (z) {} }
    return '<div class="nudge gnudge"><b>' + guestLeft() + ' free question' + (guestLeft() === 1 ? '' : 's') + ' left</b><p class="muted sm">Make a free account so your progress and your cards do not disappear.</p><div class="row"><button type="button" class="btn ghost sm" data-acct="signup">Sign up free</button></div></div>'; } }
  var ask = lsGet('sr_nudge', {}) || {}, n = (stats && stats.done) || 0;
  var m = c.nudgeM || (n >= 10 && !ask.m10 ? 'm10' : n >= 3 && !ask.m3 ? 'm3' : '');
  if (!m || c.nudgeDone) return c.nudgeDone === 'sent' ? '<div class="nudge sent">Thanks, that really helps.</div>' : '';
  c.nudgeM = m; var r = c.nudgeR || 0;
  try { srPopup('Rating prompt after question ' + (m === 'm10' ? '10' : '3')); } catch (z) {}
  return '<div class="nudge"><b>Quick one: how is your senior resident doing?</b><div class="nst">' + [1,2,3,4,5].map(function(k){ return '<button type="button" data-nudge="rate" data-r="' + k + '" class="' + (k <= r ? 'on' : '') + '" aria-label="' + k + ' out of 5">\u2605</button>'; }).join('') + '</div>'
    + '<textarea id="nudgeT" rows="2" placeholder="What would make it better? (optional)">' + esc(c.nudgeTxt || '') + '</textarea><div class="row"><button type="button" class="btn ghost sm" data-nudge="send"' + (r ? '' : ' disabled') + '>Send</button><button type="button" class="btn ghost sm" data-nudge="skip">Not now</button></div></div>';
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-nudge]'); if (!b || cur < 0 || !cases[cur]) return;
  var c = cases[cur], t = document.getElementById('nudgeT'); if (t) c.nudgeTxt = t.value;
  var ask = lsGet('sr_nudge', {}) || {};
  if (b.dataset.nudge === 'rate'){ c.nudgeR = +b.dataset.r; renderStage(); return; }
  ask[c.nudgeM] = 1; if (c.nudgeM === 'm10') ask.m3 = 1; lsSet('sr_nudge', ask);
  if (b.dataset.nudge === 'send'){ c.nudgeDone = 'sent'; sendTicket('other', 'Rating ' + c.nudgeR + ' out of 5' + (c.nudgeTxt ? ': ' + c.nudgeTxt : ''), '', { nudge:c.nudgeM, rating:c.nudgeR }); }
  else c.nudgeDone = 'skip';
  try { srTrack('nudge', b.dataset.nudge === 'send' ? 'Rated ' + c.nudgeR : 'Skipped'); } catch (z) {}
  renderStage();
});

/* this browser was signed in before and is now signed out (an expired session, or the extension lost it):
   say so plainly, so their questions keep going to their own account instead of counting as a visitor */
function signedOutBar(){
  var el = document.getElementById('soBar'), was = ''; try { was = localStorage.getItem('sr_owner') || ''; } catch (z) {}
  /* the extension keeps its own sign-in, separate from the website, so a student with an account can be signed out there without knowing it */
  if (SR.user || !SR.ready || (!was && !EMBED) || BG){ if (el) el.remove(); return; }
  var xk = 'sr_sobar_x_' + (EMBED && !was ? 'ext' : 'out'), xt = 0; try { xt = +localStorage.getItem(xk) || 0; } catch (z) {}
  if (Date.now() - xt < 7 * 864e5){ if (el) el.remove(); return; }
  var msg = EMBED && !was ? '<span><b>Not signed in on the extension.</b> Have an account? Sign in here too, so you are not limited to the free questions.</span>' : '<span><b>You are signed out.</b> Sign back in so your questions stay in your account.</span>';
  if (el){ if (el.dataset.m !== String(EMBED && !was)){ el.remove(); el = null; } else return; }
  el = document.createElement('div'); el.id = 'soBar'; el.dataset.m = String(EMBED && !was);
  el.innerHTML = msg + '<button type="button" class="btn ghost sm" data-acct="signin">Sign in</button><button type="button" class="sox" aria-label="Dismiss" title="Dismiss">&#10005;</button>';
  el.querySelector('.sox').addEventListener('click', function(){ try { localStorage.setItem(xk, String(Date.now())); } catch (z) {} el.remove(); try { srTrack('click', 'Dismissed the signed-out notice'); } catch (z2) {} });
  document.body.insertBefore(el, document.body.firstChild);
  try { srPopup('Signed out notice'); } catch (z) {}
}

/* once one tooltip has shown, the next ones open with no delay */
(function(){ var on = null, off = null, H = document.documentElement;
  document.addEventListener('mouseover', function(e){ if (!(e.target.closest && e.target.closest('.tt[data-tip]'))) return; clearTimeout(off); if (!H.classList.contains('tipwarm')) { clearTimeout(on); on = setTimeout(function(){ H.classList.add('tipwarm'); }, 350); } });
  document.addEventListener('mouseout', function(e){ if (!(e.target.closest && e.target.closest('.tt[data-tip]'))) return; clearTimeout(on); clearTimeout(off); off = setTimeout(function(){ H.classList.remove('tipwarm'); }, 400); });
})();

/* the boxes where a student writes to the coach or the attending in their own words; pasted question stems are left out on purpose */
(function(){
  var IDS = ['chatTxt','pageTxt','otherTxt','nbPgIn','hq'], shown = '';
  function look(){
    for (var i = 0; i < IDS.length; i++){ var el = document.getElementById(IDS[i]); if (el && el.value && srCrisisCheck(el.value) && el.value !== shown){ shown = el.value; srShowCrisis(); return; } }
  }
  document.addEventListener('click', function(e){ if (e.target.closest && e.target.closest('button,[data-act]')) look(); }, true);
  document.addEventListener('keydown', function(e){ if (e.key === 'Enter' && !e.shiftKey) look(); }, true);
})();
function srShowCrisis(){
  if (document.getElementById('srCrisis')) return;
  var d = document.createElement('div'); d.id = 'srCrisis'; d.setAttribute('role','dialog'); d.setAttribute('aria-modal','false'); d.setAttribute('aria-labelledby','srCrisisH');
  d.innerHTML = '<h2 id="srCrisisH">You do not have to carry this alone</h2>'
    + '<p>If you are thinking about suicide or hurting yourself, you can talk to someone right now. Call or text 9-8-8 any time, day or night, anywhere in Canada.</p>'
    + '<p>If you are in danger right now, call 9-1-1.</p>'
    + '<div class="crx"><a class="btn" href="tel:988">Call 9-8-8</a><a class="btn ghost" href="sms:988">Text 9-8-8</a><button type="button" class="btn ghost" data-crx="1">Close</button></div>';
  document.body.appendChild(d);
  d.querySelector('[data-crx]').addEventListener('click', function(){ d.remove(); });
  try { d.querySelector('a').focus(); } catch(e){}
}

/* losing signal (a tunnel, Low Power Mode, a dead hotspot) says so plainly instead of hanging */
(function(){
  function bar(on){
    var b = document.getElementById('srOff');
    if (!on){ if (b) b.remove(); return; }
    if (b) return;
    b = document.createElement('div'); b.id = 'srOff'; b.setAttribute('role','status');
    b.textContent = 'You are offline. Everything you have done is kept on this device, and you can carry on when you are back online.';
    document.body.appendChild(b);
  }
  window.addEventListener('offline', function(){ bar(true); });
  window.addEventListener('online', function(){ bar(false); });
  if (navigator.onLine === false) document.addEventListener('DOMContentLoaded', function(){ bar(true); });
})();
