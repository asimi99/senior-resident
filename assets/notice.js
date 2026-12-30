/* One-time storage notice on the public site, with a way to turn off analytics. */
(function(){
  function g(k){ try { return localStorage.getItem(k); } catch (z) { return null; } }
  function s(k, v){ try { localStorage.setItem(k, v); } catch (z) {} }
  function moved(){ window.dispatchEvent(new Event('resize')); }   // the strip pushes the page down, so the laptop story has to measure again
  function noan(){ s('sr_noan', '1'); s('sr_notice', '1'); var b = document.getElementById('srNote'); if (b) { b.remove(); moved(); } }
  document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('[data-noan]'); if (!a) return; e.preventDefault(); noan(); a.textContent = 'Analytics is off on this browser'; a.removeAttribute('href'); });
  if (g('sr_notice') || /[?&]embed=1/.test(location.search)) return;
  var b = document.createElement('div'); b.id = 'srNote'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Privacy notice');
  b.innerHTML = '<p>No cookies, only browser storage. <a href="privacy.html#cookies">Privacy</a></p><div><button type="button" class="srn-off">Turn off analytics</button><button type="button" class="srn-ok">OK</button></div>';
  var st = document.createElement('style');
  st.textContent = 'html{overflow-anchor:none}#srNote{background:#fff;color:#4d5b73;border-top:1px solid #dde6f1;padding:0 16px;font:13px/1.35 Archivo,system-ui,sans-serif;display:flex;align-items:center;justify-content:center;gap:4px 14px}#srNote p{margin:0}#srNote a{color:#14263d;font-weight:600;text-underline-offset:3px}#srNote div{display:flex;flex:none}#srNote button{font:600 13px Archivo,system-ui,sans-serif;padding:10px 8px;cursor:pointer;border:0;background:none;color:#14263d}#srNote .srn-off{text-decoration:underline;text-underline-offset:3px}#srNote button:focus-visible{outline:2px solid #2f6aa3;outline-offset:-2px}@media (max-width:560px){#srNote{justify-content:space-between;padding:0 8px 0 16px}#srNote p,#srNote button{font-size:12px}#srNote button{padding:12px 5px}}';
  b.querySelector('.srn-ok').onclick = function(){ s('sr_notice', '1'); b.remove(); moved(); };
  b.querySelector('.srn-off').onclick = noan;
  function add(){ document.head.appendChild(st); var t = document.querySelector('.top'); if (t) t.after(b); else document.body.prepend(b); moved(); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
