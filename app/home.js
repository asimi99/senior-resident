/* ---------- the website pages: Home, How it works (with common questions), Pricing. The coach, exam and study plan are their own tabs. ---------- */
var TRIAL_NOTE = 'No charge today. Your card is charged ' + '$' + (window.SR_CONFIG || {}).PRICE_MONTH + ' ' + ((window.SR_CONFIG || {}).CURRENCY || 'CAD')
  + ' on day 8 unless you cancel before then, and each month after that until you cancel. Cancel anytime from Manage subscription in your account. One trial per person and per card.';
var SR_CHECKED = false;
SR.onAuth(function(){ SR_CHECKED = true; });
if (!SR.ready) SR_CHECKED = true;

var SITE_PAGES = ['home','how','pricing','support'];
function sitePage(){ return !EMBED && SITE_PAGES.indexOf(view) >= 0 ? view : ''; }
function showHome(){ return !!sitePage(); }
function homeTool(){ return !!SR.user || !!lsGet('sr_try', false); }
var CK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4L18 8"/></svg>';
function li(a){ return '<ul>' + a.map(function(x){ return '<li>' + CK + '<span>' + x + '</span></li>'; }).join('') + '</ul>'; }
function vidHTML(src, poster, title, sub){
  return '<section class="hm-sec hm-vid"><div class="hm-vidhd"><h2>' + title + '</h2>' + (sub ? '<p class="hm-sub">' + sub + '</p>' : '') + '</div>'
    + '<div class="hm-video" data-vid><video playsinline muted preload="metadata" poster="' + poster + '" src="' + src + '"></video><button type="button" class="vplay" aria-label="Play video"><svg viewBox="0 0 24 24" width="30" height="30"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg></button><button type="button" class="vsound" aria-label="Turn sound on">Tap for sound</button></div></section>';
}
function setupCardsHTML(){
  return '<div class="sp-grid">'
    + '<div class="sp-card"><h3>Install the extension</h3><p class="sub">Chrome, Edge, Brave or Arc on a computer</p><ol class="sp-steps">'
    + '<li>Open it on the Chrome Web Store</li><li>Click <b>Add to Chrome</b></li><li>Pin it from the puzzle piece in your toolbar</li><li>Open a question and click <b>Coach this question</b></li></ol>'
    + '<a class="btn" href="https://chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp" target="_blank" rel="noopener">Add to Chrome</a></div>'
    + '<div class="sp-card"><h3>Connect Anki</h3><p class="sub">Optional. Cards go straight to your own Anki</p><ol class="sp-steps">'
    + '<li>Install desktop Anki</li><li>In Anki, open <b>Tools</b>, <b>Add-ons</b>, <b>Get Add-ons</b></li><li>Paste <code>2055492159</code> and restart Anki</li><li>Keep Anki open and click <b>Yes</b> the first time</li></ol>'
    + '<p class="fine">Anki is a trademark of its owner. Not affiliated with Anki.</p></div></div>';
}
function cmpTableHTML(C){
  return ''
    + '<div class="hm-tblw"><table class="hm-cmpt"><thead><tr><th></th><th>Free</th><th>Resident</th><th>Chief</th></tr></thead><tbody>'
    + '<tr><td>Coached questions a month</td>' + '<td>' + C.FREE_MONTHLY + '</td>' + '<td>' + C.PRO_MONTHLY + '</td>' + '<td>' + C.CHIEF_MONTHLY + '</td>' + '</tr>'
    + '<tr><td>Most in one day</td>' + '<td>' + C.FREE_DAILY + '</td>' + '<td>' + C.PRO_DAILY + '</td>' + '<td>' + C.CHIEF_DAILY + '</td>' + '</tr>'
    + '<tr><td>Chrome side panel and web app</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Guided and Harder levels</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Study plan with daily check-ins</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Pearls after each question</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Hardest level at exam pace</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Narrowing from your cross-outs</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Page the attending</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Reasoning profile (where you lose points)</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>One tap Anki cards</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Image occlusion Anki cards</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Image occlusion boxed for you by AI</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Exam mode from any PDF</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Second chance review</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Answer keys and explanations for PDFs without them</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Question ID on Anki cards</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '</tbody></table></div>';
}
function homeHTML(){
  if (!SR_CHECKED) return '';
  var C = CFG, pg = sitePage(), h = '<div class="hm">';
  if (pg === 'home'){
    h += '<section class="hm-hero"><div>' + (C.BETA ? '<p class="hm-eye"><span class="hm-beta">Free beta</span></p>' : '')
      + '<h1>Get it right. <em>Know why.</em></h1>'
      + '<p class="hm-lede">A senior resident beside your question bank. One decision at a time, until the answer is yours.</p>'
      + '<p class="hm-fine">Works with any question bank, PDF or screenshot.</p></div>'
      + '<div class="hm-mock anim" aria-hidden="true"><div class="q"><span class="bar2">Question 14 of 20</span>'
    + '<p>A 19-year-old man has 18 hours of abdominal pain that <mark>began near the umbilicus and moved to the right lower quadrant</mark>. Temperature is 38.6&deg;C. There is <mark>guarding and rebound</mark> at McBurney point.</p>'
    + '<p>Which of the following is the most likely diagnosis?</p><ol><li>Mesenteric adenitis</li><li>Acute appendicitis</li><li class="out">Gastroenteritis</li><li class="out">Kidney stone</li></ol>'
    + '<span class="edge">' + IC.logo + '</span><span class="cur"></span></div>'
    + '<div class="p"><div class="ph">' + IC.logo + 'My Senior Resident<span>Step 1 of 4</span></div><div class="pb"><div class="prog"><i class="n"></i><i></i><i></i><i></i></div>'
    + '<div class="cd"><div class="st">Step 1 <b>Key finding</b></div><h4>The pain began at the umbilicus, then moved to the right lower quadrant. What does the move mean?</h4>'
    + '<div class="o"><kbd>A</kbd>It is spreading across the abdomen</div><div class="o g"><kbd>B</kbd>The lining over one spot is now irritated</div><div class="o"><kbd>C</kbd>It is referred from the ureter</div>'
    + '<div class="fbk"><b>Correct</b>Vague midline pain is visceral. Sharp pain in one spot means the lining there is inflamed.</div></div></div></div></div>' + '</section>';
    h += vidHTML('../assets/promo.mp4?v=2', '../assets/promo-poster.jpg', 'Watch it work', 'One question, start to finish: four decisions, one page to the attending, and the answer you reached yourself.');
    h += '<section class="hm-sec"><div class="hm-steps hm-links">'
      + '<div><h3>How it works</h3><p>It reads your question, you make each decision, and you keep the rule.</p><button type="button" class="lnk" data-go="how">See how it works</button></div>'
      + '<div><h3>Anki cards in one tap</h3><p>Every rule you learn becomes a card in your own deck, image occlusion included. No copying, no formatting.</p><button type="button" class="lnk" data-go="how">See Anki cards</button></div>'
      + '<div><h3>Study plan</h3><p>Your exam, your question bank, your date. A day-by-day plan ordered by yield, with daily check-ins.</p><button type="button" class="lnk" data-go="schedule">Build yours</button></div>'
      + '</div></section>';
  } else if (pg === 'how'){
  h += '<section class="hm-sec hm-first" id="how"><h2>You answer the question. It makes sure you know why.</h2><p class="hm-sub">Sometimes a miss is a knowledge gap. Sometimes it is a clue you read past. My Senior Resident trains both.</p>'
    + '<div class="hm-steps"><div><h3>It reads your question</h3><p>Open a question in your bank and it picks up the stem, the choices and the images. Or drop in a screenshot.</p></div>'
    + '<div><h3>You make each decision</h3><p>How sick, where the problem is, which finding separates the look-alikes. Then you rule the choices out one by one.</p></div>'
    + '<div><h3>You keep the rule</h3><p>Every question ends with one pearl and the trap that goes with it, ready to send to Anki.</p></div>'
    + '<div><h3>You stay on schedule</h3><p>Tell it your exam, your question bank and your date. It builds the plan, orders topics by yield, and you check in each day.</p></div></div></section>';

  h += '<section class="hm-band"><h2>It never hands you the answer.</h2><p class="hm-sub">An explanation tells you what was right. A senior asks what you saw. Only one of those changes how you read the next stem.</p>'
    + '<div class="hm-cmp"><div><h3>Reading the explanation</h3>' + li(['You see the answer first, then nod along', 'The same trap gets you again next week', 'No idea which kind of decision costs you marks']) + '</div>'
    + '<div class="y"><h3>Working it with a senior</h3>' + li(['You commit to each step before any feedback', 'Feedback points at the exact line of the stem', 'A reasoning profile shows where you slip']) + '</div></div></section>';

  h += '<section class="hm-sec" id="anki"><h2>Anki cards from whatever you are studying.</h2><p class="hm-sub">Finish a question and the rule you just learned becomes a card in one tap. No copying, no formatting, no deck you never open.</p>'
    + '<div class="hm-anki"><div><h3>One tap to your deck</h3><p>The pearl and the trap from each question go straight into Anki on your computer, tagged by topic.</p></div>'
    + '<div><h3>Image occlusion built in</h3><p>Drop in a flow chart, an ECG or a diagram. Say what to hide, or let it box the labels for you.</p></div>'
    + '<div><h3>Your own words</h3><p>Cards are written fresh from your reasoning, not copied from your question bank, so they stay yours.</p></div></div></section>';

  h += '<section class="hm-sec" id="install"><h2>Get set up</h2><p class="hm-sub">Two minutes. No extension? <a href="../app/#try">Use it on the web</a>.</p>' + setupCardsHTML() + '</section>';


  } else if (pg === 'support'){
  h += '<section class="hm-sec hm-first" id="setup"><h2>Support</h2><p class="hm-sub">Get set up, fix a problem, or reach us.</p>' + setupCardsHTML() + '</section>'
    + '<section class="hm-sec" id="fix"><h2>Quick fixes</h2><div class="sp-fix">'
    + '<div><b>No tab on the page</b>Refresh the question page once after installing.</div>'
    + '<div><b>Coach does nothing</b>Open the question itself, then click again.</div>'
    + '<div><b>Cards not in Anki</b>Open desktop Anki and click Yes when it asks.</div>'
    + '<div><b>Can not sign in</b>Use Forgot password on the sign-in screen.</div></div></section>'
    + '<section class="hm-sec" id="contact"><div class="sp-contact"><span>Still stuck?</span><a class="btn" href="../app/#help">Send us a message</a><span>or email hello@myseniorresident.com</span></div></section>';
  } else if (pg === 'pricing' && C.BETA){
  var later = function(p){ return '<div class="pr"><s class="was">$' + p + '</s> Free</div><p class="later">Free during beta. $' + p + ' a month once paid plans start.</p>'; };
  h += '<section class="hm-sec hm-first" id="plans"><h2>Free during beta</h2><p class="hm-sub">Every tester gets Chief, our top plan, free while we test. No card needed. Prices in ' + esc(C.CURRENCY) + ' start after the beta.</p>'
    + '<div class="hm-plans">'
    + '<div class="hm-plan"><h3>Free</h3><p class="pk">Try the coach</p><div class="pr">$0</div><p class="later">Always free</p>' + li([C.FREE_DAILY + ' questions a day', 'Guided and Harder levels', 'Study plan with daily check-ins', 'Works with any question bank']) + '<button type="button" class="btn ghost wide" data-hm="try">Try a question</button></div>'
    + '<div class="hm-plan"><h3>Resident</h3><p class="pk">Your coach for every block</p>' + later(C.PRICE_MONTH) + li(['Up to ' + C.PRO_DAILY + ' questions a day', 'Hardest level and narrowing from your cross-outs', 'Page the attending', 'One tap Anki cards and image occlusion']) + '<button type="button" class="btn ghost wide" data-hm="signup">Join the beta</button></div>'
    + '<div class="hm-plan pro"><span class="tag">Your beta plan</span><h3>Chief</h3><p class="pk">Everything, plus exams from your PDFs</p>' + later(C.PRICE_FELLOW || 30) + li(['Everything in Resident', 'Exam mode: any PDF becomes a timed exam', 'Second chance review', 'Image occlusion boxed for you by AI', 'Question ID on your Anki cards']) + '<button type="button" class="btn wide" data-hm="signup">Join the beta</button></div></div>'
    + '<h3 class="hm-cmph">Compare plans</h3>' + cmpTableHTML(C)
    + '<div class="hm-note"><b>How beta questions work.</b> Start with ' + (C.BETA_DAILY||5) + ' coached questions a day. Each feedback note adds ' + (C.BETA_PER_FEEDBACK||5) + ' more a day, up to ' + ((C.BETA_DAILY||5)+(C.BETA_MAX_BONUS||35)) + '. Testers who give feedback get founding-member pricing when paid plans start.</div>'
    + '<p class="hm-legal">Features, limits and prices may change before launch. Nobody is moved onto a paid plan automatically.</p></section>';
  } else if (pg === 'pricing'){
  h += '<section class="hm-sec hm-first" id="plans"><h2>Pricing</h2><p class="hm-sub">Start free. Move up when it is part of your routine. Prices in ' + esc(C.CURRENCY) + '.</p>'
    + '<div class="hm-plans">'
    + '<div class="hm-plan"><h3>Free</h3><p class="pk">Try the coach</p><div class="pr">$0</div>' + li([C.FREE_DAILY + ' questions a day, ' + C.FREE_MONTHLY + ' a month', 'Guided and Harder levels', 'Study plan with daily check-ins', 'Works with any question bank']) + '<button type="button" class="btn ghost wide" data-hm="try">Try a question</button></div>'
    + '<div class="hm-plan pro"><span class="tag">Most popular</span><h3>Resident</h3><p class="pk">Your coach for every block</p><div class="pr">$' + C.PRICE_MONTH + ' <small>a month</small></div>'
    + li([C.PRO_MONTHLY + ' questions a month, up to ' + C.PRO_DAILY + ' a day', 'Hardest level and narrowing from your cross-outs', 'Page the attending', 'Reasoning profile: where you lose points', 'One tap Anki cards and image occlusion'])
    + '<button type="button" class="btn wide" data-act="buy" data-p="month">Start the 7-day free trial</button></div>'
    + '<div class="hm-plan"><h3>Chief</h3><p class="pk">Everything, plus exams from your PDFs</p><div class="pr">$' + (C.PRICE_FELLOW || 30) + ' <small>a month</small></div>'
    + li([C.CHIEF_MONTHLY + ' questions a month, up to ' + C.CHIEF_DAILY + ' a day', 'Image occlusion boxed for you by AI', 'Exam mode: any PDF becomes a timed exam', 'Second chance review', 'Answer keys for PDFs without them', 'Question ID on your Anki cards'])
    + '<button type="button" class="btn ghost wide" data-act="buy" data-p="chief">Get Chief</button></div></div>'
    + cmpTableHTML(C)
    + '<p class="hm-legal"><b>Free trial:</b> ' + esc(TRIAL_NOTE) + '</p>'
    + '<p class="hm-legal"><b>Subscriptions</b> renew automatically each month at the price shown until you cancel. Cancelling stops the next charge, and you keep your plan until the end of the period you paid for. Prices may change with notice.</p>'
    + '<p class="hm-legal">Question allowances reset each day at midnight and on the first of each month. Follow-up questions to the attending do not count.</p><p class="hm-msg" id="buymsg"></p></section>';

    if (!C.BETA) h += vidHTML('../assets/pricing.mp4?v=2', '../assets/pricing-poster.jpg?v=2', 'What each plan gets you', '');
  }
  h += '<footer class="hm-foot"><div class="hf-grid">'
    + '<div><b>My Senior Resident</b><p>A reasoning coach for board-style questions, built in Winnipeg by a medical student.</p></div>'
    + '<div><b>Help</b><p><a href="../support.html">Support</a><br><a href="../app/#help">Send us a message</a><br>hello@myseniorresident.com</p></div>'
    + '<div><b>Product</b><p><a href="../how.html">How it works</a><br><a href="../pricing.html">' + (C.BETA ? 'Free beta' : 'Pricing') + '</a><br><a href="../app/#try">Try it free</a></p><b class="hf-b2">Legal</b><p><a href="../privacy.html" target="_blank" rel="noopener">Privacy</a><br><a href="../terms.html" target="_blank" rel="noopener">Terms</a></p></div>'
    + '</div><details class="hf-legal"><summary>Disclaimers</summary><p>A study aid for students. Not medical advice. My Senior Resident is an independent product and is not affiliated with, endorsed by or sponsored by any question bank, publisher, flashcard app, medical school or exam body. All trademarks belong to their owners. You are responsible for following the terms of any service you use it with. My Senior Resident never copies, stores or shares question bank content.</p></details>'
    + '<p class="hf-copy">© 2026 My Senior Resident</p></footer>';
  return h + '</div>';
}
function homeGo(where){
  if (where === 'try'){ go('new'); return; }
  if (where === 'signin'){ go('account'); return; }
  if (where === 'signup'){ window.SR_AUTH0 = 'up'; go('account'); return; }
  if (where === 'help'){ if (typeof openHelp === 'function') openHelp('fb'); return; }
  if (where === 'top'){ go('home'); return; }
  var map = { how:'how', plans:'pricing', pricing:'pricing', faq:'how', install:'how' };
  if (map[where]) go(map[where]);
}
document.addEventListener('click', function(e){
  var el = e.target.closest('[data-hm]'); if (!el) return;
  e.preventDefault(); homeGo(el.dataset.hm);
});

