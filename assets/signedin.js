/* on the website pages: a signed-in student sees the app's own buttons, not Sign up or Try it free */
(function(){
  var u = null;
  try { var raw = localStorage.getItem('sb-ldvuigiqzloupwpfucfh-auth-token'); if (raw){ var j = JSON.parse(raw); if (j && j.refresh_token && j.user) u = j.user; } } catch(e){}
  if (!u) return;
  document.documentElement.classList.add('signed-in');
  var m = u.user_metadata || {}, nm = String(m.full_name || m.name || u.email || '').trim();
  var ini = nm.split(/[\s@]+/).filter(Boolean).slice(0, 2).map(function(w){ return w[0].toUpperCase(); }).join('') || 'Me';
  function run(){
    var IC = { coach:'<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>', exam:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/></svg>', plan:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18M8 15l2 2 4-4"/></svg>', video:'<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="13" rx="2"/><path d="M10.5 8v5l4-2.5zM8 21h8"/></svg>' };
    var tools = [['app/#coach', 'Stem Coach', IC.coach], ['app/#exam', 'Exam Builder', IC.exam], ['app/#plan', 'QBank planner', IC.plan], ['app/#video', 'Video <svg class="arr" viewBox="0 0 24 24" width="16" height="16" aria-label="to" role="img"><path d="M4 12h15M13 6l6 6-6 6"/></svg> Slides', IC.video]];
    var ln = document.querySelector('nav.lnav');
    if (ln){
      [].slice.call(ln.querySelectorAll('a[href="app/#signup"], a[href="app/#signin"], a[href="app/#try"]')).forEach(function(a){ a.remove(); });
      var frag = document.createElement('span'); frag.className = 'sitools';
      frag.innerHTML = '<div class="toolwrap"><button type="button" class="toolbtn" aria-expanded="false" aria-controls="toolmenu"><span>Study</span><svg class="chev" viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button>'
        + '<nav class="toolmenu" id="toolmenu" aria-label="Study" hidden>' + tools.map(function(t){ return '<a href="' + t[0] + '">' + t[2] + '<span>' + t[1] + '</span></a>'; }).join('') + '</nav></div>'
        + '<a class="ib av t-chief" href="app/#account" aria-label="Your account" title="' + nm.replace(/"/g, '') + '">' + ini + '</a>';
      ln.insertBefore(frag, ln.firstChild);
      var btn = frag.querySelector('.toolbtn'), menu = frag.querySelector('.toolmenu');
      var set = function(open){ menu.hidden = !open; btn.setAttribute('aria-expanded', String(open)); };
      document.addEventListener('click', function(e){ if (btn.contains(e.target)) set(menu.hidden); else if (!menu.contains(e.target)) set(false); });
      document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && !menu.hidden){ set(false); btn.focus(); } });
    }
    [].slice.call(document.querySelectorAll('a.msi[href="app/#signup"]')).forEach(function(a){ a.textContent = 'Open the app'; a.setAttribute('href', 'app/#coach'); });
    [].slice.call(document.querySelectorAll('main a[href="app/#try"], main a[href="app/#signup"], .hm a[href="app/#try"], .hm a[href="app/#signup"]')).forEach(function(a){
      if (!a.firstElementChild && !a.closest('.n-vh')) a.textContent = 'Open the app';   // a plain button. A feature's button keeps its name. A whole card is a link too: it keeps its icon, title and text
      a.setAttribute('href', 'app/#coach');
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run); else run();
})();
/* on a phone only one button looks like the main one: the top bar's button goes quiet while the page's own is on screen */
(function(){
  var top = document.querySelector('.top .btn.go'), main = document.querySelector('main'); if (!top || !main || !window.IntersectionObserver) return;
  var seen = [], io = new IntersectionObserver(function(es){ es.forEach(function(e){ var i = seen.indexOf(e.target); if (e.isIntersecting && i < 0) seen.push(e.target); if (!e.isIntersecting && i >= 0) seen.splice(i, 1); }); top.classList.toggle('quiet', !!seen.length); }, { rootMargin:'-60px 0px 0px' });
  function all(){ return [].slice.call(main.querySelectorAll('.btn:not(.ghost)')); }
  function watch(){ all().forEach(function(b){ io.observe(b); }); }
  top.classList.toggle('quiet', all().some(function(b){ var r = b.getBoundingClientRect(); return r.height && r.bottom > 60 && r.top < innerHeight; }));
  watch(); addEventListener('load', watch);   // the homepage story adds its buttons later
})();
