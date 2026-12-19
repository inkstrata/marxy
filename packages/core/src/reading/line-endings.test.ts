// A file whose lines end at CR alone, or at a mix of CRLF, CR and LF, is read as the same lines as its LF twin: the tree
// readers (YAML, TOML, JSON with comments) and the JSON Lines records cut where Source does.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { indexSome, parseSome, recordRows, rowCount, rowRange, rowHtml } from './rows.ts';
import { nextLineBreakByte } from '../parse/line-endings.ts';
import { parseToml, parseYaml, type TreeNode } from './tree.ts';
import { parseJsonc } from './tree-jsonc.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const keys = (n: TreeNode): string[] => (n.children ?? []).map((c) => c.key ?? '');
const ends = (lf: string, mode: 'cr' | 'mixed'): string => {
  let i = 0;
  return lf.replace(/\n/g, () => (mode === 'cr' ? '\r' : ['\r\n', '\r', '\n'][i++ % 3]!));
};

for (const mode of ['cr', 'mixed'] as const) {
  test(`YAML with ${mode} line ends reads as a tree of the same keys and spans`, () => {
    const lf = 'name: a\nitems:\n  - x\n  - y\nnest:\n  k: 1\n';
    const text = ends(lf, mode);
    const got = parseYaml(text);
    assert.deepEqual(keys(got), ['name', 'items', 'nest']);
    const nest = got.children!.find((c) => c.key === 'nest')!;
    assert.equal(text.slice(nest.start, nest.start + 4), 'nest');
    assert.equal(text.slice(nest.children![0]!.start, nest.children![0]!.start + 1), 'k');
  });

  test(`TOML with ${mode} line ends reads as a tree of the same tables`, () => {
    const lf = '# comment\ntitle = "t"\n[server]\nport = 80\nhost = "h"\n[[job]]\nn = 1\n';
    const text = ends(lf, mode);
    const got = parseToml(text);
    assert.deepEqual(keys(got), ['title', 'server', 'job']);
    const server = got.children!.find((c) => c.key === 'server')!;
    assert.deepEqual(keys(server), ['port', 'host']);
  });

  test(`a // comment in JSON with comments ends at a ${mode} line end`, () => {
    const lf = '{\n  // note\n  "a": 1, // tail\n  "b": 2\n}\n';
    const got = parseJsonc(ends(lf, mode));
    assert.deepEqual(keys(got), ['a', 'b']);
  });

  test(`JSON Lines with ${mode} line ends is read as one record per line`, () => {
    const lf = '{"a":1}\n{"a":2}\n\n{"a":3}\n';
    const text = ends(lf, mode);
    const rows = recordRows(enc(text));
    indexSome(rows);
    parseSome(rows);
    assert.equal(rowCount(rows), 3);
    assert.equal(rows.badRows, 0);
    const second = rowRange(rows, 1);
    assert.equal(text.slice(second.start, second.start + 7), '{"a":2}');
    assert.match(rowHtml(rows, 2), /3/);
  });
}

test('JSON Lines with CRLF, a lone CR and an LF in one file is one record per line', () => {
  const text = '{"a":1}\r\n{"a":2}\r{"a":3}\n{"a":4}\r';
  const rows = recordRows(enc(text));
  indexSome(rows);
  parseSome(rows);
  assert.equal(rowCount(rows), 4);
  assert.equal(rows.badRows, 0);
  for (let r = 0; r < 4; r++) assert.equal(text.slice(rowRange(rows, r).start, rowRange(rows, r).start + 7), `{"a":${r + 1}}`);
});

test('a CRLF is one line break, not two', () => {
  assert.deepEqual(nextLineBreakByte(enc('ab\r\ncd'), 0), { start: 2, end: 4 });
  assert.deepEqual(nextLineBreakByte(enc('ab\r\ncd'), 4), undefined);
  const rows = recordRows(enc('{"a":1}\r\n{"a":2}\r\n{"a":3}\r\n'));
  indexSome(rows);
  assert.equal(rowCount(rows), 3);
});

test('breaks are found from any start, also one before an earlier search', () => {
  const bytes = enc('a\rb\nc\r\nd');
  assert.equal(nextLineBreakByte(bytes, 4)!.start, 5);
  assert.equal(nextLineBreakByte(bytes, 0)!.start, 1);
  assert.equal(nextLineBreakByte(bytes, 2)!.start, 3);
  assert.equal(nextLineBreakByte(bytes, 8), undefined);
});

test('a bad JSON Lines record names its line when the file ends lines at CR', () => {
  const rows = recordRows(enc('{"a":1}\r{oops\r{"a":3}\r{"a":4}\r'));
  indexSome(rows);
  parseSome(rows);
  assert.equal(rowCount(rows), 4);
  assert.equal(rows.badRows, 1);
  assert.match(rowHtml(rows, 1), /line 2/);
});
