// Billing: the Stripe webhook and the plan rules in the web app, with stand-ins for Stripe and Supabase. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

const src = readFileSync(new URL('../supabase/functions/sr-stripe/index.ts', import.meta.url), 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = globalThis.fakeClient;');
const js = stripTypeScriptTypes(src);
let turn = 0;
async function hook(sub, client, calls = []) {
  const env = { STRIPE_WEBHOOK_SECRET: 'whsec', STRIPE_SECRET_KEY: 'sk', CHIEF_PRICE_ID: 'price_chief', SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x' };
  const wrote = []; let handler;
  globalThis.Deno = { env: { get: k => env[k] }, serve: f => { handler = f; } };
  globalThis.fakeClient = client ?? (() => ({ from: () => { const q = { select: () => q, eq: () => q, maybeSingle: async () => ({ data: null }), insert: async () => ({}), upsert: async r => { wrote.push(r); return {}; }, update: r => { wrote.push(r); return { eq: async () => ({}) }; } }; return q; } }));
  await import('data:text/javascript;base64,' + Buffer.from(js + '\n//' + (++turn)).toString('base64'));
  const send = async (type, object, secret = 'whsec', now) => {   // now: what Stripe says when asked, if the message is old
    const saved = globalThis.fetch; globalThis.fetch = async (url, o) => (calls.push({ url: String(url), body: String(o?.body ?? '') }), /^customer/.test(type) && String(url).endsWith('subscriptions/' + object.id) && !o?.body) ? Response.json(now ?? object) : sub ? Response.json(sub) : new Response('', { status: 500 });
    const body = JSON.stringify({ type, data: { object } }), t = Math.floor(Date.now() / 1000);
    const sig = 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + body).digest('hex');
    try { return (await handler(new Request('http://x', { method: 'POST', headers: { 'stripe-signature': sig }, body }))).status; } finally { globalThis.fetch = saved; }
  };
  return { send, wrote };
}
const subOf = (status, price) => ({ id: 'sub_1', customer: 'cus_1', status, items: { data: [{ price: { id: price }, current_period_end: 2000000000 }] } });
const paid = { client_reference_id: 'u1', customer: 'cus_1', subscription: 'sub_1' };

test('webhook: each checkout gives the plan that was bought, with its end date', async () => {
  for (const [status, price, plan] of [['trialing', 'price_chief', 'chief_trial'], ['trialing', 'price_res', 'trial'], ['active', 'price_chief', 'chief'], ['active', 'price_1UsHd1RxTGvq4IdM0kgEA7Xq', 'chief'], ['trialing', 'price_1UsHd1RxTGvq4IdM0kgEA7Xq', 'chief_trial'], ['active', 'price_res_usd', 'pro'], ['active', 'price_res', 'pro'], ['canceled', 'price_chief', 'free']]) {
    const f = await hook(subOf(status, price));
    assert.equal(await f.send('checkout.session.completed', paid), 200);
    assert.equal(f.wrote[0].plan, plan, status + ' ' + price);
    assert.equal(!!f.wrote[0].current_period_end, plan !== 'free');
  }
});
test('webhook: renewals, failed cards and cancellations', async () => {
  const f = await hook();
  await f.send('customer.subscription.updated', subOf('active', 'price_chief'));
  await f.send('customer.subscription.updated', subOf('past_due', 'price_res'));
  await f.send('customer.subscription.updated', subOf('unpaid', 'price_res'));
  await f.send('customer.subscription.deleted', subOf('active', 'price_chief'));
  assert.deepEqual(f.wrote.map(w => w.plan), ['chief', 'pro', 'free', 'free']);
});
test('webhook: an old message that arrives after a cancellation does not give the plan back', async () => {
  const f = await hook();
  assert.equal(await f.send('customer.subscription.updated', subOf('active', 'price_chief'), 'whsec', subOf('canceled', 'price_chief')), 200);
  assert.deepEqual([f.wrote[0].plan, f.wrote[0].current_period_end], ['free', null]);
});
test('webhook: a payment that failed gets three days, not a free month, and a one-off payment gives no plan', async () => {
  const f = await hook();
  await f.send('customer.subscription.updated', { ...subOf('past_due', 'price_chief'), current_period_start: 1900000000, current_period_end: 1902592000 });
  assert.equal(f.wrote[0].current_period_end, new Date((1900000000 + 3 * 86400) * 1000).toISOString());
  assert.equal(await f.send('checkout.session.completed', { client_reference_id: 'u1', customer: 'cus_1' }), 200);
  assert.equal(f.wrote.length, 1);
});
test('webhook: a card or a Link wallet that had a trial on another account is charged now', async () => {
  for (const [pm, key] of [[{ type: 'card', card: { fingerprint: 'fp1' } }, 'fp1'], [{ type: 'link', link: { email: 'A@x.co ' } }, 'link:a@x.co']]) {
    for (const [had, ends] of [[null, false], ['cus_1', false], ['cus_other', true]]) {
      let asked, added; const calls = [];
      const db = () => ({ from: () => { const q = { select: () => q, eq: (c, v) => { if (c === 'fingerprint') asked = v; return q; }, maybeSingle: async () => ({ data: had && { stripe_customer: had } }), insert: async r => { added = r; return {}; }, update: () => ({ eq: async () => ({}) }) }; return q; } });
      const g = await hook(pm, db, calls);
      assert.equal(await g.send('customer.subscription.created', { ...subOf('trialing', 'price_res'), default_payment_method: 'pm_1' }), 200);
      assert.equal(asked, key);
      assert.equal(calls.some(c => /subscriptions\/sub_1/.test(c.url) && /trial_end=now/.test(c.body)), ends, key + ' ' + had);
      assert.equal(!!added, !had);
    }
  }
  const h = await hook();   // Stripe cannot be read: ask again, never let the trial through unchecked
  assert.equal(await h.send('customer.subscription.created', { ...subOf('trialing', 'price_res'), default_payment_method: 'pm_1' }), 500);
});
test('webhook: a forged event is refused, and if Stripe cannot be read it is asked to send again', async () => {
  const f = await hook();
  assert.equal(await f.send('checkout.session.completed', paid, 'wrong'), 400);
  assert.equal(await f.send('checkout.session.completed', paid), 500);
  assert.deepEqual(f.wrote, []);
});

let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });
test('web app with billing on: who gets what, and nobody is sold a second plan', async () => {
  const ctx = await browser.newContext(); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', e => errors.push(String(e)));
  await page.goto(srv.url + '/app/?billing=test#try', { waitUntil: 'load' }); await page.waitForTimeout(400);
  const look = (name, trial, user = true) => page.evaluate(([name, trial, user]) => {
    SR.user = user ? { id: 'u1', email: 'a@example.com', user_metadata: { full_name: 'A B' } } : null;
    plan.name = name; plan.trial = trial;
    const opened = []; window.open = u => { opened.push(u); return null; }; let portal = 0; window.openPortal = () => { portal++; };
    closeModal(); const exam = examGate(); closeModal(); const attending = proGate(); closeModal();
    buy('chief');
    return { exam, attending, io: isChief(), checkout: opened.length, portal, badge: tierBadge().replace(/<[^>]+>/g, '') };
  }, [name, trial, user]);
  assert.deepEqual(await look('chief', true), { exam: true, attending: true, io: true, checkout: 0, portal: 1, badge: 'Chief trial' });
  assert.deepEqual(await look('chief', false), { exam: true, attending: true, io: true, checkout: 0, portal: 1, badge: 'Chief' });
  assert.deepEqual(await look('pro', false), { exam: true, attending: true, io: false, checkout: 0, portal: 1, badge: 'Resident' });
  assert.deepEqual(await look('free', false), { exam: false, attending: false, io: false, checkout: 1, portal: 0, badge: 'Free' });
  await page.evaluate(() => lsSet('sr_taste', 'kother')); assert.equal((await look('pro', false)).exam, false); await page.evaluate(() => localStorage.removeItem('sr_taste'));   // Resident gets one exam, then Chief
  assert.equal((await look('free', false, false)).exam, true);   // signed out keeps the one free exam
  await page.evaluate(() => { SR.user = { id: 'u1', email: 'a@example.com' }; plan.name = 'chief'; plan.trial = false; go('plan'); });
  assert.equal(await page.locator('.sheet').count(), 0);         // a Chief member sees the account, not a price list
  assert.deepEqual(errors, []);
  await ctx.close();
});
