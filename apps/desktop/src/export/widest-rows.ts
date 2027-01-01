// The rows of a data file's table that say how wide its columns must be, so the table is measured by a few rows and not by
// laying out thousands: for each column, the row with its longest word, and the row with its longest piece where a hyphen,
// a slash or an ideograph also ends a line.

/** Runs with no space, and runs with no place at all where a browser may end a line. */
const RUNS = [/[^\s\u200b]+/g, /[^\s\u200b\-/?\u2e80-\u9fff\uac00-\ud7af\uff00-\uffef]+/g] as const;

/** How wide a run of text is in `font`, from the widths of its characters: near enough to say which of two is wider. */
function ruler(font: string): (run: string) => number {
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return (run) => run.length;
  ctx.font = font;
  const known = new Map<string, number>();
  return (run) => {
    let px = 0;
    for (const ch of run) {
      let w = known.get(ch);
      if (w === undefined) known.set(ch, (w = ctx.measureText(ch).width));
      px += w;
    }
    return px;
  };
}

/** The rows of `body` holding the widest words of each column, in order. */
export function widestRows(body: HTMLTableSectionElement): HTMLTableRowElement[] {
  const rows = [...body.rows];
  const cell = rows[0]?.cells[0];
  if (!cell) return rows;
  const cs = getComputedStyle(cell);
  const width = ruler(`${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`);
  const kept = new Set<number>();
  for (const run of RUNS) {
    const px: number[] = [];
    const at: number[] = [];
    rows.forEach((row, r) => {
      for (let c = 0; c < row.cells.length; c++) {
        for (const [word] of (row.cells[c]!.textContent ?? '').matchAll(run)) {
          const w = width(word);
          if (w <= (px[c] ?? 0)) continue;
          px[c] = w;
          at[c] = r;
        }
      }
    });
    for (const r of at) kept.add(r);
  }
  return rows.filter((_, r) => kept.has(r));
}
