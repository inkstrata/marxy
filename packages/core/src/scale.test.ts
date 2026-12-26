// How the work on a whole document grows with the document. Each case times one function that takes a whole file
// (a parse, a render, a reading, an index, a splice, a diff) on an input and on one four times bigger, and holds the
// growth exponent under a bound: about 1 is linear, 2 is a pass over the whole input for every part of it. A file of
// 1 to 5 MB is ordinary, so work that grows faster than the file is a freeze waiting for the reader who opens one.
//
// A case that is known to grow too fast is marked `todo` with what it does; the fix flips it. A new function that
// takes a whole document, or a new shape of input that a reader meets, gets a case here (docs/big-files.md).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildBlockTextIndex } from './position/block-text.ts';
import { byteModelOf, createByteModel } from './position/byte-model.ts';
import { byteToUtf16, createBuffer, foldText, splice } from './buffer/buffer.ts';
import { foldSlice } from './buffer/fold-slice.ts';
import { sourceTextOfRange } from './buffer/source-text.ts';
import { diffLines } from './diff/lines.ts';
import { changedPlaces } from './diff/places.ts';
import { lfParseOf } from './parse/lf-copy.ts';
import { parseMarkdown } from './parse/parse.ts';
import { reparseMarkdown } from './parse/reparse.ts';
import { BLOCKS } from './parse/testing/structured.ts';
import { indexJson, jsonExpand } from './reading/json-index.ts';
import { indexLines } from './reading/lines.ts';
import { carriesMarkdown, readingOf } from './reading/index.ts';
import { indexSome, recordRows, rowCount, rowRange } from './reading/rows.ts';
import { lineStartAt } from './sourcemap/line-starts.ts';
import { byteScale, parseScale } from './scale/record.ts';
import { headingStartsById } from './render/heading-ids.ts';
import { renderDocumentSafeHtml } from './render/pipeline.ts';
import { sanitizeHtml } from './sanitize/sanitize-html.ts';
import { addressesIn, addressesInPlain, anchorsIn, linksIn } from './transforms/addresses.ts';
import { archiveTree } from './viewer/archive.ts';
import { archiveSizes } from './viewer/archive-sizes.ts';
import type { ArchiveListingLike } from './viewer/archive-read.ts';
import { cpuMsPerRun, describeGrowth, type Growth, growth } from './testing/growth.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);

/** `unit(i)` repeated until `bytes` is reached. */
function fill(bytes: number, unit: (i: number) => string): string {
  const parts: string[] = [];
  let n = 0;
  for (let i = 0; n < bytes; i++) {
    const u = unit(i);
    parts.push(u);
    n += u.length;
  }
  return parts.join('');
}

const WORDS = 'the reader keeps every byte as written and draws only what the page asks for while the rest waits'.split(' ');
const words = (i: number, n: number): string => Array.from({ length: n }, (_, k) => WORDS[(i * 7 + k * 3) % WORDS.length]).join(' ');

/** The shapes of Markdown a reader opens: each stresses a different part of the parse. */
export const MARKDOWN: Record<string, (bytes: number) => string> = {
  prose: (b) => fill(b, (i) => (i % 12 === 0 ? `## Section ${i}\n\n` : `${words(i, 60)}.\n\n`)),
  blocks: (b) => fill(b, (i) => `${BLOCKS[i % BLOCKS.length]}\n`),
  headings: (b) => fill(b, (i) => `${'#'.repeat(1 + (i % 4))} Heading ${i}\n\n${words(i, 12)}.\n\n`),
  tables: (b) => fill(b, (i) => `| id | name | value |\n| --- | --- | --- |\n${Array.from({ length: 20 }, (_, r) => `| ${i * 20 + r} | ${WORDS[r % WORDS.length]} | ${r} |`).join('\n')}\n\n`),
  fences: (b) => fill(b, (i) => `Step ${i}.\n\n\`\`\`ts\nconst x${i} = ${i};\nfunction f${i}() { return x${i} * 2; }\n\`\`\`\n\n`),
  // A file that may hold a definition is parsed whole, so its notes and references reach across it.
  references: (b) => {
    const body = fill(b * 0.85, (i) => `Paragraph ${i} cites [a source][ref-${i}] and a note.[^n${i}] ${words(i, 20)}.\n\n`);
    const n = Math.floor(body.length / 80);
    const defs = Array.from({ length: n }, (_, i) => `[ref-${i}]: https://example.org/${i}\n[^n${i}]: Note ${i}.\n`).join('');
    return `${body}\n${defs}`;
  },
  lists: (b) => fill(b, (i) => `- item ${i} ${words(i, 8)}\n  - nested ${i}\n`),
};

