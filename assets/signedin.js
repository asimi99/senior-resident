/* on the website pages: a signed-in student sees the app's own buttons, not Sign up or Try it free */
(function(){
  var u = null;
  try { var raw = localStorage.getItem('sb-ldvuigiqzloupwpfucfh-auth-token'); if (raw){ var j = JSON.parse(raw); if (j && j.refresh_token && j.user) u = j.user; } } catch(e){}
  if (!u) return;
  var m = u.user_metadata || {}, nm = String(m.full_name || m.name || u.email || '').trim();
  var ini = nm.split(/[\s@]+/).filter(Boolean).slice(0, 2).map(function(w){ return w[0].toUpperCase(); }).join('') || 'Me';
  function run(){
    var tools = [['app/#coach', 'Coach'], ['app/#exam', 'Exam Builder'], ['app/#plan', 'Study plan'], ['app/#stats', 'Statistics']];
    var ln = document.querySelector('nav.lnav');
    if (ln){
      [].slice.call(ln.querySelectorAll('a[href="app/#signup"], a[href="app/#signin"], a[href="app/#try"]')).forEach(function(a){ a.remove(); });
      var frag = document.createElement('span'); frag.className = 'sitools';
      frag.innerHTML = tools.map(function(t, i){ return '<a class="btn ' + (i ? 'ghost ' : '') + 'sm" href="' + t[0] + '">' + t[1] + '</a>'; }).join('')
        + '<a class="siav" href="app/#account" aria-label="Your account" title="' + nm.replace(/"/g, '') + '">' + ini + '</a>';
      ln.insertBefore(frag, ln.firstChild);
    }
    [].slice.call(document.querySelectorAll('a.msi[href="app/#signup"]')).forEach(function(a){ a.textContent = 'Open the app'; a.setAttribute('href', 'app/#coach'); });
    [].slice.call(document.querySelectorAll('main a[href="app/#try"], main a[href="app/#signup"], .hm a[href="app/#try"], .hm a[href="app/#signup"]')).forEach(function(a){ a.textContent = 'Open the app'; a.setAttribute('href', 'app/#coach'); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
