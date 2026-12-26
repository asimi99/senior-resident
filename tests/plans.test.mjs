// A signed-in student with a paid plan, in a real browser, with stand-ins for the account server. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
async function member(plan, { fail = () => false, sub = 'sub_1', end = '2027-06-13T00:00:00Z' } = {}) {
  const ctx = await browser.newContext(); ctx.setDefaultTimeout(5000);
  const user = { id: 'u1', aud: 'authenticated', email: 's@test.dev', user_metadata: { full_name: 'Sam Test' }, app_metadata: {} }, exp = Math.floor(Date.now() / 1000) + 9e4;
  const session = { access_token: b64({ alg: 'HS256' }) + '.' + b64({ sub: 'u1', exp }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 9e4, expires_at: exp, user };
  let asked = 0; const calls = [];
  await ctx.route(u => !u.toString().startsWith(srv.url), r => {
    const u = r.request().url(), cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; calls.push(u);
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (/rest\/v1\/sr_profiles/.test(u)) return fail(++asked) ? r.fulfill({ status: 503, headers: cors, json: { message: 'down' } }) : r.fulfill({ headers: cors, json: [{ plan, current_period_end: end, stripe_sub: sub }] });
    if (/rest\/v1\//.test(u)) return r.fulfill({ headers: cors, json: [] });
    if (/functions\/v1\/sr-delete-account/.test(u)) return r.fulfill({ status: 502, headers: cors, body: 'billing' });
    return r.abort();
  });
  await ctx.addInitScript(s => { if (!localStorage.getItem('sr_owner')) { localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', s); localStorage.setItem('sr_billing_test', 'true'); } }, JSON.stringify(session));
  const page = await ctx.newPage(); await page.goto(srv.url + '/app/#account', { waitUntil: 'load' });
  return { ctx, page, calls };
}
const planIs = (page, n) => page.waitForFunction(n => planLoaded && plan.name === n, n);

test('a paid plan is there after every reload, on every tab', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  for (const h of ['#account', '#exam', '#stats']) { await page.goto(srv.url + '/app/' + h); await page.reload(); await planIs(page, 'chief'); }
  await ctx.close();
});
test('account page: the date shown is the day the card is charged, not the spare days after it', async () => {
  const { ctx, page } = await member('chief_trial'); await planIs(page, 'chief');
  const want = await page.evaluate(() => new Date('2027-06-10T00:00:00Z').toLocaleDateString());
  assert.match(await page.locator('.panel.plan').innerText(), new RegExp('Trial ends ' + want.replace(/\//g, '\\/')));
  await ctx.close();
});
test('a plan lookup that fails is tried again, and never shows a paying student as Free', async () => {
  let down = false; const { ctx, page } = await member('pro', { fail: () => down }); await planIs(page, 'pro');
  down = true; await page.reload(); await page.waitForFunction(() => SR.user && plan.name === 'pro');
  await page.waitForTimeout(2500); assert.equal(await page.evaluate(() => plan.name), 'pro');
  down = false; await page.waitForFunction(() => planLoaded); assert.equal(await page.evaluate(() => plan.name), 'pro');
  await ctx.close();
});
test('signing out warns when it would erase statistics, and a failed account deletion says so', async () => {
  const { ctx, page } = await member('pro'); await planIs(page, 'pro');
  await page.click('[data-act=delacct]'); await page.click('[data-act=delacctgo]');
  assert.match(await page.locator('#delerr').innerText(), /Type DELETE/);
  await page.fill('#delok', 'delete'); await page.click('[data-act=delacctgo]');
  await page.waitForFunction(() => /was not deleted/.test(document.getElementById('delerr').textContent));
  assert.ok(await page.evaluate(() => !!SR.user)); await page.click('[data-act=closemodal] >> nth=0');
  await page.evaluate(() => { stats.done = 4; }); await page.click('#stage [data-act=signout]');
  assert.match(await page.locator('.sheet').innerText(), /erases them/); assert.ok(await page.evaluate(() => !!SR.user));
  await ctx.close();
});
test('an exam in progress survives a refresh, and so does one that was resumed', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  await page.evaluate(() => { exams = [{ id: 'x', title: 'Form', ts: 1, key: 'pdf', attempts: [], qs: [1, 2, 3].map(n => ({ n, stem: 'Stem number ' + n, opts: ['A', 'B', 'C'].map(k => ({ k, t: 'Choice ' + k })), ans: 'A' })) }]; EX.id = 'x'; EX.mode = 'timed'; view = 'exam'; exStart(); });
  await page.click('[data-ex=pick][data-k=B]'); await page.reload(); await planIs(page, 'chief');
  const saved = () => page.evaluate(() => { const e = exams.find(x => x.id === 'x'); return e && e.paused && e.paused.answers[1]; });
  assert.equal(await saved(), 'B');
  await page.evaluate(() => { EX.id = 'x'; view = 'exam'; exStart(true); }); await page.reload(); await planIs(page, 'chief');
  assert.equal(await saved(), 'B');
  await ctx.close();
});
test('exam files: the name never decides alone', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  assert.deepEqual(await page.evaluate(() => ['Form 3 answers.pdf', 'Form 3 answer key.pdf', 'Form 3 answers and explanations.pdf', 'Form 3 questions and answers.pdf', 'Form 3 with key.pdf', 'Form 3 w/ answers.pdf', 'Form 3.pdf'].map(exIsAns)), [true, true, true, false, false, false, false]);
  assert.deepEqual(await page.evaluate(() => ['Form 3 (answers).pdf', 'Form 3 with key.pdf', 'Shelf form (Trauma).pdf', 'Form 3 (1).pdf'].map(exClean)), ['Form 3', 'Form 3', 'Shelf form (Trauma)', 'Form 3']);
  await ctx.close();
});
test('study planner: shifting the plan keeps every question once, and keeps what was done today', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); };
    SP = spBuild({ ex: 'Exam', start: at(-4), exam: at(12), week: [1, 1, 1, 1, 1, 1, 1], forms: 1, review: 1, mode: 'random' }, [{ t: 'Heart', n: 100, ok: true }, { t: 'Lung', n: 100, ok: true }]);
    SP.log = { [at(-4)]: 'half', [at(0)]: 'done' }; const done = spDone(); view = 'schedule'; renderStage(); const out = [];
    for (let i = 0; i < 2; i++) { const b = document.querySelector('[data-sp=shift]'); if (b) b.click(); const s = spStats(); out.push([s.total, s.done - done, s.status, SP.days.length === new Set(SP.days.map(d => d.date)).size]); }
    return out;
  });
  assert.deepEqual(r, [[200, 0, 'On track', true], [200, 0, 'On track', true]]);
  await ctx.close();
});
