import { readFileSync } from 'node:fs';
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
test('signing out says the work is saved to the account first, and a failed account deletion says so', async () => {
  const { ctx, page } = await member('pro'); await planIs(page, 'pro');
  await page.click('[data-act=delacct]'); await page.click('[data-act=delacctgo]');
  assert.match(await page.locator('#delerr').innerText(), /Type DELETE/);
  await page.fill('#delok', 'delete'); await page.click('[data-act=delacctgo]');
  await page.waitForFunction(() => /was not deleted/.test(document.getElementById('delerr').textContent));
  assert.ok(await page.evaluate(() => !!SR.user)); await page.click('[data-act=closemodal] >> nth=0');
  await page.evaluate(() => { stats.done = 4; }); await page.click('#stage [data-act=signout]');
  assert.match(await page.locator('.sheet').innerText(), /saved to your account first/); assert.ok(await page.evaluate(() => !!SR.user));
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

const LINES = `const q = n => [n + '. A 40-year-old man has chest pain and a fever for two days. What is next?', 'A. Ibuprofen', 'B. Heparin', 'C. Steroid', 'D. Surgery'], read = a => { const r = parseQuestions(a.map(t => ({ p: 1, t }))); return [r.map(x => x.n + x.ans).join(' '), r.missing.join()]; };`;
test('exam text: numbers that skip or start again lose no question, and a gap is reported', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const run = js => page.evaluate('(() => {' + LINES + 'return read(' + js + ')})()');
  assert.deepEqual(await run(`[...[1,2,3,5,6].flatMap(q), 'Answer Key', '1. A 2. B 3. C 5. D 6. A']`), ['1A 2B 3C 5D 6A', '4']);
  assert.deepEqual(await run(`[...[1,2,3].flatMap(q), 'Answer Key', '1. A', '2. B', '3. C', ...[1,2,3].flatMap(q), 'Answer Key', '1. D', '2. D', '3. A']`), ['1A 2B 3C 4D 5D 6A', '']);
  assert.deepEqual(await run(`[...[1,2,3].flatMap(q), ...[1,2,3].flatMap(q), 'Answer Key', '1. A 2. B 3. C 4. D 5. D 6. A']`), ['1A 2B 3C 4D 5D 6A', '']);
  assert.deepEqual(await run(`['1. A woman has these results after a week of vomiting and weakness:', '2. Potassium 3.0', 'A. One', 'B. Two', 'C. Three', ...[2,3].flatMap(q)]`), ['1 2 3', '']);
  await ctx.close();
});
test('exam text: a number and a letter inside an explanation never become the answer', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate('(() => {' + LINES + `return read([...[1,2,3,4,5].flatMap(q), 'Answer Key and Explanations', '1. B. The pain is pleuritic.', '2. C. The score is at least 4. A clot is likely.', '4. A clot from the leg.', '3. D - surgery is needed', '4. C. The spleen is torn.', '5. A. Rest.'])})()`);
  assert.deepEqual(r, ['1B 2C 3D 4C 5A', '']);
  await ctx.close();
});
test('exams: a paused resit opens on Resume, and Retest later follows the newest sitting', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  await page.evaluate(() => { const q = [1, 2, 3].map(n => ({ n, stem: 'Stem number ' + n, opts: ['A', 'B', 'C'].map(k => ({ k, t: 'Choice ' + k })), ans: 'A', why: 'x', whyo: { B: 'x', C: 'x' } })); const at = o => ({ ts: 1, secs: 5, answers: o, flags: {}, second: {}, hl: {}, score: { keyed: 3, ok: 2, pct: 67 } });
    exams = [{ id: 'x', title: exTitle('questions-with-key.pdf'), ts: 1, key: 'pdf', qs: q, attempts: [at({ 1: 'A', 2: 'B', 3: 'A' }), at({ 1: 'B', 2: 'A', 3: 'A' })] }]; EX.id = 'x'; EX.mode = 'timed'; view = 'exam'; EX.screen = 'home'; });
  assert.deepEqual(await page.evaluate(() => incBuild().qs.map(q => q.src.n)), [2]);
  await page.evaluate(() => { EX.id = 'x'; exStart(); }); await page.click('[data-ex=pick][data-k=B]'); await page.evaluate(() => { exPause(); EX.screen = 'home'; renderStage(); });
  assert.match(await page.locator('.exopen[data-id=x]').innerText(), /Questions with key/);
  await page.click('.exopen[data-id=x]'); await page.waitForSelector('[data-ex=resume]');
  await ctx.close();
});
test('study planner: check-ins from two devices are both kept, and the account copy stays small', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); };
    SP = null; SP = spBuild({ ex: 'Exam', start: at(-4), exam: at(361), week: [1, 1, 1, 1, 1, 1, 1], forms: 3, review: 3, mode: 'topic' }, Array.from({ length: 18 }, (_, i) => ({ t: 'A long topic name number ' + i, n: 200, ok: true }))); SP.made = 5;
    const same = JSON.stringify(spUnpack(JSON.parse(JSON.stringify(spPack(SP)))).days) === JSON.stringify(SP.days.map(x => ({ date: x.date, study: !!x.study, kind: x.kind, what: x.what, n: x.n })).map(x => { if (x.n == null) delete x.n; return x; }));
    const other = JSON.parse(JSON.stringify(SP)); other.saved = 10; other.log = { [at(-4)]: 'done', [at(-3)]: 'half' }; other.at = { [at(-4)]: 1, [at(-3)]: 1 };
    SP.saved = 20; SP.log = { [at(-2)]: 'done' }; SP.at = { [at(-2)]: 2 }; spTake(other); const merged = Object.keys(SP.log).length;
    const rebuilt = JSON.parse(JSON.stringify(SP)); rebuilt.made = 50; rebuilt.saved = 15; rebuilt.log = {}; spTake(rebuilt);
    return [same, merged, SP.made, JSON.stringify(spPack(SP)).length < 5000];
  });
  assert.deepEqual(r, [true, 3, 50, true]);
  await ctx.close();
});
test('a question is saved the moment it starts, and one closed while waiting is never sent', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const sent = []; let go; const wait = new Promise(res => go = res); splitText = async t => t.split('|');
    sample = async (p, o) => { sent.push(o.kind); await wait; throw { code: 'x' }; };
    up = { files: [], text: Array.from({ length: 7 }, (_, i) => 'Question here ' + i).join('|'), mode: 'text', groups: '' }; view = 'coach'; cur = -1; const n0 = cases.length;
    const b = document.createElement('button'); b.dataset.act = 'start'; stage.appendChild(b); b.click(); await new Promise(r => setTimeout(r, 500));
    const kept = JSON.parse(localStorage.getItem('sr_cases_v1')).cases.filter(c => c.counted).length; cases.splice(n0 + 5, 2); go(); await new Promise(r => setTimeout(r, 300)); return [sent, kept];
  });
  assert.deepEqual(r, [Array(5).fill('coach'), 5]);   // five at a time
  await ctx.close();
});
test('a dropped connection does not move the app to the spare server', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => { try { await sample('hi'); } catch (e) { return [e.code, fnUrl().split('/').pop()]; } });
  assert.deepEqual(r, ['upstream_error', 'resident']);
  await ctx.close();
});

