/* My Senior Resident, Statistics: the weakest topics, the links between mistakes, and the night-before review.
   Everything is counted on this device. The one AI step (exam topics and the links) runs only when the student presses the button. */
var FO = { busy:false, msg:'' };
var FO_SYS = [
  ['Cardiovascular', /cardi|heart|vascular/], ['Respiratory', /respir|pulm|lung/], ['Gastrointestinal', /gastro|hepat|liver|digest|biliar|\bgi\b/],
  ['Renal and urinary', /renal|kidney|urin|urolog|nephro|genitour/], ['Pregnancy and reproductive', /reproduc|obstet|gyn|pregnan|breast|\bob/],
  ['Endocrine', /endocr|metabol|diabet|thyroid/], ['Behavioural health', /psych|behav|mental|substance/], ['Nervous system', /neuro|nervous|brain/],
  ['Musculoskeletal', /musculo|ortho|rheum|bone|joint/], ['Skin', /skin|derm/], ['Infectious disease', /infect|microb/], ['Immune system', /immun|allerg/],
  ['Blood and cancer', /blood|hemat|haemat|oncol|lympho|cancer/],
  ['Biostatistics and ethics', /biostat|epidem|statist|ethic|safety/], ['Eyes, ears, nose and throat', /ophth|\beyes?\b|\bears?\b|\bent\b|otolar/], ['Multisystem', /multi|genetic|toxic|general/]
];
var FO_TIP = {
  triage:'Decide how sick the patient is before you read the choices.',
  localize:'Name the organ or site before you read the choices.',
  mechanism:'Say what is going on underneath in one line first.',
  discriminate:'Look for the one finding that splits the last two choices.',
  distractor:'Ask if the detail changes the answer. If it does not, drop it.',
  management:'Ask what has to happen first, not what happens eventually.',
  eliminate:'Rule a choice out with a line from the stem, not a feeling.',
  final:'Point to the line in the stem that rules out the runner-up.'
};
function foSys(t){
  t = String(t || '').trim(); if (!t) return '';
  var l = t.toLowerCase(), hit = FO_SYS.filter(function(s){ return s[1].test(l); })[0];
  return hit ? hit[0] : t.charAt(0).toUpperCase() + t.slice(1, 40);
}
function foOpt(q, k){ var o = (q.opts || []).filter(function(x){ return x.k === k; })[0]; return o ? String(o.t).split('\n')[0].slice(0, 110) : ''; }

/* which steps were missed on a question. Called once, when it is finished. */
function foLog(c){
  var slips = [];
  (c.steps || []).forEach(function(s, i){ var f = c.st.first[i]; if (f === undefined || f === 'good') return; var pk = s.opts[(c.st.pick1 || {})[i]]; slips.push({ k:s.skill || 'discriminate', q:String(s.q || '').slice(0, 160), p:pk ? String(pk.t).slice(0, 110) : '' }); });
  if (!slips.length) return;
  var log = lsGet('sr_miss_v1', []).filter(function(m){ return m.id !== c.id; });
  log.unshift({ id:c.id, src:c.src || '', num:c.num || '', qid:c.qid && !/^h/.test(c.qid) ? String(c.qid).slice(0, 20) : '', ts:Date.now(), slips:slips });
  lsSet('sr_miss_v1', log.slice(0, 200));
}

