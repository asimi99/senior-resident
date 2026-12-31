// Anyone on the internet can write a report or a page view, and a student picks their own name and exam titles.
// The owner's pages show all of it, so none of it may ever become part of the page itself.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';
let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });

// stands in for the database: every value an outsider can choose is a piece of page code
function fakeDb() {
  const X = '"><x-z onx="1">', now = new Date(Date.now() - 20000).toISOString(), uid = '11111111-1111-4111-8111-111111111111';
  const meta = () => new Proxy({}, { get: (t, k) => k === 'toJSON' || typeof k === 'symbol' ? undefined : k === 'u' ? uid : k === 'used' ? [X] : k === 'contact' ? { name: X, phone: X, message: X } : X });
  const plain = { r: X, code: X, tag: X };
  const hit = ev => ({ ts: now, vid: X, sid: X, surface: 'site', page: X, ev, target: X, ref: X, utm: X, dev: X, br: X, os: X, meta: meta() });
  const T = {
    sr_admins: [{ email: 'owner@example.com' }],
    sr_feedback: ['open', 'looking', X].map((status, i) => ({ id: i + 1, ts: now, user_id: i ? null : uid, kind: 'other', body: X, email: X, meta: i === 1 ? meta() : plain, status, admin_note: X,
      triage: i === 2 ? null : { summary: X, impression: X, checked: X, next: X, facts: X, verdict: i ? X : 'real', category: X, severity: X, deep: { text: X }, hist: [{ what: X, status: X, note: X, at: now }] } })),
    sr_profiles: [{ user_id: uid, plan: 'free', current_period_end: null, stripe_sub: null }],
    sr_events: [{ ts: now, who: 'u:' + uid, user_id: uid, email: X, name: X, feature: 'coach', ok: true, status: 200, surface: 'web', cost: 0.01, model: 'm', tin: 1, tout: 1 }, { ts: now, who: 'd:1', user_id: null, feature: 'coach', ok: true, status: 200, surface: 'ext', cost: 0.01, model: 'm', tin: 1, tout: 1 }],
    sr_hits: ['view', 'step', 'click', 'survey', 'nokey', 'case_done', 'popup', 'beat', X].map(hit),
    stemcoach_history: [{ user_id: uid, title: X, tries: 1, ts: now, steps: 1, answered: 1, slips: 0 }],
    sr_admin_todo: [], sr_bill: [], sr_exams: [{ user_id: uid, updated_at: now, data: { title: X } }],
  };
  const R = {
    sr_admin_users: [{ id: uid, email: X, name: X, provider: X, created_at: now, last_sign_in_at: now }],
    sr_admin_exams: [{ user_id: uid, id: X, updated_at: now, title: X, n: 1, expect: 2, missing: 1, answered: 0, red: 1, yellow: 1, attempts: 1 }],
    sr_admin_creators: [{ code: X, cur: 'cad', uses: 1, earned: 5000, owed: 5000, later: 100, pay_how: X, pay_to: X, email: X }],
    sr_admin_emails: [{ ts: now, kind: 'Welcome', to_email: X, name: X, status: 200, subject: X, html: 'hi' }],
    sr_admin_summary: { users: [], days: [], feats: [], today: { cost: 0, people: 0 }, week_active: 0, spend: 0, fails24: [{ ts: now, user_id: uid, email: X, feature: X, status: 500 }], fails24n: 1 },
    sr_admin_traffic: { totals: {}, funnel: {}, days: [], surfaces: [{ surface: 'site', visitors: 1, views: 1 }], pages: [{ surface: 'site', page: X, views: 1, visitors: 1, secs: 1, scroll: 1 }], first: [{ surface: 'site', page: X, target: X, n: 1, secs: 1 }], clicks: [{ surface: 'site', target: X, n: 1, people: 1 }], refs: [{ source: X, visitors: 1 }], devices: [{ dev: X, os: X, br: X, visitors: 1 }], errors: [{ surface: 'site', target: X, src: X, n: 1 }] },
  };
  const q = data => { const p = new Proxy(function () {}, { get: (t, k) => k === 'then' ? (ok => ok({ data, error: null })) : (...a) => k === 'eq' && a[0] === 'ev' ? q(data.filter(r => r.ev === a[1])) : p }); return p; };
  window.supabase = { createClient: () => ({
    auth: { getSession: async () => ({ data: { session: { user: { id: 'me', email: 'owner@example.com' }, access_token: 't' } } }) },
    from: t => q(T[t] || []), rpc: n => q(R[n] || []),
    channel: () => { const c = { on: () => c, subscribe: () => c }; return c; }, removeChannel() {},
  }) };
}
async function openAdmin(path) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  await ctx.route('**/vendor/supabase-*', r => r.fulfill({ contentType: 'text/javascript', body: '(' + fakeDb + ')()' }));
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(srv.url + '/app/' + path); await page.waitForTimeout(700);
  return { page, ctx, errors };
}
const planted = page => page.evaluate(() => [...document.querySelectorAll('x-z,[onx]')].map(e => (e.parentElement.outerHTML || '').slice(0, 200)));

test('owner dashboard: nothing an outsider sends becomes page code, on every tab', async () => {
  const { page, ctx, errors } = await openAdmin('hq.html');
  assert.deepEqual(errors, []);
  const tabs = await page.evaluate(() => Object.keys(TABS));
  assert.ok(tabs.length > 5);
  for (const t of tabs) {
    await page.evaluate(k => { TAB = k; render(); }, t); await page.waitForTimeout(60);
    assert.deepEqual(await planted(page), [], 'tab ' + t);
    // open what can be opened: a person, a visitor, a report
    for (const sel of ['[data-uid]', '[data-who]', '[data-rep]']) { const el = page.locator('main ' + sel).first(); if (await el.count() && await el.isVisible()) { await el.click(); await page.waitForTimeout(80); assert.deepEqual(await planted(page), [], 'tab ' + t + ' ' + sel); await page.keyboard.press('Escape'); await page.evaluate(() => document.querySelectorAll('.on[role=dialog],#modal.on').forEach(e => e.classList.remove('on'))); } }
  }
  await ctx.close();
});
test('feedback portal and usage page: nothing an outsider sends becomes page code', async () => {
  const { page, ctx, errors } = await openAdmin('feedback.html');
  assert.deepEqual(errors, []);
  await page.evaluate(() => { F.status = 'all'; ROWS.forEach(r => { OPEN[r.id] = true; }); render(); });
  assert.equal(await page.locator('article.rep.open').count(), 3);
  assert.deepEqual(await planted(page), []);
  await ctx.close();
  const a = await openAdmin('admin.html');
  assert.deepEqual(await planted(a.page), []);
  await a.ctx.close();
});
