// The JSON node index: the same tree as the whole-text parse, built without decoding a value, and expanded a level at
// a time.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import {
  indexJson,
  jsonChildren,
  jsonExpand,
  jsonKey,
  jsonLeafValue,
  JSON_LEAF_DECODE_MAX,
  JSON_LIST,
  JSON_MAP,
  JSON_NUMBER,
  type JsonIndex,
} from './json-index.ts';
import { parseJson, TreeError, TREE_MAX_DEPTH, type TreeNode } from './tree.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

/** The index opened all the way, as a TreeNode (ASCII input, so byte and text offsets agree). */
function open(ix: JsonIndex, id: number): TreeNode {
  const k = ix.kind[id]!;
  const key = jsonKey(ix, id);
  const start = ix.start[id]!;
  const end = ix.end[id]!;
  if (k === JSON_MAP || k === JSON_LIST) return { kind: k === JSON_MAP ? 'map' : 'list', key, start, end, children: jsonChildren(ix, id).map((c) => open(ix, c)) };
  const type = k === 2 ? 'string' : k === JSON_NUMBER ? 'number' : k === 6 ? 'null' : 'bool';
  return { kind: 'scalar', key, start, end, type, value: jsonLeafValue(ix, id) };
}

const SAMPLES = [
  '{}',
  '[]',
  '  [ ]  ',
  '0',
  '"x"',
  'null',
  '{"a":1,"b":[true,false,null,-1.5e+3,0.25],"c":{"d":{"e":[]},"f":"g\\n\\u00e9\\"q\\\\"}}',
  '[[[[1]]],{"":""},[{"a":[{"b":[]}]}]]',
  '{\n  "name": "soundings",\n  "values": [1, 2, 3],\r\n  "nested": { "k": "v" }\n}\n',
  '{"dup":1,"dup":2}',
];

for (const s of SAMPLES) {
  test(`the index of ${JSON.stringify(s).slice(0, 50)} opens to the whole-text parse`, () => {
    const ix = indexJson(enc(s));
    assert.deepEqual(open(ix, 0), parseJson(s));
  });
}

test('every node is counted once, in file order, with the node after its subtree', () => {
  const ix = indexJson(enc('{"a":[1,2,{"b":3}],"c":4}'));
  assert.equal(ix.count, 7);
  assert.equal(ix.next[0], 7);
  assert.deepEqual(jsonChildren(ix, 0), [1, 6]);
  assert.equal(ix.next[1], 6);
  assert.deepEqual(jsonChildren(ix, 1), [2, 3, 4]);
  assert.equal(ix.size[0], 2);
  assert.equal(ix.size[1], 3);
});

test('a window of children walks siblings only', () => {
  const ix = indexJson(enc(`[${Array.from({ length: 100 }, (_, i) => `[${i},${i}]`).join(',')}]`));
  assert.deepEqual(jsonChildren(ix, 0, 10, 3).map((c) => jsonLeafValue(ix, c + 1)), ['10', '11', '12']);
  assert.deepEqual(jsonChildren(ix, 0, 99, 5).length, 1);
  assert.deepEqual(jsonChildren(ix, 0, 500), []);
});

test('expanding decodes keys and small leaves; a long string waits to be asked for', () => {
  const long = 'x'.repeat(JSON_LEAF_DECODE_MAX + 10);
  const ix = indexJson(enc(`{"short":"hi","long":"${long}","n":12,"o":{"p":1}}`));
  const rows = jsonExpand(ix, 0);
  assert.deepEqual(
    rows.map((r) => [r.key, r.kind, r.value, r.long, r.size]),
    [['short', 'scalar', 'hi', undefined, 0], ['long', 'scalar', undefined, true, 0], ['n', 'scalar', '12', undefined, 0], ['o', 'map', undefined, undefined, 1]],
  );
  assert.equal(jsonLeafValue(ix, rows[1]!.id), long);
  assert.equal(jsonExpand(ix, 0, { leafMax: 0 })[0]!.long, true);
});

test('ranges are byte offsets and a BOM is left in the file, unread', () => {
  const bytes = enc('\ufeff{"é":"ü"}');
  const ix = indexJson(bytes);
  assert.equal(ix.start[0], 3);
  assert.equal(ix.end[0], bytes.length);
  assert.equal(jsonKey(ix, 1), 'é');
  assert.equal(jsonLeafValue(ix, 1), 'ü');
  assert.equal(new TextDecoder().decode(bytes.subarray(ix.start[1], ix.end[1])), '"ü"');
});

test('a string keeps a leading BOM character it holds', () => {
  const ix = indexJson(enc('"\ufeffa"'));
  assert.equal(jsonLeafValue(ix, 0), '\ufeffa');
});

test('what is not JSON is refused with the byte it stopped at', () => {
  const bad: [string, number][] = [
    ['', 0],
    ['{"a":1,}', 7],
    ['[1,2', 4],
    ['[1 2]', 3],
    ['{"a" 1}', 5],
    ['{a:1}', 1],
    ['"abc', 4],
    ['"a\\x"', 2],
    ['"a\\u12g4"', 2],
    ['"a\nb"', 2],
    ['01', 1],
    ['1.', 2],
    ['1e', 2],
    ['tru', 0],
    ['{} {}', 3],
    ['[1,]', 3],
  ];
  for (const [s, at] of bad) {
    assert.throws(() => indexJson(enc(s)), (e: unknown) => e instanceof TreeError && e.at === at, JSON.stringify(s));
  }
});

test('a raw tab, carriage return or control byte in a string is read as the whole-text parse reads it', () => {
  for (const text of ['"a\tb"', '"a\rb"', '"a\u0001b"', '{"k\tk":"v\rw"}']) {
    assert.deepEqual(open(indexJson(enc(text)), 0), parseJson(text), JSON.stringify(text));
  }
  assert.throws(() => indexJson(enc('"a\nb"')), (e: unknown) => e instanceof TreeError && /line ends/.test(e.message));
});

test('a window far into a long container is found through the skips and matches a walk', () => {
  const n = 1000;
  const ix = indexJson(enc(`[${Array.from({ length: n }, (_, i) => i).join(',')}]`));
  for (const from of [0, 1, 63, 64, 65, 127, 128, 500, 999, 1000]) {
    assert.deepEqual(jsonChildren(ix, 0, from, 7).map((c) => jsonLeafValue(ix, c)), Array.from({ length: Math.min(7, Math.max(0, n - from)) }, (_, i) => String(from + i)), `from ${from}`);
  }
});

test('the arrays are trimmed to the nodes there are', () => {
  const ix = indexJson(enc('[1,2,3]'));
  assert.equal(ix.kind.length, ix.count);
  assert.equal(ix.next.length, ix.count);
});

test('nesting past the limit is refused instead of running out of stack', () => {
  const deep = (n: number): string => '['.repeat(n) + ']'.repeat(n);
  assert.doesNotThrow(() => indexJson(enc(deep(TREE_MAX_DEPTH))));
  assert.throws(() => indexJson(enc(deep(TREE_MAX_DEPTH + 1))), TreeError);
  assert.throws(() => indexJson(enc(deep(100_000))), TreeError);
});

test('the arrays grow past their first guess', () => {
  const n = 200_000;
  const ix = indexJson(enc(`[${'1,'.repeat(n - 1)}1]`));
  assert.equal(ix.count, n + 1);
  assert.equal(ix.size[0], n);
});
