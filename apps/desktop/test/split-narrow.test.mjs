// A split narrowed below two columns gives one back. A split is refused at open when the
// window cannot hold two columns at the typography floor (`splitRefusal`); a split made wide and then narrowed
// used to keep two ~250 px panes. The same rule now decides the narrowed case: the unfocused pane is given back,
// its document stays a tab, its place is kept, and widening again brings the split back when nothing has changed.
// Booted on the shipped skeleton over the memory shell (test/support/two-pane.mjs), unfolded so the sidebar is open.
import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { bootTwoPanes } from './support/two-pane.mjs';
import { idle, openBrowser, skip } from './support/kit.mjs';

const test = (name, fn) => nodeTest(name, { skip, timeout: 120_000 }, fn);

const para = (word) => `${word} runs long enough to wrap across several lines of the column, so the page has real paragraphs. `;
const files = {
  '/r/A.md': `# Alpha\n\n${para('Alpha').repeat(14)}\n\n## Later\n\n${para('Later').repeat(14)}\n\n- [ ] alpha task\n`,
  // A section after Deep: in a 900 px window byte 2,400 can then reach the reading line, not the end of a short page.
  '/r/B.md': `# Bravo\n\n${para('Bravo').repeat(14)}\n\n## Deep\n\n${para('Deep').repeat(14)}\n\n## After\n\n${para('After').repeat(14)}\n\n- [ ] bravo task\n`,
};

async function withPage(open, fn, more = {}) {
  const browser = await openBrowser();
  try {
    const page = await browser.newPage({ viewport: { width: 1920, height: 900 } });
    await bootTwoPanes(page, { files: { ...files, ...more }, open });
    await page.evaluate(() => window.__marxyHandle.frame().unfold());
    await idle(page);
    await fn(page);
  } finally {
    await browser.close();
  }
}

const paths = (page) => page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => p.path()));
const narrow = async (page, width = 800) => {
  await page.setViewportSize({ width, height: 600 });
};
const count = (page, n) => page.waitForFunction((n) => window.__marxyHandle.panes().panes.length === n, n, { timeout: 8000 });
/**
 * The split brought back, as far as its last step: the pane that stayed is opened on the right first, so for a moment
 * both panes show it, then the given-back document takes the left and the focus goes back to the side it was on.
 */
const restored = (page, want, focused) =>
  page
    .waitForFunction(({ want, focused }) => {
      const set = window.__marxyHandle.panes();
      return JSON.stringify(set.panes.map((p) => p.path())) === JSON.stringify(want) && set.focused === set.panes[focused];
    }, { want, focused })
    .catch(() => {});
/** Whether the page's own rule would refuse a split now, and the narrowest article. */
const fit = (page) =>
  page.evaluate(async () => {
    const { canShowTwoColumns } = await import('/src/pane/fit.ts');
    const set = window.__marxyHandle.panes();
    return { fits: canShowTwoColumns(set.panes[0].host.parentElement), widths: set.panes.map((p) => Math.round(p.article.clientWidth)) };
  });
const tabs = (page) => page.evaluate(() => [...document.querySelectorAll('[data-marxy-tab-path]')].map((t) => t.getAttribute('data-marxy-tab-path')));
const place = (page, slot) => page.evaluate((s) => window.__marxyHandle.panes().panes[s].view.position().byteOffset, slot);
/** Waits for pane `slot` to be within `near` bytes of `at`: an open lands its place a frame or more after it resolves. */
const placeNear = (page, slot, at, near) =>
  page
    .waitForFunction(({ slot, at, near }) => Math.abs(window.__marxyHandle.panes().panes[slot].view.position().byteOffset - at) < near, { slot, at, near })
    .catch(() => {});
/** Source has landed: a switch resolves before CodeMirror applies its place in its next frame, which would undo a scroll made sooner. */
const sourceLanded = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const scrollPane = async (page, slot, to) => {
  await page.evaluate(async ({ slot, to }) => {
    const pane = window.__marxyHandle.panes().panes[slot];
    await pane.view.jumpToSource?.(to);
  }, { slot, to });
};

