// One owner for "this path's text as the reader sees it" and "this file's bytes as they are on disk": a file that is not UTF-8
// is decoded by `apps/desktop/src/document/encoding.ts` (textOfPath, textOfClosedBytes, bytesOnDisk), never by a
// `new TextDecoder` in the code that wants its text. The files that still decode are listed with their counts in
// `allowlists/text-decoders.json`; a count only goes down, and a file converted to the owners leaves the list.
import { readFileSync, existsSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { ROOT, walk, fail, fix, stripComments } from './lib/repo.mjs';

export const OWNERS = ['apps/desktop/src/document/encoding.ts'];
export const SCANNED = ['apps/desktop/src', 'packages/core/src'];
const SOURCE = /\.[mc]?tsx?$/;
const TEST = /\.(test|spec)\.[mc]?[jt]sx?$/;

/** How many references to `TextDecoder` a source text holds, comments aside: `new TextDecoder(`, `new TextDecoder;`, `new globalThis.TextDecoder()`, `const D = TextDecoder` each count. */
export function decoderCount(text) {
  return (stripComments(text).match(/\bTextDecoder\b/g) ?? []).length;
}

/** The problems of `counts` (file → decoders now) against `allowed` (file → decoders the list permits). */
export function problemsOf(counts, allowed) {
  const out = [];
  for (const [file, n] of Object.entries(counts)) {
    if (OWNERS.includes(file) || n === 0) continue;
    const may = allowed[file] ?? 0;
    if (n > may) out.push(`${file}: ${n} \`TextDecoder\` (the list allows ${may}); a file's text is read through document/encoding.ts${fix('use textOfPath / textOfClosedBytes for a file, pageText for the store\'s text; only a count that goes down is written to scripts/allowlists/text-decoders.json')}`);
  }
  for (const [file, may] of Object.entries(allowed)) {
    if ((counts[file] ?? 0) < may) out.push(`${file}: now ${counts[file] ?? 0} decoders, the list says ${may}${fix('lower it in scripts/allowlists/text-decoders.json (or remove the file)')}`);
  }
  return out;
}

export function check(root = ROOT) {
  const allowed = JSON.parse(readFileSync(join(root, 'scripts/allowlists/text-decoders.json'), 'utf8')).counts;
  const counts = {};
  for (const sub of SCANNED) {
    const dir = join(root, sub);
    if (!existsSync(dir)) continue;
    for (const file of walk(dir, f => SOURCE.test(f) && !TEST.test(f))) {
      counts[relative(root, file).split('\\').join('/')] = decoderCount(readFileSync(file, 'utf8'));
    }
  }
  return problemsOf(counts, allowed);
}

const invoked = process.argv[1] && fileURLToPath(import.meta.url) === fileURLToPath(pathToFileURL(resolve(process.argv[1])));
if (invoked) {
  const problems = check();
  if (fail(problems)) process.exit(1);
  console.log('text-owner ok');
}
