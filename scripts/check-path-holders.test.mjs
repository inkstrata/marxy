// check-path-holders names what is kept by path and does not follow a renamed file.
import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { holdersIn, keptByPath, problemsOf, stateFilesIn } from './check-path-holders.mjs';

const app = (file) => `apps/desktop/src/${file}`;

test('a module map or set filled under a path is found; one filled under something else, or in a function, is not', () => {
  assert.deepEqual(keptByPath("const chosen = new Set<string>();\nfunction f(path: string) { chosen.add(path); }"), ['chosen']);
  assert.deepEqual(keptByPath('const held = new Map<string, Held>();\nheld.set(key(path), h);'), ['held']);
  assert.deepEqual(keptByPath('export const m: Map<string, X> = new Map();\nm.set(filePath, x);'), ['m']);
  assert.deepEqual(keptByPath('const byId = new Map<string, X>();\nbyId.set(id, path);'), []);
  assert.deepEqual(keptByPath('function f() {\n  const m = new Map<string, X>();\n  m.set(path, x);\n}'), []);
  assert.deepEqual(keptByPath('const m = new Map<string, X>();\n// m.set(path, x)'), []);
});

test('a state file named in code is found, one in a comment or an import is not', () => {
  assert.deepEqual(stateFilesIn("const F = 'marks.json';\nconst g = `${data}/kinds.json`;\nconst v = `${data}/index-${key}.json`;"), ['marks.json', 'kinds.json', 'index-*.json']);
  assert.deepEqual(stateFilesIn("// `marks.json`\nimport ids from './ids.json';"), []);
});

test('a numbered file with no ending is found, a number padded for show is not', () => {
  assert.deepEqual(stateFilesIn("const name = (n: number) => `draft-${String(n).padStart(2, '0')}`;"), ['draft-*']);
  assert.deepEqual(stateFilesIn("const at = `${String(h).padStart(2, '0')}:${m}`;\nconst id = `row-${i}`;"), []);
});

test('something new kept by path fails until a registered holder carries it or the list says why it stays', () => {
  const sources = { [app('marks/store.ts')]: "const F = 'marks.json';\nconst marks = new Map<string, M>();\nmarks.set(path, m);" };
  const none = problemsOf(sources, { carried: {}, stays: {} });
  assert.equal(none.length, 2);
  assert.match(none.join('\n'), /marks\.json is kept by path/);
  assert.match(none.join('\n'), /marks\/store\.ts#marks is kept by path/);
  const list = { carried: { 'marks.json': 'marks' }, stays: { 'marks/store.ts#marks': 'read again' } };
  assert.match(problemsOf(sources, list).join('\n'), /carried by 'marks', which nothing registers/);
  const wired = { ...sources, [app('frame/x.ts')]: "own(panes.moved.register('marks', move));" };
  assert.deepEqual(holdersIn(wired[app('frame/x.ts')]), ['marks']);
  assert.deepEqual(problemsOf(wired, list), []);
  assert.match(problemsOf({ [app('frame/x.ts')]: wired[app('frame/x.ts')] }, list).join('\n'), /marks\.json is no longer kept/);
});