const EXAM = `const exam = () => { const q = [1, 2, 3, 4].map(n => ({ n, stem: 'Stem number ' + n, opts: ['A', 'B', 'C'].map(k => ({ k, t: 'Choice ' + k })), ans: 'A', why: 'x', whyo: { B: 'x', C: 'x' } })); exams = [{ id: 'x', title: 'Form', ts: 1, pages: 3, key: 'pdf', qs: q, attempts: [] }]; EX.id = 'x'; view = 'exam'; };`;
test('paging the attending inside an exam keeps the question and the reply', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const t = await page.evaluate('(async () => {' + EXAM + `exam(); sample = async () => ({ text: 'Look at the lungs.' }); EX.mode = 'tutor'; exStart(); await nbPage(exGet(), exGet().qs[0], 'Why?'); return [exGet().pages, exGet().pg[1].map(m => m.content)]; })()`);
  assert.equal(t[0], 3); assert.deepEqual(t[1], ['Why?', 'Look at the lungs.']);
  await ctx.close();
});
test('keyboard: Enter on a button presses that button, and Shift with a letter crosses out', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  await page.evaluate(() => { const o = v => ({ t: 'Option ' + v, v, fb: 'x' }); const c = newCase({ text: 'x' }); c.steps = [1, 2].map(n => ({ kind: 'step', type: 'single', kind2: 'single', skill: 'triage', q: 'Step ' + n, opts: [o('good'), o('warn'), o('bad')] })); c.reveal = {}; cases = [c]; cur = 0; view = 'coach'; renderAll(); });
  await page.keyboard.press('Shift+C'); assert.equal(await page.locator('.opt.crossed').count(), 1);
  await page.keyboard.press('a'); await page.locator('[data-act=pageopen]').focus(); await page.keyboard.press('Enter');
  assert.equal(await page.evaluate(() => cases[0].st.i), 0); await page.waitForSelector('#pageTxt');
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press('Enter'); assert.equal(await page.evaluate(() => cases[0].st.i), 1);
  await page.locator('.opt').first().focus(); await page.keyboard.press('Tab'); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Enter'); await page.keyboard.press('Enter');
  assert.notEqual(await page.evaluate(() => cases[0].st.sel[1]), undefined);
  await ctx.close();
});
test('signing out waits for the account to have everything, and says so when it cannot', async () => {
  const { ctx, page, calls } = await member('chief'); await planIs(page, 'chief');
  await page.evaluate('(() => {' + EXAM + `exam(); EX.mode = 'timed'; exStart(); EX.run.answers = { 1: 'A' }; exFinish(); })()`);
  await page.evaluate(() => signOutGo().catch(() => {})); await page.waitForFunction(() => !SR.user || !document.querySelector('.modal:not([hidden])')).catch(() => {});
  assert.ok(calls.some(u => /sr_exams/.test(u)), 'the exam was sent');
  await ctx.close();
  const b = await member('chief'); await planIs(b.page, 'chief');
  await b.page.evaluate(() => { SR.flush.push(async () => false); signOutGo(); }); await b.page.waitForSelector('[data-act=signoutany]');
  assert.equal(await b.page.evaluate(() => !!SR.user), true);
  await b.ctx.close();
});
test('Retest later: right the first time leaves the list, and an old result never sticks to a new set', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate('(() => {' + EXAM + `exam(); const out = [], ids = () => { const c = incBuild(); return c ? c.qs.map(q => q.src.n).join() : ''; };
    EX.mode = 'timed'; exStart(); EX.run.answers = { 1: 'A', 2: 'B', 3: 'B', 4: 'B' }; exFinish(); exams[0].attempts[0].ts -= 1000; out.push(ids());
    EX.id = 'inc'; exStart(); EX.run.shown = { 1: 1, 2: 1, 3: 1 }; EX.run.dead = { 2: ['C'] }; exFinish(); out.push(exGet().attempts.length, ids(), exams.find(e => e.inc).attempts.length); return out; })()`);
  assert.deepEqual(r, ['2,3,4', 1, '3', 0]);
  await ctx.close();
});
test('study planner: shifting never brings back a practice exam already written', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); };
    SP = spBuild({ ex: 'Exam', start: at(-6), exam: at(12), week: [1, 1, 1, 1, 1, 1, 1], forms: 4, review: 1, mode: 'random' }, [{ t: 'Heart', n: 50, ok: true }]);
    SP.days.slice(0, 4).forEach((d, i) => { d.kind = 'form'; d.what = 'Practice exam ' + (i + 1); delete d.n; }); SP.days.slice(4).forEach(d => { if (d.kind === 'form') { d.kind = 'q'; d.n = 5; } }); SP.log = { [at(-6)]: 'done', [at(-5)]: 'done' };
    view = 'schedule'; renderStage(); document.querySelector('[data-sp=shift]').click(); const s = spStats();
    return [s.forms, s.formsDone, SP.days.filter(d => d.kind === 'form').map(d => /exam (\d)/.exec(d.what)[1]).join()];
  });
  assert.deepEqual(r, [4, 2, '1,2,3,4']);
  await ctx.close();
});

