import { test as nodeTest } from 'node:test';
import { frames, quiet as stillFor, skip, typesetIdle, withApp } from './support/kit.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 600_000 }, fn);
const sentence = (n) => `Sentence ${n} of the reader keeps a place on the page while paragraphs are set line by line and the rag is balanced.`;
const doc = Array.from({ length: 600 }, (_, n) => n % 25 === 0 ? `## Part ${n}` : n % 11 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)}` : `P${n} ` + Array.from({ length: 3 }, (_, i) => sentence(n + i)).join(' ')).join('\n\n') + '\n';
test('geo landing holds across edits', async () => {
  await withApp({ files: { '/r/long.md': doc, '/r/other.md': '# Other\n\nshort\n' }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page);
    const line = () => page.evaluate(() => { const v = window.__marxyHandle.panes().panes[0].view; const sc = v.scroller; const y = 0.4 * sc.clientHeight; const els = [...document.querySelectorAll('#doc > *')]; const e = els.find((x) => { const r = x.getBoundingClientRect(); return r.top <= y && r.bottom > y; }); const tx = new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes.subarray(+e?.getAttribute('data-marxy-s'), +e?.getAttribute('data-marxy-s') + 12)); return { t: tx, s: e?.getAttribute('data-marxy-s'), top: Math.round(sc.scrollTop), h: sc.scrollHeight }; });
    const settle = async () => { await stillFor(page); await frames(page, 4); };
    const edit = (frac, text, len = 0) => page.evaluate(async ({ frac, text, len }) => { const h = window.__marxyHandle; const s = h.document().snapshot(); const t = new TextDecoder().decode(s.buffer.bytes); const at = new TextEncoder().encode(t.slice(0, Math.floor(frac * t.length))).length; await h.dispatch({ type: 'apply', range: { file: '/r/long.md', start: at, end: at + len }, replacement: text, label: 'e', baseVersion: s.version }); }, { frac, text, len });
    const act = (type) => page.evaluate((type) => window.__marxyHandle.dispatch({ type }), type);
    const byteOf = (needle) => page.evaluate((n) => { const t = new TextDecoder().decode(window.__marxyHandle.document().snapshot().buffer.bytes); return new TextEncoder().encode(t.slice(0, t.indexOf(n))).length; }, needle);
    const out = [];
    const tall = 'A new paragraph. '.repeat(40) + '\n\n';
    const disk = (at, text) => page.evaluate(async ({ at, text }) => { const h = window.__marxyHandle; const path = '/r/long.md'; const t = new TextDecoder().decode(await h.shell.readFile(path)); await h.shell.writeFileAtomic(path, new TextEncoder().encode(t.slice(0, at) + text + t.slice(at))); h.shell.emit([{ kind: 'modified', path }]); }, { at, text });
    for (const how of ['none', 'disk-above-while-away', 'store-edit-before-leaving', 'disk-below-while-away']) {
      await page.evaluate(() => window.__marxyHandle.open('/r/long.md')); await settle();
      await page.evaluate(() => { const sc = window.__marxyHandle.panes().panes[0].view.scroller; sc.scrollTop = 0.55 * (sc.scrollHeight - sc.clientHeight); }); await settle();
      await page.evaluate(() => { window.__marxyHandle.panes().panes[0].view.scroller.scrollBy(0, 211); }); await settle();
      const l0 = await line(); out.push([how + ' start', l0]);
      if (how === 'store-edit-before-leaving') { await edit(0.05, tall); await settle(); out.push(['  edited above', await line()]); }
      await page.evaluate(() => window.__marxyHandle.open('/r/other.md')); await settle();
      if (how === 'disk-above-while-away') await disk(300, tall);
      if (how === 'disk-below-while-away') await disk(300000, tall);
      await settle();
      await page.keyboard.press('Alt+ArrowLeft'); await settle(); await settle();
      out.push(['  back', await line(), await page.evaluate(() => window.__marxyHandle.currentPath())]);
      await act('undo').catch(() => {}); await settle();
    }
    console.log(out.map((o) => o[0] + ' => ' + JSON.stringify(o[1])).join('\n'));
  });
});
