// verifier G: IDX-01, 03, 04, 05, 06 against the code, own inputs
import { kindQuery } from '../../../../../apps/desktop/src/palette/kind-words.ts';
import { headingsFromMarkdown } from '../../../../../packages/core/src/index-model/entry.ts';
import { parseIgnore, isIgnored } from '../../../../../packages/core/src/index-model/ignore.ts';
import { isSecretName, fileTypeFor } from '../../../../../packages/core/src/kind/registry.ts';
import { parseMarkdown } from '../../../../../packages/core/src/parse/parse.ts';
import { headingsOf } from '../../../../../packages/core/src/outline/outline.ts';
const enc = (s) => new TextEncoder().encode(s);
console.log('--IDX-01');
for (const w of ['pdf','pdfs','csv','csvs','zip','zips','json','jsons','yaml','yamls','docx','docxs','markdown','markdowns','md','mds','audio','audios','mail','mails','image','images','font','fonts','sqlite','sqlites','notebook','notebooks','archive','archives'])
  console.log(w.padEnd(12), kindQuery('ragged '+w) ? 'KIND' : 'not-a-kind');
console.log('--IDX-04/05');
for (const [n,s] of Object.entries({setext:'Release notes\n=====\n\nBugs\n----\n\ntext\n', quote:'> # Quoted\n\n- ## In a list\n', fenceinlist:'- ```\n  # in fence in list\n  ```\n# real\n', fencebullet2:'1. ```sh\n   # c\n   ```\n\n## after\n'})) {
  const idx = headingsFromMarkdown(enc(s)).map(h=>h.level+':'+h.text);
  let parsed='?'; try { parsed = headingsOf(parseMarkdown(enc(s))).map(h=>h.level+':'+(h.text??JSON.stringify(h))).join(','); } catch(e){ parsed='err '+e.message }
  console.log(n.padEnd(12),'index',JSON.stringify(idx),'parse',parsed);
}
console.log('--IDX-06');
const r = parseIgnore('Notes.md\nSecretDir/\n');
for (const [p,d] of [['Notes.md',false],['notes.md',false],['secretdir/x.md',false],['SecretDir/x.md',false],['SecretDir',true],['secretdir',true]]) console.log(p.padEnd(18), isIgnored(p,d,r));
console.log('--IDX-03');
for (const p of ['/p/.docker/config.json','/p/.yarnrc.yml','/p/.htpasswd','/p/.s3cfg','/p/.boto','/p/.my.cnf','/p/.dockercfg','/p/a.asc','/p/.vault_pass','/p/.npmrc','/p/.env']) console.log(p.padEnd(26),'secret',isSecretName(p),'searchable',fileTypeFor(p).searchable);
