import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { partsOf } from '../../../../../packages/core/src/reading/parts.ts';
const enc = new TextEncoder();
const cases: Record<string,string> = {
 meta: '```json title="a.json"\n{"a":1}\n```\n\n```JSON\n{"a":1}\n```\n\n```json5\n{a:1}\n```\n\n```{.json}\n{"a":1}\n```\n\n```jsonc\n// c\n{"a":1}\n```\n',
 tilde: '~~~csv\na,b\n1,2\n~~~\n\n~~~~tsv\na\tb\n1\t2\n~~~~\n',
 crlf: '```json\r\n{"a":1}\r\n```\r\n\r\n```csv\r\na,b\r\n1,2\r\n```\r\n\r\n```diff\r\n--- a\r\n+++ b\r\n@@ -1 +1 @@\r\n-x\r\n+y\r\n```\r\n',
 plainjson: '```\n{"a":1}\n```\n\n```text\n[1,2,3]\n```\n\n```\n[x]\n```\n\n```\n{"a":1,}\n```\n',
 prompts: '```\n$ ls\nfile\n```\n\n```sh\n$ ls\nfile\n```\n\n```bash\n# comment\nls\n```\n\n```\n# heading-ish\n$ x\n```\n\n```\n> quoted text\n```\n\n```\n$5 off\n```\n',
 log: '```\n2026-01-01 10:00:00 INFO a\n2026-01-01 10:00:01 WARN b\nstack\n```\n\n```log\nnothing\n```\n',
 list: '- item\n\n  ```json\n  {"a":1}\n  ```\n\n> ```csv\n> a,b\n> 1,2\n> ```\n',
 indented: 'para\n\n    {"a":1}\n\n    $ ls\n',
 empty: '```json\n```\n\n```csv\n```\n\n```json\n\n```\n',
 unclosed: '```json\n{"a":1}\n',
 mermaid: '```mermaid\ngraph TD\nA-->B\n```\n\n````mermaid\ngraph LR\n````\n\n``` Mermaid\ngraph\n```\n',
 patch: '```\n--- a/x\n+++ b/x\n@@ -1 +1 @@\n```\n\n```\nsome text\n--- title\n+++ not diff\n```\n\n```\n@@ is at-at here\n```\n',
};
for (const [k,v] of Object.entries(cases)) {
  const bytes = enc.encode(v);
  const doc = parseMarkdown(bytes, {file:'t.md'});
  console.log('==',k);
  for (const p of partsOf(doc, bytes)) console.log(`  L${p.firstLine}-${p.lastLine} lang=${JSON.stringify(p.lang)} guess=${p.guess} from=${p.from} ways=${p.ways} | ${p.reasons.join(' / ')} | ${JSON.stringify(new TextDecoder().decode(bytes.slice(p.start,p.end))).slice(0,40)}`);
}
