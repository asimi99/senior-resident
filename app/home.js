/* ---------- the website pages: Home, How it works (with common questions), Pricing. The coach, exam and study plan are their own tabs. ---------- */
var TRIAL_NOTE = 'No charge today. Your card is charged ' + '$' + (window.SR_CONFIG || {}).PRICE_MONTH + ' ' + ((window.SR_CONFIG || {}).CURRENCY || 'CAD')
  + ' on day 8 unless you cancel before then, and each month after that until you cancel. Cancel anytime from Manage subscription in your account. One trial per person and per card.';
var SR_CHECKED = false;
SR.onAuth(function(){ SR_CHECKED = true; });
if (!SR.ready) SR_CHECKED = true;

var SITE_PAGES = ['home','how','pricing'];
function sitePage(){ return !EMBED && SITE_PAGES.indexOf(view) >= 0 ? view : ''; }
function showHome(){ return !!sitePage(); }
function homeTool(){ return !!SR.user || !!lsGet('sr_try', false); }
var CK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4L18 8"/></svg>';
function li(a){ return '<ul>' + a.map(function(x){ return '<li>' + CK + '<span>' + x + '</span></li>'; }).join('') + '</ul>'; }
function vidHTML(src, poster, title, sub){
  return '<section class="hm-sec hm-vid"><div class="hm-vidhd"><h2>' + title + '</h2>' + (sub ? '<p class="hm-sub">' + sub + '</p>' : '') + '</div>'
    + '<div class="hm-video"><video controls playsinline preload="none" poster="' + poster + '" src="' + src + '"></video></div></section>';
}
function homeHTML(){
  if (!SR_CHECKED) return '';
  var C = CFG, pg = sitePage(), h = '<div class="hm">';
  if (pg === 'home'){
    h += '<section class="hm-hero"><div><p class="hm-eye">' + (C.BETA ? '<span class="hm-beta">Free beta</span> ' : '') + 'Reasoning coach for board-style questions</p>'
      + '<h1>Stop guessing answers. <em>Learn to read the stem.</em></h1>'
      + '<p class="hm-lede">My Senior Resident sits beside your question bank and walks you to the answer one decision at a time, the way a good senior does on the wards.</p>'
      + '<div class="hm-cta"><button type="button" class="btn" data-go="new">' + (SR.user ? 'Coach a question' : 'Try a question free') + '</button><button type="button" class="btn ghost" data-go="schedule">Build a study plan</button>' + (SR.user ? '' : '<button type="button" class="btn ghost" data-hm="signin">Sign in</button>') + '</div>'
      + '<p class="hm-fine">' + (C.BETA ? 'Free during beta.' : 'Free to start.') + ' A Chrome side panel and this web app. Works with any question bank, PDF, screenshot or pasted question.</p></div>'
      + '<div class="hm-mock" aria-hidden="true"><div class="q"><span class="bar2">Question 14 of 20</span>'
    + '<p>A 19-year-old man has 18 hours of abdominal pain that <mark>began near the umbilicus and moved to the right lower quadrant</mark>. Temperature is 38.6&deg;C. There is <mark>guarding and rebound</mark> at McBurney point.</p>'
    + '<p>Which of the following is the most likely diagnosis?</p><ol><li>Mesenteric adenitis</li><li>Acute appendicitis</li><li class="out">Gastroenteritis</li><li class="out">Kidney stone</li></ol></div>'
    + '<div class="p"><div class="ph">' + IC.logo + 'My Senior Resident<span>Step 1 of 4</span></div><div class="pb"><div class="prog"><i class="n"></i><i></i><i></i><i></i></div>'
    + '<div class="cd"><div class="st">Step 1 <b>Key finding</b></div><h4>The pain began at the umbilicus, then moved to the right lower quadrant. What does the move mean?</h4>'
    + '<div class="o"><kbd>A</kbd>It is spreading across the abdomen</div><div class="o g"><kbd>B</kbd>The lining over one spot is now irritated</div><div class="o"><kbd>C</kbd>It is referred from the ureter</div>'
    + '<div class="fbk"><b>Correct</b>Vague midline pain is visceral. Sharp pain in one spot means the lining there is inflamed.</div></div></div></div></div>' + '</section>';
    h += vidHTML('../assets/promo.mp4?v=2', '../assets/promo-poster.jpg', 'Watch it work', 'One question, start to finish: four decisions, one page to the attending, and the answer you reached yourself.');
    h += '<section class="hm-sec"><div class="hm-steps hm-links">'
      + '<div><h3>How it works</h3><p>It reads your question, you make each decision, and you keep the rule.</p><button type="button" class="lnk" data-go="how">See how it works</button></div>'
      + '<div><h3>Anki cards in one tap</h3><p>Every rule you learn becomes a card in your own deck, image occlusion included. No copying, no formatting.</p><button type="button" class="lnk" data-go="how">See Anki cards</button></div>'
      + '<div><h3>Study plan</h3><p>Your exam, your question bank, your date. A day-by-day plan ordered by yield, with daily check-ins.</p><button type="button" class="lnk" data-go="schedule">Build yours</button></div>'
      + (C.BETA ? '<div><h3>Free beta</h3><p>Every feature is free while we test it. Send feedback to unlock more questions and lock in founding-member pricing.</p><button type="button" class="lnk" data-go="pricing">How the beta works</button></div>'
        : '<div><h3>Pricing</h3><p>Free to start. Resident is $' + C.PRICE_MONTH + ' a month with a 7-day free trial.</p><button type="button" class="lnk" data-go="pricing">Compare plans</button></div>') + '</div></section>';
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

  var faq = [['Does it just tell me the answer?', 'No. You make each decision and rule choices out until one is left. Then check it against your question bank.'],
    ['Which question banks does it work with?', 'Any of them. My Senior Resident is independent and is not affiliated with or endorsed by any question bank or exam body.'],
    ['What happens to my questions?', 'The question you are on is sent to the AI model to build that session, then kept in your own browser. It is not sold, shared or used to build a question database.'],
    ['Does it work with Anki?', 'Yes. Install Anki and its free card-import add-on, and cards go straight into your deck. The setup steps are in the app.'],
    ['Is it allowed by my question bank?', 'My Senior Resident is read only. It never clicks, answers or changes anything, never copies screens, and never stores or shares questions. Each bank sets its own rules, so check yours. You are responsible for following them.'],
    ['Can it be wrong?', 'Yes. It is an AI study aid and it can make mistakes. When it disagrees with your question bank, trust the bank. It is not medical advice.'],
    ['Can I cancel?', 'Yes, anytime, from Manage subscription in your account. You keep your plan until the end of the period you paid for.']];
  h += '<section class="hm-sec" id="faq"><h2>Common questions</h2>' + faq.map(function(f){ return '<details class="hm-faq"><summary>' + f[0] + '</summary><p>' + f[1] + '</p></details>'; }).join('') + '</section>';
  h += '<section class="hm-sec" id="install"><h2>Add it to Chrome</h2><p class="hm-sub">One-click install from the Chrome Web Store is coming soon. Until then it takes about a minute. Works in Chrome, Edge, Brave and Arc on a computer.</p><div class="hm-two">'
    + '<div class="hm-box"><a class="btn" href="../extension/senior-resident.zip" download>Download the extension</a><ol><li>Unzip it. You get a folder called <code>senior-resident</code>.</li><li>Go to <code>chrome://extensions</code> and turn on <b>Developer mode</b> (top right).</li><li>Click <b>Load unpacked</b> and pick the folder.</li><li>Click the puzzle piece in the toolbar and pin <b>My Senior Resident</b>.</li><li>Open a question and click the <b>My Senior Resident</b> tab on the right edge.</li></ol></div>'
    + '<div class="hm-box"><h3>Send cards to Anki</h3><p class="muted">Optional. Cards go straight into your own Anki on this computer, never through our servers.</p><ol><li>Install desktop Anki (free, from the official Anki site).</li><li>In Anki, go to <b>Tools</b>, <b>Add-ons</b>, <b>Get Add-ons</b>.</li><li>Paste the code <code>2055492159</code> (the free card-import add-on) and restart Anki.</li><li>Keep Anki open while you study. The first time you make a card, Anki asks to allow My Senior Resident. Click <b>Yes</b>.</li></ol><p class="muted sm">Needs the Chrome extension. Anki is a trademark of its owner. My Senior Resident is not affiliated with Anki.</p></div>'
    + '<div class="hm-box"><h3>No extension? No problem</h3><p class="muted">On a phone, tablet or locked-down computer, use it right here. Paste a question or drop in a screenshot.</p><button type="button" class="btn ghost" data-hm="try">Try a question here</button></div></div></section>';


  } else if (pg === 'pricing' && C.BETA){
  h += '<section class="hm-sec hm-first" id="plans"><h2>Free beta</h2><p class="hm-sub">My Senior Resident is in free beta testing. Nothing to pay and no card needed. Tell us what works and what does not, and help shape what it becomes.</p>'
    + '<div class="hm-plans">'
    + '<div class="hm-plan pro"><span class="tag">Open to every tester</span><h3>Every feature</h3><p class="pk">Nothing locked behind a plan</p>' + li(['The coach at every level, Guided to Hardest', 'Narrowing from your cross-outs', 'Page the attending', 'One tap Anki cards and image occlusion', 'Exam mode: any PDF becomes a timed exam', 'Study plan with daily check-ins', 'Reasoning profile: where you lose points']) + '<button type="button" class="btn wide" data-hm="try">Try a question</button></div>'
    + '<div class="hm-plan"><h3>Questions grow with feedback</h3><p class="pk">A daily allowance that rises as you help</p>' + li(['Every tester starts with ' + (C.BETA_DAILY||5) + ' coached questions a day', 'Each feedback note of a couple of sentences unlocks ' + (C.BETA_PER_FEEDBACK||5) + ' more a day, up to ' + ((C.BETA_DAILY||5)+(C.BETA_MAX_BONUS||35)) + ' a day', 'Tell us what worked, report a bug or ask for a feature', 'Follow-up questions to the attending do not count']) + '<button type="button" class="btn ghost wide" data-hm="help">Send feedback</button></div>'
    + '<div class="hm-plan"><h3>Founding members</h3><p class="pk">For the people who test it first</p>' + li(['Paid plans come after the beta', 'Early testers who give feedback get founding-member pricing', 'You will hear from us well before anything changes', 'No charge without you choosing a plan']) + '<button type="button" class="btn ghost wide" data-hm="signup">Join the beta</button></div></div>'
    + '<p class="hm-legal">The beta is free. Features, limits and the way questions are unlocked may change while we test. Paid plans and prices will be announced before they start, and nobody is moved onto a paid plan automatically.</p></section>';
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
    + '</tbody></table></div>'
    + '<p class="hm-legal"><b>Free trial:</b> ' + esc(TRIAL_NOTE) + '</p>'
    + '<p class="hm-legal"><b>Subscriptions</b> renew automatically each month at the price shown until you cancel. Cancelling stops the next charge, and you keep your plan until the end of the period you paid for. Prices may change with notice.</p>'
    + '<p class="hm-legal">Question allowances reset each day at midnight and on the first of each month. Follow-up questions to the attending do not count.</p><p class="hm-msg" id="buymsg"></p></section>';

    if (!C.BETA) h += vidHTML('../assets/pricing.mp4?v=2', '../assets/pricing-poster.jpg?v=2', 'What each plan gets you', '');
  }
  h += '<footer class="hm-foot"><div class="hf-grid">'
    + '<div><b>My Senior Resident</b><p>A reasoning coach for board-style questions, built in Winnipeg by a medical student who wanted a senior resident beside him on every question.</p></div>'
    + '<div><b>Contact</b><p><a href="../app/#help">Send us a message</a><br>hello@myseniorresident.com<br>We reply within 24 hours.</p></div>'
    + '<div><b>Product</b><p><a href="../how.html">How it works</a><br><a href="../pricing.html">' + (C.BETA ? 'Free beta' : 'Pricing') + '</a><br><a href="../app/#try">Try it free</a></p></div>'
    + '<div><b>Legal</b><p><a href="../privacy.html" target="_blank" rel="noopener">Privacy</a><br><a href="../terms.html" target="_blank" rel="noopener">Terms</a></p></div>'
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
var SITE_HASH = { how:'how.html', pricing:'pricing.html', plans:'pricing.html', faq:'how.html#faq', questions:'how.html', home:'' };
if (!EMBED){
  var h0 = location.hash.slice(1);
  if (SITE_HASH[h0] !== undefined) location.replace('../' + SITE_HASH[h0]);
  view = HASHV[h0] || 'coach';
  window.SR_AUTH0 = h0 === 'signup' ? 'up' : h0 === 'signin' ? 'in' : '';
  if (view !== 'coach' || h0) history.replaceState(null, '', location.pathname + location.search + ({ try:'', signin:'', signup:'' }[h0] !== undefined ? '' : location.hash));
}
window.addEventListener('hashchange', function(){ var h1 = location.hash.slice(1); if (!EMBED && SITE_HASH[h1] !== undefined){ location.href = '../' + SITE_HASH[h1]; return; } var v = HASHV[location.hash.slice(1)]; if (v && v !== view){ view = v; if (v === 'coach') cur = -1; renderAll(); window.scrollTo(0, 0); } });
