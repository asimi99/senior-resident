// Integration, end-to-end and performance checks: real pages in a real browser, nothing sent to the live servers.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PAGES = ['index.html', 'pricing.html', 'support.html', 'privacy.html', 'terms.html', 'refunds.html', 'disclaimers.html', 'review-missed-questions.html', 'missed-questions-to-anki.html', 'stuck-between-two-answers.html', 'questions-per-day.html', 'pdf-to-timed-exam.html', 'exam-feedback.html', 'survey.html', 'questions.html', '404.html'];
const AXE = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
let srv, browser;

before(async () => {
  srv = await serve();
  browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
});
after(async () => { await browser?.close(); srv?.close(); });

async function open(path, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport });
  // block every outside host: the site must work from its own files, and tests must never touch the live database or the AI
  await ctx.route(url => !url.toString().startsWith(srv.url), r => r.abort());
  await ctx.addInitScript(() => { try { localStorage.setItem('sr_notice', '1'); localStorage.setItem('sr_noan', '1'); } catch (e) {} });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (/Content Security Policy|Refused to (load|connect|execute|apply)/i.test(m.text())) errors.push('CSP: ' + m.text().slice(0, 200)); });
  const t0 = Date.now();
  await page.goto(srv.url + '/' + path, { waitUntil: 'load' });
  return { page, ctx, errors, ms: Date.now() - t0 };
}

// billing is on, so tests of a paid feature run as a Chief member
const asChief = page => page.evaluate(() => { window.isPro = window.isChief = () => true; renderAll(); });

