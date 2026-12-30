// Prices by country: Canadian dollars in Canada, US dollars everywhere else, with the matching checkout. The country answer is a stand-in, nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });

// loc: what the country check answers, null when it cannot be reached
async function visit(path, { loc = null, wait = 0, tz = 'America/New_York', lang = 'en-US', vp = { width: 1280, height: 800 } } = {}) {
  const ctx = await browser.newContext({ viewport: vp, timezoneId: tz, locale: lang }), asked = [];
  await ctx.route(url => !url.toString().startsWith(srv.url), async r => {
    if (!r.request().url().endsWith('/cdn-cgi/trace')) return r.abort();
    asked.push(1); if (wait) await new Promise(f => setTimeout(f, wait));
    return loc ? r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'text/plain', body: 'ip=0.0.0.0\nloc=' + loc + '\ntls=x\n' }) : r.abort();
  });
  await ctx.addInitScript(() => { localStorage.setItem('sr_notice', '1'); localStorage.setItem('sr_noan', '1'); });
  const page = await ctx.newPage(); await page.goto(srv.url + '/' + path);
  const known = () => page.waitForFunction(() => window.SR_CONFIG.CURRENCY_KNOWN);
  return { page, ctx, asked, known };
}
const after$ = page => page.locator('.n-plan .after').allInnerTexts();

test('Pricing: CAD in Canada, USD in the US, the Caribbean and everywhere else', async () => {
  for (const [loc, cur] of [['CA', 'CAD'], ['US', 'USD'], ['JM', 'USD'], ['BB', 'USD'], ['TT', 'USD'], ['GB', 'USD']]) {
    const v = await visit('pricing.html', { loc }); await v.known();
    assert.deepEqual((await after$(v.page)).slice(1), [cur + ' a month', cur + ' a month'], loc);
    assert.match(await v.page.locator('.n-plans').innerText(), /\$20[\s\S]*\$30/);
    await v.page.reload(); await v.known(); assert.equal(v.asked.length, 1, 'asked once a day');
    assert.match((await after$(v.page))[1], new RegExp(cur)); await v.ctx.close();
  }
});
test('Pricing: when the country cannot be read, Canadian computers and unclear ones stay in CAD', async () => {
  for (const [tz, lang, cur] of [['America/Toronto', 'en-US', 'CAD'], ['America/Winnipeg', 'en-US', 'CAD'], ['America/New_York', 'en-CA', 'CAD'], ['UTC', 'en-US', 'CAD'], ['America/New_York', 'en-US', 'USD'], ['America/Jamaica', 'en-GB', 'USD']]) {
    const v = await visit('pricing.html', { tz, lang }); await v.known();
    assert.equal(await v.page.evaluate(() => SR_CONFIG.CURRENCY), cur, tz + ' ' + lang);
    assert.equal(await v.page.evaluate(() => localStorage.getItem('sr_country')), null, 'a guess is not kept'); await v.ctx.close();
  }
});
test('Pricing: the currency stays blank until the country is known, so it never changes in front of anyone', async () => {
  const v = await visit('pricing.html', { loc: 'US', wait: 1200 });
  assert.equal(await v.page.locator('[data-cur]').first().evaluate(e => getComputedStyle(e).visibility), 'hidden');
  await v.known(); assert.equal(await v.page.locator('[data-cur]').first().evaluate(e => getComputedStyle(e).visibility + e.textContent), 'visibleUSD'); await v.ctx.close();
});
test('App: the plan popup and the checkout link match the country', async () => {
  for (const [loc, cur, res, chief] of [['CA', 'CAD', 'q03', 'q02'], ['US', 'USD', 'q04', 'q05']]) for (const [want, link] of [['', res], ['chief', chief]]) {
    const v = await visit('app/#try', { loc, vp: { width: 390, height: 844 } }); await v.known();
    const got = await v.page.evaluate(async want => {
      SR.user = { id: 'u1', email: 'a@b.c' }; openModal(pricingHTML(want)); const text = modalEl.innerText;
      let url = ''; window.open = u => { url = u; }; await buy(want === 'chief' ? 'chief' : 'month'); return { text, url };
    }, want);
    assert.match(got.text, new RegExp('Prices in ' + cur)); assert.match(got.text, new RegExp('charged \\$20 ' + cur + ' for Resident or \\$30 for Chief'));
    assert.match(got.url, new RegExp('b3' + link + '\\?client_reference_id=u1')); await v.ctx.close();
  }
});
test('App: a popup already open switches when the country arrives, and help answers in the same currency', async () => {
  const v = await visit('app/#try', { loc: 'US', wait: 1500 });
  await v.page.evaluate(() => openModal(pricingHTML('chief'))); assert.match(await v.page.locator('#modal').innerText(), /Prices in CAD/);
  await v.known(); assert.match(await v.page.locator('#modal').innerText(), /Chief plan[\s\S]*Prices in USD/);
  assert.match(await v.page.evaluate(() => SR_HELP_RULES('here')), /Prices show to them in US dollars/); await v.ctx.close();
});
