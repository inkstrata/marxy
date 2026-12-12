import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
import { tableRows, indexSome, rowCells } from '../../../../../packages/core/src/reading/rows.ts';
const enc = (s) => new TextEncoder().encode(s);
for (const [k, s, d] of [
 ['tsv quoted tab', 'a\tb\n1\t"x\ty"\n2\tz\n', '\t'],
 ['tsv inch', 'a\tb\n5" pipe\tz\n6\t7\n', '\t'],
 ['tsv quote start inch', 'a\tb\n"5 inch\tz\n6\t7\n8\t9\n', '\t'],
 ['csv semicolon', 'a;b\n1;2\n', ','],
 ['csv html', 'a,b\n<b>x</b>,"&amp; <script>"\n', ','],
 ['csv hdr only', 'a,b\n', ','],
 ['csv hdr quoted nl', '"a\nb",c\n1,2\n', ','],
 ['csv dup hdr', 'a,a,\n1,2,3\n', ','],
]) {
  const rows = tableRows(enc(s), d);
  if (!rows) { console.log(k, 'null'); continue; }
  indexSome(rows);
  console.log(k, JSON.stringify(rows.columns.map(c=>c.name)), JSON.stringify([...Array(rows.starts.length).keys()].map(r => { const c = rowCells(rows, r); return c.bad ? 'BAD' : c.values; })));
}
const r = readingOf('/r/d.csv', enc('a,b\n<b>x</b>,"&amp; <script>x</script>"\n"l1\nl2","q ""z"""\n'));
console.log(r.id, r.html.replace(/<div class="marxy-reading-account[\s\S]*?<\/div>/, '').slice(0, 1200));