test('a split narrowed to 800 px leaves one pane, as a split is refused there at open', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    await narrow(page);
    await count(page, 1);
    const f = await fit(page);
    assert.equal(f.fits, false, 'the window is below the floor: the same rule that refuses a split at open');
    assert.ok(f.widths[0] >= 300, `the one pane has its width: ${f.widths}`);
    assert.deepEqual(await paths(page), ['/r/A.md']);
  });
});

test('the given-back document stays a tab, and widening again restores the split at both places', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await scrollPane(page, 1, 2400);
    await idle(page);
    const leftBefore = await place(page, 0);
    const rightBefore = await place(page, 1);
    assert.ok(rightBefore > 1000, `B is read part way: ${rightBefore}`);
    await narrow(page);
    await count(page, 1);
    assert.ok((await tabs(page)).includes('/r/B.md'), `B keeps its tab: ${await tabs(page)}`);
    assert.ok(Math.abs((await place(page, 0)) - leftBefore) < 600, 'the surviving pane keeps its place');
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 0);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    await placeNear(page, 1, rightBefore, 600);
    await placeNear(page, 0, leftBefore, 600);
    assert.ok(Math.abs((await place(page, 1)) - rightBefore) < 600, `B's place came back: ${rightBefore} -> ${await place(page, 1)}`);
    assert.ok(Math.abs((await place(page, 0)) - leftBefore) < 600, 'A is where it was');
  });
});

