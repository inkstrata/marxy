import { test } from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';
import { collectFiles } from '../../../../../packages/core/src/index-model/walk.ts';

const cases: { name: string; files: Record<string,string> }[] = [
  { name: 'ignorecase-file-and-dir', files: { '.gitignore': 'Notes.md\nSecretDir/\n', 'notes.md': '', 'secretdir/x.md': '', 'ok.md': '' } },
];
test('git diff', () => {
  for (const c of cases) {
    const d = fs.mkdtempSync(path.join(os.tmpdir(), 'idx-'));
    for (const [f, t] of Object.entries(c.files)) {
      if (t === undefined) continue;
      try { const p = path.join(d, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, t); } catch {}
    }
    execFileSync('git', ['init', '-q'], { cwd: d });
    // .ignore is not git's: emulate by copying into info? skip git for those
    const out = execFileSync('git', ['ls-files', '-o', '--exclude-standard', '-z'], { cwd: d }).toString().split('\0').filter(Boolean).filter((f) => !/(^|\/)\.(git)?ignore$/.test(f)).sort();
    const reader = {
      readDir: (dir: string) => fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.name !== '.git').map((e) => { const p = path.join(dir, e.name).replace(/\\/g, '/'); const s = fs.statSync(p); return { name: e.name, path: p, isDir: e.isDirectory(), mtimeMs: s.mtimeMs, size: s.size }; }),
      readText: (p: string) => { try { return fs.readFileSync(p, 'utf8'); } catch { return undefined; } },
    };
    const root = d.replace(/\\/g, '/');
    const mine = collectFiles(root, reader).map((c2) => c2.relativePath).sort();
    const same = JSON.stringify(out) === JSON.stringify(mine);
    console.log(same ? 'SAME ' : 'DIFF ', c.name, same ? '' : `\n   git:  ${JSON.stringify(out)}\n   mine: ${JSON.stringify(mine)}`);
  }
});
