/* ---------- study plan builder (website only) ----------
   Three steps: 1 the basics, 2 recommendations to accept or change, 3 the day-by-day plan.
   Percentages are the published content outline ranges (NBME subject exams, USMLE). [name, range, midpoint] */
var SP_SRC = { 'NBME shelf':'NBME subject exam content outlines', 'USMLE Step 1':'USMLE Step 1 content outline', 'USMLE Step 2 CK':'USMLE Step 2 CK content outline' };
var SP_EXAMS = {
  'NBME shelf': {
    'Internal Medicine': [['Cardiovascular','10–15%',12.5],['Multisystem processes','10–15%',12.5],['Blood and lymphoreticular','5–10%',7.5],['Respiratory','5–10%',7.5],['Gastrointestinal','5–10%',7.5],['Renal and urinary','5–10%',7.5],['Endocrine','5–10%',7.5],['Immune','1–5%',3],['Nervous system and special senses','1–5%',3],['Skin','1–5%',3],['Musculoskeletal','1–5%',3],['Behavioural health','1–5%',3],['Female reproductive and breast','1–5%',3],['Male reproductive','1–5%',3],['General principles and well patient','1–5%',3],['Biostatistics and epidemiology','1–5%',3],['Ethics and social sciences','1–5%',3]],
    'Surgery': [['Gastrointestinal','20–25%',22.5],['Cardiovascular','10–15%',12.5],['Respiratory','8–12%',10],['Blood and lymphoreticular','5–10%',7.5],['Nervous system and special senses','5–10%',7.5],['Multisystem processes (trauma, shock)','5–10%',7.5],['Musculoskeletal','3–7%',5],['Renal and urinary','3–7%',5],['Female reproductive and breast','3–7%',5],['Endocrine','3–7%',5],['Immune','1–5%',3],['Skin','1–5%',3],['Male reproductive','1–5%',3]],
    'Pediatrics': [['Multisystem processes','10–15%',12.5],['Gastrointestinal','8–12%',10],['Nervous system and special senses','5–10%',7.5],['Cardiovascular','5–10%',7.5],['Respiratory','5–10%',7.5],['Renal and urinary','5–10%',7.5],['Newborn and congenital','5–10%',7.5],['Endocrine','5–10%',7.5],['General principles, growth and well child','3–7%',5],['Immune','3–7%',5],['Blood and lymphoreticular','3–7%',5],['Musculoskeletal','3–7%',5],['Female reproductive','3–7%',5],['Behavioural health','1–5%',3],['Skin','1–5%',3],['Male reproductive','1–5%',3],['Ethics and social sciences','1–5%',3]],
    'Obstetrics and Gynecology': [['Obstetrics: pregnancy, childbirth and postpartum','40–45%',42.5],['Gynecology: female reproductive and breast','40–45%',42.5],['Other systems and multisystem','5–10%',7.5],['General principles and well patient','1–5%',3],['Endocrine','1–5%',3],['Ethics and social sciences','1–5%',3]],
    'Psychiatry': [['Behavioural health (mood, psychosis, anxiety, substance use and the rest)','65–70%',67.5],['Nervous system and special senses','10–15%',12.5],['General principles and well patient','5–10%',7.5],['Other systems and multisystem','5–10%',7.5],['Ethics and social sciences','1–5%',3]],
    'Family Medicine': [['General principles and well patient','5–10%',7.5],['Behavioural health','5–10%',7.5],['Musculoskeletal','5–10%',7.5],['Cardiovascular','5–10%',7.5],['Respiratory','5–10%',7.5],['Gastrointestinal','5–10%',7.5],['Endocrine','5–10%',7.5],['Ethics and social sciences','5–10%',7.5],['Skin','3–7%',5],['Immune','1–5%',3],['Blood and lymphoreticular','1–5%',3],['Nervous system and special senses','1–5%',3],['Renal and urinary','1–5%',3],['Pregnancy and postpartum','1–5%',3],['Female reproductive and breast','1–5%',3],['Male reproductive','1–5%',3],['Multisystem processes','1–5%',3],['Biostatistics and epidemiology','1–5%',3]]
  },
  'USMLE Step 1': { 'All systems': [['Reproductive and endocrine','12–16%',14],['Respiratory and renal','11–15%',13],['Behavioural health and nervous system','10–14%',12],['Blood, lymphoreticular and immune','9–13%',11],['Musculoskeletal and skin','8–12%',10],['Multisystem processes','8–12%',10],['Cardiovascular','7–11%',9],['Gastrointestinal','6–10%',8],['Communication and interpersonal skills','6–9%',7.5],['Biostatistics and epidemiology','4–6%',5],['Human development','1–3%',2]] },
  'USMLE Step 2 CK': { 'All systems': [['Ethics, professionalism and patient safety','10–15%',12.5],['Renal, urinary and reproductive','7–13%',10],['Cardiovascular','6–12%',9],['Musculoskeletal and skin','6–12%',9],['Behavioural health','5–10%',7.5],['Blood, lymphoreticular and immune','5–10%',7.5],['Gastrointestinal','5–10%',7.5],['Nervous system and special senses','5–10%',7.5],['Respiratory','5–10%',7.5],['Multisystem processes','4–8%',6],['Endocrine','3–7%',5],['Pregnancy and postpartum','3–7%',5],['Biostatistics and epidemiology','3–5%',4],['Human development','2–4%',3]] },
  'MCCQE Part I': { 'All subjects': [['Medicine','',0],['Surgery','',0],['Pediatrics','',0],['Obstetrics and gynecology','',0],['Psychiatry','',0],['Population health and ethics','',0]] }
};

