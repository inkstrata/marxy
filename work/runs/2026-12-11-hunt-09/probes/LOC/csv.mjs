import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const enc = (s) => new TextEncoder().encode(s);
const show = (n, p, t) => { const r = readingOf(p, typeof t === 'string' ? enc(t) : t); console.log(n, '|', r ? (r.failed ? 'FAILED line ' + r.failed.line + ': ' + r.failed.why : r.id + ' ' + (r.name ?? '')) : 'null'); };
for (const [eol, n] of [['\n','LF'],['\r\n','CRLF'],['\r','CR']]) {
  show('csv quote unclosed line3 ' + n, 'a.csv', `a,b${eol}1,2${eol}"x,3${eol}4,5${eol}`);
  show('tsv ragged ' + n, 'a.tsv', `a\tb${eol}1\t2${eol}3\t4\t5${eol}`);
  show('jsonl bad line3 ' + n, 'a.jsonl', `{"a":1}${eol}{"a":2}${eol}{bad${eol}{"a":4}${eol}`);
  show('ipynb bad ' + n, 'a.ipynb', `{${eol}"cells": [${eol}{"cell_type": "code", "source": 5}${eol}],${eol}"nbformat": 4}`);
  show('ipynb notjson line4 ' + n, 'a.ipynb', `{${eol}"cells": [],${eol}"nbformat": 4,${eol}x}`);
}