const SMALL = 24 * 1024;
/** Linear work measures about 1.0 to 1.2 here; a whole-input pass per part measures near 2. */
const BOUND = 1.45;

/**
 * Measures with one timed run of each size; a reading over the bound is measured again with three, then seven, before it
 * fails, so a pause on a shared runner does not fail linear work, while work that really grows too fast fails every time.
 */
function holds(what: string, measure: (runs: number) => Growth): void {
  let g = measure(1);
  if (g.exponent >= BOUND) g = measure(3);
  if (g.exponent >= BOUND) g = measure(7);
  assert.ok(g.exponent < BOUND, `${describeGrowth(what, g)}; the bound is ${BOUND}`);
}

for (const [shape, make] of Object.entries(MARKDOWN)) {
  test(`parsing Markdown (${shape}) grows with the file, not faster`, () => {
    holds(`parse ${shape}`, (runs) => growth((n) => enc(make(n)), (bytes) => parseMarkdown(bytes, { file: 'big.md' }), { small: SMALL, runs }));
  });
}

for (const shape of ['prose', 'blocks', 'tables', 'references']) {
  test(`rendering and sanitising a parsed page (${shape}) grows with the page, not faster`, () => {
    const make = (n: number) => parseMarkdown(enc(MARKDOWN[shape]!(n)), { file: 'big.md' });
    holds(`render ${shape}`, (runs) => growth(make, (doc) => renderDocumentSafeHtml(doc), { small: SMALL, runs }));
  });
}

test('where each heading id starts, for a page of many headings, grows with the page', () => {
  const make = (n: number) => parseMarkdown(enc(MARKDOWN.headings!(n)), { file: 'big.md' });
  holds('headingStartsById', (runs) => growth(make, (doc) => headingStartsById(doc).size, { small: SMALL, runs }));
});

test('one small edit near the end of a long page is reparsed in no more than linear time', () => {
  const make = (n: number) => {
    const before = enc(MARKDOWN.prose!(n));
    const after = enc(`${MARKDOWN.prose!(n)}One more paragraph.\n`);
    return { before, after, previous: parseMarkdown(before, { file: 'big.md' }) };
  };
  holds('reparse after an append', (runs) => growth(make, ({ before, after, previous }) => reparseMarkdown(previous, before, after, { file: 'big.md' }), { small: SMALL, runs }));
});

test('a parse is restated for the LF copy of a file with CR line ends in linear time', () => {
  const make = (n: number) => {
    const bytes = enc(MARKDOWN.blocks!(n).replace(/\n/g, '\r\n'));
    return { bytes, ast: parseMarkdown(bytes, { file: 'big.md' }) };
  };
  holds('lfParseOf', (runs) => growth(make, ({ bytes, ast }) => lfParseOf(bytes, ast), { small: SMALL, runs }));
});

test('a buffer is made and spliced in linear time', () => {
  const make = (n: number) => createBuffer('/big.md', enc(MARKDOWN.prose!(n)));
  holds('splice', (runs) => growth(make, (buffer) => splice(buffer, { file: '/big.md', start: 10, end: 12 }, 'xy'), { small: SMALL * 4, runs }));
});

