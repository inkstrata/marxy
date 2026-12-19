import { strict as assert } from 'node:assert';
import { test as nodeTest } from 'node:test';
import { frames, quiet as stillFor, skip, typesetIdle, withApp } from './support/kit.mjs';
const test = (name, fn) => nodeTest(name, { skip, timeout: 600_000 }, fn);
const sentence = (n) => `Sentence ${n} of the reader keeps a place on the page while paragraphs are set line by line and the rag is balanced.`;
function doc(count = 400) {
  const out = ['---\ntitle: Probe\ntags: [a, b]\n---', '# The Title', '[ref1]: http://example.com/one', '[ref2]: http://example.com/two'];
  for (let n = 0; n < count; n++) out.push(n % 25 === 0 ? `## Part ${n}` : n % 11 === 0 ? `- ${sentence(n)}\n- ${sentence(n + 1)}\n- ${sentence(n+2)}` : n % 29 === 0 ? `![pic](./pic${n}.svg) with [ref1] and a note[^${n}]` : n % 17 === 0 ? '```js\nconst x = 1;\nconst y = 2;\n```' : n % 19 === 0 ? '> ' + sentence(n) : Array.from({ length: 3 }, (_, i) => sentence(n + i)).join(' '));
  for (let n = 0; n < count; n += 29) out.push(`[^${n}]: A footnote body for ${n} that runs a little long so it wraps.`);
  return out.join('\n\n') + '\n';
}
const mulberry32 = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
async function install(page) {
  await page.evaluate(async () => {
    const { byteModelOf } = await import('/@fs/' + window.__root + 'packages/core/src/layout/geometry.ts').catch(() => ({}));
    const pi = () => window.__pane ?? 0;
    const view = () => window.__marxyHandle.panes().panes[pi()].view;
    const article = { get a() { return view().host.article; } }.a;
    window.__tableDiff = (pane = 0) => {
      window.__pane = pane; const article = view().host.article;
      const set = view().mountedSet(); const table = set.table(); if (!table) return ['no table'];
      const first = new Map();
      for (const el of article.children) { const i = set.recordOf(el); if (i !== undefined && !first.has(i) && table.record(i).kind !== 'frontmatter') first.set(i, el); }
      const out = [];
      const unit = parseFloat(getComputedStyle(article).lineHeight) / 2;
      const origin = article.getBoundingClientRect().top;
      const top = (el) => el.getBoundingClientRect().top - origin;
      if (first.size === 0) return ['none mounted'];
      const zero = top(first.get(Math.min(...first.keys())));
      const ast = view().document().ast;
      if (table.count !== ast.children.length) out.push(`count ${table.count} vs ast ${ast.children.length}`);
      for (const [i, el] of first) {
        if (el.getClientRects().length === 0) continue;
        if (el.getAttribute('data-marxy-s') != null && ast.children[i] && Number(el.getAttribute('data-marxy-s')) !== ast.children[i].src.start) out.push(`record ${i} el start ${el.getAttribute('data-marxy-s')} vs ast ${ast.children[i].src.start}`);
        const want = Math.round((top(el) - zero) / unit);
        if (Math.abs(table.topUnits(i) - want) > 1) out.push(`record ${i} (${el.tagName}): table ${table.topUnits(i)}, page ${want}`);
        if (out.length > 5) break;
      }
      const pl = set.places();
      if (!pl) out.push('no places');
      else {
        let n = 0;
        for (const [i, el] of first) {
          if (el.getClientRects().length === 0) continue;
          const s0 = Number(el.getAttribute('data-marxy-s'));
          const y = pl.yOf(s0); const real = el.getBoundingClientRect().top - origin;
          if (Math.abs(y - real) > 1.5 * unit + 2) { out.push(`places: record ${i} byte ${s0}: yOf ${y.toFixed(0)} vs page ${real.toFixed(0)}`); if (++n > 2) break; }
        }
      }
      return out;
    };
  });
}
test('geo random edits', async () => {
  const seeds = (process.env.GEO_SEEDS ?? '1,2,3').split(',').map(Number);
  await withApp({ files: { '/r/long.md': doc(), ...Object.fromEntries(Array.from({length:20},(_, k)=>[`/r/pic${k*29}.svg`, '<svg xmlns="http://www.w3.org/2000/svg" width="300" height="217"><rect width="300" height="217" fill="#888"/></svg>'])) }, open: ['/r/long.md'], full: false, viewport: { width: 1280, height: 900 } }, async (page) => {
    await typesetIdle(page); await install(page);
    const fails = []; const trace = [];
    for (const seed of seeds) {
      const rnd = mulberry32(seed * 7919); const rn2 = mulberry32(seed + 5);
      await page.evaluate(() => window.__marxyHandle.open('/r/long.md', {}));
      await stillFor(page); await frames(page, 3);
      if (0) console.log('BASELINE', JSON.stringify(await page.evaluate(() => { const v = window.__marxyHandle.panes().panes[0].view; const set = v.mountedSet(); const t = set.table(); const rows = []; for (let i = 0; i < 6; i++) rows.push(`${i}:${t.record(i).kind}/${t.record(i).units}/top${t.topUnits(i)}`); const els = [...v.host.article.children].slice(0, 6).map((e) => `${e.tagName}.${e.className}@${e.getAttribute('data-marxy-s')}:${Math.round(e.getBoundingClientRect().top)}:rec${set.recordOf(e)}`); return { diff: window.__tableDiff(), rows, els }; }))); 
      for (let step = 0; step < 22; step++) {
        const roll = rnd(); const pos = rnd(); const pick = rnd(); const rn = rnd();
        const what = await page.evaluate(async ({ roll, pos, pick, rn }) => {
          const h = window.__marxyHandle; const store = h.document(); const v = h.panes().panes[0].view;
          const snap = store.snapshot();
          const text = new TextDecoder().decode(snap.buffer.bytes);
          const enc = new TextEncoder();
          const PIECES = ['Words typed in.\n\n', '# A heading\n\n', '- item\n- item\n\n', '> quote\n\n', '```js\nconst x = 1;\n```\n\n', '| a | b |\n|---|---|\n| 1 | 2 |\n\n', '\n\n\n', 'x', '## Moved\n\nbody\n\n'];
          if (roll < 0.12 && snap.canUndo) { await h.dispatch({ type: 'undo' }); return 'undo'; }
          if (roll < 0.2 && snap.canRedo) { await h.dispatch({ type: 'redo' }); return 'redo'; }
          if (roll < 0.28) { const sc = v.scroller; sc.scrollTop = pos * (sc.scrollHeight - sc.clientHeight); return 'scroll ' + Math.round(sc.scrollTop); }
          if (roll < 0.36) {
            const heads = [...snap.ast.children].filter((b) => b.type === 'heading' || b.kind === 'heading');
            if (heads.length) { const hd = heads[Math.floor(pick * heads.length)]; const { runOutlineAction } = await import('/src/frame/model/outline.ts'); try { await runOutlineAction(h, store, hd.src.start, rn < 0.5 ? 'move-up' : 'move-down'); } catch (e) { return 'move err ' + e.message; } return 'move ' + (rn < 0.5 ? 'up' : 'down') + ' @' + hd.src.start; }
          }
          if (roll < 0.5) {
            await v.toggleMode(); await new Promise((r) => setTimeout(r, 400));
            const s2 = store.snapshot(); const t2 = new TextDecoder().decode(s2.buffer.bytes);
            const a2 = new TextEncoder().encode(t2.slice(0, Math.floor(pos * t2.length))).length;
            if (rn < 0.5) await h.dispatch({ type: 'apply', range: { file: '/r/long.md', start: a2, end: a2 }, replacement: PIECES[Math.floor(pick * PIECES.length)], label: 'e', baseVersion: s2.version });
            else if (s2.canUndo) await h.dispatch({ type: 'undo' });
            await v.toggleMode(); return 'source-edit ' + (rn < 0.5 ? 'apply' : 'undo');
          }
          const at = Math.floor((rn < 0.4 ? pos * 0.04 : pos) * text.length);
          const start = enc.encode(text.slice(0, at)).length;
          const end = enc.encode(text.slice(0, at + Math.floor(rn * 60))).length;
          const piece = PIECES[Math.floor(pick * PIECES.length)];
          await h.dispatch({ type: 'apply', range: { file: '/r/long.md', start, end }, replacement: piece, label: 'edit', baseVersion: snap.version });
          return `apply @${start}-${end} ${JSON.stringify(piece).slice(0, 20)}`;
        }, { roll, pos, pick, rn });
        if (rn2() < 0.15) { await page.setViewportSize({ width: 900 + Math.floor(rn2() * 500), height: 900 }); }
        await stillFor(page); await frames(page, 3);
        let diff = await page.evaluate(() => window.__tableDiff(0));
        
        trace.push(what); if (diff.length) { fails.push(`seed ${seed} step ${step} after ${what}: ${diff.join(' ; ')}`); console.log(fails.at(-1)); break; }
      }
    }
    console.log('TRACE', trace.slice(0,60).join(' | ')); console.log('FAILS', JSON.stringify(fails, null, 1));
  });
});