/** A file long enough that a narrower column moves a place far down it by many paragraphs. */
const long = `${Array.from({ length: 400 }, (_, n) => (n % 25 === 0 ? `## Part ${n}` : `P${n} ${para(`Line ${n}`).repeat(3)}`)).join('\n\n')}\n`;
/** The number of the paragraph on pane `slot`'s reading line. */
const paragraph = (page, slot) =>
  page.evaluate((s) => {
    const { view } = window.__marxyHandle.panes().panes[s];
    const { bytes } = view.store().snapshot().buffer;
    const at = view.position().byteOffset;
    return Number(/^(?:P|## Part )(\d+)/.exec(new TextDecoder().decode(bytes.subarray(at, at + 40)))?.[1] ?? NaN);
  }, slot);
/** The window's edge drawn in, a width at a time, as a hand does it: the page is set again at some of the widths on the way. */
const dragNarrow = async (page) => {
  for (const width of [1500, 1300, 1100, 1000, 900]) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
  }
  await narrow(page);
};
const readTo = async (page, slot, share) => {
  await page.evaluate(({ slot, share }) => {
    const { scroller } = window.__marxyHandle.panes().panes[slot].view;
    scroller.scrollTop = share * (scroller.scrollHeight - scroller.clientHeight);
  }, { slot, share });
  await idle(page);
};

for (const [given, stays] of [[1, 0], [0, 1]]) {
  test(`narrowing the window and widening it again keeps the paragraph each pane was at, the ${given ? 'right' : 'left'} pane given back`, async () => {
    await withPage(['/r/L.md', '/r/M.md'], async (page) => {
      await page.evaluate((stays) => {
        const set = window.__marxyHandle.panes();
        set.focus(set.panes[stays]);
      }, stays);
      await readTo(page, given, 0.6);
      await readTo(page, stays, 0.3);
      const before = [await paragraph(page, 0), await paragraph(page, 1)];
      assert.ok(before[given] > 200 && before[stays] > 90, `both are read far down: ${before}`);
      await dragNarrow(page);
      await count(page, 1);
      await idle(page);
      const alone = await paragraph(page, 0);
      await narrow(page, 1920);
      await count(page, 2);
      await restored(page, ['/r/L.md', '/r/M.md'], stays);
      await idle(page);
      const after = [await paragraph(page, 0), await paragraph(page, 1)];
      assert.ok(Math.abs(after[given] - before[given]) <= 1, `the pane given back: ${before[given]}, then ${after[given]}`);
      assert.ok(Math.abs(alone - before[stays]) <= 1 && Math.abs(after[stays] - before[stays]) <= 1, `the pane that stayed: ${before[stays]}, ${alone} alone, then ${after[stays]}`);
    }, { '/r/L.md': long, '/r/M.md': long });
  });
}

test('closing the left pane while the panes are being narrowed keeps the paragraph the right one was at', async () => {
  await withPage(['/r/L.md', '/r/M.md'], async (page) => {
    await readTo(page, 1, 0.3);
    const before = await paragraph(page, 1);
    // A width changed while the page is still being set for the last one leaves the page off the reader's place until it is
    // set for the new one. The widths are walked until the page is off, and the close is asked for then, with the edge still moving.
    await page.evaluate(async () => {
      const set = window.__marxyHandle.panes();
      const [left, right] = set.panes;
      const main = document.querySelector('#marxy-main');
      const at = right.view.position().byteOffset;
      let width = 1240;
      const narrower = () => {
        width -= 5;
        main.style.width = `${width}px`;
      };
      for (let step = 0; step < 70 && Math.abs(right.view.position().byteOffset - at) < 2000; step++) {
        narrower();
        await new Promise((r) => setTimeout(r, 90 + (step % 10) * 4));
      }
      const drag = setInterval(narrower, 60);
      await set.close(left);
      clearInterval(drag);
    });
    await count(page, 1);
    await idle(page);
    const after = await paragraph(page, 0);
    assert.ok(before > 90 && Math.abs(after - before) <= 1, `the pane that stayed: ${before}, then ${after}`);
  }, { '/r/L.md': long, '/r/M.md': long });
});

test('closing the left pane keeps a line just landed on far down a block where it stands in the right one', async () => {
  const lines = Array.from({ length: 180 }, (_, i) => `line ${i + 1} of the listing`);
  const listing = `# Listing\n\n\`\`\`\n${lines.join('\n')}\n\`\`\`\n\n${para('After').repeat(60)}\n`;
  await withPage(['/r/A.md', '/r/L.md'], async (page) => {
    // How far down the window line 120 stands.
    const stands = (slot) => page.evaluate((slot) => {
      const { view, article } = window.__marxyHandle.panes().panes[slot];
      const walk = document.createTreeWalker(article.querySelector('pre'), NodeFilter.SHOW_TEXT);
      while (walk.nextNode()) {
        const at = walk.currentNode.data.indexOf('line 120 of');
        if (at < 0) continue;
        const range = document.createRange();
        range.setStart(walk.currentNode, at);
        range.setEnd(walk.currentNode, at + 4);
        // With one pane the window scrolls, and its element's own box goes up with the page.
        const top = view.scroller === document.documentElement ? 0 : view.scroller.getBoundingClientRect().top;
        return Math.round(range.getBoundingClientRect().top - top);
      }
      return NaN;
    }, slot);
    await page.evaluate((byte) => window.__marxyHandle.panes().panes[1].view.landOn(byte), listing.indexOf('line 120 of'));
    await idle(page);
    const before = await stands(1);
    assert.ok(before > 0 && before < 900, `line 120 is on the screen: ${before} px`);
    await page.evaluate(() => window.__marxyHandle.panes().close(window.__marxyHandle.panes().panes[0]));
    await count(page, 1);
    await idle(page);
    const after = await stands(0);
    assert.ok(Math.abs(after - before) < 60, `line 120 stood ${before} px down, then ${after}`);
  }, { '/r/L.md': listing });
});

test('a given-back document that another program changed comes back at the text it was left at', async () => {
  const lines = Array.from({ length: 300 }, (_, n) => (n % 25 === 0 ? `## Part ${n}` : `P${n} ${para(`Line ${n}`)}`));
  const long = `${lines.join('\n\n')}\n`;
  const words = (page) =>
    page.evaluate(() => {
      const { view } = window.__marxyHandle.panes().panes[1];
      const at = view.position().byteOffset;
      return new TextDecoder().decode(view.store().snapshot().buffer.bytes.subarray(at, at + 40)).split('\n')[0];
    });
  await withPage(['/r/A.md', '/r/L.md'], async (page) => {
    await page.evaluate(() => {
      const panes = window.__marxyHandle.panes();
      const { scroller } = panes.panes[1].view;
      scroller.scrollTop = 0.6 * (scroller.scrollHeight - scroller.clientHeight);
    });
    await idle(page);
    const left = await words(page);
    assert.match(left, /^P\d+ Line/);
    await narrow(page);
    await count(page, 1);
    await page.evaluate(async (text) => {
      const { shell } = window.__marxyHandle;
      await shell.writeFileAtomic('/r/L.md', new TextEncoder().encode(text));
      shell.emit([{ kind: 'modified', path: '/r/L.md' }]);
    }, long.replace(lines[3], `${para('New').repeat(40)}\n\n${lines[3]}`));
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/L.md'], 0);
    await idle(page);
    assert.equal(await words(page), left);
  }, { '/r/L.md': long });
});

test('a given-back document left at its top is at its top when text was put above', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await narrow(page);
    await count(page, 1);
    await page.evaluate(async (text) => {
      const { shell } = window.__marxyHandle;
      await shell.writeFileAtomic('/r/B.md', new TextEncoder().encode(text));
      shell.emit([{ kind: 'modified', path: '/r/B.md' }]);
    }, `# New\n\n${para('New').repeat(30)}\n\n${files['/r/B.md']}`);
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 0);
    await idle(page);
    const at = await page.evaluate(() => {
      const { view } = window.__marxyHandle.panes().panes[1];
      return { byte: view.position().byteOffset, top: view.scroller.scrollTop, shown: view.host.article.textContent.includes('New runs long') };
    });
    assert.deepEqual(at, { byte: 0, top: 0, shown: true });
  });
});

