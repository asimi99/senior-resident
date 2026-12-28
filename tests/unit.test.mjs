// Unit tests: single functions in app/core.js, no browser, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore } from './load-core.mjs';
const C = loadCore();
const blank = () => ({ steps: [], meta: null, title: '' });

test('esc turns HTML into plain text', () => {
  assert.equal(C.esc('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(C.esc('"quoted"'), '&quot;quoted&quot;');
  assert.equal(C.esc(null), '');
});

test('throwaway inboxes are caught, real ones are not', () => {
  assert.equal(C.isDisposable('a@mailinator.com'), true);
  assert.equal(C.isDisposable('a@x.mailinator.com'), true);
  assert.equal(C.isDisposable('a@gmail.com'), false);
  assert.equal(C.isDisposable('a@notmailinator.com'), false);
});

test('optId reads the choice letter', () => {
  assert.equal(C.optId('B. Acute appendicitis'), 'B');
  assert.equal(C.optId('Acute appendicitis'), 'acute appendicitis');
});

test('shuffleOpts keeps every option exactly once', () => {
  const a = ['A', 'B', 'C', 'D', 'E'];
  const out = C.shuffleOpts(a.slice());
  assert.deepEqual([...out].sort(), a);
});

test('a coaching step drops verdict words and bad lines', () => {
  const c = blank();
  C.proc(c, 'not json');
  C.proc(c, JSON.stringify({ kind: 'step', type: 'single', q: 'Where is the pain now?', opts: [{ t: 'good', v: 'good' }, { t: 'Right lower quadrant', v: 'good' }, { t: 'Whole abdomen', v: 'nonsense' }, { t: 'Left flank', v: 'bad' }] }));
  assert.equal(c.steps.length, 1);
  const ts = c.steps[0].opts.map(o => o.t);
  assert.ok(!ts.includes('good'));
  assert.ok(c.steps[0].opts.every(o => ['good', 'warn', 'bad'].includes(o.v)));
});

test('the same step question is never shown twice', () => {
  const c = blank();
  const line = JSON.stringify({ kind: 'step', type: 'single', q: 'How sick is he?', opts: [{ t: 'Stable now', v: 'good' }, { t: 'In shock', v: 'bad' }, { t: 'Septic', v: 'bad' }] });
  C.proc(c, line); C.proc(c, line);
  assert.equal(c.steps.length, 1);
});

test('the coach prompt still forbids giving the answer', () => {
  assert.match(C.RULES, /NEVER state the ans/);
  assert.match(C.RULES, /Never use em dashes or semicolons/);
});

test('a student writing about wanting to die or self-harm is caught', () => {
  for (const t of ['I want to die', 'honestly i dont want to live anymore', "I've been thinking about killing myself", 'i am so suicidal lately', 'I keep wanting to hurt myself', 'everyone would be better off dead without me'])
    assert.equal(C.srCrisisCheck(t), true, t);
});

test('ordinary study talk and question stems are not flagged', () => {
  for (const t of ['this question is killing me', 'why does the patient die of sepsis', 'A 34-year-old man with a prior suicide attempt presents with', 'I want to know why the drug kills bacteria', 'what dose would harm the liver', ''])
    assert.equal(C.srCrisisCheck(t), false, t);
});

test('a pasted question is restored after the tab or app is closed', () => {
  const store = new Map([['sr_qdraft', JSON.stringify({ t: 'A 19-year-old man has abdominal pain', at: Date.now() })]]);
  assert.equal(loadCore(store).up.text, 'A 19-year-old man has abdominal pain');
  const old = new Map([['sr_qdraft', JSON.stringify({ t: 'old', at: Date.now() - 13 * 3600 * 1000 })]]);
  assert.equal(loadCore(old).up.text, '');
});

/* a missing last step is asked for alone */
const S1 = { kind: 'step', type: 'single', q: 'How sick is he?', opts: [{ t: 'Stable now', v: 'good', fb: 'x' }, { t: 'In shock', v: 'bad', fb: 'x' }, { t: 'Septic', v: 'bad', fb: 'x' }] };
const ELIM = { kind: 'step', type: 'elim', opts: [{ t: 'A. Aspirin', v: 'good', fb: 'x' }, { t: 'B. Heparin', v: 'warn', fb: 'x' }, { t: 'C. Surgery', v: 'warn', fb: 'x' }] };
const FINAL = { kind: 'step', type: 'final', q: 'Two are left. Which one goes?', opts: [{ t: 'B. Heparin', v: 'good', fb: 'x' }, { t: 'C. Surgery', v: 'warn', fb: 'x' }] };
const META = o => ({ kind: 'meta', title: 't', stemSummary: 'A stem in short', options: o || ['A. Aspirin', 'B. Heparin', 'C. Surgery'] });
const jl = a => a.map(x => JSON.stringify(x)).join('\n');
async function build(replies, o = {}) {
  const X = loadCore(), seen = []; X.canStart = () => true; X.persistNow = async () => {}; X.setTimeout = f => f();
  X.sample = async (p, q) => { seen.push({ p, kind: q.kind }); const r = replies[Math.min(seen.length - 1, replies.length - 1)]; if (q.onText) q.onText({ text: r }); return { text: r }; };
  const c = X.newCase({ text: 'A stem', ...o }); await X.gen(c); return { X, c, seen };
}
test('a missing last step is asked for alone, and what the student sees stays', async () => {
  const { c, seen } = await build([jl([META(), S1, ELIM]), jl([FINAL, { kind: 'reveal', headline: 'C', pearl: 'p' }])]);
  assert.equal(seen.length, 2); assert.equal(c.error, null); assert.deepEqual([...c.steps.map(s => s.kind2)], ['single', 'elim', 'final']); assert.equal(c.reveal.headline, 'C');
  assert.equal(seen[1].kind, 'retry'); assert.ok(seen[1].p.length < 4000 && seen[1].p.includes('Question summary: A stem in short') && seen[1].p.includes('LAST LINE') && !seen[1].p.includes('You are a clinical reasoning coach for a medical student'));
  assert.equal(c.builds, 1);
});
test('the same question is never rebuilt without end', async () => {
  const { X, c, seen } = await build([jl([META(), S1])]);
  assert.equal(seen.length, 4); assert.equal(c.error.code, 'cut_off');
  await X.gen(c); await X.gen(c); await X.gen(c); assert.equal(seen.length, 6); assert.equal(c.error.code, 'cut_off');
});
