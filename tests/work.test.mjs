// Statistics, takeaways and video slides follow the account. Two browsers share one stand-in database. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });

const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
/* sr_work the way PostgREST serves it. jsonb hands keys back in its own order, so they are shuffled here too */
const flip = v => Array.isArray(v) ? v.map(flip) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().reverse().map(k => [k, flip(v[k])])) : v;
function table() {
  const rows = new Map(), db = { rows, down: false, loseAnswer: false, writes: 0, tick: 0 };
  const stamp = () => new Date(Date.UTC(2026, 11, 28) + ++db.tick).toISOString().replace('Z', '000+00:00');
  db.handle = r => {
    const q = r.request(), u = new URL(q.url()), p = u.searchParams, m = q.method();
    if (db.down) return r.fulfill({ status: 503, headers: cors, json: { message: 'down' } });
    const eq = k => p.get(k)?.replace(/^eq\./, ''), id = p.get('id'), ids = id?.startsWith('in.') ? id.slice(4, -1).split(',').map(x => x.replace(/"/g, '')) : id ? [eq('id')] : [...rows.keys()];
    const hit = ids.filter(i => rows.has(i) && (!p.get('updated_at') || rows.get(i).updated_at === eq('updated_at')));
    if (m === 'GET') return r.fulfill({ headers: cors, json: hit.map(i => ({ id: i, ...rows.get(i) })) });
    if (m === 'DELETE') { hit.forEach(i => rows.delete(i)); return r.fulfill({ status: 204, headers: cors }); }
    const b = q.postDataJSON(); db.writes++;
    let out = [];
    if (m === 'POST') { if (rows.has(b.id)) return r.fulfill({ status: 409, headers: cors, json: { code: '23505', message: 'dup' } }); rows.set(b.id, { data: flip(b.data), updated_at: stamp() }); out = [b.id]; }
    else { hit.forEach(i => rows.set(i, { data: flip(b.data), updated_at: stamp() })); out = hit; }
    if (db.loseAnswer && out[0] === 'stats') { db.loseAnswer = false; return r.abort(); }
    return r.fulfill({ status: 200, headers: cors, json: out.map(i => ({ id: i, updated_at: rows.get(i).updated_at })) });
  };
  return db;
}
async function device(db, { told = true } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 } }); ctx.setDefaultTimeout(5000);
  const user = { id: 'u1', aud: 'authenticated', email: 's@test.dev', created_at: '2026-12-01T00:00:00Z', user_metadata: { full_name: 'Sam Test' }, app_metadata: {} }, exp = Math.floor(Date.now() / 1000) + 9e4;
  const session = JSON.stringify({ access_token: b64({ alg: 'HS256' }) + '.' + b64({ sub: 'u1', exp }) + '.x', refresh_token: 'r', token_type: 'bearer', expires_in: 9e4, expires_at: exp, user });
  await ctx.route(u => !u.toString().startsWith(srv.url), r => {
    const u = r.request().url();
    if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (/rest\/v1\/sr_work/.test(u)) return db.handle(r);
    if (/rest\/v1\//.test(u)) return r.fulfill({ headers: cors, json: [] });
    if (/auth\/v1\/logout/.test(u)) return r.fulfill({ status: 204, headers: cors });
    if (/auth\/v1\/user/.test(u)) return r.fulfill({ headers: cors, json: user });
    return r.abort();
  });
  const page = await ctx.newPage(), errors = []; page.on('pageerror', e => errors.push(e.message));
  await page.goto(srv.url + '/404.html');
  const signIn = async () => { await page.evaluate(([s, t]) => { localStorage.setItem('sb-ldvuigiqzloupwpfucfh-auth-token', s); if (t) localStorage.setItem('sr_work_ok', '"u1"'); }, [session, told]); await page.goto(srv.url + '/app/#stats'); await page.reload(); await page.waitForFunction(() => SR.user); };
  await signIn();
  const sync = () => page.evaluate(() => workSync());
  const finish = (id, slip) => page.evaluate(([id, slip]) => { saveDone({ id, title: 'Title ' + id, src: '', num: '', tries: 1, steps: [{ skill: 'management', q: 'SECRET STEP', opts: [{ t: 'SECRET CHOICE' }, { t: 'x' }] }], st: { first: { 0: slip ? 'bad' : 'good' }, pick1: { 0: 0 } }, reveal: { topic: 'Cardiology', pearl: 'Rule ' + id, trap: 't', headline: 'h' } }); }, [id, slip]);
  const seen = () => page.evaluate(() => ({ done: stats.done, first: stats.first, n: (stats.skills.management || {}).n || 0, hist: hist.map(h => h.id).sort(), pearls: pearls.length, vids: vids.map(v => v.id) }));
  return { ctx, page, errors, sync, finish, seen, signIn };
}
const video = (page, id, ts, n = 2) => page.evaluate(([id, ts, n]) => { vids.unshift({ id, title: 'V ' + id, ts, s: Array.from({ length: n }, (_, i) => ({ t: i * 10, h: 'Slide ' + i })) }); vdSave(); }, [id, ts, n]);