/* ---------- storage: one plan per signed-in person, kept in the browser and on the account ---------- */
function spKey(){ return 'sr_plan_v2_' + (SR.user ? SR.user.id : 'anon'); }
var SP = null, SPW = null;   /* SP = saved plan. SPW = the plan being built: { step, o, recs } */
function spLoad(){
  SP = lsGet(spKey(), null);
  var md = (SR.user && SR.user.user_metadata) || {}, m = md.sr_plan2 || md.sr_plan;
  spTake(spUnpack(m));
  /* a plan built before signing up comes along with the new account */
  if (SR.user && !SP){ var an = lsGet('sr_plan_v2_anon', null); if (an){ SP = an; lsSet('sr_plan_v2_anon', null); spSave(); } }
}
/* the account copy travels with every sign-in, so it has to stay small: days that read the same share one line, and a check-in is one letter */
function spPack(p){
  if (!p) return null;
  var w = [], seen = {}, c = Object.assign({}, p, { k:2, w:w, from:p.days.length ? p.days[0].date : '', log:'', at:{} });
  c.days = p.days.map(function(x){ var t = [x.kind, x.n || 0, x.study ? 1 : 0, x.what], s = t.join('|'); if (seen[s] == null) seen[s] = w.push(t) - 1; return seen[s]; });
  c.log = p.days.map(function(x){ return ({ done:'d', half:'h', miss:'m' })[(p.log || {})[x.date]] || '-'; }).join('').replace(/-+$/, '');
  Object.keys(p.at || {}).sort(function(a, b){ return p.at[b] - p.at[a]; }).slice(0, 40).forEach(function(d){ c.at[d] = p.at[d]; });   // only the newest taps matter when two devices meet
  return c;
}
function spUnpack(c){
  if (!c || !c.k) return c || null;
  var p = Object.assign({}, c, { log:{} }), d0 = spDate(c.from || '2020-01-01'); delete p.k; delete p.w; delete p.from;
  p.days = c.days.map(function(j, i){
    var t = c.w[j], x = { date:spIso(new Date(d0.getFullYear(), d0.getMonth(), d0.getDate() + i)), study:!!t[2], kind:t[0], what:t[3] }; if (t[0] === 'q' || t[1]) x.n = t[1];
    var s = ({ d:'done', h:'half', m:'miss' })[c.log.charAt(i)]; if (s) p.log[x.date] = s; return x;
  });
  return p;
}
/* two devices, one plan: the newer copy wins, and check-ins made on either one are both kept. at holds when each day was checked. */
function spTake(m){
  var gone = lsGet('sr_plan_gone', 0), made = function(p){ return p.made || Date.parse(p.built) || 0; };
  if (m && m.gone > gone) lsSet('sr_plan_gone', gone = m.gone);
  if (SP && gone && made(SP) <= gone){ SP = null; lsSet(spKey(), null); return true; }   // deleted on another device
  if (!m || !m.days || (gone && made(m) <= gone)) return false;
  if (!SP){ SP = m; lsSet(spKey(), SP); return true; }
  var id = function(p){ return p.made || Date.parse(p.built) || 0; }, before = JSON.stringify(SP);   // a rebuilt or shifted plan beats an old one, whatever was tapped last
  var newer = (id(m) - id(SP) || (m.saved || 0) - (SP.saved || 0)) > 0 ? m : SP, older = newer === m ? SP : m;
  if (id(newer) === id(older)){
    newer = Object.assign({}, newer, { log:Object.assign({}, newer.log), at:Object.assign({}, newer.at) });
    Object.keys(older.at || {}).forEach(function(d){ if ((older.at[d] || 0) > (newer.at[d] || 0)){ newer.at[d] = older.at[d]; newer.log[d] = older.log[d] || ''; } });
  }
  /* a day checked in on the old plan after this one was built still counts, as long as it is the same exam */
  else if (newer.o && older.o && newer.o.ex === older.o.ex && newer.o.subject === older.o.subject){
    var late = Object.keys(older.at || {}).filter(function(d){ return older.at[d] > id(newer) && older.at[d] > ((newer.at || {})[d] || 0) && newer.days.some(function(x){ return x.date === d; }); });
    if (late.length){ newer = Object.assign({}, newer, { log:Object.assign({}, newer.log), at:Object.assign({}, newer.at) }); late.forEach(function(d){ newer.at[d] = older.at[d]; newer.log[d] = older.log[d] || ''; }); }
  }
  SP = newer; lsSet(spKey(), SP); return JSON.stringify(SP) !== before;
}
/* the saved sign-in can be days old, so the account is asked for the plan as it is now */
async function spPull(){
  if (!(SR.sb && SR.user)) return;
  var uid = SR.user.id;
  try {
    var r = await SR.sb.auth.getUser(), u = r && r.data && r.data.user; if (!u || !SR.user || SR.user.id !== uid || u.id !== uid) return;
    var md = u.user_metadata || {};
    if (spTake(spUnpack(md.sr_plan2 || md.sr_plan)) && !SPW && typeof view !== 'undefined' && view === 'schedule') renderStage();
  } catch(e){}
}
function spSave(){
  if (SP) SP.saved = Date.now();
  spSave.n = (spSave.n || 0) + 1;
  lsSet(spKey(), SP);
  if (SR.user && SR.sb){ clearTimeout(spSave.t); spDue(true); spSave.t = setTimeout(spSend, 800); }   // pick up the other device's check-ins before writing over them
}
/* still to be sent to the account. Kept in the browser, so a check-in made offline survives a refresh */
function spDue(on){ if (on === undefined) return !!lsGet('sr_plan_due', 0); lsSet('sr_plan_due', on ? 1 : 0); }
async function spSend(){
  clearTimeout(spSave.t); if (!spDue() || !SR.user) return true;
  await spPull(); var n = spSave.n;
  try { var r = await SR.sb.auth.updateUser({ data:{ sr_plan2:SP ? spPack(SP) : { gone:lsGet('sr_plan_gone', 0) }, sr_plan:null } }); if (r && r.error) return false; if (n === spSave.n) spDue(false); return true; } catch(e){ return false; }
}
SR.flush.push(spSend);
SR.onAuth(function(){ spLoad(); if (spDue()) spSend(); else spPull(); });
window.addEventListener('online', function(){ if (spDue()) spSend(); });
spLoad();