test('exam text: an answer or explanation printed after a question never shows in it', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const run = js => page.evaluate('(() => {' + LINES + 'return parseQuestions((' + js + ').map(t => ({ p: 1, t }))).map(q => [q.n, q.ans, q.opts[3].t, q.why || "", /Explan|because|answer/i.test(q.stem)]); })()');
  for (const a of ['Answer: B', 'The correct answer is B.', 'Correct answer: Heparin', 'Ans. B', 'Answer: (B)']) {
    const r = await run(`[...q(1), '${a}', 'Explanation: It fits because of 2 clues:', '2. timing', ...q(2), '${a}', ...q(3), '${a} It thins blood.']`);
    assert.deepEqual(r, [[1, 'B', 'Surgery', 'It fits because of 2 clues: 2. timing', false], [2, 'B', 'Surgery', '', false], [3, 'B', 'Surgery', 'It thins blood.', false]], a);
  }
  await ctx.close();
});
test('exam answers: a key in blocks lands on the right questions', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate('(() => {' + LINES + `const L = a => a.map(t => ({ p: 1, t })), two = parseQuestions(L([...[1,2,3].flatMap(q), ...[1,2,3].flatMap(q)])), run = parseQuestions(L([1,2,3,4,5,6].flatMap(q)));
    const key = L(['Answer Key', 'Block 1', '1. A', '2. B', '3. C', 'Block 2', '1. D', '2. C', '3. B']), flat = L(['Answer Key', '1. A 2. B 3. C 4. D 5. C 6. B']);
    const s = (qs, k) => { const m = keyFor(parseKey(k, 6), qs); return qs.map(x => m[x.n] || '-').join(''); }; return [s(two, key), s(two, flat), s(run, key), s(run, flat), s(two, flat.map(() => ({ p: 1, t: 'x' })).concat(L(['Answer Key', '1. A 2. B 3. C'])))]; })()`);
  assert.deepEqual(r, ['ABCDCB', 'ABCDCB', 'ABCDCB', 'ABCDCB', 'ABC---']);
  await ctx.close();
});
test('study planner: editing the plan keeps the work already done', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); }, recs = () => [{ t: 'Heart', n: 100, ok: true }, { t: 'Lung', n: 100, ok: true }];
    SP = spBuild({ ex: 'Exam', subject: '', start: at(-5), exam: at(12), week: [1, 1, 1, 1, 1, 1, 1], forms: 0, review: 1, mode: 'topic' }, recs()); [-5, -4, -3].forEach(n => SP.log[at(n)] = 'done'); const done = spDone();
    const nu = spMove({ ...SP.o, exam: at(40), start: at(3) }, recs(), ''); SP = nu; const s = spStats(), back = spUnpack(spPack(SP));
    return [s.done === done, s.total, SP.days.every((d, i) => !i || spDate(d.date) - spDate(SP.days[i - 1].date) < 9e7), JSON.stringify(back.days.map(d => d.date + d.what)) === JSON.stringify(SP.days.map(d => d.date + d.what))];
  });
  assert.deepEqual(r, [true, 200, true, true]);
  await ctx.close();
});
test('study planner: finished questions stay with their own topic when the plan is edited', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); }, T = (t) => ({ t, n: 100, ok: true });
    SP = spBuild({ ex: 'Exam', subject: '', start: at(-4), exam: at(16), week: [1, 1, 1, 1, 1, 1, 1], forms: 0, review: 1, mode: 'system' }, [T('Heart'), T('Lung'), T('Skin')]); [-4, -3, -2, -1].forEach(n => SP.log[at(n)] = 'done');
    const done = spDone(); SP = spMove({ ...SP.o }, [T('Skin'), T('Heart'), T('Lung')], ''); const by = {};
    SP.days.forEach(x => x.kind === 'q' && x.n && x.what.split(/, (?=\d+ )/).forEach(p => { const m = /^(\d+) (.+)$/.exec(p); by[m[2]] = (by[m[2]] || 0) + +m[1]; }));
    return [done > 0, spDone() === done, by, spStats().total, SP.days.filter(x => x.kind === 'q' && x.n && x.date >= at(0))[0].what.includes('Skin')];
  });
  assert.deepEqual(r, [true, true, { Heart: 100, Lung: 100, Skin: 100 }, 300, true]);
  await ctx.close();
});
test('study planner: plain words do what they say', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const run = s => { const x = spNote(['Cardiovascular system', 'Renal system', 'Skin and subcutaneous tissue', 'Immune system', 'Nervous system'].map(t => ({ t, n: 50, ok: true })), s); return [x.recs.map(q => q.t.slice(0, 2) + (q.ok ? '' : '!') + (q.n === 50 ? '' : q.n)).join(' '), x.unread.join('|')]; };
    const o = { swNote: 'weak at renal, good at cardio, not strong in neuro', weak: [], strong: [] }; spOwn(o, ['Cardiovascular', 'Renal', 'Nervous system'].map(t => ({ t })));
    return [run('do not skip cardio'), run('no more than 20 cardio'), run('skip skin and immune'), run('skip skin, immune'), run('start with renal then neuro last'), run('start with neuro, renal. more coffee'), run('no skin'), [o.weakAll.join(), o.strongAll.join()], [spMixed({ mode: 'other', modeNote: 'mixed blocks' }), spMixed({ mode: 'other', modeNote: 'not random' })]];
  });
  assert.deepEqual(r, [['Ca Re Sk Im Ne', ''], ['Ca20 Re Sk Im Ne', ''], ['Ca Re Sk! Im! Ne', ''], ['Ca Re Sk! Im! Ne', ''], ['Re Ca Sk Im Ne', ''], ['Ne Re Ca Sk Im', 'more coffee'], ['Ca Re Sk! Im Ne', ''], ['Renal,Nervous system', 'Cardiovascular'], [true, false]]);
  await ctx.close();
});
test('Retest later: a refresh keeps the place, and a changed list keeps the answers', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate('(() => {' + EXAM + `exam(); EX.mode = 'timed'; exStart(); EX.run.answers = { 1: 'B', 2: 'B', 3: 'B', 4: 'B' }; exFinish(); incBuild(); EX.id = 'inc'; exStart();
    const first = exGet().qs[0].src.n; EX.run.dead = { 2: ['C'] }; EX.run.shown = { 1: true, 2: true }; exPause(); incBuild(); const p = exams.find(e => e.inc).paused, a = [Object.keys(p.shown).length, !!document.querySelector('[data-ex=resume]')];
    const x = exams.find(e => !e.inc); x.got = { [first]: Date.now() + 5000 }; incBuild(); const q = exams.find(e => e.inc).paused; return [...a, Object.keys(q.shown).join(), JSON.stringify(q.dead), q.i]; })()`);
  assert.deepEqual(r, [2, true, '1', '{"1":["C"]}', 1]);
  await ctx.close();
});
test('exams: adding the same PDF again keeps the sitting, and later questions are not misses', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const q = n => ({ n, ans: 'A', opts: [] }), a = { ts: 1, answers: { 1: 'A', 2: 'B' }, second: {}, only: [1, 2] }, e = { qs: [1, 2, 3, 4].map(q) };
    const o = { ans: 'D', ai: true, why: 'D fits', whyo: { A: 'no' } }, same = { ans: 'B', ai: true, why: 'B fits' }; exOfficial(o, 'B'); exOfficial(same, 'B');
    return [exScore(e, a), exMissed(e, a).map(x => x.n).join(), exScore(e, { ...a, only: undefined }).keyed, o, same,
      ['Cardio questions answers.pdf', 'Cardio questions - answer key.pdf', 'Cardio answers.pdf', 'Cardio questions and answers.pdf', 'questions-with-key.pdf', 'Cardio questions.pdf'].map(exIsAns).map(Number).join('')];
  });
  assert.deepEqual(r, [{ keyed: 2, ok: 1, pct: 50 }, '2', 4, { ans: 'B', ai: false }, { ans: 'B', ai: false, why: 'B fits' }, '111000']);
  await ctx.close();
});
test('Stem Coach: what does not fit in one batch is handed back, and signing out clears it', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const real = sample; sample = async () => ({ text: JSON.stringify(Array.from({ length: 25 }, (_, i) => 'Q' + (i + 1))) }); const a = await splitText('A. x\nA. y\n'.repeat(9)); const long = await splitText(('A. word\nA. two\n\n').repeat(3000)); sample = real;
    lsSet('sr_qdraft', { t: 'x', at: Date.now() }); lsSet('sr_plan_v2_someone', {}); SR.wipeLocal();
    return [a.length, a.rest, long.rest.length > 14000, localStorage.getItem('sr_qdraft'), localStorage.getItem('sr_plan_v2_someone')];
  });
  assert.deepEqual(r, [20, 'Q21\n\nQ22\n\nQ23\n\nQ24\n\nQ25', true, null, null]);
  await ctx.close();
});
test('the page is allowed to reach Anki on this computer', () => {
  assert.match(readFileSync(new URL('../app/index.html', import.meta.url), 'utf8'), /connect-src[^;]*http:\/\/127\.0\.0\.1:8765/);
});
test('exams: results from two devices are both kept, and one sitting handed in twice counts once', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const qs = [1, 2].map(n => ({ n, ans: 'A', stem: 'Question number ' + n + ' about a patient with chest pain', opts: [] })), at = (ts, run, answers) => ({ ts, run, answers, second: {} });
    const lap = { id: 'x', mod: 9, qs, attempts: [at(5, 1, { 1: 'B' })], paused: { run: 2, at: 8, answers: {} } }, phone = { id: 'x', mod: 7, qs, attempts: [at(6, 2, { 1: 'A', 2: 'A' })] };
    const m = exMerge(lap, phone, true), twice = exTidy({ attempts: [at(9, 2, { 1: 'B' }), at(6, 2, { 1: 'A', 2: 'A' })] });
    return [m.attempts.map(a => a.ts).join(), !!m.paused, twice.attempts.length, twice.attempts[0].ts];
  });
  assert.deepEqual(r, ['6,5', false, 1, 6]);
  await ctx.close();
});
test('Stem Coach: two tabs keep each other\'s questions, and a closed one stays closed', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const mk = t => newCase({ files: [], text: t, level: 'clerk' }), ids = () => lsGet(SKEY, {}).cases.map(c => c.text).join(); cases.length = 0; cur = -1;
    cases.push(mk('mine')); await persistNow(); const d = lsGet(SKEY, {}), other = { ...d.cases[0], id: 'other', text: 'theirs', ts: Date.now() + 5 }; lsSet(SKEY, { ...d, cases: [...d.cases, other] });
    cases[0].title = 'changed'; await persistNow(); const a = ids(); cases.push(mk('second')); await persistNow(); cases.splice(0, 1); await persistNow(); return [a, ids()];
  });
  assert.deepEqual(r, ['mine,theirs', 'second,theirs']);
  await ctx.close();
});
test('study planner: a deleted plan stays deleted when another device still has it', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const at = n => { const d = new Date(); d.setDate(d.getDate() + n); return spIso(d); }, mk = made => Object.assign(spBuild({ ex: 'Exam', start: at(0), exam: at(9), week: [1, 1, 1, 1, 1, 1, 1], mode: 'random' }, [{ t: 'Heart', n: 50, ok: true }]), { made });
    SP = mk(1000); spTake({ gone: 2000 }); const a = SP; spTake(mk(1500)); const b = SP; spTake(mk(3000)); return [a, b, SP.made];
  });
  assert.deepEqual(r, [null, null, 3000]);
  await ctx.close();
});
test('exams: one sitting paused on two devices keeps every answer', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(() => {
    const e = (mod, at, answers) => ({ id: 'x', mod, qs: [], attempts: [], paused: { run: 1, at, answers, used: at } });
    const m = exMerge(e(9, 9, { 1: 'B' }), e(5, 5, { 1: 'A', 2: 'C', 3: 'D' }), true); return [m.paused.answers, m.paused.used];
  });
  assert.deepEqual(r, [{ 1: 'B', 2: 'C', 3: 'D' }, 9]);
  await ctx.close();
});
test('Resident: one exam to try, its own files still open it, and the next PDF asks for Chief', async () => {
  const { ctx, page } = await member('pro'); await planIs(page, 'pro');
  const r = await page.evaluate(async () => {
    go('exam'); const f = n => new File(['x'], n, { type: 'application/pdf' }), note = () => document.querySelector('.fb.note').innerText, ask = (...a) => { closeModal(); const y = examGate(...a); const sheet = !!document.querySelector('.sheet'); closeModal(); return y + ':' + sheet; };
    const before = [note(), ask([f('Cardio form 1.pdf')])]; const k = exKeyOf(exStem('Cardio form 1.pdf')); exTasteSet(k); exTasteSet('kother'); renderStage();
    return [...before, note(), exTaste() === k, ask([f('Cardio form 1.pdf')]), ask([f('Renal form 2.pdf')]), ask(null, { srKey: k }), ask(null, { srKey: 'kold' }), errCopy({ code: 'one_exam' })];
  });
  assert.match(r[0], /One exam to try/); assert.match(r[2], /That was your one exam/);
  assert.deepEqual([r[1], ...r.slice(3, 8)], ['true:false', true, 'true:false', 'false:true', 'true:false', 'false:true']); assert.match(r[8], /one exam to try/);
  await ctx.close();
});
test('video slides: a used-up month says so, not "try again tomorrow"', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => { VD.ready = true; const v = { id: 'abcdefghijk', s: [] }; VD.cur = v; VD.id = v.id; VD.yt = { getDuration: () => 600 }; window.sample = async () => { throw { code: 'rate_limited', status: 429, message: 'video_hours' }; }; try { await vdMake(v); } catch (e) { return String(e); } return VD.err; });
  assert.match(r, /this month's video hours/);
  await ctx.close();
});
test('Free account: 5 Anki cards in total, none spent in the background, then the plans', async () => {
  const { ctx, page } = await member('free'); await planIs(page, 'free');
  const r = await page.evaluate(async () => {
    let asked = 0; const out = [];
    window.sample = async (p, o) => { if (o.feat !== 'anki') return { text: '{"wrong":[]}' }; asked++; return { text: JSON.stringify({ text: 'In **x** with __y__, give {{c1::zed::drug}}', topic: 'x' }) }; };
    window.ankiCheck = async () => { ANKI.status = 'off'; };
    const c = { id: 'c1', text: 'stem', meta: {}, steps: [], key: 'A', st: { solved: true }, reveal: { headline: 'A. x', pearl: 'p' }, explNo: 1 };
    SR.solvedNow = { c1: 1 }; ANKI.sent = 1; ankiPrefetch(c); out.push(asked);
    for (let i = 0; i < 6; i++){ closeModal(); await ankiMake(c); }
    out.push(asked, lsGet('sr_cards', 0), document.querySelectorAll('.sheet.upg').length); closeModal();
    plan.name = 'pro'; await ankiMake(c); out.push(asked, lsGet('sr_cards', 0));
    plan.name = 'free'; localStorage.removeItem('sr_cards'); window.sample = async () => { lsSet('sr_cards', 5); throw { code: 'free_cards' }; };
    await ankiMake(c); out.push(c.ankiMsg); return out;
  });
  assert.deepEqual(r, [0, 5, 5, 1, 6, 5, 'That is your 5 free Anki cards. Resident and Chief keep making them.']);
  await ctx.close();
});
test('video slides: a long video is written in parts, a bad part is redone, and one that stops carries on', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const LEN = 7000, calls = [], ids = []; let fail = 3; VD_WAIT = 1; window.vdPolish = () => {}; go('video');
    const set = (from, L, step) => { let t = ''; for (let s = 0; s < L; s += step) t += JSON.stringify({ t: vdTime(from + s), h: 'S' + (from + s), b: ['x'] }) + '\n'; return t; };
    window.sample = async (p, o) => {
      const v = o.video, L = v.b - v.a; calls.push([v.a, v.b, v.from]); ids.push(/cut from a longer video/.test(p));
      if (v.a === 5250 && fail-- > 1) throw { code: 'upstream_error' };
      if (v.a === 1750 && !v.from) return { text: set(0, 300, 60) };          // too few
      return { text: set(v.a === 3500 ? v.a : 0, L, 60) };                      // the third answers in whole-video times
    };
    VD.ready = true; VD.yt = { getDuration: () => LEN }; const v = { id: 'abcdefghijk', title: '', ts: 1, s: [] }; VD.cur = v; VD.id = v.id;
    await vdMake(v); const one = [v.more, v.at, v.s.length, lsGet('sr_vids_v1', []).length, VD.err];
    await vdMake(v); const ts = v.s.map(s => s.t);
    return { calls, one, two: [v.more, 'at' in v, ts.length, ts[ts.length - 1], ts.every((t, i) => !i || t > ts[i - 1]), VD.err], hole: vdHole(v.s, LEN), all: ids.every(Boolean) };
  });
  assert.deepEqual(r.calls, [[0, 1750, 0], [1750, 3500, 0], [1750, 3500, 1], [3500, 5250, 0], [5250, 7000, 0], [5250, 7000, 1], [5250, 7000, 0]]);
  assert.deepEqual(r.one, [true, 5250, 90, 1, 'The slides stopped early.']);
  assert.deepEqual(r.two, [false, false, 120, 6990, true, '']); assert.ok(r.hole <= 60 && r.all);
  await ctx.close();
});
test('video slides: a part that keeps missing minutes is written as two halves', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const calls = []; VD_WAIT = 1; window.vdPolish = () => {}; go('video');
    window.sample = async (p, o) => { const v = o.video, L = v.b - v.a; calls.push([v.a, v.b, v.from]); let t = ''; for (let s = 0; s < (v.a === 0 && L > 1000 ? L - 400 : L); s += 40) t += JSON.stringify({ t: vdTime(s), h: 'S', b: ['x'] }) + '\n'; return { text: t }; };
    VD.ready = true; VD.yt = { getDuration: () => 4000 }; const v = { id: 'abcdefghijk', title: '', ts: 1, s: [] }; VD.cur = v; VD.id = v.id;
    await vdMake(v); return { calls, more: v.more, hole: vdHole(v.s, 4000) };
  });
  assert.deepEqual(r.calls, [[0, 1333, 0], [0, 1333, 1], [0, 666, 1], [666, 1333, 1], [1333, 2666, 0], [2666, 4000, 0]]);
  assert.equal(r.more, false); assert.ok(r.hole <= 40);
  await ctx.close();
});
test('several pasted questions are built side by side, in order, and a closed one is never sent', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    let now = 0, most = 0; const sent = [];
    window.sample = async (p, o) => {
      now++; most = Math.max(most, now); const n = +p.match(/stem number (\d+)/)[1]; sent.push(n);
      if (n === 1) cases.splice(cases.findIndex(c => /stem number 9\b/.test(c.text)), 1);   // closed while it waits
      await new Promise(f => setTimeout(f, 60)); now--;
      const opts = ['one option', 'two option', 'three option'].map((t, i) => ({ t, v: i ? 'warn' : 'good', fb: 'x' }));
      return { text: JSON.stringify({ kind: 'step', type: 'final', q: 'q' + n, opts }) };
    };
    window.splitText = async () => Array.from({ length: 10 }, (_, i) => 'stem number ' + i);
    go('new'); up.text = 'x'; renderStage();
    document.querySelector('[data-act="start"]').disabled = false; document.querySelector('[data-act="start"]').click();
    await new Promise(f => { const t = setInterval(() => { if (sent.length >= 9 && !now) { clearInterval(t); f(); } }, 20); });
    await new Promise(f => setTimeout(f, 150));
    const own = cases.every(c => c.steps.length === 1 && c.steps[0].q === 'q' + c.text.match(/\d+/)[0]);
    return { sent, most, own, left: cases.length, waiting: cases.some(c => c.queued || c.generating) };
  });
  assert.deepEqual(r, { sent: [0, 1, 2, 3, 4, 5, 6, 7, 8], most: 5, own: true, left: 9, waiting: false });
  await ctx.close();
});
test('exam answers written by the coach go four groups at a time, and a limit starts no more', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  const r = await page.evaluate(async () => {
    const run = async limitAt => {
      let now = 0, most = 0, calls = 0;
      const qs = Array.from({ length: 80 }, (_, i) => ({ n: i + 1, stem: 's', opts: ['A', 'B'].map(k => ({ k, t: k })) })), e = { id: 'x' + limitAt, title: 't', qs, attempts: [], key: '' };
      window.sample = async p => {
        const ns = [...p.matchAll(/^(\d+)\. s$/gm)].map(m => +m[1]), first = /short teaching explanation/.test(p);
        if (first) calls++; now++; most = Math.max(most, now); await new Promise(f => setTimeout(f, 20)); now--;
        if (first && calls >= limitAt) throw { code: 'rate_limited' };
        return { text: JSON.stringify(Object.fromEntries(ns.map(n => [n, first ? { a: 'A', why: 'w' + n, opts: { B: 'b' + n } } : 'A']))) };
      };
      await aiKey(e, null, true);
      return { most, calls, right: qs.filter(q => q.ans === 'A' && q.why === 'w' + q.n && q.whyo.B === 'b' + q.n && q.aiChecked === 'agree').length, key: e.key };
    };
    return [await run(99), await run(1)];
  });
  assert.deepEqual(r, [{ most: 4, calls: 10, right: 80, key: 'ai' }, { most: 4, calls: 4, right: 0, key: '' }]);
  await ctx.close();
});

