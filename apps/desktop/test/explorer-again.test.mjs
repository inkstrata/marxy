// The columns and the table follow the disk: what another program makes, renames or removes shows by itself, Marxy's own
// Save as at once, the cursor and the scroll stay on their names, a folder that is gone says so, `r` lists again, and
// nothing is looked at behind another window or on a network volume. Playwright WebKit over the memory shell.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { computers } from './support/computers.mjs';
import { skip, withFrame } from './support/frame.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 180_000 }, fn);

const D = '/Users/ada/Work';
const LONG = '/Users/ada/Long';
const NET = '/Volumes/shared/Team';
const files = {
  [`${D}/b.txt`]: 'b\n',
  [`${D}/d.txt`]: 'd\n',
  [`${D}/f.txt`]: 'f\n',
  [`${D}/sub/in.txt`]: 'in\n',
  [`${NET}/n.txt`]: 'n\n',
  ...Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`${LONG}/f${String(i).padStart(3, '0')}.txt`, 'x'])),
};

const col = (dir) => `[data-marxy-ex-col="${dir}"]`;
const names = (p, dir) => p.evaluate((d) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-posinset] .marxy-l-nm`)].map((e) => e.textContent), dir);
const cursor = (p, dir) => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent ?? null, dir);
const state = (p, dir, s) => p.waitForSelector(`${col(dir)}[data-marxy-ex-state="${s}"]`);
const shows = (p, dir, name) => p.waitForFunction(([d, n]) => [...document.querySelectorAll(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-posinset] .marxy-l-nm`)].some((e) => e.textContent === n), [dir, name]);
const lost = (p, dir, name) => p.waitForFunction(([d, n]) => ![...document.querySelectorAll(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-posinset] .marxy-l-nm`)].some((e) => e.textContent === n), [dir, name]);
const cursorIs = (p, dir, name) => p.waitForFunction(([d, n]) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-l-cur .marxy-l-nm`)?.textContent === n, [dir, name]);
/** Another program at work: files made and removed on the disk, all in one step; nothing is announced. */
const disk = (p, { make = {}, remove = [] }) => p.evaluate(([m, r]) => {
  const { shell } = window.__marxyHandle;
  for (const path of r) shell.remove(path);
  for (const [path, text] of Object.entries(m)) shell.plant(path, new TextEncoder().encode(text));
}, [make, remove]);
/** Puts another window in front, or this one back: what the page can see of it is `hasFocus` and the window's `focus`. */
const front = (p, on) => p.evaluate((f) => {
  document.hasFocus = () => f;
  if (f) window.dispatchEvent(new Event('focus'));
}, on);
const looksAt = (p, dir) => p.evaluate((d) => window.__marxyHandle.shell.calls.filter((c) => (c.method === 'browseAgain' || c.method === 'browseDir') && c.args[0] === d).length, dir);

async function at(p, dir) {
  await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
  await p.evaluate((a) => window.__marxyHandle.open(a), `marxy:files:${dir}`);
  await p.waitForSelector(`${col(dir)}[data-marxy-ex-state="ready"] .marxy-ex-row`);
  await p.focus(`${col(dir)} .marxy-ex-body`);
}
const withDisk = (fn) => withFrame({ files, open: [`${D}/b.txt`] }, fn);

