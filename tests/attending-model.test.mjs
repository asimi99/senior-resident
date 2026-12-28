// Attending pages: a monthly allowance on the bigger model, then the small one. Run with stand-ins for Supabase and Anthropic. Nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const js = stripTypeScriptTypes(readFileSync(new URL('../supabase/functions/resident/index.ts', import.meta.url), 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = globalThis.fakeClient;'));
const month = d => { const t = new Date(new Date().toLocaleDateString('en-CA', { timeZone: 'America/Winnipeg' }) + 'T12:00:00Z'); t.setUTCMonth(t.getUTCMonth() + d, 1); return t.toISOString().slice(0, 10); };
let turn = 0;
async function load({ env = {}, user = { id: 'u1', email: 'a@b.co' }, plan = null, admins = [], rows = [] } = {}) {
  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'America/Winnipeg' }), log = [], sent = [], asked = []; let handler;
  const all = { SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'anon', EARLY_DAILY: '1000', BETA: 'false', ...Object.fromEntries(['GUEST_DAY', 'GUESTS_DAY', 'FREE_DAY', 'FREE_MONTH', 'PRO_DAY', 'PRO_MONTH', 'CHIEF_DAY', 'CHIEF_MONTH', 'ALL_DAY', 'ALL_MONTH'].map(k => ['USD_' + k, '100000'])), ...env };
  globalThis.Deno = { env: { get: k => all[k] }, serve: f => { handler = f; } };
  globalThis.fakeClient = () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    rpc: async (_, { k, by = 1, d = today }) => { let r = rows.find(x => x.key === k && x.day === d); if (!r) rows.push(r = { key: k, day: d, n: 0 }); r.n = Math.max(0, r.n + by); return { data: r.n, error: null }; },
    from: table => {
      let hit = () => true, set = null; const and = f => { const h = hit; hit = r => h(r) && f(r); return q; };
      const found = () => table === 'usage' ? rows.filter(hit) : table === 'sr_admins' ? admins.map(email => ({ email })) : [];
      const q = { select: () => q, eq: (c, v) => and(r => r[c] === v), gte: (c, v) => and(r => r[c] >= v), like: () => q, limit: () => q, update: v => { set = v; return q; }, insert: async r => { log.push(r); },
        maybeSingle: async () => ({ data: table === 'sr_profiles' ? (plan ? { plan } : null) : found()[0] ?? null }),
        then: (a, b) => { const h = found(); if (set) h.forEach(r => Object.assign(r, set)); return Promise.resolve({ data: h, error: null }).then(a, b); } };
      return q;
    },
  });
  await import('data:text/javascript;base64,' + Buffer.from(js + '\n//att' + (++turn)).toString('base64'));
  const page = async (body = {}, status = 200) => {
    globalThis.fetch = async (_, o) => { const b = JSON.parse(o.body); sent.push(b.model); asked.push(b.messages.at(-1).content); return new Response(status === 200 ? 'data: {"type":"message_start","message":{"usage":{"input_tokens":1000000}}}\n' : 'down', { status }); };
    const res = await handler(new Request('http://x', { method: 'POST', headers: { authorization: 'Bearer ' + (user ? 'tok' : 'anon') }, body: JSON.stringify({ kind: 'aux', feat: 'attending', tier: 'default', dev: 'd1', input: 'why?', ...body }) }));
    await res.text(); await new Promise(r => setTimeout(r, 2)); return res.status;
  };
  return { page, log, sent, asked, rows };
}
const saved = globalThis.fetch; test.afterEach(() => { globalThis.fetch = saved; });
const S = 'claude-sonnet-5-5', H = 'claude-haiku-5-5';

test('attending: 300 pages a month on the bigger model, then the small one, and no page is refused', async () => {
  const f = await load(); for (let i = 0; i < 302; i++) assert.equal(await f.page(), 200);
  assert.deepEqual([f.sent.slice(0, 300).every(m => m === S), f.sent[300], f.sent[301]], [true, H, H]);
  assert.deepEqual([f.log[299].model, f.log[300].model, f.log[299].cost > f.log[300].cost], [S, H, true]);   // the usage log names the model that really answered
});
test('attending: last month does not count, and earlier days of this month do', async () => {
  const at = day => load({ env: { ATT_SONNET: '3' }, rows: [{ key: 'srp:u:u1', day, n: 3 }] });
  const old = await at(month(-1)); await old.page(); assert.deepEqual(old.sent, [S]);
  const now = await at(month(0)); await now.page(); assert.deepEqual(now.sent, [H]);
});
test('attending: every plan has the same allowance, and signed-out visitors are counted per browser', async () => {
  for (const plan of ['free', 'pro', 'chief']) { const f = await load({ env: { ATT_SONNET: '1', BILLING_LIVE: 'true' }, plan }); await f.page(); await f.page(); assert.deepEqual(f.sent, [S, H], plan); }
  const g = await load({ env: { ATT_SONNET: '1' }, user: null }); await g.page(); await g.page(); await g.page({ dev: 'd2' }); assert.deepEqual(g.sent, [S, H, S]);
});
test('attending: other calls keep their model, Exam Builder pages do not use the allowance, and the owner is never switched', async () => {
  const f = await load({ env: { ATT_SONNET: '1' } });
  for (const b of [{ tier: 'quick' }, {}, {}, { feat: 'followup' }, { feat: 'coach', kind: 'coach' }]) await f.page(b);
  assert.deepEqual(f.sent, [H, S, H, S, S]);
  const o = await load({ env: { ATT_SONNET: '1' }, admins: ['A@b.co'] }); await o.page(); await o.page(); assert.deepEqual(o.sent, [S, S]);
});
test('attending: a page the AI never answered is given back', async () => {
  const f = await load({ env: { ATT_SONNET: '1' } }); assert.equal(await f.page({}, 500), 502); await f.page(); await f.page();
  assert.deepEqual(f.sent, [S, S, H]);
});
test('attending: the small model is reminded not to give the answer away, and the bigger one gets the page as it was', async () => {
  const f = await load({ env: { ATT_SONNET: '1' } }); await f.page(); await f.page();
  assert.equal(f.asked[0], 'why?'); assert.match(f.asked[1], /^why\?\n\n\(Reminder for the attending/);
});