test('when the coach is out of budget for everyone, nobody is told it is their own limit', async () => {
  const { ctx, page } = await member('free'); await planIs(page, 'free');
  const r = await page.evaluate(async () => {
    const before = JSON.stringify([plan.used, plan.limit]), out = {};
    for (const period of ['day', 'month']) {
      window.fetch = async () => new Response('spend', { status: 429, headers: { 'x-sr-used': '1', 'x-sr-limit': '1', 'x-sr-period': period, 'x-sr-plan': 'free' } });
      const c = newCase({ text: 'x' }); cases = [c]; cur = 0; view = 'coach'; await gen(c); renderAll();
      out[period] = document.querySelector('.paywall').innerText; out.up = (out.up || 0) + document.querySelectorAll('.paywall [data-act=upgrade], .paywall [data-acct]').length;
    }
    out.same = before === JSON.stringify([plan.used, plan.limit]);
    window.fetch = async () => new Response('daily_limit', { status: 429, headers: { 'x-sr-used': '3', 'x-sr-limit': '3', 'x-sr-period': 'day', 'x-sr-plan': 'free' } });
    const c = newCase({ text: 'y' }); cases = [c]; await gen(c); renderAll(); out.own = document.querySelector('.paywall').innerText;
    return out;
  });
  assert.match(r.day, /coach is full for today[\s\S]*saved here/); assert.match(r.month, /full this month[\s\S]*on the 1st/);
  assert.equal(r.up, 0); assert.equal(r.same, true); assert.match(r.own, /went home for the night/);
  await ctx.close();
});
test('This looks wrong files a report with the takeaway and not the question', async () => {
  const { ctx, page } = await member('chief'); await planIs(page, 'chief');
  await page.evaluate(() => { window.sent = []; window.pushTicket = async r => { sent.push(r); }; const o = v => ({ t: 'Option ' + v, v, fb: 'x' }); const c = newCase({ text: 'secret stem' }); c.steps = [{ kind: 'step', type: 'final', q: 'Pick', opts: [o('good'), o('warn'), o('bad')] }]; c.reveal = { pearl: 'The rule "here"', trap: 'The trap' }; c.st.sel[0] = 0; c.st.solved = true; cases = [c]; cur = 0; view = 'coach'; renderAll(); });
  await page.getByRole('button', { name: 'This looks wrong' }).click(); await page.fill('#hfb', 'The dose is off'); await page.locator('[data-h=sendfb]').click();
  await page.waitForFunction(() => sent.length); const s = await page.evaluate(() => sent[0]);
  assert.equal(s.kind, 'error'); assert.equal(s.meta.err.code, 'looks_wrong'); assert.match(s.meta.err.message, /The rule "here" \| The trap/); assert.doesNotMatch(JSON.stringify(s), /secret stem/);
  await ctx.close();
});
test('a new account types the emailed code when the server asks for one', async () => {
  const ctx = await browser.newContext(); ctx.setDefaultTimeout(5000); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  const page = await ctx.newPage(); await page.goto(srv.url + '/app/#account'); await page.waitForFunction(() => window.SR && SR.ready);
  await page.evaluate(() => { window.calls = []; const a = SR.sb.auth; a.signUp = async () => ({ data: { user: {}, session: null } }); a.signInWithPassword = async () => ({ error: { message: 'Email not confirmed' } });
    a.resend = async o => { calls.push(o); return {}; }; a.verifyOtp = async o => { calls.push(o); return o.token === '123456' ? { data: {} } : { error: { message: 'Token has expired or is invalid' } }; }; authMode = 'up'; go('account'); });
  await page.fill('#aunf', 'A'); await page.fill('#aunl', 'B'); await page.fill('#aue', 's@test.dev'); await page.fill('#aup', 'test-only-1'); await page.check('#auok'); await page.locator('#authform [type=submit]').click();
  await page.waitForSelector('#codeform'); assert.match(await page.textContent('.auth'), /s@test\.dev/); assert.equal(await page.evaluate(() => calls.length), 0);
  await page.fill('#cfc', '999999'); await page.locator('#codeform [type=submit]').click(); await page.waitForFunction(() => /wrong or has expired/.test(document.getElementById('cfcerr').textContent));
  await page.click('[data-act=recode]'); await page.waitForFunction(() => /on its way/.test(document.getElementById('cfcerr').textContent));
  if (process.env.SHOT) await page.screenshot({ path: process.env.SHOT });
  await page.fill('#cfc', '123 456'); await page.locator('#codeform [type=submit]').click(); await page.waitForFunction(() => !document.getElementById('codeform'));
  assert.deepEqual(await page.evaluate(() => calls.map(c => c.type + (c.token || ''))), ['signup999999', 'signup', 'signup123456']);
  await ctx.close();
});
test('signing in with no connection says so in plain words', async () => {
  const ctx = await browser.newContext(); ctx.setDefaultTimeout(5000); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort());
  const page = await ctx.newPage(); await page.goto(srv.url + '/app/#account'); await page.waitForFunction(() => window.SR && SR.ready); await page.evaluate(() => { authMode = 'in'; go('account'); });
  await page.fill('#aue', 's@test.dev'); await page.fill('#aup', 'test-only-1'); await page.locator('#authform [type=submit]').click();
  await page.waitForFunction(() => /Check your internet/.test(document.getElementById('auerr').textContent));
  await ctx.close();
});