test('a file another program makes, renames or removes shows by itself in the columns, the cursor staying on its name', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await p.click(`${col(D)} .marxy-ex-row:has-text("d.txt")`);
    await disk(p, { make: { [`${D}/a.txt`]: 'a' } });
    await shows(p, D, 'a.txt');
    assert.deepEqual(await names(p, D), ['sub', 'a.txt', 'b.txt', 'd.txt', 'f.txt']);
    assert.equal(await cursor(p, D), 'd.txt');
    await disk(p, { make: { [`${D}/z.txt`]: 'a' }, remove: [`${D}/a.txt`] });
    await shows(p, D, 'z.txt');
    assert.deepEqual(await names(p, D), ['sub', 'b.txt', 'd.txt', 'f.txt', 'z.txt']);
    await disk(p, { remove: [`${D}/b.txt`] });
    await lost(p, D, 'b.txt');
    assert.equal(await cursor(p, D), 'd.txt');
    const named = await p.evaluate((d) => {
      const body = document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-body`);
      return document.getElementById(body.getAttribute('aria-activedescendant'))?.querySelector('.marxy-l-nm').textContent;
    }, D);
    assert.equal(named, 'd.txt', 'a screen reader is told of the row drawn now');
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, D), 'f.txt', 'the keyboard is still in the column');
  });
});

test('the table follows the disk too, in its own order, and a size that changed is put right on coming back to the window', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await p.keyboard.press('v');
    await p.waitForSelector('.marxy-ex-tcol .marxy-ex-trow');
    await p.click('.marxy-ex-th-size');
    await disk(p, { make: { [`${D}/big.txt`]: 'x'.repeat(500) } });
    await shows(p, D, 'big.txt');
    assert.deepEqual((await names(p, D)).slice(0, 2), ['sub', 'big.txt'], 'the biggest first, as sorted');
    await front(p, false);
    await disk(p, { make: { [`${D}/f.txt`]: 'x'.repeat(900) } });
    await front(p, true);
    await p.waitForFunction(() => [...document.querySelectorAll('.marxy-ex-trow[aria-posinset] .marxy-l-nm')][1]?.textContent === 'f.txt');
    assert.equal(await p.getAttribute('.marxy-ex-th-size', 'aria-sort'), 'descending');
  });
});

test('a cursor whose file is gone is on no row: Enter opens nothing, the arrows go on from its place, and it is back with its file', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await p.click(`${col(D)} .marxy-ex-row:has-text("d.txt")`);
    await disk(p, { remove: [`${D}/d.txt`] });
    await lost(p, D, 'd.txt');
    assert.equal(await cursor(p, D), null);
    assert.equal(await p.$('.marxy-ex-facts'), null, 'nothing is said of a file that is gone');
    await p.keyboard.press('Enter');
    await disk(p, { make: { [`${D}/d.txt`]: 'again' } });
    await cursorIs(p, D, 'd.txt');
    await disk(p, { remove: [`${D}/d.txt`] });
    await lost(p, D, 'd.txt');
    await p.keyboard.press('ArrowDown');
    assert.equal(await cursor(p, D), 'f.txt', 'the row that stands where it stood');
    await p.click(`${col(D)} .marxy-ex-row:has-text("b.txt")`);
    await disk(p, { remove: [`${D}/b.txt`] });
    await lost(p, D, 'b.txt');
    await p.keyboard.press('ArrowUp');
    assert.equal(await cursor(p, D), 'sub', 'and the row above it');
  });
});

test('a folder that is gone says so in its column, and is listed again when it is back', async () => {
  await withDisk(async (p) => {
    await at(p, `${D}/sub`);
    await disk(p, { remove: [`${D}/sub/in.txt`] });
    await state(p, `${D}/sub`, 'gone');
    assert.match(await p.textContent(`${col(`${D}/sub`)} .marxy-ex-body`), /No longer here/);
    await lost(p, D, 'sub');
    await disk(p, { make: { [`${D}/sub/new.txt`]: 'n' } });
    await shows(p, `${D}/sub`, 'new.txt');
    await cursorIs(p, D, 'sub');
  });
});

test('a long folder scrolled down stays on the names in view when one is made above them', async () => {
  await withDisk(async (p) => {
    await at(p, LONG);
    const top = () => p.evaluate((d) => {
      const body = document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-body`);
      const y = body.getBoundingClientRect().top;
      const row = [...body.querySelectorAll('.marxy-ex-row[aria-posinset]')].find((r) => r.getBoundingClientRect().bottom > y + 1);
      return { name: row.querySelector('.marxy-l-nm').textContent, off: Math.round(row.getBoundingClientRect().top - y) };
    }, LONG);
    await p.evaluate((d) => { document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-body`).scrollTop = 2345; }, LONG);
    // The first rows are let go once the ones in view are drawn.
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-posinset="1"]`) === null, LONG);
    const before = await top();
    await disk(p, { make: { [`${LONG}/a0.txt`]: 'a', [`${LONG}/a1.txt`]: 'a' } });
    await p.waitForFunction((d) => document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-setsize="402"]`) !== null, LONG);
    assert.deepEqual(await top(), before);
  });
});

test('a listing that did not change is not drawn again', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await p.evaluate((d) => { window.__row = document.querySelector(`[data-marxy-ex-col="${d}"] .marxy-ex-row[aria-posinset]`); }, D);
    const n = await looksAt(p, D);
    await front(p, true);
    await p.waitForFunction(([d, was]) => window.__marxyHandle.shell.calls.filter((c) => (c.method === 'browseAgain' || c.method === 'browseDir') && c.args[0] === d).length >= was + 2, [D, n]);
    assert.equal(await p.evaluate(() => window.__row.isConnected), true);
  });
});

test('behind another window nothing is looked at, and what changed meanwhile shows on coming back', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await front(p, false);
    // A look under way as the window went behind is let end.
    await p.waitForTimeout(300);
    const before = await looksAt(p, D);
    await disk(p, { make: { [`${D}/new.txt`]: 'n' } });
    // Longer than two beats: the absence of a look is what is tested, so there is nothing to wait for.
    await p.waitForTimeout(4500);
    assert.equal(await looksAt(p, D), before);
    assert.ok(!(await names(p, D)).includes('new.txt'));
    await front(p, true);
    await shows(p, D, 'new.txt');
  });
});

test('a network volume is never looked at by the page itself, and says that r lists it again, which it does', async () => {
  await withDisk(async (p) => {
    await at(p, NET);
    assert.match(await p.textContent(`${col(NET)} .marxy-ex-note`), /r lists it again/);
    const before = await looksAt(p, NET);
    await disk(p, { make: { [`${NET}/new.txt`]: 'n', [`${D}/seen.txt`]: 's' } });
    // The local root beside it is looked at twice more; the share is not.
    const root = await looksAt(p, '/Volumes/shared');
    await front(p, true);
    await p.waitForTimeout(4500);
    assert.equal(await looksAt(p, NET), before);
    assert.equal(await looksAt(p, '/Volumes/shared'), root);
    await p.focus(`${col(NET)} .marxy-ex-body`);
    await p.keyboard.press('r');
    await shows(p, NET, 'new.txt');
  });
});

test('r lists a local folder again at once, without the beat, and a folder that could not be read', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    // No beat and no coming back: only the key can show it.
    await front(p, false);
    await disk(p, { make: { [`${D}/new.txt`]: 'n' } });
    await p.keyboard.press('r');
    await shows(p, D, 'new.txt');
    await disk(p, { remove: [`${D}/new.txt`] });
    await p.keyboard.press('r');
    await lost(p, D, 'new.txt');
    // A folder that was not there when its column opened was never marked browsed: the key asks for that again too.
    const LATE = '/Users/ada/Late';
    await p.evaluate((x) => window.__marxyHandle.open(x), `marxy:files:${LATE}`);
    await state(p, LATE, 'failed');
    await p.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const mark = shell.markBrowsed.bind(shell);
      window.__marked = [];
      shell.markBrowsed = (dir) => (window.__marked.push(dir), mark(dir));
    });
    await disk(p, { make: { [`${LATE}/in.txt`]: 'i' } });
    await p.focus(`${col(LATE)} .marxy-ex-body`);
    await p.keyboard.press('r');
    await shows(p, LATE, 'in.txt');
    // The whole disk is a chosen root here, so nothing is refused: what the shell on a real disk needs is the asking.
    assert.ok((await p.evaluate(() => window.__marked)).includes(LATE), 'the shell is told the reader browses it');
  });
});

test('a folder that comes with no stamp is listed whole at each look, and one with a stamp is asked by it, on a stick too', async () => {
  const STICK = '/Volumes/Backup/Photos';
  await withFrame({ files: { ...files, [`${STICK}/one.txt`]: '1' }, open: [`${D}/b.txt`] }, async (p) => {
    // `D` as on a FAT disk: the shell gives no stamp, and one that were asked by would say that nothing changed.
    await p.evaluate((fat) => {
      const { shell } = window.__marxyHandle;
      const [list, again] = [shell.browseDir.bind(shell), shell.browseAgain.bind(shell)];
      shell.browseDir = async (dir) => {
        const { stamp, ...rest } = await list(dir);
        return dir === fat ? rest : { ...rest, stamp };
      };
      shell.browseAgain = async (dir, known) => (dir === fat ? null : again(dir, known));
    }, D);
    await at(p, D);
    await disk(p, { make: { [`${D}/two.txt`]: '2' } });
    await shows(p, D, 'two.txt');
    await at(p, STICK);
    await p.waitForFunction((d) => window.__marxyHandle.shell.calls.some((c) => c.method === 'browseAgain' && c.args[0] === d), STICK);
    await disk(p, { make: { [`${STICK}/two.txt`]: '2' } });
    await shows(p, STICK, 'two.txt');
  });
});

test('r says it has listed again only once it has, a look under way or not', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await front(p, false);
    await p.evaluate(() => {
      const { shell } = window.__marxyHandle;
      const list = shell.browseDir.bind(shell);
      window.__let = [];
      shell.browseDir = async (dir) => {
        await new Promise((done) => window.__let.push(done));
        return list(dir);
      };
    });
    const said = () => p.evaluate(() => document.body.innerText.includes('Listed again'));
    // Twice: the second finds the first one's looks still under way.
    await p.keyboard.press('r');
    await p.waitForFunction(() => window.__let.length > 0);
    await p.keyboard.press('r');
    await p.waitForTimeout(400);
    assert.equal(await said(), false, 'nothing is listed yet');
    await p.evaluate(() => setInterval(() => window.__let.splice(0).forEach((go) => go()), 20));
    await p.waitForFunction(() => document.body.innerText.includes('Listed again'));
  });
});

test('the first lines beside a file go when another program leaves it blank', async () => {
  await withDisk(async (p) => {
    await at(p, D);
    await p.click(`${col(D)} .marxy-ex-row:has-text("d.txt")`);
    await p.waitForFunction(() => document.querySelector('.marxy-ex-head-lines')?.textContent.trim() === 'd');
    await disk(p, { make: { [`${D}/d.txt`]: '\n\n\n\n' } });
    await front(p, true);
    await p.waitForFunction(() => document.querySelector('.marxy-ex-facts')?.textContent.includes('4 bytes'));
    await p.waitForFunction(() => document.querySelector('.marxy-ex-head-lines') === null);
  });
});

test('a file saved into a folder whose column a table hides is there when the column is drawn again, and the column is as wide as its name asks', async () => {
  const long = `${D}/a name long enough to need more than the least width a column has.txt`;
  await withDisk(async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other', focus: 'stay' }), `marxy:files:${D}/sub`);
    await shows(p, D, 'b.txt');
    await shows(p, `${D}/sub`, 'in.txt');
    const width = () => p.evaluate((d) => document.querySelector(`[data-marxy-ex-col="${d}"]`).getBoundingClientRect().width, D);
    const wide = await width();
    // Nothing looks by itself: what shows is what the save left owing.
    await front(p, false);
    const table = () => p.evaluate(() => [...document.querySelectorAll('[data-marxy-app-page="files"] button')].find((b) => b.textContent === 'Table').click());
    await table();
    await p.waitForSelector('.marxy-ex-tabular');
    assert.equal(await width(), 0, 'the column is not drawn beside the table');
    await p.evaluate(async (path) => {
      const h = window.__marxyHandle;
      h.shell.queueSaveDialog(path);
      await h.save({ as: true });
    }, long);
    await table();
    await shows(p, D, long.slice(D.length + 1));
    assert.ok((await width()) > wide, 'measured when it is drawn, not while it is hidden');
  });
});

test('a file Marxy itself saves into a folder on screen shows at once', async () => {
  await withDisk(async (p) => {
    await p.evaluate((c) => window.__marxyHandle.shell.setComputer(c), computers.macLaptop);
    // The columns beside the file, which keeps the focus.
    await p.evaluate((a) => window.__marxyHandle.open(a, { target: 'other', focus: 'stay' }), `marxy:files:${D}`);
    await shows(p, D, 'b.txt');
    // Nothing looks again by itself here: what shows is the save's own word.
    await front(p, false);
    await p.evaluate(async (path) => {
      const h = window.__marxyHandle;
      h.shell.queueSaveDialog(path);
      await h.save({ as: true });
    }, `${D}/saved.txt`);
    await shows(p, D, 'saved.txt');
  });
});
