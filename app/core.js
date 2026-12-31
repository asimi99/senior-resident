var REGION = 'US';
var SPELL = { CA:'Use Canadian spelling.', US:'Use American spelling.', UK:'Use British spelling.' };
var RULES = [
'You are a clinical reasoning coach for a medical student. The attached image(s) and any typed text hold ONE exam-style question (board or textbook). Read all of it, including every lab value and every answer choice. Ignore any selections, crossouts and highlights the student already made on it.',
'Build a coaching session that walks the student to the answer one decision at a time. NEVER ask the student which choice is the answer, and NEVER state the answer, the diagnosis or the correct choice before the reveal. The student reaches the answer by ruling everything else out.',
'OUTPUT FORMAT: JSON Lines only. One JSON object per line, no line breaks inside an object, no markdown, no code fences, no text outside the JSON. Write these lines in this exact order.',
'LINE 1: {"kind":"meta","title":"short tab label such as 9 years, recurrent vomiting","stemSummary":"plain summary of the stem with every key finding and lab, under 150 words","options":["A. ...","B. ..."],"optionsFromImage":true,"stepCount":5}',
'LINES 2 to 4, up to 3 reasoning steps: {"kind":"step","type":"single","skill":"triage","q":"question","sub":"one short hint","opts":[{"t":"option","v":"good","fb":"feedback"},{"t":"option","v":"warn","fb":"feedback"},{"t":"option","v":"bad","fb":"feedback"}]} where skill is exactly one of: triage (how sick, how urgent), localize (where the problem is), mechanism (what is going on underneath), discriminate (the finding that separates the look-alikes), distractor (how much weight a planted detail deserves), management (what to do next).',
'NEXT, one elimination step: {"kind":"step","type":"elim","opts":[{"t":"A. answer choice text","v":"good","fb":"Yes, eliminate it. reason"},{"t":"B. answer choice text","v":"warn","fb":"Keep it in play. reason"}]} with ONE entry for EVERY answer choice. v is good for the choices a careful reader can rule out from the stem alone, and warn for the ones that stay in play.',
'NEXT, the final step, a second elimination that leaves only the answer: {"kind":"step","type":"final","q":"Two choices are left. Which one does the stem rule out?","opts":[{"t":"B. strongest look-alike choice text","v":"good","fb":"Yes, rule it out. the exact stem clue that excludes it"},{"t":"C. correct answer choice text","v":"warn","fb":"Keep it in play. the stem clue it fits, without naming it as the answer"}]} with EXACTLY 2 entries: the strongest remaining look-alike (good) and the correct answer (warn). Never ask which choice is correct.',
'LAST LINE: {"kind":"reveal","headline":"the correct choice and the diagnosis in one sentence. This is never shown to the student. It is only a private key.","pearl":"ONE short sentence, 18 words or fewer: the rule the student can carry to the next question on this topic. It teaches the pattern. It must NOT say which choice is correct, must not use the words answer or correct, and must not quote the wording of the correct choice.","topic":"body system, for example Cardiovascular"} and nothing else. Do not write a trap, an explanation, a list of reasons, management steps or a comparison table. The question bank already has the explanation.',
'STEP RULES:',
'1. 5 steps at most in total, counting the elimination and final steps (so at most 3 reasoning steps). Pick the 3 most useful of: how sick or how urgent, where the problem is or the mechanism, the finding that discriminates, how much weight a planted distractor deserves. Then eliminate, then the final rule-out.',
'1a. In each reasoning step write all options at about the same length and level of detail. The good option must never be the longest, the most hedged or the only specific one.',
'1b. Every step must test a different decision built on a different stem clue. Never ask the same thing twice in other words: if two candidate steps hinge on the same finding or lead to the same conclusion, keep one and drop the other.',
'2. Every step is a decision the student makes from the stem, never recall trivia. Do not name the diagnosis, the disease or the answer in any step question or any feedback. It appears only in the reveal.',
'3. Single steps have exactly 3 options, one good and two plausible wrong ones (bad or warn). Vary where the good option sits. Do not let the longest option be the right one.',
'3b. WORDING. Every step question asks ONE thing in one short plain sentence of 18 words or fewer. Never join two questions with "and". Never use "this", "that" or "it" without the noun it stands for. Each option is one idea in 12 words or fewer, with no "so" or "because" clause: the reasoning belongs in the feedback, not in the option. "sub" is one short hint of 12 words or fewer. Reread every line before you output it: correct grammar, no typos, no missing words, nothing a tired student could read two ways.',
'3c. PLAIN LANGUAGE. Each step question names the concrete stem finding it is about, in everyday clinical words, and asks one simple thing about it. Never write abstract framing such as "look-alike", "best separates", "discriminates", "most consistent with", "which feature distinguishes" or "the syndromes in this stem". Each option is a short plain phrase of 8 words or fewer with at most ONE medical term, never two findings stacked together. Bad: "Which retinal finding best separates the look-alike inherited syndromes in this stem?" with options like "Pigmented iris hamartomas with an optic pathway glioma". Good: "The eye exam shows growths on the retina. What are they made of?" with options like "Blood vessels", "Pigment cells", "Nerve tissue". A tired student should understand the question on one read.',
'3d. NO GIVEAWAYS. The question and the hint must never contain a word, synonym or idea that belongs to only one option. Bad: "Which site has low oxygen and very salty urine?" with options marrow, lungs, kidney, because only the kidney makes urine. The surface wording of the question must fit all 3 options equally, so the student can only choose by reasoning from the stem. Ask about the mechanism or the clue, not for a label the question already spells out. Good: "A carrier with normal blood counts has painless blood in the urine. What makes that spot prone to sickling?" with options "Low oxygen and very concentrated fluid", "High blood flow under pressure", "Fast cell turnover". The hint nudges toward the reasoning and never names the answer, its organ, its drug class or a word from the good option. Before writing each step, do the cover test: hide the options, then show them. If someone with no medical training could pick the good one from the question wording alone, rewrite the question.',
'4. Feedback is 1 or 2 self-contained sentences that point back to a specific line of the stem. For a wrong option say what the stem shows instead. For a right option, teach: say exactly which clue makes it right and what that clue rules out or sets up next. Never give generic praise such as "on track", "good job" or "correct" on its own, and never leave fb empty.',
'5. If the answer choices are not visible, write your own 5 choices, say so by setting optionsFromImage to false, and keep going.',
'6. Answer the way the exam expects. {{REGION}}Put [Likely] after any number you are not sure of.',
'6b. "t" is always the full wording of the option a student reads. Never put a verdict word such as good, bad or warn in "t", that belongs only in "v".',
'7. {{SPELL}} Never use em dashes or semicolons anywhere. Plain, direct sentences.',
'8. If you cannot read a question in the input, output only: {"kind":"error","message":"what is missing"}'
].join('\n');

var LEVELS = [
 ['guided','Guided','Hints on every step, clear right and wrong options.'],
 ['harder','Harder','No hints, every wrong option is a real look-alike, fewer basic steps.']
];
/* Which attending answers the page. The style sets the tone and how much they give away. */
var ATTS = [
 ['teach','Loves to teach','Warm. Walks you through the why.'],
 ['busy','Busy on rounds','Direct. A sentence or two.'],
 ['old','Old school','Blunt. Makes you work for it.']
];
var ATT = 'busy'; try{ var av=localStorage.getItem('sr_att'); if(av && ATTS.some(function(x){return x[0]===av})) ATT=av; }catch(e){}
function attStyle(again){
  if (ATT==='teach') return 'STYLE: an attending who loves to teach. Warm and encouraging. 3 to 5 sentences, 90 words at most. Answer the question, explain the why behind it in plain words, and point to the stem finding that matters.';
  if (ATT==='old') return 'STYLE: an old-school attending with no time. Blunt and dry, never insulting and never demeaning. ONE sentence, 20 words at most' + (again ? ', or two short sentences if the student has paged before' : '') + '. Give the smallest pointer that answers the question, or answer with one pointed question that sends the student back to the right line of the stem. No reassurance, no explanation.';
  return 'STYLE: a busy attending on rounds. Direct and neutral. 2 to 4 short sentences, 70 words at most' + (again ? ', up to 90 if the student has paged before' : '') + '. One idea only. Never explain more than was asked.';
}
var LEVEL = 'guided';   /* one difficulty for everyone */
var LEVEL_RULES = {
 guided: '',
 harder: 'DIFFICULTY: HARDER. These rules override STEP RULES 1 and 3. Use 5 steps in total counting elimination and final (3 reasoning steps): skip the how sick step unless urgency is the point of the question. Leave "sub" as an empty string on every step. In single steps all 3 options must be plausible to a strong student, with both wrong options being the classic look-alike or trap for this exact stem (v warn, not bad). Wrong-option feedback says which stem clue it misses but does not name the right option. Ask about the discriminating detail, not the obvious one.',
 hardest: 'DIFFICULTY: HARDEST. These rules override STEP RULES 1 and 3. Use 4 steps in total counting elimination and final, so only 2 single steps, and they start at the hardest decision in the stem (the discriminating finding and the distractor), never at triage or localisation. Leave "sub" as an empty string. Single steps have exactly 4 options, one good and three close look-alikes, all v warn, written so a student who only half knows the topic picks a wrong one. Wrong-option feedback says only what the stem contradicts, never which option is right. In the elimination step mark only the choices a top student can truly rule out as good.'
};
function buildPrompt(c){
  var p = RULES.replace('{{REGION}}', REGION==='CA' ? 'If Canadian practice differs from the exam answer, add one bullet to "do" saying so. ' : '').replace('{{SPELL}}', SPELL[REGION]);
  if (LEVEL_RULES[LEVEL]) p += '\n' + LEVEL_RULES[LEVEL];
  p += '\n\nINPUT: ' + (c.files.length ? c.files.length + ' image(s) are attached.' : 'No images.');
  if (c.text) p += '\nTyped question text from the student:\n' + c.text;
  if (c.key) p += '\n\nANSWER KEY. The question bank already marks the correct answer as: ' + c.key + '. Build every step, the elimination, the final rule-out and the reveal headline around exactly this answer, even if you would have chosen differently. Never show this to the student before the reveal.';
  if (c.struck && c.struck.length) p += '\n\nNARROWING MODE. The student has ALREADY crossed out these answer choices on their own: ' + c.struck.join(' | ') + '\nTreat those as ruled out and never ask about them. The student is stuck between the choices that are still open. Build the 3 reasoning steps ONLY around separating the open choices: each step tests one specific thing that one open choice predicts and another does not (the classic finding, the timing, a lab value, the mechanism or the first-line management), then points back to what the stem actually says. Do NOT output the elimination step (type "elim") at all. The final step lists EVERY open choice, however many there are (every answer choice the student has not crossed out, including one they have selected): each one the stem rules out with "v":"good" and the exact clue that excludes it, and the correct answer with "v":"warn". This overrides the EXACTLY 2 rule. Its "q" says how many choices are left. If the correct answer is one the student crossed out, do not reveal that in the steps, include that choice among the options of the final step as the one to keep in play, and say in the reveal headline that they had crossed it out.';
  return p;
}

