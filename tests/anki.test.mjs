// The Anki card maker, in a real browser with a stand-in for Anki and for the AI. Nothing leaves the machine.
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { serve } from './serve.mjs';

let srv, browser, ctx, page;
before(async () => {
  srv = await serve(); browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {});
  ctx = await browser.newContext(); await ctx.route(u => !u.toString().startsWith(srv.url), r => r.abort()); page = await ctx.newPage();
  await page.goto(srv.url + '/app/', { waitUntil: 'load' });
  await page.evaluate(() => {
    window.isPro = window.isChief = () => true; window.freeCardsOut = window.guestCardsOut = () => false; SR.user = { id: 'x' };
    window.Q = { id: 'a1', qid: '104233', src: 'QBank', text: 'A 24-year-old man has sharp chest pain, better leaning forward. ECG shows diffuse ST elevation.\n\nAnswer choices:\nA. Alteplase\nB. Ibuprofen and colchicine', key: 'B. Ibuprofen and colchicine', mine: 'A. Alteplase', meta: {}, steps: [], st: { solved: true }, reveal: { headline: 'B. Ibuprofen and colchicine', topic: 'Cardiovascular' }, explTxt: 'Acute pericarditis is treated with an NSAID plus colchicine.' };
    window.GOOD = { text: 'In **acute pericarditis** with __diffuse ST elevation__, give {{c1::NSAID plus colchicine::drug pair}}.', why: 'Colchicine lowers recurrence', trap: 'Alteplase fits one coronary territory', topic: 'pericarditis', pic: 'pericarditis' };
  });
});
after(async () => { await browser?.close(); srv?.close(); });

