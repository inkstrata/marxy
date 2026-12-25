import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cleanPage, leftOutLine } from '../page/clean.ts';
import { MAIL_LIMITS, decodeBase64, decodeQuotedPrintable, decodeWords, looksLikeMessage, parseAddresses, parseMailDate, parseMessage, parseParams, textLines } from './mime.ts';
import { cpuNow } from '../testing/cpu-clock.ts';

const enc = (s: string): Uint8Array => new TextEncoder().encode(s);
const demo = (name: string): Uint8Array => new Uint8Array(readFileSync(new URL(`../../../../fixtures/demo/mail/${name}`, import.meta.url)));

test('the notice reads as its tree: alternative text and related HTML, a crest by Content-ID, three attachments', () => {
  const m = parseMessage(demo('low-water-notice.eml'));
  assert.equal(m.subject, 'Low water walk — 14 November');
  assert.deepEqual(m.from, [{ name: 'Harbour Office', address: 'office@harbour.example' }]);
  assert.deepEqual(m.to, [{ name: 'Reader Lab', address: 'lab@reader.example' }]);
  assert.deepEqual(m.cc, [{ name: '', address: 'notices@harbour.example' }]);
  assert.deepEqual(m.date?.when, { year: 2026, month: 11, day: 2, weekday: 1, hour: 8, minute: 14, second: 9, zone: '+0000' });
  assert.equal(m.headers.length, 14);
  assert.deepEqual(
    m.parts.map((p) => [p.depth, p.type, p.filename, p.encoding, p.size]),
    [
      [0, 'multipart/mixed', null, '7bit', 0],
      [1, 'multipart/alternative', null, '7bit', 0],
      [2, 'text/plain', null, 'quoted-printable', 780],
      [2, 'multipart/related', null, '7bit', 0],
      [3, 'text/html', null, 'quoted-printable', 2050],
      [3, 'image/png', 'crest.png', 'base64', 1117],
      [1, 'text/csv', 'tide-table-november.csv', 'base64', 1065],
      [1, 'image/jpeg', 'harbour-mouth.jpg', 'base64', 16056],
      [1, 'text/calendar', 'low-water-walk.ics', 'base64', 405],
    ],
  );
  assert.equal(m.leaves, 6);
  assert.equal(m.html?.type, 'text/html');
  assert.equal(m.text?.type, 'text/plain');
  assert.deepEqual(m.attachments.map((a) => a.filename), ['tide-table-november.csv', 'harbour-mouth.jpg', 'low-water-walk.ics']);
  assert.equal(m.inline.get('crest@harbour.example')?.filename, 'crest.png');
  // Decoded from base64 to the bytes the parts are: a PNG, a JPEG, and the CSV's own text.
  assert.deepEqual([...m.inline.get('crest@harbour.example')!.bytes().subarray(0, 4)], [0x89, 0x50, 0x4e, 0x47]);
  assert.deepEqual([...m.attachments[1]!.bytes().subarray(0, 3)], [0xff, 0xd8, 0xff]);
  assert.match(m.attachments[0]!.text()!, /^date,/i);
  assert.match(m.html!.text()!, /<title>Low water walk<\/title>/);
  assert.deepEqual(m.capped, []);
});

