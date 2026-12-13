// Every writer of a whole store folds the Source text typed in every pane first (`foldWholeStore`,
// apps/desktop/src/commands/edits.ts), so no caller decides which pane to fold. A `store.apply(`, `store.undo(` or
// `store.redo(` in the app says where the fold happens with a `// folded: <where>` comment on its line or within the
// three lines above; one without fails. The store itself and tests are not held to it.
// usage: node scripts/check-whole-store.mjs
import { readFileSync } from 'node:fs';
import { ROOT, fail, rel, walk } from './lib/repo.mjs';
import { join } from 'node:path';

const SRC = 'apps/desktop/src';
const CALL = /\b(?:store|doc\.store|open|opened)\.(?:apply|undo|redo)\(/;

/** The 1-based lines of `text` that call a store's apply, undo or redo with no `folded:` note at or just above them. */
export function unguarded(text) {
  const lines = text.split('\n');
  const out = [];
  lines.forEach((line, i) => {
    const code = line.replace(/\/\/.*$/, '');
    if (!CALL.test(code)) return;
    const near = lines.slice(Math.max(0, i - 3), i + 1).join('\n');
    if (!/\/\/\s*folded:/.test(near)) out.push(i + 1);
  });
  return out;
}

if (import.meta.main) {
  const files = walk(join(ROOT, SRC), (p) => /\.ts$/.test(p) && !/\.test\.ts$/.test(p));
  const bad = [];
  for (const f of files) {
    const path = rel(f);
    if (path === `${SRC}/document/store.ts`) continue;
    for (const n of unguarded(readFileSync(f, 'utf8'))) bad.push(`${path}:${n}: a store write with no "// folded: <where>" (call foldWholeStore first)`);
  }
  if (fail(bad)) process.exit(1);
  console.log('check-whole-store: every store.apply, undo and redo says where Source is folded');
}