/* first sitting of every exam: the honest score, before any retry */
function foExams(){ return (typeof exams === 'undefined' ? [] : exams).filter(function(e){ return !e.inc && e.attempts && e.attempts.length; }).map(function(e){
  var a = e.attempts[e.attempts.length - 1];
  return { e:e, a:a, qs:e.qs.filter(function(q){ return q.ans && a.answers[q.n]; }) };
}).filter(function(x){ return x.qs.length; }); }
function foData(){
  var log = {}, rule = {}, ex = foExams(), done = {}, T = {}, misses = [], coached = {};
  lsGet('sr_miss_v1', []).forEach(function(m){ log[m.id] = m; if (m.src && m.num) coached[m.src + '|' + m.num] = 1; });
  pearls.forEach(function(p){ rule[p.id] = p.pearl; });
  function add(sys, miss){ if (!sys) return; var t = T[sys] = T[sys] || { t:sys, n:0, miss:0 }; t.n++; if (miss) t.miss++; }
  ex.forEach(function(x){
    if (x.qs.some(function(q){ return q.sys; })) done[x.e.title] = 1;
    x.qs.forEach(function(q){
      var bad = x.a.answers[q.n] !== q.ans; add(q.sys, bad);
      if (bad) misses.push({ ts:x.a.ts || 0, title:x.e.title + ', question ' + q.n, sys:q.sys || '', rule:q.rule || '', p:foOpt(q, x.a.answers[q.n]), g:foOpt(q, q.ans), stem:String(q.stem || '').replace(/\s+/g, ' ').slice(0, 260), slips:[], num:q.n, src:x.e.title, dup:!!coached[x.e.title + '|' + q.n] });
    });
  });
  hist.forEach(function(h){
    var sys = foSys(h.topic);
    if (!(h.src && done[h.src])) add(sys, !h.clean);   // a coached exam question already counts through its exam
    if (!h.clean) misses.push({ ts:h.ts || 0, title:h.title + ((log[h.id] || {}).qid ? ', QID ' + log[h.id].qid : (log[h.id] || {}).num ? ', question ' + log[h.id].num : ''), sys:sys, rule:rule[h.id] || '', qid:(log[h.id] || {}).qid || '', num:(log[h.id] || {}).num || '', slips:(log[h.id] || {}).slips || [] });
  });
  misses.sort(function(a, b){ return b.ts - a.ts; });
  var topics = Object.keys(T).map(function(k){ return T[k]; });
  /* the added 1 and 3 stop two unlucky questions from outranking a real weakness */
  var gaps = topics.filter(function(t){ return t.n >= 3 && t.miss >= 2; }).sort(function(a, b){ return (b.miss + 1) / (b.n + 3) - (a.miss + 1) / (a.n + 3); }).slice(0, 3);
  var skills = Object.keys(SKILLS).map(function(k){
    var s = stats.skills[k] || { n:0, ok:0 }, by = {};
    misses.forEach(function(m){ if (m.sys && m.slips.some(function(x){ return x.k === k; })) by[m.sys] = (by[m.sys] || 0) + 1; });
    return { k:k, miss:s.n - s.ok, n:s.n, by:Object.keys(by).sort(function(a, b){ return by[b] - by[a]; }).slice(0, 2) };
  }).filter(function(s){ return s.miss >= 2; }).sort(function(a, b){ return b.miss - a.miss; }).slice(0, 3);
  return { n:topics.reduce(function(a, t){ return a + t.n; }, 0), gaps:gaps, skills:skills, misses:misses, untagged:ex.some(function(x){ return x.qs.some(function(q){ return !q.sys; }); }) };
}
function foTip(d, sys){
  var c = {}; d.misses.forEach(function(m){ if (m.sys === sys) m.slips.forEach(function(s){ c[s.k] = (c[s.k] || 0) + 1; }); });
  var k = Object.keys(c).sort(function(a, b){ return c[b] - c[a]; })[0];
  return k && c[k] >= 2 ? 'Mostly ' + SKILLS[k].toLowerCase() + '. ' + FO_TIP[k] : 'Do your next 10 questions here, then read the rules you missed.';
}
function foRules(d, want, seen, max){
  var out = []; d.misses.forEach(function(m){ if (out.length < max && m.rule && !seen[m.rule] && want(m)){ seen[m.rule] = 1; out.push(m.rule); } }); return out;
}
function foCan(d){ return d.misses.length >= 5; }
function foLinksHTML(L){ return '<ul class="folist">' + L.map(function(l){ return '<li><b>' + esc(l.t) + '</b><small>' + l.n + ' mistakes</small><p>' + esc(l.d) + '</p>' + (l.fix ? '<p class="fofix">' + esc(l.fix) + '</p>' : '') + '</li>'; }).join('') + '</ul>'; }