test('a new student gets the one-fact card', async () => { assert.equal(await page.evaluate(() => ANKI.type), 'scloze'); });
test('what counts as a bad card', async () => {
  const f = (c, t = 'scloze') => page.evaluate(([c, t]) => ankiFault(c, t), [c, t]);
  assert.equal(await f({ text: 'In **hyperkalemia** with __ECG changes__, first give {{c1::calcium gluconate::drug}}' }), '');
  assert.match(await f({ text: '{{c1::a}} then {{c2::b}}' }), /more than one blank/);
  assert.match(await f({ text: 'no blank' }), /^!/); assert.match(await f(null), /^!/);
  assert.match(await f({ text: 'A 24-year-old man with chest pain needs {{c1::colchicine}}' }), /this patient/);
  assert.match(await f({ text: 'Calcium gluconate is the drug: {{c1::calcium gluconate}}' }), /gives the answer away/);
  assert.match(await f({ text: 'The answer is {{c1::diagnosis::diagnosis}}' }), /^!/);
  assert.match(await f({ front: 'Is colchicine used?', answer: 'Yes' }, 'basic'), /yes or no/);
});
test('a card that breaks a rule is written once more, and a hint that describes the answer is dropped', async () => {
  const r = await page.evaluate(async () => { let n = 0, second = ''; window.sample = async (p, o) => { if (o.feat !== 'anki') return { text: '{"wrong":[]}' }; n++; if (n === 2) second = p; return { text: JSON.stringify(n === 1 ? { ...GOOD, text: 'With {{c1::x}} give {{c2::y}}' } : GOOD) }; }; const c = await ankiDraft(Q, '', 'scloze'); return [n, /more than one blank/.test(second), c.text, ankiOne('give {{c1::lumbar puncture::spinal tap for xanthochromia}}'), ankiOne('{{c1::beta blocker::blocker}}')]; });
  assert.equal(r[0], 2); assert.ok(r[1]); assert.match(r[2], /\{\{c1::NSAID plus colchicine::drug pair\}\}/); assert.deepEqual(r.slice(3), ['give {{c1::lumbar puncture}}', '{{c1::beta blocker}}']);
});
test('the front reads like a shared deck: a question, then the blank on its own line, with bold, underline and italic', async () => {
  const r = await page.evaluate(() => [
    ankiOne('What is the //next step// in **stable** AFib? {{c1::rate control::treatment}}'), ankiOne('What is __high__?\n**{{c1::mRNA}}**'), ankiOne('**Addison** causes {{c1::high::high or low}} potassium'),
    ankiMd('What is the //diagnosis// in **fever** and/or __low__ K?\n{{c1::NMS}}'), ankiFault({ text: 'Is **colchicine** used?\n{{c1::Yes}}' }, 'scloze'), ankiFault({ text: 'What is the //next step// for **splenic injury** in a __stable__ patient?\n{{c1::CT scan}}' }, 'scloze')]);
  assert.equal(r[0], 'What is the //next step// in **stable** AFib?\n{{c1::Rate control}}'); assert.equal(r[1], 'What is __high__?\n{{c1::mRNA}}'); assert.equal(r[2], '**Addison** causes {{c1::high::high or low}} potassium');
  assert.equal(r[3], 'What is the <i>diagnosis</i> in <b>fever</b> and/or <u>low</u> K?<br>{{c1::NMS}}'); assert.match(r[4], /yes or no/); assert.equal(r[5], '');
});
test('the second read: a wrong line comes off, a wrong front is written again, and a card still wrong is not made', async () => {
  const r = await page.evaluate(async () => {
    const T = { title: 'Acute pericarditis', rows: [['Cause', 'Often viral'], ['Key clues', 'Better leaning **forward**'], ['Treatment', 'Aspirin {{c1::alone}}'], ['cause', 'said twice']] }, go = async seq => { let n = 0, checks = 0; window.sample = async (p, o) => { if (o.feat === 'anki'){ n++; return { text: JSON.stringify({ ...GOOD, table: T }) }; } const w = seq[Math.min(checks++, seq.length - 1)]; if (w === 'down') throw { code: 'upstream_error' }; return { text: JSON.stringify({ wrong: w }) }; }; try { const c = await ankiDraft(Q, '', 'scloze'); return [n, checks, c.table && c.table.rows, c.trap]; } catch (e) { return [n, checks, 'none']; } };
    const front = [{ part: 'front', reason: 'wrong drug' }];
    return [await go([[]]), await go([[{ part: 'row 3', reason: 'x' }, { part: 'trap', reason: 'x' }]]), await go([front, []]), await go([front]), await go(['down'])];
  });
  const rows = [['Cause', 'Often viral'], ['Key clues', 'Better leaning forward'], ['Treatment', 'Aspirin alone']];
  assert.deepEqual(r, [[1, 1, rows, 'Alteplase fits one coronary territory'], [1, 1, rows.slice(0, 2), ''], [2, 2, rows, 'Alteplase fits one coronary territory'], [2, 2, 'none'], [1, 1, null, 'Alteplase fits one coronary territory']]);
});
test('the breakdown is on the back only, above the picture and its source', async () => {
  const r = await page.evaluate(async () => { let f; window.ankiCall = async (a, p) => { if (a === 'addNote') f = p.note.fields; return { result: a === 'modelNames' ? [] : 1, error: null }; }; window.ankiPicData = async () => 'AAAA'; ANKI.status = 'on'; await ankiDeliver(Q, { ...GOOD, table: { title: 'Acute pericarditis', rows: [['Cause', 'Often viral'], ['Treatment', 'NSAID plus colchicine']] } }, 'scloze'); return [f, TYPES.map(t => t[0])]; });
  assert.ok(!/<table/.test(r[0].Text)); const e = r[0].Extra, at = x => e.indexOf(x); assert.ok(at('class="trap"') < at('<table') && at('<table') < at('class="pic"') && at('class="pic"') < at('Source: '), e); assert.deepEqual(r[1], ['scloze', 'basic', 'io']);
});
test('the note: bold, underline, trap, QID, the wrong pick, and a picture with its credit', async () => {
  const r = await page.evaluate(async () => { const sent = []; window.ankiCall = async (a, p) => { sent.push([a, p]); return { result: a === 'modelNames' ? [] : 1, error: null }; }; window.ankiPicData = async () => 'AAAA'; ANKI.status = 'on'; localStorage.removeItem('sr_anki_look'); await ankiDeliver(Q, GOOD, 'scloze'); return sent; });
  const note = r.find(x => x[0] === 'addNote')[1].note, media = r.find(x => x[0] === 'storeMediaFile')[1], f = note.fields;
  assert.equal(f.Text, 'In <b>acute pericarditis</b> with <u>diffuse ST elevation</u>, give {{c1::NSAID plus colchicine::drug pair}}');
  assert.match(f.Extra, /<div class="trap"><b>Trap<\/b>/); assert.match(f.Extra, /class="cr">.*CC BY/); assert.ok(f.Extra.includes(media.filename)); assert.match(media.filename, /^sr_io_\d+\.jpg$/);   // the side panel lets no other name through
  assert.match(f.Source, /QBank QID 104233/); assert.match(f.Source, /You picked Alteplase/); assert.ok(note.tags.includes('QID::104233'));
});
test('our look goes to Anki once, so a student can restyle it, and a picture that fails is left out', async () => {
  const r = await page.evaluate(async () => { const sent = []; window.ankiCall = async (a, p) => { sent.push([a, p]); return { result: a === 'modelNames' ? ['My Senior Resident Cloze'] : 1, error: null }; }; localStorage.removeItem('sr_anki_look'); await ankiDeliver(Q, GOOD, 'scloze'); window.ankiPicData = async () => ''; await ankiDeliver(Q, GOOD, 'scloze'); return [sent.filter(x => x[0] === 'updateModelStyling').length, sent.filter(x => x[0] === 'addNote').map(x => /<img/.test(x[1].note.fields.Extra))]; });
  assert.deepEqual(r, [1, [true, false]]);
});
test('cards made while Anki is closed go in once it opens', async () => {
  const r = await page.evaluate(async () => { ANKI.queue = []; window.ankiCall = async () => ({ error: 'offline' }); ANKI.status = 'off'; await ankiDeliver(Q, GOOD, 'scloze'); const n = ANKI.queue.length; let add = 0; window.ankiCall = async a => { if (a === 'addNote') add++; return { result: a === 'modelNames' ? [] : 1, error: null }; }; await Promise.all([ankiFlush(), ankiFlush()]); return [n, ANKI.queue.length, add]; });
  assert.deepEqual(r, [1, 0, 1]);
});
test('occlusion boxes: a repeated name is one card, table cells stay apart, same size in a column', async () => {
  const r = await page.evaluate(() => { const it = (t, ...boxes) => ({ t, boxes });
    const a = ioRead(JSON.stringify({ kind: 'labels', items: [it('Fetal Hb', [10, 10, 60, 30], [300, 10, 350, 30]), it('Acidosis', [10, 60, 70, 80]), it('fetal hb', [500, 500, 560, 520]), it('all', [0, 0, 900, 900])] }), 1000, 1000).boxes;
    const t = ioRead(JSON.stringify({ kind: 'table', items: [it('Low', [100, 100, 130, 120]), it('High', [100, 200, 145, 226]), it('Low', [100, 300, 130, 320]), it('Fluids', [400, 100, 480, 120])] }), 1000, 1000).boxes;
    return [a.length, new Set(a.map(b => b.g)).size, new Set(t.map(b => b.g)).size, new Set(t.slice(0, 3).map(b => b.w.toFixed(3) + b.h.toFixed(3))).size, ioFit(4000, 3000), ioFit(600, 400)]; });
  assert.deepEqual(r.slice(0, 4), [4, 2, 4, 1]); for (const [w, h] of r.slice(4)) assert.ok(w <= 1568 && h <= 1568 && Math.ceil(w / 28) * Math.ceil(h / 28) <= 1568);
});
test('a box is fitted to the letters', async () => {
  const [b, w] = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 400; c.height = 100; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 400, 100); g.fillStyle = '#111'; g.font = '24px Arial'; g.fillText('Thalamus', 100, 60); return [ioSnap(g.getImageData(0, 0, 400, 100).data, 400, 100, [90, 36, 190, 70]), g.measureText('Thalamus').width]; });
  assert.ok(b[0] <= 100 && b[0] > 90 && b[2] >= 99 + w && b[2] < 115 + w, String(b));   // the last letters were cut off by the box that came back
});
test('the occlusion card marks its own label even when Anki still shows the last card\'s number', async () => {
  const r = await page.evaluate(() => { const js = IO_JS.match(/<script>([\s\S]*)<\/script>/)[1], go = hid => { const h = document.createElement('div'); h.className = 'card card1'; h.innerHTML = '<div id="io"></div><div hidden id="iocz">' + hid + '</div><span id="iod" hidden>{{c1::0.1,0.1,0.1,0.1}} {{c2::0.2,0.2,0.1,0.1}}</span>'; document.body.prepend(h); (0, eval)(js); const o = [...h.querySelectorAll('.iob')].map(x => x.classList.contains('on')); h.remove(); return o; };
    return [go('0.1,0.1,0.1,0.1 <span class="cloze" data-ordinal="2">[...]</span>'), go('0.1,0.1,0.1,0.1 <span class="cloze">[...]</span>')]; });
  assert.deepEqual(r, [[false, true], [false, true]]);
});
