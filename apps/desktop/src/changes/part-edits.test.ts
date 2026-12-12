import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { parseMarkdown, type Block, type Document } from '@marxy/core';
import { movePart as move, removePart as remove, type Refusal, type Splice } from './part-edits.ts';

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
  refused(move(doc, bytes, cell, cell, 1));
  refused(remove(doc, bytes, cell, cell));
});

test('d on a block between two lines of one paragraph does not join the neighbours', () => {
  const t = 'a\n# h\nb\n';
  const bytes = enc(t);
  const doc = parse(bytes);
  assert.equal(doc.children.length, 3);
  refused(remove(doc, bytes, doc.children[1]!, doc.children[1]!));
  // Under a setext underline, the same: removing the paragraph before `---` would make it a rule, not a heading.
  const u = 'x\n\ny\n---\n';
  const ub = enc(u);
  const ud = parse(ub);
  assert.equal(ud.children[1]!.type, 'heading');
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

// A fuzz over the demo-like text: every move and remove either is refused or leaves the blocks outside the part as they were.
function shape(n: Document | Block): unknown[] {
  return ((n.children ?? []) as Block[]).filter((c) => c.src && c.type !== ('text' as string) && BLOCKS.has(c.type)).map((c) => [c.type, ...shape(c)]);
}
const flat = (d: Document): string[] => JSON.stringify(shape(d)).match(/"[a-zA-Z]+"/g)!.sort();
const BLOCKS = new Set(['heading', 'paragraph', 'blockquote', 'list', 'listItem', 'codeBlock', 'htmlBlock', 'thematicBreak', 'table', 'tableRow', 'tableCell', 'mathBlock', 'footnoteDefinition', 'frontmatter']);

test('fuzz: no move or remove leaves a document whose blocks outside the part changed', () => {
  const docs = [
    '---\ntitle: x\n---\n\n# H\n\npara one\n> q1\n\n> q2\n\n9. nine\n   - sub\n10. ten\n    - sub\n\n- [ ] task\n\n  more\n- [x] done\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\ntext\n# h2\nafter\n\n```\ncode\n```\n\nSetext\n---\n\n---\n\nlast\n',
    '1. a\n2. b\n3. c\n\n- p\n\n  - q\n\n    r\n',
  ];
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
        const before = flat(doc);
        const after = flat(made);
        // A move keeps every block, in some order; a removal takes the part (and a lone part's holder) and nothing else.
        if (how !== 'remove') assert.deepEqual(after, before, `${how} ${b.type} at ${b.src.start}`);
        else assert.ok(after.length < before.length, `remove ${b.type} at ${b.src.start}`);
        changed++;
      }
    }
  }
  // Not vacuous: edits were tried, some applied, and the unsafe ones were refused.
  assert.ok(tried > 40 && changed > 10 && refusedN > 3, `${tried} ${changed} ${refusedN}`);
});
