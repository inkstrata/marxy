import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const enc = (s) => new TextEncoder().encode(s);
for (const [p, s] of [['/r/d.csv','a;b;c\n1;2;3\n4;5;6\n'],['/r/d.csv','a|b|c\n1|2|3\n4|5|6\n'],['/r/d.tsv','a,b,c\n1,2,3\n4,5,6\n'],['/r/d.csv','a\tb\tc\n1\t2\t3\n4\t5\t6\n'],['/r/d.csv','"a";"b"\n"1;x";2\n3;4\n']]) {
  const r = readingOf(p, enc(s));
  console.log(p, r?.id, JSON.stringify(r?.contents?.items?.map(i=>i.text)), (r?.html.match(/marxy-reading-foot[^>]*>[^<]*|separated by[^<]*|looks[^<]*|semicolon[^<]*/g) ?? []).join(' | '));
}
