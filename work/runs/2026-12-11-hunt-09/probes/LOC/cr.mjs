import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const enc = (s) => new TextEncoder().encode(s);
for (const [p, t] of [['a.toml','a = 1\nb = "x"\n[t]\nc = 2\n'],['a.yaml','a: 1\nb:\n  - x\n  - y\nc: z\n'],['a.xml','<a>\n<b>1</b>\n</a>\n']]) {
  for (const eol of ['\n','\r\n','\r']) {
    const r = readingOf(p, enc(t.replaceAll('\n', eol)));
    console.log(p, JSON.stringify(eol), r?.failed ? 'FAILED line ' + r.failed.line + ' ' + r.failed.why : (r ? 'ok' : 'null'));
  }
}
