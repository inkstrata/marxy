import { txItem } from '../../../../../apps/desktop/src/left/transforms-model.ts';
const cases = {
  'tick-all': '- [ ] a\n- [ ] b\n', 'untick-all': '- [x] a\n', 'renumber-list': '3. a\n3. b\n', 'table-align': '| a | b |\n|-|-|\n| longer | x |\n',
  'promote': '## H\n', 'demote': '# H\n', 'unwrap': 'a\nb\n', 'wrap-80': 'a\nb\n', 'json-format': '{"a":1}', 'json-sort-keys': '{"b":1,"a":2}', 'json-minify': '{ "a": 1 }\n', 'trim-trailing': 'a  \n','final-newline':'a','eol-lf':'a\r\nb\r\n', 'dedupe-lines':'a\na\n', 'sort-lines':'b\na\n',
};
for (const [id, s] of Object.entries(cases)) for (const eol of ['\n','\r\n','\r']) {
  const plain = s.replace(/\n/g, eol), bom = '﻿' + plain;
  const a = txItem(id).fx(plain, null, null).text, b = txItem(id).fx(bom, null, null).text;
  if ('﻿' + a !== b) console.log(id, JSON.stringify(eol), 'plain->', JSON.stringify(a), 'bom->', JSON.stringify(b));
}
console.log('done');
