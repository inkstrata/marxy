const mk = (cols, rows, ragged) => {
  const head = Array.from({ length: cols }, (_, i) => 'column' + i + 'x').join(',');
  const body = Array.from({ length: rows }, (_, r) => Array.from({ length: (ragged && r === ragged) ? cols + 12 : cols }, (_, c) => 'value-' + r + '-' + c).join(',')).join('\n');
  return head + '\n' + body + '\n';
};
const md = (cols, rows) => {
  const row = (f) => '| ' + Array.from({ length: cols }, (_, c) => f(c)).join(' | ') + ' |';
  return [row((c) => 'head' + c + 'longname'), row(() => '---'), ...Array.from({ length: rows }, (_, r) => row((c) => r < 12 ? 'cell ' + r + ' ' + c : (c === 5 ? 'a very long wordy cell that breaks things here' : 'x'))) ].join('\n') + '\n';
};
export default async ({ boot, open, plantText }) => {
  const page = await boot('plans/pg16-upgrade-plan.md');
  const cases = { 'a.csv': mk(14, 20, 0), 'b.csv': mk(14, 20, 9), 'c.md': md(14, 20), 'd.csv': mk(30, 3000, 0) };
  for (const [n, t] of Object.entries(cases)) {
    await plantText(page, '/demo/' + n, t); await open(page, '/demo/' + n); await page.waitForTimeout(2000);
    const r = await page.evaluate(() => {
      const boxes = [...document.querySelectorAll('table:not(.marxy-reading-table), .marxy-reading-scroll')];
      return boxes.map((b) => {
        const note = b.matches('table') ? b : b.parentElement.querySelector(':scope > .marxy-reading-foot');
        const rows = [...b.querySelectorAll('tr')];
        return { cut: b.hasAttribute('data-marxy-cut'), more: b.getAttribute('data-marxy-more'), words: note?.getAttribute('data-marxy-more-cols'), room: b.clientWidth, sw: b.scrollWidth, headCells: b.querySelector('tr')?.cells.length, maxCells: Math.max(...rows.slice(0, 40).map((r) => r.cells.length)) };
      });
    });
    console.log(n, JSON.stringify(r));
  }
};
