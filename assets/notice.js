/* One-time storage notice on the public site, with a way to turn off analytics. */
(function(){
  function g(k){ try { return localStorage.getItem(k); } catch (z) { return null; } }
  function s(k, v){ try { localStorage.setItem(k, v); } catch (z) {} }
  function noan(){ s('sr_noan', '1'); s('sr_notice', '1'); var b = document.getElementById('srNote'); if (b) b.remove(); }
  document.addEventListener('click', function(e){ var a = e.target.closest && e.target.closest('[data-noan]'); if (!a) return; e.preventDefault(); noan(); a.textContent = 'Analytics is off on this browser'; a.removeAttribute('href'); });
  if (g('sr_notice') || /[?&]embed=1/.test(location.search)) return;
  var b = document.createElement('div'); b.id = 'srNote'; b.setAttribute('role', 'region'); b.setAttribute('aria-label', 'Privacy notice');
  b.innerHTML = '<p>No cookies, only browser storage. <a href="privacy.html#cookies">Privacy</a></p><div><button type="button" class="srn-off">Turn off analytics</button><button type="button" class="srn-ok">OK</button></div>';
  var st = document.createElement('style');
  st.textContent = '#srNote{position:fixed;left:16px;bottom:16px;z-index:70;max-width:calc(100vw - 110px);background:#fff;color:#14263d;border:1.5px solid #14263d;border-radius:10px;padding:7px 8px 7px 14px;box-shadow:3px 3px 0 #14263d;font:14px/1.35 Archivo,system-ui,sans-serif;display:flex;flex-wrap:wrap;align-items:center;gap:6px 14px}#srNote p{margin:0}#srNote a{color:#14263d;font-weight:600;text-underline-offset:3px}#srNote div{display:flex;gap:8px;justify-content:flex-end}#srNote button{font:600 13.5px Archivo,system-ui,sans-serif;border-radius:6px;padding:7px 11px;cursor:pointer;border:1.5px solid #14263d;background:#fff;color:#14263d}#srNote .srn-ok{background:#1f3a5f;border-color:#1f3a5f;color:#fff}#srNote button:active{transform:scale(.97)}#srNote button:focus-visible{outline:2px solid #2f6aa3;outline-offset:2px}@media (max-width:560px){#srNote{left:10px;right:76px;bottom:10px;max-width:none;font-size:13px;padding:8px 10px}#srNote button{padding:6px 10px;font-size:13px}}';
  b.querySelector('.srn-ok').onclick = function(){ s('sr_notice', '1'); b.remove(); };
  b.querySelector('.srn-off').onclick = noan;
  function add(){ document.head.appendChild(st); document.body.appendChild(b); }
  if (document.body) add(); else document.addEventListener('DOMContentLoaded', add);
})();
