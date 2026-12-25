// check-listeners counts window and document listeners nothing takes away, and fails only on growth.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { countByFolder, countComposing, countKeydowns, folderOf, grown, uncomposedKeys, unguardedKeydowns, unowned } from './check-listeners.mjs';

test('a window or document listener with no signal and no remove is counted', () => {
  assert.equal(unowned(`window.addEventListener('resize', onResize);`), 1);
  assert.equal(unowned(`document.fonts.addEventListener('loadingdone', f);`), 1);
  assert.equal(unowned(`matchMedia('(prefers-color-scheme: dark)').addEventListener('change', f);`), 1);
});

test('a signal or a remove accounts for one', () => {
  assert.equal(unowned(`window.addEventListener('resize', onResize, { signal });`), 0);
  assert.equal(unowned(`document.addEventListener('keydown', onKey, { capture: true, signal: life.signal });`), 0);
  assert.equal(unowned(`window.addEventListener('blur', f);\nwindow.removeEventListener('blur', f);`), 0);
  assert.equal(unowned(`window.addEventListener(\n  'keydown',\n  (e) => { go(e); },\n  { signal },\n);`), 0);
});

test('an element\'s listener goes with the element and is not counted, nor one in a comment', () => {
  assert.equal(unowned(`button.addEventListener('click', go);\nel.addEventListener('scroll', f);`), 0);
  assert.equal(unowned(`// window.addEventListener('resize', f);`), 0);
});

test('counts go by folder under apps/desktop/src, and only growth fails', () => {
  assert.equal(folderOf('apps/desktop/src/frame/frame.ts'), 'frame');
  assert.equal(folderOf('apps/desktop/src/app.ts'), '.');
  const counts = countByFolder([
    { path: 'apps/desktop/src/frame/a.ts', text: `window.addEventListener('resize', f);` },
    { path: 'apps/desktop/src/frame/b.ts', text: `document.addEventListener('click', f);` },
    { path: 'apps/desktop/src/view/c.ts', text: `window.addEventListener('resize', f, { signal });` },
  ]);
  assert.deepEqual(counts, { frame: 2 });
  assert.deepEqual(grown(counts, { frame: 2 }), []);
  assert.deepEqual(grown(counts, { frame: 3 }), []);
  assert.deepEqual(grown(counts, { frame: 1 }), ['frame: 2 (recorded 1)']);
  assert.deepEqual(grown({ pane: 1 }, {}), ['pane: 1 (recorded 0)']);
});

