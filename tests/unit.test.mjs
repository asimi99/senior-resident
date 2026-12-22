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
