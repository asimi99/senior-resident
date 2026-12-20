/* One-time storage notice on the public site, with a way to turn off analytics. */
(function(){
  function g(k){ try { return localStorage.getItem(k); } catch (z) { return null; } }
  function s(k, v){ try { localStorage.setItem(k, v); } catch (z) {} }
  function noan(){ s('sr_noan', '1'); s('sr_notice', '1'); var b = document.getElementById('srNote'); if (b) b.remove(); }
  document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('[data-noan]'); if (!a) return; e.preventDefault(); noan(); a.textContent = 'Analytics is off on this browser'; a.removeAttribute('href'); });
  if (g('sr_notice') || /[?&]embed=1/.test(location.search)) return;
  var b = document.createElement('div'); b.id = 'srNote'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Privacy notice');
  b.innerHTML = '<p>No cookies. We use browser storage to keep you signed in and count visits anonymously. <a href="privacy.html#cookies">Privacy</a></p><div><button type="button" class="srn-off">Turn off analytics</button><button type="button" class="srn-ok">OK</button></div>';
  var st = document.createElement('style');
  st.textContent = '#srNote{position:fixed;left:16px;bottom:16px;z-index:70;max-width:420px;background:#fff;color:#1b1f28;border:1px solid #d7dde6;border-radius:14px;padding:12px 14px;box-shadow:0 10px 30px rgba(15,31,51,.16);font:14px/1.45 Inter,system-ui,sans-serif;display:flex;flex-direction:column;gap:10px}#srNote p{margin:0}#srNote a{color:#1d3a66;font-weight:600}#srNote div{display:flex;gap:8px;justify-content:flex-end}#srNote button{font:600 13.5px Inter,system-ui,sans-serif;border-radius:9px;padding:8px 13px;cursor:pointer;border:1px solid #c9d3df;background:#fff;color:#1b1f28}#srNote .srn-ok{background:#14263d;border-color:#14263d;color:#fff}#srNote button:focus-visible{outline:3px solid #6aa0e0;outline-offset:2px}@media (max-width:560px){#srNote{left:10px;right:10px;bottom:10px;max-width:none}}';
  b.querySelector('.srn-ok').onclick = function(){ s('sr_notice', '1'); b.remove(); };
  b.querySelector('.srn-off').onclick = noan;
  function add(){ document.head.appendChild(st); document.body.appendChild(b); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
