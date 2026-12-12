import { readingOf } from '../../../../../packages/core/src/reading/index.ts';
import { parseJsonc } from '../../../../../packages/core/src/reading/tree-jsonc.ts';
const run = (name, path, text, kind=null) => {
  const bytes = new TextEncoder().encode(text);
  let r; try { r = readingOf(path, bytes, kind); } catch (e) { console.log(name, 'THROW', e.message); return; }
  if (!r) { console.log(name, 'null'); return; }
  const spans = [...r.html.matchAll(/data-marxy-s="(\d+)" data-marxy-e="(\d+)"/g)].map(m => new TextDecoder().decode(bytes.subarray(Number(m[1]), Number(m[2]))));
  console.log(name, r.id, r.format, JSON.stringify(spans.slice(0, 8)), r.failed ? JSON.stringify(r.failed) : '');
};
run('emoji comment', '/r/tsconfig.json', '{\n  // 😀 note ✓\n  "a": "😀", /* 😀 */ "b": [1, 2,],\n}\n');
run('lone CR comment', '/r/x.jsonc', '{\r // c\r "a": 1\r}\r');
run('json5 emoji', '/r/x.json5', "{ // 😀\n  a: '😀', b: 0xFF,\n}\n");
run('utf16 jsonc', '/r/tsconfig.json', '{ // c\n "a": 1 }');
run('comment-only', '/r/tsconfig.json', '// nothing\n');
run('jsonc dup comma', '/r/tsconfig.json', '{ "a": 1,, }');
run('json with trailing text', '/r/x.json', '{"a":1} // end');
run('json array top', '/r/x.json', '[1, 2, /* c */ 3]');
run('json5 nested', '/r/x.json5', '{a:{b:[1,2,{c:3}]}, "d e": \'x\'}');
run('json with U+2028 str', '/r/x.json', '{"a":"x\u2028y"}');
run('json5 plus', '/r/x.json5', '{a:+1, b:-Infinity, c:.5e3, d:0X1f, e:1e+3}');
run('json5 trailing comment', '/r/x.json5', '{a:1} /* end */');
run('json5 id escape key', '/r/x.json5', '{ \\u0061b: 1 }');
run('json single quote in json', '/r/x.json', "{'a':1}");
