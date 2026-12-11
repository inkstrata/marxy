import { decodeBytes } from '../../../../../packages/core/src/encoding/decode.ts';
import { fileOffsetOf } from '../../../../../packages/core/src/encoding/byte-map.ts';
import { createBuffer, splice } from '../../../../../packages/core/src/buffer/buffer.ts';
// Three lines of three hiragana in Shift_JIS (2 bytes each in the file, 3 in the page's UTF-8) and a newline.
const line = [0x82,0xa0,0x82,0xa2,0x82,0xa4,0x0a];
const raw = new Uint8Array([...line,...line,...line]);
const d = decodeBytes(raw, 'shift_jis');
console.log('found', d.found.label, d.map.kind, 'fileBytes', d.found.fileBytes);
let buf = createBuffer('/t.txt', d.text);
const at = (text, b) => fileOffsetOf(d.found, d.map, text, b);
console.log('start of line 3: page 20 -> file', at(buf.bytes, 20), '(expect 14)');
// The reader types "abcdefgh" and Enter above everything: 9 ASCII bytes, 9 file bytes.
buf = splice(buf, { file: '/t.txt', start: 0, end: 0 }, 'abcdefgh\n');
console.log('after typing, start of line 4: page 29 -> file', at(buf.bytes, 29), '(expect 23)');
console.log('after typing, end of file: page', buf.bytes.length, '-> file', at(buf.bytes, buf.bytes.length), '(expect 30)');
