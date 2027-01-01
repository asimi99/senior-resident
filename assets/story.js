/* The homepage story: one laptop, one week. Scrolling plays it: stuck on a question, the side panel opens, a card lands in Anki, the plan, the exam,
   the night before. Everything is transform and opacity tied to the scroll position, so it moves with the trackpad, forwards and backwards, and
   nothing scrolls the page by itself. On a phone or a tablet it is the same story on the same laptop, with a camera: it moves in on the part that matters and pulls
   back to show the whole laptop. Reduced motion and very short screens keep the plain feature cards already in the page (.fx-run). */
(function(){
  var host = document.querySelector('.fx-page'), cards = host && host.querySelector('.fx-run'); if (!cards || !Element.prototype.animate) return;
  var calm = window.matchMedia ? matchMedia('(prefers-reduced-motion: reduce)') : { matches:false }, wide = window.matchMedia ? matchMedia('(min-width:1101px) and (min-height:560px)') : { matches:false }, small = window.matchMedia ? matchMedia('(max-width:1100px) and (min-height:440px)') : { matches:false };
  var mock = document.querySelector('.v-mock'), home = cards.querySelector('#video-slides .fx-card'), native = 'ViewTimeline' in window;
  var root, run, stage, lap, names, caps, moves = [], top0 = 0, len = 1, now = -1, due = 0, on = false, spread = null, ended = null, slide = null;
  var W = 1280, H = 800, TOP = 56, END = 1080, ALL = 1204;                              // the laptop's own pixels, the bar on top, and the length of the story in hundredths of a window height, END being where the last scene starts

  /* The phone's camera: [when, the part of the laptop's screen to show: left, top, width, height, then how much of its width is in view]. It stays far
     enough back that the laptop's whole height shows. The question gets a pause of its own there, so its times count STAY more after the first 23. */
  var ph = false, STAY = 0, ALLOF = [-62, -30, 1404, 880], QST = [150, 60, 690, 700, 690], CCH = [625, 60, 680, 700, 680], KRT = [260, 40, 760, 760, 760], VDO = [300, 40, 680, 760, 680], QNEAR = QST.concat([[290, 90, 555, 600]]), CNEAR = CCH.concat([[850, 132, 440, 592]]),   // the last four: closer still on a narrow phone, so the words can be read
    CAM = [[0, ALLOF], [6, ALLOF], [44, QNEAR], [62, QNEAR], [84, CCH], [98, CCH], [128, CNEAR], [350, CNEAR], [392, ALLOF], [444, ALLOF], [486, KRT], [960, KRT], [1002, KRT], [1046, VDO], [1120, VDO], [1166, ALLOF]];
  /* windows that are laid out narrow on a phone are drawn this much larger there */
  var ZO = { '.w-plan':1.15, '.w-anki':1.1, '.w-exam':1.13 };
  var CURPH = [[0, { x:560, y:620, s:1 }], [10, { x:500, y:470 }], [20, { x:470, y:540 }], [24, {}], [40, { x:1199, y:108 }], [45, { s:.84 }], [50, { s:1 }], [84, {}], [114, { x:1010, y:438 }], [119, { s:.84 }], [124, { s:1 }], [138, {}], [152, { x:1130, y:424 }], [155, { s:.84 }], [159, { s:1 }], [174, {}], [183, { x:1130, y:475 }], [186, { s:.84 }], [190, { s:1 }], [198, {}], [205, { x:1155, y:676 }], [207, { s:.84 }], [210, { s:1 }], [218, {}], [229, { x:1130, y:527 }], [232, { s:.84 }], [234, { s:1 }], [266, {}], [294, { x:1040, y:546 }], [297, { s:.84 }], [300, { s:1, o:1 }], [308, { o:1 }], [313, { o:0 }],
    [362, { x:760, y:470 }], [440, {}], [446, { o:1 }], [460, { x:470, y:298 }], [463, { s:.84 }], [466, { s:1 }], [470, {}], [484, { x:640, y:452 }], [487, { s:.84 }], [490, { s:1 }], [497, {}], [516, { x:640, y:671 }], [521, { s:.84 }], [526, { s:1 }], [530, {}], [542, { x:686, y:671 }], [545, { s:.84 }], [549, { s:1 }], [556, {}], [568, { x:640, y:671 }], [571, { s:.84 }], [575, { s:1 }], [590, {}],
    [628, { x:760, y:600 }], [650, { x:835, y:487 }], [653, { s:.84 }], [657, { s:1 }], [666, {}], [686, { x:700, y:562 }], [696, {}], [700, { s:.84 }], [704, { s:1, o:1 }], [710, { o:1 }], [714, { o:0 }],
    [796, { x:760, y:780 }], [800, { o:1 }], [808, { x:652, y:626 }], [811, { s:.84 }], [812, {}], [834, { x:652, y:248 }], [838, { s:1 }], [844, { o:1 }], [850, { o:0 }],
    [916, { x:620, y:640 }], [922, { o:1 }], [936, { x:378, y:470 }], [939, { s:.84 }], [943, { s:1 }], [960, { o:1 }], [968, { o:0 }]];
  function late(t){ return t > 23 ? t + STAY : t; }
  function early(t){ return t <= 23 ? t : Math.max(23, t - STAY); }

  /* Preview, at /?laptop: the page opens on the laptop itself. The real banner (heading, button) moves onto its screen and lifts away like a lock
     screen, while the laptop slides to its place. IN is how long that takes, counted before 0. */
  var hero = document.querySelector('main > .n-hero'), IN = hero && !hero.matches('.o-hero') && wide.matches && /[?&]laptop\b/.test(location.search) ? 70 : 0, lock;

  /* where each feature starts, for the strip and the captions: [from, strip name, heading, line, button, link, id, shorter line for a phone, where one line fits] */
  var ARR = (cards.querySelector('#video-slides h2 .arr') || {}).outerHTML || '&rarr;', LOGO = document.querySelector('.brand svg').outerHTML, ANKI = '<img src="assets/anki-logo.png" alt="" width="30" height="30">';
  var add = cards.querySelector('#chrome-extension .btn');
  if (/iPhone|iPod|Android.*Mobile|Mobi/i.test(navigator.userAgent)){ add.textContent = 'Send it to my laptop'; add.href = 'support.html'; add.removeAttribute('target'); }      // a phone cannot install it. That page emails the link
  var STORE = add.href, STORE_SAYS = add.textContent.trim();
  function cap(name, says){ return '<span class="k">' + name + '</span>' + says; }
  var SC = [
    [0,   -1, 'Stuck on a question?', 'Don\'t guess. Page your senior resident.'],
    [46,   0, cap('Chrome extension', 'Help, right beside it.'), 'Opens next to your question bank.', STORE_SAYS, STORE, 'chrome-extension'],
    [118,  1, cap('Stem Coach', 'One step at a time.'), 'Pick wrong and it tells you why.', 'Try a question', 'app/#try', 'stem-coach', 'Pick wrong and it tells you why.'],
    [304,  2, cap(ANKI + 'Anki cards', 'Now it is an Anki card.'), 'One click, into your own deck.', 'Make a card', 'app/#try', 'anki-cards'],
    [602,  3, cap('QBank planner', 'Know how many to do today.'), 'It plans around your practice exams and days off.', 'Build a plan', 'app/#plan', 'study-plan', 'Planned around your exams and days off.'],
    [714,  4, cap('Exam Builder', 'Your PDF, as a timed exam.'), 'Drop it in and start the clock.', 'Build an exam', 'app/#exam', 'exam-builder'],
    [970,  5, cap('Video ' + ARR + ' Slides', 'Slides from a long lecture.'), 'Paste a YouTube link. The slides follow the video.', 'See plans', 'pricing.html', 'video-slides', 'The slides follow the video.']
  ];
  var STRIP = ['Chrome extension', 'Stem Coach', 'Anki cards', 'QBank planner', 'Exam Builder', 'Video ' + ARR + ' Slides'];

  /* the spread-out windows: label, the window, and where a click goes */
  var JUMP = [['Question bank', '.w-web', 4], ['Anki', '.w-anki', 456], ['QBank planner', '.w-plan', 636], ['Exam Builder', '.w-exam', 744], ['Video ' + ARR + ' Slides', '.w-vid', 1032]], OPEN = [358, 402];

  function dots(){ return '<i class="dt"></i><i class="dt"></i><i class="dt"></i>'; }
  var MARKS = [['Entrada', 'M1 6l7-3.5 7 3.5-7 3.5zM4 7.5v4c2 1.5 6 1.5 8 0v-4'], ['Email', 'M1.5 3.5h13v9h-13zM1.5 4l6.5 5 6.5-5'], ['Calendar', 'M2 3h12v11H2zM2 6.5h12M5 1.5v3M11 1.5v3'], ['Library', 'M3 2h4v12H3zM7 2h3v12H7zM10.5 3l2.5-.5 1.5 11-2.5.5z']];
  /* a student's browser: open tabs, an address, a bookmarks bar */
  function chrome(tab, url){
    return '<div class="b-tabs">' + dots() + '<span class="on"><i></i>' + tab + '</span>' + ['Entrada', 'Rotation schedule', 'Calendar'].map(function(t){ return '<span><i></i>' + t + '</span>'; }).join('') + '</div><div class="b-bar"><em>&lsaquo;</em><em>&rsaquo;</em><span class="b-url">' + url + '</span><span class="s-ext">' + LOGO + '</span></div>'
      + '<div class="b-marks">' + MARKS.map(function(t){ return '<span><svg viewBox="0 0 16 16"><path d="' + t[1] + '"/></svg>' + t[0] + '</span>'; }).join('') + '</div>';
  }
  function opts(a){ return '<ul class="s-op">' + a.map(function(t, i){ return '<li class="o' + i + '"><i>' + 'ABCDE'[i] + '</i>' + t + '</li>'; }).join('') + '</ul>'; }
  var APPIC = '<span class="p-ic">' + ['M4 20v-7M10 20V5M16 20v-10M2 20h18', 'M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7M12 16.8v.1', 'M12 4a4 4 0 1 0 0 8a4 4 0 0 0 0-8M4.5 20.5c.8-4 3.6-5.5 7.5-5.5s6.7 1.5 7.5 5.5'].map(function(d){ return '<svg viewBox="0 0 24 24"><path d="' + d + '"/></svg>'; }).join('') + '</span>';
  /* the coach's step line and its bar, five steps long. The story shows the first two and the solved one. A wrong pick says why, as in the app, and can be picked again */
  function steps(n, skill, done){ return '<div class="p-pr">' + [1, 2, 3, 4, 5].map(function(k){ return '<i class="' + (k < n || done ? 'on' : k === n ? 'now' : '') + '"></i>'; }).join('') + '</div><div class="p-st"><b>Step ' + n + ' of 5</b><span>' + skill + '</span></div>'; }
  function said(v, t){ return '<div class="p-fb"><b>' + v + '</b>' + t + '</div>'; }
  function foot(go){ return '<div class="p-ft"><span>Back</span><b>' + go + '</b></div>'; }
  var PAGER = '<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="9" width="13" height="10" rx="2"/><path d="M6.5 13h6M17 5.5a5 5 0 0 1 3.5 3.5M16 2a8.5 8.5 0 0 1 6 6"/></svg>';
  function deck(n, a, b, c, us){ return '<div class="' + (us ? 'us' : 'dk') + '">' + (us ? '<i></i>' : '') + '<span>' + n + '</span><b' + (a ? ' class="n"' : '') + '>' + a + '</b><b' + (b ? ' class="l"' : '') + '>' + b + '</b><b' + (c ? ' class="d"' : '') + '>' + c + '</b></div>'; }
  function row(d, n, t, k){                                                 // k: y done, t today, x the practice exam, on a day of its own as in the real planner, f day off
    return '<tr class="r-' + (k || 'n') + '"><td>' + (k === 'x' ? '<i class="gl"></i>' : '') + '<span>' + d + '</span>' + (k === 't' ? '<em>Today</em>' : '') + '</td><td class="n">' + n + '</td><td><span>' + t + '</span></td><td>' + (k === 'f' ? '' : '<span class="ck"><b>&#10003;</b>' + (k === 'y' || k === 't' ? '<b class="y">&#10003;</b>' : '') + '</span><span class="ck">&frac12;</span><span class="ck">&#10005;</span>') + '</td></tr>';
  }
  var CHOICE = ['Mesenteric adenitis', 'Acute appendicitis', 'Ureteric colic', 'Crohn disease', 'Gastroenteritis'];
  var TOOLS = [['Lab values', 'M6 1h4M7 1v5L2.5 14h11L9 6V1M5 10h6'], ['Notes', 'M3 1h10v14H3zM5.5 5h5M5.5 8h5M5.5 11h3'], ['Calculator', 'M3 1h10v14H3zM5 4h6M5.5 8h1M9.5 8h1M5.5 11.5h1M9.5 11.5h1']];   // our own small line drawings
  var IO = [[5.5,1.5,17.5,15],[69.5,1.5,22.5,15],[1.5,31,19.5,15.5],[76.5,31,22,15.5],[5,67,12.5,8],[77,62,15.5,15],[64,81,14.5,8],[57,90,10.5,8]];
  /* the laptop's clock is the real day and time in the Eastern zone, in every scene, and the plan's fourth row is that same day */
  function clock(){
    var d = new Date(), east = function(o, at){ o.timeZone = 'America/New_York'; return new Intl.DateTimeFormat('en-US', o).format(at || d); };
    var line = east({ weekday:'short' }) + ' ' + east({ hour:'numeric', minute:'2-digit' }).replace(/\s/g, ' '), el = root.querySelector('.s-clk'); if (el.textContent === line) return; el.textContent = line;
    var ymd = east({ year:'numeric', month:'numeric', day:'numeric' }).split('/');
    [].forEach.call(root.querySelectorAll('.w-plan tbody td:first-child>span'), function(s, i){ s.textContent = new Intl.DateTimeFormat('en-US', { timeZone:'UTC', weekday:'short', month:'short', day:'numeric' }).format(new Date(Date.UTC(ymd[2], ymd[0] - 1, +ymd[1] + i - 3))); });
  }
  function build(){
    root = document.createElement('div'); root.className = 'st'; root.innerHTML =
      '<div class="st-stage"><div class="st-in">'
      + '<div class="st-caps">' + SC.map(function(s, i){ return '<div class="st-cap"' + (s[6] ? ' data-id="' + s[6] + '"' : '') + '><h2>' + s[2] + '</h2><p>' + (s[7] ? '<span class="cw">' + s[3] + '</span><span class="cn">' + s[7] + '</span>' : s[3]) + '</p>' + (s[4] ? '<a class="btn" href="' + s[5] + '"' + (s[5] === STORE && add.target ? ' target="_blank" rel="noopener"' : '') + ' data-track="story: ' + (s[6] || '') + '">' + s[4] + '</a>' : '') + '</div>'; }).join('') + '</div>'
      + '<div class="st-lapbox"><div class="st-lap"><div class="st-lid"><div class="st-scr"><div class="s-notch"></div>' + (IN ? '<div class="s-hero n-hero wide"></div>' : '')
      + '<div class="s-menu"><span class="s-clk"></span></div>'
      /* the later windows wait at the back, so they are already there when the windows spread out */
      + '<div class="s-win w-vid"><div class="s-bar">' + dots() + '<span>Video ' + ARR + ' Slides</span></div><div class="s-vid"></div></div>'
      + '<div class="s-win w-exam"><div class="x-top"><div><b>Item: 1 of 50</b><span>Mark</span></div><div class="c"><b>Practice exam 1.pdf</b><span>Timed</span></div><div class="r"><span>Time Remaining:</span><b class="x-t"><em class="t0">74 min 52 sec</em><em class="t1">74 min 28 sec</em></b></div></div><div class="x-q"><p>A 19-year-old man comes to the emergency department with 18 hours of abdominal pain. It began near the umbilicus and has moved to the right lower quadrant. He feels nauseated and has not eaten since yesterday. Temperature is 38.6&deg;C and pulse is 104/min. There is guarding and rebound tenderness at McBurney point.</p><p>Which of the following is the most likely diagnosis?</p><ul>' + CHOICE.map(function(t, i){ return '<li><i>' + (i === 1 ? '<u></u>' : '') + '</i><b>' + 'ABCDE'[i] + ')</b> ' + t + '</li>'; }).join('') + '</ul></div><div class="x-ft"><span>&lsaquo; Previous</span><span>Next &rsaquo;</span><s></s><span>Lab Values</span><span>Calculator</span><span>Review</span><span>Pause</span></div></div>'
      + '<div class="s-win w-plan"><div class="s-bar">' + dots() + '<span>QBank planner</span></div><table><thead><tr><th>Day</th><th class="n">Questions</th><th>Topic</th><th>Check in</th></tr></thead><tbody>'
      + row('', 20, 'Gastrointestinal', 'y') + row('', 30, 'Gastrointestinal', 'y') + row('', '', 'Day off', 'f') + row('', 30, 'Cardiovascular', 't') + row('', '', 'Practice exam 1', 'x') + row('', '', 'Review only') + '</tbody></table></div>'
      + '<div class="s-win w-web">' + chrome('Question 14 of 20', 'qbank.example/block/14') + '<div class="s-body"><div class="q-top"><span class="q-n">QBank Item 14 of 20<small>Question ID 4821</small></span><span class="q-mk"><svg viewBox="0 0 16 16"><path d="M3 1v14M3 2h10l-3 3.5L13 9H3"/></svg>Mark</span><span class="q-nav"><b>&#9664;<small>Previous</small></b><b>&#9654;<small>Next</small></b></span><span class="q-r">' + TOOLS.map(function(t){ return '<b><svg viewBox="0 0 16 16"><path d="' + t[1] + '"/></svg><small>' + t[0] + '</small></b>'; }).join('') + '</span></div><div class="q-no">' + new Array(20).join().split(',').map(function(x, n){ return '<i' + (n === 13 ? ' class="on"' : '') + '>' + (n + 1) + '</i>'; }).join('') + '</div><div class="s-page"><p>A 19-year-old man comes to the emergency department with 18 hours of abdominal pain. It began near the umbilicus and has moved to the right lower quadrant. He feels nauseated and has not eaten since yesterday. Temperature is 38.6&deg;C and pulse is 104/min. There is guarding and rebound tenderness at McBurney point.</p><p>Which of the following is the most likely diagnosis?</p><ul class="q-op">' + CHOICE.map(function(t, i){ return '<li><i>' + (i === 1 ? '<u></u>' : '') + '</i>' + (i === 1 ? '<em>&#10003;</em>' : '') + 'ABCDE'[i] + '. ' + t + '</li>'; }).join('') + '</ul><div class="q-end"><span class="q-sub">Submit</span><div class="s-right"><span><b>Correct</b>You worked it out</span><span><b>1 min 48 sec</b>Time spent</span></div></div></div><div class="q-bot"><span>Block time elapsed: <b>00:21:36</b></span><span>Suspend</span><span>End block</span></div>'
      /* the side panel, drawn like the real one: it asks, it checks, and it never says which choice is the answer */
      + '<div class="s-panel"><div class="p-top">' + LOGO + 'My Senior Resident' + APPIC + '</div><div class="p1"><h3>Stuck on this one?</h3><span class="s-btn b1">Page your senior resident</span></div>'
      + '<div class="p-sh"><span class="p-tab"><i></i>19 years, abdominal pain</span><div class="p-card">'
      + '<div class="p2">' + steps(1, 'Localizing') + '<h3>The pain started at the umbilicus, then moved. Why?</h3>' + opts(['It spread to nearby bowel', 'The peritoneum is now inflamed', 'It is referred pain']) + '<div class="p-no"><div class="p-ok bad a"><i>A</i>It spread to nearby bowel</div>' + said('Not quite', 'Bowel pain stays vague and central. His is now in one spot, with guarding.') + '</div><div class="p-an"><div class="p-ok"><i>B</i>The peritoneum is now inflamed</div>' + said('Correct', 'The gut gives a vague ache. An inflamed lining gives sharp pain in one spot.') + '</div>' + foot('Continue') + '</div>'
      + '<div class="p2 p4">' + steps(2, 'Triage') + '<h3>He has a fever and a fast pulse. What do they add?</h3>' + opts(['Pain is driving both of them', 'He has not had enough fluids', 'The inflammation is systemic']) + '<div class="p-an"><div class="p-ok c"><i>C</i>The inflammation is systemic</div>' + said('Correct', 'Pain alone does not cause a fever, so ureteric colic fits less well.') + '</div>' + foot('Continue') + '</div>'
      + '<div class="p3">' + steps(5, 'Solved', true) + '<h3>One choice is left standing. You ruled out the rest yourself.</h3><div class="p-tk"><small>Takeaway</small>Pain that shifts and turns sharp means the lining beside the organ is now inflamed.</div><span class="s-btn b3">' + ANKI + 'Make Anki card</span><span class="s-btn b4">' + ANKI + 'Added to Anki</span><div class="p-at">' + PAGER + '<span><b>Still stuck?</b> Page the attending</span><em>on call</em></div>' + foot('Redo') + '</div></div></div><div class="p-bot"></div></div></div></div>'
      + '<div class="s-win w-anki"><div class="s-bar">' + dots() + '<span>' + ANKI + 'Anki</span></div><div class="k-nav"><span>Decks</span><span>Add</span><span>Browse</span><span>Stats</span><span>Sync</span></div><div class="k-face"><div class="k1"><p class="h">Pain that moves from the umbilicus to <b class="z">[landmark]</b>, with fever and rebound, is <b class="z">[diagnosis]</b> until proven otherwise.</p><p class="a">Pain that moves from the umbilicus to <b class="z">McBurney point</b>, with fever and rebound, is <b class="z">appendicitis</b> until proven otherwise.</p><div class="k-x"><b>Trap</b> Rebound tenderness is not mesenteric adenitis<div class="k-pic"><img src="assets/shots/appendix-ct.webp?v=1" alt="" width="881" height="390"><b>Appendicitis on CT</b></div></div></div>'
      + '<div class="k2"><img src="assets/colon.jpg?v=2" alt="" width="930" height="565">' + IO.map(function(b){ return '<i style="left:' + b[0] + '%;top:' + b[1] + '%;width:' + b[2] + '%;height:' + b[3] + '%"></i>'; }).join('') + '<i class="lb" style="left:1.5%;top:83%;width:23.5%;height:10.5%">Appendix</i><i class="q" style="left:1.5%;top:83%;width:23.5%;height:10.5%"></i></div></div>'
      + '<div class="k-foot"><span class="k-side">Edit</span><span class="k-side r">More</span><button type="button" class="k-show" tabindex="-1" data-track="story: show answer">Show Answer</button><div class="k-ease"><span>Again<small>&lt;1m</small></span><span>Hard<small>&lt;6m</small></span><span class="gd">Good<small>&lt;10m</small></span><span>Easy<small>4d</small></span></div></div><div class="k-over"><h3>My Senior Resident</h3><dl><dt>New</dt><dd>2</dd><dt>Learning</dt><dd class="l">0</dd><dt>To Review</dt><dd class="d">0</dd></dl><button type="button" class="k-now" tabindex="-1">Study Now</button></div><div class="k-decks"><div class="k-tb"><div class="hd"><span>Deck</span><b>New</b><b>Learn</b><b>Due</b></div>' + deck('My Senior Resident', 2, 0, 0, 1) + deck('Shelf deck', 0, 4, 32) + deck('Step 1 deck', 0, 0, 14) + deck('Step 2 deck', 5, 0, 18) + '</div></div></div>'
      + '<div class="s-jump">' + JUMP.map(function(b, k){ return '<button type="button" class="s-hit g' + k + '" data-track="story: window ' + k + '"><span>' + b[0] + '</span></button>'; }).join('') + '</div>'
      /* the end: our own Plans page, as shapes only, so no price or plan is given away */
      + '<div class="s-win w-site">' + chrome('My Senior Resident', 'myseniorresident.com') + '<div class="e-top">' + LOGO + '<b>My Senior Resident</b><i></i><i></i><i></i></div><div class="e-h"></div><div class="e-row">' + [4, 6, 6].map(function(n, k){ return '<div class="e-c e' + k + '"><i class="nm"></i><i class="pr"></i><i class="bt"></i>' + new Array(n + 1).join('<i class="ln"></i>') + '</div>'; }).join('') + '</div></div>'
      + '<a class="s-go" href="pricing.html" data-track="story: end, see plans">See plans</a>'
      + '<div class="s-win w-up"><div class="s-bar">' + dots() + '<span>Exam Builder</span></div><div class="u-box"><svg class="u-ic" viewBox="0 0 48 48"><path d="M24 32V8M14 18L24 8l10 10M8 32v8h32v-8"/></svg><div class="u-t"><b class="u0">Drop your exam PDF here</b><b class="u1">Uploading Practice exam 1.pdf</b><b class="u2">Finding the questions in Practice exam 1.pdf</b></div><div class="u-bar"><i></i></div></div></div>'
      + '<div class="s-ask">Ready to take an exam?</div><div class="s-pdf"><b>PDF</b><span>Practice exam 1.pdf</span></div><svg class="s-cur" viewBox="0 0 24 30"><path d="M2 1.5v22l5.6-5 3.6 8.4 4-1.7-3.6-8.3h7.6z"/></svg></div></div><div class="st-base"></div></div></div></div>'
      + '<nav class="fx-rail st-rail" aria-label="Features"><i aria-hidden="true"></i>' + STRIP.map(function(n, k){ return '<a href="#' + SC[k + 1][6] + '">' + n + '</a>'; }).join('') + '</nav></div>';
    [].forEach.call(root.querySelector('.st-scr').children, function(e){ if (!e.matches('.s-jump,.s-go,.s-hero')) e.setAttribute('aria-hidden', 'true'); });
    host.insertBefore(root, cards); run = root; stage = root.firstChild; lap = root.querySelector('.st-lap');
    [].forEach.call(root.querySelectorAll('img'), function(m){ if (m.decode) m.decode().catch(function(){}); });                // ready before they are needed
    clock(); setInterval(clock, 5000);
    names = [].slice.call(root.querySelectorAll('.st-rail a')); caps = [].slice.call(root.querySelectorAll('.st-cap'));
    root.querySelector('.k-show').addEventListener('click', function(){ root.querySelector('.w-anki').classList.add('told'); });
    [].forEach.call(root.querySelectorAll('.s-hit'), function(b, k){
      var w = root.querySelector(JUMP[k][1]), lift = function(e){ w.classList.toggle('lift', /enter|focus$/.test(e.type)); };
      ['mouseenter', 'mouseleave', 'focus', 'blur'].forEach(function(n){ b.addEventListener(n, lift); });
      b.addEventListener('click', function(e){ if (e.detail) b.blur(); w.classList.remove('lift'); to(JUMP[k][2]); });
    });
    root.querySelector('.us').addEventListener('click', function(){ to(478); }); root.querySelector('.k-now').addEventListener('click', function(){ to(504); });
    names.forEach(function(a, k){ a.addEventListener('click', function(e){ e.preventDefault(); if (e.detail) a.blur(); history.replaceState(null, '', a.getAttribute('href')); to(SC[k + 1][0] + (k === 5 ? 62 : k === 2 ? 152 : 34)); }); });
    root.addEventListener('focusin', function(e){ var c = e.target.closest('.st-cap'), i = caps.indexOf(c); if (i > -1 && i !== now && e.target.matches(':focus-visible')) to(SC[i][0] + 34, 'instant'); });   // keyboard only
  }

  /* ---- the timeline: element, then [time, what changes]. Anything left out keeps its last value ---- */
  var SOFT = 'cubic-bezier(.36,.14,.62,.88)';
  function T(sel, steps, unit){
    var el = typeof sel === 'string' ? root.querySelector(sel) : sel, v = { x:0, y:0, s:1, r:0, o:1 }, moving = false, fading = false, k = [], u = unit || 'px';
    steps.forEach(function(p){ for (var n in p[1]) n === 'o' ? fading = true : moving = true; });
    var big = ph && ZO[sel] || 1;
    steps.forEach(function(p){
      for (var n in p[1]) v[n] = p[1][n]; var f = { offset:Math.min(1, ((sel === lap ? p[0] : late(p[0])) + IN) / (ALL + STAY + IN)), easing:SOFT };
      if (moving) f.transform = 'translate3d(' + v.x + u + ',' + v.y + u + ',0) rotate(' + v.r + 'deg) scale(' + (v.s > .6 ? v.s * big : v.s) + ')';
      if (fading) f.opacity = v.o; k.push(f);
    });
    function hold(f, at){ var c = {}; for (var n in f) c[n] = f[n]; c.offset = at; return c; }
    if (k[0].offset > 0) k.unshift(hold(k[0], 0)); if (k[k.length - 1].offset < 1) k.push(hold(k[k.length - 1], 1));
    play(el, k, 'contain 0%', 'contain 100%');
  }
  function play(el, k, a, b){
    if (native) return moves.push(el.animate(k, { timeline:new ViewTimeline({ subject:run, axis:'block', inset:[CSS.px(TOP), CSS.px(0)] }), rangeStart:a, rangeEnd:b, fill:'both' }));
    var m = el.animate(k, { duration:1000, fill:'both' }); m.pause(); m.part = a.split(' ')[0]; moves.push(m);
  }
  function fade(sel, a, b, c, d){ var k = []; if (a != null) k.push([a, { o:0 }], [b, { o:1 }]); else k.push([-IN, { o:1 }]); if (c != null) k.push([c, { o:1 }], [d, { o:0 }]); T(sel, k); }
  /* a window's place while all windows are spread out: its own middle, then where that middle goes and how small it gets */
  function at(mx, my, cx, cy, s){ return { x:cx - mx, y:cy - my, s:s }; }
  function mix(a, b){ var c = {}, n; for (n in a) c[n] = a[n]; for (n in b) c[n] = b[n]; return c; }

  function direct(){
    /* captions */
    caps.forEach(function(c, i){ var s = SC[i][0], e = i < SC.length - 1 ? SC[i + 1][0] : END, k = [];
      if (i) k.push([s + 1, { o:0, y:24 }], [s + 15, { o:1, y:0 }]); else if (IN) k.push([-22, { o:0, y:24 }], [-4, { o:1, y:0 }]); else k.push([0, { o:1, y:0 }]);
      k.push([e - 13, { o:1, y:0 }], [e, { o:0, y:-24 }]); T(c, k); });

    /* 1 and 2. The question, the side panel, the coach */
    T('.s-page', [[52, { x:196 }], [86, { x:0 }]]); T('.s-panel', [[52, { x:426 }], [86, { x:0 }]]);
    T('.s-ext', [[40, { s:1 }], [45, { s:.8 }], [50, { s:1 }]]);
    fade('.p1', null, null, 126, 134); T('.b1', [[114, { s:1 }], [119, { s:.95 }], [124, { s:1 }]]);
    fade('.p2:not(.p4)', 134, 142, 207, 213); fade('.p-no', 155, 160, 182, 186); fade('.p2:not(.p4) .p-an', 186, 191); fade('.p-sh', 134, 142);
    fade('.p4', 213, 220, 250, 256); fade('.p4 .p-an', 232, 237);
    fade('.p3', 256, 264); T('.b3', [[293, { s:1 }], [297, { s:.95 }], [300, { s:1 }]]); fade('.b4', 298, 303);
    T('.q-op u', [[276, { s:.2, o:0 }], [280, { s:1, o:1 }]]); T('.s-right', [[280, { o:0, y:8 }], [287, { o:1, y:0 }]]); fade('.q-sub', null, null, 278, 282); fade('.q-op em', 280, 286);

    /* 3. The windows spread out from behind the question bank, which stays in front (.mc) until they are apart. Then Anki comes forward */
    T('.w-web', [[318, { x:0, y:0, s:1, o:1 }], [360, at(640, 404, 372, 262, .42)], [402, {}], [432, { s:.36, o:0 }]]);
    T('.w-anki', [[318, mix(at(640, 410, 640, 420, .8), { o:0 })], [318.5, { o:1 }], [360, at(640, 410, 912, 262, .47)], [402, {}], [442, { x:0, y:0, s:1 }], [590, { y:0, s:1 }], [634, { y:-860, s:.92 }]]);
    var back = [['.w-plan', 640, 403, 262, 604], ['.w-exam', 640, 404, 640, 604], ['.w-vid', 640, 408, 1018, 604]], far = ph ? .36 : .27;
    back.forEach(function(b, i){
      var k = [[318, mix(at(b[1], b[2], 640, 420, .5), { o:0 })], [318.5, { o:1 }], [360, at(b[1], b[2], b[3], b[4], far)], [402, {}], [426, { o:0, s:far - .04 }]];
      if (i === 0) k.push([427, { x:0, y:860, s:.94, o:0 }], [590, { o:1 }], [634, { y:0, s:1 }], [706, {}], [748, { y:-860, s:.92 }]);
      if (i === 1 && ph) k.push([427, { x:0, y:-50, s:.93, o:0 }], [894, {}], [900, { o:1 }], [920, { y:0, s:1 }], [960, {}], [1004, { y:-880, s:.92 }]);
      else if (i === 1) k.push([427, { x:0, y:-128, s:.645, o:0 }], [890, {}], [894, { y:-117, s:.676 }], [896, { y:-111, s:.692, o:1 }], [920, { y:0, s:1 }], [960, {}], [1004, { y:-880, s:.92 }]);
      if (i === 2) k.push([427, { x:0, y:880, s:.94, o:0 }], [960, { o:1 }], [1006, { y:0, s:1 }], [END, {}], [END + 44, { y:-880, s:.92 }]);
      T(b[0], k);
    });
    fade('.s-jump', 350, 360, 402, 409);

    /* the decks, ours, Study Now */
    fade('.us i', 454, 460); fade('.k-decks', null, null, 465, 472); T('.k-now', [[484, { s:1 }], [487, { s:.95 }], [490, { s:1 }]]); fade('.k-over', null, null, 490, 497);

    /* 4. Show Answer, then the next card */
    T('.k-show', [[516, { s:1, o:1 }], [521, { s:.95 }], [525, { s:1, o:1 }], [526, { o:0 }], [552, { o:0 }], [556, { o:1 }], [568, { s:1 }], [571, { s:.95 }], [574, { s:1, o:1 }], [575, { o:0 }]]);
    fade('.k1 .h', null, null, 525, 525.5); fade('.k1 .a', 525, 525.5); fade('.k-x', 525, 525.5);                   // the whole line changes at once, as in Anki
    T('.k-ease', [[525, { o:0 }], [529, { o:1 }], [548, { o:1 }], [552, { o:0 }], [574, { o:0 }], [578, { o:1 }]]); T('.gd', [[542, { s:1 }], [545, { s:.93 }], [548, { s:1 }]]);
    T('.k1', [[546, { x:0, o:1 }], [560, { x:-560, o:0 }]]); T('.k2', [[546, { x:560, o:0 }], [560, { x:0, o:1 }]]); fade('.k2 .q', null, null, 573, 578);

    /* 5. The plan: two days are done, today gets its tick, then it is time for tomorrow's practice exam */
    T('.r-t .y', [[654, { s:.5, o:0 }], [659, { s:1, o:1 }]]); fade('.gl', 670, 682); T('.r-x td:nth-child(3) span', [[670, { s:1 }], [682, { s:1.06 }]]);

    /* 6. Ready? The exam opens */
    T('.s-ask', [[718, { y:420, o:0 }], [728, { o:1 }], [750, { y:0 }], [764, { y:0, o:1 }], [778, { y:-60, o:0 }]]);
    /* the file comes up, the uploader appears above it, the file goes in, its questions are read, and question 1 opens under the file's name */
    T('.s-pdf', [[770, { y:290, o:0 }], [774, { o:1 }], [792, { x:0, y:0 }], [812, { s:1 }], [834, { y:-378, s:.8, o:1 }], [884, {}], [896, { y:-505, s:.22, o:1 }], [899, { o:0 }]]); fade('.s-pdf span', null, null, 812, 820);
    T('.w-up', [[782, { y:-30, s:.96, o:0 }], [800, { y:0, s:1, o:1 }], [890, {}]].concat(ph ? [[896, { o:1 }], [904, { y:58, s:1.2, o:0 }]] : [[896, { y:17, s:1.135, o:1 }], [900, { y:37, s:1.2, o:0 }]]));
    fade('.u-ic', null, null, 813, 819); fade('.u0', null, null, 811, 817); fade('.u1', 834, 838, 858, 862); fade('.u2', 862, 866, 884, 890); fade('.u-bar', 834, 838, 884, 890); fade('.u-box', null, null, 884, 890);
    T('.u-bar i', [[836, { x:-520 }], [858, { x:-250 }], [864, {}], [884, { x:0 }]]);
    /* the uploader's window grows into the exam, the file shrinks into its title, then the question comes in line by line */
    T('.x-top .c b', [[600, { o:1 }], [601, { o:0 }], [895, {}], [900, { o:1 }]]);
    root.querySelectorAll('.x-q p, .x-q li').forEach(function(e, i){ T(e, [[600, { o:1, y:0 }], [601, { o:0, y:18 }], [899 + 2.4 * i, {}], [909 + 2.4 * i, { o:1, y:0 }]]); });
    T('.x-q u', [[938, { s:.2, o:0 }], [943, { s:1, o:1 }]]); fade('.t0', null, null, 938, 939); fade('.t1', 938, 939);

    /* 8. The end: the laptop moves to the middle and shows the way in */
    T('.w-site', [[END - 1, { y:880, s:.94, o:0 }], [END, { o:1 }], [END + 46, { y:0, s:1 }]]); T('.s-go', [[END + 44, { y:26, o:0 }], [END + 60, { y:0, o:1 }]]);

    /* the pointer, by the tip of its arrow */
    T('.s-cur', ph ? CURPH.map(function(c){ var z = c[0] > 445 && c[0] < 591 ? 1.1 : c[0] > 627 && c[0] < 711 ? 1.15 : c[0] > 915 ? 1.13 : 1, p = mix(c[1], {}); if ('x' in p){ p.x = 640 + (p.x - 640) * z; p.y = 406 + (p.y - 406) * z; } return [c[0], p]; }) : [[0, { x:520, y:502, s:1 }], [10, { x:500, y:460 }], [20, { x:512, y:544 }], [24, {}], [40, { x:1199, y:108 }], [45, { s:.84 }], [50, { s:1 }], [84, {}], [114, { x:1010, y:438 }], [119, { s:.84 }], [124, { s:1 }], [138, {}], [152, { x:1130, y:424 }], [155, { s:.84 }], [159, { s:1 }], [174, {}], [183, { x:1130, y:475 }], [186, { s:.84 }], [190, { s:1 }], [198, {}], [205, { x:1155, y:676 }], [207, { s:.84 }], [210, { s:1 }], [218, {}], [229, { x:1130, y:527 }], [232, { s:.84 }], [234, { s:1 }], [256, {}], [273, { x:166, y:462 }], [276, { s:.84 }], [279, { s:1 }], [282, {}], [294, { x:1040, y:546 }], [297, { s:.84 }], [300, { s:1, o:1 }], [308, { o:1 }], [313, { o:0 }],
      [362, { x:760, y:470 }], [368, { o:1 }], [400, { x:930, y:280 }], [403, { s:.84 }], [407, { s:1 }], [442, {}], [460, { x:330, y:298 }], [463, { s:.84 }], [466, { s:1 }], [470, {}], [484, { x:640, y:452 }], [487, { s:.84 }], [490, { s:1 }], [497, {}], [516, { x:640, y:671 }], [521, { s:.84 }], [526, { s:1 }], [530, {}], [542, { x:692, y:671 }], [545, { s:.84 }], [549, { s:1 }], [556, {}], [568, { x:640, y:671 }], [571, { s:.84 }], [575, { s:1 }], [590, {}],
      [628, { x:800, y:600 }], [650, { x:918, y:487 }], [653, { s:.84 }], [657, { s:1 }], [666, {}], [686, { x:560, y:562 }], [696, {}], [700, { s:.84 }], [704, { s:1, o:1 }], [710, { o:1 }], [714, { o:0 }],
      [796, { x:760, y:780 }], [800, { o:1 }], [808, { x:652, y:626 }], [811, { s:.84 }], [812, {}], [834, { x:652, y:248 }], [838, { s:1 }], [844, { o:1 }], [850, { o:0 }],
      [916, { x:420, y:560 }], [922, { o:1 }], [936, { x:70, y:404 }], [939, { s:.84 }], [943, { s:1 }], [960, { o:1 }], [968, { o:0 }]]);

    /* the strip is only there while the story is */
    T('.st-rail', (IN ? [[-14, { o:0, y:30 }], [0, { o:1, y:0 }]] : []).concat([[END, { o:1, y:0 }], [END + 14, { o:0, y:30 }]]));

    /* the laptop opens up as the page heading leaves */
    if (ph) return; if (IN) T('.s-hero', [[-IN + 4, { y:0 }], [-14, { y:-840 }]]); else
    play(lap, [{ transform:'perspective(1800px) translate3d(0,30px,0) rotateX(16deg) scale(.9)' }, { transform:'perspective(1800px) translate3d(0,0,0) rotateX(0deg) scale(1)' }], 'entry 0%', 'entry 100%');
  }

  /* a phone keeps only the windows in view in memory */
  var SEEN = [['.w-web', -99, 436], ['.w-anki', 316, 638], ['.w-plan', 316, 430, 584, 752], ['.w-exam', 316, 430, 890, 1008], ['.w-vid', 316, 430, 954, END + 48], ['.w-up', 778, 906], ['.w-site', END - 6, 9999]];
  function mark(t){
    if (ph) SEEN.forEach(function(v){ var w = v.el || (v.el = root.querySelector(v[0])), n = t > v[1] && t < v[2] || t > v[3] && t < v[4]; if (n !== v.on){ v.on = n; w.style.visibility = n ? '' : 'hidden'; } });
    if (IN && lock !== (t > -40)){ lock = t > -40; root.querySelector('.s-hero').inert = lock; }
    var open = t >= OPEN[0] && t < OPEN[1]; if (open !== spread){ spread = open; root.querySelector('.s-jump').inert = !open; if (!open) [].forEach.call(root.querySelectorAll('.lift'), function(w){ w.classList.remove('lift'); }); }
    root.classList.toggle('mc', t < 380); root.classList.toggle('dk', t < 468); root.classList.toggle('ov', t >= 468 && t < 493);                     // which Anki page a click reaches
    var done = t >= END + 48; if (done !== ended){ ended = done; root.querySelector('.s-go').inert = !done; }
    var i = 0; SC.forEach(function(s, k){ if (t >= s[0]) i = k; }); if (t >= END) i = SC.length;
    if (i === now) return; now = i; var s = SC[i] ? SC[i][1] : -1, line = root.querySelector('.st-rail>i');
    caps.forEach(function(c, k){ c.classList.toggle('at', k === i); }); names.forEach(function(n, k){ n.classList.toggle('on', k === s); if (k === s) n.setAttribute('aria-current', 'true'); else n.removeAttribute('aria-current'); });
    line.style.opacity = s < 0 ? 0 : 1; if (s >= 0 && !ph) line.style.transform = 'translateX(' + names[s].offsetLeft + 'px) scaleX(' + names[s].offsetWidth / 100 + ')';
    if (i < 3) root.querySelector('.w-anki').classList.remove('told'); root.classList.toggle('ank', i === 3); if (mock.live) mock.live(i === 6, i > 2);
  }
  function frame(){
    due = 0; if (!on) return; var y = window.scrollY - top0, p = Math.max(0, Math.min(1, y / len)), q = Math.max(0, Math.min(1, 1 + y / stage.offsetHeight));
    if (!native) moves.forEach(function(m){ m.currentTime = (m.part === 'entry' ? q : p) * 1000; }); document.documentElement.classList.toggle('st-now', ph && y > -80 && y < len + 80); mark(early(p * (ALL + STAY + IN) - IN));
  }
  function ping(){ if (!due) due = requestAnimationFrame(frame); }
  function to(t, how){ window.scrollTo({ top:top0 + (late(t) + IN) / (ALL + STAY + IN) * len, behavior:how || 'smooth' }); }
  function camera(box){
    var w = box.clientWidth, h = box.clientHeight; if (slide && slide.w === w && slide.h === h) return; if (slide){ slide.cancel(); moves.splice(moves.indexOf(slide), 1); }
    T(lap, CAM.map(function(c){ var r = c[1], n = w <= 600 && r[5], z = n ? Math.min(w / (r = n)[2], h / r[3]) : Math.min(w / r[2], Math.max(h / 896, Math.min(w / (r[4] || r[2]), h / 764))), half = h / z / 2, cy = half > 434 ? 408 : Math.max(half - 30, Math.min(850 - half, r[1] + r[3] / 2)); return [c[0], { x:w / 2 - z * (r[0] + r[2] / 2), y:h / 2 - z * cy, s:z }]; })); slide = moves[moves.length - 1]; slide.w = w; slide.h = h;
  }
  function drop(){ moves.forEach(function(m){ m.cancel(); }); moves = []; slide = null; SEEN.forEach(function(v){ if (v.el) v.el.style.visibility = ''; v.on = null; }); lap.style.width = ''; }
  /* Turning the phone: the page gets a new length, or changes between the story and the cards, so go back to the feature that was on screen */
  var wasW = 0, spot = null;
  function where(){
    if (on){ var y = window.scrollY - top0; if (y < -80 || y > len + 200) return null;
      var t = early(y / len * (ALL + STAY + IN) - IN), n = 0; SC.forEach(function(c, i){ if (t >= c[0]) n = i; }); return { p:y / len, k:t >= END ? SC.length : n }; }
    var list = [].slice.call(document.querySelectorAll('.fx-run .fx, .fx-end')), k = -1, mid = window.innerHeight * .5;
    list.forEach(function(e, i){ if (e.getBoundingClientRect().top < mid) k = i; }); if (k < 0 || list[list.length - 1].getBoundingClientRect().bottom < 0) return null;
    var id = list[k].id, i = SC.length; SC.forEach(function(c, n){ if (c[6] === id) i = n; }); return { k:i };
  }
  /* for the visit counter in track.js: the scene on screen, '' above or below the story */
  window.srScene = function(){ var w = where(); return !w ? '' : w.k >= SC.length ? 'end' : SC[w.k][6] || 'stuck'; };
  function back(w, was){
    if (!w) return;
    if (on) window.scrollTo({ top:was ? top0 + w.p * len : top0 + (late(w.k < SC.length ? SC[w.k][0] + (w.k === 3 ? 152 : w.k === 6 ? 62 : 34) : END + 56) + IN) / (ALL + STAY + IN) * len, behavior:'instant' });
    else { var e = w.k < SC.length ? document.getElementById(SC[Math.max(1, w.k)][6]) : document.querySelector('.fx-end'); if (e) window.scrollTo({ top:e.getBoundingClientRect().top + window.scrollY - TOP - 8, behavior:'instant' }); }
  }
  function size(){
    var turned = wasW && window.innerWidth !== wasW, was = on, w = turned ? spot : null; wasW = window.innerWidth; fit();
    if (turned && w){ var go = function(){ back(w, was && on && 'p' in w); spot = w; }; go(); requestAnimationFrame(go); clearTimeout(size.t); size.t = setTimeout(function(){ if (spot === w) go(); }, 250); }      // again once the browser has settled
  }
  function fit(){
    var want = (wide.matches || small.matches && !IN) && !calm.matches, tiny = want && !wide.matches;
    if (on && want && tiny !== ph){ drop(); on = null; }                          // from phone to computer size, or back
    if (want !== on){
      ph = tiny; STAY = ph ? 40 : 0; document.documentElement.classList.toggle('st-ph', ph); on = want; if (on && !root) build(); document.documentElement.classList.toggle('st-on', on);
      if (on) mock.querySelector('.v-face').loading = 'eager', root.querySelector('.s-vid').appendChild(mock), mock.classList.add('off'); else { if (root && root.contains(mock)){ home.appendChild(mock); mock.classList.remove('off'); if (mock.live) mock.live(false); } drop(); }
      if (IN){ (on ? root.querySelector('.s-hero') : hero).appendChild((on ? hero : root.querySelector('.s-hero')).querySelector('div')); hero.hidden = on; }
      now = -1; if (on) direct();
    }
    if (!on) return;
    var box = root.querySelector('.st-lapbox'), tall = stage.offsetHeight + TOP;
    len = Math.round(tall * (ALL + STAY + IN) / 100); run.style.height = len + stage.offsetHeight + 'px';            // from the pinned part, which keeps its height while a phone's address bar comes and goes
    if (ph) camera(box); else { var k = Math.min(box.clientWidth / (W * 1.1), (box.clientHeight - 34) / (H + 32)); lap.style.setProperty('--k', k.toFixed(4)); lap.style.width = (W + 28) * k + 'px';
    
    /* how far the laptop travels to the middle for the last scene */
    if (slide){ slide.cancel(); moves.splice(moves.indexOf(slide), 1); }
    var gap = Math.round(stage.offsetWidth / 2 - (box.parentNode.offsetLeft + box.offsetLeft + lap.offsetLeft + lap.offsetWidth / 2)); T(box, (IN ? [[-IN + 4, { x:gap }], [-6, { x:0 }]] : []).concat([[END + 2, { x:0 }], [END + 48, { x:gap }]])); slide = moves[moves.length - 1]; }
    var y = 0, e = run; while (e){ y += e.offsetTop; e = e.offsetParent; } top0 = y - TOP; now = -1; frame();
  }
  function hash(how){ var id = location.hash.slice(1); if (IN && on && id === 'features') to(0, how); SC.forEach(function(s, i){ if (id && s[6] === id && on) to(s[0] + (i === 3 ? 152 : i === 6 ? 62 : 34), how); }); }
  addEventListener('scroll', function(){ if (window.innerWidth === wasW) spot = where(); }, { passive:true }); addEventListener('scroll', ping, { passive:true }); addEventListener('resize', size); addEventListener('orientationchange', function(){ setTimeout(size, 300); });          // an iPhone can report its old size at first
   addEventListener('hashchange', function(){ hash('instant'); });
  size(); hash('instant'); if (document.fonts && document.fonts.ready) document.fonts.ready.then(function(){ if (on) size(); });
})();
