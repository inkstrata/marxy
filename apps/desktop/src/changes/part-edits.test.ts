import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown, type Block, type Document } from '@marxy/core';
import { growth, describeGrowth } from '../../../../packages/core/src/testing/growth.ts';
import { CELL_REFUSAL, movePart as move, removePart as remove, type Refusal, type Splice } from './part-edits.ts';

const ok = (s: Splice | Refusal | null): Splice => {
  assert.ok(s && !('refused' in s), 'the edit was refused');
  return s as Splice;
};
const movePart = (...a: Parameters<typeof move>): Splice => ok(move(...a));
const removePart = (...a: Parameters<typeof remove>): Splice => ok(remove(...a));
const refused = (s: Splice | Refusal | null): void => assert.ok(s && 'refused' in s, 'the edit should be refused');

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const dec = (b: Uint8Array): string => new TextDecoder().decode(b);
const parse = (b: Uint8Array): Document => parseMarkdown(b, { file: 't.md' });
const apply = (bytes: Uint8Array, s: Splice): Uint8Array => {
  const out = new Uint8Array(bytes.length - (s.range.end - s.range.start) + s.replacement.length);
  out.set(bytes.subarray(0, s.range.start), 0);
  out.set(s.replacement, s.range.start);
  out.set(bytes.subarray(s.range.end), s.range.start + s.replacement.length);
  return out;
};
const blockAtStart = (doc: Document, start: number): Block => {
  let found: Block | null = null;
  const walk = (n: Document | Block): void => {
    for (const c of (n.children ?? []) as Block[]) {
      if (!c.src) continue;
      // The innermost holder starting there: a list item, not the list it opens.
      if (c.src.start === start && c.type !== 'paragraph') found = c;
      walk(c);
    }
  };
  walk(doc);
  return found ?? doc.children.find((c) => c.src.start === start)!;
};

const TEXT = '# A\r\n\r\npara one\r\nline two\r\n\r\n- a\n- b\n  - b1\n- c\n\nlast paragraph';

test('a paragraph moved down and back up is byte for byte the file it was, CRLF and no final newline kept', () => {
  const bytes = enc(TEXT);
  const doc = parse(bytes);
  const para = doc.children[1]!;
  const down = movePart(doc, bytes, para, para, 1);
  const mid = apply(bytes, down);
  assert.equal(dec(mid), '# A\r\n\r\n- a\n- b\n  - b1\n- c\r\n\r\npara one\r\nline two\n\nlast paragraph');
  const doc2 = parse(mid);
  const moved = doc2.children.find((c) => c.src.start === down.landed)!;
  assert.equal(moved.type, 'paragraph');
  const up = movePart(doc2, mid, moved, moved, -1);
  assert.equal(dec(apply(mid, up)), TEXT);
});

test('a list item trades with its sibling, nested list and all', () => {
  const bytes = enc(TEXT);
  const doc = parse(bytes);
  const b = blockAtStart(doc, TEXT.indexOf('- b'));
  assert.equal(b.type, 'listItem');
  const s = movePart(doc, bytes, b, b, -1);
  const mid = apply(bytes, s);
  assert.ok(dec(mid).includes('- b\n  - b1\n- a\n- c'));
  assert.equal(s.landed, TEXT.indexOf('- a'));
  const again = parse(mid);
  const back = movePart(again, mid, blockAtStart(again, s.landed), blockAtStart(again, s.landed), 1)!;
  assert.equal(dec(apply(mid, back)), TEXT);
});

test('nothing to move past at the edges', () => {
  const bytes = enc(TEXT);
  const doc = parse(bytes);
  assert.equal(move(doc, bytes, doc.children[0]!, doc.children[0]!, -1), null);
  assert.equal(move(doc, bytes, doc.children.at(-1)!, doc.children.at(-1)!, 1), null);
});

test('d removes a part and the gap after it; the last part takes the gap before it', () => {
  const bytes = enc(TEXT);
  const doc = parse(bytes);
  assert.equal(dec(apply(bytes, removePart(doc, bytes, doc.children[1]!, doc.children[1]!))), '# A\r\n\r\n- a\n- b\n  - b1\n- c\n\nlast paragraph');
  const last = doc.children.at(-1)!;
  assert.equal(dec(apply(bytes, removePart(doc, bytes, last, last))), TEXT.slice(0, TEXT.indexOf('\n\nlast')));
  const c = blockAtStart(doc, TEXT.indexOf('- c'));
  assert.ok(dec(apply(bytes, removePart(doc, bytes, c, c))).includes('  - b1\n\nlast'));
});

