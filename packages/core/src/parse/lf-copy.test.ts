import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lfParseOf } from './lf-copy.ts';
import { parseMarkdown } from './parse.ts';

const enc = new TextEncoder();
const fixtures = fileURLToPath(new URL('../../../../fixtures', import.meta.url));
const markdownIn = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return markdownIn(path);
    return name.endsWith('.md') && statSync(path).size < 200_000 ? [path] : [];
  });

const BLOCKS = [
  '---\ntitle: é\n---\n\n# H 日本\n\nsoft\nbreak  \nhard\\nbreak\n',
  '```js\na\n\nb\n```\n\n    indented\n    code\n\n$$\nx\ny\n$$\n\n<div>\nraw\n</div>\n',
  '- [ ] a\n  more\n\n- b\n\n> [!NOTE]\n> quoted\n> lines\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n',
  'A [link](http://x "two\nlines") and `co\nde` <span\ntitle="a">x</span>[^1] ![i\nj](p.png)\n\n[^1]: note\n    more\n\n[r]: http://x\n  "t\nu"\n\n[r]\n\nSetext\nheading\n===\n\ntrailing',
];

test('a restated parse is the parse of the LF copy: line ends and a byte-order mark', () => {
  const texts = [...BLOCKS, BLOCKS.join('\n'), ...markdownIn(fixtures).map((p) => readFileSync(p, 'utf8'))];
  let n = 0;
  for (const source of texts) {
    const lf = source.replace(/^\uFEFF+/, '').replace(/\r\n|\r/g, '\n');
    const expected = parseMarkdown(enc.encode(lf), { file: 'f.md' });
    for (const [mark, eol] of [['\uFEFF', '\n'], ['', '\r\n'], ['\uFEFF', '\r\n'], ['', '\r']] as const) {
      const bytes = enc.encode(mark + lf.replace(/\n/g, eol));
      const pair = lfParseOf(bytes, parseMarkdown(bytes, { file: 'f.md' }));
      assert.equal(pair?.text, lf);
      assert.deepEqual(pair!.doc, expected, `${JSON.stringify(mark + eol)} ${JSON.stringify(source.slice(0, 60))}`);
      n++;
    }
  }
  assert.ok(n > 40, `${n} cases`);
});

test('bytes that are not UTF-8, or open with two marks, are not restated', () => {
  for (const bytes of [new Uint8Array([0x61, 0xff]), enc.encode('\uFEFF\uFEFFa\n')]) {
    assert.equal(lfParseOf(bytes, parseMarkdown(bytes)), null);
  }
});
