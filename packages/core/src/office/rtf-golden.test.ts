// Characterisation of the RTF reader: its whole reading (blocks, images, props, account lines, left-out words, the file
// bytes each block and row names) of the fixtures and of by-hand samples that reach every destination and control word the
// reader knows, kept in rtf-golden.json. A change to how the reader is built must leave every byte of it as it was; a change
// to what it reads is made by regenerating the file (RTF_GOLDEN=write) and reviewing the diff.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { readRtfOffice } from './index.ts';
import type { Block, Inline } from './model.ts';
import { readRtf, type RtfOptions } from './rtf.ts';

const fixture = (name: string): Uint8Array => readFileSync(new URL(`../../../../fixtures/rtf/${name}`, import.meta.url));
const ascii = (s: string): Uint8Array => Uint8Array.from(s, (c) => c.charCodeAt(0));
const raw = (...parts: (string | number[])[]): Uint8Array => Uint8Array.from(parts.flatMap((x) => (typeof x === 'string' ? [...x].map((c) => c.charCodeAt(0)) : x)));
const doc = (body: string, head = '\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Arial;}{\\f1\\fmodern Courier New;}}'): string => `{\\rtf1${head}\\pard ${body}}`;
const li = (mark: string, lvl: number, words: string): string => `\\pard\\ls1\\ilvl${lvl} {\\listtext\\pard\\plain ${mark}\\tab}${words}\\par`;
const sheet = '\\ansi\\deff0{\\fonttbl{\\f0 Arial;}}{\\stylesheet{\\s0 Normal;}{\\s1\\outlinelevel0 heading 1;}{\\s2 heading 2;}{\\s3 Title;}{\\*\\cs10 Default Paragraph Font;}{\\ts11 Table Normal;}}';
const field = (inst: string, shown: string): string => `{\\field{\\*\\fldinst {${inst}}}{\\fldrslt {${shown}}}}`;
const deep = (n: number): string => `{\\rtf1\\ansi ${'{'.repeat(n)}hidden${'}'.repeat(n)} shown\\par}`;

