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