function spIso(d){ return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
function spDate(s){ var p = s.split('-'); return new Date(+p[0], +p[1] - 1, +p[2]); }
function spNice(s){ return spDate(s).toLocaleDateString(undefined, { weekday:'short', month:'short', day:'numeric' }); }
function spTopics(o){ return ((SP_EXAMS[o.ex] || {})[o.subject] || []); }

/* ---------- step 1: the basics ---------- */
function spChips(name, list, on){
  return '<div class="spchips">' + list.map(function(t){ return '<label class="spday"><input type="checkbox" data-' + name + '="' + esc(t) + '"' + (on.indexOf(t) >= 0 ? ' checked' : '') + '><span>' + esc(t) + '</span></label>'; }).join('') + '</div>';
}
/* a new plan starts Jan 5, 2027 until that day has passed, then today */
function spFirstDay(){ var t = spIso(new Date()); return t < '2027-01-05' ? '2027-01-05' : t; }
function spStep1HTML(){
  var o = SPW.o;
  var subj = SP_EXAMS[o.ex] ? Object.keys(SP_EXAMS[o.ex]) : [], isOtherSub = o.subject && subj.indexOf(o.subject) < 0;
  var dn = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'], tl = spTopics(o).map(function(t){ return t[0]; });
  var h = spStepsHTML(1) + '<section class="panel sp"><h2>Build your QBank planner</h2><form id="spform" class="spf">';
  h += '<div class="spgrid"><label>Which exam are you writing?<input id="spEx" class="inp" value="' + esc(o.exRaw || o.ex || '') + '" placeholder="For example, IM shelf, Step 2 CK or MCCQE Part I"></label>';
  h += subj.length > 1 ? '<label>Which subject?<select id="spSub"><option value="">Choose one</option>' + subj.map(function(s){ return '<option' + (o.subject === s ? ' selected' : '') + '>' + esc(s) + '</option>'; }).join('') + '<option value="other"' + (isOtherSub ? ' selected' : '') + '>Other</option></select></label>' : '';
  h += '<label id="spSubOtherL"' + (isOtherSub ? '' : ' hidden') + '>Subject in your own words<input id="spSubOther" class="inp" value="' + esc(isOtherSub ? o.subject : '') + '"></label>';
  h += '<label' + (subj.length > 1 ? ' class="wide"' : '') + '>Question bank<input id="spBank" class="inp" value="' + esc(o.bank || '') + '"></label>';
  h += '<label>Study start date<input id="spStart" class="inp" type="date" value="' + esc(o.start || spFirstDay()) + '"></label><label>Exam date<input id="spExam" class="inp" type="date" value="' + esc(o.exam || '') + '"></label>';
  h += '<label>Number of practice exams you have<input id="spF" class="inp" type="number" min="0" max="30" value="' + (o.forms == null ? '' : o.forms) + '"></label><label>Review-only days before the exam<input id="spR" class="inp" type="number" min="0" max="14" value="' + (o.review == null ? '' : o.review) + '"></label></div>';
  h += '<div class="splab">Days you can study</div><div class="spweek spdays">' + dn.map(function(d, i){ return '<label class="spday"><input type="checkbox" data-wd="' + i + '"' + (o.week[i] ? ' checked' : '') + '><span>' + d + '</span></label>'; }).join('') + '</div>';
  h += '<div class="spopt"><div class="spopth"><b>Optional</b><span>Skip any of these. They only shape the recommendation.</span></div>';
  if (tl.length){
    h += '<div class="splab">Your strengths</div>' + spChips('st', tl, o.strong || []);
    h += '<div class="splab">Areas you want more time on</div>' + spChips('wk', tl, o.weak || []);
  }
  h += '<label>Anything else about your strengths or weak spots<input id="spSW" class="inp" value="' + esc(o.swNote || '') + '" placeholder="In your own words"></label>';
  h += '<div class="splab">How do you want to do questions?</div><div class="spweek spmode">' + [['system','By system'],['random','Random, mixed blocks'],['other','Other']].map(function(m){ return '<label class="spday"><input type="radio" name="spMode" value="' + m[0] + '"' + (o.mode === m[0] ? ' checked' : '') + '><span>' + m[1] + '</span></label>'; }).join('') + '</div>';
  h += '<label id="spModeOtherL"' + (o.mode === 'other' ? '' : ' hidden') + '>Describe it<input id="spModeOther" class="inp" value="' + esc(o.modeNote || '') + '"></label></div>';
  h += '<p class="er" id="sperr"></p><div class="row"><button class="btn" type="submit">See my recommendations</button>' + (SP ? '<button type="button" class="btn ghost" data-sp="cancel">Cancel</button>' : '') + '</div></form></section>';
  return h;
}
function spRead1(){
  function v(id){ var e = document.getElementById(id); return e ? e.value : ''; }
  var exRaw = v('spEx').trim(), ex = spMatchExam(exRaw) || exRaw, exSel = ex;
  var subs = SP_EXAMS[ex] ? Object.keys(SP_EXAMS[ex]) : [], subSel = v('spSub');
  var sub = subs.length === 1 ? subs[0] : (subSel === 'other' ? v('spSubOther').trim() : subSel);
  var week = [0,1,2,3,4,5,6].map(function(i){ var c = document.querySelector('[data-wd="' + i + '"]'); return !!(c && c.checked); });
  function chips(n){ return Array.prototype.slice.call(document.querySelectorAll('[data-' + n + ']:checked')).map(function(c){ return c.getAttribute('data-' + n); }); }
  var mode = (document.querySelector('input[name="spMode"]:checked') || {}).value || '';
  var f = v('spF'), r = v('spR');
  return Object.assign({}, SPW.o, { ex:ex, exRaw:exRaw, exSel:exSel, subject:sub, subSel:subSel, bank:v('spBank').trim(), start:v('spStart') || spIso(new Date()), exam:v('spExam'), forms:f === '' ? null : Math.max(0, +f), review:r === '' ? null : Math.max(0, +r), week:week, strong:chips('st'), weak:chips('wk'), swNote:v('spSW').trim(), mode:mode, modeNote:v('spModeOther').trim() });
}

/* ---------- step 2: recommendations ---------- */
/* A topic picked as both a strength and a weakness counts as neither. */
function spSplit(o){ var w = o.weak || [], st = o.strong || []; o.weak = w.filter(function(x){ return st.indexOf(x) < 0; }); o.strong = st.filter(function(x){ return w.indexOf(x) < 0; }); }
function spRecommend(o){
  var t = spTopics(o).map(function(x, i){ return { t:x[0], pct:x[1], mid:x[2], i:i, n:'', ok:true }; });
  if (!t.length) t = [{ t:o.subject || 'All topics', pct:'', mid:0, i:0, n:'', ok:true }];
  spSplit(o); spOwn(o, t);
  t.forEach(function(x){ x.score = x.mid + (o.weakAll.indexOf(x.t) >= 0 ? 6 : 0) - (o.strongAll.indexOf(x.t) >= 0 ? 6 : 0); });
  t.sort(function(a, b){ return b.score - a.score || a.i - b.i; });
  var prev = SPW.recs || (SP && SP.recs) || [];
  t.forEach(function(x){ var p = prev.find(function(y){ return y.t === x.t; }); if (p){ x.n = p.n; x.ok = p.ok !== false; } });
  /* nothing that ranks the topics changed: the order they were left in stays */
  var at = function(x){ return prev.findIndex(function(y){ return y.t === x.t; }); };
  if (prev.length === t.length && t.every(function(x){ var i = at(x); return i >= 0 && prev[i].score === x.score; })) t.sort(function(a, b){ return at(a) - at(b); });
  return t;
}
function spWhy(o, recs){
  var have = recs.filter(function(r){ return r.pct; }).sort(function(a, b){ return (b.score || 0) - (a.score || 0) || a.i - b.i; }), out = [];
  if (!have.length) return o.ex === 'MCCQE Part I' ? ['The MCC does not publish percentages by system, so this keeps the order you see. Reorder it with the arrows.'] : ['There are no published percentages for this exam, so reorder the list with the arrows to match how you want to work.'];
  var a = have[0], z = have[have.length - 1];
  out.push('Start with <b>' + esc(a.t) + '</b>. It is ' + esc(a.pct) + ' of the exam' + (SP_SRC[o.ex] ? ' per the ' + SP_SRC[o.ex] : '') + '.');
  if (have.length > 1) out.push('End with <b>' + esc(z.t) + '</b> (' + esc(z.pct) + '). It is lower yield, so it costs least if time runs short.');
  if ((o.weakAll || []).length) out.push('Your weaker areas moved up: ' + o.weakAll.map(esc).join(', ') + '.');
  if ((o.strongAll || []).length) out.push('Your strengths moved toward the end: ' + o.strongAll.map(esc).join(', ') + '.');
  if (o.mode === 'other' && o.modeNote && !spMixed(o)) out.push('The plan sets the topics and the daily count. Work through each day your way: ' + esc(o.modeNote) + '.');
  if (spMixed(o)) out.push('You chose random blocks. The plan gives a daily question count across all systems, and these numbers set the total.');
  if (o.forms) out.push('Your ' + o.forms + ' practice exam' + (o.forms === 1 ? '' : 's') + ' go after the question bank, one a day, never two on the same day.');
  return out;
}
function spStep2HTML(){
  var o = SPW.o, recs = SPW.recs, why = spWhy(o, recs), tot = recs.filter(function(r){ return r.ok; }).reduce(function(a, r){ return a + (+r.n || 0); }, 0);
  var h = spStepsHTML(2) + '<section class="panel sp"><h2>Here is what I would do</h2><p class="muted">' + esc(o.subject && o.subject !== 'All systems' && o.subject !== 'All subjects' ? o.subject + ', ' + o.ex : o.ex) + '</p>';
  h += '<ul class="spwhy">' + why.map(function(w){ return '<li>' + w + '</li>'; }).join('') + '</ul>';
  var sk = SPW.sort || 'rec', sorts = [['rec','Recommended'],['pct','Share of exam'],['t','Topic A to Z'],['n','Questions'],['ok','Accepted first']];
  h += '<div class="spsort" role="group" aria-label="Sort topics"><span class="muted sm">Sort by</span>' + sorts.map(function(x){ return '<button type="button" class="pill' + (sk === x[0] ? ' on' : '') + '" data-spsort="' + x[0] + '" aria-pressed="' + (sk === x[0]) + '">' + x[1] + '</button>'; }).join('') + '</div>';
  h += '<div class="sprecs"><div class="sprh"><span>Drag</span><span>Topic</span><span>Share of exam</span><span>Questions in your bank</span><span>Accept recommendation</span></div>';
  recs.forEach(function(r, i){
    h += '<div class="sprr' + (r.ok ? '' : ' off') + '" data-ri="' + i + '"><span class="spmv"><span class="spdrag" data-spdrag="' + i + '" title="Drag to reorder" aria-label="Drag to reorder"><i></i><i></i><i></i><i></i><i></i><i></i></span><b>' + (i + 1) + '</b></span>'
      + '<span class="spt">' + esc(r.t) + '</span><span class="sppct">' + (r.pct ? esc(r.pct) : '') + '</span>'
      + '<span><input class="inp spn" type="number" min="0" step="1" data-spn="' + i + '" value="' + esc(r.n) + '" placeholder="Number"' + (r.ok ? '' : ' disabled') + '></span>'
      + '<span class="spok"><button type="button" class="' + (r.ok ? 'on y' : '') + '" data-spok="' + i + '" data-v="1" aria-label="Accept recommendation">✓</button><button type="button" class="' + (r.ok ? '' : 'on n') + '" data-spok="' + i + '" data-v="0" aria-label="Leave out">✕</button></span></div>';
  });
  h += '</div><p class="sptot">Total: <b id="spTot">' + tot + '</b> questions</p>';
  h += '<label class="spfree">Want it different? Say it in your own words<textarea id="spNote" rows="3" placeholder="For example: start with cardio, put renal last, skip ethics">' + esc(SPW.note || '') + '</textarea></label>';
  h += '<p class="er" id="sperr"></p><div class="row"><button type="button" class="btn ghost" data-sp="back1">Back</button><span class="spacer"></span><button type="button" class="btn" data-sp="build">Build my plan</button></div></section>';
  return h;
}
/* which topics some plain words name, in the order they were said */
var SP_ALIAS = { cardio:'cardiovascular', cardiology:'cardiovascular', heart:'cardiovascular', gi:'gastrointestinal', kidney:'renal', neuro:'nervous', neurology:'nervous', psych:'behavioural', psychiatry:'behavioural', endo:'endocrine', heme:'blood', onc:'blood', pulm:'respiratory', lung:'respiratory', lungs:'respiratory', msk:'musculoskeletal', ortho:'musculoskeletal', derm:'skin', biostats:'biostatistics', ob:'obstetrics', gyn:'gynecology', repro:'reproductive' };
function spHits(recs, part){
  var hits = [], other = 0;
  part.split(/[\s\/]+/).forEach(function(w){
    w = w.replace(/[^a-z]/g, ''); if (!w) return; w = SP_ALIAS[w] || w;
    var r = recs.filter(function(x){ return x.t.toLowerCase().replace(/[^a-z ]/g, ' ').split(/\s+/).some(function(k){ return k.length > 3 && ['system','processes','special','senses','other','general'].indexOf(k) < 0 && k === w; }); });
    if (r.length){ if (!r.some(function(x){ return hits.indexOf(x) >= 0; })) hits.push(r[0]); }
    else if (['and','or','also','the','my','plus','system','questions'].indexOf(w) < 0) other++;
  });
  return { hits:hits, only:!other };
}
function spParts(note){ return String(note || '').toLowerCase().replace(/[\u2019]/g, "'").split(/[,.;\n]| then | but /).map(function(p){ return p.trim(); }).filter(Boolean); }
function spMixed(o){ return o.mode === 'random' || (o.mode === 'other' && /\b(random|mix|mixed|shuffled?)\b/i.test(o.modeNote || '') && !/\b(no|not|don'?t|never)\b/i.test(o.modeNote)); }
/* the strengths and weak spots typed in their own words join the ones ticked */
function spOwn(o, recs){
  var w = (o.weak || []).slice(), st = (o.strong || []).slice();
  spParts(o.swNote).forEach(function(p){
    var h = spHits(recs, p).hits, bad = /\b(weak|weaker|weakest|bad|worst|struggl\w*|hard|hate|behind|poor|trouble|difficult|confus\w*|more|need|not|isn't|don't)\b/.test(p), good = /\b(strong|stronger|strongest|good|great|best|comfortable|confident|easy|solid|fine)\b/.test(p);
    if (bad || good) h.forEach(function(r){ if (w.indexOf(r.t) < 0 && st.indexOf(r.t) < 0) (bad ? w : st).push(r.t); });
  });
  o.weakAll = w; o.strongAll = st;
}
/* plain-words changes: "start with X", "X last", "skip X and Y", "do not skip X", "no more than 20 X". What is not understood is handed back. */
function spNote(recs, note){
  var unread = [], was = '', front = 0, top = 0;
  spParts(note).forEach(function(part){
    var f = spHits(recs, part), num = /\b(?:no more than|at most|max(?:imum)?|only|up to|limit)\b\D{0,20}(\d+)/.exec(part) || /\b(\d+)\b\D{0,20}\b(?:max|at most|only)\b/.exec(part), act = '';
    if (/\b(?:don'?t|do not|never|not)\s+(?:want to\s+)?(?:skip|remove|drop|leave out|cut)\b/.test(part)) act = 'keep';
    else if (num) act = 'cap';
    else if (/\b(skip|remove|drop|without|leave out|cut)\b/.test(part) || /\bno\b(?! (?:more|less|fewer))/.test(part)) act = 'skip';
    else if (/\b(last|end|finish)\b/.test(part)) act = 'last';
    else if (/\b(first|start|begin)\b/.test(part)) act = 'first';
    else if (f.only) act = was;   // "skip skin, immune" carries the word on
    if (!f.hits.length || !act){ unread.push(part); return; }
    was = act; if (num) top = +num[1];
    f.hits.forEach(function(hit){
      if (act === 'keep') hit.ok = true;
      else if (act === 'skip') hit.ok = false;
      else if (act === 'cap') hit.n = Math.min(+hit.n || 0, top);
      else { recs.splice(recs.indexOf(hit), 1); if (act === 'last') recs.push(hit); else recs.splice(front++, 0, hit); }
    });
  });
  return { recs:recs, unread:unread };
}
function spApplyNote(recs, note){ return spNote(recs, note).recs; }

/* ---------- step 3: build the days ---------- */
function spBuild(o, recs, formsDone){
  var start = spDate(o.start), exam = spDate(o.exam), days = [];
  for (var d = new Date(start); d < exam; d.setDate(d.getDate() + 1)) days.push({ date:spIso(d), study:o.week[d.getDay()] });
  var study = days.filter(function(x){ return x.study; });
  formsDone = formsDone || 0;   // practice exams already written, when the rest of a plan is moved
  var forms0 = Math.max(0, (o.forms || 0) - formsDone), review0 = o.review || 0;
  var review = Math.min(review0, Math.max(0, study.length - 1)), forms = Math.min(forms0, Math.max(0, study.length - review - 1));
  var keep = recs.filter(function(r){ return r.ok && +r.n > 0; }), total = keep.reduce(function(a, r){ return a + (+r.n); }, 0);
  var qDays = study.length - review - forms, warn = '';
  if (qDays < 1){ qDays = 0; warn = 'There are not enough study days for this. Move the exam date, add study days, or use fewer practice exams.'; }
  /* even split in fives, never a pile-up on the last day */
  var units = Math.ceil(total / 5), baseU = qDays ? Math.floor(units / qDays) : 0, extraU = qDays ? units - baseU * qDays : 0;
  var per = qDays ? (baseU + (extraU ? 1 : 0)) * 5 : 0;
  if (per > 120) warn = 'That is about ' + per + ' questions a day. Consider more study days or fewer questions.';
  var queue = keep.map(function(r){ return { t:r.t, n:+r.n }; }), remaining = total, fi = 0;
  study.forEach(function(x, i){
    if (i < qDays){
      var n = Math.min(remaining, (baseU + (i < extraU ? 1 : 0)) * 5); remaining -= n; x.kind = 'q'; x.n = n;
      if (spMixed(o) || !queue.length) x.what = n + ' mixed questions, random and timed';
      else {
        var parts = [], need = n;
        while (need > 0 && queue.length){ var q = queue[0], take = Math.min(q.n, need); parts.push(take + ' ' + q.t); q.n -= take; need -= take; if (!q.n) queue.shift(); }
        x.what = parts.join(', ');
      }
      if (!n){ x.kind = 'rest'; x.what = 'Catch up or rest'; }
    } else if (i < qDays + forms){ fi++; x.kind = 'form'; x.what = 'Practice exam ' + (formsDone + fi) + ', then review every question'; }
    else { x.kind = 'review'; x.what = 'Review only: misses, flagged topics, light questions'; }
  });
  days.forEach(function(x){ if (!x.study){ x.kind = 'off'; x.what = 'Day off'; } });
  if (forms < forms0) warn = (warn ? warn + ' ' : '') + (forms ? 'Only ' + forms + ' of your ' + forms0 + ' practice exams fit' : 'None of your ' + forms0 + ' practice exams fit') + ' before the exam. Add study days or cut the review days.';
  return { o:o, recs:recs, note:SPW ? SPW.note : '', days:days, warn:warn, per:per, total:total, built:spIso(new Date()), log:{} };
}

/* what is done stays done, and everything else is laid out again from today. Used when a plan is shifted and when it is edited. */
function spMove(o, all, note){
  var today = spIso(new Date()), from = today, keepLog = {}, start = o.start;
  if (SP.log[today]){ var nx = new Date(); nx.setDate(nx.getDate() + 1); from = spIso(nx); }   // a day already checked in stays as it is
  Object.keys(SP.log).forEach(function(d){ if (d < from) keepLog[d] = SP.log[d]; });
  var past = SP.days.filter(function(x){ return x.date < from; }), doneN = spDone(), recs = all.map(function(r){ return Object.assign({}, r); });
  /* the questions already done come off the topic they were done in. Mixed days name no topic, so theirs come off the front of the order. */
  var by = spDoneBy(); doneN = by[''] || 0;
  recs.forEach(function(r){ if (r.ok && +r.n) r.n = Math.max(0, +r.n - (by[r.t] || 0)); });
  recs.forEach(function(r){ if (!r.ok || !(+r.n)) return; var take = Math.min(+r.n, doneN); r.n = +r.n - take; doneN -= take; });
  var fDone = past.filter(function(x){ return x.kind === 'form' && keepLog[x.date] === 'done'; }).length;
  o.start = start > from ? start : from; SPW = { note:note };
  var nu = spBuild(o, recs, fDone), gap = [];
  for (var d = spDate(from); past.length && spIso(d) < o.start; d.setDate(d.getDate() + 1)) gap.push({ date:spIso(d), study:false, kind:'off', what:'Day off' });   // a later start leaves days off in between
  /* what was not done on a past day has moved forward, so that day keeps only what was done */
  past = past.map(function(x){ if (x.kind === 'form' && keepLog[x.date] !== 'done') return Object.assign({}, x, { kind:'rest', what:'Moved to later days' }); if (x.kind !== 'q') return x; var s = keepLog[x.date], n = s === 'done' ? x.n : s === 'half' ? Math.round(x.n / 2) : 0; if (n) keepLog[x.date] = 'done'; return Object.assign({}, x, { n:n, what:n ? x.what : 'Moved to later days' }); });
  nu.days = past.concat(gap, nu.days); nu.log = keepLog; nu.o.start = past.length ? SP.o.start : start; nu.recs = all; nu.total = nu.days.reduce(function(a, x){ return a + (x.kind === 'q' ? x.n || 0 : 0); }, 0); nu.at = {}; nu.made = Date.now();
  return nu;
}

/* ---------- the saved plan ---------- */
function spDone(){ var n = 0; if (!SP) return 0; SP.days.forEach(function(x){ var s = SP.log[x.date]; if (x.kind === 'q' && s) n += s === 'done' ? x.n : s === 'half' ? Math.round(x.n / 2) : 0; }); return n; }
/* questions done in each topic, read from the days that were checked in ('' is mixed work) */
function spDoneBy(){
  var by = {};
  SP.days.forEach(function(x){
    var s = SP.log[x.date], left = x.kind !== 'q' || !s ? 0 : s === 'done' ? x.n : s === 'half' ? Math.round(x.n / 2) : 0; if (!left) return;
    x.what.split(/, (?=\d+ )/).forEach(function(p){ var m = /^(\d+) ([\s\S]+)$/.exec(p), t = !m || /^mixed questions/.test(m[2]) ? '' : m[2], n = Math.min(left, m ? +m[1] : left); by[t] = (by[t] || 0) + n; left -= n; });
  });
  return by;
}
function spStats(){
  var today = spIso(new Date()), q = SP.days.filter(function(x){ return x.kind === 'q'; });
  var total = q.reduce(function(a, x){ return a + x.n; }, 0), due = q.filter(function(x){ return x.date < today; }).reduce(function(a, x){ return a + x.n; }, 0), done = spDone();
  var left = Math.max(0, total - done), daysLeft = q.filter(function(x){ return x.date >= today; }).length;
  var forms = SP.days.filter(function(x){ return x.kind === 'form'; }), formsDone = forms.filter(function(x){ return SP.log[x.date] === 'done'; }).length;
  var checks = SP.days.filter(function(x){ return x.date < today && x.kind !== 'off'; }), hit = checks.filter(function(x){ return SP.log[x.date] === 'done' || SP.log[x.date] === 'half'; }).length;
  var streak = 0; for (var i = SP.days.length - 1; i >= 0; i--){ var x = SP.days[i]; if (x.date >= today || x.kind === 'off') continue; if (SP.log[x.date] === 'done') streak++; else break; }
  var diff = done - due, status = diff >= 0 ? (diff >= 20 ? 'Ahead' : 'On track') : 'Behind';
  return { today:today, total:total, due:due, done:done, left:left, need:daysLeft ? Math.ceil(left / daysLeft / 5) * 5 : 0, daysLeft:daysLeft, forms:forms.length, formsDone:formsDone, rate:checks.length ? Math.round(hit / checks.length * 100) : null, streak:streak, diff:diff, status:status };
}
function spPlanHTML(){
  var o = SP.o, S = spStats(), toExam = Math.max(0, Math.round((spDate(o.exam) - spDate(S.today)) / 86400000));
  var t = SP.days.find(function(x){ return x.date === S.today; });
  var h = '<section class="panel sp"><div class="sphd"><div><h2>' + esc(o.subject && !/^All /.test(o.subject) ? o.subject + ', ' : '') + esc(o.ex) + '</h2><p class="muted sm">' + toExam + ' day' + (toExam === 1 ? '' : 's') + ' to go. Exam on ' + esc(spNice(o.exam)) + (o.bank ? '. ' + esc(o.bank) : '') + '.</p></div>'
    + '<div class="row"><button type="button" class="btn ghost sm" data-sp="edit">Edit my plan</button><button type="button" class="btn ghost sm" data-sp="delask">Delete</button></div></div>';
  if (SPW && SPW.delAsk) h += '<div class="spdel"><span>Delete this plan and its check-ins? This cannot be undone.</span><button type="button" class="btn sm danger" data-sp="del">Delete plan</button><button type="button" class="btn ghost sm" data-sp="delno">Keep it</button></div>';
  if (SP.warn) h += '<p class="spwarn">' + esc(SP.warn) + '</p>';
  h += '<div class="spstatus s-' + S.status.replace(' ', '').toLowerCase() + '"><b>' + S.status + '</b><span>' + (S.diff < 0 ? Math.abs(S.diff) + ' questions behind where the plan expected by today.' : S.diff > 0 ? S.diff + ' questions ahead of the plan.' : 'Exactly where the plan expected.') + (S.left ? ' To finish on time: about ' + S.need + ' a day for the ' + S.daysLeft + ' question day' + (S.daysLeft === 1 ? '' : 's') + ' left.' : '') + '</span></div>';
  h += '<div class="spstats"><div><b>' + numHTML('spd', S.done) + '</b><span>of ' + S.total + ' questions done</span></div><div><b>' + S.formsDone + ' of ' + S.forms + '</b><span>practice exams done</span></div><div><b>' + (S.rate == null ? '–' : numHTML('spr', S.rate) + '%') + '</b><span>days checked in</span></div><div><b>' + numHTML('sps', S.streak) + '</b><span>day streak</span></div></div>';
  h += '<div class="spbar"><i style="width:' + (S.total ? Math.min(100, Math.round(S.done / S.total * 100)) : 0) + '%"></i></div>';
  if (t) h += '<div class="sptoday"><span class="splab">Today</span><b>' + esc(t.what) + '</b>' + (t.kind === 'off' ? '' : spCheckHTML(t)) + '</div>';
  if (S.diff < 0) h += '<div class="spshift"><span>Missed some days? Shift the rest of the plan down from today, keeping the same questions.</span><button type="button" class="btn sm" data-sp="shift">Shift the plan</button></div>';
  if (SP.note){ var un = spNote(SP.recs.map(function(r){ return Object.assign({}, r); }), SP.note).unread; h += '<p class="muted sm">Your note: ' + esc(SP.note) + (un.length ? '<br>Not used in the plan: ' + esc(un.join(', ')) + '. Try words like start with, last, skip or a number.' : '') + '</p>'; }
  h += '</section><section class="panel sp"><h2>Day by day</h2><div class="sptbl"><table><thead><tr><th>Day</th><th class="n" aria-label="Questions">Q<i>uestions</i></th><th>Topic</th><th>Check in</th></tr></thead><tbody>';
  SP.days.forEach(function(x){
    h += '<tr class="k-' + x.kind + (x.date === S.today ? ' now' : '') + (x.date < S.today ? ' past' : '') + '"><td>' + esc(spNice(x.date)) + '</td><td class="n">' + (x.kind === 'q' ? x.n : '') + '</td><td>' + esc(spTopic(x)) + '</td><td>' + (x.kind === 'off' ? '' : spCheckHTML(x)) + '</td></tr>';
  });
  if (SP.o && SP.o.exam) h += '<tr class="k-examday"><td>' + esc(spNice(SP.o.exam)) + '</td><td class="n"></td><td>Exam day' + (SP.o.ex ? ': ' + esc(SP.o.subject ? SP.o.subject : SP.o.ex) : '') + '. Good luck.</td><td></td></tr>';
  return h + '</tbody></table></div></section>';
}
/* the topic without its count, which has its own column. A day with two topics keeps each count beside its topic. */
function spTopic(x){
  if (x.kind !== 'q') return x.what;
  var p = x.what.split(/, (?=\d+ )/).map(function(t){ return /^(\d+) ([\s\S]+)$/.exec(t); });
  if (p.some(function(m){ return !m; })) return x.what;
  if (p.length === 1) return p[0][2].charAt(0).toUpperCase() + p[0][2].slice(1);
  return p.map(function(m){ return m[2] + ' (' + m[1] + ')'; }).join(', ');
}
function spCheckHTML(x){
  var s = SP.log[x.date] || '';
  return '<span class="spchk">' + [['done','✓','Done'],['half','½','Half done'],['miss','✕','Missed']].map(function(k){ return '<button type="button" class="' + k[0] + (s === k[0] ? ' on' : '') + '" data-spd="' + x.date + '" data-sps="' + k[0] + '" title="' + k[2] + '" aria-label="' + k[2] + '">' + k[1] + '</button>'; }).join('') + '</span>';
}

/* ---------- shared bits ---------- */
function spStepsHTML(n){
  return '<ol class="spsteps">' + ['Basics','Topics','Plan'].map(function(s, i){ return '<li class="' + (i + 1 < n ? 'done' : i + 1 === n ? 'on' : '') + '"><b>' + (i + 1) + '</b>' + s + '</li>'; }).join('') + '</ol>';
}
function spCookHTML(lines){
  return '<section class="panel sp spcook"><div class="spcookic"><i></i><i></i><i></i></div><ul>' + lines.map(function(l, i){ return '<li style="animation-delay:' + (i * 0.55) + 's">' + esc(l) + '</li>'; }).join('') + '</ul></section>';
}
function spCook(lines, then){
  if (SP){ then(); renderStage(); window.scrollTo(0, 0); return; }   // changing a plan has nothing to wait for
  SPW.cooking = lines; renderStage(); window.scrollTo(0, 0);
  setTimeout(function(){ SPW.cooking = null; then(); renderStage(); window.scrollTo(0, 0); }, 600 + lines.length * 550);
}
function spPreviewHTML(){
  var demo = [['Mon','25','Cardiology: heart failure, arrhythmias','✓'],['Tue','25','Pulmonology: asthma, COPD, PE','½'],['Wed','25','Gastroenterology: GI bleed, pancreatitis',''],['Thu','25','Nephrology: AKI, sodium and potassium',''],['Fri','','Practice exam 1, then review every question',''],['Sat','','Review only: misses and flagged topics','']];
  return '<section class="panel sp sppre"><h2>Build a QBank planner that keeps you honest</h2><p class="muted">Tell it how many qbank questions and practice exams you have, and the days off you want each week. Get a full day by day breakdown. It also suggests a topic order and shows if you are on track.</p>'
    + '<p class="spexlab">Example plan</p><div class="sppreview" aria-hidden="true"><div class="spstatus s-ontrack"><b>On track</b><span>To finish on time: about 25 a day.</span></div><div class="sptbl"><table><tbody>' + demo.map(function(d){ return '<tr><td>' + d[0] + '</td><td class="n">' + d[1] + '</td><td>' + d[2] + '</td><td>' + (d[3] ? '<span class="spchk"><button class="' + (d[3] === '✓' ? 'done' : 'half') + ' on">' + d[3] + '</button></span>' : '') + '</td></tr>'; }).join('') + '</tbody></table></div></div>'
    + '<div class="row"><button type="button" class="btn" data-go="account">Sign in to build yours</button></div></section>';
}
function scheduleHTML(){
  if (SPW && SPW.cooking) return spCookHTML(SPW.cooking);
  if (SPW && SPW.step === 1) return spStep1HTML();
  if (SPW && SPW.step === 2) return spStep2HTML();
  if (SP) return spPlanHTML();
  SPW = { step:1, o:{ week:[true,true,true,true,true,true,true], start:'' } };
  return spStep1HTML();
}

document.addEventListener('click', function(e){
  var c = e.target.closest('[data-spd]');
  if (c && SP){ var d = c.dataset.spd, s = c.dataset.sps; SP.log[d] = SP.log[d] === s ? '' : s; (SP.at = SP.at || {})[d] = Date.now(); spSave(); renderStage(); return; }
  var so = e.target.closest('[data-spsort]');
  if (so && SPW){ spSync2(); var k = so.dataset.spsort, r0 = SPW.recs, mid = function(x){ return +x.mid || 0; };
    var f = { rec:function(a, b){ return (b.score || 0) - (a.score || 0) || a.i - b.i; }, pct:function(a, b){ return mid(b) - mid(a) || a.i - b.i; },
      t:function(a, b){ return a.t.localeCompare(b.t); }, n:function(a, b){ return (+b.n || 0) - (+a.n || 0) || mid(b) - mid(a); }, ok:function(a, b){ return (b.ok ? 1 : 0) - (a.ok ? 1 : 0) || (b.score || 0) - (a.score || 0); } }[k];
    if (f){ r0.sort(f); SPW.sort = k; renderStage(); } return; }
  var mv = e.target.closest('[data-spmv]');
  if (mv && SPW){ spSync2(); var i = +mv.dataset.spmv, j = i + (+mv.dataset.d), r = SPW.recs; if (j < 0 || j >= r.length) return; var t = r[i]; r[i] = r[j]; r[j] = t; SPW.sort = ''; renderStage(); return; }
  var ok = e.target.closest('[data-spok]');
  if (ok && SPW){ spSync2(); SPW.recs[+ok.dataset.spok].ok = ok.dataset.v === '1'; renderStage(); return; }
  var b = e.target.closest('[data-sp]'); if (!b) return;
  var k = b.dataset.sp;
  if (k === 'edit'){ SPW = { step:1, o:Object.assign({}, SP.o), recs:SP.recs, note:SP.note }; renderStage(); window.scrollTo(0, 0); }
  else if (k === 'cancel'){ SPW = null; renderStage(); }
  else if (k === 'back1'){ spSync2(); SPW.step = 1; renderStage(); window.scrollTo(0, 0); }
  else if (k === 'delask'){ SPW = { delAsk:true }; renderStage(); }
  else if (k === 'delno'){ SPW = null; renderStage(); }
  else if (k === 'del'){ SP = null; SPW = null; lsSet('sr_plan_gone', Date.now()); lsSet(spKey(), null); if (SR.user && SR.sb){ spDue(true); spSend(); } renderStage(); }
  else if (k === 'build'){
    spSync2();
    var er = document.getElementById('sperr');
    SPW.recs = spApplyNote(SPW.recs, SPW.note);
    if (!SPW.recs.some(function(r){ return r.ok && +r.n > 0; })){ er.textContent = 'Add how many questions your bank has for at least one topic you are keeping.'; return; }
    spCook(['Counting your study days', 'Spreading ' + SPW.recs.filter(function(r){ return r.ok; }).reduce(function(a, r){ return a + (+r.n || 0); }, 0) + ' questions in even blocks of five', 'Putting practice exams after the question bank', 'Saving the last days for review'], function(){
      var same = SP && SP.o && SP.o.ex === SPW.o.ex && SP.o.subject === SPW.o.subject && spDone() + SP.days.filter(function(x){ return x.kind === 'form' && SP.log[x.date] === 'done'; }).length > 0;   // work already checked in on this exam
      SP = same ? spMove(SPW.o, SPW.recs, SPW.note) : spBuild(SPW.o, SPW.recs); if (!same){ SP.log = {}; SP.at = {}; SP.made = Date.now(); } SPW = null; spSave();
    });
  }
  else if (k === 'shift'){
    var nu = spMove(Object.assign({}, SP.o), SP.recs, SP.note);
    SP = nu; SPW = null; spSave(); renderStage();
  }
});
function spSync2(){
  if (!SPW || SPW.step !== 2) return;
  document.querySelectorAll('[data-spn]').forEach(function(inp){ SPW.recs[+inp.dataset.spn].n = inp.value.trim() === '' ? '' : Math.min(20000, Math.max(0, Math.round(+inp.value) || 0)); });
  var n = document.getElementById('spNote'); if (n) SPW.note = n.value.trim();
}
document.addEventListener('input', function(e){
  if (e.target && e.target.dataset && e.target.dataset.spn != null && SPW && SPW.recs){
    SPW.recs[+e.target.dataset.spn].n = e.target.value;
    var t = document.getElementById('spTot'); if (t) t.textContent = SPW.recs.filter(function(r){ return r.ok; }).reduce(function(a, r){ return a + (+r.n || 0); }, 0);
  }
});
document.addEventListener('change', function(e){
  var id = e.target && e.target.id;
  if (!SPW || SPW.step !== 1) return;
  if (id === 'spEx' || id === 'spSub'){
    var prevEx = SPW.o.ex, d = spRead1();
    if (id === 'spEx' && d.ex === prevEx && !(SP_EXAMS[d.ex] && spMatchSub(d.ex, d.exRaw) && spMatchSub(d.ex, d.exRaw) !== d.subject)){ SPW.o = d; return; }
    if (id === 'spEx'){ d.subject = spMatchSub(d.ex, d.exRaw); d.subSel = d.subject; d.strong = []; d.weak = []; var subs = SP_EXAMS[d.ex] ? Object.keys(SP_EXAMS[d.ex]) : []; if (subs.length === 1) d.subject = subs[0]; }
    else { d.strong = []; d.weak = []; }
    SPW.o = d; SPW.recs = null; renderStage();
    if (d.subSel === 'other'){ var y = document.getElementById('spSub'); if (y) y.value = 'other'; document.getElementById('spSubOtherL').hidden = false; }
  }
  if (e.target.name === 'spMode'){ var l = document.getElementById('spModeOtherL'); if (l) l.hidden = e.target.value !== 'other'; }
});
document.addEventListener('submit', function(e){
  if (!e.target || e.target.id !== 'spform') return;
  e.preventDefault();
  var o = spRead1(), er = document.getElementById('sperr');
  [].forEach.call(e.target.querySelectorAll('.spbad'), function(x){ x.classList.remove('spbad'); });
  var bad = [], msg = [];
  function mark(id, m){ var x = document.getElementById(id); if (x){ (x.closest('.spweek') || x).classList.add('spbad'); bad.push(x); } msg.push(m); }
  if (!o.ex) mark('spEx', 'the exam');
  if (o.ex && SP_EXAMS[o.ex] && !o.subject) mark(((document.getElementById('spSub') || {}).value === 'other') ? 'spSubOther' : 'spSub', 'the subject');
  var lim = new Date(); lim.setFullYear(lim.getFullYear() + 2);
  if (!o.exam) mark('spExam', 'your exam date');
  else if (o.exam <= spIso(new Date())) mark('spExam', 'an exam date that is still to come');
  else if (o.exam > spIso(lim)) mark('spExam', 'an exam date within two years');
  else if (o.start && (Date.parse(o.exam) - Date.parse(o.start)) / 864e5 > 1000) mark('spStart', 'a start date closer to the exam');
  else if (o.start && o.exam <= o.start){ mark('spExam', 'an exam date after the start date'); document.getElementById('spStart').classList.add('spbad'); }
  if (!o.week.some(Boolean)){ var wk = document.querySelector('.spweek'); if (wk){ wk.classList.add('spbad'); bad.push(wk); } msg.push('at least one study day'); }
  if (msg.length){ er.textContent = 'Still needed: ' + msg.join(', ') + '.'; try { bad[0].scrollIntoView({ block:'center', behavior:'smooth' }); if (bad[0].focus) bad[0].focus({ preventScroll:true }); } catch(z){} return; }
  SPW.o = o;
  spCook(['Reading the ' + (SP_SRC[o.ex] || 'exam') + (SP_SRC[o.ex] ? '' : ' outline'), (o.weak || []).length || (o.strong || []).length ? 'Weighing your strengths and weak spots' : 'Ranking topics by share of the exam', 'Lining up high yield first, low yield last'], function(){ SPW.recs = spRecommend(o); SPW.step = 2; });
});

/* Drag a topic by its handle to reorder. Works with mouse and touch. */
var spDrag = null;
document.addEventListener('pointerdown', function(e){
  var hd = e.target.closest && e.target.closest('[data-spdrag]'); if (!hd || !SPW || !SPW.recs) return;
  e.preventDefault(); spSync2();
  var row = hd.closest('.sprr'); spDrag = { row:row, box:row.parentNode, id:e.pointerId };
  row.classList.add('dragging'); try { hd.setPointerCapture(e.pointerId); } catch(_){}
});
document.addEventListener('pointermove', function(e){
  if (!spDrag || e.pointerId !== spDrag.id) return; e.preventDefault();
  var rows = [].slice.call(spDrag.box.querySelectorAll('.sprr')).filter(function(r){ return r !== spDrag.row; });
  var after = rows.find(function(r){ var b = r.getBoundingClientRect(); return e.clientY < b.top + b.height / 2; });
  if (after) spDrag.box.insertBefore(spDrag.row, after); else spDrag.box.appendChild(spDrag.row);
  var b = spDrag.box.getBoundingClientRect(); if (e.clientY < 60) window.scrollBy(0, -12); else if (e.clientY > window.innerHeight - 60) window.scrollBy(0, 12);
}, { passive:false });
function spDrop(e){
  if (!spDrag || (e && e.pointerId !== spDrag.id)) return;
  var ord = [].slice.call(spDrag.box.querySelectorAll('.sprr')).map(function(r){ return +r.dataset.ri; });
  spDrag.row.classList.remove('dragging'); spDrag = null;
  var r = SPW.recs; SPW.recs = ord.map(function(i){ return r[i]; }); SPW.sort = ''; renderStage();
}
document.addEventListener('pointerup', spDrop); document.addEventListener('pointercancel', spDrop);


document.addEventListener('input', function(e){ var t = e.target; if (!t || !t.closest || !t.closest('#spform')) return; t.classList.remove('spbad'); var w = t.closest('.spweek'); if (w) w.classList.remove('spbad'); });
document.addEventListener('change', function(e){ var t = e.target; if (!t || !t.closest || !t.closest('#spform')) return; t.classList.remove('spbad'); var w = t.closest('.spweek'); if (w) w.classList.remove('spbad'); });
/* a click anywhere in a date box opens the calendar, not just on the icon */
/* Our own calendar for the date boxes, months turn left and right. Typing a date still works.
   On a touch screen the phone's own picker opens instead. */
var spCal = null, spFine = function(){ return matchMedia('(hover:hover) and (pointer:fine)').matches; }, spIsDate = function(t){ return t && t.tagName === 'INPUT' && t.type === 'date'; };
function spCalClose(){ if (spCal){ spCal.box.remove(); spCal = null; } }
function spCalDraw(){
  var c = spCal, y = c.m.getFullYear(), m = c.m.getMonth(), today = spIso(new Date()), val = c.inp.value, h = '';
  var arw = function(n, d, name){ return '<button type="button" data-calm="' + n + '" aria-label="' + name + '"><svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + d + '"/></svg></button>'; };
  h += '<div class="spcal-h">' + arw(-1, 'M15 5l-7 7 7 7', 'Previous month') + '<b aria-live="polite">' + c.m.toLocaleDateString('en-US', { month:'long', year:'numeric' }) + '</b>' + arw(1, 'M9 5l7 7-7 7', 'Next month') + '</div><div class="spcal-g">';
  ['S','M','T','W','T','F','S'].forEach(function(d){ h += '<i aria-hidden="true">' + d + '</i>'; });
  for (var b = 0; b < c.m.getDay(); b++) h += '<span></span>';
  for (var d = 1, n = new Date(y, m + 1, 0).getDate(); d <= n; d++){
    var x = new Date(y, m, d), iso = spIso(x);
    h += '<button type="button" data-cald="' + iso + '" aria-label="' + x.toLocaleDateString('en-US', { weekday:'long', month:'long', day:'numeric', year:'numeric' }) + '" aria-pressed="' + (iso === val) + '"' + (iso === today ? ' class="now"' : '') + '>' + d + '</button>';
  }
  c.box.innerHTML = h + '</div>';
}
function spCalMonth(v){ var d = /^\d{4}-\d\d-\d\d$/.test(v) && +v.slice(0, 4) > 1999 ? spDate(v) : new Date(); return new Date(d.getFullYear(), d.getMonth(), 1); }
function spCalOpen(inp){
  if (spCal && spCal.inp === inp) return;
  spCalClose();
  var box = document.createElement('div'); box.className = 'spcal'; box.setAttribute('role', 'dialog'); box.setAttribute('aria-label', 'Choose a date');
  spCal = { inp:inp, box:box, m:spCalMonth(inp.value) }; spCalDraw(); document.body.appendChild(box);
  var r = inp.getBoundingClientRect(), up = r.bottom + 330 > innerHeight && r.top > 330;
  box.style.left = Math.max(8, Math.min(r.left, document.documentElement.clientWidth - box.offsetWidth - 8)) + scrollX + 'px';
  box.style.top = (up ? r.top - box.offsetHeight - 6 : r.bottom + 6) + scrollY + 'px';
}
function spCalPick(v){ var i = spCal.inp; spCalClose(); i.value = v; ['input', 'change'].forEach(function(n){ i.dispatchEvent(new Event(n, { bubbles:true })); }); i.focus(); }
document.addEventListener('click', function(e){
  var t = e.target;
  if (spIsDate(t)){ if (spFine()){ e.preventDefault(); spCalOpen(t); } else if (typeof t.showPicker === 'function'){ try { t.showPicker(); } catch(z){} } return; }
  if (!spCal || !t.closest) return;
  var mv = t.closest('[data-calm]'), dy = t.closest('[data-cald]');
  if (mv){ var n = mv.dataset.calm; spCal.m = new Date(spCal.m.getFullYear(), spCal.m.getMonth() + +n, 1); spCalDraw(); spCal.box.querySelector('[data-calm="' + n + '"]').focus(); }
  else if (dy) spCalPick(dy.dataset.cald);
});
document.addEventListener('pointerdown', function(e){ if (spCal && e.target !== spCal.inp && !spCal.box.contains(e.target)) spCalClose(); });
document.addEventListener('focusin', function(e){ if (spCal && e.target !== spCal.inp && !spCal.box.contains(e.target)) spCalClose(); });
document.addEventListener('input', function(e){ if (spCal && e.target === spCal.inp){ if (spCal.inp.value) spCal.m = spCalMonth(spCal.inp.value); spCalDraw(); } });
document.addEventListener('keydown', function(e){
  if (spIsDate(e.target) && spFine() && (e.key === ' ' || e.key === 'F4' || (e.altKey && e.key === 'ArrowDown'))){ e.preventDefault(); spCalOpen(e.target); (spCal.box.querySelector('[aria-pressed="true"]') || spCal.box.querySelector('.now') || spCal.box.querySelector('[data-cald]')).focus(); return; }
  if (!spCal) return;
  if (e.key === 'Escape'){ e.preventDefault(); e.stopPropagation(); var i = spCal.inp; spCalClose(); i.focus(); return; }
  var by = { ArrowLeft:-1, ArrowRight:1, ArrowUp:-7, ArrowDown:7 }[e.key], on = e.target.dataset && e.target.dataset.cald;
  if (by && on){ e.preventDefault(); var d = spDate(on); d.setDate(d.getDate() + by); spCal.m = new Date(d.getFullYear(), d.getMonth(), 1); spCalDraw(); spCal.box.querySelector('[data-cald="' + spIso(d) + '"]').focus(); }
}, true);

/* the exam is typed in the student's own words; known exams are recognized so the topic weights still apply */
function spMatchExam(t){
  var x = String(t || '').toLowerCase(); if (!x) return '';
  if (/mccqe|\bmcc\b|lmcc|qe ?1|qe ?i\b/.test(x)) return 'MCCQE Part I';
  if (/step ?2|\bck\b/.test(x)) return 'USMLE Step 2 CK';
  if (/step ?1/.test(x)) return 'USMLE Step 1';
  if (/shelf|nbme|clerkship|\b(im|ob|obgyn|ob\/gyn|peds|psych|fm|surg)\b|internal|surgery|pediatric|paediatric|obstet|gyn|psychiatr|family/.test(x)) return 'NBME shelf';
  return '';
}
function spMatchSub(ex, t){
  if (ex !== 'NBME shelf') return '';
  var x = String(t || '').toLowerCase();
  var map = [['Internal Medicine', /\bim\b|internal|medicine/], ['Surgery', /surg/], ['Pediatrics', /peds|pediatric|paediatric/], ['Obstetrics and Gynecology', /\bob|gyn|obstet/], ['Psychiatry', /psych/], ['Family Medicine', /\bfm\b|family/]];
  for (var i = 0; i < map.length; i++) if (map[i][1].test(x)) return map[i][0];
  return '';
}
