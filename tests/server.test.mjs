// The Edge Functions themselves, run against a small in-memory database with stand-ins for Stripe and the AI. Nothing leaves the machine.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const day = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Winnipeg' });
let turn = 0;
async function load(name, { db = {}, env = {}, user = null, users = 1, out = () => new Response('', { status: 500 }) } = {}) {
  const DB = { usage: [], sr_profiles: [], sr_admins: [], sr_events: [], sr_trial_cards: [], ...db }, deleted = [];
  const from = t => {
    const f = [], rows = DB[t] = DB[t] || []; let op = '', val;
    const hit = () => rows.filter(r => f.every(x => x(r)));
    const run = () => { if (op === 'insert') rows.push(val); else if (op === 'update'){ const h = hit(); h.forEach(r => Object.assign(r, val)); return { data: h, error: null }; } else if (op === 'upsert') { const o = rows.find(r => r.user_id === val.user_id); o ? Object.assign(o, val) : rows.push(val); } return { data: hit(), count: hit().length, error: null }; };
    const q = { select: () => q, limit: () => q, eq: (k, v) => (f.push(r => r[k] === v), q), ilike: (k, v) => (f.push(r => r[k] === v), q), gte: (k, v) => (f.push(r => r[k] >= v), q), like: (k, v) => (f.push(r => r[k].startsWith(v.slice(0, -1))), q),
      insert: v => (op = 'insert', val = v, q), update: v => (op = 'update', val = v, q), upsert: v => (op = 'upsert', val = v, q), maybeSingle: async () => ({ data: hit()[0] || null, error: null }), then: (a, b) => Promise.resolve(run()).then(a, b) };
    return q;
  };
  const rpc = async (fn, a) => { const { k, by = 1, d = day() } = a; if (fn.startsWith('sr_creator_')) { (DB.creator = DB.creator || []).push([fn, a]); return { data: 'ok', error: DB.down ? { message: 'down' } : null }; } if (!['bump_usage', 'add_usage'].includes(fn)) return { data: null, error: { message: 'no such function' } }; let r = DB.usage.find(x => x.key === k && x.day === d); if (!r) DB.usage.push(r = { key: k, day: d, n: 0 }); r.n = Math.max(0, r.n + by); return { data: r.n, error: null }; };
  const vars = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'anon', BILLING_LIVE: 'true', BETA: 'false', STRIPE_SECRET_KEY: 'sk', STRIPE_WEBHOOK_SECRET: 'wh', ...env };
  let handler;
  globalThis.Deno = { env: { get: k => vars[k] }, serve: f => { handler = f; } };
  globalThis.fakeClient = () => ({ from, rpc, auth: { getUser: async t => ({ data: { user: t === 'tok' ? user : null } }), admin: { listUsers: async () => users === null ? { data: null, error: { message: 'down' } } : { data: { users: [], total: users }, error: null }, deleteUser: async id => { deleted.push(id); return {}; } } } });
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
test('one visitor making many side calls does not lock out questions for everyone', async () => {
  const f = await load('resident', { user: null, out: ok });
  for (let i = 0; i < 450; i++) await f.post(ask({ kind: 'aux', feat: 'split' }), { 'x-forwarded-for': '10.0.0.' + (i % 20) });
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

// money ceilings and call sizes
const spent = (tin, tout, seen = []) => (u, o) => { if (/anthropic/.test(u)) seen.push(JSON.parse(o.body)); return new Response('data: ' + JSON.stringify({ type: 'message_start', message: { usage: { input_tokens: tin, output_tokens: 1 } } }) + '\n\ndata: ' + JSON.stringify({ type: 'message_delta', usage: { output_tokens: tout } }) + '\n\n'); };
const purse = (f, k) => (f.DB.usage.find(r => r.key === k && r.day === day()) || { n: 0 }).n;
const paid = plan => ({ sr_profiles: [{ user_id: 'u1', plan }] });
const rest = () => new Promise(r => setTimeout(r, 30));

test('ceilings: a call is counted at what it really cost, and one that failed costs nothing', async () => {
  const f = await load('resident', { user: student, db: paid('pro'), out: spent(3411, 3133) });
  assert.equal((await f.post(ask())).status, 200); await rest();
  assert.deepEqual([purse(f, 'usd:u:u1'), purse(f, 'usd:all')], [382, 382]);   // 3.8 US cents
  const down = await load('resident', { user: student, db: paid('pro'), out: () => new Response('', { status: 529 }) });
  assert.equal((await down.post(ask())).status, 502); assert.equal(purse(down, 'usd:u:u1'), 0);
});
test('ceilings: a full day and a full month on every plan fit under them', async () => {
  for (const [plan, days, m] of [['free', 3, 30], ['pro', 20, 400], ['chief', 40, 550]]) {
    const f = await load('resident', { user: student, db: paid(plan), out: spent(3411, 3133) });
    const k = plan === 'free' ? null : 'usd:u:u1';
    if (k && day().slice(8) !== '01') f.DB.usage.push({ key: k, day: month('01'), n: (m - days) * 382 });
    for (let i = 0; i < days; i++) { assert.equal((await f.post(ask({ dev: 'd' + i }))).status, 200, plan + ' question ' + (i + 1)); await rest(); }
  }
});
test('ceilings: a person over the day or the month is stopped before the AI is called, and the question is given back', async () => {
  for (const [when, n, period] of [[day(), 30000, 'day'], [month('01'), 240000, 'month']]) {
    if (period === 'month' && when === day()) continue;
    const seen = [], f = await load('resident', { user: student, db: paid('pro'), out: spent(1, 1, seen) });
    f.DB.usage.push({ key: 'usd:u:u1', day: when, n });
    const r = await f.post(ask()); assert.deepEqual([r.status, r.headers.get('x-sr-period'), seen.length], [429, period, 0]);
    assert.equal(purse(f, 'srq:u:u1'), 0); assert.equal(purse(f, 'usd:u:u1'), period === 'day' ? n : 0);
  }
});
test('ceilings: many calls at once cannot slip past', async () => {
  const f = await load('resident', { user: student, db: paid('pro'), env: { USD_PRO_DAY: '0.25' }, out: spent(3411, 3133) });
  const s = await Promise.all(Array.from({ length: 12 }, (_, i) => f.post(ask({ dev: 'x' + i })).then(r => r.status)));
  assert.ok(s.filter(x => x === 200).length <= 2, String(s)); await rest();
  assert.ok(purse(f, 'usd:u:u1') <= 2500);
});
test('ceilings: 60 calls that finish at the same moment are all counted', async () => {
  const f = await load('resident', { user: student, db: paid('chief'), env: { USD_CHIEF_DAY: '999', USD_CHIEF_MONTH: '999' }, out: spent(3411, 3133) });
  const s = await Promise.all(Array.from({ length: 60 }, (_, i) => f.post(ask({ dev: 'y' + i })).then(r => r.status))); await rest();
  const ok = s.filter(x => x === 200).length; assert.ok(ok >= 40, String(ok));
  assert.deepEqual([purse(f, 'usd:u:u1'), purse(f, 'usd:all')], [ok * 382, ok * 382]);
});
test('ceilings: everyone together and all signed-out visitors have their own, and the owner is never stopped', async () => {
  const all = await load('resident', { user: student, db: paid('chief'), out: ok }); all.DB.usage.push({ key: 'usd:all', day: day(), n: 400000 });
  assert.equal((await all.post(ask())).status, 429);
  const g = await load('resident', { out: ok }); g.DB.usage.push({ key: 'usd:guests', day: day(), n: 100000 }); assert.equal((await g.post(ask())).status, 429);
  const s = await load('resident', { user: student, db: paid('pro'), out: ok }); s.DB.usage.push({ key: 'usd:guests', day: day(), n: 100000 }); assert.equal((await s.post(ask())).status, 200);
  const o = await load('resident', { user: student, db: { ...paid('free'), sr_admins: [{ email: student.email }] }, out: ok }); o.DB.usage.push({ key: 'usd:all', day: day(), n: 9e6 }, { key: 'usd:e:x', day: day(), n: 9e6 }); assert.equal((await o.post(ask())).status, 200);
});
test('ceilings: the shared one grows with sign-ups, stops at the top, and falls back when students cannot be counted', async () => {
  const code = async (n, o, when = day()) => { const f = await load('resident', { user: student, db: { sr_profiles: [] }, out: ok, ...o }); f.DB.usage.push({ key: 'usd:all', day: when, n: n * 10000 }); return (await f.post(ask())).status; };
  const beta = { BILLING_LIVE: 'false' }, high = { USD_TOP_DAY: '9999', USD_TOP_MONTH: '99999' };
  assert.deepEqual([await code(69, { users: 10, env: { ...beta, ...high } }), await code(70, { users: 10, env: { ...beta, ...high } })], [200, 429]);   // 10 x 6 + 10
  assert.deepEqual([await code(649, { users: 10, env: { ...beta, ...high, USD_ALL_DAY: '9999' } }), await code(650, { users: 10, env: { ...beta, ...high, USD_ALL_DAY: '9999' } })], [200, 429]);   // 10 x 34 + 310
  assert.deepEqual([await code(89, { users: 5000, env: beta }), await code(90, { users: 5000, env: beta })], [200, 429]);
  assert.deepEqual([await code(449, { users: 5000, env: { ...beta, USD_ALL_DAY: '9999' } }), await code(450, { users: 5000, env: { ...beta, USD_ALL_DAY: '9999' } })], [200, 429]);
  assert.deepEqual([await code(39, { users: null, env: beta }), await code(40, { users: null, env: beta })], [200, 429]);
  const mix = { users: 110, env: high, db: { sr_profiles: [...paid('pro').sr_profiles, ...Array.from({ length: 4 }, (_, i) => ({ user_id: 'c' + i, plan: 'chief' }))] } };
  assert.deepEqual([await code(78, mix), await code(79, mix)], [200, 429]);   // 1 x 3 + 4 x 6 + 105 x 0.4 + 10
});
test('ceilings: the owner hears once a day at 80% of the monthly top, and the student still gets an answer', async () => {
  const sent = [], f = await load('resident', { user: student, db: paid('pro'), env: { NTFY_TOPIC: 't', USD_ALL_DAY: '9999' }, out: (u, o) => { if (u.includes('ntfy')) { sent.push(JSON.parse(o.body).title); return new Response(''); } return ok(); } });
  f.DB.usage.push({ key: 'usd:all', day: day(), n: 3600000 });
  for (let i = 0; i < 2; i++) assert.equal((await f.post(ask({ dev: 'n' + i }))).status, 200);
  assert.deepEqual(sent, ['AI spending is at 80% of the monthly top']);
});
test('labels: a coach question under another name still counts, and unknown calls get the small model', async () => {
  const seen = [], f = await load('resident', { user: student, db: paid('free'), out: spent(1, 1, seen) });
  const coach = 'You are a clinical reasoning coach for a medical student. A stem';
  const codes = []; for (let i = 0; i < 5; i++) codes.push((await f.post(ask({ kind: 'aux', feat: 'other', input: coach, dev: 'z' + i }))).status);
  assert.deepEqual(codes, [200, 200, 200, 429, 429]);
  f.DB.sr_profiles[0].plan = 'pro'; seen.length = 0; for (const feat of ['other', 'anki', 'made-up', 'followup', 'morehelp', 'help']) await f.post(ask({ kind: 'aux', feat, tier: 'default' }));
  assert.deepEqual(seen.map(b => [b.model.split('-')[1], b.max_tokens]), [['haiku', 16000], ['haiku', 16000], ['haiku', 16000], ['sonnet', 3000], ['sonnet', 6000], ['sonnet', 4000]]);
});
test('sizes: huge calls are refused before anything is counted, and image occlusion is on Chief', async () => {
  const f = await load('resident', { user: student, db: paid('pro'), out: ok });
  assert.equal((await f.post(ask({ input: Array.from({ length: 20 }, (_, i) => ({ role: i % 2 ? 'user' : 'assistant', content: 'x'.repeat(30000) })) }))).status, 413); assert.equal(f.DB.usage.length, 0);
  assert.equal((await f.post(ask({ kind: 'aux', feat: 'occlusion' }))).status, 402);
  const c = await load('resident', { user: student, db: paid('chief'), out: ok }); assert.equal((await c.post(ask({ kind: 'aux', feat: 'occlusion' }))).status, 200);
});
test('thinking: only the owner can ask for less, and a setting changes it for coach questions alone', async () => {
  const run = async (o, body) => { const seen = [], f = await load('resident', { user: student, out: spent(1, 1, seen), ...o }); await f.post(ask(body)); return [seen[0].thinking, seen[0].output_config]; };
  const admin = { db: { sr_admins: [{ email: student.email }] } };
  assert.deepEqual(await run({ db: paid('pro') }, { effort: 'low' }), [undefined, undefined]);
  assert.deepEqual(await run(admin, { effort: 'low' }), [undefined, { effort: 'low' }]);
  assert.deepEqual(await run(admin, { effort: 'off' }), [{ type: 'between_tools' }, undefined]);
  assert.deepEqual(await run({ db: paid('pro'), env: { COACH_EFFORT: 'medium' } }, {}), [undefined, { effort: 'medium' }]);
  assert.deepEqual(await run({ db: paid('pro'), env: { COACH_EFFORT: 'medium' } }, { kind: 'aux', feat: 'morehelp' }), [undefined, undefined]);
});
test('saving: the fixed coach instructions go first and are kept for an hour, no word changes, and the cost counts the reread price', async () => {
  const fixed = 'You are a clinical reasoning coach for a medical student. Rules.', rest = '\n\nINPUT: 1 image(s) are attached.\nTyped question text from the student:\nA stem\n\nINPUT: again', seen = [];
  const reply = u => (url, o) => { seen.push(JSON.parse(o.body)); return new Response('data: ' + JSON.stringify({ type: 'message_start', message: { usage: u } }) + '\n\ndata: ' + JSON.stringify({ type: 'message_delta', usage: { output_tokens: 1000 } }) + '\n\n'); };
  const run = async (u, body = {}, o = {}) => { const f = await load('resident', { user: student, db: paid('pro'), out: reply(u), ...o }); await f.post(ask({ input: fixed + rest, ...body })); await new Promise(r => setTimeout(r, 20)); return f.DB.sr_events.at(-1); };
  const read = await run({ input_tokens: 1000, cache_read_input_tokens: 4000, cache_creation_input_tokens: 0 });
  const c = seen[0].messages[0].content;
  assert.deepEqual(c[0], { type: 'text', text: fixed, cache_control: { type: 'ephemeral', ttl: '1h' } }); assert.equal(c.map(b => b.text).join(''), fixed + rest);
  assert.equal(read.tin, 5000); assert.equal(read.cost, 0.0124);   // 1000 + 4000 * 0.05 in, 1000 out
  assert.equal((await run({ input_tokens: 1000, cache_read_input_tokens: 0, cache_creation_input_tokens: 4000 })).cost, 0.028);
  assert.equal((await run({ input_tokens: 5000 })).cost, 0.02);
  await run({ input_tokens: 1 }, { images: [{ media_type: 'image/png', data: 'aaaa' }] }); assert.deepEqual(seen.at(-1).messages[0].content.map(b => b.type), ['image', 'text']); assert.equal(seen.at(-1).messages[0].content[1].text, fixed + rest);
  await run({ input_tokens: 1 }, { kind: 'aux', feat: 'morehelp', input: 'Another prompt' }); assert.equal(seen.at(-1).messages[0].content, 'Another prompt');
  await run({ input_tokens: 1 }, {}, { env: { COACH_CACHE: 'off' } }); assert.equal(seen.at(-1).messages[0].content, fixed + rest);
});
test('Anki cards: a Free account has a few in total, a paid one is not counted, and a card the AI never wrote is given back', async () => {
  const card = () => ask({ kind: 'aux', feat: 'anki', tier: 'quick' }), k = 'srk:u:', used = f => f.DB.usage.filter(r => r.key.startsWith(k)).reduce((a, r) => a + r.n, 0);
  const free = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan: 'free' }] } });
  const got = []; for (let i = 0; i < 10; i++) got.push((await free.post(card())).status);
  assert.deepEqual(got, [...Array(8).fill(200), 402, 402]); assert.equal(used(free), 8);
  free.DB.usage.filter(r => r.key.startsWith(k)).forEach(r => { r.day = '2026-01-01'; });   // in total, not a day
  const r = await free.post(card()); assert.deepEqual([r.status, r.headers.get('x-sr-period')], [402, 'total']);
  const pro = await load('resident', { user: student, out: ok, db: { sr_profiles: [{ user_id: 'u1', plan: 'pro' }] } });
  for (let i = 0; i < 10; i++) assert.equal((await pro.post(card())).status, 200); assert.equal(used(pro), 0);
  const down = await load('resident', { user: student, db: { sr_profiles: [{ user_id: 'u1', plan: 'free' }] } });
  await down.post(card()); await new Promise(r => setTimeout(r, 20)); assert.equal(used(down), 0);
  const beta = await load('resident', { user: student, out: ok, env: { BILLING_LIVE: 'false' } });
  for (let i = 0; i < 10; i++) assert.equal((await beta.post(card())).status, 200);
});

