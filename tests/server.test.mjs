// The Edge Functions themselves, run against a small in-memory database with stand-ins for Stripe and the AI. Nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Winnipeg' });
let turn = 0;
async function load(name, { db = {}, env = {}, user = null, out = () => new Response('', { status: 500 }) } = {}) {
  const DB = { usage: [], sr_profiles: [], sr_admins: [], sr_events: [], sr_trial_cards: [], ...db }, deleted = [];
  const from = t => {
    const f = [], rows = DB[t] = DB[t] || []; let op = '', val;
    const hit = () => rows.filter(r => f.every(x => x(r)));
    const run = () => { if (op === 'insert') rows.push(val); else if (op === 'update') hit().forEach(r => Object.assign(r, val)); else if (op === 'upsert') { const o = rows.find(r => r.user_id === val.user_id); o ? Object.assign(o, val) : rows.push(val); } return { data: hit(), error: null }; };
    const q = { select: () => q, limit: () => q, eq: (k, v) => (f.push(r => r[k] === v), q), ilike: (k, v) => (f.push(r => r[k] === v), q), gte: (k, v) => (f.push(r => r[k] >= v), q), like: (k, v) => (f.push(r => r[k].startsWith(v.slice(0, -1))), q),
      insert: v => (op = 'insert', val = v, q), update: v => (op = 'update', val = v, q), upsert: v => (op = 'upsert', val = v, q), maybeSingle: async () => ({ data: hit()[0] || null, error: null }), then: (a, b) => Promise.resolve(run()).then(a, b) };
    return q;
  };
  const rpc = async (_, { k }) => { let r = DB.usage.find(x => x.key === k && x.day === day()); if (!r) DB.usage.push(r = { key: k, day: day(), n: 0 }); return { data: ++r.n, error: null }; };
  const vars = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'anon', BILLING_LIVE: 'true', BETA: 'false', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', ...env };
  let handler;
  globalThis.Deno = { env: { get: k => vars[k] }, serve: f => { handler = f; } };
  globalThis.fakeClient = () => ({ from, rpc, auth: { getUser: async t => ({ data: { user: t === 'tok' ? user : null } }), admin: { deleteUser: async id => { deleted.push(id); return {}; } } } });
  const src = readFileSync(new URL('../supabase/functions/' + name + '/index.ts', import.meta.url), 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = globalThis.fakeClient;');
  await import('data:text/javascript;base64,' + Buffer.from(stripTypeScriptTypes(src) + '\n//s' + (++turn)).toString('base64'));
  const post = async (body, headers = {}) => { const saved = globalThis.fetch; globalThis.fetch = async (u, o) => out(String(u), o); try { const r = await handler(new Request('http://x', { method: 'POST', headers: { authorization: 'Bearer tok', ...headers }, body })); if (r.body) await r.text().catch(() => ''); return r; } finally { globalThis.fetch = saved; } };
  return { DB, post, deleted };
}
const ok = () => new Response('event: message_stop\ndata: {"type":"message_stop"}\n\n');
const ask = (o = {}) => JSON.stringify({ kind: 'coach', feat: 'coach', input: 'question', dev: 'device-1234', ...o });
const student = { id: 'u1', email: 'student@test.dev' };
const month = d => day().slice(0, 8) + d;

test('delete account: the account stays when Stripe does not confirm the cancel, and goes when it does', async () => {
  const db = () => ({ sr_profiles: [{ user_id: 'u1', stripe_sub: 'sub_1' }] });
  for (const [status, gone] of [[500, false], [401, false], [200, true], [404, true]]) {
    const f = await load('sr-delete-account', { user: student, db: db(), out: () => new Response('{}', { status }) });
    const r = await f.post('');
    assert.equal(r.ok, gone, 'Stripe said ' + status); assert.equal(f.deleted.length, gone ? 1 : 0);
  }
  const down = await load('sr-delete-account', { user: student, db: db(), out: () => { throw new Error('offline'); } });
  assert.equal((await down.post('')).status, 502); assert.deepEqual(down.deleted, []);
  const free = await load('sr-delete-account', { user: student, db: { sr_profiles: [{ user_id: 'u1', stripe_sub: null }] } });
  assert.equal((await free.post('')).status, 200); assert.deepEqual(free.deleted, ['u1']);
});

test('limits: tries refused at the daily limit do not eat the monthly allowance', async () => {
  const f = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan: 'pro' }] } });
  if (day().slice(8) === '01') return;   // needs an earlier day this month
  f.DB.usage.push({ key: 'srq:u:u1', day: month('01'), n: 900 });   // 20 answered, 880 taps on Try again
  assert.equal((await f.post(ask())).status, 200);
});
test('limits: Resident stops at 20 a day, Free at 3, Chief at 40', async () => {
  for (const [plan, n] of [['pro', 20], ['free', 3], ['chief', 40], ['chief_trial', 40]]) {
    const f = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan }] } });
    let served = 0; for (let i = 0; i < n + 2; i++) if ((await f.post(ask())).status === 200) served++;
    assert.equal(served, n, plan);
  }
});
test('limits: a question the AI never answered is given back, signed in and signed out', async () => {
  for (const user of [student, null]) {
    let up = false;
    const f = await load('resident', { user, out: () => { if (!up) return new Response('', { status: 529 }); return ok(); }, db: { sr_profiles: [{ user_id: 'u1', plan: 'free' }] } });
    for (let i = 0; i < 12; i++) assert.equal((await f.post(ask())).status, 502);
    up = true; assert.equal((await f.post(ask())).status, 200);
  }
});
test('limits: page reads of free exams never lock other visitors out of questions', async () => {
  const f = await load('resident', { out: ok, env: { ANON_NET: '1000' } });
  f.DB.usage.push({ key: 'guest:reads', day: day(), n: 5000 });
  assert.equal((await f.post(ask({ kind: 'aux', feat: 'exam_read' }))).status, 429);
  assert.equal((await f.post(ask())).status, 200);
});