test('the focused pane is the one that stays, left or right', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await page.evaluate(() => { const s = window.__marxyHandle.panes(); s.focus(s.panes[1]); });
    await narrow(page);
    await count(page, 1);
    assert.deepEqual(await paths(page), ['/r/B.md']);
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 1);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md'], 'the order is the one it had');
  });
});

test('unsaved edits survive: a dirty surviving pane stays dirty, a dirty given-back pane is asked about first', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    const tick = (slot) => page.evaluate((s) => {
      window.__marxyHandle.panes().panes[s].article.querySelector('input[type=checkbox]')
        .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    }, slot);
    await tick(1);
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[1].view.store()?.snapshot().dirty === true);
    await narrow(page);
    await idle(page);
    // The given-back pane has an edit that is nowhere else: it is asked about, in its pane, and not closed.
    assert.equal((await paths(page)).length, 2, 'nothing is closed over an unsaved edit');
    const text = await page.evaluate(() => document.getElementById('marxy-notices-2')?.textContent ?? '');
    assert.match(text, /not saved/);
    await page.locator('#marxy-notices-2 .marxy-notice button', { hasText: 'Save and close' }).click();
    await count(page, 1);
    const disk = await page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/r/B.md')));
    assert.match(disk, /\[x\] bravo task/, 'the edit was saved');
  });
});

test('a same-document split (Split, Mod+2) narrows to one pane in Read, the document kept', async () => {
  await withPage(['/r/A.md'], async (page) => {
    // There is no Split control in a toolbar: Mod+2 is Split, Read and Source side by side (commands/view-mode.ts).
    await page.keyboard.press('ControlOrMeta+Digit2');
    await count(page, 2);
    await narrow(page);
    await count(page, 1);
    assert.deepEqual(await paths(page), ['/r/A.md']);
    assert.equal((await fit(page)).fits, false);
  });
});

test('a dirty surviving pane keeps its edit, and the saved layout still names both columns while one is given back', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await page.evaluate(() => {
      window.__marxyHandle.panes().panes[0].article.querySelector('input[type=checkbox]')
        .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[0].view.store()?.snapshot().dirty === true);
    await idle(page);
    const layout = () => page.evaluate(async () => new TextDecoder().decode(await window.__marxyHandle.shell.readFile('/data/layout.json')));
    const before = JSON.parse(await layout());
    assert.equal(before.columns.length, 2);
    await narrow(page);
    await count(page, 1);
    await idle(page);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.store().snapshot().dirty), true, 'the edit is kept');
    assert.equal(JSON.parse(await layout()).columns.length, 2, 'layout.json is left as it was');
    await narrow(page, 1920);
    await count(page, 2);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.store().snapshot().dirty), true);
  });
});

