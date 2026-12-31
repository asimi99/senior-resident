/* Home hero: phones see "send to my computer", computers see the install buttons. */
(function(){
  var ua = navigator.userAgent, phone = /iPhone|iPod|Android.*Mobile|Mobi/i.test(ua) || (/iPad|Android/i.test(ua));
  document.documentElement.classList.add(phone ? 'is-phone' : 'is-desk');
  if (phone) [].forEach.call(document.querySelectorAll('.n-setup .sendmini'), function(d){ d.open = true; });      // the extension needs a computer, so a phone gets the email form, already open
  if (!phone && !(/Chrome|Chromium|Edg\//.test(ua) && !/OPR|SamsungBrowser/.test(ua))) document.documentElement.classList.add('no-chrome');
  document.addEventListener('submit', function(e){
    var f = e.target; if (!f || !f.classList || !f.classList.contains('sendpc')) return;
    e.preventDefault();
    var inp = f.querySelector('input'), btn = f.querySelector('button'), msg = f.querySelector('.sendmsg'), em = (inp.value || '').replace(/\s+/g, '').replace(/,/g, '.'); inp.value = em;
    msg.className = 'sendmsg';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)){ msg.textContent = 'Check that email address.'; msg.classList.add('bad'); inp.focus(); return; }
    var C = window.SR_CONFIG || {}, lbl = btn.textContent; btn.disabled = true; btn.textContent = 'Sending…';
    fetch(C.SUPABASE_URL + '/rest/' + 'v1/rpc/sr_send_link', { method:'POST', headers:{ 'Content-Type':'application/json', apikey:C.SUPABASE_ANON_KEY, Authorization:'Bearer ' + C.SUPABASE_ANON_KEY }, body: JSON.stringify({ to_email: em }) })
      .then(function(r){ return r.json().catch(function(){ return null; }).then(function(j){ return { ok:r.ok, j:j }; }); })
      .then(function(res){
        if (res.ok && res.j === 'sent'){ msg.textContent = 'Sent! Open the email on your computer.'; msg.classList.add('ok'); inp.value = ''; }
        else if (res.j === 'wait'){ msg.textContent = 'Already sent. Check your inbox and spam.'; msg.classList.add('ok'); }
        else { msg.textContent = 'That didn\u2019t send. Try again in a minute.'; msg.classList.add('bad'); }
      })
      .catch(function(){ msg.textContent = 'That didn\u2019t send. Try again in a minute.'; msg.classList.add('bad'); })
      .then(function(){ btn.disabled = false; btn.textContent = lbl; });
  });
})();