// An edit is a splice, so its cost is the edit and one copy of the file's bytes: the text, the offset table and the line
// endings come from the buffer before it, and only the bytes around the edit are decoded. A file with a byte that is not
// UTF-8 is no dearer, though decoding it whole goes byte by byte. Held as a multiple of the copy at 4 MB, where a whole
// decode costs twenty to a hundred copies.
test('a one-byte splice costs about a copy of the bytes, whatever the file holds', () => {
  const COPIES = 5;
  const prose = enc(MARKDOWN.prose!(4 * 1024 * 1024));
  const accented = enc(MARKDOWN.prose!(4 * 1024 * 1024).replaceAll('reader', 'lecteur égaré'));
  const stray = new Uint8Array(prose);
  stray[1000] = 0xe9;
  for (const [shape, bytes] of [['ASCII', prose], ['accented', accented], ['one byte not UTF-8', stray]] as const) {
    const buffer = createBuffer('/big.md', bytes);
    let at = bytes.length >> 1;
    while (bytes[at]! >= 0x80) at++;
    const measure = (): { edit: number; copy: number } => {
      let edit = Number.POSITIVE_INFINITY;
      let copy = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 3; i++) {
        edit = Math.min(edit, cpuMsPerRun(() => splice(buffer, { file: '/big.md', start: at, end: at + 1 }, 'x')));
        copy = Math.min(copy, cpuMsPerRun(() => new Uint8Array(bytes)));
      }
      return { edit, copy };
    };
    let m = measure();
    if (m.edit >= COPIES * m.copy) m = measure();
    const said = `${shape}: a splice of ${Math.round(bytes.length / 1024)} KB took ${m.edit.toFixed(2)} ms, a copy ${m.copy.toFixed(2)} ms`;
    assert.ok(m.edit < COPIES * m.copy, `${said}; the bound is ${COPIES} copies`);
  }
});

// The first decode of a file with any non-ASCII character keeps a checkpoint per 1 KB of units, not a word per unit, and
// answers a byte's unit from them: the decode grows with the file, a lookup costs a short walk whatever the file's size.
test('the first decode of a non-ASCII file grows with the file', () => {
  const make = (n: number) => enc(fill(n, (i) => `${words(i, 13)} é€😀\n`));
  holds('createBuffer non-ASCII', (runs) => growth(make, (bytes) => createBuffer('/big.md', bytes), { small: SMALL * 4, runs }));
});

test('the first decode of a file that is not valid UTF-8 grows with the file', () => {
  const make = (n: number) => {
    const bytes = enc(fill(n, (i) => `${words(i, 13)} é€\n`));
    for (let i = 17; i < bytes.length; i += 31) bytes[i] = 0xe9;
    return bytes;
  };
  holds('createBuffer invalid UTF-8', (runs) => growth(make, (bytes) => createBuffer('/big.txt', bytes), { small: SMALL * 4, runs }));
});

test('a unit asked of a byte, and a byte of a unit, cost a short walk whatever the size of a non-ASCII buffer', () => {
  const make = (n: number) => {
    let buffer = createBuffer('/big.md', enc(fill(n, (i) => `${words(i, 13)} é€😀\n`)));
    for (let i = 1; i <= 8; i++) {
      let at = (buffer.bytes.length >> 3) * i;
      while ((buffer.bytes[at]! & 0xc0) === 0x80) at--;
      buffer = splice(buffer, { file: '/big.md', start: at, end: at }, 'x');
    }
    return buffer;
  };
  const asks = 400;
  holds('byteToUtf16 and utf16ToByte', (runs) =>
    growth(make, (buffer) => {
      let sum = 0;
      for (let i = 0; i < asks; i++) {
        const unit = byteToUtf16(buffer, Math.floor((buffer.bytes.length * i) / asks));
        sum += buffer.offsets.at(unit);
      }
      return sum;
    }, { small: SMALL * 4, runs }),
  );
});

test('the line starts of a big non-ASCII page are made once and found by search', () => {
  const make = (n: number) => parseMarkdown(enc(MARKDOWN.prose!(n).replaceAll('reader', 'lecteur égaré')), { file: 'big.md' });
  holds('lineStartAt', (runs) => growth(make, (ast) => {
    let sum = 0;
    for (let at = 0; at < ast.src.end; at += 997) sum += lineStartAt(ast, at) ?? 0;
    return sum;
  }, { small: SMALL * 4, runs }));
});