test('a run of parts moves as one', () => {
  const t = 'one\n\ntwo\n\nthree\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  const s = movePart(doc, bytes, doc.children[0]!, doc.children[1]!, 1);
  assert.equal(dec(apply(bytes, s)), 'three\n\none\n\ntwo\n');
  assert.equal(s.landed, 'three\n\n'.length);
});

test('an ordered list keeps its start number when its first item is moved or removed, and a move and its inverse are byte-exact', () => {
  const t = 'Intro.\n\n3. three\n4. four\n   more four\n5. five\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  const first = blockAtStart(doc, t.indexOf('3.'));
  const down = movePart(doc, bytes, first, first, 1);
  const mid = apply(bytes, down);
  assert.equal(dec(mid), 'Intro.\n\n3. four\n   more four\n4. three\n5. five\n');
  assert.equal(down.landed, dec(mid).indexOf('4. three'));
  const again = parse(mid);
  const moved = blockAtStart(again, down.landed);
  assert.equal(dec(apply(mid, movePart(again, mid, moved, moved, -1))), t);
  const up = movePart(doc, bytes, blockAtStart(doc, t.indexOf('4.')), blockAtStart(doc, t.indexOf('4.')), -1)!;
  assert.equal(dec(apply(bytes, up)), 'Intro.\n\n3. four\n   more four\n4. three\n5. five\n');
  assert.equal(up.landed, t.indexOf('3.'));
  assert.equal(dec(apply(bytes, removePart(doc, bytes, first, first))), 'Intro.\n\n3. four\n   more four\n5. five\n');
  const mixed = enc('- a\n- b\n');
  const md = parse(mixed);
  assert.equal(dec(apply(mixed, movePart(md, mixed, blockAtStart(md, 0), blockAtStart(md, 0), 1))), '- b\n- a\n');
});

const top = (t: string, n: number): { bytes: Uint8Array; doc: Document; b: Block } => {
  const bytes = enc(t);
  const doc = parse(bytes);
  return { bytes, doc, b: doc.children[n]! };
};

test('a part is not moved above front matter, nor into a quote it would join', () => {
  const a = top('---\ntitle: x\n---\n\npara\n', 1);
  refused(move(a.doc, a.bytes, a.b, a.b, -1));
  const m = top('one\n> q\n\ntwo\n', 0);
  refused(move(m.doc, m.bytes, m.doc.children[0]!, m.doc.children[0]!, 1));
});

test('a paragraph under a task text is not moved up through it', () => {
  const t = '- [ ] task\n\n  more\n\nafter\n';
  const doc = parse(enc(t));
  const item = blockAtStart(doc, 0);
  const second = item.children![1] as Block;
  assert.equal(second.type, 'paragraph');
  refused(move(doc, enc(t), second, second, -1));
});

test('items on both sides of 9. and 10. keep their nested lists', () => {
  const t = '9. nine\n   - sub\n10. ten\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  const nine = blockAtStart(doc, 0);
  const s = move(doc, bytes, nine, nine, 1);
  // Either the move keeps the nested list inside its item, or it is refused: never a list pulled out.
  if ('refused' in (s ?? {})) return;
  const made = parse(apply(bytes, s as Splice));
  assert.equal(made.children.length, 1);
  assert.deepEqual(flat(made), flat(doc));
});

test('a table cell has no move or remove', () => {
  const t = '| a | b |\n|---|---|\n| 1 | 2 |\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  const cell = ((doc.children[0] as Block).children![0] as Block).children![0] as Block;
  assert.equal(cell.type, 'tableCell');
  assert.deepEqual(move(doc, bytes, cell, cell, 1), { refused: CELL_REFUSAL });
  assert.deepEqual(remove(doc, bytes, cell, cell), { refused: CELL_REFUSAL });
});

test('d on a block between two lines of one paragraph does not join the neighbours', () => {
  const t = 'a\n# h\nb\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  assert.equal(doc.children.length, 3);
  refused(remove(doc, bytes, doc.children[1]!, doc.children[1]!));
  // Under a setext underline, the same: removing the paragraph before `---` would make it a rule, not a heading.
  const u = 'y\n# h\n---\n';
  const ub = enc(u);
  const ud = parse(ub);
  assert.deepEqual(ud.children.map((c) => c.type), ['paragraph', 'heading', 'thematicBreak']);
  refused(remove(ud, ub, ud.children[1]!, ud.children[1]!));
  // The paragraph moved away from its underline would also leave the rule a setext heading.
  refused(move(ud, ub, ud.children[1]!, ud.children[1]!, -1));
});