function focusHTML(){
  var d = foData(), L = lsGet('sr_links_v1', null);
  var h = '<section class="panel" id="foGaps"><h2>Focus here next</h2>';
  if (d.gaps.length) h += '<p class="muted sm">Your weakest topics, by questions with at least one mistake.</p><ul class="folist">' + d.gaps.map(function(t){ return '<li><b>' + esc(t.t) + '</b><small>' + t.miss + ' of ' + t.n + ' missed</small><p>' + esc(foTip(d, t.t)) + '</p></li>'; }).join('') + '</ul>';
  else h += '<p class="muted">' + (d.n < 10 ? 'Your weakest topics show up here after about 10 questions.' : 'No topic stands out as weak yet.') + '</p>';
  h += '</section><section class="panel" id="foMiss"><h2>Your mistakes</h2>';
  if (!d.misses.length) return h + '<p class="muted">Nothing missed yet. Your repeat mistakes show up here.</p></section>';
  if (L && L.links && L.links.length) h += foLinksHTML(L.links);
  else if (d.skills.length) h += '<p class="muted sm">The steps you miss most.</p><ul class="folist">' + d.skills.map(function(s){ return '<li><b>' + esc(SKILLS[s.k]) + '</b><small>' + s.miss + ' times</small><p>' + (s.by.length ? 'Mostly in ' + esc(s.by.join(' and ')) + '. ' : '') + esc(FO_TIP[s.k]) + '</p></li>'; }).join('') + '</ul>';
  else h += '<p class="muted">No repeats yet. A mistake has to happen twice to show here.</p>';
  if (FO.msg) h += '<p class="er" role="status">' + esc(FO.msg) + '</p>';
  var fresh = !L || L.at !== foMark(d) || d.untagged, b = '';
  if (d.misses.some(function(m){ return m.rule; })) b += '<button type="button" class="btn" data-fo="night">Night-before review</button>';
  if (SR.user && foCan(d) && (fresh || FO.busy)) b += '<button type="button" class="btn ghost" data-fo="links"' + (FO.busy ? ' disabled' : '') + '>' + (FO.busy ? 'Reading your mistakes' : L ? 'Update the links' : 'Find the links') + '</button>';
  return h + (b ? '<div class="row">' + b + '</div>' : '') + '</section>';
}
function foMark(d){ return d.misses.length + ':' + (d.misses[0] ? d.misses[0].ts : 0); }

function nightHTML(){
  var d = foData(), L = lsGet('sr_links_v1', null), seen = {}, h = '';
  var ul = function(a){ return a.length ? '<ul>' + a.map(function(r){ return '<li>' + esc(r) + '</li>'; }).join('') + '</ul>' : ''; };
  if (L && L.links && L.links.length) h += '<h3>Watch for</h3>' + L.links.map(function(l){ return '<div class="nbr-b"><b>' + esc(l.t) + '</b><p>' + esc(l.fix || l.d) + '</p></div>'; }).join('');
  if (d.skills.length) h += '<h3>Steps you keep missing</h3>' + d.skills.map(function(s){
    return '<div class="nbr-b"><b>' + esc(SKILLS[s.k]) + '</b><p>' + esc(FO_TIP[s.k]) + '</p>' + ul(foRules(d, function(m){ return m.slips.some(function(x){ return x.k === s.k; }); }, seen, 2)) + '</div>'; }).join('');
  var tops = d.gaps.map(function(t){ return t.t; }); d.misses.forEach(function(m){ if (tops.length < 4 && m.sys && tops.indexOf(m.sys) < 0) tops.push(m.sys); });
  var r = tops.map(function(t){ var a = foRules(d, function(m){ return m.sys === t; }, seen, 3); return a.length ? '<div class="nbr-b"><b>' + esc(t) + '</b>' + ul(a) + '</div>' : ''; }).join('');
  if (r) h += '<h3>Rules you missed</h3>' + r;
  return '<div class="sheet nbr" role="dialog" aria-modal="true" aria-label="Night-before review" tabindex="-1"><button type="button" class="close" data-act="closemodal" aria-label="Close">×</button><h2>Night-before review</h2>' + h + '<button type="button" class="btn wide" data-act="closemodal">Done</button></div>';
}