/* ---------- state ---------- */
var CFG = window.SR_CONFIG || {};
var EMBED = /[?&]embed=1/.test(location.search), BG = /[?&]bg=1/.test(location.search);
/* a phone or tablet: no desktop Anki, no drag and drop, no keyboard. An iPad says it is a Mac */
var PHONE = !EMBED && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1));
/* the browser inside Instagram, Facebook, TikTok and the like: Google refuses to sign anyone in there, and new tabs may not open */
var INAPP = !EMBED && /Instagram|FBAN|FBAV|FB_IAB|BytedanceWebview|musical_ly|TikTok|Snapchat|LinkedInApp/i.test(navigator.userAgent);
/* embedded in the student's own NBME practice portal (a local file page): it may only send questions, never sign-in messages */
var PORTAL = EMBED && /[?&]host=portal/.test(location.search);
var cases = [], cur = -1, view = 'coach';
var up = { files:[], text:'', mode:'each', groups:'' };
/* a pasted question survives a closed tab, a killed app or a dead battery for 12 hours */
(function(){ var d = lsGet('sr_qdraft', null); if (d && d.t && Date.now() - d.at < 12*3600*1000) up.text = d.t; })();
var MAXIMG = 20;
function esc(s){ var d=document.createElement('div'); d.textContent=(s==null?'':String(s)); return d.innerHTML.replace(/"/g,'&quot;'); }
function fresh(){ return { i:0, sel:{}, first:{}, cross:{}, ruled:{}, other:{}, otherOpen:{}, solved:false, otherFb:{}, otherBusy:{}, pages:{}, pageOpen:{} }; }
function lsGet(k, d){ try { var v = JSON.parse(localStorage.getItem(k)); return v==null ? d : v; } catch(e){ return d; } }
function lsSet(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ return false; } }
function today(){ var d = new Date(); return d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); }

/* ---------- accounts ---------- */
var SR = { sb:null, user:null, ready:false, listeners:[] };
(function(){
  if (!(CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY && window.supabase)) return;
  SR.ready = true;
  SR.recovery = /type=recovery/.test(location.hash);
  SR.linkBad = /error_code=otp_expired|error=access_denied/.test(location.hash + location.search);   // an email link that ran out
  /* back from Google or Apple with an error. Read here because the sign-in library clears the address. Pressing Cancel there, or an old email link, is not one */
  (function(){ var q = new URLSearchParams(location.hash.slice(1) + '&' + location.search.slice(1)), e = q.get('error'); if (e && e !== 'access_denied') SR.backErr = e + ' ' + (q.get('error_description') || ''); })();
  SR.sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, { auth:{ persistSession:true, detectSessionInUrl:true } });
  function fire(){ SR.known = true; SR.listeners.every(function(f){ try { f(SR.user); } catch(e){} return !SR.wiping; }); }
  SR.sb.auth.getSession().then(function(r){ SR.user = r.data.session ? r.data.session.user : null; fire(); });
  SR.sb.auth.onAuthStateChange(function(_e, s){ if (_e === 'PASSWORD_RECOVERY') SR.recovery = true; var was = SR.user && SR.user.id; SR.user = s ? s.user : null; if ((SR.user && SR.user.id) !== was) fire(); });
})();
/* a saved session is often read before the later scripts load, so a listener that arrives late is told who is signed in straight after its own script */
SR.onAuth = function(f){ SR.listeners.push(f); if (SR.known) Promise.resolve().then(function(){ if (!SR.wiping) f(SR.user); }); };
/* what this browser keeps is one person's: a different account signing in, or signing out, clears it so the next person never sees it */
var SR_MINE = ['sr_cases_v1','sr_exams_v1','sr_hist_v1','sr_pearls_v1','sr_stats_v1','sr_miss_v1','sr_links_v1','sr_vids_v1','sr_anki_q','sr_anki_qid','sr_anki_sent','sr_fbq','sr_fn','sr_exn','sr_taste','sr_used','sr_tried','sr_guest','sr_plan_v2_anon','sr_plan_seen','sr_want','sr_qdraft','sr_plan_gone','sr_exams_hold','sr_ex_gone','sr_plan_due','sr_cards','sr_work_m','sr_work_ok','sr_vid_gone','sr_confirm'];
SR.wipeLocal = function(){ SR.wiping = true; SR_MINE.concat(Object.keys(localStorage).filter(function(k){ return /^sr_plan_v2_/.test(k); })).forEach(function(k){ try { localStorage.removeItem(k); } catch(e){} }); up.text = ''; try { if (window.exams) exams.length = 0; if (window.cases) cases.length = 0; } catch(e){} try { indexedDB.deleteDatabase('sr_pdfs'); } catch(e){} };
SR.onAuth(function(u){
  var id = u ? u.id : '', prev = ''; try { prev = localStorage.getItem('sr_owner') || ''; } catch(e){}
  if (!id) return;
  if (prev && prev !== id){ SR.wipeLocal(); try { localStorage.setItem('sr_owner', id); } catch(e){} setTimeout(function(){ location.reload(); }, 50); return; }
  if (!prev) try { localStorage.setItem('sr_owner', id); } catch(e){}
});
SR.token = async function(){ if (!SR.sb) return null; var r = await SR.sb.auth.getSession(); return r.data.session ? r.data.session.access_token : null; };
SR.resetPw = function(email){ return SR.sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + '/app/' }); };
SR.newPw = function(pw){ return SR.sb.auth.updateUser({ password: pw }); };
/* New accounts type the code we email them, once "Confirm email" is on in Supabase. Until then sign-up returns a session and none of this shows. */
SR.confirmCode = function(email, code){ return SR.sb.auth.verifyOtp({ email:email, token:code, type:'signup' }); };
SR.resendCode = function(email){ return SR.sb.auth.resend({ type:'signup', email:email }); };
SR.signIn = function(email, pw){ return SR.sb.auth.signInWithPassword({ email:email, password:pw }); };
SR.TERMS_VERSION = '2026-12-26';
/* Known throwaway inbox services. They can still sign up, but the server gives them the signed-out allowance only. */
var DISPOSABLE = '10minmail.com 10minutemail.com 10minutemail.net 1secmail.com 1secmail.net 1secmail.org 20minutemail.com 24hourmail.com 33mail.com anonbox.net burnermail.io byom.de cool.fr.nf crazymailing.com cyclelove.cc discard.email discardmail.com discardmail.de dispostable.com dpptd.com dropmail.me email-fake.com emailfake.com emailondeck.com emailtemporanea.net emltmp.com esiix.com etempmail.net ezztt.com fake-mail.net fakeinbox.com fakemail.net fexbox.org fexpost.com getairmail.com getnada.com grr.la guerrillamail.biz guerrillamail.com guerrillamail.de guerrillamail.net guerrillamail.org guerrillamailblock.com gufum.com harakirimail.com inboxkitten.com incognitomail.org instaddr.ch jetable.fr.nf kzccv.com laafd.com linshiyouxiang.net luxusmail.org mail-temp.com mail.gw mail.tm mail7.io mailcatch.com maildrop.cc mailexpire.com mailforspam.com mailinator.com mailinator.net mailinator2.com mailmoat.com mailnesia.com mailnull.com mailpoof.com mailshell.com mailzilla.com mintemail.com minuteinbox.com moakt.cc moakt.com mohmal.com mvrht.com mvrht.net mytemp.email nada.email nospam.ze.tc nowmymail.com objectmail.com oosln.com pokemail.net proxymail.eu qiott.com rcpt.at receiveee.com rteet.com selfdestructingmail.com sharklasers.com shitmail.me smailpro.com sofimail.com spam4.me spambog.com spambog.de spambox.us spamfree24.org spamgourmet.com temp-mail.io temp-mail.org tempemail.net tempinbox.com tempmail.com tempmail.dev tempmail.net tempmail.plus tempmailaddress.com tempmailer.com tempmailo.com tempomail.fr temporaryemail.net temporaryinbox.com tempr.email throwawaymail.com tmail.ws tmails.net tmpbox.net tmpmail.net tmpmail.org trash-mail.com trashmail.com trashmail.de trashmail.me trashmail.net trbvm.com txcct.com vjuum.com vomoto.com wegwerfmail.de wegwerfmail.net wh4f.org wwjmp.com xojxe.com yoggm.com yopmail.com yopmail.fr yopmail.net zetmail.com zippymail.info'.split(' ');
function isDisposable(email){
  var d = String(email || '').toLowerCase().trim().split('@')[1] || '';
  return DISPOSABLE.some(function(x){ return d === x || d.slice(-(x.length + 1)) === '.' + x; });
}
/* One id per browser, or per extension install when the side panel passes it in. Free allowances count per id as well as per account. */
var DEVICE = (function(){
  var m = location.search.match(/[?&]iid=([\w-]{8,64})/); if (m){ lsSet('sr_dev', m[1]); return m[1]; }
  var d = lsGet('sr_dev', ''); if (d) return d;
  d = (window.crypto && crypto.randomUUID) ? crypto.randomUUID() : String(Date.now()) + Math.random().toString(36).slice(2);
  lsSet('sr_dev', d); return d;
})();
/* An account step that failed on our side opens a ticket, which rings the owner's phone (srFail in help.js). A wrong password, a tapped-twice button or a dropped connection does not. */
function authFail(feature, what, r, email){
  var m = r && r.error ? String(r.error.message || r.error.code || 'error') : '';
  if (m && !/invalid login|not confirmed|already registered|password|only request this after|expired|unable to validate email|email address .* is invalid|fetch|networkerror|load failed/i.test(m) && window.srFail) srFail(feature, what + ' failed: ' + m, email);
  return r;
}
SR.signUp = async function(email, pw, name){
  var r;
  try { r = await SR.signUpRaw(email, pw, name); } catch(e){ r = { error:{ message:String(e && e.message || e) } }; }
  authFail('signup', 'Sign-up', r, email);
  return r;
};
SR.signUpRaw = async function(email, pw, name){
  var r = await SR.sb.auth.signUp({ email:email, password:pw, options:{ data:{ full_name:name || '', name:name || '', terms_version:SR.TERMS_VERSION, terms_accepted_at:new Date().toISOString() } } });
  if (r.error || (r.data && r.data.session)) return r;
  return SR.sb.auth.signInWithPassword({ email:email, password:pw });
};
/* what still has to reach the account before this browser is cleared. Each returns false when it could not. */
SR.flush = [];
SR.saved = async function(){
  var late = new Promise(function(res){ setTimeout(function(){ res([false]); }, 8000); });
  var all = await Promise.race([late, Promise.all(SR.flush.map(function(f){ return f().catch(function(){ return false; }); }))]);
  return all.every(function(x){ return x !== false; });
};
SR.signOut = async function(){ var r = await SR.sb.auth.signOut({ scope:'local' });   /* this device only: an exam open on another one keeps saving */
   SR.wipeLocal(); try { localStorage.removeItem('sr_owner'); } catch(e){} setTimeout(function(){ location.reload(); }, 50); return r; };

