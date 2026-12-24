/* How it works: each step is a button that jumps the moving picture to that part. The picture is one 15 second loop, 5 seconds a step. */
(function(){
  var grid = document.querySelector('.n-howgrid'); if (!grid) return;
  var calm = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  grid.addEventListener('click', function(e){
    var b = e.target.closest('[data-seek]'); if (!b) return;
    var t = +b.getAttribute('data-seek') * 1000 + 150;
    if (calm || !grid.getAnimations){ var st = grid.querySelectorAll('.n-st')[t / 5000 | 0]; if (st) st.scrollIntoView({ block:'center' }); return; }
    grid.getAnimations({ subtree:true }).forEach(function(a){ try { a.currentTime = t; a.play(); } catch (z) {} });
    if (window.innerWidth <= 860) grid.querySelector('.n-stage').scrollIntoView({ block:'center', behavior:'smooth' });
  });
})();