/* ---------- the AI step: small model, short input, only on the button ---------- */
async function foTag(){
  var todo = []; foExams().forEach(function(x){ x.qs.forEach(function(q){ if (!q.sys) todo.push({ e:x.e, q:q, bad:x.a.answers[q.n] !== q.ans }); }); });
  todo = todo.slice(0, 200);
  for (var i = 0; i < todo.length; i += 40){
    var part = todo.slice(i, i + 40);
    var r = await sample('Sort these exam questions by topic. Output only JSON Lines, one object per question: {"i":number,"s":"topic"}. "s" is exactly one of: ' + FO_SYS.map(function(s){ return s[0]; }).join(' | ') + '. For questions marked MISSED add "r": the general rule to carry to the next question, one plain sentence of 18 words or fewer that never mentions this patient or an answer letter. No em dashes or semicolons.\n\n'
      + part.map(function(x, k){ return (k + 1) + (x.bad ? ' MISSED' : '') + '. ' + String(x.q.stem).replace(/\s+/g, ' ').slice(0, x.bad ? 500 : 260) + ' [Answer: ' + foOpt(x.q, x.q.ans) + ']'; }).join('\n'), { modelTier:'quick', feat:'other' });
    r.text.split('\n').forEach(function(l){ var o; try { o = JSON.parse(l.trim()); } catch(e){ return; } var x = o && part[o.i - 1]; if (!x || !o.s) return; x.q.sys = foSys(o.s); if (x.bad && o.r) x.q.rule = String(o.r).slice(0, 200); });
    saveExams();
  }
}
async function foFind(){
  if (FO.busy) return; FO.busy = true; FO.msg = ''; renderStage();
  try {
    await foTag();
    var d = foData(), list = d.misses.filter(function(m){ return !m.dup; }).slice(0, 60);
    var r = await sample('A medical student made the mistakes below on practice questions. Find what links them: the same thinking error or the same confusion showing up in different questions. Two questions merely sharing a topic is not a link. Use only what is listed, and never guess about the student.\n'
      + 'Output only JSON: {"links":[{"t":"name of the pattern, 6 words or fewer","d":"what keeps happening, one sentence of 25 words or fewer","fix":"what to do on the next question, one sentence of 18 words or fewer","ids":[1,4]}]}. At most 4 links, strongest first. "ids" are the mistake numbers that show it, at least 2. If nothing truly repeats, output {"links":[]}. Write to the student as "you". Plain words. No em dashes or semicolons. ' + SPELL[REGION] + '\n\n'
      + list.map(function(m, i){ return (i + 1) + '. ' + [m.sys, m.title].filter(Boolean).join(', ') + (m.g ? '. Chose: ' + m.p + '. Correct: ' + m.g : '') + m.slips.map(function(s){ return '. Missed step (' + SKILLS[s.k] + ')' + (s.q ? ': ' + s.q : '') + (s.p ? ' Chose: ' + s.p : ''); }).join('') + (m.rule ? '. Rule: ' + m.rule : ''); }).join('\n'), { modelTier:'quick', feat:'other' });
    var j = JSON.parse((r.text.match(/\{[\s\S]*\}/) || ['{}'])[0]);
    if (!Array.isArray(j.links)) throw { code:'empty' };
    var links = j.links.map(function(l){
      var ids = (Array.isArray(l.ids) ? l.ids : []).filter(function(x, i, a){ return a.indexOf(x) === i && list[x - 1]; });
      return { t:String(l.t || '').slice(0, 70), d:String(l.d || '').slice(0, 240), fix:String(l.fix || '').slice(0, 200), n:ids.length };
    }).filter(function(l){ return l.t && l.d && l.n >= 2; }).slice(0, 4);   // a link has to point at two real mistakes
    lsSet('sr_links_v1', { at:foMark(d), links:links });
    if (!links.length) FO.msg = 'No clear link between your mistakes yet. Try again after a few more questions.';
  } catch(e){ FO.msg = fullCopy(e) ? fullCopy(e) : e && e.code === 'rate_limited' ? 'You have reached today\'s limit. Try again tomorrow.' : 'That did not work. Try again in a moment.'; }
  FO.busy = false; if (view === 'review') renderStage();
}
document.addEventListener('click', function(ev){
  var b = ev.target.closest('[data-fo]'); if (!b) return;
  if (b.dataset.fo === 'links') foFind();
  else { openModal(nightHTML()); modalEl.querySelector('.sheet').focus(); }
  try { srTrack('click', b.dataset.fo === 'links' ? 'Find the links' : 'Night-before review'); } catch(e){}
});
/* exams load after the first draw, so a direct link to Statistics draws once more */
window.addEventListener('load', function(){ if (view === 'review') renderStage(); });
