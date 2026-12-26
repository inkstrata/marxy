// The first part of a large document is the beginning of its whole parse: every top-level block with the same kind and
// range, and node for node the same where the file holds no definition. Over the corpus and structured random documents,
// at many sizes, and for the shapes that cross the size asked for: a fence, an HTML block, a list, a table, a paragraph.
//
// `FIRST_PART_SEEDS=2000 node --test --experimental-strip-types packages/core/src/parse/first-part.test.ts` takes more seeds.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import type { Document } from '../contracts/ast.ts';
import { parseFirstPart } from './first-part.ts';
import { holdsDefinitions } from './from-mdast.ts';
import { parseMarkdown } from './parse.ts';
import { BLOCKS, generated, HOSTILE_BLOCKS, random } from './testing/structured.ts';

const SEEDS = Number(process.env.FIRST_PART_SEEDS ?? 200);
const corpus = new URL('../../../../fixtures/corpus/', import.meta.url);
const files = readdirSync(corpus).filter((name) => name.endsWith('.md')).sort();
const encode = (text: string): Uint8Array => new TextEncoder().encode(text);

/** The part of `bytes` at `size`, held to the whole parse; null when there is none. */
function held(bytes: Uint8Array, size: number, where: string, whole = parseMarkdown(bytes, { file: '/f.md' })): Document | null {
  const part = parseFirstPart(bytes, { file: '/f.md', size, least: 1 });
  if (part === null) return null;
  const cut = part.src.end;
  assert.ok(cut <= size * 2 && cut < bytes.length, `${where}: cut at ${cut}`);
  const n = part.children.length;
  assert.equal(whole.children[n]?.src.start, cut, `${where}: the next block starts where the part ends`);
  if (!holdsDefinitions(whole)) assert.equal(JSON.stringify(part.children), JSON.stringify(whole.children.slice(0, n)), `${where}: the same blocks`);
  else assert.deepEqual(part.children.map((b) => [b.type, b.src]), whole.children.slice(0, n).map((b) => [b.type, b.src]), `${where}: the same blocks, whatever is in them`);
  return part;
}

test('the first part of every corpus file is the beginning of its whole parse, at many sizes', () => {
  let parts = 0;
  for (const name of files) {
    const bytes = new Uint8Array(readFileSync(new URL(name, corpus)));
    if (bytes.length > 200_000) continue;
    const whole = parseMarkdown(bytes, { file: '/f.md' });
    for (const share of [0.03, 0.1, 0.2, 0.35, 0.48]) if (held(bytes, Math.ceil(bytes.length * share), `${name} @${share}`, whole) !== null) parts++;
  }
  // Not a vacuous pass: most sizes of most files really were cut.
  assert.ok(parts > files.length * 2, `${parts} parts of ${files.length} files`);
});

test('the first part of structured random documents, hostile ones among them, is the beginning of the whole parse', () => {
  let parts = 0;
  for (let seed = 1; seed <= SEEDS; seed++) {
    const next = random(seed);
    let text = generated(next);
    if (seed % 3 === 0) for (let i = 0; i < 12; i++) text += `${HOSTILE_BLOCKS[Math.floor(next() * HOSTILE_BLOCKS.length)]!}\n${BLOCKS[Math.floor(next() * BLOCKS.length)]!}\n`;
    const bytes = encode(text);
    const whole = parseMarkdown(bytes, { file: '/f.md' });
    for (let size = 7; size < bytes.length / 2; size += 1 + Math.floor(next() * 60)) if (held(bytes, size, `seed ${seed} @${size}`, whole) !== null) parts++;
  }
  assert.ok(parts > SEEDS, `${parts} parts of ${SEEDS} documents`);
});

const prose = (n: number): string => Array.from({ length: n }, (_, i) => `Paragraph ${i} of ordinary words, and a few more of them.\n\n`).join('');

test('a block that crosses the size asked for is never cut: the part ends where it opens', () => {
  const crossing: Record<string, string> = {
    fence: `~~~js\n${'code\n\n'.repeat(3000)}~~~\n\n`,
    'an open fence': `~~~js\n${'code\n\n'.repeat(3000)}`,
    'an HTML block': `<!--\n${'words\n\n'.repeat(3000)}-->\n\n`,
    'a loose list': `${'- an item\n\n'.repeat(3000)}`,
    'a tight list': `${'- an item\n'.repeat(3000)}\n`,
    table: `| a | b |\n|---|---|\n${'| 1 | 2 |\n'.repeat(3000)}\n`,
    paragraph: `${'one long paragraph\n'.repeat(3000)}\n`,
  };
  for (const [name, block] of Object.entries(crossing)) {
    const before = `# Title\n\n${prose(100)}`;
    const bytes = encode(before + block + prose(1000));
    const part = held(bytes, before.length + 4000, name);
    assert.equal(part?.src.end, before.length, name);
  }
});

test('the first part of a file of labels and titles over and over is the beginning of the whole parse', () => {
  const units = ['[a](b (c ', '](b (c) ) ', `![x${'\t'.repeat(40)}]]] `, '[a] [^a] ![^a] '];
  for (const [i, unit] of units.entries()) for (const head of ['', '[a]: u\n\n[^a]: n\n\n']) {
    const paragraph = `${unit.repeat(20)})\n\n`;
    assert.ok(held(encode(head + paragraph.repeat(100)), 5000 + i, `${JSON.stringify(unit)} after ${JSON.stringify(head)}`));
  }
});

test('a list 300 KB long: the part ends before it, and a file that begins with it has none', () => {
  const list = '- an item of the list\n'.repeat(14_000);
  const before = `# Title\n\n${prose(200)}`;
  assert.equal(held(encode(before + list), 64 * 1024, 'after prose')?.src.end, before.length);
  assert.equal(parseFirstPart(encode(list), { size: 64 * 1024 }), null);
});

test('there is no first part of a small file, of one long line, or under front matter that never closes', () => {
  assert.equal(parseFirstPart(encode(prose(100)), { size: 64 * 1024 }), null);
  assert.equal(parseFirstPart(encode('word '.repeat(200_000)), { size: 64 * 1024 }), null);
  assert.equal(parseFirstPart(encode(`---\ntitle: x\n\n${prose(5000)}`), { size: 64 * 1024 }), null);
  assert.ok(parseFirstPart(encode(`---\ntitle: x\n---\n\n${prose(5000)}`), { size: 64 * 1024 }));
});
