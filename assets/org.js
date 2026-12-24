/* Pricing page: a school or organization asks for a quote. The request is saved for the team, the same way the help bubble sends a message. */
(function(){
  var f = document.querySelector('.orgf'); if (!f) return;
  var C = window.SR_CONFIG || {}, msg = f.querySelector('.orgmsg'), btn = f.querySelector('button');
  f.addEventListener('submit', async function(e){
    e.preventDefault();
    var org = f.org.value.replace(/\s+/g, ' ').trim(), seats = parseInt(f.seats.value, 10), em = f.email.value.replace(/\s+/g, '').replace(/,/g, '.');
    f.email.value = em; msg.className = 'orgmsg';
    if (!org){ msg.textContent = 'Add the name of your school or organization.'; f.org.focus(); return; }
    if (!(seats >= 2)){ msg.textContent = 'Enter how many seats you need, 2 or more.'; f.seats.focus(); return; }
    if (!/^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(em)){ msg.textContent = 'Enter an email we can send the quote to.'; f.email.focus(); return; }
    var lab = btn.textContent; btn.disabled = true; btn.textContent = 'Sending'; msg.textContent = '';
    var row = { kind:'other', body:('ORGANIZATION QUOTE REQUEST\nOrganization: ' + org + '\nSeats: ' + seats).slice(0, 600), email:em.slice(0, 200), meta:{ where:'site', page:'pricing', quote:true, org:org.slice(0, 120), seats:seats } };
    try {
      var r = await fetch(C.SUPABASE_URL + '/rest/' + 'v1/sr_feedback', { method:'POST', headers:{ 'Content-Type':'application/json', apikey:C.SUPABASE_ANON_KEY, Authorization:'Bearer ' + C.SUPABASE_ANON_KEY, Prefer:'return=minimal' }, body:JSON.stringify(row) });
      if (!r.ok) throw 0;
      f.reset(); msg.className = 'orgmsg ok'; msg.textContent = 'Got it. We will email your quote within two business days.';
    } catch (x) { msg.textContent = 'That did not send. Email hello@myseniorresident.com and we will reply there.'; }
    btn.disabled = false; btn.textContent = lab;
  });
})();