test('d on the only part of a quote or an item removes the holder, leaving no empty marker', () => {
  const q = top('before\n\n> only\n\nafter\n', 1);
  assert.equal(dec(apply(q.bytes, removePart(q.doc, q.bytes, (q.b.children as Block[])[0]!, (q.b.children as Block[])[0]!))), 'before\n\nafter\n');
  const l = top('- a\n- b\n', 0);
  const items = l.b.children as Block[];
  const inner = items[1]!.children![0] as Block;
  assert.equal(dec(apply(l.bytes, removePart(l.doc, l.bytes, inner, inner))), '- a\n');
  const only = top('x\n\n- only\n', 1);
  const p = ((only.b.children as Block[])[0]!.children as Block[])[0]!;
  assert.equal(dec(apply(only.bytes, removePart(only.doc, only.bytes, p, p))), 'x\n');
});

// The blocks of a document as nested kinds (type, heading level, task state, list order, row header), built here and not by the guard.
const BLOCKS = new Set(['heading', 'paragraph', 'blockquote', 'list', 'listItem', 'codeBlock', 'htmlBlock', 'thematicBreak', 'table', 'tableRow', 'tableCell', 'mathBlock', 'footnoteDefinition', 'frontmatter']);
type Tree = [string, ...Tree[]];
const blocksIn = (n: Document | Block): Block[] => ((n.children ?? []) as Block[]).filter((c) => c.src && BLOCKS.has(c.type));
const label = (b: Block): string => {
  const x = b as unknown as { level?: number; task?: string; ordered?: boolean; header?: boolean };
  return [b.type, x.level, x.task, x.ordered, x.header].join('/');
};
const treeOf = (n: Document | Block): Tree[] => blocksIn(n).map((c): Tree => [label(c), ...treeOf(c)]);
/** `doc`'s tree with `part` removed, or moved past its neighbour: what a correct edit must leave. */
function expectedTree(doc: Document, part: Block, how: 'remove' | -1 | 1): Tree[] {
  const walk = (n: Document | Block): Tree[] => {
    const kids = blocksIn(n);
    const trees = kids.map((c): Tree => [label(c), ...walk(c)]);
    const i = kids.indexOf(part);
    if (i < 0) return trees;
    if (how === 'remove') return trees.filter((_, x) => x !== i);
    const j = i + how;
    [trees[i], trees[j]] = [trees[j]!, trees[i]!];
    return trees;
  };
  return walk(doc);
}
const holderOf = (doc: Document, part: Block): Document | Block => {
  let found: Document | Block = doc;
  const walk = (n: Document | Block): void => {
    for (const c of blocksIn(n)) {
      if (c === part) found = n;
      else walk(c);
    }
  };
  walk(doc);
  return found;
};
const flat = (d: Document): string[] => JSON.stringify(treeOf(d)).match(/"[a-zA-Z]+/g)!.sort();

function fuzzOver(docs: readonly string[]): { tried: number; changed: number; refusedN: number } {
  let tried = 0;
  let changed = 0;
  let refusedN = 0;
  for (const t of docs) {
    const bytes = enc(t);
    const doc = parse(bytes);
    const all: Block[] = [];
    const collect = (n: Document | Block): void => {
      for (const c of (n.children ?? []) as Block[]) {
        if (c.src && BLOCKS.has(c.type)) {
          all.push(c);
          collect(c);
        }
      }
    };
    collect(doc);
    for (const b of all) {
      for (const how of ['remove', -1, 1] as const) {
        const s = how === 'remove' ? remove(doc, bytes, b, b) : move(doc, bytes, b, b, how);
        if (!s) continue;
        tried++;
        if ('refused' in s) {
          refusedN++;
          continue;
        }
        const made = parse(apply(bytes, s));
        // The blocks, nested and in order, are the old ones with the part moved or gone: a lone part's holder goes with it.
        let part = b;
        if (how === 'remove') {
          for (;;) {
            const h = holderOf(doc, part);
            if (h === doc || blocksIn(h).length !== 1 || ['tableRow', 'table'].includes((h as Block).type)) break;
            part = h as Block;
          }
        }
        assert.deepEqual(treeOf(made), expectedTree(doc, part, how), `${how} ${b.type} at ${b.src.start}`);
        changed++;
      }
    }
  }
  return { tried, changed, refusedN };
}

test('fuzz: no move or remove leaves a document whose blocks outside the part changed', () => {
  const docs = [
    '---\ntitle: x\n---\n\n# H\n\npara one\n> q1\n\n> q2\n\n9. nine\n   - sub\n10. ten\n    - sub\n\n- [ ] task\n\n  more\n- [x] done\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\ntext\n# h2\nafter\n\n```\ncode\n```\n\nSetext\n---\n\n---\n\nlast\n',
    '1. a\n2. b\n3. c\n\n- p\n\n  - q\n\n    r\n',
  ];
  const { tried, changed, refusedN } = fuzzOver(docs);
  // Not vacuous: edits were tried, some applied, and the unsafe ones were refused.
  assert.ok(tried > 40 && changed > 10 && refusedN > 3, `${tried} ${changed} ${refusedN}`);
});

test('a move or a remove in the middle of a big page reads the blocks around it, not the page', () => {
  const unit = (i: number): string => (i % 3 === 0 ? `- item ${i}\n- more ${i}\n\n` : i % 3 === 1 ? `## Head ${i}\n\n` : `para ${i}\n\n`);
  const text = Array.from({ length: 3000 }, (_, i) => unit(i)).join('');
  const bytes = enc(text);
  const doc = parse(bytes);
  const reads = new Set<number>();
  doc.children.forEach((c, i) => {
    const kids = c.children;
    Object.defineProperty(c, 'children', { get: () => (reads.add(i), kids) });
  });
  const at = 1500;
  const mid = doc.children[at]!;
  ok(move(doc, bytes, mid, mid, 1));
  assert.ok(reads.size <= 8, `a move read the blocks of ${reads.size} top-level parts`);
  reads.clear();
  ok(remove(doc, bytes, mid, mid));
  // The reparse maps the blocks after the edit; none before it may be read.
  assert.deepEqual([...reads].filter((i) => i < at - 3), [], 'a removal read blocks far before it');
});

test('the guard on a move grows with the page no faster than the reparse under it', () => {
  const make = (n: number): { bytes: Uint8Array; doc: Document } => {
    const bytes = enc(Array.from({ length: n }, (_, i) => `## Head ${i}\n\npara ${i}\n\n`).join(''));
    return { bytes, doc: parse(bytes) };
  };
  const g = growth(make, ({ bytes, doc }) => {
    const part = doc.children[doc.children.length - 4]!;
    return move(doc, bytes, part, part, 1);
  }, { small: 4000 });
  assert.ok(g.exponent < 1.5, describeGrowth('move at the end of a page', g));
});

test('fuzz over generated pages: the blocks come out as the independent tree says, or the edit is refused', () => {
  let seed = 12345;
  const rnd = (n: number): number => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed % n;
  };
  const parts = ['---', '---\ntitle: x\n---', '> q\n>\n> - x', '> q', '- a\n- b', '- a\n\n- b', '1. a\n2. b', '- [ ] t\n\n  more', '| a |\n|---|\n| 1 |', '$$\nm\n$$', '# h', '***', 'text', 'text\nmore', '```\nc\n```', '- a\n  > q\n  - b', '> - a\n>   - b', '9. n\n   - s\n     - d\n10. t\n    - u\n      - v', '- a\n  - b\n    > c\n- d', '8. a\n   > q\n   > - x\n9. b', '> a\n> # h\n> b\n>\n> c', '- a\n  # h\n  b', 'b\n===', '> a\n> # h\n> b', '- a\n  b\n  ===', '- a\n\n  # h\n\n  b', '> a\n>\n> b', '> - a\n>\n>   b', '> x\n===', '- a\n- # h\n- b'];
  const docs = Array.from({ length: 500 }, () => Array.from({ length: 3 + rnd(4) }, () => parts[rnd(parts.length)]!).join(rnd(3) === 0 ? '\n' : '\n\n') + '\n');
  const { tried, changed, refusedN } = fuzzOver(docs);
  assert.ok(tried > 500 && changed > 100 && refusedN > 50, `${tried} ${changed} ${refusedN}`);
});