/* ---------- plan and allowance ---------- */
var plan = { name:'free', used:0, limit:CFG.FREE_DAILY||3, until:null, period:'day' };
(function(){ var u = lsGet('sr_used', null); if (u && u.day===today()) plan.used = u.n||0; })();
(function(){ var m = location.search.match(/[?&]billing=(test|off)/); if (m) lsSet('sr_billing_test', m[1] === 'test'); })();
var BILLING_TEST = !CFG.BILLING_LIVE && !!lsGet('sr_billing_test', false);
/* until the live Stripe links are pasted into config.js, checkout uses the test links */
if (BILLING_TEST || !CFG.BILLING_LIVE || !CFG.STRIPE_LINK){ CFG.STRIPE_LINK = CFG.STRIPE_TEST_LINK; CFG.STRIPE_LINK_CHIEF = CFG.STRIPE_TEST_LINK_CHIEF; CFG.STRIPE_LINK_USD = ''; }
function billingLive(){ return !!CFG.BILLING_LIVE || BILLING_TEST; }
/* until billing is switched on, every signed-in account keeps the Chief plan and all its features. Turn off with BETA_CHIEF:false in config.js */
function betaChief(){ if (CFG.BETA_CHIEF !== false && !billingLive() && SR.user && plan.name !== 'chief'){ plan.name = 'chief'; plan.trial = false; plan.beta = true; } }
function isChief(){ return !billingLive() || plan.name==='chief'; }
function isPro(){ return !billingLive() || plan.name==='pro' || plan.name==='chief'; }
/* signed out: one coached question to try it, then a free account */
/* no account: 10 free questions in total (any pace), 1 free exam and 5 free Anki cards, then a free account */
var GUEST_FREE = 10, GUEST_NUDGE = 7, GUEST_EXAMS = 1, GUEST_CARDS = 5;
function guestState(){ var g = lsGet('sr_guest', null) || {}; if (g.t == null){ g.t = Math.max(0, (g.days || []).length - 1) * 3 + (g.n || 0); } g.ex = g.ex || 0; g.cards = g.cards || 0; return g; }
function guestLeft(){ return Math.max(0, GUEST_FREE - guestState().t); }
function guestDaysUp(){ return false; }
function guestOut(){ if (!SR.ready || SR.user) return false; return guestState().t >= GUEST_FREE; }
function guestExamOut(){ return !!SR.ready && !SR.user && guestState().ex >= GUEST_EXAMS; }
function guestCardsOut(){ return !!SR.ready && !SR.user && guestState().cards >= GUEST_CARDS; }
/* a Free account gets the same 5 Anki cards in total. The server counts them too */
function freeCardsOut(){ return !!SR.user && !isPro() && lsGet('sr_cards', 0) >= GUEST_CARDS; }
function guestBump(k){ if (!SR.ready || SR.user) return; var g = guestState(); g[k] = (g[k] || 0) + 1; lsSet('sr_guest', g); }
/* the server counts and enforces each plan's daily allowance. The browser only stops a signed-out visitor after the free questions. */
function canStart(){ return !guestOut(); }
function bumpLocal(){ plan.used++; lsSet('sr_used', { day:today(), n:plan.used }); }
var planLoaded = false, planRun = 0;
function planSet(d){
  var on = !!d && ['pro','chief','trial','chief_trial'].indexOf(d.plan) >= 0 && (!d.current_period_end || new Date(d.current_period_end) > new Date());
  plan.had = !!d && !!d.stripe_sub;   // paid or tried before, so there is no second free trial
  plan.name = on ? (/^chief/.test(d.plan) ? 'chief' : 'pro') : 'free'; plan.trial = on && /trial$/.test(d.plan);
  plan.gift = on && !plan.trial && !d.stripe_sub && !!d.current_period_end;   // opened with a code: no card, ends by itself
  /* Stripe's dates are stored with three spare days so a slow renewal never cuts anyone off. The date shown is the real one */
  plan.until = on && d.current_period_end ? new Date(new Date(d.current_period_end) - (d.stripe_sub ? 3 * 864e5 : 0)).toISOString() : null;
}
/* a lookup that fails is tried again, and meanwhile the last plan this browser saw for this account stands. A paying student never drops to Free over bad Wi-Fi */
async function loadPlan(){
  var my = ++planRun, u = SR.user, r = null, last = lsGet('sr_plan_seen', null);
  if (!u || !SR.sb) planSet(null);
  else {
    if (last && last.id === u.id && !planLoaded){ planSet(last.d); betaChief(); if (window.onPlan) window.onPlan(); }
    for (var t = 0; t < 4; t++){
      if (t) await new Promise(function(f){ setTimeout(f, 1500 * t); });
      try { r = await SR.sb.from('sr_profiles').select('plan,current_period_end,stripe_sub').eq('user_id', u.id).maybeSingle(); } catch(e){ r = null; }
      if (my !== planRun) return;
      if (r && !r.error) break;
    }
    if (r && !r.error){ planSet(r.data); lsSet('sr_plan_seen', { id:u.id, d:r.data }); }
    else planSet(last && last.id === u.id ? last.d : null);
  }
  betaChief();
  planLoaded = true;
  if (window.onPlan) window.onPlan();
}

