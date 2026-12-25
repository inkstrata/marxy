// What Marxy keeps under a file's path follows the file when it is renamed (apps/desktop/src/files/moved.ts), or
// `allowlists/path-holders.json` says why it need not. Two shapes of "keeps by path" are found: a state file named in the
// code (`'notes.json'`, or a numbered one with no ending, `draft-01`), and a map or set of a module's own that is filled under a path. Each has a line in the list: the
// name of the registered holder that carries it, or a reason. A new one without a line fails, and so does a line whose
// holder is no longer registered or whose module no longer keeps anything.
// Not seen: a map inside a function or a class, one filled under a key made elsewhere, a record in place of a map, and a new
// field in a state file already listed. The unit test of readings.json's keeper (render/readings-file.test.ts) holds its fields.
// usage: node scripts/check-path-holders.mjs
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fail, fix, rel, stripComments, walk } from './lib/repo.mjs';

const LIST = 'scripts/allowlists/path-holders.json';
const APP = 'apps/desktop/src/';
/** The shells keep files, not facts about them, and the harness is a test's. */
const SKIPPED = [`${APP}shell/`, `${APP}harness/`];

/** The state files a source names: `kinds.json`, `versions-*.json` for a name made with a value in it, `draft-*` for a numbered one. */
export function stateFilesIn(text) {
  const code = stripComments(text);
  const numbered = [...code.matchAll(/`([a-z][\w-]*-)\$\{[^}`]*\.padStart\([^}`]*\}`/g)].map((m) => `${m[1]}*`);
  const names = [...code.replace(/^import .*$/gm, '').matchAll(/(?<=['"`/])([a-z][\w-]*(?:\$\{[^}]*\})?)\.json(?=['"`])/g)].map((m) => `${m[1].replace(/\$\{[^}]*\}/, '*')}.json`);
  return [...new Set([...names, ...numbered])];
}

/** The module's own maps and sets filled under a path, by name. */
export function keptByPath(text) {
  const code = stripComments(text);
  const out = [];
  for (const [, name] of code.matchAll(/^(?:export )?(?:const|let) (\w+)(?::[^=\n]+)? = new (?:Map|Set)\b/gm)) {
    const filled = [...code.matchAll(new RegExp(`(?<![\\w.])${name}\\.(?:set|add)\\(([^,\\n]*)`, 'g'))];
    if (filled.some(([, key]) => /path|file/i.test(key))) out.push(name);
  }
  return out;
}

/** The names holders are registered under. */
export const holdersIn = (text) => [...stripComments(text).matchAll(/\bmoved\.register\(\s*'([^']+)'/g)].map((m) => m[1]);

/** What is wrong with `list` for `sources` (repository path → text). */
export function problemsOf(sources, list) {
  const found = new Map();
  const registered = new Set();
  for (const [path, text] of Object.entries(sources)) {
    for (const file of stateFilesIn(text)) found.set(file, path);
    if (!path.startsWith(APP)) continue;
    for (const name of keptByPath(text)) found.set(`${path.slice(APP.length)}#${name}`, path);
    for (const name of holdersIn(text)) registered.add(name);
  }
  const out = [];
  for (const [what, path] of found) {
    if (Object.hasOwn(list.carried, what) || Object.hasOwn(list.stays, what)) continue;
    out.push(`${path}: ${what} is kept by path, and nothing says it follows a renamed file${fix(`register a holder (moved.register, files/moved.ts) and name it under "carried" in ${LIST}, or say under "stays" why it need not follow`)}`);
  }
  for (const [what, holder] of Object.entries(list.carried)) {
    if (!registered.has(holder)) out.push(`${LIST}: ${what} is carried by '${holder}', which nothing registers${fix('register it again, or name the holder that carries it now')}`);
  }
  for (const what of [...Object.keys(list.carried), ...Object.keys(list.stays)]) {
    if (!found.has(what)) out.push(`${LIST}: ${what} is no longer kept${fix('take its line out')}`);
  }
  return out;
}

if (import.meta.main) {
  const files = ['apps/desktop/src', 'packages/core/src']
    .flatMap((dir) => walk(join(ROOT, dir), (p) => /\.ts$/.test(p) && !/\.test\.ts$/.test(p)))
    .map(rel)
    .filter((p) => !SKIPPED.some((s) => p.startsWith(s)));
  const sources = Object.fromEntries(files.map((p) => [p, readFileSync(join(ROOT, p), 'utf8')]));
  if (fail(problemsOf(sources, JSON.parse(readFileSync(join(ROOT, LIST), 'utf8'))))) process.exit(1);
  console.log('check-path-holders: everything kept by path follows a renamed file, or says why not');
}