const samples: [string, Uint8Array, RtfOptions?][] = [
  ['fixture harbour', fixture('wordpad-harbour-notes.rtf')],
  ['fixture greek', fixture('greek-1253.rtf')],
  ['fixture japanese', fixture('japanese-932.rtf')],
  ['u fallbacks', ascii(doc("a\\u8364?b \\uc2 a\\u8364\\'80\\'80b \\uc0 a\\u8364 b \\uc3 a\\u8364{b}c \\u-10179?\\u-8704? \\u-3913? {\\uc2 \\u8364xx}\\u8364? a\\u7?b\\u0?c\\u27?d\\u9?e"))],
  ['greek font charset', ascii(doc("\\f1 \\'c5\\'eb\\f0  \\'e9", '\\ansi\\ansicpg1252\\deff0{\\fonttbl{\\f0\\fswiss Arial;}{\\f1\\fnil\\fcharset161 Arial Greek;}{\\f2\\fcharset128 MS Mincho;}{\\f3\\cpg1251 X;}}'))],
  ['f cpg and fcharset one', ascii(doc("\\f2 \\'c5\\'eb \\f3 \\'e9", '\\ansi\\deff0{\\fonttbl{\\f0 A;}{\\f2\\fcharset1 B;}{\\f3\\cpg1251 X;}}'))],
  ['sjis by number', ascii(doc("\\'82l\\'82r", '\\ansi\\ansicpg932'))],
  ['ansi only', ascii("{\\rtf1\\ansi \\'93\\'fa}")],
  ['unreadable page', ascii("{\\rtf1\\ansi\\ansicpg1361 caf\\'82}")],
  ['pc', ascii("{\\rtf1\\pc caf\\'82 \\'b0}")],
  ['pca', ascii("{\\rtf1\\pca caf\\'82 \\'9b}")],
  ['mac', ascii("{\\rtf1\\mac caf\\'8e \\'a5}")],
  ['raw 1252', raw('{\\rtf1\\ansi\\ansicpg1252 caf', [0xe9], ' ', [0x93], 'clear', [0x94], '}')],
  ['raw sjis pairs', raw('{\\rtf1\\ansi\\ansicpg932 ', [0x93, 0xfa, 0x8d, 0x60], ' ', [0x93], "\\'fa}")],
  ['raw gbk', raw('{\\rtf1\\ansi\\ansicpg936 ', [0xd6, 0xd0, 0xce, 0xc4], '}')],
  ['raw utf8 declared', raw('{\\rtf1\\ansi\\ansicpg65001 caf', [0xc3, 0xa9], '}')],
  ['raw utf8 undeclared', raw('{\\rtf1\\ansi caf', [0xc3, 0xa9], ' ', [0xe9], '}')],
  ['raw utf8 in 1252', raw('{\\rtf1\\ansi\\ansicpg1252 caf', [0xc3, 0xa9], '}')],
  ['store utf8 in 1252', raw('{\\rtf1\\ansi\\ansicpg1252 caf', [0xc3, 0xa9], '}'), { storeText: true }],
  ['store edited greek', raw('{\\rtf1\\ansi\\ansicpg1253 ', [...new TextEncoder().encode('Λιμάνι')], ' x', [0xe1], " \\'e1}"), { storeText: true }],
  ['store c2 leads', raw('{\\rtf1\\ansi a', [0xc2, 0xa0], 'b', [0xdf, 0xbf], 'c', [0xf4, 0x8f, 0xbf, 0xbf], ' ', [0xe9], '}'), { storeText: true }],
  ['store ascii', ascii(doc('plain text')), { storeText: true }],
  ['long words', ascii(doc(`a\\${'x'.repeat(40)} b \\${'q'.repeat(300)}9 c \\constructor d\\toString e\\hasOwnProperty f \\b-5 g \\b0 h \\fs-3 i`))],
  ['nested fields', ascii(doc(`{\\field{\\*\\fldinst HYPERLINK "https://a.test/"}{\\fldrslt {\\field{\\*\\fldinst PAGE}{\\fldrslt https://a.test/}}}} ${field('HYPERLINK "https://b.test/"', 'site')} ${field('HYPERLINK \\l "_Toc1"', 'toc')} ${field('HYPERLINK https://c.test/', 'https://c.test/')}`))],
  ['fields plain', ascii(doc(`Page ${field('PAGE', '7')} of ${field('INCLUDETEXT "C:\\\\\\\\secret.txt"', 'old text')} {\\fldinst orphan}{\\fldrslt shown}`))],
  ['styles and sizes', ascii(doc('\\pard\\s1 Styled one\\par\\pard\\s2 Styled two\\par\\pard\\s3 Title words\\par\\pard\\outlinelevel2 By level\\par\\pard\\s0 Body text here\\par', sheet))],
  ['style heading name', ascii(doc('\\pard\\s5 Named\\par\\pard Body\\par', '\\ansi\\deff0{\\fonttbl{\\f0 A;}}{\\stylesheet{\\s5 Heading 3;}{\\cs9 X;}{\\ds4 Y;}{\\s6\\outlinelevel12 Z;}{\\s7 unterminated}}'))],
  ['sized headings', ascii(doc('\\fs48 Big\\par\\fs32 Middle\\par\\fs24 Body one\\par Body two that is longer\\par\\fs26 Barely larger\\par\\fs40 ' + 'long '.repeat(60) + '\\par'))],
  ['one size', ascii(doc('\\fs40 One\\par Two\\par'))],
  ['formatting', ascii(doc('\\b Bold\\b0  \\i Ital\\i0  \\strike gone\\strike0  \\striked x\\striked0  H\\sub 2\\nosupersub O E\\super 2\\sub x\\nosupersub  \\f1 code\\f0  \\plain plain \\v hid\\v0 den \\deleted del\\deleted0 ok\\line next\\par'))],
  ['lists', ascii(doc(`${li('3.', 0, 'Three')}${li('a.', 1, 'Inner')}${li('4.', 0, 'Four')}\\pard After\\par${li("\\'b7", 0, 'Dot')}${li("\\'b7", 1, 'Deep dot')}${li('(5)', 0, 'Paren')}${li('1)', 0, 'Para')}${li('-', 2, 'Low')}${li('-', 0, 'Back')}`))],
  ['pn lists', ascii(doc('{\\pntext\\pard\\plain 1.\\tab}{\\*\\pn\\pnlvlbody\\pndec\\pnstart4{\\pntxta .}}\\pard Item\\par{\\*\\pn\\pnlvlblt{\\pntxtb \\\'b7}}Bullet\\par{\\*\\pn\\pnlvlcont}Cont\\par'))],
  ['table', ascii(doc('\\trowd\\cellx1000\\cellx2000\\cellx3000 \\pard\\intbl A\\cell\\cell one\\par two\\cell\\row\\pard After\\par\\trowd\\cellx1000 \\pard\\intbl B\\cell\\row\\pard\\intbl dangling \\par\\pard X\\par'))],
  ['table open at end', ascii(doc('\\trowd\\cellx1000 \\pard\\intbl A\\cell B\\cell C'))],
  ['nested table', ascii(doc('\\trowd\\cellx1000 \\pard\\intbl\\itap2 Outer\\nestcell{\\*\\nesttableprops\\trowd\\cellx500\\nestrow}\\cell\\row\\pard\\itap0 After\\par'))],
  ['pictures', ascii(doc(`Before {\\*\\shppict{\\pict\\pngblip\\picw10\\pich10 ${'89504e47'.repeat(512)}}}{\\nonshppict{\\pict\\wmetafile8 0102}} after {\\object\\objemb{\\*\\objclass Excel.Sheet.12}{\\*\\objdata 0105000002000000}{\\result{\\pict\\emfblip 00}}} end {\\pict\\jpegblip 0a0b{\\pict\\pngblip 00}}`))],
  ['picture with bin', raw('{\\rtf1\\ansi Before {\\pict\\pngblip\\bin6 {}\\}ab} after {\\*\\skipped\\bin3 }}} text\\par}')],
  ['picture in header', ascii(doc('{\\header {\\pict\\pngblip 00}head}Body{\\objclass x}{\\objclass}\\par'))],
  ['info', ascii('{\\rtf1\\ansi{\\info{\\title Harbour notes}{\\subject Sea}{\\author Ines Marlow}{\\operator Tom Reyes}{\\company Co}{\\doccomm note}{\\creatim\\yr2026\\mo3\\dy9\\hr14\\min5}{\\revtim\\yr2026\\mo10\\dy1}{\\printim\\yr2020}{\\nofpages3}}{\\*\\generator Riched20 10.0;}\\pard Text\\par}')],
  ['info no year', ascii('{\\rtf1\\ansi{\\info{\\creatim\\mo3}{\\revtim\\yr2025}{\\title  }}{\\*\\generator Word;}Text}')],
  ['left out', ascii(doc('{\\header Head}{\\footer Foot}{\\footnote Note}{\\*\\atnid x}{\\*\\annotation Comment}{\\shp x}{\\*\\unknown dest}Body{\\super\\chftn}{\\v hidden}{\\deleted gone} end{\\colortbl;\\red0;}{\\*\\xe y}{\\bkmkstart a}z\\par'))],
  ['symbols', ascii(doc('a\\emdash b\\endash c\\bullet d\\lquote e\\rquote f\\ldblquote g\\rdblquote h\\emspace\\enspace\\qmspace i\\zwj\\zwnj\\zwbo\\ltrmark\\rtlmark j\\tab k\\~l\\-m\\_n\\\\o\\{p\\}q\\\nr\\sect s\\page t\\par'))],
  ['bin raw', raw('{\\rtf1\\ansi a\\bin5 {{}}\\b b\\bin999999 x}')],
  ['deep ok', ascii(deep(200))],
  ['deep cut', ascii(deep(300))],
  ['trailing junk', ascii('{\\rtf1\\ansi one\\par}{second group}more')],
  ['truncated', ascii('{\\rtf1\\ansi one\\par {two \\b')],
  ['backslash end', ascii('{\\rtf1\\ansi one\\')],
  ['leading space bom', raw([0xef, 0xbb, 0xbf], '\r\n {\\rtf1 ok\\par}')],
  ['no par', ascii('{\\rtf1\\ansi just words}')],
  ['star unknown', ascii(doc('a{\\*\\unknownword b}c{\\*\\fonttbl x}d\\*e'))],
  ['pict hex escapes', ascii(doc("{\\pict\\pngblip \\'89\\'50 4e47 \\'0a}x"))],
  ['uc long', ascii(doc('\\uc20 a\\u8364abcdefghijklmnopqrstuvwxyz b'))],
  ['pn bullet then decimal', ascii(doc("{\\*\\pn\\pnlvlblt\\pndec{\\pntxtb \\'b7}}Bullet\\par"))],
  ['long field result', ascii(doc(field('HYPERLINK "https://z.test/"', 'w'.repeat(5000))))],
  ['field shown cap', ascii(doc(`{\\field{\\*\\fldinst HYPERLINK "${'a'.repeat(5000)}"}{\\fldrslt ${Array.from({ length: 7 }, (_, k) => `${k % 2 ? '\\b ' : '\\b0 '}${'a'.repeat(1000)}`).join('')}}}`))],
  ['deep lists', ascii(doc([0, 6, 7, 8, 9, 10, 8].map((l) => li('-', l, 'L' + l)).join('')))],
  ['size thresholds', ascii(doc('\\fs24 ' + 'body '.repeat(400) + '\\par\\fs28 Just over\\par\\fs27 Just under\\par\\fs30 ' + 'x'.repeat(150) + '\\par\\fs30 ' + 'y'.repeat(201) + '\\par'))],
  ['raw c2', raw('{\\rtf1\\ansi a', [0xc2, 0xa0], 'b', [0xdf, 0xbf], 'c', [0xf4, 0x8f, 0xbf, 0xbf], '}')],
  ['link then fragment', ascii(doc(field('HYPERLINK "https://q.test/" \\\\l "frag"', 'q') + field('HYPERLINK \\\\o "tip" https://r.test/', 'r') + field('HYPERLINK \\\\n \\\\t "_blank" "https://s.test/"', 's')))],
  ['info dates', ascii('{\\rtf1\\ansi{\\info{\\creatim\\yr2026\\mo0\\dy0\\hr0\\min0}{\\revtim\\yr1999\\mo12\\dy31\\hr23\\min59}}x}')],
  ['skip count by hex', ascii(doc("\\uc2\\u8364\\'41\\'42 C \\uc1\\u8364 \\'43D"))],
  ['deff font', ascii('{\\rtf1\\ansi\\deff1{\\fonttbl{\\f0 A;}{\\f1\\fmodern B;}}code\\f0 plain\\par}')],
];

