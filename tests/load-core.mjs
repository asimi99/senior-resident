// Loads app/core.js the way the browser does, with just enough of a browser around it.
import fs from 'node:fs';
import vm from 'node:vm';
export function loadCore(store = new Map()) {
  const el = () => { let t = ''; return { set textContent(v) { t = String(v); }, get innerHTML() { return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }, style: {}, setAttribute() {}, appendChild() {}, classList: { add() {}, remove() {}, toggle() {} } }; };
  const ctx = {
    console, AbortController, setTimeout, clearTimeout, Date, Math, JSON, URL, URLSearchParams, TextEncoder, TextDecoder,
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    sessionStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    location: { search: '', hash: '', href: 'https://myseniorresident.com/app/', origin: 'https://myseniorresident.com', pathname: '/app/' },
    navigator: { userAgent: 'node', language: 'en-CA' },
    document: { createElement: el, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [], addEventListener() {}, documentElement: { classList: { add() {}, remove() {}, contains: () => false } }, body: { classList: { add() {}, remove() {} } } },
    crypto: { randomUUID: () => '00000000-0000-4000-8000-000000000000', getRandomValues: a => a },
    fetch: async () => { throw new Error('no network in unit tests'); },
    progress() {}, renderStage() {},   // drawing lives in ui.js
  };
  ctx.window = ctx; ctx.self = ctx; ctx.globalThis = ctx;
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(new URL('../app/core.js', import.meta.url), 'utf8'), ctx, { filename: 'core.js' });
  ctx.__store = store;
  return ctx;
}
