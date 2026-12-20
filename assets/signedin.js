/* on the website pages: a signed-in student sees the app's own buttons, not Sign up or Try it free */
(function(){
  var u = null;
  try { var raw = localStorage.getItem('sb-ldvuigiqzloupwpfucfh-auth-token'); if (raw){ var j = JSON.parse(raw); if (j && j.refresh_token && j.user) u = j.user; } } catch(e){}
  if (!u) return;
  document.documentElement.classList.add('signed-in');
  var m = u.user_metadata || {}, nm = String(m.full_name || m.name || u.email || '').trim();
  var ini = nm.split(/[\s@]+/).filter(Boolean).slice(0, 2).map(function(w){ return w[0].toUpperCase(); }).join('') || 'Me';
  function run(){
    var IC = { coach:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>', exam:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>', plan:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15l2 2 4-4"/></svg>', stats:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg>' };
    var tools = [['app/#coach', 'Stem Coach', IC.coach], ['app/#exam', 'Exam Builder', IC.exam], ['app/#plan', 'Study plan', IC.plan], ['app/#stats', 'Statistics', IC.stats]];
    var ln = document.querySelector('nav.lnav');
    if (ln){
      [].slice.call(ln.querySelectorAll('a[href="app/#signup"], a[href="app/#signin"], a[href="app/#try"]')).forEach(function(a){ a.remove(); });
      var frag = document.createElement('span'); frag.className = 'sitools';
      frag.innerHTML = '<nav class="tooltabs" aria-label="Tools">' + tools.map(function(t){ return '<a class="tt" data-tip="' + t[1] + '" aria-label="' + t[1] + '" ' + (t[1] === 'Stem Coach' ? 'data-go="new" ' : '') + 'href="' + t[0] + '">' + t[2] + '<span>' + t[1] + '</span></a>'; }).join('') + '</nav>'
        + '<a class="ib av t-chief" href="app/#account" aria-label="Your account" title="' + nm.replace(/"/g, '') + '">' + ini + '</a>';
      ln.insertBefore(frag, ln.firstChild);
    }
    [].slice.call(document.querySelectorAll('a.msi[href="app/#signup"]')).forEach(function(a){ a.textContent = 'Open the app'; a.setAttribute('href', 'app/#coach'); });
    [].slice.call(document.querySelectorAll('main a[href="app/#try"], main a[href="app/#signup"], .hm a[href="app/#try"], .hm a[href="app/#signup"]')).forEach(function(a){ a.textContent = 'Open the app'; a.setAttribute('href', 'app/#coach'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