// The reading as plain data: every block, the file bytes it names, the images, props and account lines.
function plain(bytes: Uint8Array, options: RtfOptions): unknown {
  const d = readRtf(bytes, options);
  const sources = d.sources ?? new Map();
  const src = (o: object): readonly [number, number] | null => sources.get(o) ?? null;
  const inl = (k: Inline): unknown => k;
  const blk = (b: Block): unknown => {
    switch (b.t) {
      case 'list':
        return { ...b, items: b.items.map((it) => it.map(blk)), src: src(b) };
      case 'table':
        return { t: 'table', rows: b.rows.map((r) => ({ cells: r.map((c) => c.map(inl)), src: src(r) })), src: src(b) };
      default:
        return { ...b, src: src(b) };
    }
  };
  return {
    format: d.format,
    blocks: d.blocks.map(blk),
    notes: d.notes,
    images: d.images,
    props: d.props,
    counts: d.counts,
    leftOut: [...d.leftOut],
    cut: d.cut,
    said: d.said,
    sourceCount: sources.size,
  };
}

const goldenUrl = new URL('./rtf-golden.json', import.meta.url);

test('the RTF reader reads every sample exactly as the golden file records', () => {
  const got: Record<string, unknown> = {};
  for (const [name, bytes, options] of samples) {
    const reading = readRtfOffice(bytes, options);
    got[name] = { doc: plain(bytes, options ?? {}), markdown: reading.markdown, words: reading.words, spans: reading.spans };
  }
  const text = `${JSON.stringify(got, null, 1)}\n`;
  if (process.env.RTF_GOLDEN === 'write') {
    writeFileSync(goldenUrl, text);
    return;
  }
  const want = JSON.parse(readFileSync(goldenUrl, 'utf8')) as Record<string, unknown>;
  for (const [name] of samples) assert.deepEqual(JSON.parse(JSON.stringify(got[name])), want[name], name);
  assert.deepEqual(Object.keys(want), samples.map(([name]) => name));
  assert.equal(text, readFileSync(goldenUrl, 'utf8'));
});
