// Look's paint on bare elements: a preview and a scheme view paint and write nothing, and ending one leaves the page as it was.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LOOKS, setLook, type LookState } from '@marxy/theme';
import { clearEl, paintFrame, type Overlay, type PaneInput } from './apply.ts';
import { lookState } from './store.ts';

class El {
  attrs = new Map<string, string>();
  props = new Map<string, string>();
  clientWidth = 900;
  ownerDocument!: FakeDoc;
  style = {
    getPropertyValue: (k: string) => this.props.get(k) ?? '',
    setProperty: (k: string, v: string) => void this.props.set(k, v),
    removeProperty: (k: string) => void this.props.delete(k),
  };
  setAttribute(k: string, v: string) { this.attrs.set(k, v); }
  getAttribute(k: string) { return this.attrs.get(k) ?? null; }
  removeAttribute(k: string) { this.attrs.delete(k); }
  snap(): string { return JSON.stringify([[...this.attrs].sort(), [...this.props].sort()]); }
}
interface FakeDoc { documentElement: El }
function page() {
  const doc: FakeDoc = { documentElement: new El() };
  doc.documentElement.ownerDocument = doc;
  const pane = (): PaneInput => {
    const host = new El();
    host.ownerDocument = doc;
    return { host: host as unknown as HTMLElement, kind: 'article', path: 'a.md', width: 900 };
  };
  return { doc: doc as unknown as Document, root: doc.documentElement, a: pane(), b: pane() };
}
const env = { systemDark: false, hour: 12, more: false };
const none: Overlay = { previews: new Map(), view: null };
const snap = (p: ReturnType<typeof page>) => [p.root, p.a.host, p.b.host].map((e) => (e as unknown as El).snap()).join('|');
const other = (id: string) => LOOKS.find((l) => l.id !== id)!.id;

test('a preview paints one pane in another look and writes nothing to the store', () => {
  const p = page();
  const state: LookState = lookState();
  const before = JSON.stringify(state);
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  const rest = snap(p);
  const id = other(state.id);
  paintFrame(p.doc, state, env, [p.a, p.b], { previews: new Map([[p.a.host, { id }]]), view: null });
  assert.equal((p.a.host as unknown as El).attrs.get('data-marxy-look'), id);
  assert.equal((p.b.host as unknown as El).attrs.get('data-marxy-look'), state.id);
  assert.equal(JSON.stringify(lookState()), before);
  assert.equal(JSON.stringify(state), before);
  // Ending it paints the pane as the store says, exactly as it was.
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  assert.equal(snap(p), rest);
});

test('a preview of the store as it was (Before) shows that state over the changed one', () => {
  const p = page();
  const found = lookState();
  const changed = setLook(found, other(found.id));
  paintFrame(p.doc, changed, env, [p.a], { previews: new Map([[p.a.host, { state: found }]]), view: null });
  assert.equal((p.a.host as unknown as El).attrs.get('data-marxy-look'), found.id);
});

test('a preview with other tokens leaves none of its own behind when it ends', () => {
  const p = page();
  const state = lookState();
  paintFrame(p.doc, state, env, [p.a], none);
  const rest = snap(p);
  for (const l of LOOKS) {
    paintFrame(p.doc, state, env, [p.a], { previews: new Map([[p.a.host, { id: l.id }]]), view: null });
    paintFrame(p.doc, state, env, [p.a], none);
    assert.equal(snap(p), rest, l.id);
  }
});

test('a scheme view is the whole window: chrome, variant and every pane, and ends cleanly', () => {
  const p = page();
  const state = lookState();
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  const rest = snap(p);
  const was = p.root.attrs.get('data-marxy-scheme');
  const view = was === 'night' ? 'day' : 'night';
  paintFrame(p.doc, state, env, [p.a, p.b], { previews: new Map(), view });
  for (const e of [p.root, p.a.host, p.b.host] as unknown as El[]) assert.equal(e.attrs.get('data-marxy-scheme'), view);
  assert.equal(p.root.attrs.get('data-marxy-variant'), view === 'night' ? 'dark' : 'light');
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  assert.equal(snap(p), rest);
});

test('clearing takes everything the look painted', () => {
  const p = page();
  paintFrame(p.doc, lookState(), env, [p.a], none);
  clearEl(p.a.host);
  assert.equal((p.a.host as unknown as El).snap(), new El().snap());
});

test('the paint reaches for no store, settings or file', async () => {
  const { readFile } = await import('node:fs/promises');
  const src = await readFile(new URL('./apply.ts', import.meta.url), 'utf8');
  assert.doesNotMatch(src.replace(/^\/\/.*$/gm, ''), /store\.ts|writeFile|setLookState|shell/);
});

test('a look tried is painted in its own scheme whatever the window’s; the theme as it was goes on as its own values, with no look’s indent or justify', () => {
  const p = page();
  const state = { ...lookState(), mode: 'night' as const };
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  const rest = snap(p);
  const host = p.a.host as unknown as El;
  paintFrame(p.doc, state, env, [p.a, p.b], { previews: new Map([[p.a.host, { id: 'book', scheme: 'day' }]]), view: null });
  assert.deepEqual([host.attrs.get('data-marxy-scheme'), host.attrs.get('data-marxy-look-align'), host.attrs.get('data-marxy-look-para')], ['day', 'justify', 'indent']);
  assert.equal((p.b.host as unknown as El).attrs.get('data-marxy-scheme'), 'night');
  // A view of the window comes before the scheme a look is known by.
  paintFrame(p.doc, state, env, [p.a, p.b], { previews: new Map([[p.a.host, { id: 'book', scheme: 'day' }]]), view: 'night' });
  assert.equal(host.attrs.get('data-marxy-scheme'), 'night');
  paintFrame(p.doc, state, env, [p.a, p.b], { previews: new Map([[p.a.host, { state, id: 'book', theme: { '--marxy-color-bg': '#123456' } }]]), view: null });
  assert.equal(host.props.get('--marxy-color-bg'), '#123456');
  assert.deepEqual([host.attrs.has('data-marxy-look-align'), host.attrs.has('data-marxy-look-para')], [false, false]);
  paintFrame(p.doc, state, env, [p.a, p.b], none);
  assert.equal(snap(p), rest);
});