test('webhook: an old subscription ending does not switch off the newer one', async () => {
  const f = await load('sr-stripe', { env: { CHIEF_PRICE_ID: 'price_chief' }, db: { sr_profiles: [{ user_id: 'u1', plan: 'chief', stripe_customer: 'cus', stripe_sub: 'sub_new' }] } });
  const send = (type, id) => { const body = JSON.stringify({ type, data: { object: { id, customer: 'cus', status: 'canceled', items: { data: [] } } } }), t = Math.floor(Date.now() / 1000); return f.post(body, { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex') }); };
  await send('customer.subscription.deleted', 'sub_old'); assert.equal(f.DB.sr_profiles[0].plan, 'chief');
  await send('customer.subscription.deleted', 'sub_new'); assert.equal(f.DB.sr_profiles[0].plan, 'free');
});

test('signing up after free questions starts on a full day, and a second account on the same browser does not', async () => {
  const f = await load('resident', { user: student, out: ok });
  for (let i = 0; i < 3; i++) assert.equal((await f.post(ask(), { authorization: 'Bearer none' })).status, 200);
  for (let i = 0; i < 3; i++) assert.equal((await f.post(ask())).status, 200);
  student.email = 'other@test.dev'; try { assert.equal((await f.post(ask())).status, 429); } finally { student.email = 'student@test.dev'; }
});
test('retries are free only for questions really asked, and exam reading is for Chief, with one exam on Resident', async () => {
  const f = await load('resident', { user: student, out: ok }); let n = 0;
  await f.post(ask()); for (let i = 0; i < 12; i++) if ((await f.post(ask({ kind: 'retry' }))).status === 200) n++;
  assert.equal(n, 3);
  for (const [plan, want] of [['free', 402], ['pro', 200], ['chief', 200], ['chief_trial', 200]]) {
    const g = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan }] } });
    assert.equal((await g.post(ask({ kind: 'aux', feat: 'exam_read' }))).status, want, plan);
  }
});
test('Resident: one exam ever, its answers PDF and a re-read still work, and a second PDF is refused', async () => {
  const f = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan: 'pro' }] } }), read = (exam, feat = 'exam_read') => f.post(ask({ kind: 'aux', feat, exam })).then(r => r.status);
  assert.deepEqual([await read('k1', 'exam_parse'), await read('k1'), await read('k1', 'exam_answers'), await read('k2'), await read('k2', 'exam_parse'), await read('k1')], [200, 200, 200, 402, 402, 200]);
  f.DB.usage.forEach(r => { r.day = '2026-01-01'; }); assert.equal(await read('k3'), 402);   // months later it is still one
  f.DB.sr_profiles[0].plan = 'chief'; assert.equal(await read('k3'), 200);
});

test('an address made of wildcard signs is not an admin', async () => {
  student.email = '%@test.dev';
  try { const f = await load('resident', { user: student, out: ok, db: { sr_admins: [{ email: 'boss@test.dev' }] } }); let n = 0; for (let i = 0; i < 5; i++) if ((await f.post(ask())).status === 200) n++; assert.equal(n, 3); } finally { student.email = 'student@test.dev'; }
});
test('one visitor paging a lot does not lock out questions for everyone', async () => {
  const f = await load('resident', { user: null, out: ok });
  for (let i = 0; i < 450; i++) await f.post(ask({ kind: 'aux', feat: 'attending' }), { 'x-forwarded-for': '10.0.0.' + (i % 20) });
  assert.equal((await f.post(ask(), { 'x-forwarded-for': '10.0.1.1' })).status, 200);
});
test('paying twice: the older subscription is stopped, whichever message arrives first', async () => {
  for (const [first, want] of [['sub_new', 'sub_old'], ['sub_old', 'sub_new']]) {
    const gone = [], subs = { sub_old: 1, sub_new: 2 }, out = (u, o) => { const id = u.split('/').pop(); if (o.method === 'DELETE') gone.push(id); return Response.json({ id, status: 'active', created: subs[id], items: { data: [] } }); };
    const f = await load('sr-stripe', { out, db: { sr_profiles: [{ user_id: 'u1', plan: 'pro', stripe_customer: 'c0', stripe_sub: want }] } });
    const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { client_reference_id: 'u1', customer: 'c1', subscription: first } } }), t = Math.floor(Date.now() / 1000);
    assert.equal((await f.post(body, { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex') })).status, 200);
    assert.deepEqual(gone, ['sub_old']); assert.equal(f.DB.sr_profiles[0].stripe_sub, 'sub_new');
  }
});