test('Free and signed out: the attending, follow-ups and more help are refused before the AI is asked, paid plans and billing off are not', async () => {
  const code = async (o, feat) => { const seen = [], f = await load('resident', { out: spent(1, 1, seen), ...o }); const r = await f.post(ask({ kind: 'aux', feat })); return r.status === 402 ? 'pro_only' + seen.length : r.status; };
  for (const feat of ['attending', 'followup', 'morehelp']) {
    assert.equal(await code({ user: student, db: paid('free') }, feat), 'pro_only0', feat);
    assert.equal(await code({ user: null }, feat), 'pro_only0', feat);
    for (const p of ['trial', 'pro', 'chief_trial', 'chief']) assert.equal(await code({ user: student, db: paid(p) }, feat), 200, feat + ' ' + p);
    assert.equal(await code({ user: student, db: { ...paid('free'), sr_admins: [{ email: student.email }] } }, feat), 200);
    assert.equal(await code({ user: student, db: paid('free'), env: { BILLING_LIVE: 'false' } }, feat), 200);
  }
  assert.equal(await code({ user: student, db: paid('free') }, 'checkother'), 200);
});

test('one trial per account: a second card ends the new trial when the first did, and a repeated message changes nothing', async () => {
  const soon = Math.floor(Date.now() / 1000) + 3 * 86400, past = soon - 30 * 86400;
  for (const [firstEnd, want, plan] of [[past, 'now', 'pro'], [soon, String(soon), 'trial']]) {
    const subs = { s1: { id: 's1', status: 'trialing', created: 1, trial_end: firstEnd }, s2: { id: 's2', status: 'trialing', created: 2, trial_end: soon + 4 * 86400 } }, sent = []; let down = false;
    const out = (u, o) => { const id = u.split('/').pop(), b = subs[id]; if (o.method === 'POST') { if (down) return new Response('', { status: 500 }); const v = new URLSearchParams(o.body).get('trial_end'); sent.push([id, v]); if (v === 'now') b.status = 'active'; else b.trial_end = Number(v); } if (o.method === 'DELETE') b.status = 'canceled'; return Response.json({ ...b, items: { data: [{ current_period_end: 2e9 }] } }); };
    const f = await load('sr-stripe', { out });
    const buy = (sub, uid = 'u1') => { const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { client_reference_id: uid, customer: 'c_' + sub, subscription: sub } } }), t = Math.floor(Date.now() / 1000); return f.post(body, { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex') }).then(r => r.status); };
    assert.equal(await buy('s1'), 200); assert.equal(await buy('s1'), 200); assert.deepEqual(sent, []); assert.equal(f.DB.sr_profiles[0].plan, 'trial');
    if (firstEnd === past) subs.s1.status = 'canceled';
    down = true; assert.equal(await buy('s2'), 500); down = false;   // Stripe sends it again
    assert.equal(await buy('s2'), 200); assert.deepEqual(sent, [['s2', want]]);
    assert.deepEqual([f.DB.sr_profiles[0].plan, f.DB.sr_profiles[0].stripe_sub], [plan, 's2']);
    assert.equal(await buy('s2'), 200); assert.equal(subs.s2.status, want === 'now' ? 'active' : 'trialing');
    subs.s3 = { id: 's3', status: 'trialing', created: 3, trial_end: soon }; assert.equal(await buy('s3', 'u2'), 200); assert.equal(subs.s3.status, 'trialing');   // someone else keeps theirs
  }
});