test('an edit that makes the reparse take the whole file is judged on the whole page', () => {
  // The table moved down puts `---` first: an unclosed front matter, and the list four blocks down becomes text.
  const t = '| a |\n|---|\n| 1 |\n---\n\n$$\nm\n$$\n\n- a\n- b\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  refused(move(doc, bytes, doc.children[0]!, doc.children[0]!, 1));
  // The same with a removal: without the math block the rule is the first line.
  const r = '$$\nm\n$$\n---\n\n***\n\n1. a\n2. b\n\n# h\n';
  const rb = enc(r);
  const rd = parse(rb);
  refused(remove(rd, rb, rd.children[0]!, rd.children[0]!));
});

test('a block between two lines of a quote or an item is not taken or moved when they would join', () => {
  const q = '> a\n> # h\n> b\n>\n> c\n';
  const qb = enc(q);
  const qd = parse(qb);
  const h = (qd.children[0] as Block).children![1] as Block;
  assert.equal(h.type, 'heading');
  refused(remove(qd, qb, h, h));
  const l = '- a\n  # h\n  b\nb\n===\n';
  const lb = enc(l);
  const ld = parse(lb);
  const item = (ld.children[0] as Block).children![0] as Block;
  const hh = item.children!.find((c) => c.type === 'heading') as Block | undefined;
  assert.ok(hh, 'the item holds a heading');
  refused(remove(ld, lb, hh!, hh!));
});
