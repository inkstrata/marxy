import { changesOf } from 'file:///D:/Dev/marxy-wt/hunt-09/apps/desktop/src/changes/patch.ts';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
const dir = mkdtempSync(join(tmpdir(), 'cmp-'));
const alpha = ['a', 'b', 'a b', '\n', '\r\n', '\r', ' ', '﻿', 'é', '\n', 'x\n'];
let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const gen = () => { let s = ''; const n = Math.floor(rnd() * 9); for (let i = 0; i < n; i++) s += alpha[Math.floor(rnd() * alpha.length)]; return s; };
const enc = new TextEncoder();
let bad = 0, n = 0;
for (let t = 0; t < 3000 && bad < 6; t++) {
  const a = gen(), b = gen(); const A = enc.encode(a), B = enc.encode(b);
  const c = changesOf('f.txt', A, B);
  n++;
  if (!c) continue;
  writeFileSync(join(dir, 'f.txt'), A);
  if (c.patch === '') { if (a !== b) { bad++; console.log('EMPTY for differing', JSON.stringify(a), JSON.stringify(b)); } continue; }
  writeFileSync(join(dir, 'p.patch'), enc.encode(c.patch));
  try { execFileSync('git', ['-c','core.autocrlf=false','apply','-p0', '--unidiff-zero', 'p.patch'], { cwd: dir, stdio: 'pipe' }); }
  catch (e) { bad++; console.log('APPLY FAIL', JSON.stringify(a), JSON.stringify(b), '\n' + c.patch, String(e.stderr)); continue; }
  const got = readFileSync(join(dir, 'f.txt'));
  if (Buffer.compare(got, Buffer.from(B)) !== 0) { bad++; console.log('WRONG BYTES', JSON.stringify(a), JSON.stringify(b), JSON.stringify(got.toString())); }
}
console.log('done', n, 'bad', bad);
