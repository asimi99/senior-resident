// The video part of the "resident" function, run here with stand-ins for Supabase and Google. Nothing leaves the machine.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';

const src = readFileSync(new URL('../supabase/functions/resident/index.ts', import.meta.url), 'utf8').replace(/^import \{ createClient \}.*$/m, 'const createClient = globalThis.fakeClient;');
const js = stripTypeScriptTypes(src);
let turn = 0;
async function load(env = {}, user = null, plan = null) {
  const counts = {}, log = [], sent = []; let handler;
  const all = { GEMINI_API_KEY: 'test', SUPABASE_URL: 'x', SUPABASE_SERVICE_ROLE_KEY: 'x', SUPABASE_ANON_KEY: 'anon', ...env };
  globalThis.Deno = { env: { get: k => all[k] }, serve: f => { handler = f; } };
  globalThis.fakeClient = () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    rpc: async (_, { k, by = 1 }) => ({ data: counts[k] = Math.max(0, (counts[k] || 0) + by), error: null }),
    from: table => {
      let key = '', set = null;
      const q = { select: () => q, eq: (c, v) => { if (c === 'key') key = v; return q; }, ilike: () => q, like: () => q, gte: () => q, limit: () => q,
        maybeSingle: async () => ({ data: table === 'usage' ? { n: counts[key] || 0 } : table === 'sr_profiles' && plan ? { plan } : null }), update: v => { set = v; return q; },
        insert: async r => { log.push(r); }, then: (a, b) => { if (set) counts[key] = set.n; return Promise.resolve({ data: key ? [{ day: new Date().toLocaleDateString('en-CA', { timeZone: 'America/Winnipeg' }), n: counts[key] || 0 }] : [], error: null }).then(a, b); } };
      return q;
    },
  });
  await import('data:text/javascript;base64,' + Buffer.from(js + '\n//' + (++turn)).toString('base64'));
  const ask = async (body, google) => {
    globalThis.fetch = async (url, o) => { sent.push({ url: String(url), headers: o.headers, body: JSON.parse(o.body) }); return google(); };
    const res = await handler(new Request('http://x', { method: 'POST', headers: { authorization: 'Bearer ' + (user ? 'tok' : 'anon') }, body: JSON.stringify({ kind: 'aux', feat: 'video', dev: 'd1', video: { id: 'abcdefghijk', from: 0 }, ask: 'Make slides', ...body }) }));
    return { status: res.status, text: await res.text() };
  };
  return { ask, log, sent, counts };
}
const sse = (...evs) => () => new Response(evs.map(e => 'data: ' + JSON.stringify(e) + '\r\n\r\n').join(''));
const say = (text, finishReason) => ({ candidates: [{ content: { parts: [{ text }] }, finishReason }], usageMetadata: { promptTokenCount: 1000000, candidatesTokenCount: 100000 } });
const saved = globalThis.fetch; test.afterEach(() => { globalThis.fetch = saved; });

