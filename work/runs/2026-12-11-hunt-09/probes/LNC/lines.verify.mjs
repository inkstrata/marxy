import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { partsOf } from '../../../../../packages/core/src/reading/parts.ts';
import { searchContent } from '../../../../../packages/core/src/index-model/content-search.ts';
import { summariseLog } from '../../../../../packages/core/src/log/summary.ts';
const enc = (s) => new TextEncoder().encode(s);
// LNC-01: own file, fence on line 3; and a mixed file (CRLF header, then lone CR)
const md = (seps) => { const l = ['# T', 'x', '```py', 'print(1)', '```']; return l.map((s, i) => s + (i < l.length - 1 ? seps[i] : '')).join(''); };
for (const [n, seps] of [['LF', ['\n','\n','\n','\n']], ['CR', ['\r','\r','\r','\r']], ['mixed', ['\r\n','\r','\r','\n']]]) {
  const b = enc(md(seps)); console.log('LNC-01', n, JSON.stringify(partsOf(parseMarkdown(b), b).map((p) => [p.firstLine, p.lastLine])));
}
// LNC-02
const files = { 'cr.md': 'one\rtwo\rsee target here\rfour\r', 'lf.md': 'one\ntwo\nsee target here\nfour\n', 'mix.md': 'one\rtwo\r\nthree\nsee target here\n' };
const rd = (p) => { const b = enc(files[p]); return { size: b.length, read: () => b }; };
for (const h of searchContent(Object.keys(files), 'target', rd).hits) console.log('LNC-02', h.path, h.line, JSON.stringify(h.preview));
// LNC-03
const log = (s) => ['2026-01-01 10:00:00 INFO a','2026-01-01 10:00:01 ERROR b','2026-01-01 10:00:02 INFO c'].join(s);
for (const [n, s] of [['LF','\n'],['CR','\r'],['CRLF','\r\n']]) console.log('LNC-03', n, JSON.stringify(summariseLog(log(s)).counts));
// LNC-04: the two helpers' steps verbatim
const sizeWords = (bytes) => { let lines = 0; for (let i = bytes.indexOf(0x0a); i !== -1; i = bytes.indexOf(0x0a, i + 1)) lines++; if (bytes.length > 0 && bytes[bytes.length - 1] !== 0x0a) lines++; return lines; };
const startsOf = (bytes) => { const list = [0]; for (let i = bytes.indexOf(0x0a); i !== -1; i = bytes.indexOf(0x0a, i + 1)) if (i + 1 < bytes.length) list.push(i + 1); return list.length; };
for (const s of ['a\nb\nc\nd\ne\n', 'a\rb\rc\rd\re\r']) console.log('LNC-04', JSON.stringify(s), 'compare lines', sizeWords(enc(s)), 'facts total', startsOf(enc(s)));