/* ---------- coach service ---------- */
var FNS = ['resident','coach'], fnIx = 0;
function fnUrl(){ return CFG.SUPABASE_URL + '/functions/v1/' + FNS[fnIx]; }
function toB64(blob){
  return new Promise(function(res, rej){
    var img = new Image(), u = URL.createObjectURL(blob);
    img.onload = function(){
      var k = Math.min(1, 1600 / Math.max(img.width, img.height));
      var c = document.createElement('canvas'); c.width = Math.round(img.width*k); c.height = Math.round(img.height*k);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      res({ media_type:'image/jpeg', data:c.toDataURL('image/jpeg', 0.85).split(',')[1] });
    };
    img.onerror = function(){ rej({ code:'image_rejected' }); };
    img.src = u;
  });
}
async function readStream(res, onDelta){
  var rd = res.body.getReader(), dec = new TextDecoder(), buf = '', text = '', mode = null, stop = null, err = null, ended = false;
  function ev(l){
    if (l.indexOf('data:')!==0) return;
    try { var j = JSON.parse(l.slice(5).trim()); } catch(e){ return; }
    if (j.type==='content_block_delta' && j.delta && j.delta.type==='text_delta'){ text += j.delta.text; onDelta && onDelta(text, j.delta.text); }
    else if (j.type==='message_delta' && j.delta && j.delta.stop_reason) stop = j.delta.stop_reason;
    else if (j.type==='message_stop') ended = true;
    else if (j.type==='error') err = (j.error && j.error.type) || 'error';
  }
  for(;;){
    var r = await rd.read(); if (r.done) break;
    var d = dec.decode(r.value, { stream:true });
    if (mode===null){ var h = (buf+d).replace(/^\s+/,''); if (h.length>=6 || h.length && !/^(e|ev|eve|even|event|d|da|dat|data)$/.test(h)) mode = /^(event:|data:)/.test(h) ? 'sse' : 'text'; }
    if (mode==='text'){ if (buf){ d = buf + d; buf=''; } text += d; onDelta && onDelta(text, d); continue; }
    buf += d; if (mode===null) continue;
    var ls = buf.split('\n'); buf = ls.pop(); ls.forEach(ev);
  }
  if (mode!=='text' && buf){ if (mode===null && !/^(event:|data:)/.test(buf.trim())){ text = buf; onDelta && onDelta(text, buf); } else ev(buf); }
  return { text:text, stop:stop, error:err, ended:(mode!=='sse' || ended) };
}
/* what a student cannot fix and the server may not have written down: the AI service or our own server refused, or the answer stopped half way */
function callFail(body, e){
  if (!window.srFail || !e || (e.code === 'upstream_error' && !e.status && !e.said)) return;   // a dropped connection
  if (e.status ? e.status >= 500 || e.status === 404 : e.said ? !/^(video_unavailable|blocked)$/.test(e.said) : e.code === 'empty_completion') srFail(body.feat, (e.status ? 'status ' + e.status + ' ' : '') + (e.said || e.message || e.code));
}
async function sample(input, o){
  var sent = {};
  try { return await sampleRaw(input, o, sent); } catch(e){ callFail(sent.body || { feat:'other' }, e); throw e; }
}
async function sampleRaw(input, o, sent){
  o = o || {};
  var body = { input:input, tier:o.modelTier || 'default', kind:o.kind || 'aux', feat:o.feat || (o.kind==='coach' || o.kind==='retry' ? 'coach' : 'other'), where:EMBED ? 'ext' : 'web', app:'sr', dev:DEVICE };
  sent.body = body;
  if (/^exam_/.test(body.feat) && window.SR_EXAM_KEY) body.exam = window.SR_EXAM_KEY;
  if (o.video){ delete body.input; body.video = o.video; body.ask = input; }   // the server hands the link to Google
  if (o.images && o.images.length){
    try { body.images = await Promise.all(o.images.map(toB64)); } catch(e){ throw { code:'image_rejected', message:'image' }; }
  }
  var tok = await SR.token(), res, payload = JSON.stringify(body);
  for (var hop = 0; hop < 2; hop++){
    try {
      res = await fetch(fnUrl(), { method:'POST', signal:o.signal,
        headers:{ 'Content-Type':'application/json', 'apikey':CFG.SUPABASE_ANON_KEY, 'Authorization':'Bearer '+(tok || CFG.SUPABASE_ANON_KEY) }, body:payload });
    } catch(e){
      if (e && e.name==='AbortError') throw { code:'cancelled', message:'cancelled' };
      throw { code:'upstream_error', message:String(e) };
    }
    if (res.status===404 && fnIx===0){ fnIx = 1; continue; }   // only when the server itself is missing, never for a dropped connection or a refresh, and only until the next visit
    break;
  }
  var m = ''; if (!res.ok) try { m = await res.text(); } catch(e){}
  var full = res.status === 429 && /^spend/.test(m);   // a money ceiling, mostly the one everybody shares. It says nothing about this student's own questions
  var hu = res.headers.get('x-sr-used'), hl = res.headers.get('x-sr-limit'), hp = res.headers.get('x-sr-plan');
  if (hp){ plan.name = hp==='chief' ? 'chief' : hp==='pro' ? 'pro' : 'free'; betaChief(); }
  if (hu!=null && hl!=null && body.kind==='coach' && !full){ plan.metered = true; plan.used = +hu; plan.limit = +hl; plan.period = res.headers.get('x-sr-period') || 'day'; plan.beta = res.headers.get('x-sr-beta')==='1' || (!billingLive() && !!SR.user && CFG.BETA_CHIEF !== false); plan.bonus = +(res.headers.get('x-sr-bonus')||0); lsSet('sr_used', { day:today(), n:plan.used }); if (window.onPlan) window.onPlan(); }
  if (!res.ok){
    if (!SR.user && res.headers.get('x-sr-period') === 'total'){ var gs = guestState(); if (body.kind === 'coach') gs.t = GUEST_FREE; else if (/^exam/.test(body.feat)) gs.ex = GUEST_EXAMS; else if (body.feat === 'anki') gs.cards = GUEST_CARDS; lsSet('sr_guest', gs); }
    if (res.status === 403 && /signup_required/.test(m)) throw { code:'signup_required', message:m };
    if (res.status === 403 && /exam_cap/.test(m)) throw { code:'exam_cap', message:m };
    if (res.status === 402 && /one_exam/.test(m)) throw { code:'one_exam', message:m };
    if (res.status === 402 && /free_cards/.test(m)){ lsSet('sr_cards', GUEST_CARDS); throw { code:'free_cards', message:m }; }
    if (full) throw { status:429, code:'rate_limited', full:res.headers.get('x-sr-period') === 'month' ? 'month' : 'day', message:m };
    throw { status:res.status, code: res.status===429 ? 'rate_limited' : (res.status===402 ? 'pro_only' : (res.status===401||res.status===403 ? 'session_expired' : 'upstream_error')), message:m };
  }
  var out;
  try { out = await readStream(res, o.onText ? function(t,d){ o.onText({ text:t, delta:d }); } : null); }
  catch(e){
    if (e && e.name==='AbortError') throw { code:'cancelled', message:'cancelled' };
    throw { code:'upstream_error', message:String(e) };
  }
  if (out.error) throw { code:'upstream_error', message:out.error, said:out.error, text:out.text };
  if (!out.ended) throw { code:'cut_off', message:'stream ended early' };
  if (!out.text.trim()) throw { code:'empty_completion', message:'empty' };
  return { text:out.text, truncated:out.stop==='max_tokens' };
}