test('the line index of a big text file grows with the file', () => {
  const make = (n: number) => enc(fill(n, (i) => `${words(i, 13)}\n`));
  holds('indexLines', (runs) => growth(make, (bytes) => indexLines(bytes, false), { small: SMALL * 4, runs }));
});

for (const [shape, make] of Object.entries({
  lines: (n: number) => enc(fill(n, (i) => `${words(i, 13)}
`)),
  'CRLF lines': (n: number) => enc(fill(n, (i) => `${words(i, 13)}
`)),
  'one long line': (n: number) => enc(fill(n, (i) => `${words(i, 13)} `)),
})) {
  test(`the scale record's byte facts (${shape}) grow with the file`, () => {
    holds(`byteScale ${shape}`, (runs) => growth(make, (bytes) => byteScale(bytes), { small: SMALL * 4, runs }));
  });
}

// The count over a parsed page takes a tenth of a millisecond at the small size, where cache and collection noise is a
// large part of any ratio between sizes. So it is timed against a bare walk of the same tree, which meets the same noise:
// the cost of the count per node of the walk must not grow with the page.
const walkOnly = (doc: { children: readonly unknown[] }): number => {
  let n = 0;
  const stack: unknown[] = [...doc.children];
  while (stack.length > 0) {
    const node = stack.pop() as { children?: unknown };
    n++;
    if (Array.isArray(node.children)) for (const child of node.children) stack.push(child);
  }
  return n;
};

for (const shape of ['prose']) {
  test(`the scale record's parse facts (${shape}) grow with the page`, () => {
    const small = parseMarkdown(enc(MARKDOWN[shape]!(1024 * 1024)), { file: 'big.md' });
    const large = parseMarkdown(enc(MARKDOWN[shape]!(4 * 1024 * 1024)), { file: 'big.md' });
    const perWalk = (doc: typeof small): number => {
      let count = Number.POSITIVE_INFINITY;
      let walk = Number.POSITIVE_INFINITY;
      for (let i = 0; i < 5; i++) {
        count = Math.min(count, cpuMsPerRun(() => parseScale(doc)));
        walk = Math.min(walk, cpuMsPerRun(() => walkOnly(doc)));
      }
      return count / Math.max(walk, 0.01);
    };
    perWalk(small);
    perWalk(large);
    // Linear work keeps the ratio level (about 1); a pass over the page per part of it makes it 4 times as big at 4 times the size.
    let growthOfRatio = Number.POSITIVE_INFINITY;
    for (let attempt = 0; attempt < 3 && growthOfRatio >= 2; attempt++) growthOfRatio = perWalk(large) / perWalk(small);
    assert.ok(growthOfRatio < 2, `parseScale ${shape}: its cost per walk of the tree grew ${growthOfRatio.toFixed(2)} times from 1 MB to 4 MB; the bound is 2`);
  });
}

for (const shape of ['prose', 'blocks']) {
  test(`the byte model of a parsed page (${shape}) is built and queried in linear time`, () => {
    const make = (n: number) => ({ doc: parseMarkdown(enc(MARKDOWN[shape]!(n)), { file: 'big.md' }), n });
    holds(`byteModelOf ${shape}`, (runs) => growth(make, ({ doc, n }) => {
      const m = byteModelOf(doc, n);
      return m.indexAtByte(n >> 1) + m.totalUnits;
    }, { small: SMALL, runs }));
  });
}

test('a model with many blocks takes block splices and lazy sums in time that grows with the blocks after them', () => {
  const make = (n: number) => createByteModel(Array.from({ length: n >> 6 }, () => ({ kind: 'paragraph' as const, bytes: 60 })));
  holds('byteModel splice', (runs) => growth(make, (m) => {
    m.splice(m.count >> 1, 1, [{ kind: 'paragraph', bytes: 90 }]);
    return m.startByte(m.count) + m.indexAtByte(m.byteLength >> 1);
  }, { small: SMALL * 4, runs }));
});

