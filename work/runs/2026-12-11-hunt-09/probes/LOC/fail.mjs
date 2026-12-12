import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const enc = (s) => new TextEncoder().encode(s);
const bom = (b) => { const o = new Uint8Array(b.length + 3); o.set([0xef,0xbb,0xbf]); o.set(b,3); return o; };
const rows = [];
const T = (name, path, text, want, b = enc(text)) => {
  const r = readingOf(path, b);
  rows.push([name, path, r?.failed ? r.failed.line : (r ? 'ok:' + (r.account ?? '') : 'null'), want]);
};
// error is on the line `want`; vary line endings
for (const [eol, n] of [['\n','LF'],['\r\n','CRLF'],['\r','CR'],['\u2028','LS'],['\u0085','NEL']]) {
  T('json bad line3 ' + n, 'a.json', `{${eol}"a": 1,${eol}"b": ]${eol}}`, 3);
  T('json bad line3 astral ' + n, 'a.json', `{${eol}"a": "😀😀",${eol}"b": ]${eol}}`, 3);
  T('toml bad line3 ' + n, 'a.toml', `a = 1${eol}b = 2${eol}c d${eol}`, 3);
  T('yaml bad line3 ' + n, 'a.yaml', `a: 1${eol}b: 2${eol}  - x${eol}`, 3);
  T('xml bad line3 ' + n, 'a.xml', `<a>${eol}<b>${eol}</c>${eol}</a>`, 3);
}
T('json BOM bad line2', 'a.json', '', 2, bom(enc('{\n"a": ]\n}')));
T('json BOM CRLF bad line2', 'a.json', '', 2, bom(enc('{\r\n"a": ]\r\n}')));
T('json trailing: junk after', 'a.json', '{}\n\nx', 3);
T('json truncated at final nl', 'a.json', '{"a":1,\n', 1);
T('json truncated no nl', 'a.json', '{"a":1,', 1);
T('json empty-ish ws', 'a.json', '\n\n', '?');
T('toml dup', 'a.toml', 'a = 1\na = 2\n', 2);
T('csv ragged', 'a.csv', 'a,b\n1,2\n3\n', '?');
T('ipynb bad', 'a.ipynb', '{\n"cells": 5,\n"x":1}', '?');
T('ipynb bad CRLF', 'a.ipynb', '{\r\n"cells": 5,\r\n"x":1}', '?');
for (const r of rows) console.log(r.map(String).join(' | '));