test('video: Google is given the link once, and its answer reaches the app in the form it reads', async () => {
  const f = await load({}, { id: 'u1', email: 'a@b.co' });
  const r = await f.ask({}, sse(say('one '), say('two', 'STOP')));
  assert.equal(r.status, 200);
  assert.deepEqual([...r.text.matchAll(/"text":"([^"]*)"/g)].map(m => m[1]), ['one ', 'two']);
  assert.match(r.text, /^event: ping/); assert.match(r.text, /"stop_reason":"end_turn"[\s\S]*message_stop/);
  assert.equal(f.sent.length, 1);
  assert.equal(f.sent[0].body.contents[0].parts[0].fileData.fileUri, 'https://www.youtube.com/watch?v=abcdefghijk');
  assert.ok(!f.sent[0].url.includes('test') && f.sent[0].headers['x-goog-api-key'] === 'test');   // the key is never in the address
  for (let i = 0; i < 40 && !f.log.length; i++) await new Promise(ok => setTimeout(ok, 5));   // the usage row is written just after the answer ends
  assert.deepEqual([f.log.length, f.log[0].feature, f.log[0].cost, f.log[0].ok], [1, 'video', 0.55, true]);
});

test('video: a cut answer, a private video, a block and a broken stream are told apart', async () => {
  const f = await load({ BILLING_LIVE: 'true' }, { id: 'u1', email: 'a@b.co' }, 'chief');
  assert.match((await f.ask({}, sse(say('x', 'MAX_TOKENS')))).text, /max_tokens/);
  assert.match((await f.ask({}, () => new Response('no', { status: 403 }))).text, /video_unavailable/);
  assert.match((await f.ask({}, () => new Response('API key not valid', { status: 400 }))).text, /"type":"upstream"/);
  assert.match((await f.ask({}, sse({ promptFeedback: { blockReason: 'SAFETY' } }))).text, /blocked/);
  assert.ok(!/message_stop|"error"/.test((await f.ask({}, sse(say('x')))).text));   // no ending: the app sees a cut-off and carries on
});

test('video: free gets none, Resident an hour a video, Chief any length, and a refused video never reaches Google', async () => {
  const ok = sse(say('x', 'STOP')), user = { id: 'u1', email: 'a@b.co' }, live = { BILLING_LIVE: 'true' };
  const of = (len, from = 0) => ({ video: { id: 'abcdefghijk', from, len } }), run = async (f, ...asks) => { const out = []; for (const a of asks) out.push((await f.ask(a, ok)).status); return [...out, f.sent.length]; };
  assert.deepEqual(await run(await load(), of(60), { dev: '' }), [403, 403, 0]);
  assert.deepEqual(await run(await load(live), of(60)), [403, 0]);
  assert.deepEqual(await run(await load(live, user, 'free'), of(60)), [402, 0]);
  const pro = await load(live, user, 'pro');
  assert.match((await pro.ask(of(3660), ok)).text, /too_long/);
  assert.deepEqual(await run(pro, of(11559), of(0), of('x'), of(3659), of(60), of(60), of(60), of(60, 30)), [402, 400, 400, 200, 200, 200, 429, 200, 4]);   // refused ones do not use up the day, and carrying on is not a second video
  assert.deepEqual(await run(await load(live, user, 'chief'), ...Array(7).fill(of(11559))), [200, 200, 200, 200, 200, 200, 429, 6]);
  assert.deepEqual(await run(await load({}, user), ...Array(4).fill(of(11559))), [200, 200, 200, 429, 3]);   // before billing: any length, 3 a day
  assert.deepEqual(await run(await load({ VIDEO_ALL_DAILY: '0' }, user), of(60)), [429, 0]);
  assert.deepEqual(await run(await load({}, user), { video: { id: '../../x' } }), [400, 0]);
  assert.deepEqual(await run(await load({ GEMINI_API_KEY: '' }, user), of(60)), [503, 0]);
});
test('video: one that gave no slides does not use up the day, one that did always counts', async () => {
  const f = await load({ BILLING_LIVE: 'true' }, { id: 'u1', email: 'a@b.co', email_confirmed_at: '2026-01-01', app_metadata: { provider: 'google' } }, 'chief'), n = () => [f.counts[Object.keys(f.counts).find(k => /^srv:(?!all)/.test(k))], f.counts['srv:all']];
  const out = []; for (const g of [() => new Response('no', { status: 403 }), () => new Response('down', { status: 500 }), sse({ promptFeedback: { blockReason: 'X' }, usageMetadata: { promptTokenCount: 9 } }), sse(say('x', 'STOP'))]) { await f.ask({ video: { id: 'abcdefghijk', from: 0, len: 60 } }, g); await new Promise(r => setTimeout(r, 5)); out.push(n().join()); }
  assert.deepEqual(out, ['0,0', '0,0', '0,1', '1,2']);
});
test('video: a long one in parts counts as one video, and a part is never longer than 30 minutes', async () => {
  const ok = sse(say('x', 'STOP')), user = { id: 'u1', email: 'a@b.co' }, live = { BILLING_LIVE: 'true' };
  const part = (a, b, from = 0) => ({ video: { id: 'abcdefghijk', from, len: 11559, a, b } });
  const c = await load(live, user, 'chief'), n = k => c.counts[Object.keys(c.counts).find(x => x.startsWith(k))] || 0;
  for (let k = 0; k < 7; k++) assert.equal((await c.ask(part(k * 1651, (k + 1) * 1651), ok)).status, 200);
  assert.equal((await c.ask(part(0, 1651, 1), ok)).status, 200);   // the first part again
  assert.deepEqual([n('srv:u'), n('srvp:'), n('srv:all'), n('srvh:')], [1, 7, 1, 193]);
  assert.deepEqual(c.sent[1].body.contents[0].parts[0].videoMetadata, { fps: 0.2, startOffset: '1651s', endOffset: '3302s' });
  assert.equal((await c.ask(part(0, 1801), ok)).status, 400); assert.equal(c.sent.length, 8);
  c.counts[Object.keys(c.counts).find(x => x.startsWith('srvp:'))] = 72; assert.equal((await c.ask(part(1651, 3302), ok)).status, 429);
  const pro = await load(live, user, 'pro');   // a false length does not open the rest of a long video on Resident
  assert.match((await pro.ask({ video: { id: 'abcdefghijk', from: 0, len: 60, a: 3600, b: 5400 } }, ok)).text, /too_long/); assert.equal(pro.sent.length, 0);
});
test('video: Resident gets 20 hours a month and Chief 60, and carrying on or a failed video costs none', async () => {
  const ok = sse(say('x', 'STOP')), user = { id: 'u1', email: 'a@b.co' }, of = (len, from = 0) => ({ video: { id: 'abcdefghijk', from, len } }), H = 'srvh:u:u1';
  for (const [plan, hours] of [['pro', 20], ['chief', 60]]) {
    const f = await load({ BILLING_LIVE: 'true' }, user, plan);
    f.counts[H] = hours * 60 - 1; assert.equal((await f.ask(of(3000), ok)).status, 200, plan);   // the one that crosses the line still goes through
    assert.equal(f.counts[H], hours * 60 + 49);
    const r = await f.ask(of(60), ok); assert.deepEqual([r.status, r.text, f.sent.length], [429, 'video_hours', 1]);
    assert.equal((await f.ask(of(60, 30), ok)).status, 200);   // finishing a slide set that stopped early
    assert.equal(f.counts[H], hours * 60 + 49);
  }
  const c = await load({ BILLING_LIVE: 'true' }, user, 'chief');
  await c.ask(of(0), ok); assert.equal(c.counts[H], 60);   // no length read: counts as an hour
  await c.ask(of(1800), () => new Response('no', { status: 403 })); await new Promise(r => setTimeout(r, 5)); assert.equal(c.counts[H], 60);
  const beta = await load({}, user); beta.counts[H] = 3600; assert.equal((await beta.ask(of(60), ok)).status, 429);   // before billing, everyone has what Chief has
});

test('video preview: free and signed out get one slide from the opening minutes, three a day, whatever the app asks for', async () => {
  const two = '{"t":"0:05","h":"Gout","b":["Needle crystals"],"k":""}\n{"t":"1:00","h":"Pseudogout","b":["Rhomboid crystals"]}\n', small = (text, end) => ({ ...say(text, end), usageMetadata: { promptTokenCount: 7000, candidatesTokenCount: 300 } }), ok = sse(small(two.slice(0, 30)), small(two.slice(30), 'STOP'));
  const peek = (id = 'abcdefghijk', more = {}) => ({ video: { id, peek: 1, len: 11559, ...more }, ask: 'Write every slide' }), live = { BILLING_LIVE: 'true' }, rest = () => new Promise(r => setTimeout(r, 5));
  for (const user of [null, { id: 'u1', email: 'a@b.co' }]) {
    const f = await load(live, user, user && 'free');
    const r = await f.ask(peek(undefined, { a: 1800, b: 3600, from: 9 }), ok), g = f.sent[0].body;
    assert.equal(r.status, 200); assert.match(r.text, /Gout/); assert.doesNotMatch(r.text, /Pseudogout/); assert.match(r.text, /message_stop/);
    assert.deepEqual(g.contents[0].parts[0].videoMetadata, { fps: 0.2, startOffset: '0s', endOffset: '180s' });
    assert.doesNotMatch(g.contents[0].parts[1].text, /every slide/); assert.equal(g.generationConfig.maxOutputTokens, 800);
    await rest(); assert.match((await f.ask(peek(), sse(small('nothing here', 'STOP')))).text, /message_stop/); await rest();   // no slide, so no preview used
    await f.ask(peek(), () => new Response('no', { status: 403 })); await rest();
    assert.equal((await f.ask(peek('bbbbbbbbbbb', { len: 60 }), ok)).status, 200); assert.equal(f.sent.at(-1).body.contents[0].parts[0].videoMetadata.endOffset, '60s');
    assert.equal((await f.ask(peek('ccccccccccc'), ok)).status, 200); await rest();
    const n = f.sent.length, no = await f.ask(peek('ddddddddddd'), ok); assert.deepEqual([no.status, no.text, f.sent.length], [429, 'peek_limit', n]);
    if (user) assert.equal((await f.ask({ ...peek('eeeeeeeeeee'), dev: 'another' }, ok)).status, 429);   // a new browser does not reset the account
    assert.equal((await f.ask({ video: { id: 'abcdefghijk', from: 0, len: 60 } }, ok)).status, user ? 402 : 403);   // the full set stays paid
  }
  const none = await load({ ...live, VIDEO_PEEK_ALL: '0' }); assert.deepEqual([(await none.ask(peek(), ok)).status, none.sent.length], [429, 0]);
  const net = await load(live); let last; for (let k = 0; k < 31; k++) { last = await net.ask({ ...peek(), dev: 'x' + k }, ok); await rest(); } assert.deepEqual([last.status, net.sent.length], [429, 30]);   // one network
  assert.equal((await net.ask({ ...peek(), dev: '' }, ok)).status, 403);
});