const JSON_SHAPES: Record<string, (bytes: number) => string> = {
  records: (b) => `[${fill(b, (i) => `${i ? ',' : ''}{"id":${i},"name":"${words(i, 3)}","v":[${i},${i * 2}],"ok":true,"n":null}`)}]`,
  'wide map': (b) => `{${fill(b, (i) => `${i ? ',' : ''}"key${i}":${i}`)}}`,
  'long strings': (b) => `[${fill(b, (i) => `${i ? ',' : ''}"${words(i, 400)}\\n"`)}]`,
  nested: (b) => `[${fill(b, (i) => `${i ? ',' : ''}{"a":{"b":{"c":[${i},{"d":"${words(i, 2)}"}]}}}`)}]`,
};

for (const [shape, make] of Object.entries(JSON_SHAPES)) {
  test(`the JSON node index (${shape}) grows with the file`, () => {
    holds(`indexJson ${shape}`, (runs) => growth((n) => enc(make(n)), (bytes) => indexJson(bytes), { small: SMALL * 4, runs }));
  });
}

test('expanding a window of the root late in the file costs the window, not its position', () => {
  const make = (n: number) => ({ ix: indexJson(enc(JSON_SHAPES.records!(n))) });
  holds('jsonExpand late window', (runs) => growth(make, ({ ix }) => jsonExpand(ix, 0, { from: ix.size[0]! - 200, limit: 200 }), { small: SMALL * 4, runs }));
});

test('the last window of a long list costs about what the first does', () => {
  // A growth bound cannot see a walk from the start (linear in the position); the two windows side by side can.
  const ix = indexJson(enc(`[${'1,'.repeat(499_999)}1]`));
  const total = ix.size[0]!;
  const best = (from: number): number => Math.min(...[0, 1, 2, 3, 4].map(() => cpuMsPerRun(() => jsonExpand(ix, 0, { from, limit: 100 }))));
  const first = best(0);
  const last = best(total - 100);
  assert.ok(last < Math.max(first * 5, 0.05), `first window ${first.toFixed(4)} ms, last ${last.toFixed(4)} ms of ${total} entries`);
});

test('expanding a window of the root costs the window, not the file', () => {
  const make = (n: number) => indexJson(enc(JSON_SHAPES.records!(n)));
  holds('jsonExpand window', (runs) => growth(make, (ix) => jsonExpand(ix, 0, { limit: 200 }), { small: SMALL * 4, runs }));
});

const READINGS: Record<string, (bytes: number) => string> = {
  'rows.csv': (b) => `id,word,value,phrase\n${fill(b, (i) => `${i},${WORDS[i % 19]},${i * 1.5},"${words(i, 5)}"\n`)}`,
  'records.jsonl': (b) => fill(b, (i) => `${JSON.stringify({ t: i, level: ['info', 'warn'][i % 2], msg: words(i, 9) })}\n`),
  'build.log': (b) => fill(b, (i) => `2026-11-27T10:00:${String(i % 60).padStart(2, '0')}Z INFO worker-${i % 8} ${words(i, 10)}\n`),
  'data.json': (b) => `[${fill(b, (i) => `${i ? ',' : ''}{"id":${i},"name":"${words(i, 3)}","v":[${i},${i * 2}]}`)}]`,
  'notes.txt': (b) => fill(b, (i) => `${words(i, 13)}\n`),
  // Lines that end at a lone CR: the same walk as the LF files, not a whole-file line.
  'cr-records.jsonl': (b) => fill(b, (i) => `${JSON.stringify({ t: i, msg: words(i, 9) })}\r`),
  'cr-config.yaml': (b) => fill(b, (i) => `key${i}: ${words(i, 4)}\r`),
  'cr-config.toml': (b) => fill(b, (i) => `key${i} = "${words(i, 4)}"\r`),
};

for (const [path, make] of Object.entries(READINGS)) {
  test(`the reading of ${path.split('.').pop()} grows with the file, not faster`, () => {
    holds(`readingOf ${path}`, (runs) => growth((n) => enc(make(n)), (bytes) => readingOf(path, bytes), { small: SMALL, runs }));
  });
}

