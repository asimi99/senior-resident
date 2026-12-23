/* Homepage demo: one invented question, worked through with the senior resident, ending in an Anki card.
   Everything is scripted in this file. Nothing is sent anywhere and no AI is called. */
(function(){
  var fig = document.querySelector('.n-vis'); if (!fig) return;
  var hero = fig.closest('.n-hero');
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  var LOGO = (fig.querySelector('.n-coach svg') || {}).outerHTML || '';

  var STEM = 'A 19-year-old man has 18 hours of abdominal pain that <mark>began near the umbilicus and moved to the right lower quadrant</mark>. Temperature is 38.6&deg;C. There is <mark>guarding and rebound</mark> at McBurney point.';
  var STEPS = [
    { q:'The pain started in the middle, then settled in one spot. What does that move tell you?',
      a:[ { t:'It is spreading across the abdomen', n:'Spreading pain gets wider. This pain got narrower. What turns a vague ache into one sharp spot?' },
          { t:'The lining over one spot is now irritated', ok:1, n:'Yes. Vague midline pain comes from the gut itself. Sharp, fixed pain means the lining next to it is inflamed.' },
          { t:'It is referred from the ureter', n:'Stone pain runs from flank to groin and the patient cannot lie still. This patient is guarding. Look at the move again.' } ] },
    { q:'Now add the fever, the guarding and the rebound. Which structure sits under that spot?',
      a:[ { t:'The gallbladder', n:'That lives under the right ribs. Where exactly is this patient tender?' },
          { t:'The appendix', ok:1, n:'Right. McBurney point sits over the base of the appendix.' },
          { t:'The sigmoid colon', n:'That is on the left side. Check which lower quadrant the stem gives you.' } ] },
    { q:'You have a young man with a classic story and peritoneal signs. What does he need next?',
      a:[ { t:'Fluids at home and a recheck tomorrow', n:'He has a fever and rebound. What happens to an inflamed appendix if you wait a day?' },
          { t:'A surgical consult for appendectomy', ok:1, n:'That is it, and you reasoned your way there.' },
          { t:'A colonoscopy', n:'Think about what you would be pushing air into. What is the problem you just named?' } ] }
  ];

  function el(tag, cls, html){ var e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; }
  function btn(cls, text, track){ var b = el('button', cls); b.type = 'button'; b.textContent = text; if (track) b.setAttribute('data-track', track); return b; }
  function later(fn, ms){ if (calm) fn(); else setTimeout(fn, ms); }

  var box, head, tag, body, live, step = 0;

  function build(){
    fig.removeAttribute('aria-hidden'); fig.classList.add('n-demo'); if (hero) hero.classList.add('has-demo');
    fig.setAttribute('aria-label', 'Try the senior resident on a sample question');
    fig.textContent = '';
    box = el('div', 'n-q');
    head = el('div', 'n-qh'); head.appendChild(el('span', '', 'Sample question')); tag = el('b', '', 'Missed'); head.appendChild(tag);
    box.appendChild(head); box.appendChild(el('p', '', STEM));
    body = el('div', 'n-coach d-body'); box.appendChild(body);
    live = el('p', 'd-live'); live.setAttribute('aria-live', 'polite'); live.setAttribute('role', 'status'); box.appendChild(live);
    fig.appendChild(box);
    start();
  }

  function start(){
    step = 0; tag.textContent = 'Missed'; tag.className = '';
    var old = fig.querySelector('.n-card'); if (old) old.remove();
    body.textContent = '';
    body.appendChild(el('p', 'd-lead', 'You picked the wrong answer. Work out why with your senior.'));
    var b = btn('btn wide d-page', 'Page your senior resident', 'demo: page senior');
    b.addEventListener('click', function(){ ask(0, true); });
    body.appendChild(b);
  }

  function who(){ return el('b', '', LOGO + 'Your senior resident'); }

  function ask(i, focus){
    step = i; var s = STEPS[i];
    tag.textContent = 'Step ' + (i + 1) + ' of ' + STEPS.length; tag.className = 'd-step';
    body.textContent = ''; body.appendChild(who());
    var dots = el('p', 'd-dots', '<i></i><i></i><i></i>'); dots.setAttribute('aria-hidden', 'true'); body.appendChild(dots);
    later(function(){
      dots.remove();
      var q = el('p', 'd-q', s.q); q.tabIndex = -1; body.appendChild(q);
      var list = el('div', 'd-opts'); list.setAttribute('role', 'group'); list.setAttribute('aria-label', 'Your answer');
      var note = el('p', 'd-note');
      s.a.forEach(function(o, k){
        var b = btn('d-opt', o.t, 'demo: step ' + (i + 1) + (o.ok ? ' right' : ' wrong'));
        b.addEventListener('click', function(){ pick(i, o, b, list, note); });
        list.appendChild(b);
      });
      body.appendChild(list); body.appendChild(note);
      live.textContent = s.q;
      if (focus) q.focus({ preventScroll:true });
    }, 650);
  }

  function pick(i, o, b, list, note){
    note.textContent = o.n; live.textContent = o.n;
    if (!o.ok){ b.classList.add('no'); b.disabled = true; note.className = 'd-note try'; return; }
    b.classList.add('on'); note.className = 'd-note good';
    [].forEach.call(list.children, function(x){ x.disabled = true; });
    var last = i === STEPS.length - 1;
    var next = btn('btn sm d-next', last ? 'See your takeaway' : 'Next question', 'demo: next ' + (i + 1));
    next.addEventListener('click', function(){ last ? done() : ask(i + 1, true); });
    body.appendChild(next); next.focus({ preventScroll:true });
  }

  function done(){
    tag.textContent = 'Solved'; tag.className = 'd-ok';
    body.textContent = ''; body.appendChild(who());
    var t = el('p', 'd-q', 'Your takeaway'); t.tabIndex = -1; body.appendChild(t);
    body.appendChild(el('p', 'd-take', 'Periumbilical pain that moves to McBurney point is appendicitis until proven otherwise.'));
    body.appendChild(el('p', 'd-trap', '<b>Trap</b> Rebound tenderness is not mesenteric adenitis'));
    var b = btn('btn wide d-anki', 'Make an Anki card', 'demo: make anki card');
    b.addEventListener('click', function(){ card(b); });
    body.appendChild(b); live.textContent = 'Solved. Here is your takeaway.'; t.focus({ preventScroll:true });
  }

  function card(b){
    b.remove();
    var c = el('div', 'n-card d-card');
    c.innerHTML = '<b>Anki card</b><p>Periumbilical pain that moves to <u>McBurney point</u> is appendicitis until proven otherwise</p><i>Added to your deck</i>';
    fig.appendChild(c);
    var row = el('div', 'd-end');
    var go = el('a', 'btn wide'); go.href = 'app/#try'; go.textContent = 'Now try one you missed'; go.setAttribute('data-track', 'demo: try your own');
    var again = btn('d-again', 'Run it again', 'demo: again'); again.addEventListener('click', start);
    row.appendChild(go); row.appendChild(again); body.appendChild(row);
    live.textContent = 'Anki card added to your deck.'; go.focus({ preventScroll:true });
  }

  build();
})();
