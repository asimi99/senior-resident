// The timed exam screen in a real browser: made-up questions, nothing sent to the live servers.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const AXE = fs.readFileSync(new URL('../node_modules/axe-core/axe.min.js', import.meta.url), 'utf8');
let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });

async function sit(mode, viewport = { width: 1440, height: 780 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route(url => !url.toString().startsWith(srv.url), r => r.abort());
  const page = await ctx.newPage(), errors = [];
  page.setDefaultTimeout(6000);
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(srv.url + '/app/#exam', { waitUntil: 'load' });
  await page.waitForTimeout(500);
  await page.evaluate(mode => {
    const opts = ['One', 'Two', 'Three', 'Four', 'Five'].map((t, i) => ({ k: 'ABCDE'[i], t }));
    exams = [{ id: 'x', title: 'Practice exam', ts: Date.now(), key: 'pdf', attempts: [], qs: Array.from({ length: 20 }, (_, i) => ({ n: i + 1, stem: 'A 58-year-old man has 3 months of fatigue and muscle cramps. Laboratory studies show:\nSerum\nSodium | 136 mEq/L\nPotassium | 2.9 mEq/L\nWhich is most likely in question ' + (i + 1) + '?', opts, ans: 'B', why: 'Because.' })) }];
    EX.id = 'x'; EX.mode = mode; view = 'exam'; exStart();
    EX.run.answers = { 2: 'A', 3: 'B' }; EX.run.flags = { 3: true, 7: true }; renderStage();
  }, mode);
  return { page, ctx, errors, at: async () => +/Item:? (\d+)/.exec(await page.textContent('.nb-head'))[1], calc: async keys => { await page.click('[data-txk="C"]'); for (const k of keys) await page.click(`[data-txk="${k}"]`); return page.textContent('#txOut'); } };
}

test('timed: no side list, exam-day clock, answers, mark, cross out and keys work', async () => {
  const { page, ctx, errors, at } = await sit('timed');
  assert.equal(await page.locator('.nb-nav').count(), 0);
  assert.match(await page.textContent('#exTimer'), /^\d+ min \d+ sec$/);
  await page.waitForTimeout(2500);
  assert.match(await page.textContent('#exTimer'), /^29 min \d+ sec$/);
  await page.click('.nb-opts li[data-k=B] .T'); assert.ok(await page.isChecked('.nb-opts li[data-k=B] input'));
  await page.click('.tx-head [data-ex=flag]'); assert.ok(await page.isChecked('.tx-head [data-ex=flag]'));
  await page.click('.nb-opts li[data-k=C] .x'); assert.equal(await page.locator('.nb-opts li.strike').count(), 1);
  assert.ok(await page.isDisabled('[data-ex=prev]'));
  await page.evaluate(() => document.activeElement.blur());
  await page.keyboard.press('ArrowRight'); assert.equal(await at(), 2);
  await page.keyboard.press('d'); assert.equal(await page.evaluate(() => EX.run.answers[2]), 'D');
  await page.keyboard.press('ArrowLeft'); assert.equal(await at(), 1);
  assert.ok(await page.isChecked('.nb-opts li[data-k=B] input'));
  await page.evaluate(() => { const t = document.querySelector('.nb-stem').firstChild, g = document.createRange(); g.setStart(t, 2); g.setEnd(t, 13); getSelection().removeAllRanges(); getSelection().addRange(g); document.dispatchEvent(new MouseEvent('mouseup', { bubbles: true })); });
  assert.equal(await page.textContent('.nb-stem mark'), '58-year-old');
  assert.deepEqual(errors, []); await ctx.close();
});

test('timed: calculator', async () => {
  const { page, ctx, calc } = await sit('timed');
  await page.click('.tx-foot [data-ex=calc]');
  assert.equal(await calc(['2', '+', '5', '*', '2', '=']), '14');
  assert.equal(await calc(['.', '1', '+', '.', '2', '=']), '0.3');
  assert.equal(await calc(['5', '+', '*', '3', '=']), '15');
  assert.equal(await calc(['9', '-', '4', 'CE', '3', '=']), '6');
  assert.equal(await calc(['9', '-', '4', 'CE', '=']), '9');
  assert.equal(await calc(['1', '6', '+', '9', 'sqrt', '=']), '19');
  assert.equal(await calc(['1', '2', 'back', 'neg']), '-1');
  assert.equal(await calc(['5', '/', '0', '=']), 'Error');
  assert.equal(await calc(['7', '*', '6', '=']), '42');
  await page.click('[data-txk="C"]');
  for (const k of ['1', '2', '/', '4', 'Enter']) await page.keyboard.press(k);
  assert.equal(await page.textContent('#txOut'), '3');
  await page.click('[data-ex=next]'); assert.equal(await page.textContent('#txOut'), '3');
  await page.click('[aria-label="Close calculator"]'); assert.equal(await page.locator('.tx-calc').count(), 0);
  await ctx.close();
});

test('timed: lab values take half the screen, review screen jumps and filters, end asks first', async () => {
  const { page, ctx, errors, at } = await sit('timed');
  await page.click('.tx-foot [data-ex=labs]');
  assert.ok(Math.abs(await page.$eval('.nb-labs', e => e.getBoundingClientRect().width) - 720) < 20);
  await page.click('.tx-labh button'); assert.equal(await page.locator('.nb-labs').count(), 0);
  await page.click('[data-ex=txreview]');
  assert.equal(await page.locator('.tx-cols td.x').count(), 18); assert.equal(await page.locator('.tx-cols td.m').count(), 2);
  await page.keyboard.press('a'); assert.equal(await page.evaluate(() => Object.keys(EX.run.answers).length), 2);   // the hidden question can't be answered from here
  await page.click('[data-ex=txmk]'); assert.equal(await at(), 3);
  await page.click('[data-ex=next]'); assert.equal(await at(), 7);
  await page.click('[data-ex=prev]'); assert.equal(await at(), 3);
  await page.click('[data-ex=next]'); await page.click('[data-ex=next]'); assert.ok(await page.isVisible('.tx-rv'));
  await page.click('[data-ex=txinc]'); assert.equal(await at(), 1);
  await page.click('[data-ex=next]'); assert.equal(await at(), 4);
  await page.click('[data-ex=txreview]'); await page.fill('#txGo', '20'); await page.press('#txGo', 'Enter'); assert.equal(await at(), 20);
  await page.click('[data-ex=next]'); assert.ok(await page.isVisible('.tx-rv'));
  await page.click('.tx-cols button[data-i="11"]'); assert.equal(await at(), 12);
  await page.click('[data-ex=txreview]'); await page.click('[data-ex=endask]'); await page.click('[data-nbm=close]'); assert.ok(await page.isVisible('.tx-rv'));
  await page.click('[data-ex=pause]'); await page.click('[data-ex=resume]'); assert.equal(await page.locator('.tx-rv').count(), 0); assert.equal(await at(), 12);
  await page.click('[data-ex=txreview]'); await page.click('[data-ex=endask]'); await page.click('[data-nbm=end]');
  assert.match(await page.textContent('.exres'), /1 of 20 correct/);
  await page.click('[data-ex=rev]'); assert.equal(await page.locator('.nb-nav button').count(), 20);
  assert.deepEqual(errors, []); await ctx.close();
});

test('timed: running out of time still stops the exam and can add minutes', async () => {
  const { page, ctx } = await sit('timed');
  await page.evaluate(() => { EX.run.start -= EX.run.limit * 1000 - 500; });
  await page.waitForSelector('[data-exm=more]'); assert.equal(await page.textContent('#exTimer'), '0 min 0 sec');
  await page.click('[data-exm=more]'); await page.waitForTimeout(1200); assert.match(await page.textContent('#exTimer'), /^4 min/);
  await ctx.close();
});

test('tutor keeps its own screen, and the gear switches between the two', async () => {
  const { page, ctx, errors } = await sit('tutor');
  assert.equal(await page.locator('.nb-nav button').count(), 20); assert.equal(await page.locator('.nbx.tx').count(), 0);
  await page.click('.nb-opts li[data-k=B] .T'); await page.click('[data-ex=check]'); assert.ok(await page.isVisible('.nb-rp .nb-verdict.ok'));
  await page.click('[data-ex=gear]'); await page.click('[data-ex=tmode][data-m=timed]'); assert.equal(await page.locator('.nbx.tx').count(), 1);
  await page.click('[data-ex=gear]'); await page.click('[data-ex=tmode][data-m=tutor]'); assert.equal(await page.locator('.nb-nav button').count(), 20);
  assert.deepEqual(errors, []); await ctx.close();
});

test('timed: fits a phone and a laptop, no accessibility violations', async () => {
  for (const vp of [{ width: 390, height: 844 }, { width: 1280, height: 650 }]) {
    const { page, ctx } = await sit('timed', vp);
    await page.addScriptTag({ content: AXE });
    for (const step of ['question', 'labs', 'calc', 'txhelp', 'txreview']) {
      if (step !== 'question') await page.click(`.tx-foot [data-ex=${step}]`);
      if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${vp.width}-${step}.png` });
      const out = await page.evaluate(() => [...document.querySelectorAll('.tx-foot button, .tx-foot input')].filter(b => { const r = b.getBoundingClientRect(); return r.left < 0 || r.right > innerWidth || r.bottom > innerHeight; }).length);
      assert.equal(out, 0, `${step} at ${vp.width}px has buttons off the screen`);
      const bad = await page.evaluate(async () => (await axe.run('.nbx', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map(v => v.id + ': ' + v.nodes.map(n => n.target.join(' ')).join(', ')));
      assert.deepEqual(bad, [], `${step} at ${vp.width}px`);
      if (step === 'txhelp' || step === 'labs' || step === 'calc') await page.click(`.tx-foot [data-ex=${step}]`);
    }
    await ctx.close();
  }
});

test('time in tutor never eats the timed clock, and minutes added late count from now', async () => {
  const { page, ctx, errors } = await sit('tutor');
  const left = () => page.evaluate(() => Math.round(EX.run.limit - (Date.now() - EX.run.start) / 1000));
  await page.evaluate(() => { EX.run.start -= 3600e3; });
  await page.click('[data-ex=gear]'); await page.click('[data-ex=tmode][data-m=timed]');
  assert.ok(await left() > 20 * 90 - 10); assert.equal(await page.locator('[data-exm=more]').count(), 0);
  await page.evaluate(() => { EX.run.start -= 3 * 3600e3; });
  await page.click('[data-exm=more]'); assert.ok(await left() > 280 && await left() <= 300);
  assert.deepEqual(errors, []); await ctx.close();
});

test('six sittings: the first one is kept', async () => {
  const { page, ctx } = await sit('tutor');
  assert.deepEqual(await page.evaluate(() => exKeep([7, 6, 5, 4, 3, 2, 1])), [7, 6, 5, 4, 1]); await ctx.close();
});

test('on a small phone the lab list and its close button stay on the screen, and the timed buttons keep to one row', async () => {
  for (const width of [320, 390]) {
    const t = await sit('tutor', { width, height: 568 }); await t.page.evaluate(() => { EX.labs = true; renderStage(); });
    const x = await t.page.locator('.nb-labx').boundingBox(); assert.ok(x.x + x.width <= width, `close button ends at ${x.x + x.width} of ${width}`);
    await t.page.click('.nb-labx'); assert.equal(await t.page.locator('.nb-labs').count(), 0); assert.deepEqual(t.errors, []); await t.ctx.close();
    const s = await sit('timed', { width, height: 568 });
    const tops = await s.page.locator('.tx-foot .tx-b').evaluateAll(a => a.filter(e => e.getClientRects().length).map(e => Math.round(e.getBoundingClientRect().top))); assert.equal(new Set(tops).size, 1, String(tops));
    await s.page.click('.tx-foot [data-ex=calc]'); await s.page.click('.tx-foot [data-ex=labs]'); assert.equal(await s.page.locator('.nb-labs').count(), 1); await s.ctx.close();
  }
});