/* #plan, #exam, #stats, #try, #signin and #signup open that part of the portal, so links can be shared */
/* the portal. The website (home, how it works, pricing) is the static pages one level up. */
if (location.hash === '#help') setTimeout(function(){ if (typeof openHelp === 'function') openHelp('fb'); }, 600);
var HASHV = { exam:'exam', stats:'review', plan:'schedule', coach:'coach', try:'coach', signin:'account', signup:'account', account:'account' };
var SITE_HASH = { how:'how.html', pricing:'pricing.html', plans:'pricing.html', faq:'how.html', questions:'how.html', home:'' };
if (!EMBED){
  var h0 = location.hash.slice(1);
  if (SITE_HASH[h0] !== undefined) location.replace('../' + SITE_HASH[h0]);
  view = HASHV[h0] || 'coach';
  window.SR_AUTH0 = h0 === 'signup' ? 'up' : h0 === 'signin' ? 'in' : '';
  if (view !== 'coach' || h0) history.replaceState(null, '', location.pathname + location.search + ({ try:'', signin:'', signup:'' }[h0] !== undefined ? '' : location.hash));
}
window.addEventListener('hashchange', function(){ var h1 = location.hash.slice(1); if (!EMBED && SITE_HASH[h1] !== undefined){ location.href = '../' + SITE_HASH[h1]; return; } var v = HASHV[location.hash.slice(1)]; if (v && v !== view){ view = v; if (v === 'coach') cur = -1; renderAll(); window.scrollTo(0, 0); } });