test('two devices add up, however often they save', async () => {
  const db = table(), a = await device(db), b = await device(db);
  await a.finish('a1'); await a.finish('a2', true); await b.finish('b1');
  assert.equal(await a.sync(), true); assert.equal(await b.sync(), true); assert.equal(await a.sync(), true);
  await a.finish('a3'); await b.finish('b2', true);
  assert.deepEqual((await Promise.all([a.sync(), b.sync()])), [true, true]);   // both at the same moment
  await a.sync(); await b.sync(); await a.sync();
  const want = { done: 5, first: 3, n: 5, hist: ['a1', 'a2', 'a3', 'b1', 'b2'], pearls: 5, vids: [] };
  assert.deepEqual(await a.seen(), want); assert.deepEqual(await b.seen(), want);
  const w = db.writes; await a.sync(); await b.sync(); await a.sync(); assert.equal(db.writes, w, 'nothing new, nothing written');
  assert.deepEqual([...a.errors, ...b.errors], []); await a.ctx.close(); await b.ctx.close();
});
test('signing out and back in brings everything back, and no question text reaches the account', async () => {
  const db = table(), a = await device(db); await a.finish('a1', true); await video(a.page, 'aaaaaaaaaaa', 5);
  const was = await a.seen();
  await a.page.evaluate(() => signOutAsk()); await a.page.waitForFunction(() => !SR.user && !localStorage.getItem('sr_stats_v1'));
  assert.doesNotMatch(JSON.stringify([...db.rows]), /SECRET/);
  assert.deepEqual(db.rows.get('miss').data[0].slips, [{ k: 'management' }]);
  await a.page.waitForLoadState('load'); await a.page.waitForFunction(() => stats.done === 0);
  await a.signIn(); await a.page.waitForFunction(() => stats.done === 1 && vids.length === 1);
  assert.deepEqual(await a.seen(), was); await a.ctx.close();
});
test('a save whose answer was lost is not counted twice', async () => {
  const db = table(), a = await device(db); await a.finish('a1'); await a.sync(); await a.finish('a2');
  db.loseAnswer = true; assert.equal(await a.sync(), false);
  await a.finish('a3'); assert.equal(await a.sync(), true);
  assert.equal((await a.seen()).done, 3); assert.equal(db.rows.get('stats').data.done, 3); await a.ctx.close();
});
test('an account that cannot be reached keeps the work here and says so at sign-out', async () => {
  const db = table(), a = await device(db); await a.finish('a1'); db.down = true;
  await a.page.evaluate(() => signOutAsk()); await a.page.waitForSelector('text=not saved yet');
  assert.equal((await a.seen()).done, 1); assert.ok(await a.page.evaluate(() => !!SR.user));
  db.down = false; await a.page.click('.sheet [data-act=signoutgo]'); await a.page.waitForFunction(() => !SR.user);
  assert.equal(db.rows.get('stats').data.done, 1); await a.ctx.close();
});
test('videos: made on one device, removed on the other, and one this browser had no room for stays on the account', async () => {
  const db = table(), a = await device(db), b = await device(db);
  await video(a.page, 'aaaaaaaaaaa', 5); await video(a.page, 'bbbbbbbbbbb', 6); await a.sync(); await b.sync();
  assert.deepEqual((await b.seen()).vids, ['bbbbbbbbbbb', 'aaaaaaaaaaa']);
  await b.page.evaluate(() => { wkGone('aaaaaaaaaaa', true); vids = vids.filter(v => v.id !== 'aaaaaaaaaaa'); vdSave(); });
  await b.sync(); await a.sync();
  assert.deepEqual((await a.seen()).vids, ['bbbbbbbbbbb']); assert.equal(db.rows.has('vid:aaaaaaaaaaa'), false);
  await b.page.evaluate(() => { vids.pop(); vdSave(); }); await b.sync(); await a.sync();
  assert.deepEqual((await a.seen()).vids, ['bbbbbbbbbbb']); assert.ok(db.rows.has('vid:bbbbbbbbbbb'));
  await a.ctx.close(); await b.ctx.close();
});
test('the notice comes first: nothing is saved until it is closed, and once is enough for every device', async () => {
  const db = table(), a = await device(db, { told: false }); await a.finish('a1'); await a.sync();
  assert.equal(db.writes, 0); await a.page.waitForSelector('#srWork');
  if (process.env.SHOT) await a.page.screenshot({ path: process.env.SHOT });
  await a.page.click('[data-wk=ok]'); await a.page.waitForFunction(() => !document.getElementById('srWork')); await a.sync();
  assert.equal(db.rows.get('stats').data.done, 1);
  const b = await device(db, { told: false }); await b.sync();
  assert.equal(await b.page.locator('#srWork').count(), 0); assert.equal((await b.seen()).done, 1);
  await a.ctx.close(); await b.ctx.close();
});