test('webhook: a payment message that fails opens one ticket an hour, and Stripe still hears the failure', async () => {
  const f = await load('sr-stripe', { out: () => new Response('', { status: 500 }) });
  const send = secret => { const body = JSON.stringify({ type: 'checkout.session.completed', data: { object: { client_reference_id: 'u1', customer: 'c', subscription: 's' } } }), t = Math.floor(Date.now() / 1000);
    return f.post(body, { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', secret).update(t + '.' + body).digest('hex') }); };
  assert.equal((await send('wh')).status, 500);
  assert.equal(f.DB.sr_feedback.length, 1); const row = f.DB.sr_feedback[0];
  assert.equal(row.meta.source, 'error'); assert.equal(row.meta.feature, 'payment'); assert.match(row.body, /could not be used \(stripe\)/);
  row['meta->>tag'] = row.meta.tag; assert.equal((await send('wh')).status, 500); assert.equal(f.DB.sr_feedback.length, 1);
  assert.equal((await send('wrong')).status, 400); assert.equal(f.DB.sr_feedback.length, 2);
  assert.equal((await f.post('{}')).status, 400); assert.equal(f.DB.sr_feedback.length, 2);   // a stranger with no signature is not worth a ticket
});

test("webhook: a creator's code, each payment and a refund reach the database, and a failed write is sent again", async () => {
  const sub = { id: 's', status: 'trialing', created: 1, items: { data: [{ price: { id: 'price_chief' } }] }, discounts: [{ promotion_code: 'promo_old' }] };
  const f = await load('sr-stripe', { env: { CHIEF_PRICE_ID: 'price_chief' }, out: () => new Response(JSON.stringify(sub)) });
  const send = async (type, object) => { const body = JSON.stringify({ type, data: { object } }), t = Math.floor(Date.now() / 1000); return (await f.post(body, { 'stripe-signature': 't=' + t + ',v1=' + createHmac('sha256', 'wh').update(t + '.' + body).digest('hex') })).status; };
  const buy = { client_reference_id: 'u1', customer: 'c', subscription: 's' }, last = () => (f.DB.creator || []).at(-1);
  assert.equal(await send('checkout.session.completed', { ...buy, discounts: [] }), 200); assert.equal(last(), undefined);
  assert.equal(await send('checkout.session.completed', { ...buy, discounts: [{ coupon: null, promotion_code: 'promo_1' }] }), 200);
  assert.deepEqual(last(), ['sr_creator_use', { p_promo: 'promo_1', p_sub: 's', p_cus: 'c', p_plan: 'chief', p_uid: 'u1' }]);
  assert.equal(await send('checkout.session.completed', buy), 200); assert.equal(last()[1].p_promo, 'promo_old');
  const inv = { id: 'in_1', customer: 'c', currency: 'usd', created: 1800000000, amount_paid: 2400, status_transitions: { paid_at: 1800000100 }, parent: { subscription_details: { subscription: 's' } } };
  assert.equal(await send('invoice.paid', inv), 200);
  assert.deepEqual(last(), ['sr_creator_paid', { p_inv: 'in_1', p_sub: 's', p_cus: 'c', p_amount: 2400, p_cur: 'usd', p_at: new Date(18000001e5).toISOString() }]);
  const n = f.DB.creator.length; assert.equal(await send('invoice.paid', { ...inv, amount_paid: 0 }), 200); assert.equal(f.DB.creator.length, n);   // the $0 bill that starts a trial
  assert.equal(await send('charge.refunded', { customer: 'c', amount: 2400, amount_refunded: 2400, created: 1800000100 }), 200); assert.equal(last()[0], 'sr_creator_refund');
  f.DB.down = true; assert.equal(await send('invoice.paid', inv), 500);
});
