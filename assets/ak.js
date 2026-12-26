/* The sample Anki windows: five seconds after a card comes into view it shows its answer, once. Show Answer does it sooner, and a rating puts the question back. */
(function(){
  var WAIT = 5000, wins = [].slice.call(document.querySelectorAll('[data-ak]'));
  function turn(w, on){
    var had = w.contains(document.activeElement); done(w);
    w.classList.toggle('shown', on);
    var to = had && w.querySelector(on ? '.ak-ease button:nth-child(3)' : '.ak-show'); if (to) to.focus({ preventScroll:true });
  }
  function done(w){ clearTimeout(w.akT); if (eye) eye.unobserve(w); }
  var eye = 'IntersectionObserver' in window ? new IntersectionObserver(function(list){
    list.forEach(function(x){ var w = x.target; clearTimeout(w.akT); if (x.isIntersecting) w.akT = setTimeout(function(){ turn(w, true); }, WAIT); });
  }, { threshold:.6 }) : null;
  if (eye) wins.forEach(function(w){ eye.observe(w); });
  document.addEventListener('click', function(e){
    var b = e.target.closest('[data-ak] button'); if (!b) return;
    b.focus({ preventScroll:true }); turn(b.closest('[data-ak]'), b.classList.contains('ak-show'));
  });
})();
