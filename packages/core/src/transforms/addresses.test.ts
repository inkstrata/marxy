import assert from 'node:assert/strict';
import { test } from 'node:test';
import { parseMarkdown } from '../parse/parse.ts';
import { addressesIn, addressesInPlain, anchorsIn, linksIn } from './addresses.ts';

const of = (text: string) => addressesIn(parseMarkdown(new TextEncoder().encode(text)));

test('a link’s address is found however it is written, and each once', () => {
  const { links } = of('[a](my%20notes.md) [b](<my notes.md>) [c](plan.md "T (x)") [d][r] [r] [e](a(b).md) [f](plan.md)\n\n[r]: /docs/x.md "Title"\n');
  assert.deepEqual(links, ['my%20notes.md', 'my notes.md', 'plan.md', '/docs/x.md', 'a(b).md']);
});

test('pictures are apart from links, and the page’s own HTML is read as the page has it', () => {
  const page = of('[![a](a.png)](a.md)\n\n<p><a title="b href=&quot;no.md&quot; > c" href=\'b&amp;c.md\'><img alt="x" src=b.png></a></p>\n\n<!-- <a href="no.md">x</a> -->\n\nIn a line: <a href="c.md">c</a>, <a href="javascript:x()">no</a>, <script src="no.js"></script>.\n');
  assert.deepEqual(page.links, ['a.md', 'b&c.md', 'c.md']);
  assert.deepEqual(page.pictures, ['a.png', 'b.png']);
});

test('written paths: a folder and an extension, in words, code and front matter, but not a link’s words or its address', () => {
  const page = of('---\nsource: data/in.csv\n---\n\nSee src/main.rs:12, (docs/a.md) and `b/c.ts`; not plan.md, https://x.y/z.md or /etc/x.conf.\n\n[`no/a.md`](no/b.md) <a href="no/c.md">no</a> then d/e.md\n\n```\n[x](no-link.md) f/g.json\n```\n');
  assert.deepEqual(page.written, ['data/in.csv', 'src/main.rs', 'docs/a.md', 'b/c.ts', 'd/e.md', 'f/g.json']);
  assert.deepEqual(page.links, ['https://x.y/z.md', 'no/b.md', 'no/c.md']);
});

test('a text with no mark a link opens with is not parsed, and one with a mark is', () => {
  assert.deepEqual(addressesInPlain('see a/b.md and `a/b.md` ]('), { links: [], pictures: [], written: ['a/b.md'] });
  for (const text of ['[a](b.md)', '<a href="b.md">']) assert.equal(addressesInPlain(text), null, text);
});

test('each link is told where it is written: its node, and its line in a block of the page’s own HTML', () => {
  const text = [
    '[a](a.md) and <a href="b.md">b</a>', '',
    '> <ul>', '> <li><a href="c.md">c</a></li>', '> <!-- <a href="no.md">no</a> -->', '> <li><a title="t"', '> href="d.md">d</a> <A/HREF=e.md>e</a></li>', '> </ul>', '',
    '<p title="<a href=no.md>"><a href="javascript:x()">no</a> <a name="x">no</a>', '<a href="f.md?q=<a href">f</a></p>', '', '[a](a.md)', '',
  ];
  for (const eol of ['\n', '\r\n', '\r']) {
    const src = text.join(eol);
    const lineOf = (start: number, below: number): number => new TextDecoder().decode(new TextEncoder().encode(src).subarray(0, start)).split(eol).length + below;
    assert.deepEqual(
      linksIn(parseMarkdown(new TextEncoder().encode(src))).map((l) => [l.url, lineOf(l.node.src.start, l.below)]),
      [['a.md', 1], ['b.md', 1], ['c.md', 4], ['d.md', 6], ['e.md', 7], ['f.md?q=<a href', 11], ['a.md', 13]],
      JSON.stringify(eol),
    );
  }
});

test('the places a page’s own HTML names are found, in a block and in a line, and nothing in code or words is one', () => {
  const doc = parseMarkdown(new TextEncoder().encode('<a id="set-up"></a>\n<p name=\'q&amp;a\' class="id=no">x</p>\n\nIn a line <a name=here></a> with id="no" in words and `<a id="no">`.\n\n```html\n<a id="no">\n```\n'));
  assert.deepEqual([...anchorsIn(doc)], ['set-up', 'q&a', 'here']);
});