test('opening a document while narrowed ends the promise: widening does not bring the old split back', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await narrow(page);
    await count(page, 1);
    await page.evaluate(() => window.__marxyHandle.panes().openIn('focused', '/r/B.md'));
    await narrow(page, 1920);
    await idle(page);
    assert.deepEqual(await paths(page), ['/r/B.md']);
  });
});

test('a scratch document is never the pane given back: the file goes, the scratch stays, and widening shows no error pane', async () => {
  await withPage(['/r/A.md'], async (page) => {
    await page.evaluate(async () => {
      const set = window.__marxyHandle.panes();
      await set.openIn('other', '/r/B.md');
      await set.openScratch(new TextEncoder().encode('scratch words'));
    });
    await count(page, 2);
    await narrow(page);
    await count(page, 1);
    const kept = (await paths(page))[0];
    assert.match(kept, /ntitled/, `the scratch stays: ${kept}`);
    assert.ok((await tabs(page)).includes('/r/A.md'), 'A keeps its tab');
    await narrow(page, 1920);
    await count(page, 2);
    await idle(page);
    const shown = await page.evaluate(() => window.__marxyHandle.panes().panes.map((p) => [p.path(), p.article.textContent.slice(0, 80)]));
    assert.ok(shown.every(([path, text]) => path !== null && !/Error/.test(text)), JSON.stringify(shown));
  });
});

test('Find open in the pane asked about is closed first, so Save and close is reachable', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await page.evaluate(() => {
      window.__marxyHandle.panes().panes[1].article.querySelector('input[type=checkbox]')
        .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    });
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[1].view.store()?.snapshot().dirty === true);
    await page.evaluate(() => { const s = window.__marxyHandle.panes(); s.focus(s.panes[1]); });
    await page.keyboard.press('ControlOrMeta+f');
    await page.waitForSelector('#marxy-main .marxy-find');
    await page.evaluate(() => { const s = window.__marxyHandle.panes(); s.focus(s.panes[0]); });
    // Find belongs to the right pane (the one that will be asked about); the left one is focused and stays.
    await narrow(page);
    await page.waitForSelector('#marxy-notices-2 .marxy-notice button');
    assert.equal(await page.locator('.marxy-find').count(), 0, 'the find panel is gone');
    await page.locator('#marxy-notices-2 .marxy-notice button', { hasText: 'Save and close' }).click({ timeout: 3000 });
    await count(page, 1);
  });
});

test('closing the given-back document\'s tab while narrowed ends the restore', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await narrow(page);
    await count(page, 1);
    await page.locator('[data-marxy-tab-path="/r/B.md"] .marxy-tab-close').click();
    await idle(page);
    await narrow(page, 1920);
    await idle(page);
    assert.deepEqual(await paths(page), ['/r/A.md']);
  });
});

test('a restore keeps the surviving pane as the reader left it, in mode and place', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await narrow(page);
    await count(page, 1);
    await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.setMode('source'));
    await scrollPane(page, 0, 2400);
    await idle(page);
    const at = await place(page, 0);
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 0);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.mode), 'source');
    await placeNear(page, 0, at, 600);
    assert.ok(Math.abs((await place(page, 0)) - at) < 600, `place ${at} -> ${await place(page, 0)}`);
  });
});

const tickDirty = async (page, slot) => {
  await page.evaluate((s) => {
    window.__marxyHandle.panes().panes[s].article.querySelector('input[type=checkbox]')
      .dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  }, slot);
  await page.waitForFunction((s) => window.__marxyHandle.panes().panes[s].view.store()?.snapshot().dirty === true, slot);
};

test('Dismiss on the question, then a save: the cramped split gives a pane back', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await tickDirty(page, 1);
    await narrow(page);
    await page.waitForSelector('#marxy-notices-2 .marxy-notice button');
    await page.locator('#marxy-notices-2 .marxy-notice button', { hasText: 'Dismiss' }).click();
    await idle(page);
    assert.equal((await paths(page)).length, 2, 'dismissed: nothing closed');
    await page.evaluate(() => window.__marxyHandle.panes().panes[1].content.save());
    await count(page, 1);
  });
});

