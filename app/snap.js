/* Phone first win: point the camera at a question on the computer screen, and the coach starts on it.
   #snap opens the live camera with a frame for the stem and the answer choices. #sample starts a ready-made question. */
var SNAP = { on:false, stream:null };
var SNAP_SAMPLE = 'A 19-year-old man has 18 hours of abdominal pain that began near the umbilicus and moved to the right lower quadrant. Temperature is 38.6 C. There is guarding and rebound at McBurney point.\n\nWhich of the following is the most likely diagnosis?\nA. Mesenteric adenitis\nB. Acute appendicitis\nC. Gastroenteritis\nD. Kidney stone\nE. Ovarian torsion';

/* The sample never changes, so its steps are kept here, written by the coach once, and it opens at once. gen() in core.js plays them through the same path as a live
   question. Changing SNAP_SAMPLE means writing these again. */
var SNAP_STEPS = [
  "{\"kind\":\"meta\",\"title\":\"19 years, migrating abdominal pain\",\"stemSummary\":\"A 19-year-old man has had 18 hours of abdominal pain. It began near the umbilicus and then moved to the right lower quadrant. Temperature is 38.6 C. Exam shows guarding and rebound tenderness at McBurney point. No other symptoms or lab values are given.\",\"options\":[\"A. Mesenteric adenitis\",\"B. Acute appendicitis\",\"C. Gastroenteritis\",\"D. Kidney stone\",\"E. Ovarian torsion\"],\"optionsFromImage\":true,\"stepCount\":5}",
  "{\"kind\":\"step\",\"type\":\"single\",\"skill\":\"triage\",\"q\":\"He has guarding and rebound at one spot. What do these signs tell you about urgency?\",\"sub\":\"Think about what an exam like this usually means.\",\"opts\":[{\"t\":\"Mild gut upset, safe to watch at home\",\"v\":\"bad\",\"fb\":\"Guarding and rebound at McBurney point are not signs of a mild upset. Together with a temperature of 38.6 C they point to something more serious.\"},{\"t\":\"Irritated abdominal lining, needs prompt evaluation\",\"v\":\"good\",\"fb\":\"Yes. Guarding and rebound mean the lining of the abdominal wall is inflamed, and the fever fits. This is a process that needs prompt workup and can worsen if it is missed.\"},{\"t\":\"Muscle strain, needs only pain relief\",\"v\":\"bad\",\"fb\":\"A strain would not cause fever or start near the umbilicus and move. Rebound at one point suggests inflammation underneath the wall.\"}]}",
  "{\"kind\":\"step\",\"type\":\"single\",\"skill\":\"mechanism\",\"q\":\"Pain began near the umbilicus, then moved to the right lower quadrant. What explains the move?\",\"sub\":\"Compare how the two pains would be felt.\",\"opts\":[{\"t\":\"Pain referred from a stone in the ureter\",\"v\":\"bad\",\"fb\":\"Nothing in the stem suggests flank pain, groin radiation or urinary findings. Pain that shifts to a focal spot with rebound has a different explanation.\"},{\"t\":\"Vague gut pain, then local lining irritation\",\"v\":\"good\",\"fb\":\"Yes. Early on, stretch of a gut structure is felt vaguely at the midline. As inflammation reaches the overlying lining, the pain becomes sharp and localized, which matches the rebound at McBurney point.\"},{\"t\":\"Two unrelated problems occurring in sequence\",\"v\":\"warn\",\"fb\":\"One process over 18 hours explains the whole story. The shift from midline to right lower quadrant is a recognized single pattern.\"}]}",
  "{\"kind\":\"step\",\"type\":\"single\",\"skill\":\"distractor\",\"q\":\"His temperature is 38.6 C. How much weight should the fever carry?\",\"sub\":\"Many abdominal problems can raise temperature.\",\"opts\":[{\"t\":\"Proves one specific organ is the source\",\"v\":\"bad\",\"fb\":\"Fever does not point to a single organ. Many inflammatory and infectious conditions cause a temperature of 38.6 C.\"},{\"t\":\"Decisive by itself for the final diagnosis\",\"v\":\"warn\",\"fb\":\"Fever alone is too nonspecific to decide. The migration of pain and the focal rebound do the real work.\"},{\"t\":\"Supports inflammation but fits many causes\",\"v\":\"good\",\"fb\":\"Yes. A temperature of 38.6 C supports an inflammatory process, but it does not narrow the list by itself. The pain pattern and the exam findings carry more weight.\"}]}",
  "{\"kind\":\"step\",\"type\":\"elim\",\"opts\":[{\"t\":\"A. Mesenteric adenitis\",\"v\":\"warn\",\"fb\":\"Keep it in play. It can cause right-sided pain and fever, so the stem must be checked more closely for what separates it.\"},{\"t\":\"B. Acute appendicitis\",\"v\":\"warn\",\"fb\":\"Keep it in play. Pain that starts near the umbilicus, moves to the right lower quadrant, and comes with fever and focal rebound fits well.\"},{\"t\":\"C. Gastroenteritis\",\"v\":\"good\",\"fb\":\"Yes, eliminate it. The stem has no vomiting or diarrhea, and gastroenteritis does not give focal guarding and rebound at one point.\"},{\"t\":\"D. Kidney stone\",\"v\":\"good\",\"fb\":\"Yes, eliminate it. The stem has no colicky flank pain, no radiation to the groin and no urinary findings, and a stone does not cause rebound at McBurney point.\"},{\"t\":\"E. Ovarian torsion\",\"v\":\"good\",\"fb\":\"Yes, eliminate it. The patient is a 19-year-old man, so he has no ovaries.\"}]}",
  "{\"kind\":\"step\",\"type\":\"final\",\"q\":\"Two choices are left. Which one does the stem rule out?\",\"opts\":[{\"t\":\"A. Mesenteric adenitis\",\"v\":\"good\",\"fb\":\"Yes, rule it out. It usually follows a viral illness in a younger patient, and the tenderness is milder. The stem shows guarding and rebound at one point in a 19-year-old with no recent illness.\"},{\"t\":\"B. Acute appendicitis\",\"v\":\"warn\",\"fb\":\"Keep it in play. Pain that moved from the umbilicus to the right lower quadrant over 18 hours, with fever and guarding and rebound at McBurney point, fits a single focal inflammatory process.\"}]}",
  "{\"kind\":\"reveal\",\"headline\":\"B. Acute appendicitis, shown by migrating periumbilical pain with fever and focal peritoneal signs at McBurney point.\",\"pearl\":\"Visceral pain that migrates and becomes focal with rebound signals parietal peritoneal irritation.\",\"topic\":\"Gastrointestinal\"}"
];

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
    + '<span></span></div></div>';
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
