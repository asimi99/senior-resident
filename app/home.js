/* ---------- the website pages: Home, Features (with common questions), Pricing. Stem Coach, Exam Builder and study plan are their own tabs. ---------- */
var TRIAL_NOTE = 'No charge today. Your card is charged ' + '$' + (window.SR_CONFIG || {}).PRICE_MONTH + ' ' + ((window.SR_CONFIG || {}).CURRENCY || 'CAD') + ' for Resident or $' + (window.SR_CONFIG || {}).PRICE_FELLOW + ' for Chief'
  + ' on day 8 unless you cancel before then, and each month after that until you cancel. Cancel anytime from Manage subscription in your account. One trial per person and per card. An account or a card that already had one is charged right away.';
var HAD_NOTE = 'This account already had its free trial, so your card is charged today, then each month until you cancel. Stripe\'s page may still mention a trial, and it does not apply to you. Cancel anytime from Manage subscription in your account.';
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
    + '<div class="hm-player" data-vid><div class="hm-video"><video playsinline muted preload="metadata" poster="' + poster + '" src="' + src + '"></video></div><div class="vbar"><button type="button" class="vb vpp" aria-label="Play"><svg class="i-play" viewBox="0 0 24 24"><path d="M8 5.5v13l11-6.5z" fill="currentColor"/></svg><svg class="i-pause" viewBox="0 0 24 24"><path d="M7 5h3.5v14H7zM13.5 5H17v14h-3.5z" fill="currentColor"/></svg></button><div class="vtrack"><i class="vfill"></i></div><span class="vtime">0:00</span><button type="button" class="vb vmute" aria-label="Sound"><svg class="i-off" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M17 9l5 6M22 9l-5 6"/></svg><svg class="i-on" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9h4l5-4v14l-5-4H4z" fill="currentColor"/><path d="M16.5 8.5a5 5 0 0 1 0 7M19 6a8.5 8.5 0 0 1 0 12"/></svg></button><button type="button" class="vb vfs" aria-label="Full screen"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/></svg></button></div></div></section>';
}
function setupCardsHTML(){
  return '<div class="sp-grid">'
    + '<div class="sp-card"><h3>Install the Chrome extension</h3><p class="sub">Google Chrome on a computer</p><ol class="sp-steps">'
    + '<li>Open it on the Chrome Web Store</li><li>Click <b>Add to Chrome</b></li><li>Pin it from the puzzle piece in your toolbar</li><li>Open a question and click <b>Coach this question</b></li></ol>'
    + '<a class="btn" href="https://chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp" target="_blank" rel="noopener">Add to Chrome</a><details class="sendmini"><summary>On your phone? Send it to your computer</summary><form class="sendpc" novalidate><div class="sendrow"><input type="email" inputmode="email" autocomplete="email" placeholder="Your email" aria-label="Your email" required><button type="submit" class="btn sm" data-track="Send to my computer">Send</button></div><p class="sendmsg" role="status"></p></form></details></div>'
    + '<div class="sp-card"><h3>Connect Anki</h3><p class="sub">Optional. Cards go straight to your own Anki</p><ol class="sp-steps">'
    + '<li>Install desktop Anki</li><li>In Anki, open <b>Tools</b>, <b>Add-ons</b>, <b>Get Add-ons</b></li><li>Paste <code>2055492159</code> and restart Anki</li><li>With Anki open, make your first card. When Anki asks to allow My Senior Resident, click <b>Yes</b></li></ol>'
    + '<p class="fine">Anki is a trademark of its owner. Not affiliated with Anki.</p></div></div>';
}
function cmpTableHTML(C){
  return ''
    + '<div class="hm-tblw"><table class="hm-cmpt"><thead><tr><th></th><th>Free</th><th>Resident</th><th>Chief</th></tr></thead><tbody>'
    + '<tr><td>Stem Coach questions a day</td>' + '<td>' + C.FREE_DAILY + '</td>' + '<td>' + C.PRO_DAILY + '</td>' + '<td>' + C.CHIEF_DAILY + '</td>' + '</tr>'
    + '<tr><td>Chrome side panel and web app</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>QBank planner with daily check-ins</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Narrowing from your cross-outs</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Page the attending</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Reasoning profile (where you lose points)</td>' + '<td class="n"></td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>One tap Anki cards, cloze or basic</td>' + '<td>5 in total</td>' + '<td class="y"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td>Image occlusion cards, boxed by you or automatically</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '<tr><td><b>Exam Builder:</b> any PDF becomes a timed practice exam</td>' + '<td class="n"></td>' + '<td class="n"></td>' + '<td class="y"></td>' + '</tr>'
    + '</tbody></table></div>';
}
/* How it works visuals: looping CSS animations, no reading needed */
var HEART = '<img class="ht" src="../assets/colon.jpg?v=2" alt="">';
function stepVizHTML(){
  var ck = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5l4 4L18 8"/></svg>';
  var days = ['M','T','W','T','F','S','S'], hs = [70,48,82,60,40,74,30];
  return '<div class="sv-grid">'
    + '<figure class="sv"><div class="sv-art s1" aria-hidden="true"><div class="ln"></div><div class="ln m1"></div><div class="ln short"></div><div class="ln m2"></div><div class="ln"></div><div class="ln short"></div><i class="scan"></i></div><figcaption>It reads your question</figcaption></figure>'
    + '<figure class="sv"><div class="sv-art s2" aria-hidden="true"><p>Where is the problem?</p><div class="op o1">Ureter</div><div class="op o2">Whole abdomen</div><div class="op o3">Right lower quadrant</div></div><figcaption>You narrow it down</figcaption></figure>'
    + '<figure class="sv"><div class="sv-art s3" aria-hidden="true"><div class="pr"><b>Takeaway</b>Pain that moves to one spot means the lining there is inflamed</div><div class="tr"><b>Trap</b>Rebound is not adenitis</div><span class="go">Add to Anki</span></div><figcaption>Lessons go straight to Anki</figcaption></figure>'
    + '<figure class="sv"><div class="sv-art s4" aria-hidden="true"><div class="wk">' + days.map(function(d,i){ return '<div class="dy"><span class="bar" style="--h:' + hs[i] + '%;--d:' + (i*0.25) + 's"></span>' + (i < 4 ? '<span class="ok" style="--d:' + (1.8+i*0.3) + 's">' + ck + '</span>' : '<span class="ok off"></span>') + '<em>' + d + '</em></div>'; }).join('') + '</div><span class="ex">Exam in 42 days</span></div><figcaption>You stay on schedule</figcaption></figure>'
    + '</div>';
}
function ankiVizHTML(){
  return '<div class="ak" aria-hidden="true">'
    + '<div class="ak-p"><div class="ph">' + IC.logo + 'My Senior Resident<span>Cards</span></div><div class="ak-pb">'
    +   '<div class="ak-pearl"><b>Takeaway</b>Periumbilical pain that moves to McBurney point is appendicitis until proven otherwise.<span class="ak-btn">Make cards</span></div>'
    +   '<div class="ak-c ak-c1"><span class="tg">Cloze</span>Periumbilical pain that moves to <span class="cz">McBurney point</span> is appendicitis until proven otherwise.</div>'
    +   '<div class="ak-c ak-c2"><span class="tg">Image occlusion</span><div class="io">' + HEART + '<i class="bx b1" style="left:4.7%;top:66.9%;width:12.3%;height:7.8%"></i><i class="bx b2" style="left:1.5%;top:31.5%;width:19.6%;height:14.9%"></i><i class="bx b3" style="left:69.7%;top:1.8%;width:21.9%;height:14.9%"></i><i class="bx b4" style="left:7.3%;top:85.3%;width:17.1%;height:7.1%"></i></div></div>'
    +   '<div class="ak-toast">2 cards added to your deck</div>'
    + '</div><span class="ak-cur c1"></span></div>'
    + '<div class="ak-d"><div class="dh"><span class="dots"><i></i><i></i><i></i></span>Clerkship deck<span class="due"><span class="sw"><b class="n2">2</b><b class="n1">1</b><b class="n0">0</b></span> due</span></div>'
    +   '<div class="dc d1"><p class="fr">Periumbilical pain that moves to <span class="sw"><span class="cl">[...]</span><span class="an">McBurney point</span></span> is appendicitis until proven otherwise.</p></div>'
    +   '<div class="dc d2"><div class="io">' + HEART + '<i class="bx b1" style="left:4.7%;top:66.9%;width:12.3%;height:7.8%"></i><i class="bx b2" style="left:1.5%;top:31.5%;width:19.6%;height:14.9%"></i><i class="bx b3" style="left:69.7%;top:1.8%;width:21.9%;height:14.9%"></i><i class="bx b4 q" style="left:7.3%;top:85.3%;width:17.1%;height:7.1%"></i></div></div>'
    +   '<div class="db"><span class="sa">Show answer</span><span class="rt"><i>Again</i><i>Hard</i><i class="gd">Good</i><i>Easy</i></span></div>'
    +   '<span class="ak-cur c2"></span></div>'
    + '<div class="akscrub" title="Drag to rewind"><i class="akfill"></i><i class="akknob"></i></div>'
    + '</div>';
}
function homeHTML(){
  /* the marketing pages live as their own files now */
  var to = { home:'../', how:'../#features', pricing:'../pricing.html', support:'../support.html' }[sitePage()];
  if (to){ location.replace(to); return ''; }
  if (!SR_CHECKED) return '';
  var C = CFG, pg = sitePage(), h = '<div class="hm">';
  if (pg === 'home'){
    h += '<section class="hm-hero"><div>' + (C.BETA ? '<p class="hm-eye"><span class="hm-beta">Free beta</span></p>' : '')
      + '<h1>Stop guessing and start reasoning</h1>'
      + '<p class="hm-lede">A senior resident beside your question bank. One decision at a time, until the answer is yours.</p>'
      + '<p class="hm-fine">Works with any question bank, PDF or screenshot.</p><div class="hm-cta"><div class="hm-desk"><a class="btn" href="https://chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp" target="_blank" rel="noopener" data-track="hero: Add to Chrome">Add to Chrome, it\'s free</a></div><a class="sp-try nochrome" href="./" data-track="hero: Not on Chrome">Not on Chrome? Open the web app &rarr;</a></div></div>'
      + '<div class="hm-mock anim" aria-hidden="true"><div class="q"><span class="bar2">Question 14 of 20</span>'
    + '<p>A 19-year-old man has 18 hours of abdominal pain that <mark>began near the umbilicus and moved to the right lower quadrant</mark>. Temperature is 38.6&deg;C. There is <mark>guarding and rebound</mark> at McBurney point.</p>'
    + '<p>Which of the following is the most likely diagnosis?</p><ol><li>Mesenteric adenitis</li><li class="ok">Acute appendicitis</li><li class="out">Gastroenteritis</li><li class="out">Kidney stone</li></ol><div class="qok">Correct, and you worked it out yourself</div>'
    + '<span class="edge"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 11l7-6 7 6"/><path d="M5 19l7-6 7 6" opacity=".6"/></svg><span class="l"><i class="l1">My Senior Resident</i><i class="l2">Reading&hellip;</i><i class="l3">Let&rsquo;s review</i></span></span><span class="cur"></span></div>'
    + '<div class="p"><div class="ph">' + IC.logo + 'My Senior Resident<span>Step 1 of 4</span></div><div class="pb"><div class="prog"><i class="n"></i><i></i><i></i><i></i></div>'
    + '<div class="cd"><div class="st">Step 1 <b>Key finding</b></div><h4>The pain began at the umbilicus, then moved to the right lower quadrant. What does the move mean?</h4>'
    + '<div class="o"><kbd>A</kbd>It is spreading across the abdomen</div><div class="o g"><kbd>B</kbd>The lining over one spot is now irritated</div><div class="o"><kbd>C</kbd>It is referred from the ureter</div>'
    + '<div class="fbk"><b>Correct</b>Vague midline pain is visceral. Sharp pain in one spot means the lining there is inflamed.</div></div></div></div></div>' + '</section>';
    h += vidHTML('../assets/promo.mp4?v=7', '../assets/promo-poster-2.jpg?v=4', 'Watch it work', 'One question, start to finish: four decisions, one page to the attending, and the answer you reached yourself.');
  } else if (pg === 'how'){
  h += '<section class="hm-sec hm-first" id="how"><h2>You answer the question, it makes sure you know why</h2><p class="hm-sub">Sometimes a miss is a knowledge gap. Sometimes it is a clue you read past. My Senior Resident trains both.</p>'
    + stepVizHTML() + '</section>';

  h += '<section class="hm-sec" id="anki"><h2>Anki cards from whatever you are studying</h2><p class="hm-sub">One tap from the rule you just learned. Cloze, basic or image occlusion.</p>' + ankiVizHTML() + '</section>';




  } else if (pg === 'support'){
  h += '<section class="hm-sec hm-first" id="setup"><h2>Get started</h2><p class="hm-sub">Two steps, about two minutes. Or start on the web right now.</p>' + setupCardsHTML() + '<a class="sp-web" href="../app/#try"><span class="sp-arrow" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12h14M13 6l6 6-6 6"/></svg></span><span><b>Or just try it on the web</b><small>Paste a question or a screenshot. Exam Builder and the QBank planner live there too.</small></span></a>' + '</section>'
    ;
  } else if (pg === 'pricing' && C.BETA){
  var later = function(p){ return '<div class="pr"><s class="was">$' + p + '</s> Free</div><p class="later">$' + p + '/month after beta testing</p>'; };
  h += '<section class="hm-sec hm-first" id="plans"><h2>Free during beta</h2><p class="hm-sub">Every tester gets Chief, our top plan, free while we test. No card needed. Prices in ' + esc(C.CURRENCY) + ' start after the beta.</p>'
    + '<div class="hm-plans">'
    + '<div class="hm-plan"><h3>Free</h3><p class="pk">Try Stem Coach</p><div class="pr">$0</div><p class="later">Always free</p>' + li([C.FREE_DAILY + ' questions a day', 'QBank planner with daily check-ins', 'Works with any question bank']) + '<button type="button" class="btn ghost wide" data-hm="try">Try a question</button></div>'
    + '<div class="hm-plan"><h3>Resident</h3><p class="pk">Your coach for every block</p>' + later(C.PRICE_MONTH) + li(['Up to ' + C.PRO_DAILY + ' questions a day', 'Narrowing from your cross-outs', 'Page the attending', 'One tap Anki cards, cloze or basic, with question IDs']) + '<button type="button" class="btn ghost wide" data-hm="signup">Join the beta</button></div>'
    + '<div class="hm-plan pro"><span class="tag">Your beta plan</span><h3>Chief</h3><p class="pk">Everything, plus Exam Builder</p>' + later(C.PRICE_FELLOW || 20) + '<div class="hm-feats"><div class="hm-feat"><b>Exam Builder</b><span>PDF to timed exam</span></div><div class="hm-feat"><b>Image occlusion Anki</b></div></div>' + li(['Up to ' + C.CHIEF_DAILY + ' questions a day', 'Everything in Resident']) + '<button type="button" class="btn wide" data-hm="signup">Join the beta</button></div></div>'
    + '<h3 class="hm-cmph">Compare plans</h3>' + cmpTableHTML(C)
    + '<div class="hm-note"><b>How beta questions work.</b> Start with ' + (C.BETA_DAILY||5) + ' coached questions a day. Each feedback note adds ' + (C.BETA_PER_FEEDBACK||5) + ' more a day, up to ' + ((C.BETA_DAILY||5)+(C.BETA_MAX_BONUS||35)) + '. Testers who give feedback get founding-member pricing when paid plans start.</div>'
    + '<p class="hm-legal">Features, limits and prices may change before launch. Nobody is moved onto a paid plan automatically.</p></section>';
  } else if (pg === 'pricing'){
  h += '<section class="hm-sec hm-first" id="plans"><h2>Pricing</h2><p class="hm-sub">Start free. Move up when it is part of your routine. Prices in ' + esc(C.CURRENCY) + '.</p>'
    + '<div class="hm-plans">'
    + '<div class="hm-plan"><h3>Free</h3><p class="pk">Try Stem Coach</p><div class="pr">$0</div>' + li([C.FREE_DAILY + ' questions a day, ' + C.FREE_MONTHLY + ' a month', '5 Anki cards in total', 'QBank planner with daily check-ins', 'Works with any question bank']) + '<button type="button" class="btn ghost wide" data-hm="try">Try a question</button></div>'
    + '<div class="hm-plan pro"><span class="tag">Most popular</span><h3>Resident</h3><p class="pk">Your coach for every block</p><div class="pr">$' + C.PRICE_MONTH + ' <small>a month</small></div>'
    + li([C.PRO_MONTHLY + ' questions a month, up to ' + C.PRO_DAILY + ' a day', 'Narrowing from your cross-outs', 'Page the attending', 'Reasoning profile: where you lose points', 'One tap Anki cards, cloze or basic, with question IDs'])
    + '<button type="button" class="btn wide" data-act="buy" data-p="month">Start the 7 day free trial</button></div>'
    + '<div class="hm-plan"><h3>Chief</h3><p class="pk">Everything, plus exams from your PDFs</p><div class="pr">$' + (C.PRICE_FELLOW || 20) + ' <small>a month</small></div>'
    + li([C.CHIEF_MONTHLY + ' questions a month, up to ' + C.CHIEF_DAILY + ' a day', 'Image occlusion, boxed by you or automatically', 'Exam Builder: any PDF becomes a timed practice exam'])
    + '<button type="button" class="btn ghost wide" data-act="buy" data-p="chief">Start Chief, 7 day free trial</button></div></div>'
    + cmpTableHTML(C)
    + '<p class="hm-legal"><b>Free trial:</b> ' + esc(TRIAL_NOTE) + '</p>'
    + '<p class="hm-legal"><b>Subscriptions</b> renew automatically each month at the price shown until you cancel. Cancelling stops the next charge, and you keep your plan until the end of the period you paid for. Prices may change with notice.</p>'
    + '<p class="hm-legal">Question allowances reset each day at midnight Winnipeg time and on the first of each month. Follow-up questions to the attending do not count.</p><p class="hm-msg" id="buymsg"></p></section>';

    if (!C.BETA) h += vidHTML('../assets/pricing.mp4?v=2', '../assets/pricing-poster.jpg?v=2', 'What each plan gets you', '');
  }
  h += '<footer class="hm-foot"><div class="hf4">'
    + '<div class="hf4-brand"><a class="hf-brand" href="../">' + IC.logo + '<span>My Senior Resident</span></a><p>A reasoning coach for board-style questions. Developed in Canada <span class="flags"><svg class="flag" viewBox="0 0 40 20" width="24" height="12" role="img" aria-label="Canada flag"><rect width="40" height="20" fill="#fff"/><rect width="10" height="20" fill="#d52b1e"/><rect x="30" width="10" height="20" fill="#d52b1e"/><path d="M20 2l1.5 3 2-1-.7 4 3.2-2-.5 1.8 2.5.5-1.5 1.7 1 1-4.5.5.3 1.5-2.9-.5V16h-.8v-3.5l-2.9.5.3-1.5-4.5-.5 1-1L12 8.3l2.5-.5L14 6l3.2 2-.7-4 2 1z" fill="#d52b1e"/></svg></span></p></div>'
    + '<div class="hf4-col"><b>Legal</b><a href="../privacy.html">Privacy</a><a href="../terms.html">Terms</a><a href="../disclaimers.html">Disclaimers</a></div>'
    + '<div class="hf4-col"><b>Contact</b><a href="../app/#help">Send us a message</a><a href="mailto:hello@myseniorresident.com">hello@myseniorresident.com</a></div></div>'
    + '<div class="hf4-fine"><span>© 2026 My Senior Resident</span></div></footer>';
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
var HASHV = { exam:'exam', video:'video', stats:'review', plan:'schedule', coach:'coach', try:'coach', signin:'account', signup:'account', account:'account' };
var SITE_HASH = { how:'#features', pricing:'pricing.html', plans:'pricing.html', faq:'pricing.html#faq', questions:'pricing.html#faq', home:'' };
if (!EMBED){
  var h0 = location.hash.slice(1);
  if (SITE_HASH[h0] !== undefined) location.replace('../' + SITE_HASH[h0]);
  view = HASHV[h0] || 'coach';
  window.SR_AUTH0 = h0 === 'signup' ? 'up' : h0 === 'signin' ? 'in' : '';
  if (view !== 'coach' || h0) history.replaceState(null, '', location.pathname + location.search + ({ try:'', signin:'', signup:'' }[h0] !== undefined ? '' : location.hash));
}
window.addEventListener('hashchange', function(){ var h1 = location.hash.slice(1); if (!EMBED && SITE_HASH[h1] !== undefined){ location.href = '../' + SITE_HASH[h1]; return; } var v = HASHV[location.hash.slice(1)]; if (v && v !== view){ view = v; if (v === 'coach') cur = -1; renderAll(); window.scrollTo(0, 0); } });