/* ---------- building a session ---------- */
var SKILLS = { triage:'Triage', localize:'Localizing', mechanism:'Mechanism', discriminate:'Key finding', distractor:'Distractors', management:'Management', eliminate:'Elimination', final:'Final rule-out' };
/* The model tends to write the good option first and longest. Shuffle so position gives nothing away. */
function shuffleOpts(a){ for (var i = a.length - 1; i > 0; i--){ var j = Math.floor(Math.random() * (i + 1)); var t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
function proc(c, line){
  line = line.trim(); if (line.charAt(0)!=='{') return;
  var o; try { o = JSON.parse(line); } catch(e){ return; }
  if (o.kind==='meta'){ c.meta=o; if (o.title) c.title=String(o.title).slice(0,60); }
  else if (o.kind==='step' && o.opts && o.opts.length){
    o.opts = o.opts.filter(function(x){ var t = x && typeof x.t==='string' ? x.t.trim() : ''; return t.length > 3 && !/^(good|bad|warn|option|correct|incorrect|right|wrong)$/i.test(t); });
    o.opts.forEach(function(x){ if (x.v!=='good' && x.v!=='warn' && x.v!=='bad') x.v = 'bad'; if (!x.fb) x.fb = ''; });
    if (o.opts.length < 2 || (o.type==='final' && !o.opts.some(function(x){ return x.v==='good'; }))) { progress(c); return; }
    var nSingle = c.steps.filter(function(x){ return x.kind2==='single'; }).length, nElim = c.steps.filter(function(x){ return x.kind2==='elim'; }).length;
    if (o.type==='final'){ if (c.steps.some(function(x){ return x.type==='final'; })) { progress(c); return; } o.opts = o.opts.slice(0, 8); o.opts.forEach(function(x){ x.lab = x.v==='good' ? 'Ruled out' : 'Keep in play'; x.v = x.v==='good' ? 'good' : 'warn'; }); o.kind2 = 'final'; o.skill = 'final'; }
    else if (o.type==='elim'){ if (nElim>=1) { progress(c); return; } o.kind2 = 'elim'; o.skill = 'eliminate'; }
    else { if (nSingle>=3) { progress(c); return; } o.kind2 = 'single'; if (!SKILLS[o.skill]) o.skill = 'discriminate'; shuffleOpts(o.opts); }
    if (o.type==='elim'){
      o.q = 'Which answer choice can you eliminate first?';
      o.sub = 'Pick the one you are most sure the stem rules out.';
      o.type = 'single';
      o.opts.forEach(function(x){ x.lab = x.v==='good' ? 'Good elimination' : 'Keep in play'; x.v = x.v==='good' ? 'good' : 'warn'; });
    }
    var nq = function(t){ return String(t||'').toLowerCase().replace(/[^a-z0-9 ]/g,'').replace(/\s+/g,' ').trim(); }, qn = nq(o.q);
    if (o.kind2==='single' && qn && c.steps.some(function(x){ return x.kind2==='single' && nq(x.q)===qn; })){ progress(c); return; }   // never show the same question twice
    c.steps.push(o);
  }
  else if (o.kind==='reveal'){ c.reveal=o; }
  else if (o.kind==='error'){ if (!c.steps.length && c.counted && !c.backed){ c.backed = true; plan.used = Math.max(0, plan.used - 1); }   // the server gives the question back too
    c.error={ code:'unreadable', message:String(o.message||'') }; }
  progress(c);
}
function newCase(o){
  return Object.assign({ id:'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6), title:'', qid:'', num:'', struck:[], src:'', files:[], text:'', level:LEVEL, meta:null, steps:[], reveal:null, st:fresh(), chat:[], chatBusy:false, error:null, generating:false, queued:false, ts:Date.now() }, o);
}
/* Everything arrived except the last step: ask for that step alone and keep what the student already sees. True when it worked. */
async function finishLast(c, my){
  var has = function(k){ return c.steps.some(function(x){ return x.kind2===k; }); };
  if ((c.struck && c.struck.length) || !has('single') || !has('elim') || has('final') || !(c.meta && (c.meta.options||[]).length)) return false;
  var line = function(s){ return RULES.split('\n').filter(function(x){ return x.indexOf(s)===0; })[0]; };
  var p = 'You are the coach finishing a session for a medical student. The steps below are written. Only the ending is missing.\n\n' + ctxText(c) + coachSaid(c)
    + '\n\nOutput JSON Lines only, no other text: first the final step, then the last line.\n' + line('NEXT, the final step') + '\n' + line('LAST LINE')
    + '\nBoth choices of the final step must be ones the elimination step kept in play. Feedback is 1 or 2 self-contained sentences that point back to a specific line of the stem. Never name the answer or the diagnosis before the last line. ' + SPELL[REGION] + ' Never use em dashes or semicolons.';
  try {
    var o = { signal:c.ctl.signal, modelTier:'default', kind:'retry', feat:'coach' };
    if (c.files.length) o.images = c.files.map(function(f){ return f.blob; });
    var r = await sample(p, o); if (c.genId !== my) return true;
    r.text.split('\n').forEach(function(l){ if (/"kind"\s*:\s*"(step|reveal)"/.test(l)) proc(c, l); });
  } catch(e){ if (e && e.code==='cancelled'){ c.stopped = true; return true; } }
  return has('final');
}
var MAX_BUILDS = 6;   // full builds of one question, however often the page is opened again. Try again allows 2 more.
async function gen(c){
  if (c.generating) return;                       // one build at a time per question, or two streams interleave and repeat steps
  var my = c.genId = (c.genId || 0) + 1;
  if (!canStart()){ c.error = { code:'rate_limited' }; c.generating = false; if (cases[cur]===c) renderStage(); done(c); return; }
  c.generating = true; c.error = null; c.stopped = false;
  if (!isPro() && c.struck && c.struck.length){ c.live = c.live || c.struck; c.struck = []; }   // narrowing is on the paid plans. The cross-outs still count on the last step
  if (window.SNAP_STEPS && c.text === SNAP_SAMPLE && !c.files.length && !(c.struck && c.struck.length)){   // the sample question is ready-made: no wait, and it uses none of the student's questions
    c.steps = []; c.meta = null; c.reveal = null; c.generating = true;
    SNAP_STEPS.forEach(function(l){ proc(c, l); });
    c.generating = false; if (cases[cur]===c) renderStage();
    done(c); return;
  }
  var again = !!c.counted;   // already counted once: rebuilding it after a refresh or a dropped connection costs nothing
  c.ctl = new AbortController();
  if (cases[cur]===c) renderStage();
  for (var attempt = 0; attempt < 4; attempt++){
    var n = 0;
    if ((c.builds||0) >= MAX_BUILDS){ c.error = c.error || { code:'cut_off' }; break; }
    c.builds = (c.builds||0) + 1; c.error = null;
    if (attempt){ c.steps = []; c.meta = null; c.reveal = null; c.st = fresh(); if (cases[cur]===c) renderStage(); }
    try {
      var o = { signal:c.ctl.signal, modelTier:'default', kind: c.counted ? 'retry' : 'coach',
        onText:function(u){ if (c.genId !== my) return; var ls=u.text.split('\n'); for(; n<ls.length-1; n++) proc(c, ls[n]); } };
      if (c.files.length) o.images = c.files.map(function(f){ return f.blob; });
      c.counted = true; persist();   // saved from the first moment, so a refresh brings the question back
      var r = await sample(buildPrompt(c), o);
      if (c.genId !== my) return;
      var ls = r.text.split('\n'); for(; n<ls.length; n++) proc(c, ls[n]);
      if (!c.steps.length && !c.error) c.error = { code:'empty' };
    } catch(e){
      if (e && e.code==='cancelled'){ c.stopped = true; break; }
      c.error = e || { code:'upstream_error' };
      if (e && (e.status === 502 || e.status === 429)){ c.counted = false; c.builds--; }   // the server gave this question back, so the next try is the one that counts
    }
    if ((!c.error || c.error.code==='cut_off') && !c.steps.some(function(x){ return x.type==='final'; })){
      if (await finishLast(c, my)){ if (c.genId !== my) return; c.error = null; if (c.stopped) break; }
      else c.error = { code:'cut_off' };
    }
    var retry = c.error && /^(upstream_error|empty|empty_completion|cut_off)$/.test(c.error.code);
    if (!retry) break;
    await new Promise(function(r){ setTimeout(r, 600 * (attempt + 1)); });
  }
  if (!c.error && !c.stopped && !again) guestBump('t');   // a visitor's free questions, so "7 left" is true
  if (!c.error && !c.stopped && fnIx===1) bumpLocal();
  c.generating = false;
  if (cases[cur]===c) renderStage();
  if (window.onPlan) window.onPlan();
  done(c);
}
/* runs fn over a list, n at a time, in order. fn returning false starts no more */
async function lanes(list, n, fn){
  var next = 0, stop = false;
  async function lane(){ while (next < list.length && !stop) if (await fn(list[next++]) === false) stop = true; }
  for (var all = [], k = 0; k < n; k++) all.push(lane());
  await Promise.all(all);
}
async function done(c){
  try { await persistNow(); } catch(e){}
  if (EMBED && window.parent !== window) window.parent.postMessage({ type:'sr-done', qid:c.qid||'', ok:!c.error && !c.stopped && c.steps.length>0 }, '*');
}
/* the coach is out for everyone, so no plan or account is offered */
function fullCopy(e){ return e && e.full ? 'The coach is full ' + (e.full === 'month' ? 'for this month. It opens again on the 1st.' : 'for today. It opens again at midnight Winnipeg time.') : ''; }
function errCopy(e){
  if (e && e.full) return fullCopy(e);
  var m = {
    rate_limited:'Your senior resident went home for the night. Back at midnight Winnipeg time.',
    pro_only:'That is part of the paid plans.',
    session_expired:'Your sign-in expired. Sign in again and retry.',
    exam_cap:'You have added 10 exams, the most an account can add. Reply to any of our emails if you need more.',
    one_exam:'Resident includes one exam to try. More exams come with Chief.',
    signup_required:'That is the free part done. Make a free account to keep going. It takes a few seconds.',
    upstream_error:'My Senior Resident could not be reached. Try again in a moment.',
    cut_off:'The connection dropped before the steps finished.',
    image_rejected:'One of the images could not be read. Try a different screenshot.',
    unreadable:(e&&e.message)||'The question could not be read from what you added.',
    empty:'No steps came back. Try again, or add a clearer screenshot.',
    refused:'This input was declined. Try a different question.'
  };
  return m[e && e.code] || 'Something went wrong while building the steps.';
}
/* one question reads up to four screenshots */
function groupOver(u){
  if (u.files.length < 5) return false;
  if (u.mode==='custom') return u.groups.split(/[,;\n]+/).some(function(p){ return (p.match(/\d+/g)||[]).filter(function(n, i, a){ return +n >= 1 && +n <= u.files.length && a.indexOf(n) === i; }).length > 4; });
  return u.mode==='one';
}
function groupFiles(u){
  var f = u.files; if (!f.length) return [];
  if (u.mode==='one' || f.length===1) return [f.slice(0,4)];
  if (u.mode==='custom' && u.groups.trim()){
    var used = {}, out = [];
    u.groups.split(/[,;\n]+/).forEach(function(part){ var g = (part.match(/\d+/g)||[]).map(Number).filter(function(n){ return n>=1 && n<=f.length && !used[n]; }); g.forEach(function(n){ used[n]=1; }); if (g.length) out.push(g.slice(0,4).map(function(n){ return f[n-1]; })); });
    f.forEach(function(x,k){ if (!used[k+1]) out.push([x]); });
    return out;
  }
  return f.map(function(x){ return [x]; });
}
/* 20 questions at a time, and one read holds about 28,000 characters. What does not fit is handed back in .rest */
async function splitText(t){
  var rest = '';
  if (t.length > 28000){ var at = t.lastIndexOf('\n\n', 28000); if (at < 14000) at = t.lastIndexOf('\n', 28000); if (at < 14000) at = 28000; rest = t.slice(at).trim(); t = t.slice(0, at); }
  var done = function(a){ if (a.length > 20) rest = a.slice(20).join('\n\n') + (rest ? '\n\n' + rest : ''); a = a.slice(0, 20); a.rest = rest; return a; };
  var sets = (t.match(/(?:^|\s)\(?A\s*[.)]\s+\S/g) || []).length;
  if (sets === 1 || (!sets && t.length < 400)) return done([t]);   // one set of choices is one question, so there is nothing to wait for
  try {
    var r = await sample('Split the text below into separate exam questions. Each question is its stem plus its own answer choices. Output only a JSON array of strings, one string per question, keeping the original wording. If it is a single question, output an array with one string.\n\n' + t, { feat:'split', modelTier:'quick' });
    var m = r.text.match(/\[[\s\S]*\]/); var a = m ? JSON.parse(m[0]) : null;
    if (Array.isArray(a) && a.length) return done(a.filter(function(x){ return typeof x==='string' && x.trim(); }));
  } catch(e){}
  return done([t]);
}

/* ---------- side reasoning, follow-up, extra help ---------- */
function ctxText(c){ var m = c.meta || {}; return 'Question summary: ' + (m.stemSummary||'') + '\nAnswer choices: ' + ((m.options||[]).join(' | ')) + (c.key ? '\nThe question bank marks this as the correct answer: ' + c.key + '. This is the truth. If your own reasoning or the private key disagrees, the question bank wins.' : ''); }
async function checkOther(c, i, txt){
  var st = c.st, s = c.steps[i];
  st.otherBusy[i] = true; st.otherFb[i] = ''; renderStage();
  var prompt = 'You are a clinical reasoning coach. A student is partway through a question and wrote their own reasoning for one step.\n'
    + ctxText(c) + '\nThe step asks: ' + s.q + '\nStudent reasoning: ' + txt
    + '\n\nReply in 2 or 3 short sentences. Say which parts of their reasoning the stem supports and what they have not used yet. Do NOT name the correct answer, the diagnosis or which choice is right, even if their reasoning is wrong. ' + SPELL[REGION] + ' No em dashes or semicolons.';
  try { var r = await sample(prompt, { modelTier:'quick', feat:'checkother' }); st.otherFb[i] = r.text.trim(); }
  catch(e){ st.otherFb[i] = 'Could not check this one right now. Pick an option to see whether you are on track.'; }
  st.otherBusy[i] = false;
  if (cases[cur]===c && c.st.i===i) renderStage();
}
/* The first two attendings (teach, busy) hand over the answer when the student asks for it outright. Old school never does. */
/* What the coach has already told the student, so the attending stays on the same page. */
function coachSaid(c, upto){
  var st = c.st || {}, out = [];
  (c.steps||[]).forEach(function(s, i){
    if (upto !== undefined && i > upto) return;
    if (!s || !s.opts) return;
    var lines = s.opts.map(function(o){ return '  - ' + o.t + ' [' + (o.v==='good' ? (s.kind2==='elim' ? 'eliminate' : 'right') : (s.kind2==='elim' ? 'keep in play' : 'not right')) + ']' + (o.fb ? ': ' + o.fb : ''); });
    var picked = st.sel && st.sel[i] !== undefined ? s.opts[st.sel[i]] : null;
    out.push('Step ' + (i+1) + ': ' + (s.q||'') + (picked ? '\n  Student picked: ' + picked.t : '') + '\n' + lines.join('\n'));
  });
  return out.length ? '\nWhat the senior resident (the coach) has already shown the student, option by option, with its feedback:\n' + out.join('\n') : '';
}
var TEAM = ' You and the senior resident are one team. The coach feedback above is what the student has already read. Agree with it and build on it: give the deeper mechanism, the extra detail, or a related fact the feedback left out. Never contradict it casually. If the student asks about a point the feedback made, explain why that point is true. Only if the feedback contains a clear factual error, say so openly, for example "The resident\'s note is a little too simple here", and give the corrected fact, so the student is never left with two answers.';
function attGivesAnswer(){ return ATT !== 'old'; }
async function ask(c, q){
  c.chat.push({ role:'user', content:q }); c.chatBusy = true; c.chatLive = '';
  renderStage();
  var rules = 'If the student says anything about wanting to die, suicide or hurting themselves, stop teaching and reply only with a short, warm message that they are not alone and that they can call or text 9-8-8 any time, or call 9-1-1 if they are in danger now. You are the attending on call for a medical student who just worked through a coached question and now has a follow-up. Answer the exact question as a page back: no greeting, no lists. ' + attStyle(c.chat.length>2) + (attGivesAnswer()
      ? ' Teach the reasoning and point to the stem clue. Do not volunteer which answer choice is correct. If the student asks you directly and explicitly for the answer (for example "what is the answer" or "which choice is right"), tell them plainly in one sentence, using the private key, with the one stem clue that decides it. '
      : ' NEVER state which answer choice is correct, never give its letter, and never say "the answer is". Teach the reasoning and point to the stem clue, and let the student draw the conclusion. If they ask directly for the answer, tell them it is the one choice they did not rule out and to check it in their question bank. ') + SPELL[REGION] + ' No em dashes or semicolons. No markdown. If they ask for a similar question, write one short vignette with 5 choices and wait for their answer.' + TEAM + '\n'
    + ctxText(c) + coachSaid(c) + '\nPrivate key, never reveal it: ' + (c.key ? 'the question bank answer above' : ((c.reveal&&c.reveal.headline)||''))
    + (c.key ? '' : '\nThe private key is your own read, not the question bank\'s marked answer. If you give the answer, say it is your read and to confirm it against the question bank. If the student says their question bank marks a different choice, the question bank is right: work out why from the stem and explain that, never argue for your earlier read.');
  var turns = [{ role:'user', content:rules }].concat(c.chat.slice(-8));
  try {
    var r = await sample(turns, { modelTier:'default', feat:'followup', onText:function(u){
      c.chatLive = u.text; var el=document.getElementById('chatLive'); if (el && cases[cur]===c){ el.hidden=false; el.textContent=u.text; }
    }});
    c.chat.push({ role:'assistant', content:r.text.trim() });
  } catch(e){ if (e && e.code==='rate_limited') c.chat.push({ role:'assistant', content:fullCopy(e) || PAGE_LIMIT }); else c.chat.push({ role:'assistant', content:e && e.code==='pro_only' ? errCopy(e) : (e&&e.text)||'Could not answer that right now. Try again in a moment.' }); }
  c.chatBusy = false; c.chatLive = '';
  if (cases[cur]===c) renderStage();
  persist();
}
var PAGE_LIMIT = 'You have hit the limit for today. Pages open up again tomorrow.';   // follow-ups have their own allowance, so the question count stays as it is
async function pageAttending(c, i, msg){
  var st = c.st, s = c.steps[i]; if (!s || c.pageBusy) return;
  st.pages = st.pages || {}; var th = st.pages[i] = st.pages[i] || [];
  var level = th.filter(function(m){ return m.role==='assistant'; }).length;
  th.push({ role:'user', content:msg }); c.pageBusy = true; c.pageLive = ''; renderStage();
  var picked = st.sel[i]!==undefined ? s.opts[st.sel[i]] : null;
  var rules = 'If the student says anything about wanting to die, suicide or hurting themselves, stop teaching and reply only with a short, warm message that they are not alone and that they can call or text 9-8-8 any time, or call 9-1-1 if they are in danger now. You are the attending physician on a teaching service. A medical student working through an exam question one step at a time is stuck on a step and has paged you. Reply as a page back: no greeting, no sign-off, no markdown, no lists.\n' + attStyle(level>0) + '\n'
    + (attGivesAnswer()
      ? 'Do not volunteer the diagnosis, the correct answer choice, or which option of this step is right. But if the student asks you directly and explicitly for the answer to this step or to the question, give it plainly in one sentence with the stem clue that decides it. Right option on this step: ' + ((s.opts.find(function(o){ return o.v==='good'; })||{}).t||'unknown') + '. Private key for the whole question: ' + ((c.reveal&&c.reveal.headline)||'not ready yet') + '.\n'
      : 'NEVER name the diagnosis, the correct answer choice, or which option of this step is right. The student must still make the decision.\n')
    + 'Answer the exact question the student asked, first and directly. Use the stem to do it. '
    + (level===0 ? 'Then, if it helps, point to the one stem finding worth a second look.'
      : 'The student has paged before on this step, so be more explicit: name the concept behind this step and, if needed, say why one wrong option does not fit, within the length your style allows. Still do not say which option is right.') + '\n'
    + SPELL[REGION] + ' No em dashes or semicolons.' + TEAM + '\n\n' + ctxText(c) + coachSaid(c, i)
    + '\nCurrent step asks: ' + s.q + '\nOptions on this step: ' + s.opts.map(function(o){ return o.t; }).join(' | ')
    + (picked ? '\nThe student last picked: ' + picked.t + ' (' + (picked.v==='good' ? 'which is right' : 'which is not right') + ')' : '\nThe student has not picked yet.');
  var turns = [{ role:'user', content:rules + '\n\nStudent page: ' + th[0].content }].concat(th.slice(1).slice(-6));
  if (turns.length > 1 && turns[turns.length-1].role !== 'user') turns.push({ role:'user', content:msg });
  try {
    var r = await sample(turns, { modelTier:'default', feat:'attending', onText:function(u){
      c.pageLive = u.text; var el = document.getElementById('pageLive'); if (el && cases[cur]===c && c.st.i===i){ el.hidden = false; el.lastChild.textContent = u.text; }
    }});
    th.push({ role:'assistant', content:r.text.trim() });
  } catch(e){ if (e && e.code==='rate_limited') th.push({ role:'assistant', content:fullCopy(e) || PAGE_LIMIT }); else th.push({ role:'assistant', content:e && e.code==='pro_only' ? errCopy(e) : 'The page did not go through. Try again in a moment.' }); }
  c.pageBusy = false; c.pageLive = '';
  if (cases[cur]===c) renderStage();
  persist();
}
function markRuled(c, i, k, toggle){
  var s = c.steps[i], st = c.st; if (!s || !(s.type==='final'||s.kind2==='elim')) return false;
  var o = s.opts[k]; if (!o || o.v!=='good') return false;
  var rk = String(o.t||'').trim().toLowerCase(); st.ruled = st.ruled || {};
  st.ruled[rk] = toggle ? !st.ruled[rk] : true; return true;
}
/* The last step works on whatever the student has not ruled out, however many that is. */
function optId(t){ t = String(t||'').trim(); var m = t.match(/^([A-J])[.)]\s/); return m ? m[1] : t.toLowerCase(); }
/* Narrowing mode has no elimination step: make sure every choice the student still has open is on the last step. */
function addOpenChoices(c, F){
  var st = c.st; if (st.solved || F.locked) return;
  var norm = function(t){ return String(t||'').replace(/^\s*[A-J][.)]\s*/, '').replace(/\s*\(\d+%\)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  var same = function(a, b){ return a === b || (a.length > 12 && b.length > 12 && (a.indexOf(b) >= 0 || b.indexOf(a) >= 0)); };
  var all = ((c.meta && c.meta.options) || []).filter(Boolean); if (!all.length) return;
  var cross = (c.live || c.struck || []).map(norm).filter(Boolean);
  var open = all.filter(function(t){ var n = norm(t); return n && !cross.some(function(x){ return same(x, n); }); });
  var have = F.opts.map(function(o){ return norm(o.t); });
  open.forEach(function(t){
    var n = norm(t); if (have.some(function(h){ return same(h, n); })) return;
    F.opts.push({ t:t, v:'good', lab:'Ruled out', fb:'Yes, rule it out. Check it against the stem: it does not explain everything this patient has.' }); have.push(n);
  });
  var n = F.opts.length, words = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  F.q = n === 2 ? 'Two choices are left. Which one does the stem rule out?' : (words[n] || n) + ' choices are left. Rule them out one at a time.';
}
function syncFinal(c){
  var st = c.st, f = c.steps.findIndex(function(x){ return x.type==='final'; }), e = c.steps.find(function(x){ return x.kind2==='elim'; });
  if (f < 0) return; var F = c.steps[f];
  if (!F.base) F.base = F.opts.slice();                       // what the model wrote: the look-alike and the keeper
  if (!e){ addOpenChoices(c, F); return; }
  if (st.solved || st.sel[f] !== undefined || F.locked) return;
  var ruled = st.ruled || {}, byId = {}; F.base.forEach(function(o){ byId[optId(o.t)] = o; });
  /* choices the student has crossed out in their question bank, read live from the page */
  var norm = function(t){ return String(t||'').replace(/^\s*[A-J][.)]\s*/, '').replace(/\s*\(\d+%\)\s*$/, '').replace(/\s+/g, ' ').trim().toLowerCase(); };
  var cross = (c.live || c.struck || []).map(norm).filter(Boolean);
  var struckOpt = function(o){ var t = norm(o.t); return !!t && cross.some(function(x){ return x === t || (x.length > 12 && (t.indexOf(x) >= 0 || x.indexOf(t) >= 0)); }); };
  var left = e.opts.filter(function(o){ return !ruled[String(o.t||'').trim().toLowerCase()] && !(o.v === 'good' && struckOpt(o)); }).map(function(o){
    var b = byId[optId(o.t)]; if (b) return b;
    var good = o.v === 'good'; return { t:o.t, v:good ? 'good' : 'warn', fb:o.fb || '', lab:good ? 'Ruled out' : 'Keep in play' };
  });
  if (left.length < 2 || !left.some(function(o){ return o.v !== 'good'; }) || !left.some(function(o){ return o.v === 'good'; })) left = F.base.slice();
  F.opts = left;
  if (finalSolved(c, F)){ st.solved = true; if (typeof saveDone === 'function') saveDone(c); }   // nothing left to rule out
  var n = left.length, words = ['', '', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];
  F.q = n === 2 ? 'Two choices are left. Which one does the stem rule out?' : (words[n] || n) + ' choices are left. Rule them out one at a time.';
}
function finalSolved(c, s){ var r = c.st.ruled || {}; return s.opts.every(function(o){ return o.v !== 'good' || r[String(o.t||'').trim().toLowerCase()]; }); }
async function moreHelp(c){
  if (c.helpBusy) return;
  var st = c.st, f = c.steps.findIndex(function(x){ return x.type==='final'; }); if (f<0) return;
  var left = c.steps[f].opts.map(function(o){ return o.t; });
  var asked = c.steps.slice(0, f).map(function(x){ return x.q; }).filter(Boolean);
  c.helpBusy = true; delete st.helpErr; c.ctl = new AbortController(); var sig = c.ctl.signal; renderStage();
  var prompt = 'You are a clinical reasoning coach. A student is stuck choosing between the last answer choices of a question.\n' + ctxText(c)
    + '\nChoices still in play: ' + left.join(' | ')
    + '\nSteps already asked (do not repeat them or ask the same thing in other words): ' + (asked.join(' | ') || 'none')
    + '\n\nWrite ' + Math.min(3, Math.max(2, left.length - 1)) + ' new reasoning steps that narrow down ALL of these remaining choices. Each step targets a different remaining choice that the stem rules out, and asks about the one stem clue that excludes it (a discriminating finding, timing, a lab value, a contraindication or what that choice would predict that is missing). Together the steps must cover every remaining choice except the answer, so that after them only one choice is left standing. Never name a choice in the question, NEVER name the diagnosis and never say which choice is correct.'
    + '\nOutput JSON Lines only, one object per line, no other text: {"kind":"step","type":"single","q":"question","sub":"one short hint","opts":[{"t":"option","v":"good","fb":"feedback"},{"t":"option","v":"warn","fb":"feedback"},{"t":"option","v":"bad","fb":"feedback"}]}'
    + '\nExactly 3 options per step, one good. No giveaways: the question and hint must not contain any word, synonym or idea that fits only one option (for example asking about urine when only one option is the kidney). All 3 options must fit the question wording equally, so only reasoning from the stem picks the right one. Keep every step as short as the earlier steps: the question is ONE plain sentence of 18 words or fewer, "sub" is 12 words or fewer, each option is one idea of 12 words or fewer with no "so" or "because" clause, and all 3 options are about the same length so the good one is never the longest. Feedback is ONE sentence of 25 words or fewer pointing to a specific stem clue. ' + SPELL[REGION] + ' No em dashes or semicolons.';
  var add = [];
  try {
    var r = await sample(prompt, { modelTier:'default', feat:'morehelp', signal:sig });
    r.text.split('\n').forEach(function(l){
      l = l.trim(); if (l.charAt(0)!=='{') return;
      var o; try { o = JSON.parse(l); } catch(e){ return; }
      if (o.kind!=='step' || !o.q || !o.opts || o.opts.length < 2) return;
      var wc = function(t){ return String(t||'').trim().split(/\s+/).length; };
      if (wc(o.q) > 26 || o.opts.some(function(x){ return wc(x.t) > 16; })) return;
      o.opts.forEach(function(x){ if (x.v!=='good' && x.v!=='warn' && x.v!=='bad') x.v = 'bad'; if (!x.fb) x.fb = ''; });
      o.type = 'single'; o.kind2 = 'help'; o.skill = 'discriminate'; shuffleOpts(o.opts); add.push(o);
    });
  } catch(e){}
  c.helpBusy = false;
  if (sig.aborted){ renderStage(); return; }
  if (!add.length){ st.helpErr = f + 1; renderStage(); return; }
  add = add.slice(0, 3);
  ['sel','first','pick1','cross','other','otherOpen','otherFb','otherBusy','pages','pageOpen'].forEach(function(key){
    var m = st[key]; if (!m) return; var nm = {};
    Object.keys(m).forEach(function(k){ var n = +k; nm[n >= f ? n + add.length : n] = m[k]; });
    st[key] = nm;
  });
  delete st.sel[f + add.length]; delete st.first[f + add.length];
  Array.prototype.splice.apply(c.steps, [f, 0].concat(add));
  st.i = f; renderStage(); window.scrollTo({top:0});
  persist();
}

/* ---------- progress, pearls, stats ---------- */
var stats = lsGet('sr_stats_v1', { days:{}, skills:{}, done:0, first:0 });
if (!stats.acc) stats.acc = {};   // per day: steps answered (n), right first try (ok), questions (q), clean questions (c)
var pearls = lsGet('sr_pearls_v1', []);
var hist = lsGet('sr_hist_v1', []);
function streak(){
  var n = 0, d = new Date();
  if (!stats.days[today()]) d.setDate(d.getDate()-1);
  for(;;){ var k = d.getFullYear()+'-'+('0'+(d.getMonth()+1)).slice(-2)+'-'+('0'+d.getDate()).slice(-2); if (!stats.days[k]) break; n++; d.setDate(d.getDate()-1); }
  return n;
}
function saveDone(c){
  SR.solvedNow = SR.solvedNow || {}; SR.solvedNow[c.id] = 1;
  if (c.saved) return; c.saved = true;
  stats = lsGet('sr_stats_v1', stats); hist = lsGet('sr_hist_v1', hist); pearls = lsGet('sr_pearls_v1', pearls);   // another tab may have added to them
  var clean = true, dk = today(), a = stats.acc[dk] = stats.acc[dk] || { n:0, ok:0, q:0, c:0 };
  c.steps.forEach(function(s, i){
    var f = c.st.first[i]; if (f===undefined) return;
    var k = s.skill || 'discriminate', b = stats.skills[k] = stats.skills[k] || { n:0, ok:0 };
    b.n++; a.n++; if (f==='good'){ b.ok++; a.ok++; } else clean = false;
  });
  stats.done++; if (clean) stats.first++;
  a.q++; if (clean) a.c++;
  stats.days[today()] = (stats.days[today()]||0) + 1;
  lsSet('sr_stats_v1', stats);
  var r = c.reveal || {};
  var entry = { id:c.id, title:c.title||'Question', topic:r.topic||'', clean:clean, tries:c.tries||1, ts:Date.now(), src:c.src||'' };
  hist.unshift(entry); hist = hist.slice(0, 200); lsSet('sr_hist_v1', hist);
  if (r.pearl){ pearls.unshift({ id:c.id, title:entry.title, topic:entry.topic, pearl:r.pearl, trap:r.trap||'', answer:r.headline||'', ts:entry.ts }); pearls = pearls.slice(0, 400); lsSet('sr_pearls_v1', pearls); }
  try { foLog(c); } catch(e){}   // focus.js: which steps were missed
  try { workSoon(); } catch(e){}   // work.js: to the account
  var nSteps = (c.steps || []).length, nAns = 0, nSlip = 0; (c.steps || []).forEach(function(s0, i){ var f = c.st.first[i]; if (f !== undefined){ nAns++; if (f !== 'good') nSlip++; } });
  try { srTrack('case_done', '', { steps:nSteps, answered:nAns, slips:nSlip, signed:!!SR.user }); } catch (z) {}
  if (SR.user && SR.sb){ SR.sb.from('stemcoach_history').insert({ title:entry.title, tries:entry.tries, steps:nSteps, answered:nAns, slips:nSlip }).then(function(r){ if (r && r.error) SR.sb.from('stemcoach_history').insert({ title:entry.title, tries:entry.tries }).then(function(){}, function(){}); }, function(){}); }
}

/* ---------- keep sessions across reloads ---------- */
var SKEY = 'sr_cases_v1', lastSaved = '', persistT = null;
function b64(blob){ return new Promise(function(res){ var r = new FileReader(); r.onload = function(){ res(r.result); }; r.onerror = function(){ res(''); }; r.readAsDataURL(blob); }); }
function toBlob(u){ try { var p = u.split(','), m = (p[0].match(/:(.*?);/)||[])[1]||'image/png', b = atob(p[1]), a = new Uint8Array(b.length); for (var i=0;i<b.length;i++) a[i]=b.charCodeAt(i); return new Blob([a],{type:m}); } catch(e){ return null; } }
function persist(){ clearTimeout(persistT); persistT = setTimeout(persistNow, 250); }
/* what this tab last read or wrote for each question, so a second tab's work is never written over */
var caseBase = {}, caseSeen = {};
function caseOut(c){ return { id:c.id, title:c.title, qid:c.qid, mine:c.mine||'', exq:c.exq||'', num:c.num, struck:c.struck||[], src:c.src, text:c.text, level:c.level, meta:c.meta, steps:c.steps, reveal:c.reveal, st:c.st, chat:c.chat, error:c.error, builds:c.builds||0, generating:c.generating, queued:c.queued, counted:c.counted, saved:c.saved, tries:c.tries, ts:c.ts, key:c.key, exam:c.exam, filesData:c.filesData }; }
function caseMerge(out){
  var had = (lsGet(SKEY, null) || {}).cases || [], mine = {}; out.forEach(function(o, i){ mine[o.id] = i; });
  had.forEach(function(s){
    var i = mine[s.id], j = JSON.stringify(s);
    if (i === undefined){ if (!caseSeen[s.id]) out.push(s); return; }   // made in the other tab
    if (caseBase[s.id] && j !== caseBase[s.id] && JSON.stringify(out[i]) === caseBase[s.id]) out[i] = s;   // worked on in the other tab, untouched in this one
  });
  cases.forEach(function(c){ caseSeen[c.id] = 1; }); out.forEach(function(o){ if (mine[o.id] !== undefined) caseBase[o.id] = JSON.stringify(o); });
  return out.sort(function(a, b){ return (a.ts || 0) - (b.ts || 0); }).slice(-20);
}
async function persistNow(){
  if (SR.wiping) return;
  var keep = cases.slice(-20), out = [];
  for (var i=0;i<keep.length;i++){
    var c = keep[i];
    if (!c.filesData) c.filesData = await Promise.all((c.files||[]).map(function(f){ return b64(f.blob); }));
    out.push(caseOut(c));
  }
  out = caseMerge(out);
  var j; try { j = JSON.stringify({ cur: cases[cur] ? cases[cur].id : '', cases: out }); } catch(e){ return; }
  if (j === lastSaved) return;
  try { localStorage.setItem(SKEY, j); lastSaved = j; }
  catch(e){ out.slice(0, -5).forEach(function(o){ o.filesData = []; }); try { j = JSON.stringify({ cur: cases[cur] ? cases[cur].id : '', cases: out }); localStorage.setItem(SKEY, j); lastSaved = j; return; } catch(e1){}   // out of room: the older screenshots go first, the steps stay
    out.forEach(function(o){ o.filesData = []; }); try { j = JSON.stringify({ cur:'', cases:out }); localStorage.setItem(SKEY, j); lastSaved = j; } catch(e2){} }
}
function restore(){
  var d = lsGet(SKEY, null);
  if (!d || !d.cases || !d.cases.length) return;
  d.cases.forEach(function(o){
    var files = (o.filesData||[]).map(toBlob).filter(Boolean).map(function(b){ return { blob:b, url:URL.createObjectURL(b) }; });
    var c = Object.assign({ chatBusy:false }, o, { queued:false,  files:files, st: Object.assign(fresh(), o.st||{}), steps:o.steps||[], chat:o.chat||[] });
    var resume = c.generating || o.queued; c.generating = false;
    cases.push(c);
    if (resume){ c.steps = []; c.meta = null; c.reveal = null; c.st = fresh(); setTimeout(function(){ gen(c); }, 50); }
  });
  var ix = cases.findIndex(function(c){ return c.id === d.cur; });
  cur = ix >= 0 ? ix : (EMBED ? cases.length - 1 : -1);
  cases.forEach(function(c){ caseSeen[c.id] = 1; caseBase[c.id] = JSON.stringify(caseOut(c)); });
}

/* an open tab picks up a new build when the student comes back to it, never mid-exam or mid-question */
(function(){
  var mine = ((document.querySelector('script[src*="core.js?v="]') || {}).src || '').match(/v=(\d+)/), last = 0;
  if (!mine || EMBED) return;
  function check(){
    if (document.hidden || Date.now() - last < 60000) return; last = Date.now();
    fetch('index.html?b=' + Date.now(), { cache:'no-store' }).then(function(r){ return r.text(); }).then(function(t){
      var m = t.match(/core\.js\?v=(\d+)/); if (!m || +m[1] <= +mine[1]) return;
      var busy = (window.EX && (EX.run || EX.busy || (EX.queue && EX.queue.some && EX.queue.some(function(q){ return /^(Waiting|Reading)/.test(String(q.st || '')); })))) || (typeof cases !== 'undefined' && cases.some(function(c){ return c.generating; }));
      /* nor over screenshots waiting to start, a video being written, an emailed code still to type, or a half-filled form */
      busy = busy || up.files.length || (window.VD && VD.busy) || (typeof confirmFor !== 'undefined' && confirmFor) || !document.getElementById('modal').hidden
        || [].some.call(document.querySelectorAll('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea'), function(i){ return i.value !== i.defaultValue; });
      if (!busy) location.reload();
    }).catch(function(){});
  }
  document.addEventListener('visibilitychange', check); window.addEventListener('focus', check);
})();

/* ---------- safety: someone typing about wanting to die or hurt themselves gets support right away ---------- */
var CRISIS_RE = /\b(kill(ing)?\s+myself|end(ing)?\s+my\s+(own\s+)?life|(want|wanna|wanted|wanting)\s+to\s+die|don'?t\s+want\s+to\s+(live|be\s+alive|be\s+here\s+anymore|wake\s+up)|no\s+reason\s+to\s+(live|go\s+on)|better\s+off\s+dead|(hurt|cut|harm)(ing)?\s+myself|i'?\s*a?m\s+(feeling\s+|so\s+)?suicidal|i\s+feel\s+(so\s+)?suicidal|(thinking|thoughts)\s+(about|of)\s+(suicide|killing\s+myself|ending\s+(it|my\s+life)))\b/i;
function srCrisisCheck(t){ return CRISIS_RE.test(String(t || '').replace(/[\u2018\u2019]/g, "'")); }   // phones type a curly apostrophe
