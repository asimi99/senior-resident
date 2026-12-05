/* Phone first win: point the camera at a question on the computer screen, and the coach starts on it.
   #snap opens the live camera with a frame for the stem and the answer choices. #sample starts a ready-made question. */
var SNAP = { on:false, stream:null };
var SNAP_SAMPLE = 'A 19-year-old man has 18 hours of abdominal pain that began near the umbilicus and moved to the right lower quadrant. Temperature is 38.6 C. There is guarding and rebound at McBurney point.\n\nWhich of the following is the most likely diagnosis?\nA. Mesenteric adenitis\nB. Acute appendicitis\nC. Gastroenteritis\nD. Kidney stone\nE. Ovarian torsion';

function snapStart(job){
  /* the app keeps each picture as { blob, url }, the same shape addFiles() makes */
  var files = (job.files || []).map(function(f){ return { blob:f, url:URL.createObjectURL(f) }; });
  var c = newCase({ files:files, text:job.text || '', level:LEVEL, queued:false });
  c.snap = 1; cases.push(c); cur = cases.length - 1; view = 'coach';
  renderAll(); window.scrollTo({ top:0 });
  gen(c);
}
function snapSample(){ try { srTrack('snap', 'Tried the sample question'); } catch (z) {} snapStart({ text:SNAP_SAMPLE }); }

function snapHTML(){
  return '<div class="snap" id="snap" role="dialog" aria-label="Take a photo of a question">'
    + '<video id="snapV" playsinline muted autoplay></video>'
    + '<div class="snap-top"><button type="button" class="snap-x" data-snap="close" aria-label="Close">&times;</button><b>Point at a question on your computer screen</b></div>'
    + '<div class="snap-frame" aria-hidden="true"><i class="c tl"></i><i class="c tr"></i><i class="c bl"></i><i class="c br"></i>'
    + '<div class="snap-ghost"><span class="lab">Question stem</span><s></s><s></s><s></s><s class="short"></s><span class="lab">Answer choices</span><u></u><u></u><u></u><u></u></div></div>'
    + '<p class="snap-tip" id="snapTip">Fit the whole question and every answer choice inside the frame.</p>'
    + '<div class="snap-bot"><label class="snap-alt">Upload a photo<input type="file" id="snapFile" accept="image/*"></label>'
    + '<button type="button" class="snap-shot" data-snap="shoot" aria-label="Take the photo"><i></i></button>'
    + '<button type="button" class="snap-alt" data-snap="sample">Use our sample</button></div></div>';
}
async function snapOpen(){
  if (SNAP.on) return; SNAP.on = true;
  document.body.insertAdjacentHTML('beforeend', snapHTML());
  document.documentElement.classList.add('snapping');
  try { srTrack('snap', 'Opened the camera'); } catch (z) {}
  try {
    SNAP.stream = await navigator.mediaDevices.getUserMedia({ video:{ facingMode:{ ideal:'environment' }, width:{ ideal:1920 }, height:{ ideal:1440 } }, audio:false });
    var v = document.getElementById('snapV'); if (v){ v.srcObject = SNAP.stream; try { await v.play(); } catch (z) {} }
  } catch (e) {
    var t = document.getElementById('snapTip');
    if (t) t.textContent = 'Camera is off for this site. Tap Upload a photo to use your camera or a screenshot instead.';
    try { srTrack('snap', 'Camera refused'); } catch (z) {}
    var sh = document.querySelector('.snap-shot'); if (sh) sh.disabled = true;
  }
}
function snapClose(){
  if (SNAP.stream){ SNAP.stream.getTracks().forEach(function(t){ t.stop(); }); SNAP.stream = null; }
  var el = document.getElementById('snap'); if (el) el.remove();
  document.documentElement.classList.remove('snapping'); SNAP.on = false;
}
function snapShoot(){
  var v = document.getElementById('snapV'); if (!v || !v.videoWidth) return;
  var cv = document.createElement('canvas'), w = v.videoWidth, h = v.videoHeight, k = Math.min(1, 2000 / Math.max(w, h));
  cv.width = Math.round(w * k); cv.height = Math.round(h * k);
  cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height);
  cv.toBlob(function(b){ if (!b) return; snapClose(); try { srTrack('snap', 'Took a photo'); } catch (z) {} snapStart({ files:[new File([b], 'question.jpg', { type:'image/jpeg' })] }); }, 'image/jpeg', 0.88);
}
document.addEventListener('click', function(e){
  var b = e.target.closest && e.target.closest('[data-snap]'); if (!b) return;
  var k = b.dataset.snap;
  if (k === 'open') snapOpen();
  else if (k === 'close') snapClose();
  else if (k === 'shoot') snapShoot();
  else if (k === 'sample'){ snapClose(); snapSample(); }
  else if (k === 'anki'){
    var c = cases[cur]; if (!c) return;
    if (!SR.user){ try { srPopup('Phone: Anki needs an account'); } catch (z) {} c.snapAnkiAsk = 1; renderStage(); return; }
    c.ankiOpen = true; renderStage();
  }
});
document.addEventListener('change', function(e){
  if (e.target.id !== 'snapFile' || !e.target.files || !e.target.files[0]) return;
  var f = e.target.files[0]; snapClose(); try { srTrack('snap', 'Uploaded a photo'); } catch (z) {} snapStart({ files:[f] });
});

/* after the last step of a snapped question: save it to Anki. Without an account that is the moment to sign up. */
function snapAnkiHTML(c){
  if (!c || !c.snap || !c.reveal) return '';
  if (c.snapAnkiAsk && !SR.user) return '<div class="snap-anki"><b>Save this card to your Anki</b><p class="muted sm">Make a free account and this question becomes a card you will actually review. It takes 10 seconds.</p><div class="row"><button type="button" class="btn" data-acct="signup">Sign up free</button><button type="button" class="btn ghost" data-acct="signin">I have an account</button></div></div>';
  if (c.ankiDone) return '';
  return '<div class="snap-anki"><b>Keep it so you do not miss it twice</b><div class="row"><button type="button" class="btn" data-snap="anki">Save to Anki</button><button type="button" class="btn ghost" data-snap="open">Snap another question</button></div></div>';
}

/* open straight from a link: app/#snap or app/#sample */
(function(){
  var h = location.hash.slice(1); if (h !== 'snap' && h !== 'sample' && h !== 'handoff') return;
  history.replaceState(null, '', location.pathname + location.search);
  var go2 = function(){
    if (h === 'snap') snapOpen();
    else if (h === 'sample') snapSample();
    else {   // a screenshot pasted on the homepage
      var r = indexedDB.open('sr_handoff', 1);
      r.onupgradeneeded = function(){ r.result.createObjectStore('f'); };
      r.onsuccess = function(){ var st = r.result.transaction('f', 'readwrite').objectStore('f'), g = st.get('img');
        g.onsuccess = function(){ var f = g.result; st.delete('img'); if (f) snapStart({ files:[new File([f], 'question.png', { type:f.type || 'image/png' })] }); }; };
    }
  };
  if (document.readyState === 'complete') setTimeout(go2, 300); else addEventListener('load', function(){ setTimeout(go2, 300); });
})();