for (const p of PAGES) {
  test(`${p}: loads with no script errors, fits a phone and a laptop`, async () => {
    for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      const { page, ctx, errors } = await open(p, vp);
      await page.waitForTimeout(400);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.deepEqual(errors, [], `${p} at ${vp.width}px threw`);
      assert.ok(wide <= vp.width, `${p} is ${wide}px wide on a ${vp.width}px screen`);
      await ctx.close();
    }
  });

  test(`${p}: no accessibility violations (WCAG A and AA)`, async () => {
    const { page, ctx } = await open(p);
    if (await page.locator('.fx').count()) { await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForTimeout(300); }   // boxes at rest: a box halfway through its fade is pale for a moment, on purpose
    await page.addScriptTag({ content: AXE });
    const res = await page.evaluate(async () => (await axe.run({ exclude: [['.n-stage']] }, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')));
    assert.deepEqual(res, []);
    await ctx.close();
  });
}

for (const h of ['#try', '#exam', '#video', '#signup']) {
  test(`web app ${h}: no accessibility violations, fits a phone and a laptop`, async () => {
    for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
      const { page, ctx } = await open('app/' + h, vp);
      await page.waitForTimeout(900);
      const wide = await page.evaluate(() => document.documentElement.scrollWidth);
      assert.ok(wide <= vp.width, `app/${h} is ${wide}px wide on a ${vp.width}px screen`);
      await page.addScriptTag({ content: AXE });
      const res = await page.evaluate(async () => (await axe.run({ runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')));
      assert.deepEqual(res, [], `app/${h} at ${vp.width}px`);
      await ctx.close();
    }
  });
}

test('the website does not load the web app stylesheet', () => {
  for (const p of ['index.html', 'pricing.html', 'support.html']) {
    const h = fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    assert.match(h, /assets\/site\.css\?v=\d+/, p);
    assert.doesNotMatch(h, /app\/app\.css/, p);
  }
});

test('end to end: the homepage buttons lead to the coach and the Exam Builder', async () => {
  const { page, ctx } = await open('index.html');
  assert.equal(await page.locator('.n-cta a, .n-cta button').count(), 1);     // one ask in the banner: it opens the sample on the page
  assert.match(await page.locator('.n-cta button').innerText(), /Try a question now/);
  assert.deepEqual(await page.$$eval('.o-close a', as => as.map(a => a.getAttribute('href'))), ['app/#try', 'pricing.html']);   // and one at the end
  await page.click('.lnav a[href="app/#try"]');                              // the top bar is the way into the coach
  await page.waitForURL(/\/app\/#/);
  await ctx.close();
});

test('integration: the app shell loads all its parts together', async () => {
  const { page, ctx, errors } = await open('app/');
  await page.waitForTimeout(1500);
  const have = await page.evaluate(() => ({ esc: typeof esc, proc: typeof proc, fromExt: typeof fromExt, supabase: typeof supabase }));
  assert.deepEqual(have, { esc: 'function', proc: 'function', fromExt: 'function', supabase: 'object' });
  assert.deepEqual(errors.filter(e => !/Failed to fetch|NetworkError|ERR_FAILED|aborted/i.test(e)), []);
  await ctx.close();
});

test('security: only the real extension can talk to the embedded app', async () => {
  const { page, ctx } = await open('app/');
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => [
    fromExt('chrome-extension://ekfkdeefejkgipmbbgkgnlnmopiibbpp'),
    fromExt('chrome-extension://jpdkccjobconoekpieabpggcgmmjcgnm'),
    fromExt('chrome-extension://aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa'),
    fromExt('https://evil.example'),
    fromExt(''),
  ]);
  assert.deepEqual(r, [true, true, false, false, false]);
  await ctx.close();
});

test('performance: the homepage is light and quick', async () => {
  const { page, ctx, ms } = await open('index.html');
  const bytes = await page.evaluate(() => performance.getEntriesByType('resource').reduce((a, r) => a + (r.encodedBodySize || r.transferSize || 0), 0) + (performance.getEntriesByType('navigation')[0]?.encodedBodySize || 0));
  assert.ok(ms < 3000, `homepage took ${ms} ms to load`);
  assert.ok(bytes < 1_500_000, `homepage weighs ${Math.round(bytes / 1024)} KB`);
  await ctx.close();
});

test('end to end: the support card opens, can be reached by keyboard, and closes', async () => {
  const { page, ctx } = await open('app/');
  await page.waitForTimeout(800);
  await page.evaluate(() => srShowCrisis());
  const card = page.locator('#srCrisis');
  await card.waitFor();
  assert.match(await card.innerText(), /9-8-8/);
  assert.equal(await page.locator('#srCrisis a[href="tel:988"]').count(), 1);
  assert.equal(await page.locator('#srCrisis a[href="sms:988"]').count(), 1);
  await page.click('#srCrisis [data-crx]');
  assert.equal(await card.count(), 0);
  await ctx.close();
});

test('end to end: losing signal shows a plain message, getting it back clears it', async () => {
  const { page, ctx } = await open('app/');
  await page.waitForTimeout(800);
  await ctx.setOffline(true);
  await page.locator('#srOff').waitFor();
  await ctx.setOffline(false);
  await page.waitForFunction(() => !document.getElementById('srOff'));
  await ctx.close();
});

test('security: every public page sets a content security policy and a referrer policy', async () => {
  for (const p of [...PAGES, 'app/index.html', 'app/feedback.html']) {
    const h = fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    assert.match(h, /http-equiv="Content-Security-Policy"[^>]*object-src 'none'/, p);
    assert.match(h, /name="referrer" content="strict-origin-when-cross-origin"/, p);
  }
});

test('security: PDFs are opened with script evaluation turned off', () => {
  const ex = fs.readFileSync(new URL('../app/exam.js', import.meta.url), 'utf8');
  const calls = ex.match(/getDocument\(\{[^}]*\}/g) || [];
  assert.ok(calls.length > 0);
  for (const c of calls) assert.match(c, /isEvalSupported:\s*false/, c);
});

test('end to end: the homepage sample question behaves like the coach, through to an Anki card', async () => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, ctx, errors } = await open('index.html', vp);
    const next = '.d-foot .btn:not(.ghost):not([href])';
    await page.click('[data-track="demo: open"]'); await page.waitForTimeout(600);
    assert.match(await page.evaluate(() => { document.querySelector('.d-opt').click(); document.querySelector('.d-foot .btn:not(.ghost)').click(); const t = document.querySelector('.d-top').textContent; document.querySelector('.d-foot .ghost').click(); document.querySelector('.d-opt').click(); return t; }), /Step 2/);   // the next step is there at once, no waiting screen
    const box = () => page.evaluate(() => ['.d-pop', '.d-foot'].map(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.top, r.height].map(Math.round).join(); }).join(' '));
    const size = await box(), same = async () => assert.equal(await box(), size);   // the popup and its Back and Continue row never move
    for (let i = 0; i < 2; i++) {
      await page.waitForSelector('.d-opt');
      assert.ok(await page.locator(next).isDisabled());          // nothing picked yet
      await page.click('.d-opt >> nth=0');                       // a wrong pick turns red with a nudge, it is not crossed out
      assert.match(await page.locator('.d-fb').innerText(), /Not quite/); await same();
      assert.equal(await page.locator('.d-opt.crossed').count(), 0);
      await page.click('.d-x >> nth=2');                         // crossing out is its own button
      assert.equal(await page.locator('.d-opt.crossed').count(), 1);
      await page.click('.d-att');                                // paging opens a box to type in
      await page.fill('.d-ask input', 'why does the pain move?');
      await page.click('.d-ask button');
      await page.waitForSelector('.d-bub.ai:not(.live)');           // offline here, so the written hint answers
      assert.equal(await page.locator('.d-bub.me').innerText(), 'why does the pain move?');
      await page.click('.d-opt >> nth=1');
      assert.match(await page.locator('.d-fb').innerText(), /Correct/);
      await page.click(next);
    }
    await page.waitForSelector('.d-opt >> nth=4');
    assert.equal(await page.locator('.d-anki, .d-tray:visible').count(), 0);   // no Anki before the question is solved
    await page.click('.d-opt >> nth=1');                         // the choice the stem supports stays in play
    assert.match(await page.locator('.d-fb').innerText(), /Keep in play/); await same();
    for (const k of [0, 2, 3, 4]) await page.click(`.d-opt >> nth=${k}`);
    assert.match(await page.locator('.d-stood').innerText(), /left standing/); await same();
    assert.ok(await page.evaluate(() => document.querySelector('.d-anki').getBoundingClientRect().bottom < document.querySelector('.d-foot').getBoundingClientRect().top));   // Anki sits above the buttons, in view
    assert.equal(await page.locator('.d-chip').count(), 0);      // no ready-made questions, the student types their own
    assert.equal(await page.locator('.d-ask').count(), 0); await page.click('.d-att'); await page.fill('.d-ask input', 'why not adenitis?'); await page.click('.d-ask button');
    await page.waitForSelector('.d-bub.ai:not(.live)');
    await page.click('.d-anki');
    assert.equal(await page.locator('.d-tray .ak-card p').first().textContent(), await page.locator('.ak-pair .ak-cloze .ak-card p').first().textContent());   // one Anki card, the same everywhere
    await page.click('.d-add'); await same();
    assert.match(await page.locator('.d-added').innerText(), /Added to your deck/);
    assert.equal(await page.locator('.d-end a').getAttribute('href'), 'app/#try');
    await page.waitForTimeout(600);
    const r = await page.evaluate(async src => { eval(src); return (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes[0].html.slice(0, 120)); }, AXE);
    assert.deepEqual(r, []);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= vp.width);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('sign up form: forgives how an email is typed and says what is wrong beside the field', async () => {
  const { page, ctx, errors } = await open('app/index.html', { width: 390, height: 844 });
  await page.waitForSelector('#stage');
  await page.evaluate(() => { authMode = 'up'; go('account'); });
  await page.waitForSelector('#aue');
  await page.fill('#aue', '  Sam@Gmail,com '); await page.locator('#aup').focus();
  assert.equal(await page.inputValue('#aue'), 'Sam@gmail.com');               // spaces, the comma and the domain case are fixed, not rejected
  assert.equal(await page.locator('#aueM').innerText(), '');
  await page.fill('#aue', 'sam@gmailcom'); await page.locator('#aup').focus();
  assert.match(await page.locator('#aueM').innerText(), /missing a dot/);
  assert.equal(await page.getAttribute('#aue', 'aria-invalid'), 'true');
  await page.fill('#aue', 'sam@gmial.com'); await page.locator('#aup').focus();
  assert.match(await page.locator('#aueM').innerText(), /Did you mean sam@gmail\.com/);
  await page.click('#aueM button');
  assert.equal(await page.inputValue('#aue'), 'sam@gmail.com');
  await page.locator('#aup').pressSequentially('abcd');
  assert.match(await page.locator('#aupM').innerText(), /2 more characters needed/);
  await page.locator('#aup').pressSequentially('ef');
  assert.equal(await page.locator('#aupM').innerText(), '');
  const r = await page.evaluate(async src => { eval(src); return (await axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes[0].html.slice(0, 120)); }, AXE);
  assert.deepEqual(r, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('waiting: the coach names the stage it is on and moves through them', async () => {
  const { page, ctx, errors } = await open('app/index.html');
  await page.waitForSelector('#stage');
  const seen = await page.evaluate(async () => {
    const d = document.createElement('div'); d.innerHTML = waitHTML('Reading the question', true) + waitHTML('Reading the PDF'); document.body.appendChild(d);
    const out = [d.querySelector('.wl').textContent, d.querySelectorAll('.wait')[1].querySelector('span:not(.dots)').outerHTML];
    await new Promise(r => setTimeout(r, 4300)); out.push(d.querySelector('.wl').textContent); d.remove(); return out;
  });
  assert.equal(seen[0], 'Reading the question');
  assert.equal(seen[1], '<span>Reading the PDF</span>');                       // Exam Builder swaps its own page count into this span
  assert.equal(seen[2], 'Finding the clues in the stem');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('first visit: the empty coach offers a sample question, and it starts one', async () => {
  const { page, ctx, errors } = await open('app/index.html', { width: 390, height: 844 });
  await page.waitForSelector('.tryone button');
  await page.click('.tryone button');
  await page.waitForFunction(() => cases.length === 1 && /McBurney/.test(cases[0].text));
  assert.equal(await page.locator('.tryone').count(), 0);                      // once a question exists the offer is gone
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('phone details: a changed number rolls without changing width, menus come up from the bottom', async () => {
  const { page, ctx, errors } = await open('app/index.html', { width: 390, height: 844 });
  await page.waitForSelector('#top [data-acct]');
  const r = await page.evaluate(() => { const d = document.createElement('span'); d.style.display = 'inline-block'; document.body.append(d); d.innerHTML = numHTML('t', 20); const w = d.offsetWidth; d.innerHTML = numHTML('t', 19); const o = [d.offsetWidth === w, d.textContent, d.querySelectorAll('.rn').length]; d.remove(); return o; });
  assert.deepEqual(r, [true, '19', 2]);
  await page.click('[data-acct=toggle]'); await page.waitForTimeout(400);
  const b = await page.locator('.acmenu').boundingBox();
  assert.equal(Math.round(b.y + b.height), 844); assert.equal(b.width, 390);
  await page.mouse.click(190, 200);
  assert.equal(await page.locator('.acmenu').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});
test('homepage sample: opens as a popup, closes three ways and keeps its place', async () => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    const { page, ctx, errors } = await open('index.html', vp);
    const shown = () => page.locator('.d-pop').evaluate(d => d.open);
    const gone = () => page.waitForSelector('.d-pop', { state: 'hidden' });
    assert.equal(await shown(), false);                                        // never opens by itself
    await page.click('[data-track="demo: open"]'); await page.waitForTimeout(600); await page.waitForSelector('.d-opt');
    await page.click('.d-opt >> nth=1');
    await page.click('.d-close'); await gone(); assert.equal(await shown(), false);
    await page.click('[data-track="demo: open"]'); assert.match(await page.locator('.d-fb').innerText(), /Correct/);
    await page.waitForTimeout(600); await page.keyboard.press('Escape'); await gone(); assert.equal(await shown(), false);
    if (vp.width > 860) { await page.click('[data-track="demo: open"]'); await page.waitForTimeout(600); await page.mouse.click(8, 400); await gone(); assert.equal(await shown(), false); }
    await page.waitForFunction(() => !document.documentElement.classList.contains('d-lock'), null, { timeout: 3000 });   // the page scrolls again once it has closed
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('homepage sample: dragging marks the stem yellow, a click removes the mark, and a drag never closes the popup', async () => {
  const { page, ctx, errors } = await open('index.html');
  await page.click('[data-track="demo: open"]'); await page.waitForTimeout(600);
  const before = await page.locator('.d-stem').innerText();
  const drag = async (from, to) => { await page.mouse.move(...from); await page.mouse.down(); await page.mouse.move(...to, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(50); };
  const b = await page.locator('.d-stem').boundingBox();
  await drag([b.x + 40, b.y + 12], [b.x + 200, b.y + 12]);
  assert.equal(await page.locator('.d-stem mark').count(), 1);
  await drag([b.x + 120, b.y + 12], [b.x + 260, b.y + 12]);                    // overlapping marks join into one
  assert.equal(await page.locator('.d-stem mark').count(), 1);
  assert.equal(await page.locator('.d-stem').innerText(), before);
  await page.click('.d-stem mark');
  assert.equal(await page.locator('.d-stem mark').count(), 0);
  await drag([b.x + 100, b.y + 12], [8, b.y + 12]);                            // let go outside the popup
  assert.equal(await page.locator('.d-pop').evaluate(d => d.open), true);
  assert.equal(await page.locator('.d-stem mark').count(), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('statistics: lives in the account menu, not in the tabs, and its link still works', async () => {
  const { page, ctx, errors } = await open('app/index.html', { width: 390, height: 844 });
  await page.waitForSelector('.toolbtn'); await page.click('.toolbtn');
  assert.deepEqual((await page.locator('.toolmenu button').allInnerTexts()).map(t => t.replace(/\s+/g, ' ')), ['Stem Coach', 'Exam Builder', 'QBank planner', 'Video Slides']);
  await page.keyboard.press('Escape');
  await page.click('[data-acct=toggle]'); await page.click('.acmenu [data-acct=review]');
  assert.deepEqual(await page.evaluate(() => [view, location.hash]), ['review', '#stats']);
  await page.reload(); await page.waitForSelector('.toolbtn');
  await page.waitForFunction(() => view === 'review');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('add a question: one button and no text box, pasted text still works, Start coaching comes after', async () => {
  const { page, ctx, errors } = await open('app/index.html#try');
  await page.waitForSelector('#drop');
  assert.equal(await page.locator('#qtext').count(), 0); assert.equal(await page.locator('[data-act="start"]').count(), 0);
  assert.equal(await page.locator('#stage .panel .btn:visible').count(), 1);
  await page.evaluate(() => { const d = new DataTransfer(); d.setData('text/plain', 'A stem. A. one B. two'); document.dispatchEvent(new ClipboardEvent('paste', { clipboardData: d, bubbles: true })); });
  assert.equal(await page.locator('[data-act="start"]').isEnabled(), true); assert.equal(await page.evaluate(() => up.text), 'A stem. A. one B. two');
  await page.click('[data-act="rmtext"]');
  assert.equal(await page.evaluate(() => up.text), ''); assert.equal(await page.locator('[data-act="start"]').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('planner calendar: left and right arrows turn the month, a day fills the box, typing still works', async () => {
  const { page, ctx, errors } = await open('app/index.html');
  await page.waitForSelector('.toolbtn');
  await page.evaluate(() => { SR.user = { id: 'x', email: 'student@example.edu', user_metadata: { full_name: 'Sam Test' } }; go('schedule'); });
  await page.waitForSelector('#spform'); await page.fill('#spExam', '2027-12-31'); await page.click('#spExam');
  const head = () => page.locator('.spcal-h b').textContent();
  assert.equal(await head(), 'December 2027');
  await page.click('[aria-label="Next month"]'); assert.equal(await head(), 'January 2028');
  await page.click('[aria-label="Previous month"]'); await page.click('[aria-label="Previous month"]'); assert.equal(await head(), 'November 2027');
  await page.click('[data-cald="2027-11-09"]');
  assert.equal(await page.locator('.spcal').count(), 0); assert.equal(await page.evaluate(() => spRead1().exam), '2027-11-09');
  assert.equal(await page.inputValue('#spStart'), await page.evaluate(() => spFirstDay()));
  await page.click('#spStart'); await page.keyboard.press('Escape'); assert.equal(await page.locator('.spcal').count(), 0);
  await page.keyboard.press('Space'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => { const d = spDate(spFirstDay()); d.setDate(d.getDate() + 1); return spRead1().start === spIso(d); }), true);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('study plan form: paired boxes sit level on a computer, and every answer is still read', async () => {
  const { page, ctx, errors } = await open('app/index.html');
  await page.waitForSelector('.toolbtn');
  await page.evaluate(() => { SR.user = { id: 'x', email: 'student@example.edu', user_metadata: { full_name: 'Sam Test' } }; go('schedule'); });
  await page.waitForSelector('#spform');
  const top = id => page.locator(id).evaluate(e => Math.round(e.getBoundingClientRect().top));
  for (const [a, b] of [['#spEx', '#spBank'], ['#spStart', '#spExam'], ['#spF', '#spR']]) assert.equal(await top(a), await top(b));
  await page.fill('#spBank', 'My bank'); await page.fill('#spStart', '2027-01-04'); await page.fill('#spExam', '2027-02-26'); await page.fill('#spF', '3'); await page.fill('#spR', '2');
  await page.locator('#spEx').fill('Some exam');
  const o = await page.evaluate(() => spRead1());
  assert.deepEqual([o.exRaw, o.bank, o.start, o.exam, o.forms, o.review, o.week.length], ['Some exam', 'My bank', '2027-01-04', '2027-02-26', 3, 2, 7]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// The feature cards are what a phone on its side gets, where the story does not fit.
test('homepage: Anki windows show the answer on click, and the answer panel is gone', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 844, height: 390 });
  assert.equal(await page.locator('text=It will not tell you').count(), 0);
  await page.click('[data-track="demo: open"]'); assert.match(await page.locator('.d-sr').innerText(), /Step 1 of 3/); await page.click('.d-close'); await page.waitForSelector('.d-pop', { state: 'hidden' });
  const w = page.locator('.ak').first();
  await w.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' })); await page.waitForTimeout(400);   // the card grows into place as it arrives
  assert.ok(await w.locator('.cz .h').first().isVisible());
  const h0 = await w.evaluate(e => e.getBoundingClientRect().height);
  const sides = () => w.evaluate(e => [...e.querySelectorAll('.ak-side')].map(x => x.getBoundingClientRect().top - e.getBoundingClientRect().top)), s0 = await sides();
  await w.locator('.ak-show').click();
  assert.equal(await w.evaluate(e => e.getBoundingClientRect().height), h0);   // the window keeps its size when the answer shows
  assert.deepEqual(await sides(), s0);                                          // and Edit and More stay where they are
  assert.ok(await w.locator('.cz .a').first().isVisible());
  assert.ok(await w.locator('.ak-extra').isVisible());
  await w.locator('.ak-ease button >> nth=2').click();                         // rating the card puts the question back
  assert.ok(await w.locator('.ak-show').isVisible());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('homepage with reduced motion: one card per feature on a phone, in the order of the story, each with its own way in', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload();
  assert.deepEqual(await page.locator('.fx-box').evaluateAll(a => a.map(e => e.parentNode.id)), ['chrome-extension', 'stem-coach', 'anki-cards', 'study-plan', 'exam-builder', 'video-slides']);
  const links = await page.locator('.fx-box .n-vh a').evaluateAll(a => a.map(e => e.getAttribute('href')));
  assert.deepEqual(links.map(h => h.replace(/^https.*/, 'store')), ['store', 'app/#try', 'app/#try', 'app/#plan', 'app/#exam', 'pricing.html']);
  assert.equal(await page.locator('.fx-end a').getAttribute('href'), 'pricing.html');                         // it ends on the plans, as shapes only
  assert.equal(await page.locator('.st').count(), 0);                                                          // no laptop for people who ask for less motion
  assert.deepEqual(errors, []); await ctx.close();
});

test('the old How it works and Features addresses forward to the homepage, and their FAQ to Pricing', async () => {
  for (const [from, to] of [['how.html#faq', /pricing\.html#faq$/], ['features.html#faq', /pricing\.html#faq$/], ['how.html', /\/#features$/], ['features.html#exam-builder', /\/#exam-builder$/]]) {
    const { page, ctx } = await open(from); await page.waitForURL(to); await ctx.close();
  }
});

test('homepage sample question: the visitor picks and submits an answer, and the coach never names it', async () => {
  for (const viewport of [{ width: 390, height: 844 }, { width: 1280, height: 650 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    await page.click('[data-track="demo: open"]'); assert.ok(await page.locator('.d-go').isDisabled());
    await page.click('.d-ch label >> nth=2'); await page.click('.d-go');
    assert.match(await page.locator('.d-res').innerText(), /Incorrect/); assert.equal(await page.locator('.d-ch .yes').count(), 0);          // a wrong pick is marked, the right one is not given away
    for (const k of [1, 1]){ await page.click(`.d-opt >> nth=${k}`); await page.click('.d-foot .btn:not(.ghost)'); }
    for (const k of [0, 2, 3, 4]) await page.click(`.d-opt >> nth=${k}`);
    assert.doesNotMatch(await page.locator('.d-sr').innerText(), /appendicitis/i); assert.match(await page.locator('.d-res').innerText(), /Incorrect/);          // the coach leaves the question bank alone
    await page.locator('.d-ch input').nth(1).focus(); await page.keyboard.press('Space'); await page.click('.d-go');
    assert.match(await page.locator('.d-res').innerText(), /Correct\s+You worked it out/); assert.ok(await page.locator('.d-ch input').first().isDisabled());
    await page.click('.d-foot [data-track="demo: redo"]'); assert.equal(await page.locator('.d-ch input:checked').count(), 0);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('homepage attending: a message about self-harm gets the helpline, not coaching', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 844 });
  await page.click('[data-track="demo: open"]'); await page.waitForTimeout(600); await page.waitForSelector('.d-att'); await page.click('.d-att');
  await page.fill('.d-ask input', 'honestly i want to die'); await page.click('.d-ask button');
  assert.match(await page.locator('.d-bub.ai').last().innerText(), /9-8-8/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('pricing: opening one question closes the one that was open', async () => {
  const { page, ctx, errors } = await open('pricing.html', { width: 1280, height: 800 });
  for (const i of [1, 4, 0]) { await page.locator('.n-faq summary').nth(i).click(); assert.deepEqual(await page.locator('.n-faq details').evaluateAll(a => a.map((d, k) => d.open ? k : -1).filter(k => k >= 0)), [i]); }
  assert.deepEqual(errors, []); await ctx.close();
});

test('pricing: no beta wording, and an organization can ask for a quote', async () => {
  const { page, ctx, errors } = await open('pricing.html', { width: 390, height: 844 });
  assert.equal(/\bbeta\b/i.test(await page.locator('main').innerText()), false);
  assert.match(await page.locator('.n-plans').innerText(), /\$20[\s\S]*\$30/);
  assert.equal((await page.locator('.n-plans, .n-fine.one').allInnerTexts()).join(' ').match(/7 day free trial/g).length, 1);             // one trial, said once, right under the plans
  const cfg = await page.evaluate(() => [SR_CONFIG.FREE_DAILY, SR_CONFIG.PRO_DAILY, SR_CONFIG.CHIEF_DAILY].map(String));          // the page and the app name the same daily limits
  assert.deepEqual((await page.locator('.n-plan li', { hasText: 'questions a day' }).allInnerTexts()).map(x => x.match(/^\d+/)[0]), cfg);
  await page.setViewportSize({ width: 1280, height: 800 });
  for (const s of ['h2', '.price', 'ul', 'li:nth-child(2)', 'li:nth-child(6)', '.btn']) assert.equal(new Set(await page.locator('.n-plan ' + s).evaluateAll(a => a.map(e => Math.round(e.getBoundingClientRect().top)))).size, 1, s);   // the three plans line up
  const row = () => page.locator('.n-plan:not(.free) li:nth-child(6)').evaluateAll(a => a.map(e => [getComputedStyle(e, '::after').opacity, e.className]));
  const size = () => page.locator('.n-plan li').evaluateAll(a => JSON.stringify(a.map(e => { const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height]; })));
  const before = await size();
  await page.locator('.n-plan:not(.free) li:nth-child(6)').first().hover(); await page.waitForTimeout(300);          // one line lights up in both paid plans, and nothing moves
  assert.deepEqual(await row(), [['1', 'part'], ['1', '']]);
  assert.equal(await size(), before);
  assert.deepEqual([await page.locator('.n-plan.free li').count(), await page.locator('.n-plan.free li.no').count()], [6, 4]);          // Free also lists what it does not have
  await page.locator('.n-plan .price').first().hover(); await page.waitForTimeout(300);
  assert.deepEqual((await row()).map(x => x[0]), ['1', '1']);                                        // at rest the plus and minus show
  await page.setViewportSize({ width: 390, height: 844 });
  assert.match(await page.locator('main').innerText(), /Unless you cancel, your card is charged on day 8, then monthly/);   // the billing line stays
  assert.equal(await page.locator('.orgf').isVisible(), false);                 // the fields wait in a popup
  await page.click('.org-open'); await page.click('.org-pop .d-close'); await page.locator('.orgf').waitFor({ state: 'hidden', timeout: 1000 });
  await page.click('.org-open'); await page.keyboard.press('Escape'); assert.equal(await page.locator('.orgf').isVisible(), false);
  await page.click('.org-open');
  await page.click('.orgf button');
  assert.deepEqual(await page.locator('.oe').allInnerTexts(), ['Add your name', 'Add your email', 'Add the name', '2 or more', '', 'Tell us a little']);   // each beside its own field
  const tall = await page.evaluate(() => document.querySelector('.orgf').offsetHeight);
  await page.fill('.orgf [name=phone]', '12'); await page.locator('.orgf [name=message]').focus();
  assert.equal(await page.locator('#oe-phone').innerText(), 'Check the number');                  // said on leaving the field, before sending
  assert.equal(await page.evaluate(() => document.querySelector('.orgf').offsetHeight), tall);
  await page.fill('.orgf [name=org]', 'Test College'); await page.fill('.orgf [name=seats]', '40'); await page.fill('.orgf [name=email]', 'dean@example,edu');
  await page.fill('.orgf [name=name]', 'Test Dean'); await page.fill('.orgf [name=phone]', '555 010 0100');
  await page.click('.orgf button');
  assert.deepEqual(await page.locator('.oe').allInnerTexts(), ['', '', '', '', '', 'Tell us a little']);           // the message is needed, the phone is not
  await page.fill('.orgf [name=message]', 'A class of 40 before finals'); await page.click('.orgf button');
  await page.waitForFunction(() => /did not send/.test(document.querySelector('.orgmsg').textContent));   // offline here, so it points to the email address
  assert.equal(await page.inputValue('.orgf [name=email]'), 'dean@example.edu');
  let sent; await page.route('**/sr_feedback', r => { sent = r.request().postDataJSON(); return r.fulfill({ status: 201, body: '' }); });
  await page.click('.orgf button'); await page.waitForSelector('.orgf.sent');
  assert.deepEqual(sent.meta.contact, { name: 'Test Dean', phone: '555 010 0100', message: 'A class of 40 before finals' });
  assert.equal(/Dean|555|finals/.test(sent.body), false);                                          // the body goes out in a phone alert, so it holds no contact details
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('statistics: weak topics, repeat mistakes and the night-before review', async () => {
  const { page, ctx, errors } = await open('app/index.html#stats', { width: 390, height: 844 });
  await page.waitForFunction(() => view === 'review');
  await asChief(page);
  assert.match(await page.locator('#foGaps').innerText(), /after about 10 questions/);          // a new account gets a plain empty state
  assert.match(await page.locator('#foMiss').innerText(), /Nothing missed yet/);
  await page.evaluate(() => {
    // finish questions through the app's own save, so the missed steps are recorded the real way
    const mk = (i, topic, bad, src, num) => saveDone({ id: 't' + i, title: 'Case ' + i, src: src || '', num: num || '', reveal: { topic, pearl: 'Rule ' + i + ' <b>x</b>' },
      steps: [{ skill: 'management', q: 'What comes first?', opts: [{ t: 'Right one', v: 'good' }, { t: 'Wrong one', v: 'bad' }] }], st: { first: { 0: bad ? 'bad' : 'good' }, pick1: { 0: bad ? 1 : 0 } } });
    [1, 2, 3, 4].forEach(i => mk(i, i % 2 ? 'Cardiology' : 'Cardiovascular system', i < 4)); [5, 6, 7, 8, 9].forEach(i => mk(i, 'Renal', i < 7)); mk(10, 'Skin', false);
    exams.push({ id: 'e1', title: 'Form', attempts: [{ ts: 5, answers: { 1: 'B', 2: 'A' } }], qs: [1, 2, 3].map(n => ({ n, stem: 'Stem ' + n, ans: 'A', opts: [{ k: 'A', t: 'Alpha' }, { k: 'B', t: 'Beta' }] })) });
    SR.user = { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } };
    window.asks = [];
    window.sample = async (p, o) => { asks.push([p, o.modelTier]); return { text: /^Sort/.test(p) ? '{"i":1,"s":"Skin","r":"Skin rule"}\n{"i":2,"s":"Skin"}' : '{"links":[{"t":"Acting too late","d":"You pick the later step.","fix":"Ask what comes first.","ids":[1,2,2]},{"t":"Made up","d":"One only.","ids":[3,99]}]}' }; };
    renderStage();
  });
  const g = await page.locator('#foGaps').innerText();
  assert.match(g, /Cardiovascular\s+3 of 4 missed[\s\S]*Mostly management[\s\S]*Renal and urinary\s+2 of 5 missed/);   // two names for one system count together
  assert.match(await page.locator('#foMiss').innerText(), /Management\s+5 times[\s\S]*Mostly in Cardiovascular and Renal/);
  assert.equal(await page.evaluate(() => asks.length), 0);                                       // nothing is sent until the button is pressed
  await page.click('[data-fo=links]'); await page.waitForSelector('#foMiss :text("Acting too late")');
  assert.deepEqual(await page.evaluate(() => asks.map(a => a[1])), ['quick', 'quick']);
  assert.match(await page.locator('#foMiss').innerText(), /2 mistakes/);
  assert.equal(await page.locator('#foMiss :text("Made up")').count(), 0);                       // a link needs two real mistakes behind it
  assert.equal(await page.locator('[data-fo=links]').count(), 0);                                // nothing new, so no second spend
  await page.click('[data-fo=night]');
  await page.waitForFunction(() => document.querySelector('.nbr').getAnimations().every(a => a.playState === 'finished'));   // colours are only true once it has faded in
  const n = await page.locator('.nbr').innerText();
  for (const t of ['Watch for', 'Ask what comes first.', 'Steps you keep missing', 'Rules you missed', 'Rule 1 <b>x</b>', 'Skin rule']) assert.ok(n.includes(t), t);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= 390);
  await page.addScriptTag({ content: AXE });
  assert.deepEqual(await page.evaluate(async () => (await axe.run('.nbr', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target + ' ' + n.any[0]?.message).join(', '))), []);
  await page.locator('.nbr .btn').click();
  assert.equal(await page.locator('.nbr').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('long step on a phone: Continue stays on screen, clear of the help bubble and the last choice', async () => {
  const { page, ctx, errors } = await open('app/index.html', { width: 390, height: 700 });
  await page.waitForSelector('#stage');
  await asChief(page);
  await page.evaluate(() => {
    const o = (t, v) => ({ t: t + ' with enough words to run over two or three lines on a small phone', v, fb: 'Because.', lab: 'Note' });
    const c = newCase({ text: 'A 19-year-old man has pain.' });
    c.steps = [{ type: 'triage', title: 'First', q: 'What matters most?', opts: ['Guarding', 'Age', 'Fever', 'Nausea', 'Appetite', 'Duration'].map((t, i) => o(t, i ? 'bad' : 'good')) }, { type: 'final', title: 'Answer', q: 'Next step?', opts: [o('Surgery', 'good')] }];
    c.st.pageOpen = { 0: true }; cases.push(c); cur = cases.length - 1; view = 'coach'; renderAll(); scrollTo(0, 60);
  });
  const see = () => page.evaluate(() => { const f = document.querySelector('.row.foot').getBoundingClientRect(), l = [...document.querySelectorAll('.opt')].pop().getBoundingClientRect(); return { onScreen: f.bottom <= innerHeight + 1, clear: l.bottom <= f.top, stuck: document.body.classList.contains('footstuck') }; });
  await page.waitForFunction(() => document.body.classList.contains('footstuck'));
  assert.equal((await see()).onScreen, true);
  assert.ok(await page.evaluate(() => { const b = document.querySelector('[data-act=pagesend]'); return b.offsetHeight < 48; }));   // "Page" stays on one line
  await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight));
  await page.waitForFunction(() => !document.body.classList.contains('footstuck'));
  assert.deepEqual(await see(), { onScreen: true, clear: true, stuck: false });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('exam builder: removing an exam asks first, and removes only that one', async () => {
  for (const width of [390, 1280]) {
    const { page, ctx, errors } = await open('app/index.html', { width, height: 844 });
    await page.waitForSelector('#stage');
    await page.evaluate(() => {
      ['Form A', 'Form B with a much longer title than fits on a phone', 'Form C'].forEach((title, i) => exams.push({ id: 'e' + i, title, attempts: [], qs: [{ n: 1, stem: 'S', ans: 'A', opts: [{ k: 'A', t: 'x' }] }] }));
      SR.ready = false; saveExams(); go('exam');
    });
    const ids = () => page.evaluate(() => exams.map(e => e.id).sort().join());
    const tops = () => page.evaluate(() => { const y = document.querySelector('.exlist').getBoundingClientRect().top; return [...document.querySelectorAll('.exrow')].map(r => Math.round(r.getBoundingClientRect().top - y)).join(); });
    const before = await tops();
    await page.click('[data-ex=delask][data-id=e1]');
    assert.equal(await ids(), 'e0,e1,e2');                                             // the first click deletes nothing
    assert.equal(await tops(), before);                                               // and moves nothing
    assert.equal(await page.evaluate(() => document.activeElement.dataset.ex), 'delno');
    assert.ok(await page.evaluate(() => { const r = document.querySelector('.exdel'); return r.scrollWidth <= r.clientWidth && r.querySelector('b').scrollWidth <= r.querySelector('span').clientWidth && [...r.querySelectorAll('button')].every(b => b.offsetHeight <= r.offsetHeight); }));
    await page.keyboard.press('Enter');                                               // Keep
    assert.equal(await page.locator('.exdel').count(), 0);
    await page.reload(); await page.waitForFunction(() => exams.length === 3);
    await page.evaluate(() => { SR.ready = false; go('exam'); });
    await page.click('[data-ex=delask][data-id=e1]'); await page.click('.exdel [data-ex=del]');
    assert.equal(await ids(), 'e0,e2');
    await page.waitForTimeout(200); await page.reload(); await page.waitForSelector('#stage'); await page.waitForTimeout(200);
    assert.equal(await ids(), 'e0,e2');
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: reads links, and the slide follows the video both ways', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.waitForFunction(() => view === 'video');
    await asChief(page);
    assert.deepEqual(await page.evaluate(() => ['https://www.youtube.com/watch?v=abcdefghijk&t=5s', 'https://youtu.be/abcdefghijk?si=x', 'youtube.com/shorts/abcdefghijk', 'https://m.youtube.com/watch?app=m&v=abcdefghijk', 'https://evil.com/watch?v=abcdefghijk', 'hello'].map(vdId)),
      ['abcdefghijk', 'abcdefghijk', 'abcdefghijk', 'abcdefghijk', '', '']);
    assert.deepEqual(await page.evaluate(() => ['0:05', '75:10', '1:02:03', 'soon'].map(vdSecs).map(String)), ['5', '4510', '3723', 'NaN']);
    await page.evaluate(() => {
      SR.user = { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } }; window.asks = [];
      window.sample = async (p, o) => { if (!o.video) return { text: 'none' }; asks.push(o); const L = [['0:00', 'Chest pain'], ['1:00', 'STEMI <b>x</b>'], ['2:00', 'After the cath'], ['9:00', 'Past the end']].map(([t, h]) => JSON.stringify({ t, h, b: ['First point', 'Second point'], k: 'The first step decides it' })); o.onText({ text: L[0] + '\n' + L[1].slice(0, 9) }); await new Promise(r => setTimeout(r, 200)); return { text: L.join('\n') }; };
      // stands in for YouTube's player
      window.YT = { Player: function (id, o) { window.yt = this; this.t = 0; this.jumps = []; this.getCurrentTime = () => this.t; this.getDuration = () => 180; this.seekTo = s => { this.t = s; this.jumps.push(s); }; this.getVideoData = () => ({ title: 'Cardio <i>review</i>' }); this.destroy = () => { this.gone = true; }; setTimeout(() => o.events.onReady(), 50); this.host = o.host; } };
    });
    await page.evaluate(() => renderStage());
    // a wrong link is explained beside the field, and nothing is sent
    await page.fill('#vdUrl', 'https://example.com'); await page.click('[data-vd=make]');
    assert.match(await page.locator('#vdErr').innerText(), /not a YouTube/);
    assert.equal(await page.evaluate(() => asks.length), 0);
    await page.fill('#vdUrl', 'https://youtu.be/abcdefghijk'); await page.click('[data-vd=make]');
    await page.waitForFunction(() => /1 \/ 3$/.test(document.querySelector('.vdn').textContent));
    assert.deepEqual(await page.evaluate(() => [asks[0].video, yt.host, vids[0].s.map(s => s.t)]), [{ id: 'abcdefghijk', from: 0, len: 180 }, 'https://www.youtube-nocookie.com', [0, 60, 120]]);   // a time past the end of the video is dropped
    await page.waitForFunction(() => document.getElementById('vdTitle').textContent === 'Cardio <i>review</i>');
    const size = () => page.locator('.vdslide').evaluate(e => [e.offsetWidth, e.offsetHeight]);
    const before = await size();
    await page.evaluate(() => { yt.t = 65; });
    await page.waitForFunction(() => document.querySelector('.vdslide h2').textContent === 'STEMI <b>x</b>');   // the video moves the slide
    await page.click('[data-vd=next]');
    assert.deepEqual(await page.evaluate(() => [yt.jumps, document.querySelector('.vdslide h2').textContent]), [[120], 'After the cath']);   // the slide moves the video
    await page.keyboard.press('ArrowLeft');
    assert.deepEqual(await page.evaluate(() => yt.jumps), [120, 60]);
    assert.deepEqual(await size(), before);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    await page.addScriptTag({ content: AXE });
    assert.deepEqual(await page.evaluate(async () => (await axe.run('.vd', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target).join(', '))), []);
    await page.goBack(); await page.waitForSelector('#stage .exlist');                              // Back goes to the list, and the player is gone
    assert.equal(await page.evaluate(() => yt.gone), true);
    await page.evaluate(() => { SR.user = null; renderStage(); }); assert.match(await page.locator('[data-vd=make]').innerText(), /first slide/);   // a preview without an account, and saved ones still open
    await page.click('[data-vd=open]'); await page.waitForSelector('.vdslide h2');
    await page.click('[data-vd=home]'); await page.click('[data-vd=delask]'); await page.click('[data-vd=del]');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('sr_vids_v1')).length), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: our controls show only under the mouse, the opening has its own slide, and key words are bold', async () => {
  const { page, ctx, errors } = await open('app/index.html#video', { width: 1440, height: 780 });
  await page.waitForFunction(() => view === 'video');
  await page.evaluate(() => {
    // stands in for YouTube's player, with a frame that takes the mouse as the real one does
    window.YT = { Player: function (id, o) {
      const f = document.createElement('iframe'); f.title = 'Player'; document.getElementById(id).replaceWith(f); window.yt = this; let st = 5; this.rate = 1; this.t = 0; this.track = { languageCode: 'en' }; this.vars = o.playerVars;
      const go = n => { st = n; o.events.onStateChange({ data: n }); };
      Object.assign(this, { getIframe: () => f, getPlayerState: () => st, playVideo: () => go(1), pauseVideo: () => go(2), getCurrentTime: () => this.t, getDuration: () => 600, seekTo: s => { this.t = s; }, isMuted: () => !!this.m, mute: () => { this.m = 1; }, unMute: () => { this.m = 0; }, getPlaybackRate: () => this.rate, setPlaybackRate: r => { this.rate = r; }, getOption: () => this.track, setOption: (a, b, c) => { this.track = c; }, getVideoData: () => ({ title: 'Cardio' }), destroy: () => {} });
      setTimeout(() => o.events.onReady(), 1);
    } };
    vids = [{ id: 'abcdefghijk', title: '', ts: 1, tb: 1, bd: 1, pc: 1, s: [7, 60, 120, 180].map((t, i) => vdSlide(JSON.stringify({ t: vdTime(t), h: '**Topic** ' + i, b: ['Give aspirin <i>now</i>', 'Cut ** off (aspirin)', 'Aspirins'], k: 'Watch the **trap**' }))) }]; vids[0].s.forEach(s => { s.m = ['Aspirin', '(a']; });
    VD.id = 'abcdefghijk'; renderStage();
  });
  await page.waitForFunction(() => VD.ready);
  assert.deepEqual(await page.evaluate(() => [vids[0].s.length, vids[0].s[0].t, vids[0].s[0].h, vids[0].s[0].b, yt.vars.controls]), [5, 0, 'Intro', ['Topic 0', 'Topic 1', 'Topic 2'], 0]);
  await page.evaluate(() => vdGo(1));
  assert.deepEqual(await page.evaluate(() => [document.querySelector('.vdslide h2').textContent, document.querySelector('.vdslide li').innerHTML, document.querySelectorAll('.vdslide li')[1].textContent, document.querySelector('.vdk').textContent]), ['Topic 0', '<span>Give <b>aspirin</b> &lt;i&gt;now&lt;/i&gt;</span>', 'Cut  off (aspirin)', 'Watch the trap']);
  const seen = () => page.locator('.vdbar').evaluate(e => getComputedStyle(e).opacity), video = await page.locator('.vdplay').boundingBox();
  await page.mouse.move(video.x + 100, video.y + video.height + 300); assert.equal(await seen(), '0');
  await page.mouse.move(video.x + 100, video.y + 100); assert.equal(await seen(), '1');
  await page.click('[data-vd=play]'); assert.equal(await page.evaluate(() => yt.getPlayerState() + yt.getIframe().style.pointerEvents), '1none');   // playing: the frame never sees the mouse
  await page.mouse.click(video.x + 100, video.y + 100); assert.equal(await page.evaluate(() => yt.getPlayerState() + yt.getIframe().style.pointerEvents), '2');   // a click on the video pauses it
  await page.click('[data-vd=rate]'); await page.click('[data-vd=mute]'); await page.click('[data-vd=cc]');
  assert.deepEqual(await page.evaluate(() => [yt.rate, yt.m, yt.track]), [1.25, 1, {}]);
  await page.locator('#vdSeek').evaluate(e => { e.value = 130; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForFunction(() => document.querySelector('.vdslide h2').textContent === 'Topic 2' && document.getElementById('vdClock').textContent === '2:10 / 10:00');   // the slide follows the scrubber
  await page.addScriptTag({ content: AXE });
  assert.deepEqual(await page.evaluate(async () => (await axe.run('.vd', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target).join(', '))), []);
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + 'page.png' });
  await page.mouse.move(video.x + 100, video.y + video.height + 300); assert.equal(await seen(), '1');   // paused, so they stay
  await page.click('[data-vd=play]');
  await page.mouse.move(video.x + 100, video.y + video.height + 300); assert.equal(await seen(), '0');   // gone at once, also after a click on it
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('video slides: a comparison table fits its slide', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.waitForFunction(() => view === 'video');
    const head = ['Condition', 'Think'], rows = [['Polymyalgia rheumatica', 'Stiffness'], ['Polymyositis', 'Weakness'], ['Fibromyalgia', 'Pain <b>x</b>']];
    const r = await page.evaluate(([head, rows]) => {
      const s = o => ({ t: 256, h: 'Side by side', b: ['x'], k: 'ESR is high in polymyalgia rheumatica only.', c: vdTable(o) });
      const four = ['Disease', 'Mild', 'Long term', 'Flare'], ra = ['Rheumatoid arthritis', 'NSAIDs', 'Methotrexate', 'Steroids'], sle = ['Lupus', 'NSAIDs', 'Hydroxychloroquine', 'Steroids'];
      vids = [{ id: 'abcdefghijk', title: '', ts: 1, tb: 1, bd: 1, s: [s({ head, rows }), s({ head: four, rows: [ra, sle] }), s({ rows }), s({ head: four, rows: [ra, sle, ['Gout', 'NSAIDs', 'Allopurinol', 'Colchicine']] })].map((x, i) => ({ ...x, t: i * 60, h: x.h + ' ' + i })) }]; VD.id = 'abcdefghijk'; renderStage();
      return [vids[0].s[1].c, vids[0].s[2].c[0], vdTable({ head, rows: [['Gout', 'Toe', 'Needles'], ['Pseudogout', 'Knee']] })];
    }, [head, rows]);
    assert.deepEqual(r, [[['Disease', 'Rheumatoid arthritis', 'Lupus'], ['Mild', 'NSAIDs', 'NSAIDs'], ['Long term', 'Methotrexate', 'Hydroxychloroquine'], ['Flare', 'Steroids', 'Steroids']], null, null]);
    assert.deepEqual(await page.evaluate(() => [vdTable({ head: ['D', 'A', 'B', 'C', 'E'], rows: [['x', 1, 2, 3, 4], ['y', 5, 6, 7, 8]] }), vdTable({ rows: [['x', 1, 2, 3, 4], ['y', 5, 6, 7, 8]] })]), [[['D', 'x', 'y'], ['A', '1', '5'], ['B', '2', '6'], ['C', '3', '7'], ['E', '4', '8']], null]);
    assert.deepEqual(await page.locator('.vdslide tr').evaluateAll(t => t.map(x => [...x.cells].map(y => y.textContent))), [head, ...rows]);
    await page.addScriptTag({ content: AXE });
    for (let i = 0; i < 4; i++) {
      await page.evaluate(i => vdGo(i), i);
      assert.ok(await page.locator('.vdslide').evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth), `table ${i} fits at ${viewport.width}`);
      assert.deepEqual(await page.evaluate(async () => (await axe.run('.vdslide', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id)), []);
      if (process.env.SHOT) await page.locator('.vdslide').screenshot({ path: process.env.SHOT + viewport.width + '-' + i + '.png' });
    }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: comparisons turn into tables, saved videos too, and a video with most topics missing is written once more', async () => {
  const { page, ctx, errors } = await open('app/index.html#video');
  await page.waitForFunction(() => view === 'video');
  await asChief(page);
  const r = await page.evaluate(async () => {
    window.YT = { Player: function (id, o) { this.getCurrentTime = () => 0; this.seekTo = () => {}; this.getDuration = () => 600; this.getVideoData = () => ({}); this.destroy = () => {}; setTimeout(() => o.events.onReady(), 1); } };
    SR.user = { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } }; const wait = ms => new Promise(r => setTimeout(r, ms)), log = []; let down = false;
    const L = n => Array.from({ length: n }, (_, i) => JSON.stringify({ t: vdTime(10 + i * 60), h: 'At ' + i, b: ['Gout needles', 'Pseudogout rhomboids'] })).join('\n');
    window.sample = async (p, o) => {
      if (/"pics"|practice questions/.test(p)) return { text: 'none' };
      log.push(o.video ? o.video.from : o.modelTier); await wait(60);
      if (o.video) return { text: L(log.length === 1 ? 2 : 9) };
      if (down) throw { code: 'upstream_error' };
      return { text: '{"n":1,"head":["Condition","Crystals"],"rows":[["Gout","Needles"],["Pseudogout","Rhomboids"]]}\n{"n":2,"head":["A","B"],"rows":[["Gout",""],["Pseudogout","x"]]}\n{"n":99,"rows":[["a","b"],["c","d"]]}\nnone' };
    };
    VD.url = 'https://youtu.be/abcdefghijk'; vdStart(); while (VD.busy) await wait(10); await wait(100);
    const v = vdNow(), one = [v.s.length, v.s.map(s => s.c ? 1 : 0).join(''), v.s[1].b.length];
    // one saved earlier, with the service down the first time it is opened
    vids.push({ id: 'ccccccccccc', title: 'Old', ts: 1, s: JSON.parse('[' + L(3).split('\n').join(',') + ']').map((s, i) => ({ ...s, t: i * 60, k: '' })) }); const old = vids[vids.length - 1], shut = async () => { VD.id = ''; renderStage(); VD.id = 'ccccccccccc'; VD.cur = null; renderStage(); await wait(120); };
    down = true; await shut(); const first = !!old.s[1].c; down = false; await shut(); await shut(); vdGo(1);
    return { log, one, first, saved: JSON.parse(localStorage.getItem('sr_vids_v1')).filter(x => x.id === old.id)[0].s[1].c.length, rows: document.querySelectorAll('.vdslide tr').length };
  });
  assert.deepEqual(r, { log: [0, 1, 'quick', 'quick', 'quick', 'quick', 'quick', 'quick'], one: [10, '0100000000', 2], first: false, saved: 3, rows: 3 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('video slides: a picture shows only where it was agreed, with its credit, and a slide without it stays whole', async () => {
  for (const viewport of [{ width: 1440, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.route(/wikimedia\.org\/wikipedia/, r => /Podagra/.test(r.request().url()) ? r.abort() : r.fulfill({ path: new URL('../assets/anki-logo.png', import.meta.url).pathname }));
    await page.waitForFunction(() => view === 'video');
    const out = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), asks = [];
      window.sample = async p => { if (!/"pics"/.test(p)) return { text: 'none' }; asks.push(p.split('\n').filter(l => /^\{"n":\d+,"h"/.test(l)).map(l => JSON.parse(l))); return { text: '{"n":1,"p":"goutcr"}\n{"n":2,"p":"goutcr"}\n{"n":3,"p":"sah"}\n{"n":2,"p":"gouttoe"}\n{"n":4,"p":"cppd"}\nnone' }; };
      const s = (t, h, b) => ({ t, h, b, k: 'The first step decides it' });
      vids = [{ id: 'abcdefghijk', title: '', ts: 1, tb: 1, bd: 1, s: [s(0, 'Intro', ['Gout']), s(60, 'Gout', ['Needle-shaped crystals', 'Negative birefringence']), s(120, 'Gout Treatment', ['NSAIDs']), s(180, 'Study habits', ['Review a little every day']), { ...s(240, 'Pseudogout versus Septic Joint', ['Rhomboid crystals', 'Fever']), c: [['Condition', 'Fluid'], ['Pseudogout', 'Rhomboid crystals'], ['Septic joint', 'Many white cells']] }] }];
      VD.id = 'abcdefghijk'; renderStage(); await wait(100);
      return { asked: asks.map(a => a.map(x => [x.n, Object.keys(x.pics)])), got: vids[0].s.map(x => x.p || '') };
    });
    assert.deepEqual(out, { asked: [[[1, ['gouttoe', 'goutcr']], [2, ['gouttoe', 'goutcr']], [4, ['cppd', 'chondro', 'septicjoint']]]], got: ['', 'goutcr', 'gouttoe', '', 'cppd'] });   // no picture twice, and none that was not offered
    await page.addScriptTag({ content: AXE });
    for (const [n, pics] of [[1, 1], [4, 1], [3, 0]]) {
      await page.evaluate(n => vdGo(n), n); await page.waitForTimeout(150);
      if (n === 4 && viewport.width < 500){ assert.ok(await page.locator('.vdslide').evaluate(e => e.scrollWidth <= e.clientWidth && (!e.querySelector('figure') || e.querySelector('table').getBoundingClientRect().right <= e.querySelector('figure').getBoundingClientRect().left))); if (process.env.SHOT) await page.locator('.vdslide').screenshot({ path: process.env.SHOT + 'pic-390-4.png' }); continue; }   // a table keeps its room on a phone
      assert.equal(await page.locator('.vdslide figure').count(), pics);
      assert.ok(await page.locator('.vdslide').evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth), `slide ${n} fits at ${viewport.width}`);
      if (pics) assert.ok(await page.locator('.vdslide figure').evaluate(f => { const i = f.querySelector('img').getBoundingClientRect(), c = f.querySelector('figcaption').getBoundingClientRect(), b = f.getBoundingClientRect(); return i.height > 50 && c.bottom <= b.bottom + 1; }), `picture ${n} has room at ${viewport.width}`);
      assert.deepEqual(await page.evaluate(async () => (await axe.run('.vdslide', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id)), []);
      if (process.env.SHOT) await page.locator('.vdslide').screenshot({ path: process.env.SHOT + 'pic-' + viewport.width + '-' + n + '.png' });
    }
    await page.evaluate(() => vdGo(1)); assert.match(await page.locator('.vdslide small').innerText(), /not from this video.*Ed Uthman.*CC BY 2\.0/);
    await page.click('.vdslide figure button'); assert.equal(await page.evaluate(() => zoomEl.hidden), false); await page.keyboard.press('Escape');
    await page.evaluate(() => vdGo(2)); await page.waitForFunction(() => !document.querySelector('.vdslide figure'));   // the picture did not load
    assert.deepEqual(await page.evaluate(() => Object.keys(VDP).filter(k => { const p = VDP[k]; return p.length !== 7 || !/^(CC0|Public domain|CC BY(-SA)? [\d.]+( de)?)$/.test(p[4]) || !p[5]; })), []);   // every one may be used on a paid site, and names its author
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: a slide says which practice question you got wrong, and some slides carry a question written from them', async () => {
  for (const viewport of [{ width: 1440, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.waitForFunction(() => view === 'video');
    const out = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), asks = [], checks = [];
      const off = [VD_QUIZ, await vdQuiz({ s: [{ t: 60, h: 'x', b: ['y'] }] })]; if (off[0] !== false || off[1] !== undefined) throw new Error('Test yourself must be off unless switched on'); VD_QUIZ = true;
      SR.user = { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } };
      hist = [{ id: 'c1', title: 'Hot swollen toe', topic: 'Musculoskeletal', clean: false, ts: 5, src: '' }, { id: 'c2', title: 'Clean one', topic: 'Renal', clean: true, ts: 4, src: '' }];
      pearls = [{ id: 'c1', pearl: 'Needle-shaped negatively birefringent crystals mean gout.' }];
      localStorage.setItem('sr_miss_v1', JSON.stringify([{ id: 'c1', src: '', num: '7', qid: '104233', ts: 5, slips: [{ k: 'discriminate' }] }]));
      window.sample = async p => {
        if (/got the practice questions below wrong/.test(p)){ asks.push(p); return { text: '{"n":1,"m":1}\n{"n":2,"m":1}\n{"n":3,"m":1}\n{"n":0,"m":1}\n{"n":2,"m":9}' }; }
        if (/^Below are pairs/.test(p)){ checks.push(p); return { text: '{"k":1,"ok":true}\n{"k":2,"ok":true}\n{"k":3,"ok":true}\n{"k":9,"ok":true}' }; }
        if (/Write practice questions/.test(p)) return { text: '{"n":1,"q":"A man has a hot first toe. Fluid shows needle-shaped crystals. What is the diagnosis?","o":["Gout","Pseudogout","Septic arthritis","Reactive arthritis"],"a":0,"e":"Needle-shaped negatively birefringent crystals are gout."}\n{"n":2,"q":"Bad","o":["a","a","b","c"],"a":0,"e":"x"}\n{"n":3,"q":"Bad","o":["a","b","c","d"],"a":4,"e":"x"}' };
        return { text: 'none' };
      };
      const s = (t, h, b) => ({ t, h, b, k: 'Needle-shaped and negative means gout' });
      vids = [{ id: 'abcdefghijk', title: '', ts: 1, tb: 1, bd: 1, pc: VDP_V, s: [s(0, 'Intro', ['Gout']), s(60, 'Gout', ['Needle-shaped crystals', 'Negative birefringence']), s(120, 'Gout Treatment', ['NSAIDs first', 'Allopurinol later']), s(180, 'Study habits', ['Review a little every day'])] }];
      VD.id = 'abcdefghijk'; renderStage(); await wait(120);
      const again = asks.length; VD.id = ''; renderStage(); VD.id = 'abcdefghijk'; VD.cur = null; renderStage(); await wait(80);   // opened again with the same mistakes: not asked twice
      return { w: vids[0].s.map(x => x.w ? x.w.t : ''), q: vids[0].s.map(x => x.q ? 1 : 0).join(''), asked: [again, asks.length], listed: /1\. Musculoskeletal, Hot swollen toe, QID 104233\. Rule: Needle/.test(asks[0]) && !/Clean one/.test(asks[0]), saved: !!JSON.parse(localStorage.getItem('sr_vids_v1'))[0].s[1].q, checked: checks.map(c => (c.match(/^Pair \d/gm) || []).length + (/Study habits/.test(c) ? ' with a slide that shares no word' : '')) };
    });
    assert.deepEqual(out, { w: ['', 'QBank QID104233', 'QBank QID104233', ''], q: '0100', asked: [1, 1], listed: true, saved: true, checked: ['2'] });   // at most two slides a question, never the opening, and a broken question is dropped
    await page.addScriptTag({ content: AXE });
    const fits = () => page.locator('.vdslide').evaluate(e => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth), axe = async () => assert.deepEqual(await page.evaluate(async () => (await axe.run('.vdslide, .vdnav', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id)), []);
    await page.evaluate(() => vdGo(1)); await page.waitForTimeout(150);
    assert.equal((await page.locator('.vdw').innerText()).replace(/\s+/g, ' '), 'You got this wrong QBank QID104233'); assert.match(await page.locator('.vdw').getAttribute('title'), /^Needle-shaped negatively/);
    assert.equal(await page.locator('.vdticks .w').count(), 2); assert.ok(await fits(), 'the slide with a note fits at ' + viewport.width); await axe();
    if (process.env.SHOT) await page.locator('.vdslide').screenshot({ path: process.env.SHOT + 'miss-' + viewport.width + '.png' });
    await page.click('[data-vd="quiz"]'); assert.equal(await page.locator('.vdqo button').count(), 4); assert.ok(await fits(), 'the question fits at ' + viewport.width); await axe();
    const wrong = await page.evaluate(() => { const q = vdNow().s[1].q; return (q.a + 1) % 4; });
    await page.locator('.vdqo button').nth(wrong).click();
    assert.match(await page.locator('.vdqe').innerText(), /Not quite\. It is Gout\. Needle-shaped/); assert.equal(await page.locator('.vdqo .ok').innerText(), 'Gout'); assert.equal(await page.locator('.vdqo .no').count(), 1);
    assert.ok(await fits(), 'the answered question fits at ' + viewport.width); await axe();
    if (process.env.SHOT) await page.locator('.vdslide').screenshot({ path: process.env.SHOT + 'quiz-' + viewport.width + '.png' });
    await page.click('[data-vd="qback"]'); assert.equal(await page.locator('.vdslide li').count(), 2);
    await page.click('[data-vd="quiz"]'); await page.evaluate(() => vdGo(2)); assert.equal(await page.locator('.vdq').count(), 0);   // moving on closes it
    assert.equal(await page.locator('[data-vd="quiz"]').count(), 0);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: free and signed out make only a preview, Resident goes up to an hour a video, Chief has no limit, and a refused video asks for nothing', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.waitForFunction(() => view === 'video');
    const r = await page.evaluate(async () => {
      const wait = ms => new Promise(r => setTimeout(r, ms)), out = {}; let asks = 0, peeks = 0, len = 0, broken = false;
      window.YT = { Player: function (id, o) { this.getCurrentTime = () => 0; this.seekTo = () => {}; this.getDuration = () => len; this.getVideoData = () => ({}); this.destroy = () => {}; setTimeout(() => broken ? o.events.onError() : o.events.onReady(), 30); } };
      window.sample = async (p, o) => { if (o.video) o.video.peek ? peeks++ : asks++; return { text: '{"t":"0:00","h":"One","b":["x"]}' }; };
      window.billingLive = () => true;
      const go = async (name, who, n) => { SR.user = who && { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } }; plan.name = who || 'free'; len = n; asks = peeks = 0; VD.peeks = {}; vids = []; VD.id = VD.msg = ''; renderStage(); VD.url = 'https://youtu.be/abcdefghijk'; vdStart(); while (VD.busy) await wait(10); await wait(20); out[name] = [asks > 0, vids.length, VD.msg]; if (peeks) out[name].push('preview'); if (!modalEl.hidden){ out[name].push('plans'); modalEl.hidden = true; modalEl.innerHTML = ''; } };
      await go('out', '', 60); VD.id = ''; renderStage(); out.panel = document.getElementById('stage').innerText;
      await go('free', 'free', 60); await go('hour', 'pro', 3630); await go('chief', 'chief', 11559);
      broken = true; await go('blind', 'pro', 0); broken = false;
      await go('long', 'pro', 11559);
      return out;
    });
    assert.match(r.panel, /Resident and Chief/); delete r.panel;
    assert.deepEqual(r, { out: [false, 0, '', 'preview'], free: [false, 0, '', 'preview'], hour: [true, 1, ''], chief: [true, 1, ''],
      blind: [false, 0, 'The length of this video could not be read, so no slides were made. Try again.'], long: [false, 0, 'This video is 3 h 12 min. Resident goes up to 1 hour. Chief has no length limit.'] });
    assert.match(await page.locator('#vdErr').innerText(), /See Chief/); assert.match(await page.locator('#vdUrl').inputValue(), /abcdefghijk/);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    await page.addScriptTag({ content: AXE });
    assert.deepEqual(await page.evaluate(async () => (await axe.run('#stage', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id)), []);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + viewport.width + '.png' });
    await page.click('#vdErr [data-act=upgrade]'); assert.equal(await page.evaluate(() => modalEl.hidden), false);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('video slides: free and signed out see the first slide, then it goes grey under the offer', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) for (const who of ['', 'free']) {
    const { page, ctx, errors } = await open('app/index.html#video', viewport);
    await page.waitForFunction(() => view === 'video');
    await page.evaluate(who => {
      window.asks = []; VD_READ = 1200; SR.ready = true; SR.user = who && { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } }; window.billingLive = () => true; plan.name = 'free'; planLoaded = true;
      window.YT = { Player: function (id, o) { this.getCurrentTime = () => 0; this.seekTo = () => {}; this.getDuration = () => 1080; this.getVideoData = () => ({ title: 'Rheumatology review' }); this.destroy = () => {}; setTimeout(() => o.events.onReady(), 1); } };
      window.sample = async (p, o) => { asks.push(o.video); if (window.refuse) throw refuse; return { text: JSON.stringify({ t: '0:12', h: 'Gout vs Pseudogout', b: ['Gout: needle-shaped crystals', 'Pseudogout: rhomboid crystals', 'Both cause a hot, swollen joint'], k: 'Aspirate the joint before treating' }) }; };
      renderAll();
    }, who);
    await page.fill('#vdUrl', 'https://youtu.be/abcdefghijk'); await page.click('[data-vd=make]');
    await page.waitForSelector('.vdslide h2'); assert.equal(await page.locator('.vdlock').count(), 0);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + 'peek-first-' + (who || 'out') + viewport.width + '.png' });
    await page.waitForSelector('.vdlock');   // comes up by itself
    await page.waitForTimeout(350);
    assert.match(await page.locator('.vdlock').innerText(), who ? /See plans/ : /Sign up to see the rest[\s\S]*Sign up\s*Sign in/);
    if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT + 'peek-lock-' + (who || 'out') + viewport.width + '.png' });
    const card = await page.locator('.vdlock').boundingBox(), box = await page.locator('.vdslide').boundingBox();
    assert.ok(card.y >= box.y && card.y + card.height <= box.y + box.height && card.x >= box.x, 'the offer fits the slide');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    await page.addScriptTag({ content: AXE });
    assert.deepEqual(await page.evaluate(async () => (await axe.run('#stage', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id)), []);
    await page.click('[data-vd=prev]'); assert.equal(await page.locator('.vdlock').count(), 0); await page.waitForTimeout(1500); assert.equal(await page.locator('.vdlock').count(), 0);   // it can be read again, and the offer does not come back by itself
    await page.click('[data-vd=next]'); assert.equal(await page.locator('.vdlock').count(), 1);
    assert.deepEqual(await page.evaluate(() => [asks.length, asks[0].peek, vids.length, localStorage.getItem('sr_vids_v1')]), [1, 1, 0, null]);
    await page.click('[data-vd=home]'); await page.fill('#vdUrl', 'https://youtu.be/abcdefghijk'); await page.click('[data-vd=make]'); await page.waitForSelector('.vdslide h2'); assert.equal(await page.evaluate(() => asks.length), 1);   // the same video is not asked for twice
    await page.click('[data-vd=home]'); await page.evaluate(() => { window.refuse = { code: 'rate_limited', status: 429, message: 'peek_limit' }; }); await page.fill('#vdUrl', 'https://youtu.be/bbbbbbbbbbb'); await page.click('[data-vd=make]');
    assert.match(await page.locator('#vdErr').innerText(), /today's free previews[\s\S]*See plans/);
    await page.evaluate(() => { window.refuse = null; }); await page.click('[data-vd=make]'); await page.waitForSelector('.vdslide h2');
    if (who) { await page.evaluate(() => { plan.name = 'chief'; window.onPlan(); }); await page.waitForFunction(() => vids.length === 1 && !VD.busy); assert.deepEqual(await page.evaluate(() => [asks.some(a => a && a.from === 0 && !a.peek), !!vids[0].peek]), [true, false]); }   // a plan turns the preview into the whole set
    else { await page.click('[data-vd=next]'); await page.click('.vdlock [data-acct=signup]'); assert.equal(await page.evaluate(() => view + authMode), 'accountup'); }
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});
test('video slides: a cut-off video carries on from its last slide, and a failed one can be retried', async () => {
  const { page, ctx, errors } = await open('app/index.html#video');
  await page.waitForFunction(() => view === 'video');
  await asChief(page);
  const r = await page.evaluate(async () => {
    window.YT = { Player: function () { this.destroy = () => {}; } };
    SR.user = { id: 'u', email: 'a@b.c', user_metadata: { full_name: 'Sam Test' } }; const wait = ms => new Promise(r => setTimeout(r, ms)), froms = [], L = (a, b) => { const o = []; for (let i = a; i <= b; i++) o.push(JSON.stringify({ t: vdTime(i * 60), h: 'At ' + i, b: ['x'] })); return o.join('\n'); };
    window.sample = async (p, o) => {
      if (!o.video) return { text: 'none' };
      froms.push(o.video.from); await wait(5);
      if (froms.length === 1) return { text: L(0, 3) + '\n{"t":"4:0', truncated: true };
      if (froms.length === 2) { o.onText({ text: L(3, 6) + '\n' }); throw { code: 'cut_off' }; }
      if (froms.length === 3) throw { code: 'upstream_error', message: 'upstream' };
      return { text: L(6, 70) };
    };
    const done = async () => { while (VD.busy) await wait(10); };
    VD.url = 'https://youtu.be/abcdefghijk'; vdStart(); await done();
    const first = [document.getElementById('vdMsg').innerText, vdNow().s.length];
    document.querySelector('[data-vd=retry]').click(); await done();
    const end = [vdNow().s.map(s => s.h), document.getElementById('vdMsg').innerText];
    window.sample = async () => { throw { code: 'upstream_error', message: 'video_unavailable' }; };
    vids = []; VD.id = ''; renderStage(); VD.url = 'https://youtu.be/zzzzzzzzzzz'; vdStart(); await done();
    return { froms, first, end, bad: document.getElementById('vdMsg').innerText, kept: vids.length };
  });
  assert.deepEqual(r.froms, [0, 180, 360, 360]);
  assert.match(r.first[0], /stopped early/); assert.deepEqual(r.first.slice(1), [7]);
  assert.deepEqual(r.end, [Array.from({ length: 71 }, (_, i) => 'At ' + i), '']);   // nothing missing, nothing twice
  assert.match(r.bad, /Private and age-restricted/); assert.equal(r.kept, 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});


test('signed in: the story keeps its captions, and its buttons open the app', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 1280, height: 800 });
  const caps = () => page.locator('.st-cap h2').evaluateAll(a => a.map(e => e.textContent)), was = await caps(); assert.equal(was.length, 7);
  await page.evaluate(() => localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', JSON.stringify({ refresh_token: 'x', user: { email: 'student@example.com', user_metadata: { full_name: 'Test Student' } } })));
  await page.reload(); await page.waitForSelector('.signed-in .sitools', { state: 'attached' });
  assert.deepEqual(await caps(), was); assert.deepEqual(errors, []); await ctx.close();
});

test('homepage: a sample Anki card shows its answer about five seconds after it comes into view', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 900, height: 430 });
  const shown = () => page.locator('.ak-pair .ak.shown').count();
  await page.waitForTimeout(5600); assert.equal(await shown(), 0);                                               // still off screen, so still a question
  await page.locator('.ak-pair').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  await page.waitForTimeout(4000); assert.equal(await shown(), 0);
  await page.waitForTimeout(1800); assert.equal(await shown(), 2);
  assert.deepEqual(errors, []); await ctx.close();
});

test('get started: both boxes fit a 13 inch laptop screen with the same small space above them and before the footer', async () => {
  for (const [width, height] of [[1440, 750], [1280, 650]]) {
    const { page, ctx, errors } = await open('support.html', { width, height });
    const r = await page.evaluate(() => { const y = q => document.querySelector(q).getBoundingClientRect(); return { above: y('.n-first .n-h1').top - y('header').bottom, below: y('footer').top - y('.n-setups').bottom, fits: y('.n-setups').bottom <= innerHeight }; });
    assert.ok(r.fits && r.below >= 24 && r.below <= 40 && Math.abs(r.above - r.below) <= 6, JSON.stringify([width, height, r]));
    await page.click('.sendmini summary');
    assert.equal(await page.evaluate(() => Math.round(document.querySelector('footer').getBoundingClientRect().top - document.querySelector('.n-setups').getBoundingClientRect().bottom)), Math.round(r.below));   // opening the form moves nothing
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('the Anki trademark line is only in the legal pages', async () => {
  for (const [p, there] of [['index.html', false], ['pricing.html', false], ['support.html', false], ['missed-questions-to-anki.html', false], ['terms.html', true], ['disclaimers.html', true]]) {
    const { page, ctx } = await open(p);
    assert.equal(/Anki is a trademark/i.test(await page.locator('body').innerText()), there, p); assert.equal(/trademark/i.test(await page.locator('footer').innerText()), false, p);
    await ctx.close();
  }
});

test('tools menu: one button beside the account, names the open tool, and closes every way', async () => {
  for (const viewport of [{ width: 1280, height: 650 }, { width: 390, height: 844 }, { width: 320, height: 640 }]) {
    const { page, ctx, errors } = await open('app/index.html', viewport);
    await page.waitForSelector('.toolbtn');
    assert.equal(await page.locator('.toolmenu').count(), 0);
    await page.click('.toolbtn'); await page.click('.toolmenu [data-go=schedule]');
    assert.equal(await page.evaluate(() => view), 'schedule');
    assert.equal(await page.locator('.toolmenu').count(), 0);
    assert.equal(await page.locator('.toolbtn').innerText(), 'QBank planner');
    assert.ok(await page.locator('#top').evaluate(e => e.offsetHeight) <= 57, `one row at ${viewport.width}`);
    await page.click('.toolbtn');
    assert.equal(await page.locator('.toolmenu [aria-current=page]').innerText(), 'QBank planner');
    await page.keyboard.press('Escape');
    assert.deepEqual(await page.evaluate(() => [document.querySelectorAll('.toolmenu').length, document.activeElement.className]), [0, 'toolbtn']);
    await page.click('.toolbtn'); await page.mouse.click(100, 300);
    assert.equal(await page.locator('.toolmenu').count(), 0);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('tools menu on the site: signed-in students open it from the top bar', async () => {
  for (const viewport of [{ width: 1280, height: 650 }, { width: 320, height: 640 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    await page.evaluate(() => localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', JSON.stringify({ refresh_token: 'x', user: { email: 'student@example.edu' } })));
    await page.reload();
    const menu = page.locator('.toolmenu');
    assert.equal(await menu.isVisible(), false);
    await page.click('.toolbtn'); assert.equal(await menu.isVisible(), true);
    assert.deepEqual((await menu.locator('a').evaluateAll(a => a.map(x => x.getAttribute('href')))).slice(0, 3), ['app/#coach', 'app/#exam', 'app/#plan']);
    const b = await menu.boundingBox(); assert.ok(b.x >= 0 && b.x + b.width <= viewport.width);
    await page.keyboard.press('Escape'); assert.equal(await menu.isVisible(), false);
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width);
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('the laptop story: fits whole, starts unanswered, holds where the scroll stops and runs backwards', async () => {
  for (const viewport of [{ width: 1440, height: 750 }, { width: 1280, height: 650 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    const to = async t => { await page.evaluate(t => scrollTo({ top: document.querySelector('.st').getBoundingClientRect().top + scrollY - 56 + t / 100 * innerHeight, behavior: 'instant' }), t); await page.waitForTimeout(150); };
    const look = () => page.evaluate(() => [...document.querySelectorAll('.st-cap,.s-win,.s-panel,.s-cur,.q-op u,.r-t .y,.gl,.st-rail,.st-lapbox,.s-go,.k-decks,.s-pdf,.u-bar i')].map(e => { const c = getComputedStyle(e); return c.opacity + c.transform; }).join());
    const seen = sel => page.locator(sel).first().evaluate(e => +getComputedStyle(e).opacity);
    await to(12); const b = await page.locator('.st-lap').boundingBox(); assert.ok(b.y >= 56 && b.y + b.height <= viewport.height - 50 && b.x >= 0 && b.x + b.width <= viewport.width, JSON.stringify(b));
    assert.equal(await seen('.q-op u'), 0); assert.equal(await page.locator('.st >> text=Incorrect').count(), 0); assert.equal(await page.locator('.x-top .c b').textContent(), 'Practice exam 1.pdf'); assert.equal(await page.locator('.w-plan em').count(), 1); assert.match(await page.locator('.x-top').textContent(), /1 of 50.*74 min/); assert.doesNotMatch(await page.locator('.p3').textContent(), /appendicitis/i);
    assert.deepEqual(await page.locator('.st .p-st b').allTextContents(), ['Step 1 of 5', 'Step 2 of 5', 'Step 5 of 5']); assert.deepEqual(await page.locator('.st .p-fb b').allTextContents(), ['Not quite', 'Correct', 'Correct']);   // a wrong pick says why, then the right one
    const see = s => page.evaluate(q => +getComputedStyle(document.querySelector(q)).opacity, s); await to(170); assert.deepEqual([await see('.p-no'), await see('.p-an')], [1, 0]); await to(198); assert.deepEqual([await see('.p-no'), await see('.p-an')], [0, 1]);
    assert.deepEqual(await page.locator('.k-side').allTextContents(), ['Edit', 'More']);
    const east = o => new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', ...o }).format(new Date());   // one real Eastern clock, and the plan's Today is that day
    assert.equal(await page.locator('.s-clk').count(), 1); assert.match(await page.locator('.s-clk').textContent(), new RegExp('^' + east({ weekday: 'short' }) + ' \\d{1,2}:\\d\\d [AP]M$')); assert.equal(await page.locator('.w-plan .r-t td>span').first().textContent(), east({ weekday: 'short', month: 'short', day: 'numeric' }));
    await to(643); assert.equal(await seen('.r-t .y'), 0); assert.equal(await page.locator('.r-y .y').count(), 2);
    await to(688); assert.equal(await seen('.r-t .y'), 1); assert.equal(await seen('.gl'), 1);                  // today is ticked, then the practice exam lights up
    const mid = {}; for (const t of [70, 215, 330, 380, 470, 560, 728, 795, 825, 875, 905, 983, 1105, 1150]) { await to(t); mid[t] = await look(); await page.waitForTimeout(400); assert.equal(await look(), mid[t], 'still moving at ' + t); }
    for (const t of [1150, 1105, 983, 905, 875, 825, 795, 728, 560, 470, 380, 330, 215, 70]) { await to(t); assert.equal(await look(), mid[t], 'different on the way back at ' + t); }
    const box = sel => page.locator(sel).first().boundingBox();
    await to(330); assert.equal(await page.locator('.w-anki').evaluate(e => getComputedStyle(e).zIndex), '-1');   // the swipe: the question bank stays in front
    await to(806); { const u = await box('.w-up'), f = await box('.s-pdf'); assert.equal(await seen('.w-up'), 1); assert.ok(u.y + u.height <= f.y, 'the uploader is above the file'); }
    assert.deepEqual(await page.locator('.w-web .b-tabs span:not(.on)').allTextContents(), ['Entrada', 'Rotation schedule', 'Calendar']); assert.equal(await page.locator('.st .v-sl').count(), 1);
    assert.deepEqual(await page.locator('.k-tb div:not(.hd) span').allTextContents(), ['My Senior Resident', 'Shelf deck', 'Step 1 deck', 'Step 2 deck']);
    await to(450); assert.equal(await seen('.k-decks'), 1); await to(480); assert.equal(await seen('.k-decks'), 0); assert.equal(await seen('.k-over'), 1);   // decks, then ours, then the card
    await to(512); assert.equal(await seen('.k-x'), 0); await page.click('.k-show'); assert.equal(await seen('.k1 .a'), 1); assert.equal(await seen('.k-x'), 1); assert.equal(await page.locator('.k-x .k-pic b').textContent(), 'Appendicitis on CT'); assert.ok(await page.locator('.k-pic img').evaluate(i => i.complete && i.naturalWidth > 800));                          // Show Answer also answers a click
    const plays = () => page.evaluate(() => { const v = document.querySelector('.st .v-pl video'); return !!v && !v.paused; });
    await to(772); assert.equal(await plays(), false);                                                          // the lecture clip only runs in its own scene
    if (fs.existsSync(new URL('../assets/shots/lecture-talk.mp4', import.meta.url))){ await to(1052); assert.equal(await page.locator('.st .v-pl video').evaluate(v => v.muted && v.loop && !v.controls), true); }
    await to(1190); assert.equal(await seen('.st-rail'), 0); assert.equal(await plays(), false);                // the last scene: no guide, the laptop in the middle, plans as shapes
    const e = await page.locator('.st-lap').boundingBox(); assert.ok(Math.abs(e.x + e.width / 2 - await page.evaluate(() => document.documentElement.clientWidth) / 2) < 3 && e.y >= 56 && e.y + e.height <= viewport.height, JSON.stringify(e));
    assert.equal((await page.locator('.w-site .e-h, .w-site .e-row').allInnerTexts()).join('').trim(), ''); await page.click('.s-go'); await page.waitForURL(/pricing\.html$/); await page.goBack(); await page.waitForSelector('.st-lap');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width); assert.deepEqual(errors, []); await ctx.close();
  }
});

test('the laptop story on a phone: whole laptop at the start, middle and end, readable in between, holds and runs backwards', async () => {
  for (const viewport of [{ width: 390, height: 664 }, { width: 360, height: 560 }, { width: 430, height: 780 }, { width: 820, height: 1100 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    const to = async t => { await page.evaluate(t => scrollTo({ top: document.querySelector('.st').getBoundingClientRect().top + scrollY - 56 + (t > 23 ? t + 40 : t) / 100 * innerHeight, behavior: 'instant' }), t); await page.waitForTimeout(150); };
    const look = () => page.evaluate(() => [...document.querySelectorAll('.st-cap,.s-win,.s-panel,.s-cur,.r-t .y,.gl,.st-lap,.s-go,.k-decks,.s-pdf,.u-bar i')].map(e => { const c = getComputedStyle(e); return c.opacity + c.transform; }).join());
    const stage = await page.locator('.st-lapbox').evaluate(e => e.clientHeight), inside = async (sel, name) => { const b = await page.locator(sel).first().boundingBox(), top = viewport.height - 80 - stage; assert.ok(b.x >= -1 && b.x + b.width <= viewport.width + 1 && b.y >= top - 1 && b.y + b.height <= viewport.height - 79, name + ' ' + JSON.stringify([viewport, b])); };
    for (const t of [2, 380, 1150]) { await to(t); await inside('.st-lid', 'laptop at ' + t); }                   // the whole laptop
    for (const [t, sel] of [[200, '.p-card'], [500, '.w-anki'], [690, '.w-plan'], [840, '.w-up'], [930, '.w-exam'], [1040, '.w-vid']]) { await to(t); await inside(sel, sel); }
    for (const t of [10, 95, 200, 500, 690, 840, 1040]) {                                                        // the heading sits in the middle, over the laptop, and the button under it
      await to(t); const r = await page.evaluate(() => { const y = e => e.getBoundingClientRect(), c = document.querySelector('.st-cap.at'), g = document.createRange(); g.selectNodeContents(c.querySelector('h2')); const h = y(g), p = y(c.querySelector('p')), b = c.querySelector('.btn'), l = y(document.querySelector('.st-lapbox')); return { off: Math.abs(h.left + h.width / 2 - innerWidth / 2), over: p.bottom <= l.top + 1, wide: h.left >= 0, under: !b || y(b).top >= l.bottom && b.offsetHeight >= 44 }; });
      assert.ok(r.off < 3 && r.over && r.wide && r.under, JSON.stringify([viewport, t, r]));
    }
    const times = [10, 60, 215, 340, 470, 560, 728, 795, 875, 905, 983, 1105], mid = {};
    for (const t of times) { await to(t); mid[t] = await look(); await page.waitForTimeout(250); assert.equal(await look(), mid[t], 'still moving at ' + t); }
    for (const t of times.reverse()) { await to(t); assert.equal(await look(), mid[t], 'different on the way back at ' + t); }
    await to(380); await page.click('.g2'); await page.waitForFunction(() => /QBank planner/.test((document.querySelector('.st-cap.at h2') || {}).textContent)); 
    await to(1170); await page.click('.s-go'); await page.waitForURL(/pricing\.html$/); await page.goBack(); await page.waitForSelector('.st-lap');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth) <= viewport.width); assert.deepEqual(errors, []); await ctx.close();
  }
});

test('the laptop story on a phone: turning it sideways and back keeps the feature on screen and leaves nothing stretched', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 664 });
  for (const [t, name] of [[215, 'Stem Coach'], [690, 'QBank planner'], [1040, 'Video  Slides']]) {
    await page.evaluate(t => scrollTo({ top: document.querySelector('.st').getBoundingClientRect().top + scrollY - 56 + (t + 40) / 100 * innerHeight, behavior: 'instant' }), t); await page.waitForTimeout(150);
    await page.setViewportSize({ width: 844, height: 340 }); await page.waitForTimeout(500);
    const card = await page.evaluate(() => [...document.querySelectorAll('.fx-box h2')].map(h => [h.querySelector('.k').textContent.trim(), h.getBoundingClientRect().top]).find(x => x[1] > 56 && x[1] < innerHeight)); assert.equal(card && card[0], name);
    await page.setViewportSize({ width: 390, height: 664 }); await page.waitForTimeout(500);
    assert.equal(await page.evaluate(() => document.querySelector('.st-cap.at h2 .k').textContent.trim()), name);
    assert.ok(await page.evaluate(() => { const m = new DOMMatrix(getComputedStyle(document.querySelector('.st-lap')).transform); return Math.abs(m.a - m.d) < .001 && document.documentElement.scrollWidth <= innerWidth; }));
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test('the laptop story: each feature shows one description, the short one on a phone, and Stem Coach is for being stuck', async () => {
  for (const [viewport, plan] of [[{ width: 1440, height: 750 }, /^It plans around your practice exams and days off\.$/], [{ width: 390, height: 664 }, /^Planned around your exams and days off\.$/]]) {
    const { page, ctx, errors } = await open('index.html', viewport); await page.waitForSelector('.st-cap', { state: 'attached' });
    const line = id => page.locator('.st-cap[data-id="' + id + '"] p').evaluate(p => { const s = [...p.querySelectorAll('span')].filter(e => getComputedStyle(e).display !== 'none'); return s.map(e => e.textContent).join('|'); });
    assert.match(await line('study-plan'), plan); assert.match(await line('stem-coach'), /^Pick wrong and it tells you why\.$/); assert.deepEqual(errors, []); await ctx.close();
  }
});

test('the laptop story: every spread-out window opens its own feature, by mouse and by keyboard', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 1440, height: 750 });
  const to = async t => { await page.evaluate(t => scrollTo({ top: document.querySelector('.st').getBoundingClientRect().top + scrollY - 56 + t / 100 * innerHeight, behavior: 'instant' }), t); await page.waitForTimeout(150); };
  const cap = () => page.evaluate(() => (document.querySelector('.st-cap.at h2 .k') || document.querySelector('.st-cap.at h2') || {}).textContent.trim());
  const rest = async () => { let y = -1; for (;;) { const n = await page.evaluate(() => scrollY); if (n === y) return; y = n; await page.waitForTimeout(200); } };
  const look = () => page.evaluate(() => [...document.querySelectorAll('.s-win')].map(e => getComputedStyle(e).transform).join());
  await to(380); const spread = await look(), want = ['Stuck on a question?', 'Anki cards', 'QBank planner', 'Exam Builder', 'Video  Slides'];
  for (let k = 0; k < 5; k++) {
    await to(380); assert.equal(await look(), spread);
    if (k % 2) { await page.locator('.g' + k).focus(); await page.keyboard.press('Enter'); } else await page.click('.g' + k);
    await rest(); assert.equal(await cap(), want[k]);
  }
  await to(200); assert.equal(await page.locator('.s-jump').evaluate(e => e.inert), true);
  assert.deepEqual(errors, []); await ctx.close();
});


test('the homepage banner: step 1 of a real question, and picking an answer opens the sample with that answer chosen', async () => {
  for (const viewport of [{ width: 1440, height: 750 }, { width: 1280, height: 650 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    const b = await page.locator('.o-hero .d-open').boundingBox(); assert.ok(b.y + b.height <= viewport.height, 'button below the fold ' + JSON.stringify(b));
    await page.locator('.o-hero [data-pick]').first().click(); await page.waitForSelector('.d-pop[open]');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    assert.match(await page.locator('.d-pop').innerText(), /Not quite/);
    await page.keyboard.press('Escape'); assert.deepEqual(errors, []); await ctx.close();
  }
});

test('homepage sample: the card grows into the popup from the button and from the question, and shrinks back, also when turned round halfway', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('index.html', viewport);
    const now = () => page.evaluate(() => [document.querySelector('.d-pop').open, document.querySelectorAll('.fly').length, document.querySelector('.o-hero .o-card').classList.contains('gone')]);
    for (const s of ['.o-hero .d-open', '.o-hero .o-q']) {
      await page.locator(s).click(); assert.deepEqual(await now(), [true, 1, true]);          // the copy of the card rides on the popup
      await page.waitForFunction(() => !document.querySelector('.fly')); assert.match(await page.locator('.d-sr').innerText(), /Step 1 of 3/);
      await page.keyboard.press('Escape'); await page.waitForSelector('.d-pop', { state: 'hidden' }); assert.deepEqual(await now(), [false, 0, false]);
    }
    await page.locator('.o-hero .o-q').click(); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForSelector('.d-pop', { state: 'hidden' }); assert.deepEqual(await now(), [false, 0, false]);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('homepage sample: a white edge runs round the popup on a computer, and none on a phone', async () => {
  for (const [viewport, edge] of [[{ width: 1280, height: 800 }, '7px'], [{ width: 390, height: 844 }, '0px']]) {
    const { page, ctx, errors } = await open('index.html', viewport); await page.click('[data-track="demo: open"]'); await page.waitForFunction(() => !document.querySelector('.fly'));
    assert.equal(await page.locator('.d-pop[open]').evaluate(e => getComputedStyle(e).borderTopWidth), edge);
    const b = await page.locator('.d-pop[open]').boundingBox(); assert.ok(b.x >= 0 && b.y >= 0 && b.x + b.width <= viewport.width && b.y + b.height <= viewport.height + 1, JSON.stringify(b));
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('first visit: the storage notice sits under the top bar and covers nothing, and OK puts it away', async () => {
  for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
    const { page, ctx, errors } = await open('pricing.html', viewport);
    await page.evaluate(() => localStorage.removeItem('sr_notice')); await page.addInitScript(() => { if (!sessionStorage.once) { sessionStorage.once = 1; localStorage.removeItem('sr_notice'); } }); await page.reload();
    const n = await page.locator('#srNote').boundingBox(), h = await page.locator('.n-pagehead').boundingBox(); assert.ok(n.y >= 55 && n.y + n.height <= h.y + 1, JSON.stringify([n, h]));
    await page.click('#srNote .srn-ok'); assert.equal(await page.locator('#srNote').count(), 0); await page.reload(); assert.equal(await page.locator('#srNote').count(), 0);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('features: the Stem Coach picture plays once, answers no click and keeps its size', async () => {
  for (const viewport of [{ width: 900, height: 430 }, { width: 390, height: 430 }]) {
    const { page, ctx, errors } = await open('index.html', viewport); await page.locator('.n-stage').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
    const size = () => page.locator('.n-stage').evaluate(e => e.offsetHeight), h = await size();
    assert.equal(await page.locator('.n-st').evaluateAll(a => a.filter(e => getComputedStyle(e).pointerEvents !== 'none' || e.querySelector('a,button,input')).length), 0);
    assert.ok(await page.locator('.n-st.a').evaluate(e => e.getAnimations({ subtree: true }).every(a => a.effect.getTiming().iterations === 1)));
    await page.waitForSelector('.n-st.b:not([hidden])', { timeout: 9000 });
    assert.equal(await page.locator('.n-st.a').evaluate(e => e.hidden), true);
    assert.equal(await size(), h); assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('homepage with reduced motion: no laptop story, every feature card at rest', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 1440, height: 750 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.reload(); await page.waitForTimeout(400);
  assert.equal(await page.locator('.st').count(), 0);
  assert.deepEqual(await page.locator('.fx-box').evaluateAll(a => a.map(e => +getComputedStyle(e).opacity)), [1, 1, 1, 1, 1, 1]);
  assert.deepEqual(errors, []); await ctx.close();
});

test('video sample on a phone: the bar and the time move with the slides, and nothing answers a click', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 430 });
  assert.equal(await page.locator('.v-mock').evaluate(e => getComputedStyle(e).pointerEvents), 'none');
  await page.locator('.v-pl').evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }));
  const at = () => page.evaluate(() => [parseFloat(document.querySelector('.v-bar i').style.width) || 0, document.querySelector('.v-time').textContent]);
  await page.waitForTimeout(1500); const a = await at(); await page.waitForTimeout(2500); const b = await at();
  assert.ok(b[0] > a[0] && b[1] !== a[1], JSON.stringify([a, b])); assert.equal(await page.locator('.v-sl.on').count(), 1);
  assert.deepEqual(errors, []); await ctx.close();
});

test('homepage visits: the part a visitor stops on and the button they press are counted, and turning analytics off stops both', async () => {
  for (const [vp, still] of [[{ width: 1280, height: 800 }], [{ width: 390, height: 844 }], [{ width: 1280, height: 800 }, true]]) {
    for (const off of [false, true]) {
      const ctx = await browser.newContext({ viewport: vp, reducedMotion: still ? 'reduce' : 'no-preference', userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/140.0 Safari/537.36' }), rows = [];
      await ctx.route(url => !url.toString().startsWith(srv.url), r => { if (/sr_hits/.test(r.request().url()) && r.request().method() === 'POST') rows.push(...JSON.parse(r.request().postData())); return r.abort(); });
      await ctx.addInitScript(o => { localStorage.setItem('sr_notice', '1'); if (o) localStorage.setItem('sr_noan', '1'); }, off);
      const page = await ctx.newPage(); await page.goto(srv.url + '/', { waitUntil: 'load' }); await page.waitForTimeout(500);
      const go = async sel => { await page.evaluate(s => { const b = document.querySelector(s).getBoundingClientRect(); scrollTo({ top: scrollY + b.top - innerHeight * .3, behavior: 'instant' }); }, sel); await page.waitForTimeout(1300); };
      if (still) await go('#exam-builder');
      else { await page.evaluate(() => { const r = document.querySelector('.st'); scrollTo({ top: r.offsetTop + (r.offsetHeight - innerHeight) * .7, behavior: 'instant' }); }); await page.waitForTimeout(1300); }
      await page.evaluate(() => { document.addEventListener('click', e => e.preventDefault()); document.querySelector(document.documentElement.classList.contains('st-on') ? '.st-cap.at .btn' : '#exam-builder .btn').click(); }); await page.waitForTimeout(300);
      await page.evaluate(() => dispatchEvent(new Event('pagehide'))); await page.waitForTimeout(300); await ctx.close();
      if (off) { assert.deepEqual(rows, []); continue; }
      assert.deepEqual(rows.filter(r => r.ev === 'step').map(r => r.target), ['exam-builder']);
      const c = rows.find(r => r.ev === 'click'); assert.equal(c.meta.s, 'exam-builder'); assert.match(c.meta.t, /: (exam-builder|Exam Builder)$/);
      assert.equal(new Set(rows.map(r => Object.keys(r).sort().join())).size, 1);   // one batch, the same columns in every row
    }
  }
});

test('phones: the app opens the camera first, never looks for desktop Anki, and hands cards to the Anki app through the share sheet', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, hasTouch: true, isMobile: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), page = await ctx.newPage(), errors = [], local = [];
  page.on('pageerror', e => errors.push(e.message)); page.on('request', r => { if (/:8765/.test(r.url())) local.push(r.url()); }); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  await page.goto(srv.url + '/app/'); await page.waitForSelector('.snapbtn'); assert.match(await page.locator('#stage').innerText(), /Take a photo of a question[\s\S]*Choose a screenshot/);
  const card = await page.evaluate(async () => { await ankiCheck(); ANKI.queue = [{ type: 'cloze', fields: { Text: 'a {{c1::b}}', Extra: 'x', Source: '' }, tags: ['SR'] }, { type: 'basic', fields: { Front: 'f', Back: 'b', Source: '' }, tags: ['SR'] }]; return ankiPhoneFile(ANKI.queue).text(); });
  assert.deepEqual(card.trim().split('\n'), ['#separator:tab', '#html:true', '#notetype column:1', '#deck:My Senior Resident', '#tags column:4', 'Cloze\ta {{c1::b}}\tx\tSR', 'Basic\tf\tb\tSR']);
  const share = how => page.evaluate(async how => { navigator.canShare = () => true; navigator.share = () => how === 'cancel' ? Promise.reject(new DOMException('x', 'AbortError')) : Promise.resolve(); stage.insertAdjacentHTML('beforeend', '<button data-anki="share" id="zz"></button>'); document.getElementById('zz').click(); await new Promise(r => setTimeout(r, 50)); return ANKI.queue.length; }, how);
  assert.equal(await share('cancel'), 2); assert.equal(await share('ok'), 0); assert.deepEqual(local, []);
  await page.evaluate(() => openModal(pricingHTML())); assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).overflowY), 'hidden');
  assert.deepEqual(errors, []); await ctx.close();
});

test('homepage on a phone: "What we do for you" is five short rows, and the closing answers open one at a time. A computer keeps both in full', async () => {
  for (const width of [320, 390, 1440]) {
    const { page, ctx, errors } = await open('index.html', { width, height: 750 }), phone = width < 760;
    const rows = await page.locator('.o-get a').evaluateAll(a => a.map(e => [e.offsetHeight, e.innerText.trim()])); assert.equal(rows.length, 5);
    if (phone) rows.forEach(r => assert.ok(r[0] < 80 && r[1].split('\n').filter(Boolean).length === 2, JSON.stringify([width, r]))); else assert.match(rows[0][1], /^Walk you through tough questions/);
    const shown = () => page.locator('.o-close dd').evaluateAll(a => a.filter(e => e.offsetHeight).length); assert.equal(await shown(), phone ? 0 : 4);
    if (phone) { await page.click('.o-close dt button >> nth=0'); await page.click('.o-close dt button >> nth=2'); assert.equal(await shown(), 1); await page.click('.o-close dt button >> nth=2'); assert.equal(await shown(), 0); await page.click('.o-get a[href="#exam-builder"]'); await page.waitForFunction(() => document.querySelector('.st-cap.at')?.dataset.id === 'exam-builder'); }
    assert.deepEqual(errors, []); await ctx.close();
  }
});
for (const [name, vp] of [['phone', { width: 390, height: 844 }], ['computer', { width: 1280, height: 800 }]]) {
  test(`sample question on a ${name}: step 1 is up within a second with no call to the coach, it survives a refresh, and it runs to the end`, async () => {
    const { page, ctx, errors } = await open('app/#try', vp);
    let calls = 0; page.on('request', r => { if (/functions\/v1/.test(r.url())) calls++; });
    const ms = await page.evaluate(() => { const t = performance.now(); document.querySelector('[data-snap=sample]').click(); return document.querySelectorAll('#stage .opt').length === 3 ? performance.now() - t : 1e9; });
    assert.ok(ms < 1000, `step 1 took ${ms} ms`);
    assert.equal(await page.evaluate(() => guestLeft()), 10, 'the sample used up a free question');
    const early = await page.evaluate(() => JSON.stringify(cases[cur].steps.slice(0, 3)) + cases[cur].reveal.pearl);
    assert.ok(!/appendic/i.test(early), 'a reasoning step names the diagnosis');
    await page.waitForTimeout(400); await page.reload(); await page.waitForTimeout(500);
    if (!await page.locator('#stage .opt').count()) await page.evaluate(() => { cur = 0; view = 'coach'; renderAll(); });
    for (let i = 0; i < 5; i++) {
      assert.match(await page.locator('#stage .step').innerText(), new RegExp(`Step ${i + 1} of 5`, 'i'));
      const goods = await page.evaluate(i => cases[0].steps[i].opts.map((o, k) => o.v === 'good' ? k : -1).filter(k => k >= 0), i);
      for (const k of goods) await page.locator(`#stage .opt[data-k="${k}"]`).click();
      if (i < 4) await page.locator('#stage [data-act=next]').first().click();
    }
    assert.match(await page.locator('#stage').innerText(), /Visceral pain that migrates/);
    assert.equal(calls, 0, 'the sample called the coach');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test('on a phone the top bar button is away while the page shows its own main button, then comes in, and both keep one fixed colour that is not the highlight yellow. A computer is unchanged', async () => {
  const top = p => p.evaluate(() => { const c = getComputedStyle(document.querySelector('.top .btn.go')); return [c.visibility, c.backgroundColor]; }), orange = 'rgb(255, 138, 76)', yellow = 'rgb(255, 216, 77)';
  for (const [path, width] of [['index.html', 390], ['index.html', 320], ['missed-questions-to-anki.html', 390], ['refunds.html', 390], ['index.html', 1440]]) {
    const { page, ctx, errors } = await open(path, { width, height: 750 }), phone = width < 760, colour = phone ? orange : yellow;
    const at = async sel => { await page.evaluate(s => scrollTo({ top: s === 'top' ? 0 : s === 'past' ? document.querySelector('.o-hero .btn.go').getBoundingClientRect().bottom + scrollY : document.querySelector(s).getBoundingClientRect().top + scrollY - 100, behavior: 'instant' }), sel); await page.waitForTimeout(450); return top(page); };
    if (path === 'index.html') {
      assert.deepEqual(await page.evaluate(() => { const c = getComputedStyle(document.querySelector('.o-hero .btn.d-open')); return [c.backgroundColor, c.animationName === 'none']; }), [colour, phone]);
      assert.deepEqual(await at('top'), [phone ? 'hidden' : 'visible', colour]);
      for (const s of ['past', '.o-get']) assert.deepEqual(await at(s), ['visible', colour], s);
      assert.deepEqual(await at('.o-close'), [phone ? 'hidden' : 'visible', colour]); assert.deepEqual(await at('top'), [phone ? 'hidden' : 'visible', colour]);
    } else if (path === 'refunds.html') { const own = await page.evaluate(() => [...document.querySelectorAll('main .btn:not(.ghost)')].some(b => { const r = b.getBoundingClientRect(); return r.height && r.bottom > 60 && r.top < innerHeight; })); await page.waitForTimeout(400); assert.deepEqual(await top(page), [own ? 'hidden' : 'visible', colour]); }
    else assert.deepEqual(await at('main .btn.go'), ['hidden', colour]);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test('pricing on a phone: one full-width card per plan, then a short table that says the same, and nothing is cut off', async () => {
  for (const viewport of [{ width: 320, height: 640 }, { width: 390, height: 844 }, { width: 412, height: 915 }, { width: 844, height: 390 }]) {
    const { page, ctx, errors } = await open('pricing.html', viewport), at = JSON.stringify(viewport);
    await page.waitForFunction(() => SR_CONFIG.CURRENCY_KNOWN);
    const box = s => page.locator('.n-plan ' + s).evaluateAll(a => a.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.width), Math.round(r.top), Math.round(r.bottom)]; }));
    const h = await box('h2'), price = await box('.price'), btn = await box('.btn'), ul = await box('ul');
    assert.equal(new Set(h.map(x => x[0])).size, 1, at); assert.ok(h[0][2] < h[1][2] && h[1][2] < h[2][2], at);   // stacked, not in columns
    for (const i of [0, 1, 2]) assert.ok(price[i][3] <= btn[i][2] && btn[i][3] <= ul[i][2], at);   // name, price, button, then what you get
    assert.deepEqual(await page.locator('.n-plan .plus').allInnerTexts(), ['Everything in Free, plus', 'Everything in Resident, plus']);
    const shown = n => page.locator('.n-plan').nth(n).locator('li').evaluateAll(a => a.filter(e => e.getClientRects().length).length); assert.deepEqual([await shown(0), await shown(1), await shown(2)], [2, 6, 4], at);
    assert.deepEqual(await page.locator('.n-cmp thead b').allInnerTexts(), await page.locator('.n-plan .price').allInnerTexts());
    const cfg = await page.evaluate(() => [SR_CONFIG.PRO_DAILY, SR_CONFIG.CHIEF_DAILY].map(String)); assert.deepEqual((await page.locator('.n-cmp tbody tr').first().locator('td').allInnerTexts()), ['3', ...cfg]);
    assert.deepEqual(await page.evaluate(() => [document.documentElement.scrollWidth - innerWidth, ...[...document.querySelectorAll('.n-cmp th, .n-cmp td, .n-plan, .n-plan .btn')].filter(e => e.scrollWidth > e.clientWidth + 1).map(e => e.innerText)]), [0], at);
    await page.evaluate(() => { document.documentElement.style.scrollBehavior = 'auto'; scrollTo(0, document.querySelector('.n-cmp tbody tr:nth-child(4)').getBoundingClientRect().top + scrollY - 150); }); await page.waitForTimeout(100);
    assert.equal(await page.locator('.n-cmp thead th').first().evaluate(e => Math.round(e.getBoundingClientRect().top)), 56, at);   // the plan names stay in view
    assert.doesNotMatch(await page.locator('main').innerText(), /last two|lose points/i);
    assert.deepEqual(errors, []); await ctx.close();
  }
  const { page, ctx } = await open('pricing.html', { width: 768, height: 1024 }); assert.deepEqual([await page.locator('.n-plans').isVisible(), await page.locator('.n-cmp').isVisible(), await page.locator('.plus').first().isVisible()], [true, false, false]); await ctx.close();
});

test('the laptop story on a real phone: the notch and the whole window show, the words are large enough to read, and the extension is sent to a laptop, not added', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), page = await ctx.newPage();
  await page.route(u => !u.toString().startsWith(srv.url), r => r.abort()); await page.goto(srv.url + '/index.html'); await page.waitForSelector('.st-lap');
  for (const [t, sel] of [[50, '.s-page p'], [215, '.p2 h3'], [215, '.p-no .p-fb'], [325, '.b3']]) {
    await page.evaluate(t => scrollTo({ top: document.querySelector('.st').getBoundingClientRect().top + scrollY - 56 + t / 100 * innerHeight, behavior: 'instant' }), t); await page.waitForTimeout(150);
    const r = await page.evaluate(sel => { const e = document.querySelector(sel), b = e.getBoundingClientRect(); return { px: parseFloat(getComputedStyle(e).fontSize) * b.width / e.offsetWidth, in: b.left >= 0 && b.right <= innerWidth + 1, notch: (() => { const n = document.querySelector('.s-notch').getBoundingClientRect(), w = document.querySelector('.w-web').getBoundingClientRect(), box = document.querySelector('.st-lapbox').getBoundingClientRect(); return Math.abs(n.left + n.width / 2 - innerWidth / 2) < 3 && n.top >= box.top && w.left > 0 && w.right < innerWidth && w.bottom <= box.bottom; })() }; }, sel); assert.ok(r.px >= 11 && r.in && r.notch, JSON.stringify([t, sel, r]));
  }
  const b = page.locator('.st-cap[data-id="chrome-extension"] .btn'); assert.equal(await b.textContent(), 'Send it to my laptop'); assert.match(await b.getAttribute('href'), /support\.html#send$/); await ctx.close();
});

test('the quote form on a phone: slides up with no field picked, so no keyboard jumps in, and slides back down', async () => {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 664 }, isMobile: true, hasTouch: true }), page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.route(u => !u.toString().startsWith(srv.url), r => r.abort()); await page.goto(srv.url + '/pricing.html');
  for (let n = 0; n < 2; n++) {
    await page.locator('.org-open').scrollIntoViewIfNeeded(); await page.locator('.org-open').evaluate(b => b.click());
    const tops = await page.evaluate(async () => { const d = document.querySelector('.org-pop'), a = []; for (const t = performance.now(); performance.now() - t < 500;) { await new Promise(r => requestAnimationFrame(r)); const r = d.getBoundingClientRect(); a.push([r.top, r.height]); } return a; });
    assert.ok(tops.every((t, i) => !i || t[0] <= tops[i - 1][0] + .5 && Math.abs(t[1] - tops[0][1]) < .5), 'one smooth move, no change of size'); assert.equal(await page.evaluate(() => document.activeElement.matches('input,textarea')), false);
    await page.locator('.org-pop .d-close').evaluate(b => b.click()); assert.equal(await page.evaluate(() => document.querySelector('.org-pop').open), true); await page.waitForFunction(() => !document.querySelector('.org-pop').open && !document.documentElement.classList.contains('d-lock'));
  }
  assert.deepEqual(errors, []); await ctx.close();
});

test('Get started on a phone: every step is one line, on one left edge, and one email box sends both links', async () => {
  for (const width of [320, 390]) {
    const ctx = await browser.newContext({ viewport: { width, height: 664 }, isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), page = await ctx.newPage();
    await page.route(u => !u.toString().startsWith(srv.url), r => r.abort()); await page.goto(srv.url + '/support.html');
    const li = await page.locator('.n-ol li:visible').evaluateAll(a => a.map(e => { const r = document.createRange(); r.selectNodeContents(e.firstElementChild); const b = r.getBoundingClientRect(); return [e.innerText.trim(), Math.round(b.left), b.height]; }));
    assert.equal(li.length, 8); assert.deepEqual(await page.locator('.n-setup h2:visible').evaluateAll(a => a.map(e => e.innerText)), ['Chrome extension', 'Connect Anki']); assert.ok(li.every(x => x[2] < 32), JSON.stringify([width, li])); assert.equal(new Set(await page.locator('.n-setup h2:visible, .n-ol li:visible').evaluateAll(a => a.map(e => Math.round(e.getBoundingClientRect().left)))).size, 1);
    assert.equal(await page.locator('.sendpc:visible').count(), 1); assert.equal(await page.locator('.g-send button').innerText(), 'Email me the links'); assert.ok(await page.evaluate(() => document.querySelector('.g-send').getBoundingClientRect().bottom <= document.querySelector('.n-setups').getBoundingClientRect().top + 1));
    let sent; await page.route('**/rpc/sr_send_link', r => { sent = r.request().postDataJSON(); r.fulfill({ json: 'sent', headers: { 'access-control-allow-origin': '*' } }); });
    await page.goto(srv.url + '/support.html#send'); await page.waitForFunction(() => { const r = document.querySelector('.g-send').getBoundingClientRect(); return r.top > 50 && r.top < 200; }); await page.waitForFunction(() => getComputedStyle(document.querySelector('header .btn.go')).visibility === 'hidden');   // the homepage button lands here, and the panel's button is the only main one
    await page.fill('.g-send input', 'a@example.com'); await page.click('.g-send button'); await page.waitForSelector('.g-send .sendmsg.ok'); assert.deepEqual(sent, { to_email: 'a@example.com' }); assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width); await ctx.close();
  }
});

test('the emailed links: the database sends exactly emails/send-link.html, with both links and the steps', () => {
  const html = fs.readFileSync(new URL('../emails/send-link.html', import.meta.url), 'utf8').trim(), sql = fs.readFileSync(new URL('../supabase/mail.sql', import.meta.url), 'utf8');
  assert.ok(sql.slice(sql.indexOf('function public.sr_send_link')).includes(html));
  for (const x of ['chromewebstore.google.com/detail/ekfkdeefejkgipmbbgkgnlnmopiibbpp', 'ankiweb.net/shared/info/2055492159', 'apps.ankiweb.net', 'assets/puzzle.png', 'Get Add-ons', 'myseniorresident.com/app/']) assert.ok(html.includes(x), x);
});
