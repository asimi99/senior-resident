/* Pricing page: a school or organization asks for a quote. The request is saved for the team, the same way the help bubble sends a message. */
(function(){
  var f = document.querySelector('.orgf'); if (!f) return;
  var C = window.SR_CONFIG || {}, msg = f.querySelector('.orgmsg'), btn = f.querySelector('button');
  /* the fields sit in a popup that opens and closes like the homepage sample: the X, Escape or a click on the dimmed page */
  var pop = document.querySelector('.org-pop'), downOn = null, title = f.querySelector('h2');
  /* on a touch screen no field is picked on opening: the keyboard would come up and push the sheet around while it slides in */
  var touch = window.matchMedia && matchMedia('(pointer:coarse)').matches; if (touch){ pop.tabIndex = -1; pop.setAttribute('autofocus', ''); }
  /* on a phone it slides back down before it closes */
  function shut(){
    if (pop.classList.contains('shut')) return; if (touch && document.activeElement) document.activeElement.blur(); pop.classList.add('shut');
    var done = function(){ if (pop.classList.contains('shut')){ pop.classList.remove('shut'); pop.close(); } };
    if (/sheetdown/.test(getComputedStyle(pop).animationName)){ pop.addEventListener('animationend', done, { once:true }); setTimeout(done, 400); } else done();
  }
  /* what is wrong shows on the field's own label line, which is always there, so nothing moves */
  var FIELDS = ['name', 'email', 'org', 'seats', 'phone', 'message'];
  function cleanEmail(v){ return v.replace(/\s+/g, '').replace(/,/g, '.'); }
  function wrong(n, v){
    if (n === 'name') return v ? '' : 'Add your name';
    if (n === 'email') return !v ? 'Add your email' : /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(cleanEmail(v)) ? '' : 'Check the email';
    if (n === 'org') return v ? '' : 'Add the name';
    if (n === 'seats') return parseInt(v, 10) >= 2 ? '' : '2 or more';
    if (n === 'phone') return v && v.replace(/\D/g, '').length < 7 ? 'Check the number' : '';
    return v ? '' : 'Tell us a little';
  }
  /* an empty field is only pointed out on sending, so moving through the form is quiet */
  function check(n, sending){
    var x = f.elements[n], v = x.value.trim(), blank = !v && !(x.validity && x.validity.badInput), t = blank && !sending ? '' : wrong(n, v);
    document.getElementById('oe-' + n).textContent = t;
    if (t) x.setAttribute('aria-invalid', 'true'); else x.removeAttribute('aria-invalid');
    return !t;
  }
  f.addEventListener('focusout', function(e){ var n = e.target.name; if (n === 'email') e.target.value = cleanEmail(e.target.value); if (FIELDS.indexOf(n) >= 0) check(n); });
  f.addEventListener('input', function(e){ var x = e.target; if (x.getAttribute('aria-invalid') && !wrong(x.name, x.value.trim())) check(x.name); });
  document.querySelector('.org-open').addEventListener('click', function(){ msg.textContent = ''; FIELDS.forEach(function(n){ if (f.elements[n].getAttribute('aria-invalid')) check(n); }); f.classList.remove('sent'); title.textContent = 'Get a quote'; pop.classList.remove('shut'); pop.scrollTop = 0; pop.showModal(); document.documentElement.classList.add('d-lock'); if (touch) pop.focus({ preventScroll:true }); else f.elements.name.focus(); });
  pop.querySelector('.d-close').addEventListener('click', shut);
  pop.addEventListener('mousedown', function(e){ downOn = e.target; });
  pop.addEventListener('click', function(e){ if (e.target === pop && downOn === pop) shut(); });
  pop.addEventListener('close', function(){ document.documentElement.classList.remove('d-lock'); });
  f.addEventListener('submit', async function(e){
    e.preventDefault();
    var el = f.elements, name = el.name.value.replace(/\s+/g, ' ').trim(), phone = el.phone.value.trim(), note = el.message.value.trim();
    var org = f.org.value.replace(/\s+/g, ' ').trim(), seats = parseInt(f.seats.value, 10), em = f.email.value.replace(/\s+/g, '').replace(/,/g, '.');
    f.email.value = em; msg.className = 'orgmsg';
    var bad = FIELDS.filter(function(n){ return !check(n, true); });
    if (bad.length){ el[bad[0]].focus(); return; }
    var lab = btn.textContent; btn.disabled = true; btn.textContent = 'Sending'; msg.textContent = '';
    /* The body goes out in a phone alert, so the person's name, phone and message stay in meta.contact, which only the team's feedback page shows. */
    var row = { kind:'other', body:('ORGANIZATION QUOTE REQUEST\nOrganization: ' + org + '\nSeats: ' + seats).slice(0, 600), email:em.slice(0, 200), meta:{ where:'site', page:'pricing', quote:true, org:org.slice(0, 120), seats:seats, contact:{ name:name.slice(0, 80), phone:phone.slice(0, 40), message:note.slice(0, 1500) } } };
    try {
      var r = await fetch(C.SUPABASE_URL + '/rest/' + 'v1/sr_feedback', { method:'POST', headers:{ 'Content-Type':'application/json', apikey:C.SUPABASE_ANON_KEY, Authorization:'Bearer ' + C.SUPABASE_ANON_KEY, Prefer:'return=minimal' }, body:JSON.stringify(row) });
      if (!r.ok) throw 0;
      f.reset(); f.classList.add('sent'); title.textContent = 'Request sent'; msg.className = 'orgmsg ok'; msg.textContent = 'Thank you. We will email your quote to ' + em + ' within two business days.';
    } catch (x) { msg.textContent = 'That did not send. Email hello@myseniorresident.com and we will reply there.'; }
    btn.disabled = false; btn.textContent = lab;
  });
})();
