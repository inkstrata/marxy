// How tightly the app is tied together, as four counts that may shrink and never grow. The rules they hold are in
// docs/principles.md ("Dependencies point one way", "Functions short enough to read"). Prose alone did not hold them: in
// the first four weeks the pairs of folders that import each other went from 43 to 56 and the deep imports of core from
// 459 to 557, while the counts a check like this one guards (`check-scale`, `check-listeners`) went down.
//
//   reach   calls to the global `appHandle()`, per folder. Files directly in `src` and `commands/` are where the app is put
//           together and are not counted: everything else is passed what it needs.
//   deep    imports of `@marxy/core/src/...`, per folder: a name worth using is exported from `@marxy/core`.
//   knots   pairs of folders that import each other when the app runs. A type-only import is not a tie: taking an
//           interface is how a knot is undone.
//   giants  files of 1,500 lines or more, each held to its size rounded up to the next hundred.
//
// usage: node scripts/check-coupling.mjs [--write [--allow-raise]]
import { readFileSync, writeFileSync } from 'node:fs';
import { join, posix } from 'node:path';
import { ROOT, fail, fix, rel, walk } from './lib/repo.mjs';
import { importSpecs, stripCommentsAst, valueImportSpecs } from './lib/imports.mjs';

const SRC = 'apps/desktop/src';
const BASELINE = join(ROOT, 'scripts/allowlists/coupling.json');
const GIANT = 1500;
const ASSEMBLY = new Set(['.', 'commands']);

/** The folder a path counts under: its first folder below `src`, or `.` for a file directly in it. */
export function folderOf(path) {
  const below = path.slice(SRC.length + 1).split('/');
  return below.length > 1 ? below[0] : '.';
}

/** The calls to `appHandle()` in a file's code. Parsed only when the name is there: a comment may hold it, and `'image/*'` opens none. */
const callsIn = (text, path) => (text.includes('appHandle') ? stripCommentsAst(text, path).match(/\bappHandle\s*(?:\?\.\s*)?\(/g)?.length ?? 0 : 0);

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** The four counts of a set of files, each `{ path, text }` with a path under `apps/desktop/src`. */
export function measure(files) {
  const reach = {}, deep = {}, giants = {}, edges = new Set();
  for (const { path, text } of files) {
    const from = folderOf(path);
    const calls = ASSEMBLY.has(from) ? 0 : callsIn(text, path);
    if (calls) reach[from] = (reach[from] ?? 0) + calls;
    const inner = importSpecs(text, path).filter((s) => s.startsWith('@marxy/core/src/')).length;
    if (inner) deep[from] = (deep[from] ?? 0) + inner;
    for (const s of valueImportSpecs(text, path)) {
      if (!s.startsWith('.')) continue;
      const to = folderOf(posix.normalize(posix.join(posix.dirname(path), s)));
      if (from !== '.' && to !== '.' && to !== from) edges.add(`${from} ${to}`);
    }
    const lines = text.split('\n').length - 1;
    if (lines >= GIANT) giants[path.slice(SRC.length + 1)] = Math.ceil(lines / 100) * 100;
  }
  const knots = [...edges].filter((e) => { const [a, b] = e.split(' '); return a < b && edges.has(`${b} ${a}`); }).sort();
  return { reach: sorted(reach), deep: sorted(deep), knots, giants: sorted(giants) };
}

const over = (now, recorded) => Object.entries(now).filter(([k, n]) => n > (recorded[k] ?? 0)).map(([k, n]) => `${k} ${n} (recorded ${recorded[k] ?? 0})`);

/** What grew past the record, one list per rule. */
export function grown(now, recorded) {
  return {
    reach: over(now.reach, recorded.reach),
    deep: over(now.deep, recorded.deep),
    knots: now.knots.filter((k) => !recorded.knots.includes(k)).map((k) => k.replace(' ', ' and ')),
    giants: over(now.giants, recorded.giants),
  };
}

const RULES = {
  reach: ['calls to the global appHandle() outside commands/ grew in', 'pass the module what it needs as an argument: an interface holding only the calls it makes'],
  deep: ['imports of @marxy/core/src/ grew in', 'import the name from @marxy/core, and export it from packages/core/src/index.ts if it is missing'],
  knots: ['folders that did not import each other now do:', 'have the lower folder take an interface (a type-only import is not a tie), or move the shared code to the folder that owns it'],
  giants: ['a file already over 1,500 lines passed its recorded size:', 'put the new behaviour in a module of its own and call it from here'],
};

const total = (o) => Object.values(o).reduce((a, b) => a + b, 0);
const words = (m) => `${total(m.reach)} appHandle() calls, ${total(m.deep)} deep imports of core, ${m.knots.length} pairs of folders that import each other, ${Object.keys(m.giants).length} files over ${GIANT.toLocaleString('en')} lines`;

if (import.meta.main) {
  const files = walk(join(ROOT, SRC), (p) => /\.tsx?$/.test(p) && !/\.test\.|\.d\.ts$/.test(p)).map((p) => ({ path: rel(p), text: readFileSync(p, 'utf8') }));
  const now = measure(files);
  const recorded = { reach: {}, deep: {}, knots: [], giants: {}, ...JSON.parse(readFileSync(BASELINE, 'utf8')) };
  const more = Object.entries(grown(now, recorded)).filter(([, list]) => list.length);
  if (process.argv.includes('--write') && (!more.length || process.argv.includes('--allow-raise'))) {
    const about = 'How tied together apps/desktop/src is, per folder and file: may shrink, never grow (scripts/check-coupling.mjs).';
    writeFileSync(BASELINE, `${JSON.stringify({ about, ...now }, null, 2)}\n`);
    console.log(`check-coupling: recorded ${words(now)}`);
    process.exit(0);
  }
  if (fail(more.map(([rule, list]) => `check-coupling: ${RULES[rule][0]} ${list.join(', ')}${fix(RULES[rule][1])}`))) process.exit(1);
  const lower = JSON.stringify(now) !== JSON.stringify({ reach: recorded.reach, deep: recorded.deep, knots: recorded.knots, giants: recorded.giants });
  console.log(`check-coupling: ${words(now)}${lower ? ' (lower than recorded: node scripts/check-coupling.mjs --write)' : ''}`);
}
