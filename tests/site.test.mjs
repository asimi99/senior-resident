// Integration, end-to-end and performance checks: real pages in a real browser, nothing sent to the live servers.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const PAGES = ['index.html', 'how.html', 'pricing.html', 'support.html', 'privacy.html', 'terms.html', 'disclaimers.html', 'exam-feedback.html', 'survey.html', 'questions.html', '404.html'];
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
    await page.addScriptTag({ content: AXE });
    const res = await page.evaluate(async () => (await axe.run({ exclude: [['.n-stage']] }, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')));
    assert.deepEqual(res, []);
    await ctx.close();
  });
}

for (const h of ['#try', '#exam', '#signup']) {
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
  for (const p of ['index.html', 'how.html', 'pricing.html', 'support.html']) {
    const h = fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
    assert.match(h, /assets\/site\.css\?v=\d+/, p);
    assert.doesNotMatch(h, /app\/app\.css/, p);
  }
});

test('end to end: the homepage buttons lead to the coach and the Exam Builder', async () => {
  const { page, ctx } = await open('index.html');
  const hrefs = await page.$$eval('.n-cta a', as => as.map(a => a.getAttribute('href')));
  assert.deepEqual(hrefs, ['app/#try', 'app/#exam']);
  await page.click('.n-cta a[href="app/#try"]');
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
    await page.click('.d-page');
    for (let i = 0; i < 2; i++) {
      await page.waitForSelector('.d-opt');
      assert.ok(await page.locator(next).isDisabled());          // nothing picked yet
      await page.click('.d-opt >> nth=0');                       // a wrong pick turns red with a nudge, it is not crossed out
      assert.match(await page.locator('.d-fb').innerText(), /Not quite/);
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
    assert.ok(await page.locator('.d-anki').isDisabled());       // no card before the question is solved
    await page.click('.d-opt >> nth=1');                         // the choice the stem supports stays in play
    assert.match(await page.locator('.d-fb').innerText(), /Keep in play/);
    for (const k of [0, 2, 3, 4]) await page.click(`.d-opt >> nth=${k}`);
    assert.match(await page.locator('.d-stood').innerText(), /left standing/);
    await page.click('.d-chip >> nth=0');
    await page.waitForSelector('.d-bub.ai:not(.live)');
    await page.click('.d-anki');
    await page.click('.d-add');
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

test('homepage: Anki windows show the answer on click, and the answer panel is gone', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 844 });
  assert.equal(await page.locator('text=It will not tell you').count(), 0);
  assert.match(await page.locator('.d-try').innerText(), /Try it now/);
  const w = page.locator('.ak').first();
  assert.ok(await w.locator('.cz .h').first().isVisible());
  const h0 = await w.evaluate(e => e.getBoundingClientRect().height);
  await w.locator('.ak-show').click();
  assert.equal(await w.evaluate(e => e.getBoundingClientRect().height), h0);   // the window keeps its size when the answer shows
  assert.ok(await w.locator('.cz .a').first().isVisible());
  assert.ok(await w.locator('.ak-extra').isVisible());
  await w.locator('.ak-ease button >> nth=2').click();                         // rating the card puts the question back
  assert.ok(await w.locator('.ak-show').isVisible());
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('how it works: clicking a step jumps the moving picture to it', async () => {
  const { page, ctx, errors } = await open('how.html', { width: 1280, height: 800 });
  await page.click('.n-steps button >> nth=2');
  await page.waitForTimeout(700);
  assert.ok(+(await page.evaluate(() => getComputedStyle(document.querySelector('.n-st.c')).opacity)) > 0.9);
  assert.ok(+(await page.evaluate(() => getComputedStyle(document.querySelector('.n-st.a')).opacity)) < 0.1);
  await page.click('.n-steps button >> nth=0');
  await page.waitForTimeout(700);
  assert.ok(+(await page.evaluate(() => getComputedStyle(document.querySelector('.n-st.a')).opacity)) > 0.9);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('homepage attending: a message about self-harm gets the helpline, not coaching', async () => {
  const { page, ctx, errors } = await open('index.html', { width: 390, height: 844 });
  await page.click('.d-page'); await page.waitForSelector('.d-att'); await page.click('.d-att');
  await page.fill('.d-ask input', 'honestly i want to die'); await page.click('.d-ask button');
  assert.match(await page.locator('.d-bub.ai').last().innerText(), /9-8-8/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('pricing: no beta wording, and an organization can ask for a quote', async () => {
  const { page, ctx, errors } = await open('pricing.html', { width: 390, height: 844 });
  assert.equal(/\bbeta\b/i.test(await page.locator('main').innerText()), false);
  assert.match(await page.locator('.n-plans').innerText(), /\$20[\s\S]*\$30/);
  await page.click('.orgf button');
  assert.match(await page.locator('.orgmsg').innerText(), /name of your school/);
  await page.fill('.orgf [name=org]', 'Test College'); await page.fill('.orgf [name=seats]', '40'); await page.fill('.orgf [name=email]', 'dean@example,edu');
  await page.click('.orgf button');
  await page.waitForFunction(() => document.querySelector('.orgmsg').textContent.length > 0);   // offline here, so it points to the email address
  assert.equal(await page.inputValue('.orgf [name=email]'), 'dean@example.edu');
  assert.deepEqual(errors, []);
  await ctx.close();
});
