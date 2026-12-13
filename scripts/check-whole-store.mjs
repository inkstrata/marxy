// Every writer of a whole store folds the Source text typed in every pane first (`foldWholeStore`,
// apps/desktop/src/commands/edits.ts), so no caller decides which pane to fold. A call to `.undo()`, `.redo()` or
// `.apply({` (whatever the receiver is called, on one line or split over two) in the app says where the fold happens with a `// folded: <where>` comment on its line or within the
// three lines above; one without fails. The store itself and tests are not held to it.
// usage: node scripts/check-whole-store.mjs
import { readFileSync } from 'node:fs';
import { ROOT, fail, rel, walk } from './lib/repo.mjs';
import { join } from 'node:path';

const SRC = 'apps/desktop/src';
// By the method, not the receiver's name: `s.undo()`, `target.apply({` and `base.document.redo()` count, and so does a call
// split over lines (`.apply(` then `{` on the next). `.undo()` and `.redo()` take no argument; the store's `.apply` takes an object.
const CALL = /\.\s*(?:undo|redo)\s*\(\s*\)|\.\s*apply\s*\(\s*\{/g;

/** The 1-based lines of `text` that call a store's apply, undo or redo with no `folded:` note at or just above them. */
export function unguarded(text) {
  const lines = text.split('\n');
  // Comments blanked to spaces, so a call named in one is not a call and every offset still lands on its line.
  const code = text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/.*$/gm, (m, lead) => (lead ?? '') + m.slice((lead ?? '').length).replace(/[^\n]/g, ' '));
  const out = [];
  for (const m of code.matchAll(CALL)) {
    const at = code.slice(0, m.index).split('\n').length;
    const near = lines.slice(Math.max(0, at - 4), at).join('\n');
    if (!/\/\/\s*folded:/.test(near)) out.push(at);
  }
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
