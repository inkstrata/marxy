import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const u16 = (s, le = true) => { const o = new Uint8Array(2 + s.length*2); o[0]=le?0xff:0xfe; o[1]=le?0xfe:0xff; for (let i=0;i<s.length;i++){ const c=s.charCodeAt(i); o[2+i*2]=le?c&255:c>>8; o[3+i*2]=le?c>>8:c&255;} return o; };
const verse = (eol) => ['Title','','Roses are red','Violets are blue','Sugar is sweet','And so are you','','The sea is wide','The sky is high','Birds fly over','Clouds drift by','','Last stanza here','of the poem','is short, too','as well', ''].join(eol);
const prose = (eol) => ['The quick brown fox jumps over the lazy dog and then keeps on','running through the field until it reaches the river where it','stops.','', 'A second paragraph begins here and continues for a while with','words that wrap at a width.',''].join(eol);
const written = (eol) => ['alpha','beta gamma','','x = 1',''].join(eol);
const decode16 = (b, le) => { let s=''; for (let i=2;i+1<b.length;i+=2) s+=String.fromCharCode(le? b[i]|(b[i+1]<<8) : (b[i]<<8)|b[i+1]); return s; };
const check = (name, path, bytes, dec) => {
  const r = readingOf(path, bytes, 'article');
  if (!r) { console.log(name, 'null'); return; }
  const spans = [...r.html.matchAll(/data-marxy-s="(\d+)" data-marxy-e="(\d+)"/g)].map(m => [Number(m[1]), Number(m[2])]);
  console.log(name, r.id, spans.length, JSON.stringify(spans.slice(0,6).map(([s,e]) => dec(bytes.subarray(s,e)))));
};
const d8 = (b) => new TextDecoder().decode(b);
for (const [eolName, eol] of [['LF','\n'],['CRLF','\r\n'],['CR','\r']]) {
  check('verse8 '+eolName, '/r/p.txt', new TextEncoder().encode(verse(eol)), d8);
  check('prose8 '+eolName, '/r/p.txt', new TextEncoder().encode(prose(eol)), d8);
  check('written8 '+eolName, '/r/p.txt', new TextEncoder().encode(written(eol)), d8);
}
for (const le of [true,false]) {
  const dd = (b) => { let s=''; for (let i=0;i+1<b.length;i+=2) s+=String.fromCharCode(le? b[i]|(b[i+1]<<8) : (b[i]<<8)|b[i+1]); return s; };
  check('verse16'+(le?'LE':'BE'), '/r/p.txt', u16(verse('\n'), le), dd);
  check('prose16'+(le?'LE':'BE'), '/r/p.txt', u16(prose('\r\n'), le), dd);
  check('written16'+(le?'LE':'BE'), '/r/p.txt', u16(written('\n'), le), dd);
}