test('Free: the attending and narrowing open the plans, old pages can be read, and Resident has both', async () => {
  const { ctx, page } = await member('free', { sub: null }); await planIs(page, 'free');
  const r = await page.evaluate(async () => {
    const out = [], sent = []; window.sample = async (p, o) => { sent.push([o.feat || o.kind, typeof p === 'string' ? /NARROWING MODE/.test(p) : false]); return { text: 'Look again.' }; };
    const steps = [{ q: 'Where?', skill: 'x', opts: [{ t: 'A. Lung', v: 'good', fb: 'Yes' }, { t: 'B. Heart', v: 'bad', fb: 'No' }] }, { q: 'Which?', type: 'final', skill: 'x', opts: [{ t: 'A. Lung', v: 'good', fb: 'Yes' }, { t: 'B. Heart', v: 'warn', fb: 'No' }] }];
    const c = newCase({ text: 'stem' }); c.steps = steps; c.meta = { options: ['A. Lung', 'B. Heart'] }; c.reveal = { headline: 'B. Heart', pearl: 'p' }; cases.length = 0; cases.push(c); view = 'coach'; cur = 0; renderAll();
    const has = s => !!stage.querySelector(s), tap = s => stage.querySelector(s).click(), sheet = () => { const n = document.querySelectorAll('.sheet.upg').length; closeModal(); return n; };
    out.push(has('[data-act="pageopen"]')); tap('.pagebtn'); out.push(sheet());
    c.pending = ['A. Lung']; renderStage(); tap('[data-act="narrow"]'); out.push(sheet(), c.struck.length); c.pending = null;
    c.st.i = 1; c.st.solved = true; renderStage(); out.push(has('#chatTxt')); tap('.chat .pagebtn'); out.push(sheet());
    c.chat = [{ role: 'user', content: 'Why?' }, { role: 'assistant', content: 'Old reply' }]; renderStage(); out.push(/Old reply/.test(stage.textContent), has('#chatTxt'), sent.length);
    const n = newCase({ text: 'stem', struck: ['A. Lung'] }); cases.push(n); n.builds = 5; await gen(n); out.push(sent[0][1], n.struck.length, n.live.length);
    plan.name = 'pro'; const m = newCase({ text: 'stem', struck: ['A. Lung'] }); cases.push(m); m.builds = 5; sent.length = 0; await gen(m); out.push(sent[0][1]);
    c.chat = []; cur = 0; c.st.i = 0; renderStage(); tap('[data-act="pageopen"]'); out.push(has('#pageTxt')); return out;
  });
  assert.deepEqual(r, [false, 1, 1, 0, false, 1, true, false, 0, false, 0, 1, true, true]);
  await ctx.close();
});
test('Free: paging inside an exam opens the plans, and earlier replies stay readable', async () => {
  const { ctx, page } = await member('free'); await planIs(page, 'free');
  const t = await page.evaluate('(async () => {' + EXAM + `exam(); let asked = 0; sample = async () => { asked++; return { text: 'x' }; }; EX.mode = 'tutor'; exStart(); await nbPage(exGet(), exGet().qs[0], 'Why?');
    const n = document.querySelectorAll('.sheet.upg').length; closeModal(); const e = exGet(), q = e.qs[0]; NBPG.open = true; const none = /nbPgIn|nb-pg"/.test(nbPagerHTML(e, q, true)); e.pg = { [q.n]: [{ role: 'assistant', content: 'Old reply' }] }; NBPG.open = true; const h = nbPagerHTML(e, q, true); return [asked, n, none, /Old reply/.test(h), /nbPgIn/.test(h)]; })()`);
  assert.deepEqual(t, [0, 1, false, true, false]);
  await ctx.close();
});
test('plans: an account that had its trial is told it is charged today, a new one is offered the trial', async () => {
  for (const [sub, trial] of [['sub_1', false], [null, true]]) {
    const { ctx, page } = await member('free', { sub }); await planIs(page, 'free');
    const t = await page.evaluate(() => { openModal(pricingHTML()); return document.querySelector('.sheet.upg').textContent; });
    for (const [w, h] of [[1440, 780], [1280, 640], [390, 844]]) {          // the whole popup is reachable: its top is never above the window
      await page.setViewportSize({ width: w, height: h });
      const b = await page.evaluate(() => { const s = document.querySelector('.sheet.upg'); s.getAnimations().forEach(a => a.finish()); const r = s.getBoundingClientRect(); return [r.top >= 0, r.bottom <= innerHeight + 1]; });
      assert.deepEqual(b, [true, true], w + 'x' + h);
    }
    const btns = () => page.evaluate(() => [...document.querySelectorAll('.sheet.upg .btn')].map(e => e.dataset.p));          // one main button per plan, the other plan is a link
    assert.deepEqual(await btns(), ['month']); await page.click('.sheet.upg .upg-alt'); assert.deepEqual(await btns(), ['chief']);
    assert.match(await page.locator('.sheet.upg h2').innerText(), /Chief plan/); await page.click('.sheet.upg .upg-alt'); assert.deepEqual(await btns(), ['month']);
    assert.equal(/7 day free trial/.test(t), trial); assert.equal(/already had its free trial, so your card is charged today/.test(t), !trial);
    await ctx.close();
  }
});

