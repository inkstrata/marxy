import { textThroughLine } from '../../../../../apps/desktop/src/left/peek-read.ts';
const s = 'line one\nline two\nline three\nline four\n';
const b = Buffer.alloc(2 + s.length * 2); b[0] = 0xff; b[1] = 0xfe;
for (let i = 0; i < s.length; i++) { b[2 + i * 2] = s.charCodeAt(i); b[3 + i * 2] = 0; }
const shell = { readHead: async () => new Uint8Array(b), readRange: async () => new Uint8Array(0) };
const t = await textThroughLine(shell, '/x.md', 3);
console.log(JSON.stringify(t));
console.log(JSON.stringify(t.split(/\r\n|\n|\r/)));
