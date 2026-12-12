const enc = new TextEncoder();
function mkdoc(eol, stray) {
  let s = '';
  for (let i = 0; i < 120; i++) s += `## Heading ${i} 😀 é${eol}${eol}Paragraph ${i} with *emph* and \`code\` 日本語 😀.${eol}${eol}- item a${i}${eol}- item b${i}${eol}${eol}`;
  const b = [...enc.encode(s)];
  if (stray) b.splice(900, 0, 0xe9);
  return new Uint8Array(b);
}
const withTimeout = (p, label) => Promise.race([p, new Promise((_, r) => setTimeout(() => r(new Error('STALL ' + label)), 10000))]);
export default async ({ boot, plantBytes, open }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  for (const [name, eol, stray] of [['lf', '\n', false], ['crlfstray', '\r\n', true]]) {
    const path = `/demo/scatter-${name}.md`;
    await plantBytes(page, path, mkdoc(eol, stray));
    await open(page, path, 1500);
    const rep = await withTimeout(page.evaluate(async ([path, name]) => {
      const pane = window.marxy.handle.panes().panes.find((p) => p.path() === path);
      const store = pane.content.store();
      const out = [];
      const ranges = () => [...document.querySelectorAll('[data-marxy-s]')].filter((e) => e.closest('article, main') && pane.article?.contains(e)).map((e) => [e.dataset.marxyS, e.dataset.marxyE, e.tagName].join(':'));
      const snapOf = () => { const b = store.snapshot().buffer; return { len: b.bytes.length, tl: b.text.length, eol: b.eol, bom: b.bom, bl: b.offsets.byteLength, text: b.text, at: [0, 1, 7, 500, 1000, b.text.length].map((u) => b.offsets.at(u)) }; };
      const settle = () => new Promise((r) => setTimeout(r, 120));
      // scattered inserts: every 3rd line start, 260 edits (past the 256-piece reset)
      const edits = []; const t0 = performance.now();
      for (let i = 0; i < 260; i++) {
        const b = store.snapshot().buffer.bytes;
        // find a line start near a pseudo-random byte
        let at = (i * 2654435761 >>> 0) % (b.length - 10);
        while (at > 0 && b[at - 1] !== 0x0a) at--;
        // keep off a CR LF split
        const rep = ['X', 'é', '😀', 'ab'][i % 4];
        const ok = await store.apply({ range: { file: path, start: at, end: at }, replacement: rep, label: 'probe' });
        if (!ok) out.push('apply refused at ' + i);
        if (i % 40 === 0) await settle();
      }
      await settle();
      out.push('applied in ' + Math.round(performance.now() - t0) + 'ms'); const edited = store.snapshot().buffer.bytes.slice();
      const midRanges = ranges();
      const midSnap = snapOf();
      let n = 0;
      while (await store.undo()) { n++; if (n % 60 === 0) await settle(); }
      await settle();
      out.push('undid ' + n);
      const undone = snapOf(); const undoneRanges = ranges();
      let m = 0;
      while (await store.redo()) { m++; }
      await settle();
      out.push('redid ' + m + ' bytesEqualEdited ' + (store.snapshot().buffer.bytes.length === edited.length && store.snapshot().buffer.bytes.every((v, i) => v === edited[i])));
      return { out, midLen: midRanges.length, undoneRanges: undoneRanges.length, midSnap: { ...midSnap, text: undefined }, undone: { ...undone, text: undefined }, edited: Array.from(edited.slice(0, 0)).length };
    }, [path, name]), name);
    console.log(name, JSON.stringify(rep));
  }
};