test('the HTML part, cleaned: one script and one handler out, three images from the network held back, one pixel among them', () => {
  const m = parseMessage(demo('low-water-notice.eml'));
  const c = cleanPage(m.html!.text()!, { cid: (id) => (m.inline.has(id) ? 'data:image/png;base64,iVBORw0KGgo=' : null) });
  assert.equal(c.left.scripts, 1);
  assert.equal(c.left.handlers, 1);
  assert.deepEqual(
    c.left.images.map((i) => [i.host, i.width, i.height]),
    [['news.harbour.example', 600, 120], ['news.harbour.example', 520, 260], ['t.harbour.example', 1, 1]],
  );
  assert.equal(leftOutLine(c.left), '1 script not run, 1 event handler left out; 3 images from the network not loaded (news.harbour.example, t.harbour.example)');
  assert.doesNotMatch(c.html, /<script|onclick|\shref=|\ssrc="https?:/i);
  assert.match(c.html, /src="data:image\/png;base64,iVBORw0KGgo="/, 'the crest is drawn from its part');
  assert.equal((c.html.match(/data-marxy-remote="https:\/\//g) ?? []).length, 3);
  assert.equal(c.css.length, 1);
  assert.match(c.css[0]!, /\.wrap \{ max-width: 600px/);
  assert.deepEqual(
    c.links.map((l) => [l.text, l.goes, l.odd]),
    [['https://harbour.example/notices', 'harbour-example.net', true], ['tide table', 'harbour.example', false], ['Unsubscribe', 'harbour.example', false]],
  );
});

test('a text-only reply: its quotes by level, its signature after the two dashes and a space, all 13 headers', () => {
  const m = parseMessage(demo('re-gauge-readings.eml'));
  assert.equal(m.html, null);
  assert.equal(m.text, m.root);
  assert.equal(m.attachments.length, 0);
  assert.equal(m.headers.length, 13);
  assert.equal(m.headers.find((h) => h.name === 'References')?.raw, '<20261028093000.2218@reader.example> <20261029101500.3302@harbour.example>');
  const lines = textLines(m.text!.text()!);
  const at = (s: string) => lines.find((l) => l.text.startsWith(s))!;
  assert.equal(at('Thanks for the notice').level, 0);
  assert.equal(at('On Thu, 29 Oct').level, 1);
  assert.equal(at('On Wed, 28 Oct').level, 2);
  assert.equal(at('Yes, still on the north wall').level, 1);
  assert.equal(at('Ines Varga').signature, true);
  assert.equal(at('Thanks for the notice').signature, false);
  assert.equal(lines.filter((l) => l.signature).length, 4);
});

test('encoded words: B and Q, a charset each, and the space between two words dropped', () => {
  assert.equal(decodeWords('=?utf-8?b?4oCU?='), '—');
  assert.equal(decodeWords('=?ISO-8859-1?Q?Caf=E9_au_lait?='), 'Café au lait');
  assert.equal(decodeWords('=?utf-8?q?a?= =?utf-8?q?b?= c'), 'ab c');
  assert.equal(decodeWords('plain =?bogus-charset?q?x?='), 'plain =?bogus-charset?q?x?=');
});

test('transfer encodings, parameters, addresses and dates as written', () => {
  assert.equal(new TextDecoder().decode(decodeBase64('aGVs\r\nbG8=')), 'hello');
  assert.equal(new TextDecoder().decode(decodeQuotedPrintable(enc('caf=C3=A9 =\r\nau lait=3D'))), 'café au lait=');
  const disp = parseParams("attachment; filename*=utf-8''tide%20table.csv");
  assert.deepEqual([disp.value, { ...disp.params }], ['attachment', { filename: 'tide table.csv' }]);
  assert.deepEqual({ ...parseParams('text/plain; name*0="a"; name*1="b.txt"; charset="UTF-8"').params }, { name: 'ab.txt', charset: 'UTF-8' });
  assert.deepEqual(parseAddresses('"Varga, Ines" <ines@reader.example>, =?utf-8?q?J=C3=B6rg?= <j@x.example>, team: a@x.example;'), [
    { name: 'Varga, Ines', address: 'ines@reader.example' },
    { name: 'Jörg', address: 'j@x.example' },
    { name: '', address: 'a@x.example' },
  ]);
  assert.deepEqual(parseMailDate('Fri, 30 Oct 2026 16:41:22 -0700').when, { year: 2026, month: 10, day: 30, weekday: 5, hour: 16, minute: 41, second: 22, zone: '-0700' });
  assert.equal(parseMailDate('yesterday').when, null);
});

test('found from the bytes: a message opens with headers that name a sender and something only mail has', () => {
  assert.equal(looksLikeMessage(demo('re-gauge-readings.eml')), true);
  assert.equal(looksLikeMessage(enc('From: a\nSubject: b\nDate: c\n\nhi')), true);
  assert.equal(looksLikeMessage(enc('\uFEFFFrom: a\nSubject: b\nDate: c\n\nhi')), true);
  assert.equal(looksLikeMessage(enc('# From: a heading\n\nNot mail.')), false);
  assert.equal(looksLikeMessage(enc('name: x\nversion: 1\nfrom: y\n')), false);
});

test('caps: parts past the cap and nesting past the depth are not read, and each is said', () => {
  const many = ['Content-Type: multipart/mixed; boundary=b', '', ...Array.from({ length: MAIL_LIMITS.parts + 20 }, (_, i) => `--b\nContent-Type: text/plain\n\npart ${i}`), '--b--', ''].join('\n');
  const m = parseMessage(enc(many));
  assert.equal(m.parts.length, MAIL_LIMITS.parts);
  assert.match(m.capped.join(' '), /first 500 parts/);
  let deep = 'leaf';
  for (let d = 0; d < MAIL_LIMITS.depth + 4; d++) deep = `Content-Type: multipart/mixed; boundary=b${d}\n\n--b${d}\n${deep}\n--b${d}--\n`;
  const n = parseMessage(enc(deep));
  assert.ok(Math.max(...n.parts.map((p) => p.depth)) <= MAIL_LIMITS.depth);
  assert.match(n.capped.join(' '), /nested past 12 levels/);
  assert.throws(() => parseMessage({ length: MAIL_LIMITS.messageBytes + 1 } as unknown as Uint8Array), /past the 64 MB/);
});

test('a message of millions of parts stops looking once the parts it reads are found, and says so', () => {
  const count = 9_000_000;
  const head = enc('Content-Type: multipart/mixed; boundary=b\n\n');
  const part = enc('--b\n\nx\n');
  const bytes = new Uint8Array(head.length + count * part.length);
  bytes.set(head, 0);
  for (let i = 0; i < count; i++) bytes.set(part, head.length + i * part.length);
  const t0 = cpuNow();
  const m = parseMessage(bytes);
  const ms = cpuNow() - t0;
  assert.equal(m.parts.length, MAIL_LIMITS.parts);
  assert.deepEqual(m.capped, ['Only the first 500 parts are read.']);
  // The last part read ends where the next one starts, not at the end of the file.
  assert.equal(m.parts.at(-1)!.text(), 'x');
  // Finding every delimiter in the file took half a second and nine million records; the parts read are a few hundred.
  // The bound is half of that old cost, not a target: a hosted Windows runner spends about 110 ms of CPU on the parts.
  assert.ok(ms < 250, `${Math.round(ms)} ms`);
});

test('a part with no close delimiter runs to the end; a missing Content-Type is plain text', () => {
  const m = parseMessage(enc('Content-Type: multipart/mixed; boundary="x"\n\n--x\n\nfirst\n--x\nContent-Type: text/html\n\n<p>second</p>\n'));
  assert.deepEqual(m.parts.map((p) => p.type), ['multipart/mixed', 'text/plain', 'text/html']);
  assert.equal(m.parts[1]!.text(), 'first');
  assert.equal(m.parts[2]!.text(), '<p>second</p>\n');
});

/** parseAddresses as it was, with a regex, for the inputs short enough to be fair to it: no brackets, which hold comments now. */
function addressesByRegex(value: string): { name: string; address: string }[] {
  const out: { name: string; address: string }[] = [];
  let cur = '';
  let quoted = false;
  let angle = false;
  const flush = (): void => {
    const s = cur.trim();
    cur = '';
    if (s === '') return;
    const m = /^(.*?)<([^>]*)>\s*$/.exec(s);
    if (m) out.push({ name: decodeWords(m[1]!.trim().replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1')).trim(), address: m[2]!.trim() });
    else out.push({ name: '', address: s });
  };
  for (const ch of value) {
    if (ch === '"' && !angle) quoted = !quoted;
    else if (ch === '<' && !quoted) angle = true;
    else if (ch === '>' && !quoted) angle = false;
    if ((ch === ',' || ch === ';') && !quoted && !angle) {
      flush();
      continue;
    }
    if (ch === ':' && !quoted && !angle && !/@/.test(cur)) {
      cur = '';
      continue;
    }
    cur += ch;
  }
  flush();
  return out.filter((a) => a.address !== '' || a.name !== '');
}

test('addresses read as the regex read them, in time in proportion to the header', () => {
  const pieces = ['<', '>', '"', ',', ';', ':', '@', ' ', '\n', '\r', String.fromCharCode(0x2028), 'a', 'b.example', String.fromCharCode(92), '=?utf-8?q?J=C3=B6rg?=', '\t'];
  let seed = 99;
  const next = (): number => (seed = (seed * 1103515245 + 12345) & 0x7fffffff);
  for (let i = 0; i < 5000; i += 1) {
    let text = '';
    for (let j = 0, n = 1 + (next() % 24); j < n; j += 1) text += pieces[next() % pieces.length];
    assert.deepEqual(parseAddresses(text), addressesByRegex(text), JSON.stringify(text));
  }
  for (const header of ['<'.repeat(256_000), '('.repeat(256_000), `a${' '.repeat(256_000)}b)`, 'a()'.repeat(85_000), `${'('.repeat(128_000)}${')'.repeat(128_000)}`, '(a) '.repeat(64_000), `a@x${' (b)'.repeat(64_000)}`, `${'a'.repeat(128_000)}@${':'.repeat(128_000)}`]) {
    const t0 = cpuNow();
    parseAddresses(header);
    assert.ok(cpuNow() - t0 < 500, `${JSON.stringify(header.slice(0, 2))}: ${(cpuNow() - t0).toFixed(0)} ms`);
  }
});

test('a comment beside an address is no part of it, and names one that has no name', () => {
  const both = (header: string): string[] => parseAddresses(header).map((a) => `${a.name}|${a.address}`);
  assert.deepEqual(both('Jane <jane@y.example> (Boss)'), ['Jane|jane@y.example']);
  assert.deepEqual(both('"Doe, J" <j@x.example> (c)'), ['Doe, J|j@x.example']);
  assert.deepEqual(both('john@x.example (John, Jr.), b@y.example'), ['John, Jr.|john@x.example', '|b@y.example']);
  assert.deepEqual(both('<jane@y.example> (Jane)'), ['Jane|jane@y.example']);
  // Nested, escaped, in a name, before the address, after the comma, encoded, and with a colon or a bracket inside.
  assert.deepEqual(both('a@x.example (one (two) three), b@x.example (a \\) b)'), ['one (two) three|a@x.example', 'a ) b|b@x.example']);
  assert.deepEqual(both('Jane (of the lab) Doe <jane@y.example>'), ['Jane Doe|jane@y.example']);
  assert.deepEqual(both('(Jane) jane@y.example, (next: <x>) b@y.example'), ['Jane|jane@y.example', 'next: <x>|b@y.example']);
  assert.deepEqual(both('j@x.example (=?utf-8?q?J=C3=B6rg?=)'), ['Jörg|j@x.example']);
  assert.deepEqual(both('team (all of us): a@x.example;'), ['|a@x.example']);
  // A bracket in a quoted name or in the address is its own; one that is never closed takes nothing after it with it.
  assert.deepEqual(both('"Jane (Boss)" <jane@y.example>, <a(b)@y.example>'), ['Jane (Boss)|jane@y.example', '|a(b)@y.example']);
  assert.deepEqual(both('Jane (Boss <jane@y.example>, b@y.example'), ['Jane (Boss|jane@y.example', '|b@y.example']);
});

/** `head`, an empty line, then `body` as its bytes. */
const message = (head: string, body: readonly number[]): Uint8Array => Uint8Array.from([...enc(`${head}\r\n\r\n`), ...body]);
const latin = (text: string): number[] => [...text].map((c) => c.charCodeAt(0));

test('letters above ASCII with no charset: UTF-8 where they read as it, else the encoding given, else Windows-1252', () => {
  const plain = (body: readonly number[], head = 'Subject: x', unsaid?: string): string | null => parseMessage(message(head, body), unsaid === undefined ? {} : { unsaid }).text!.text();
  assert.equal(plain(latin('caf\u00e9')), 'café');
  assert.equal(plain([0x93, 0x61, 0x94]), '“a”');
  assert.equal(plain([...enc('café')]), 'café');
  // A label that says nothing of them, or that nothing knows.
  assert.equal(plain(latin('caf\u00e9'), 'Content-Type: text/plain; charset=us-ascii'), 'café');
  assert.equal(plain(latin('caf\u00e9'), 'Content-Type: text/plain; charset=unknown-8bit'), 'café');
  assert.equal(plain([0xcf, 0xf0, 0xe8, 0xe2, 0xe5, 0xf2], undefined, 'windows-1251'), 'Привет');
  // A charset that is said is kept, right or wrong, and UTF-8 with a byte lost is still UTF-8.
  assert.equal(plain(latin('caf\u00e9'), 'Content-Type: text/plain; charset=utf-8'), 'caf�');
  assert.equal(plain([0xcf], 'Content-Type: text/plain; charset=koi8-r', 'windows-1251'), 'о');
  assert.equal(plain([...enc('naïve caf'), 0xc3]), 'naïve caf�');
  // The headers of the same message.
  const m = parseMessage(Uint8Array.from([...enc('Subject: '), 0xcf, 0xf0, ...enc('\n\nx')]), { unsaid: 'windows-1251' });
  assert.equal(m.subject, 'Пр');
});

test('an HTML part with no charset in its header is read in the one its own <meta> names', () => {
  const html = (markup: string, tail: readonly number[], head = 'Content-Type: text/html'): string => parseMessage(message(head, [...latin(markup), ...tail])).html!.text()!.slice(markup.length);
  assert.equal(html('<meta charset="koi8-r">', [0xcf]), 'о');
  assert.equal(html('<META http-equiv=Content-Type content="text/html; charset=windows-1251">', [0xcf]), 'П');
  assert.equal(html("<head><meta name=x><meta charset = 'windows-1251' />", [0xcf]), 'П');
  // The header's own charset wins; one in a comment or past the first 1,024 bytes is none.
  assert.equal(html('<meta charset="koi8-r">', [0xcf], 'Content-Type: text/html; charset=windows-1251'), 'П');
  assert.equal(html('<!-- <meta charset="koi8-r"> -->', [0xcf]), 'Ï');
  assert.equal(html(`${' '.repeat(1024)}<meta charset="koi8-r">`, [0xcf]), 'Ï');
  assert.equal(html('<meta charset="utf-16">', [...enc('é')]), 'é');
});

test('a page’s own text of a message that was not UTF-8 is read as UTF-8, whatever charset its parts name', () => {
  const m = parseMessage(enc('Content-Type: multipart/mixed; boundary=b\n\n--b\nContent-Type: text/plain; charset=iso-8859-1\n\ncafé\n--b\nContent-Type: text/plain; charset=iso-8859-1; name=a.txt\nContent-Transfer-Encoding: base64\n\nY2Fm6Q==\n--b--\n'), { utf8: true });
  assert.deepEqual(m.parts.slice(1).map((p) => p.text()), ['café', 'café']);
});

test('text with no header, or no empty line under its headers, is the body and not lost', () => {
  const read = (text: string): (string | number | null)[] => {
    const m = parseMessage(enc(text));
    return [m.headers.length, m.subject, m.text!.text()];
  };
  assert.deepEqual(read('just words, not a database'), [0, '', 'just words, not a database']);
  assert.deepEqual(read('just words\n\nand more of them: here\n'), [0, '', 'just words\n\nand more of them: here\n']);
  assert.deepEqual(read('Subject: hi\r\n there\r\nFrom: a@b\r\nbody line, no empty one above\r\nNote: more'), [2, 'hi there', 'body line, no empty one above\r\nNote: more']);
  // Headers alone, a line that is no header among headers, and a mailbox's own first line, as before.
  assert.deepEqual(read('Subject: hi\nFrom: a@b\n'), [2, 'hi', '']);
  assert.deepEqual(read('Subject: hi\nstray\nFrom: a@b\n\nbody'), [2, 'hi', 'body']);
  assert.deepEqual(read('From a@b Mon Nov  2 08:14:09 2026\nSubject: hi\nbody'), [1, 'hi', 'body']);
  assert.deepEqual(read('\nSubject: not one'), [0, '', 'Subject: not one']);
  // A file's byte-order mark before the first header is no part of it.
  assert.deepEqual(read('\uFEFFSubject: Tide\n\nbody'), [1, 'Tide', 'body']);
  assert.deepEqual(read('\uFEFFSubject: Tide\nFrom: a@b\nbody'), [2, 'Tide', 'body']);
  assert.deepEqual(read('\uFEFFFrom a@b Mon Nov  2 08:14:09 2026\nSubject: hi\nbody'), [1, 'hi', 'body']);
  assert.deepEqual(read('\uFEFFjust words, not a database'), [0, '', 'just words, not a database']);
  assert.equal(parseMessage(enc('\uFEFFContent-Type: text/html\n\n<p>hi')).html!.text(), '<p>hi');
  // Nor where a header holds a letter that is not UTF-8.
  const marked = parseMessage(Uint8Array.from([0xef, 0xbb, 0xbf, ...enc('Subject: Caf'), 0xe9, ...enc('\nFrom: a@b\n\nbody')]));
  assert.deepEqual([marked.subject, marked.headers.length, marked.text!.text()], ['Caf\u00e9', 2, 'body']);
  const m = parseMessage(enc('Content-Type: multipart/mixed; boundary=b\n\n--b\nno header here\n--b\n\nplain\n--b--\n'));
  assert.deepEqual(m.parts.slice(1).map((p) => p.text()), ['no header here', 'plain']);
});

test('each part says where it lies in the bytes', () => {
  const bytes = demo('low-water-notice.eml');
  const m = parseMessage(bytes);
  const at = (from: number, to: number): string => new TextDecoder().decode(bytes.subarray(from, to));
  assert.deepEqual(m.root.at, { start: 0, headEnd: m.root.at.headEnd, bodyStart: m.root.at.bodyStart, end: bytes.length });
  for (const p of m.parts) {
    assert.match(at(p.at.start, p.at.headEnd), /^[\w-]+: [\s\S]*\r?\n$/, p.id);
    assert.match(at(p.at.headEnd, p.at.bodyStart), /^\r?\n$/, p.id);
    for (const c of p.children) {
      assert.ok(c.at.start > p.at.bodyStart && c.at.end < p.at.end, c.id);
      assert.match(at(p.at.bodyStart, c.at.start), /--[^\n]+\n$/, c.id);
      assert.match(at(c.at.end, p.at.end), /^\r?\n--/, c.id);
    }
  }
  assert.deepEqual(decodeBase64(bytes.subarray(m.attachments[0]!.at.bodyStart, m.attachments[0]!.at.end)), m.attachments[0]!.bytes());
});

test('an RFC 2231 continuation of 200,000 characters reads', () => {
  const long = 'a'.repeat(200_000);
  const m = parseMessage(enc(`From: a@b\nContent-Type: text/plain; name*0="${long}"; name*1="b"\n\nhi`));
  assert.equal(m.parts[0]!.params.name, `${long}b`);
});

test('a part of exactly the most headers reads them all and says nothing; one more is left out and said', () => {
  const headers = (n: number): string => Array.from({ length: n }, (_, i) => `X-H${i}: v${i}`).join('\n');
  const exact = parseMessage(enc(`${headers(MAIL_LIMITS.headers)}\n\nbody`));
  assert.equal(exact.headers.length, MAIL_LIMITS.headers);
  assert.deepEqual(exact.capped, []);
  assert.equal(exact.root.text(), 'body');
  const over = parseMessage(enc(`${headers(MAIL_LIMITS.headers + 1)}\n\nbody`));
  assert.equal(over.headers.length, MAIL_LIMITS.headers);
  assert.equal(over.headers.at(-1)!.name, `X-H${MAIL_LIMITS.headers - 1}`);
  assert.deepEqual(over.capped, ['Only the first 1,000 headers of a part are read.']);
  // A folded last header is still one header.
  const folded = parseMessage(enc(`${headers(MAIL_LIMITS.headers - 1)}\nX-Last: a\n  b\n\nbody`));
  assert.equal(folded.headers.at(-1)!.raw, 'a b');
  assert.deepEqual(folded.capped, []);
});

test('headers past their byte limit are not read, and that is said', () => {
  const pad = 'y'.repeat(MAIL_LIMITS.headerBytes);
  const m = parseMessage(enc(`Subject: kept\nX-Pad: ${pad}\nX-After: lost\n\nbody`));
  assert.equal(m.subject, 'kept');
  assert.equal(m.headers.find((h) => h.name === 'X-After'), undefined);
  assert.ok(m.headers.find((h) => h.name === 'X-Pad')!.raw.length < MAIL_LIMITS.headerBytes);
  assert.deepEqual(m.capped, ['A part\'s headers past 256 KB are not read.']);
  assert.equal(m.root.text(), 'body');
  // Just under the limit, nothing is said.
  const under = parseMessage(enc(`Subject: kept\nX-Pad: ${'y'.repeat(MAIL_LIMITS.headerBytes - 40)}\nX-After: here\n\nbody`));
  assert.equal(under.headers.find((h) => h.name === 'X-After')?.raw, 'here');
  assert.deepEqual(under.capped, []);
});

test('twelve levels of unended parts around 64 MB find their delimiters once, not once per level (13 s before)', () => {
  let head = '';
  for (let d = 0; d < MAIL_LIMITS.depth; d++) head += `${d === 0 ? '' : `--b${d - 1}\n`}Content-Type: multipart/mixed; boundary=b${d}\n\n`;
  head += `--b${MAIL_LIMITS.depth - 1}\nContent-Type: text/plain\n\n`;
  const top = enc(head);
  const bytes = new Uint8Array(MAIL_LIMITS.messageBytes).fill(0x0a);
  bytes.set(top, 0);
  for (let i = top.length; i < bytes.length; i += 2) bytes[i] = 0x61;
  const t0 = cpuNow();
  const m = parseMessage(bytes);
  const ms = cpuNow() - t0;
  assert.equal(m.parts.length, MAIL_LIMITS.depth + 1);
  assert.equal(m.parts.at(-1)!.size, bytes.length - top.length);
  assert.deepEqual(m.capped, []);
  assert.ok(ms < 2000, `${Math.round(ms)} ms`);
});

test('past the most lines beginning with two dashes, a part whose end was not found is left out, and that is said', () => {
  const dashes = '--x\n'.repeat(MAIL_LIMITS.dashLines + 1);
  const m = parseMessage(enc(`Content-Type: multipart/mixed; boundary=b\n\n--b\n\nfirst\n--b\n\n${dashes}--b\n\nthird\n--b--\n`));
  assert.deepEqual(m.parts.map((p) => p.id), ['1', '1.1']);
  assert.equal(m.parts[1]!.text(), 'first');
  assert.deepEqual(m.capped, ['Past 1,000,000 lines beginning “--”, a part whose end was not found is not read.']);
  // Under the limit the same message reads whole.
  const fewer = parseMessage(enc(`Content-Type: multipart/mixed; boundary=b\n\n--b\n\nfirst\n--b\n\n${'--x\n'.repeat(1000)}--b\n\nthird\n--b--\n`));
  assert.deepEqual(fewer.parts.map((p) => p.id), ['1', '1.1', '1.2', '1.3']);
  assert.equal(fewer.parts[3]!.text(), 'third');
  assert.deepEqual(fewer.capped, []);
});