test('the question over unsaved edits is taken down when the window widens again', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await tickDirty(page, 1);
    await narrow(page);
    await page.waitForSelector('#marxy-notices-2 .marxy-notice button');
    await narrow(page, 1920);
    await page.waitForFunction(() => document.querySelectorAll('#marxy-notices-2 .marxy-notice').length === 0, null, { timeout: 5000 });
    assert.equal((await paths(page)).length, 2);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[1].view.store().snapshot().dirty), true, 'the edit is kept');
  });
});

test('two scratch documents stay side by side in a narrow window, and the reader is told why', async () => {
  await withPage(['/r/A.md'], async (page) => {
    await page.evaluate(async () => {
      const set = window.__marxyHandle.panes();
      await set.openIn('other', '/r/B.md');
      await set.openScratch(new TextEncoder().encode('one'));
      set.focus(set.panes[1]);
      await set.openScratch(new TextEncoder().encode('two'));
    });
    await count(page, 2);
    await narrow(page);
    await page.waitForFunction(() => /scratch/i.test(document.querySelector('.marxy-notice')?.textContent ?? ''), null, { timeout: 5000 });
    assert.equal((await paths(page)).length, 2, 'neither scratch is closed');
  });
});

test('a Source pane given back on the right comes back at the place it was left', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    await page.evaluate(async () => {
      const s = window.__marxyHandle.panes();
      await s.panes[1].view.setMode('source');
    });
    await sourceLanded(page);
    // Scrolled by hand, as a reader does, not placed by a jump.
    await page.evaluate(() => {
      const sc = window.__marxyHandle.panes().panes[1].host.querySelector('.cm-scroller');
      sc.scrollTop = sc.scrollHeight * 0.37;
    });
    await idle(page);
    const at = await place(page, 1);
    assert.ok(at > 300, `B is read part way: ${at}`);
    await narrow(page);
    await count(page, 1);
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 0);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    // The switch to Source is the restore's last step, after the paths and the focus are back.
    await page.waitForFunction(() => window.__marxyHandle.panes().panes[1].view.mode === 'source');
    await placeNear(page, 1, at, 120);
    assert.ok(Math.abs((await place(page, 1)) - at) < 120, `place ${at} -> ${await place(page, 1)}`);
  });
});

test('a Source pane that survives a narrowing keeps its mode and place when the window widens again', async () => {
  await withPage(['/r/A.md', '/r/B.md'], async (page) => {
    // The right pane is focused, so it is the one that stays; the left one is given up.
    await page.evaluate(() => { const s = window.__marxyHandle.panes(); s.focus(s.panes[1]); });
    await page.evaluate(() => window.__marxyHandle.panes().panes[1].view.setMode('source'));
    await sourceLanded(page);
    await page.evaluate(() => {
      const sc = window.__marxyHandle.panes().panes[1].host.querySelector('.cm-scroller');
      sc.scrollTop = sc.scrollHeight * 0.37;
    });
    await idle(page);
    const at = await place(page, 1);
    assert.ok(at > 300, `B is read part way: ${at}`);
    await narrow(page);
    await count(page, 1);
    assert.deepEqual(await paths(page), ['/r/B.md']);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[0].view.mode), 'source', 'B is still in Source while narrowed');
    assert.ok(Math.abs((await place(page, 0)) - at) < 120, `place while narrowed ${at} -> ${await place(page, 0)}`);
    await narrow(page, 1920);
    await count(page, 2);
    await restored(page, ['/r/A.md', '/r/B.md'], 1);
    assert.deepEqual(await paths(page), ['/r/A.md', '/r/B.md']);
    assert.equal(await page.evaluate(() => window.__marxyHandle.panes().panes[1].view.mode), 'source', 'B is still in Source once widened');
    await placeNear(page, 1, at, 120);
    assert.ok(Math.abs((await place(page, 1)) - at) < 120, `place ${at} -> ${await place(page, 1)}`);
  });
});
