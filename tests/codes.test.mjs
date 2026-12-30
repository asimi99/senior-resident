// "Have a code?" on the account page, in a real browser with a stand-in for the account server. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
async function visit(row, vp = { width: 1280, height: 860 }) {
  const ctx = await browser.newContext({ viewport: vp }); ctx.setDefaultTimeout(5000);
  const st = { row, reply: { error: 'unknown' }, sent: [] }, exp = Math.floor(Date.now() / 1000) + 9e4;
  const user = { id: 'u1', aud: 'authenticated', email: 's@test.dev', user_metadata: { full_name: 'Sam Test' }, app_metadata: {} };
  const session = { access_token: b64({ alg: 'HS256' }) + '.' + b64({ sub: 'u1', exp }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 9e4, expires_at: exp, user };
  await ctx.route(u => !u.toString().startsWith(srv.url), r => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (/rpc\/sr_redeem/.test(u)) { st.sent.push(r.request().postDataJSON().c); if (st.reply.ok) st.row = { plan: 'chief', current_period_end: '2027-03-30T17:00:00Z', stripe_sub: null }; return st.reply === 'down' ? r.fulfill({ status: 503, headers: cors, json: {} }) : r.fulfill({ headers: cors, json: st.reply }); }
    if (/rest\/v1\/sr_profiles/.test(u)) return r.fulfill({ headers: cors, json: st.row ? [st.row] : [] });
    if (/rest\/v1\//.test(u)) return r.fulfill({ headers: cors, json: [] });
    return r.abort();
  });
  await ctx.addInitScript(s => { localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', s); localStorage.setItem('sr_notice', '1'); localStorage.setItem('sr_noan', '1'); }, JSON.stringify(session));
  const page = await ctx.newPage(); await page.goto(srv.url + '/app/#account'); await page.waitForFunction(() => planLoaded && SR.user && lsGet('sr_plan_seen', null)); await page.waitForTimeout(100);
  return { ctx, page, st };
}
const shot = (page, n) => process.env.SHOTS ? page.screenshot({ path: process.env.SHOTS + '/' + n + '.png' }) : null;

test('a wrong code says why, and a good one opens Chief with no card and nothing to cancel', async () => {
  for (const [n, vp] of [['desk', undefined], ['phone', { width: 390, height: 844 }]]) {
    const { ctx, page, st } = await visit(null, vp);
    for (const [reply, want] of [[{ error: 'unknown' }, /payment page/], [{ error: 'used' }, /already been used/], [{ error: 'tries' }, /tomorrow/], ['down', /Try again in a minute/]]) {
      st.reply = reply; await page.fill('#gfc', 'maya20'); await page.click('#giftform button'); await page.waitForFunction(() => document.getElementById('gfcerr').textContent);
      assert.match(await page.locator('#gfcerr').innerText(), want);
    }
    await page.evaluate(() => { document.getElementById('gfcerr').textContent = ''; }); await page.fill('#gfc', 'MAYACHIEF7R4'); await shot(page, n + '-before');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    st.reply = { ok: true }; await page.click('#giftform button'); await page.waitForFunction(() => plan.name === 'chief');
    const t = await page.locator('.panel.plan').innerText(); assert.match(t, /Free until/); assert.match(t, /no card on file/i); assert.doesNotMatch(t, /Manage subscription|Have a code|Paid until/i);
    assert.equal(st.sent.at(-1), 'MAYACHIEF7R4'); await shot(page, n + '-after'); await ctx.close();
  }
});
test('the box is only for signed-in accounts on Free, and an ended code goes back to Free', async () => {
  const paid = await visit({ plan: 'chief', current_period_end: '2028-06-13T00:00:00Z', stripe_sub: 'sub_1' }); assert.equal(await paid.page.locator('#giftform').count(), 0);
  assert.match(await paid.page.locator('.panel.plan').innerText(), /Paid until[\s\S]*Manage subscription/); await paid.ctx.close();
  const over = await visit({ plan: 'chief', current_period_end: '2026-01-01T00:00:00Z', stripe_sub: null }); assert.equal(await over.page.evaluate(() => plan.name + plan.gift), 'freefalse'); await over.ctx.close();
  const ctx = await browser.newContext(), page = await ctx.newPage(); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  await page.goto(srv.url + '/app/#account'); await page.waitForSelector('.panel.plan'); assert.equal(await page.locator('#giftform').count(), 0); await ctx.close();
});
