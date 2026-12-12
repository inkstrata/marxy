// The tray page while a note is typed: a change to the tray draws the rows around the field, which keeps its
// place, its focus and its text, so the rest of the typing goes into it; and Remove, Up or Down pressed right after
// typing a note act on the first click. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const files = { '/docs/a.md': '# A page\n\nSome words.\n\nMore words.\n\nLast words.\n' };
const ROW = '[data-marxy-app-page="tray"] .marxy-piece';
const NOTE = (i) => `${ROW}[data-marxy-piece="${i}"] .marxy-piece-note`;
const pieceOf = (n) => ({ path: '/docs/a.md', first: n, last: n, text: `Piece ${n}.`, note: '' });

const openTray = async (p, n) => {
  await p.evaluate(async (list) => {
    const { collect } = await import('/src/tray/tray.ts');
    for (const piece of list) collect(piece);
  }, Array.from({ length: n }, (_, i) => pieceOf(i + 1)));
  await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
  await p.waitForFunction((k) => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === k, n);
};
const texts = (p) => p.evaluate(() => [...document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece-text')].map((x) => x.textContent));

test('a change to the tray while a note is typed keeps the field, its focus and its text, and the rest of the typing goes into it', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await openTray(p, 2);
    await p.click(NOTE(1));
    await p.keyboard.type('half ');
    await p.evaluate(() => {
      window.__field = document.activeElement;
    });
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).collect({ path: '/docs/a.md', first: 9, last: 9, text: 'Piece 9.', note: '' }));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 3);
    assert.equal(await p.evaluate(() => document.activeElement === window.__field && window.__field.isConnected), true, 'the same field, still in the page and focused');
    await p.keyboard.type('and dd more');
    assert.equal(await p.inputValue(NOTE(1)), 'half and dd more');
    assert.deepEqual(await texts(p), ['Piece 1.', 'Piece 2.', 'Piece 9.'], 'nothing was removed by the typed d');
    // A piece before the field is dropped by another hand: the field's row moves up and keeps the typing.
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).dropPiece(0));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 2);
    assert.equal(await p.evaluate(() => document.activeElement === window.__field), true);
    assert.equal(await p.getAttribute(`${ROW}:has(.marxy-piece-note:focus)`, 'data-marxy-piece'), '0');
    assert.deepEqual(await texts(p), ['Piece 2.', 'Piece 9.']);
  });
});

test('Remove, Up and Down pressed right after typing a note act on the first click, and the note is kept', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await openTray(p, 3);
    await p.click(NOTE(1));
    await p.keyboard.type('kept');
    await p.click(`${ROW}[data-marxy-piece="1"] [data-marxy-page-act="down"]`);
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece-text')[2]?.textContent === 'Piece 2.');
    assert.deepEqual(await texts(p), ['Piece 1.', 'Piece 3.', 'Piece 2.']);
    assert.equal(await p.inputValue(NOTE(2)), 'kept');
    await p.click(NOTE(2));
    await p.keyboard.type('!');
    await p.click(`${ROW}[data-marxy-piece="2"] [data-marxy-page-act="up"]`);
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece-text')[1]?.textContent === 'Piece 2.');
    assert.deepEqual(await texts(p), ['Piece 1.', 'Piece 2.', 'Piece 3.']);
    await p.click(NOTE(1));
    await p.keyboard.type('x');
    await p.click(`${ROW}[data-marxy-piece="1"] [data-marxy-page-act="remove"]`);
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 2);
    assert.deepEqual(await texts(p), ['Piece 1.', 'Piece 3.']);
    assert.deepEqual(await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((q) => q.note)), ['', '']);
  });
});

test('twin pieces keep their own notes when the one being typed in is moved or the other is dropped', async () => {
  await withFrame({ files, open: ['/docs/a.md'] }, async (p) => {
    await p.evaluate(async () => {
      const { collect } = await import('/src/tray/tray.ts');
      collect({ path: '/docs/a.md', first: 3, last: 3, text: 'Same.', note: 'orig' });
      collect({ path: '/docs/a.md', first: 3, last: 3, text: 'Same.', note: '' });
    });
    await p.evaluate(() => window.__marxyHandle.open('marxy:tray'));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 2);
    await p.click(NOTE(1));
    await p.keyboard.type('second');
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).movePiece(0, 1));
    await p.waitForFunction(() => document.querySelector('[data-marxy-app-page="tray"] .marxy-piece-note:focus')?.closest('.marxy-piece')?.getAttribute('data-marxy-piece') === '0');
    await p.click(NOTE(1));
    assert.deepEqual(await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((q) => q.note)), ['second', 'orig']);
    // The twin being typed in is dropped: the other keeps its note.
    await p.click(NOTE(0));
    await p.keyboard.type('!');
    await p.evaluate(async () => (await import('/src/tray/tray.ts')).dropPiece(0));
    await p.waitForFunction(() => document.querySelectorAll('[data-marxy-app-page="tray"] .marxy-piece').length === 1);
    assert.deepEqual(await p.evaluate(async () => (await import('/src/tray/tray.ts')).trayPieces().map((q) => q.note)), ['orig']);
  });
});