test('a keydown listener that reads .key and never asks mayAct is counted, by file, outside keys/', () => {
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => { if (e.key === 'd') drop(); });`), 1);
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => { if (e.key === 'd' && mayAct(e)) drop(); });`), 0);
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => { e.stopPropagation(); });`), 0, 'no .key read');
  assert.equal(unguardedKeydowns(`const onKey = (ev) => {\n  if (ev.key === 'Enter') run();\n};\nwindow.addEventListener('keydown', onKey, true);`), 1, 'a named handler is read at its definition');
  assert.equal(unguardedKeydowns(`const onKey = (ev) => {\n  if (ev.key === 'Enter' && mayAct(ev)) run();\n};\nwindow.addEventListener('keydown', onKey, true);`), 0);
  const counts = countKeydowns([
    { path: 'apps/desktop/src/tray/page.ts', text: `el.addEventListener('keydown', (e) => { if (e.key === 'd') drop(); });` },
    { path: 'apps/desktop/src/keys/keymap.ts', text: `window.addEventListener('keydown', (e) => { if (e.key === 'd') drop(); });` },
  ]);
  assert.deepEqual(counts, { 'tray/page.ts': 1 });
  assert.deepEqual(grown(counts, { 'tray/page.ts': 1 }), []);
  assert.deepEqual(grown(counts, {}), ['tray/page.ts: 1 (recorded 0)']);
});

test('the keydown ratchet also sees a destructured key, an imported handler, an onkeydown and a mayAct whose answer is dropped', () => {
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', ({ key }) => { if (key === 'd') drop(); });`), 1, 'a destructured key');
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', ({ key, repeat }) => { if (key === 'd' && mayAct({ repeat })) drop(); });`), 0);
  assert.equal(unguardedKeydowns(`import { onKey } from './keys.ts';\nel.addEventListener('keydown', onKey);`), 1, 'an imported handler cannot be shown to ask');
  assert.equal(unguardedKeydowns(`import { onKey } from './keys.ts';\nel.addEventListener('keydown', (e) => onKey(e));`), 0, 'an arrow that forwards reads no key itself');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { if (e.key === 'd') drop(); };`), 1, 'an onkeydown');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { if (e.key === 'd' && mayAct(e)) drop(); };`), 0);
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'd') drop(); };`), 1, 'a handler of several statements is read whole');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { if (e.key === 'x') { a(); } if (!mayAct(e)) return; b(); };`), 0, 'and a guard after a block counts');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === 'd') drop(); };`), 1, 'an arrow with a return type');
  assert.equal(unguardedKeydowns(`el.onkeydown = e => { e.stopPropagation(); if (e.key === 'd') drop(); };`), 1, 'an arrow with a bare parameter');
  assert.equal(unguardedKeydowns(`el.onkeydown = async (e) => { e.stopPropagation(); if (e.key === 'd') drop(); };`), 1, 'an async arrow');
  assert.equal(unguardedKeydowns('el.onkeydown = e => { say("};", `${n ? `}` : ";"};`, /[/}];/); if (e.key === "d") drop(); };'), 1, 'a bracket or a semicolon in a string, a template or a regular expression ends nothing');
  assert.equal(unguardedKeydowns(`el.onkeydown = e => { half(a / 2); stop(); };\nconst at = b / 2;\nif (other.key === 'd') drop();`), 0, 'and what follows the statement is not the handler');
  // Written without semicolons: the line break ends the statement, so a later handler's words are not this one's.
  assert.equal(unguardedKeydowns(`a.onkeydown = (e) => { if (e.key === 'd') drop() }\nb.onkeydown = (e) => { if (e.key === 'd' && mayAct(e)) drop() }\n`), 1, "a later handler's mayAct does not hide this one");
  assert.equal(unguardedKeydowns(`el.onkeydown = () => { stop() }\nif (other.key === 'd') drop()`), 0, "and a later .key is not this handler's");
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) =>\n  e.key === 'd'\n    ? drop()\n    : keep()`), 1, 'an expression carried over several lines is read whole');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { if (a) /[}]/.test(s); if (e.key === 'd') drop(); };`), 1, 'a regular expression right after a condition');
  assert.equal(unguardedKeydowns(`el.onkeydown = (e) => { n = (a) / 2; if (e.key === 'd') drop(); n /= 2; };`), 1, 'and a division after a bracket still divides');
  assert.equal(unguardedKeydowns(`function onKey({ key }) { if (key === 'd') drop(); }\nel.addEventListener('keydown', onKey);`), 1, 'a destructured key of a declared handler');
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', function ({ key }) { if (key === 'd') drop(); });`), 1, 'and of an inline function');
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => {\n  mayAct(e);\n  if (e.key === 'd') drop();\n});`), 1, 'a result nobody reads');
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => {\n  if (!mayAct(e)) return;\n  if (e.key === 'd') drop();\n});`), 0);
  assert.equal(unguardedKeydowns(`el.addEventListener('keydown', (e) => {\n  const ok = mayAct(e);\n  if (ok && e.key === 'd') drop();\n});`), 0);
});

test('a key handler that reads Enter or Escape and never asks composing is counted, by file, outside keys/', () => {
  assert.equal(uncomposedKeys(`field.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });`), 1);
  assert.equal(uncomposedKeys(`field.addEventListener('keydown', (e) => { if (composing(e)) return; if (e.key === 'Escape') leave(); });`), 0);
  assert.equal(uncomposedKeys(`field.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown') next(); });`), 0, 'neither Enter nor Escape');
  assert.equal(uncomposedKeys(`function onKey(e) {\n  const stop = () => { e.preventDefault(); };\n  if (e.key === 'Enter') go();\n}\nlist.addEventListener('keydown', onKey);`), 1, 'a declared handler is read past the arrows inside it');
  assert.equal(uncomposedKeys(`dialog.onkeydown = (event) => onKeyDown(l, event);\nfunction onKeyDown(l, event) {\n  if (event.key === 'Enter') add();\n}`), 1, 'an onkeydown is read through the function it calls');
  assert.equal(uncomposedKeys(`class P {\n  constructor() { this.dom.addEventListener('keydown', (e) => this.keydown(e)); }\n  private keydown(e) {\n    if (e.key === 'Enter') next();\n  }\n}`), 1, 'and through the method it calls');
  assert.equal(uncomposedKeys(`ctx.setKeyOwner((e) => { if (e.key === 'Escape') end(); return true; });`), 1, "a sheet's key owner");
  assert.equal(uncomposedKeys(`input.addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Enter') go(); });`), 2, 'isComposing alone misses the keyCode 229 WebKit sends');
  const counts = countComposing([
    { path: 'apps/desktop/src/notes/margin.ts', text: `field.addEventListener('keydown', (e) => { if (e.key === 'Escape') leave(); });` },
    { path: 'apps/desktop/src/keys/event.ts', text: `const c = (e) => e.isComposing;` },
  ]);
  assert.deepEqual(counts, { 'notes/margin.ts': 1 });
  assert.deepEqual(grown(counts, {}), ['notes/margin.ts: 1 (recorded 0)']);
});
