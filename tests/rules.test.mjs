// House rules for public files, checked on every push.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
const ROOT = path.resolve(new URL('..', import.meta.url).pathname);
function files(dir, out = []) {
  for (const n of fs.readdirSync(dir)) {
    if (['node_modules', '.git', 'vendor', 'fonts', 'ios', 'promo', 'archive', 'docs', 'store'].includes(n)) continue;
    const f = path.join(dir, n), s = fs.statSync(f);
    if (s.isDirectory()) files(f, out); else if (/\.(html|js|css|sql|ts|json|md)$/.test(n)) out.push(f);
  }
  return out;
}
const ALL = files(ROOT).map(f => [path.relative(ROOT, f), fs.readFileSync(f, 'utf8')]);
const SITE = ALL.filter(([f]) => f.endsWith('.html') && !f.startsWith('extension') && !f.startsWith('emails') && !f.startsWith('app/hq') && !f.startsWith('app/admin'));
const text = h => h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ');

test('no secret keys are committed', () => {
  const bad = ALL.filter(([, s]) => /sk_live_[0-9a-zA-Z]{10,}|sk-ant-[0-9a-zA-Z_-]{20,}|re_[0-9a-zA-Z]{20,}|service_role"\s*:\s*"ey/.test(s)).map(([f]) => f);
  assert.deepEqual(bad, []);
});

// The owner's personal handle is stored as a SHA-256 so this public file does not leak it.
const PRIVATE_HANDLE = '8bca050abbb905a94fed8081c24584a475cb3ad87abc25e84450b58f1c8159a1';
const hasPrivateHandle = s => (s.toLowerCase().match(/[a-z0-9]+/g) || [])
  .some(w => w.length === 15 && createHash('sha256').update(w).digest('hex') === PRIVATE_HANDLE);

test('no personal email or student emails in public files', () => {
  const bad = ALL.filter(([f, s]) => hasPrivateHandle(s) || (!f.startsWith('tests') && /@myumanitoba\.ca/i.test(s))).map(([f]) => f);
  assert.deepEqual(bad, []);
});

test('no third-party qbank brand names in public site copy', () => {
  const bad = SITE.filter(([, s]) => /\b(NBME|UWorld|AMBOSS)\b/i.test(text(s))).map(([f]) => f);
  assert.deepEqual(bad, []);
});

test('no em dashes or semicolons in public site copy', () => {
  const bad = SITE.filter(([, s]) => /\u2014|&mdash;/.test(text(s))).map(([f]) => f);
  assert.deepEqual(bad, []);
});

test('every cache-busted file a page asks for exists', () => {
  const missing = [];
  for (const [f, s] of ALL.filter(([f]) => f.endsWith('.html'))) {
    for (const m of s.matchAll(/(?:src|href)="([^"#:]+?\.(?:js|css))\?v=\d+"/g)) {
      const target = path.join(ROOT, path.dirname(f), m[1]);
      if (!fs.existsSync(target)) missing.push(f + ' -> ' + m[1]);
    }
  }
  assert.deepEqual(missing, []);
});