test('indexing a CR-only JSON Lines file to its end grows with the file, not faster', () => {
  holds('recordRows index to end', (runs) =>
    growth(
      (n) => enc(fill(n, (i) => `${JSON.stringify({ t: i, msg: words(i, 9) })}\r`)),
      (bytes) => {
        const rows = recordRows(bytes);
        indexSome(rows);
        return rowCount(rows);
      },
      { small: SMALL, runs },
    ),
  );
});

test('reading every row of a mixed-ending JSON Lines file from last to first grows with the file, not faster', () => {
  // LF lines and one lone CR near the end: a row's end found by searching from its start would scan to that CR each time.
  holds('rowRange last to first', (runs) =>
    growth(
      (n) => enc(`${fill(n, (i) => `${JSON.stringify({ t: i, msg: words(i, 9) })}\n`)}{"t":0}\r{"t":1}\n`),
      (bytes) => {
        const rows = recordRows(bytes);
        indexSome(rows);
        let sum = 0;
        for (let r = rowCount(rows) - 1; r >= 0; r--) sum += rowRange(rows, r).end;
        return sum;
      },
      { small: SMALL, runs },
    ),
  );
});

test('the Markdown-marks check of plain text grows with the text, whatever its lines', () => {
  for (const [shape, line] of Object.entries({ words: 'tide and the harbour wall', 'unclosed targets': '[a](b'.repeat(40) })) {
    holds(`carriesMarkdown ${shape}`, (runs) => growth((n) => fill(n, () => `${line}\n`), (text) => carriesMarkdown(text), { small: SMALL, runs }));
  }
});

test('the addresses a page points to are found in time that grows with the page', () => {
  const unit = (i: number) => `See [part ${i}](docs/part-${i}.md "Part") and ![it](img/${i}.png), <a href="p/${i}.md">p</a> or src/m${i}/main.rs.\n\n`;
  holds('addressesIn', (runs) => growth((n) => parseMarkdown(enc(fill(n, unit))), (doc) => addressesIn(doc), { small: SMALL, runs }));
  const list = (n: number) => parseMarkdown(enc(`<ul>\n${fill(n, (i) => `<li><a href="p/${i}.md">p</a></li>\n`)}</ul>\n`));
  holds('linksIn one block of HTML', (runs) => growth(list, (doc) => linksIn(doc), { small: SMALL, runs }));
  holds('anchorsIn one block of HTML', (runs) => growth(list, (doc) => anchorsIn(doc), { small: SMALL, runs }));
  for (const [shape, text] of Object.entries({ 'unclosed targets': '](', 'folders with no file': 'a/' })) {
    holds(`addressesInPlain ${shape}`, (runs) => growth((n) => fill(n, () => text), (t) => addressesInPlain(t), { small: SMALL, runs }));
  }
});

test('a line diff of two long texts with a few changes grows with the texts', () => {
  const make = (n: number) => {
    const a = fill(n, (i) => `${words(i, 10)} ${i}\n`);
    const b = a.replace(' 5\n', ' five\n').replace(/ 9\n$/, ' nine\n');
    return { a, b };
  };
  holds('diffLines', (runs) => growth(make, ({ a, b }) => diffLines(a, b), { small: SMALL, runs }));
});

test('the places a file changed at grow with the file', () => {
  const make = (n: number) => {
    const a = fill(n, (i) => `${words(i, 10)} ${i}\n`);
    // One change near each end, so the middle is split into lines on both sides.
    return { a: new TextEncoder().encode(a), b: new TextEncoder().encode(a.replace(' 5\n', ' five\n').replace(/ (\d+)\n$/, ' last $1\n')) };
  };
  holds('changedPlaces', (runs) => growth(make, ({ a, b }) => changedPlaces(a, b), { small: SMALL, runs }));
});

test('sanitising a big HTML page grows with the page', () => {
  const make = (n: number) => fill(n, (i) => `<h2>Part ${i}</h2>\n<p>${words(i, 30)} <a href="#p${i}">link</a></p>\n<ul><li>${words(i, 4)}</li></ul>\n`);
  holds('sanitizeHtml', (runs) => growth(make, (html) => sanitizeHtml(html), { small: SMALL, runs }));
});

