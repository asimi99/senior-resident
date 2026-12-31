// What the app reports by itself when something breaks on our side, and what it keeps quiet about. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let srv, browser;
before(async () => { srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}); });
after(async () => { await browser?.close(); srv?.close(); });
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
async function open(path = '/app/', answer = () => null) {
  const ctx = await browser.newContext(), tickets = [], errors = [];
  await ctx.route(u => !u.toString().startsWith(srv.url), r => {
    const q = r.request(), u = q.url();
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: cors });
    if (/rest\/v1\/sr_feedback/.test(u)) { tickets.push(q.postDataJSON()); return r.fulfill({ status: 201, headers: cors }); }
    const a = answer(u); return a ? r.fulfill({ headers: cors, ...a }) : r.abort();
  });
  const page = await ctx.newPage(); page.on('pageerror', e => errors.push(e.message));
  await page.goto(srv.url + path, { waitUntil: 'load' }); await page.waitForTimeout(300);
  const said = async () => { await page.waitForTimeout(200); return tickets.splice(0).map(t => t.meta.feature + ' | ' + t.body); };
  return { ctx, page, tickets, errors, said };
}

test('sign-up, sign-in and codes: our faults are reported, a student mistake is not', async () => {
  let reply; const a = await open('/app/', u => /auth\/v1/.test(u) ? reply : null);
  const fresh = () => a.page.evaluate(() => localStorage.removeItem('sr_failed'));
  const up = () => a.page.evaluate(() => SR.signUp('sam@test.dev', 'secret-pass', 'Sam').then(r => r.error.message));
  reply = { status: 429, json: { code: 429, error_code: 'over_email_send_rate_limit', msg: 'email rate limit exceeded' } }; await up();
  assert.deepEqual(await a.said(), ['signup | Automatic ticket: Sign-up failed: email rate limit exceeded']);
  await up(); assert.deepEqual(await a.said(), []);   // once an hour from one browser
  await fresh(); reply = { status: 500, json: { code: 500, msg: 'Error sending confirmation email' } }; await up();
  const t = (await a.page.waitForTimeout(200), a.tickets.splice(0)); assert.equal(t.length, 1); assert.equal(t[0].email, 'sam@test.dev'); assert.equal(t[0].kind, 'error'); assert.equal(t[0].meta.source, 'error'); assert.ok(!JSON.stringify(t).includes('secret-pass'));
  for (const m of ['User already registered', 'Password should be at least 6 characters', 'Invalid login credentials']) { await fresh(); reply = { status: 400, json: { msg: m } }; await up(); }
  await fresh(); reply = null; await up();   // no connection
  assert.deepEqual(await a.said(), []);
  // the code screen, through its own buttons
  await a.page.evaluate(() => { confirmFor = 'sam@test.dev'; view = 'account'; renderAll(); });
  await a.page.fill('#cfc', '123456'); reply = { status: 403, json: { error_code: 'otp_expired', msg: 'Token has expired or is invalid' } };
  await a.page.click('#codeform button[type="submit"]'); assert.deepEqual(await a.said(), []);
  reply = { status: 500, json: { msg: 'Error sending confirmation email' } }; await a.page.click('[data-act="recode"]');
  assert.deepEqual(await a.said(), ['code | Automatic ticket: Sending a sign-up code failed: Error sending confirmation email']);
  assert.deepEqual(a.errors, []); await a.ctx.close();
});

test('AI calls: a refusal or an answer that breaks off is reported, limits and dropped connections are not', async () => {
  let reply; const a = await open('/app/', u => /functions\/v1/.test(u) ? reply : null);
  const call = feat => a.page.evaluate(f => { localStorage.removeItem('sr_failed'); return sample('SECRET QUESTION', { feat: f }).then(() => 'ok', e => e.code); }, feat);
  const sse = s => ({ status: 200, contentType: 'text/event-stream', body: s });
  reply = { status: 502, body: 'upstream 429' }; assert.equal(await call('anki'), 'upstream_error'); assert.deepEqual(await a.said(), ['anki | Automatic ticket: status 502 upstream 429']);
  reply = sse('event: error\ndata: {"type":"error","error":{"type":"overloaded_error"}}\n\n'); await call('coach'); assert.deepEqual(await a.said(), ['coach | Automatic ticket: overloaded_error']);
  reply = { status: 500, body: 'usage' }; await call('video'); assert.deepEqual(await a.said(), ['video | Automatic ticket: status 500 usage']);
  for (reply of [{ status: 429, body: 'limit' }, { status: 402, body: 'pro_only' }, { status: 403, body: 'signup_required' }, sse('event: error\ndata: {"type":"error","error":{"type":"video_unavailable"}}\n\n'), null, sse('event: x\ndata: {"type":"content_block_delta","delta":{"type":"text_delta","text":"fine"}}\n\ndata: {"type":"message_stop"}\n\n')]) await call('coach');
  assert.deepEqual(await a.said(), []); assert.deepEqual(a.errors, []); await a.ctx.close();
});

test('back from Google with an error, and back from paying with no plan', async () => {
  const g = await open('/app/#error=server_error&error_description=Unable+to+exchange+external+code');
  assert.deepEqual(await g.said(), ['signin | Automatic ticket: Google or Apple sign-in failed: server_error Unable to exchange external code']); await g.ctx.close();
  const c = await open('/app/#error=access_denied&error_code=otp_expired'); assert.deepEqual(await c.said(), []); await c.ctx.close();
  const p = await open('/404.html'); await p.page.clock.install(); await p.page.goto(srv.url + '/app/?paid=1');
  await p.page.evaluate(() => { SR.user = { id: 'u1', email: 'sam@test.dev' }; loadPlan = async () => {}; });
  for (let i = 0; i < 40; i++) await p.page.clock.runFor(2000);
  assert.match((await p.said()).join(), /^payment \| Automatic ticket: Someone came back from the Stripe checkout and still has no plan/); await p.ctx.close();
});
