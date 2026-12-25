// The words that changed between paired lines of a diff (core's diff/words.ts), marked on lines the highlighter has
// already split. Each line's text is unchanged, so copy, find and the byte map read what they read before.
import { pairChangedLines, wordWork } from '@marxy/core/src/diff/words.ts';
import { DIFF_LINE_ADD, DIFF_LINE_DEL } from '@marxy/core/src/highlight/line-classes.ts';

export interface DiffRow {
  readonly el: HTMLElement;
  readonly lineClass: string | undefined;
  /** The line's source text, its `+` or `-` first. */
  readonly source: string;
}

const PAIRED = 'marxy-diff-paired';

function paint(row: DiffRow, tokens: readonly string[], changed: readonly boolean[], cls: string): void {
  const marker = row.source[0]!;
  const first = row.el.firstChild;
  const markerNode = first instanceof HTMLElement && first.textContent === marker ? first : document.createTextNode(marker);
  const parts: Node[] = [markerNode];
  let plain = '';
  tokens.forEach((t, k) => {
    if (!changed[k]) {
      plain += t;
      return;
    }
    if (plain) parts.push(document.createTextNode(plain));
    plain = '';
    const word = document.createElement('span');
    word.className = cls;
    word.textContent = t;
    parts.push(word);
  });
  if (plain) parts.push(document.createTextNode(plain));
  row.el.replaceChildren(...parts);
  row.el.classList.add(PAIRED);
}

/** The longest line drawn whole for a word of it that changed: a long paragraph, never a file that is one line. */
const LINE_MAX = 10_000;

/**
 * Marks changed words over `rows`, a code block's lines in order. A line the highlighter cut short for its length is drawn
 * whole when a word in it changed: cut, the two sides would read the same. The rows are drawn in one go, so their runs
 * share one allowance of work. The short runs come first: when it does not go round, what is left as it is are the
 * longest runs and not whatever stands below them.
 */
export function markWordChanges(rows: readonly DiffRow[]): void {
  const whole = (r: DiffRow): boolean => r.source.length <= LINE_MAX;
  const runs: { readonly dels: DiffRow[]; readonly adds: DiffRow[]; readonly size: number }[] = [];
  let k = 0;
  while (k < rows.length) {
    if (rows[k]!.lineClass !== DIFF_LINE_DEL) {
      k++;
      continue;
    }
    const dels: DiffRow[] = [];
    while (k < rows.length && rows[k]!.lineClass === DIFF_LINE_DEL) dels.push(rows[k++]!);
    const adds: DiffRow[] = [];
    while (k < rows.length && rows[k]!.lineClass === DIFF_LINE_ADD) adds.push(rows[k++]!);
    // Every line of the one side may be held against every line of the other.
    if (adds.length > 0) runs.push({ dels, adds, size: length(dels) * length(adds) });
  }
  runs.sort((a, b) => a.size - b.size);
  const work = wordWork();
  for (const { dels, adds } of runs) {
    if (work.hit) return;
    for (const pair of pairChangedLines(dels.map((r) => r.source.slice(1)), adds.map((r) => r.source.slice(1)), work)) {
      const del = dels[pair.del]!;
      const add = adds[pair.add]!;
      if (!whole(del) || !whole(add)) continue;
      paint(del, pair.delTokens, pair.delChanged, 'marxy-diff-del-word');
      paint(add, pair.addTokens, pair.addChanged, 'marxy-diff-add-word');
    }
  }
}

/** The characters in `rows`. */
const length = (rows: readonly DiffRow[]): number => rows.reduce((n, r) => n + r.source.length, 0);