test('the find block index grows with the page: the join, then one locate per match', () => {
  const make = (n: number) => fill(n, (i) => `${words(i, 13)}\n`).split('\n'); // scale: a test input of known size
  holds('buildBlockTextIndex and a locate per block', (runs) =>
    growth(make, (texts) => {
      const index = buildBlockTextIndex(texts);
      let sum = 0;
      for (let at = 0; at < index.text.length; at += 97) sum += index.locate(at).block;
      return sum;
    }, { small: SMALL * 64, runs })); // 0.1 ms at 96 KB is noise on a loaded runner; 1.5 MB to 6 MB takes several ms
});

// A file that holds a stray byte (not UTF-8) has a Source text built whole for each new version of its bytes; a block
// edit and a block's text name only the block's bytes and must not need it. `fresh` makes a version the caches have not met.
const strayDoc = (n: number) => {
  const bytes = enc(MARKDOWN.prose!(n));
  bytes[n >> 1] = 0xff;
  return { buffer: createBuffer('big.md', bytes), n };
};
const fresh = <T extends object>(b: T): T => ({ ...b });

/** A per-range function may not grow with the file at all: held well under linear (1.0), with the same retries. */
function holdsFlat(what: string, measure: (runs: number) => Growth): void {
  const flat = 0.5;
  let g = measure(1);
  if (g.exponent >= flat) g = measure(3);
  if (g.exponent >= flat) g = measure(7);
  assert.ok(g.exponent < flat, `${describeGrowth(what, g)}; the bound is ${flat}`);
}

test("a block's Source text in a file with a stray byte does not grow with the file", () => {
  holdsFlat('sourceTextOfRange', (runs) => growth(strayDoc, ({ buffer, n }) => sourceTextOfRange(fresh(buffer), { file: 'big.md', start: 100, end: 400 + (n & 1) }), { small: SMALL * 4, runs }));
});

test("folding a block's edit in a file with a stray byte does not grow with the file", () => {
  holdsFlat('foldSlice', (runs) => growth(strayDoc, ({ buffer }) => foldSlice(fresh(buffer), { file: 'big.md', start: 100, end: 400 }, 'edited'), { small: SMALL * 4, runs }));
});

for (const stray of [false, true]) {
  test(`folding the whole text back (${stray ? 'a stray byte' : 'valid UTF-8'}) grows with the file, not faster`, () => {
    const make = (n: number) => {
      const bytes = enc(MARKDOWN.prose!(n));
      if (stray) bytes[n >> 1] = 0xff;
      const buffer = createBuffer('big.md', bytes);
      return { buffer, text: `${buffer.text.slice(0, n >> 2)}edit${buffer.text.slice(n >> 2)}` };
    };
    holds('foldText', (runs) => growth(make, ({ buffer, text }) => foldText(fresh(buffer), stray ? text.replace('\uFFFD', '\uDCFF') : text), { small: SMALL * 4, runs }));
  });
}

test('the sizes of an archive of many entries (by kind, by folder, the biggest files) grow with the entries, not faster', () => {
  const make = (n: number): ArchiveListingLike => ({
    format: 'zip', comment: null, truncated: null, skipped: 0, declared: null, size: n, unpacked: null, directory: null,
    entries: Array.from({ length: n }, (_, i) => ({
      index: i, path: `d${i % 997}/e${i % 13}/f${i}.${['rs', 'md', 'png', 'log'][i % 4]}`, kind: 'file' as const, size: (i * 7919) % 100_003, packed: (i * 31) % 50_021,
      mtime: null, encrypted: false, method: null, rawName: null, link: null, offset: null, crc: null, host: null, mode: null, flags: null, comment: null,
    })),
  });
  holds('archiveSizes', (runs) => growth(make, (l) => archiveSizes(l, (e) => e.path.slice(e.path.lastIndexOf('.')), archiveTree(l.entries)), { small: 4_000, runs }));
});
