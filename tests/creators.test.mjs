// A creator's own sales on the account page, and the owner's list of who to pay. Stand-in servers, nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const MINE = { code: 'MAYA20', pct: 20, months: 6, how: null, to: null, uses: 3, totals: [{ cur: 'cad', earned: 1120, paid: 320 }, { cur: 'usd', earned: 480, paid: 0 }],
  log: [{ at: '2027-02-20T15:00:00Z', kind: 'use', plan: 'resident' }, { at: '2027-02-18T15:00:00Z', kind: 'sale', plan: 'chief', amount: 2400, refunded: 0, cur: 'usd', cut: 480, paid: false },
    { at: '2027-02-12T15:00:00Z', kind: 'sale', plan: 'resident', amount: 1600, refunded: 1600, cur: 'cad', cut: 0, paid: false }, { at: '2027-01-12T15:00:00Z', kind: 'sale', plan: 'resident', amount: 1600, refunded: 0, cur: 'cad', cut: 320, paid: true }] };
async function visit(mine, vp = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport: vp, deviceScaleFactor: process.env.SHOTS ? 2 : 1 }); ctx.setDefaultTimeout(5000);
  const st = { sent: [], reply: 'ok' }, exp = Math.floor(Date.now() / 1000) + 9e4;
  const user = { id: 'u1', aud: 'authenticated', email: 'maya@test.dev', user_metadata: { full_name: 'Maya Test' }, app_metadata: {} };
  const session = { access_token: b64({ alg: 'HS256' }) + '.' + b64({ sub: 'u1', exp }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 9e4, expires_at: exp, user };
  await ctx.route(u => !u.toString().startsWith(srv.url), r => {
    const u = r.request().url(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers });
    if (/rpc\/sr_my_code/.test(u)) return mine === 'down' ? r.fulfill({ status: 503, headers, json: {} }) : r.fulfill({ headers, json: mine });
    if (/rpc\/sr_my_payout/.test(u)) { st.sent.push(r.request().postDataJSON()); return r.fulfill({ headers, json: st.reply }); }
    if (/rest\/v1\/sr_profiles/.test(u)) return r.fulfill({ headers, json: [{ plan: 'chief', current_period_end: '2027-06-01T17:00:00Z', stripe_sub: null }] });
    if (/rest\/v1\//.test(u)) return r.fulfill({ headers, json: [] });
    return r.abort();
  });
  await ctx.addInitScript(s => { localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', s); localStorage.setItem('sr_notice', '1'); localStorage.setItem('sr_noan', '1'); localStorage.setItem('sr_work_ok', '"u1"'); }, JSON.stringify(session));
  const page = await ctx.newPage(); await page.goto(srv.url + '/app/#account'); await page.waitForFunction(() => planLoaded && SR.user); await page.waitForTimeout(250);
  return { ctx, page, st };
}
test('a creator sees each use and sale without names, and says where to be paid', async () => {
  for (const [n, vp] of [['desk', undefined], ['phone', { width: 390, height: 844 }]]) {
    const { ctx, page, st } = await visit(MINE, vp), box = page.locator('.mycode');
    const t = await box.innerText();
    for (const w of [/Your code: MAYA20/, /CA\$11\.20 \+ US\$4\.80/, /CA\$8\.00 \+ US\$4\.80/, /Someone used your code/, /A student paid US\$24\.00/, /refunded/, /paid to you/, /on the 1st of every month/]) assert.match(t, w);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    if (process.env.SHOTS) await page.addStyleTag({ content: 'header,#top,.top{position:static!important}' }), await box.screenshot({ path: process.env.SHOTS + '/creator-' + n + '.png' });
    await page.fill('#payto', 'half@typed'); await page.evaluate(() => { window.onPlan && window.onPlan(); }); assert.equal(await page.inputValue('#payto'), 'half@typed');
    st.reply = 'bad'; await page.click('#payform button'); await page.waitForFunction(() => /not look right/.test(document.getElementById('payerr').textContent));
    st.reply = 'ok'; await page.fill('#payto', 'Maya@Pay.dev'); await page.selectOption('#payhow', 'wise'); await page.click('#payform button'); await page.waitForFunction(() => /Now set to Wise, maya@pay\.dev/.test(document.getElementById('paynote').textContent));
    assert.deepEqual(st.sent.at(-1), { p_how: 'wise', p_to: 'Maya@Pay.dev' }); await ctx.close();
  }
});
test('a brand new creator sees an empty list, and everyone else sees nothing at all', async () => {
  const a = await visit({ ...MINE, uses: 0, totals: [], log: [] }); assert.match(await a.page.locator('.mycode').innerText(), /Nobody has used it yet/); await a.ctx.close();
  for (const m of [null, 'down']) { const b = await visit(m); assert.equal(await b.page.locator('.mycode').count(), 0); assert.equal(await b.page.locator('.panel.plan').count(), 1); await b.ctx.close(); }
});
test('the owner sees who is owed what, and marking paid asks twice and sends the amount shown', async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: process.env.SHOTS ? 2 : 1 });
  await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  await ctx.route('**/vendor/supabase-*', r => r.fulfill({ contentType: 'text/javascript', body: '(' + (() => {
    window.calls = []; const S = { users: [], days: [], feats: [], today: { cost: 0, people: 0 }, week_active: 0, spend: 0, fails24: [], fails24n: 0 };
    const C = [{ code: 'MAYA20', cur: 'cad', uses: 12, earned: 9600, owed: 6400, later: 960, pay_how: 'wise', pay_to: 'maya@pay.dev', email: 'm@t.dev' }, { code: 'NOEL20', cur: 'usd', uses: 1, earned: 400, owed: 400, later: 0, pay_how: null, pay_to: null, email: 'n@t.dev' }, { code: 'KAI20', cur: null, uses: 1, earned: null, owed: null, later: null, pay_how: null, pay_to: null, email: null }];
    const q = d => { const p = new Proxy(function () {}, { get: (t, k) => k === 'then' ? ok => ok({ data: d, error: null }) : () => p }); return p; };
    window.supabase = { createClient: () => ({ auth: { getSession: async () => ({ data: { session: { user: { id: 'me', email: 'o@t.dev' }, access_token: 't' } } }) }, from: t => q(t === 'sr_admins' ? [{ email: 'o@t.dev' }] : []),
      rpc: (n, a) => { if (n === 'sr_admin_creator_paid') { window.calls.push(a); C[0].owed = 0; return q('ok'); } return q(n === 'sr_admin_creators' ? C : n === 'sr_admin_summary' ? S : []); }, channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel() {} }) };
  }) + ')()' }));
  const page = await ctx.newPage(), errs = []; page.on('pageerror', e => errs.push(e.message)); await page.goto(srv.url + '/app/hq.html#creators'); await page.waitForSelector('[data-crepaid]');
  assert.equal(await page.locator('[data-crepaid]').count(), 1); assert.match(await page.locator('main').innerText(), /CA\$64\.00[\s\S]*maya@pay\.dev[\s\S]*US\$4\.00[\s\S]*Not set yet/);
  if (process.env.SHOTS) await page.screenshot({ path: process.env.SHOTS + '/creator-hq.png' });
  await page.click('[data-crepaid]'); assert.deepEqual(await page.evaluate(() => calls), []); assert.match(await page.locator('[data-crepaid]').innerText(), /Sent CA\$64\.00\?/);
  await page.click('[data-crepaid]'); await page.waitForFunction(() => /marked paid/.test(document.body.innerText)); assert.deepEqual(await page.evaluate(() => calls), [{ p_code: 'MAYA20', p_cur: 'cad', p_owed: 6400 }]); assert.deepEqual(errs, []); await ctx.close();
});
