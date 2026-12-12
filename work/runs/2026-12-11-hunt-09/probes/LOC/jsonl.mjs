import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
const enc = (s) => new TextEncoder().encode(s);
for (const eol of ['\n','\r\n','\r']) {
  const r = readingOf('a.jsonl', enc(`{"a":1}${eol}{"a":2}${eol}{"a":3}${eol}`));
  console.log(JSON.stringify(eol), r ? r.id + ' | ' + (r.name ?? '') + ' | ' + (r.format ?? '') : 'null');
}