test('support card: a phone\'s curly apostrophe counts the same as a straight one', async () => {
  const { ctx, page } = await member('free'); await page.waitForFunction(() => planLoaded);
  assert.deepEqual(await page.evaluate(() => ['I\u2019m suicidal', 'I don\u2019t want to live', "I'm suicidal", 'i feel suicidal', 'The patient is suicidal'].map(srCrisisCheck)), [true, true, true, true, false]);
  await ctx.close();
});
test('the account link opens the account page for someone already signed in', async () => {
  const { ctx, page } = await member('pro'); await planIs(page, 'pro');
  assert.equal(await page.evaluate(() => view), 'account');
  await ctx.close();
});
test('five screenshots as one question are refused out loud, four go through', async () => {
  const { ctx, page } = await member('pro'); await planIs(page, 'pro');
  const r = await page.evaluate(() => { const f = n => Array.from({ length: n }, () => ({})), g = (n, mode, groups = '') => groupOver({ files: f(n), mode, groups }); return [g(5, 'one'), g(4, 'one'), g(6, 'each'), g(6, 'custom', '1+2+3+4+5, 6'), g(6, 'custom', '1+2+3, 4+5+6')]; });
  assert.deepEqual(r, [true, false, false, true, false]);
  await page.evaluate(() => { view = 'coach'; cur = -1; up.files = Array.from({ length: 5 }, () => ({ blob: new Blob(['x']), url: 'data:,' })); up.mode = 'one'; renderAll(); });
  await page.click('[data-act=start]'); assert.match(await page.locator('#stage .er').innerText(), /up to 4 screenshots/);
  assert.equal(await page.evaluate(() => up.files.length + ',' + cases.length), '5,0');
  await ctx.close();
});
test('sign-up: a taken email says so, the code screen survives a reload, and Instagram gets no Google button', async () => {
  const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 390.0.0.0';
  for (const reply of ['invalid_credentials', 'email_not_confirmed']) {
    const ctx = await browser.newContext(reply === 'email_not_confirmed' ? { userAgent: ua } : {}); ctx.setDefaultTimeout(5000);
    await ctx.route(u => !u.toString().startsWith(srv.url), r => {
      const u = r.request().url(), headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
      if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 200, headers });
      if (/auth\/v1\/signup/.test(u)) return r.fulfill({ headers, json: { id: 'x', email: 'a@test.dev', identities: [] } });
      if (/auth\/v1\/token/.test(u)) return r.fulfill({ status: 400, headers, json: { error_code: reply, msg: reply === 'invalid_credentials' ? 'Invalid login credentials' : 'Email not confirmed' } });
      return r.abort();
    });
    const page = await ctx.newPage(); await page.goto(srv.url + '/app/#signup');
    assert.equal(await page.locator('[data-act=goauth]').count(), reply === 'invalid_credentials' ? 1 : 0);
    await page.fill('#aunf', 'A'); await page.fill('#aunl', 'B'); await page.fill('#aue', 'a@test.dev'); await page.fill('#aup', 'abc1234'); await page.check('#auok'); await page.click('#authform button[type=submit]');
    if (reply === 'invalid_credentials') { await page.waitForFunction(() => /already has an account/.test(document.getElementById('auerr').textContent)); await ctx.close(); continue; }
    await page.waitForSelector('#codeform'); await page.reload(); await page.waitForSelector('#codeform');
    await page.click('[data-act=uncode]'); await page.reload(); await page.waitForSelector('#authform'); await ctx.close();
  }
});
