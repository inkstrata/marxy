// Every writer of a whole store folds the Source text typed in every pane first (`foldWholeStore`,
// apps/desktop/src/commands/edits.ts), so no caller decides which pane to fold. A call to `.undo()`, `.redo()` or
// `.apply({` (whatever the receiver is called, on one line or split over two) in the app says where the fold happens with a `// folded: <where>` comment on its line or within the
// three lines above; one without fails. The store itself and tests are not held to it.
// Readers too: a `snapshot()` taken for more than a fact about the document (its path, version, dirt, disk copy) can be
// read before typed Source is folded in, so `asTyped(store)` (commands/edits.ts) is how the reader's document is read.
// The other such reads are counted per file in allowlists/whole-store-readers.json; a file over its count fails.
// usage: node scripts/check-whole-store.mjs
import { readFileSync } from 'node:fs';
import { ROOT, fail, rel, walk } from './lib/repo.mjs';
import { join } from 'node:path';

const SRC = 'apps/desktop/src';
const OWNER = `${SRC}/commands/edits.ts`;
// By the method, not the receiver's name: `s.undo()`, `target.apply({` and `base.document.redo()` count, and so does a call
// split over lines (`.apply(` then `{` on the next). `.undo()` and `.redo()` take no argument; the store's `.apply` takes an object.
const CALL = /\.\s*(?:undo|redo)\s*\(\s*\)|\.\s*apply\s*\(\s*\{/g;

// `snapshot()` not followed by a fact: the whole snapshot, its bytes or its parse.
const READ = /\bsnapshot(?:\?\.)?\(\s*\)(?!\s*\??\.\s*(?:path|version|dirty|disk|previousDisk|canUndo|canRedo|historyTrimmed|scale)\b)/g;

/** `text` with comments blanked to spaces, so a call named in one is not a call and every offset still lands on its line. */
const uncommented = (text) =>
  text.replace(/\/\*[\s\S]*?\*\/|(^|[^:\\])\/\/.*$/gm, (m, lead) => (lead ?? '') + m.slice((lead ?? '').length).replace(/[^\n]/g, ' '));

/** How many times `text` reads a store's whole snapshot, its bytes or its parse. */
export function readsOf(text) {
  return [...uncommented(text).matchAll(READ)].length;
}

/** The files of `counts` (path to reads found) that read more often than `allowed` records. */
export function overCounted(counts, allowed) {
  return Object.entries(counts)
    .filter(([path, n]) => n > (allowed[path] ?? 0))
    .map(([path, n]) => `${path}: ${n} reads of a snapshot, ${allowed[path] ?? 0} recorded`);
}

/** The 1-based lines of `text` that call a store's apply, undo or redo with no `folded:` note at or just above them. */
export function unguarded(text) {
  const lines = text.split('\n');
  const code = uncommented(text);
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
  const reads = {};
  for (const f of files) {
    const path = rel(f);
    if (path === `${SRC}/document/store.ts`) continue;
    const text = readFileSync(f, 'utf8');
    for (const n of unguarded(text)) bad.push(`${path}:${n}: a store write with no "// folded: <where>" (call foldWholeStore first)`);
    // `asTyped`'s own read lives beside the writers' fold.
    if (path !== OWNER) reads[path] = readsOf(text);
  }
  const { counts } = JSON.parse(readFileSync(join(ROOT, 'scripts/allowlists/whole-store-readers.json'), 'utf8'));
  for (const line of overCounted(reads, counts)) bad.push(`${line}: read the document as the reader has it, \`await asTyped(store)\` (${OWNER})`);
  if (fail(bad)) process.exit(1);
  console.log('check-whole-store: every store write says where Source is folded, and no file reads a snapshot more often than recorded');
}
