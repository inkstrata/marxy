// What a shell can do is read from its record (`shell.can`, `ShellCan` in packages/shell-api), never found out by looking
// whether one of its calls is there. A look cannot say why a call is missing, a shell cannot take a call away while the app
// runs, and a feature that forgets to look fails at the press. This counts what still goes the old way:
//
//   looks     per folder, a member of the shell in a condition, or called or read only if it is there (`shell.openInSystem?.(path, how)`).
//             A shell is known by what the app calls one, or by being given another name (`const s = handle.shell`).
//   optional  members the app's own shell type (`AppShell`) declares optional.
//
// Both may shrink and never grow. The members are read from `Shell` and `AppShell`, so a new call is held from its first day.
//
// usage: node scripts/check-shell-can.mjs [--list] [--write [--allow-raise]]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { ROOT, fail, fix, rel, walk } from './lib/repo.mjs';
import { folderOf } from './check-coupling.mjs';

const SRC = 'apps/desktop/src';
const API = 'packages/shell-api/src/index.ts';
const APP_TYPES = `${SRC}/app-types.ts`;
const BASELINE = join(ROOT, 'scripts/allowlists/shell-can.json');

const parse = (text, name) => ts.createSourceFile(name, text, ts.ScriptTarget.Latest, true);

/** The members `Shell` or `AppShell` declares in `text`, each with whether it is optional. */
export function membersIn(text, type) {
  const found = new Map();
  const visit = (node, inside) => {
    const here = inside || ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name.text === type);
    if (here && (ts.isMethodSignature(node) || ts.isPropertySignature(node)) && ts.isIdentifier(node.name)) {
      found.set(node.name.text, node.questionToken !== undefined);
      return;
    }
    ts.forEachChild(node, (child) => visit(child, here));
  };
  visit(parse(text, 'types.ts'), false);
  return found;
}

const K = ts.SyntaxKind;
const EQUALITY = new Set([K.EqualsEqualsToken, K.EqualsEqualsEqualsToken, K.ExclamationEqualsToken, K.ExclamationEqualsEqualsToken]);
const SHORT = new Set([K.AmpersandAmpersandToken, K.BarBarToken, K.QuestionQuestionToken]);
const absent = (n) => n.kind === K.NullKeyword || (ts.isIdentifier(n) && n.text === 'undefined') || (ts.isStringLiteral(n) && (n.text === 'function' || n.text === 'undefined'));

/** Whether `node` stands where only its being there matters: a condition, or a call or a read that happens only if it is. */
function asked(node) {
  let at = node;
  // `ready && shell.watch` is asked wherever the whole of it is.
  const last = (n) => ts.isBinaryExpression(n.parent) && SHORT.has(n.parent.operatorToken.kind) && n.parent.right === n;
  while (ts.isParenthesizedExpression(at.parent) || ts.isTypeOfExpression(at.parent) || last(at)) at = at.parent;
  const up = at.parent;
  if (ts.isNonNullExpression(up)) return true;
  if ((ts.isCallExpression(up) || ts.isPropertyAccessExpression(up)) && up.expression === at) return up.questionDotToken !== undefined;
  if (ts.isPrefixUnaryExpression(up)) return up.operator === K.ExclamationToken;
  if (ts.isIfStatement(up) || ts.isWhileStatement(up)) return up.expression === at;
  if (ts.isConditionalExpression(up)) return up.condition === at;
  if (!ts.isBinaryExpression(up)) return false;
  const op = up.operatorToken.kind;
  if (EQUALITY.has(op)) return absent(up.left === at ? up.right : up.left);
  return SHORT.has(op) && up.left === at;
}

/** The places in `text` that look whether one of `members` is there, in order: `{ member, line }`. */
export function looksIn(text, name, members) {
  const file = parse(text, name);
  const taken = new Set(); // names a file takes out of a shell: `const { configPaths } = shell`
  const shells = new Set(); // other names it gives one: `const s = handle.shell`
  const ofShell = (node) => node !== undefined && (NAMED_SHELL.test(node.getText()) || (ts.isIdentifier(node) && shells.has(node.text)));
  const out = [];
  const note = (member, node) => out.push({ member, line: file.getLineAndCharacterOfPosition(node.getStart()).line + 1 });
  const visit = (node) => {
    if (ts.isBindingElement(node) && ts.isObjectBindingPattern(node.parent)) {
      const from = node.propertyName ?? node.name;
      if (ts.isIdentifier(from) && ts.isIdentifier(node.name) && members.has(from.text) && ofShell(node.parent.parent.initializer)) taken.add(node.name.text);
    }
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && /shell[!?]?$/i.test(node.initializer.getText())) shells.add(node.name.text);
    if (ts.isBinaryExpression(node) && node.operatorToken.kind === K.InKeyword && ts.isStringLiteral(node.left) && members.has(node.left.text) && ofShell(node.right)) note(node.left.text, node);
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isPropertyAccessExpression(node.initializer)
      && members.has(node.initializer.name.text) && ofShell(node.initializer.expression)) taken.add(node.name.text);
    if (ts.isPropertyAccessExpression(node) && members.has(node.name.text) && ofShell(node.expression) && asked(node)) note(node.name.text, node);
    else if (ts.isIdentifier(node) && taken.has(node.text) && !(ts.isPropertyAccessExpression(node.parent) && node.parent.name === node) && asked(node)) note(node.text, node);
    ts.forEachChild(node, visit);
  };
  visit(file);
  return out;
}

/** What the app calls a shell. */
const NAMED_SHELL = /(?:shell|host|io|deps|from|injected)[!?]?$/i;

const sorted = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => a.localeCompare(b)));

/** Both counts of a set of files (`{ path, text }`, a path under `apps/desktop/src`), given the two declarations. */
export function measure(files, { shell, appShell }) {
  const own = membersIn(appShell, 'AppShell');
  const members = new Map([...membersIn(shell, 'Shell'), ...own]);
  const looks = {}, places = [];
  for (const { path, text } of files) {
    for (const look of looksIn(text, path, members)) {
      const folder = folderOf(path);
      looks[folder] = (looks[folder] ?? 0) + 1;
      places.push(`${path}:${look.line} ${look.member}`);
    }
  }
  return { looks: sorted(looks), optional: [...own.values()].filter(Boolean).length, places };
}

/** What grew past the record, in words. */
export function grown(now, recorded) {
  const out = Object.entries(now.looks).filter(([f, n]) => n > (recorded.looks[f] ?? 0)).map(([f, n]) => `${f} ${n} (recorded ${recorded.looks[f] ?? 0})`);
  if (now.optional > recorded.optional) out.push(`optional members of AppShell ${now.optional} (recorded ${recorded.optional})`);
  return out;
}

if (import.meta.main) {
  const files = walk(join(ROOT, SRC), (p) => /\.tsx?$/.test(p) && !/\.test\.|\.d\.ts$/.test(p)).map((p) => ({ path: rel(p), text: readFileSync(p, 'utf8') }));
  const { places, ...now } = measure(files, { shell: readFileSync(join(ROOT, API), 'utf8'), appShell: readFileSync(join(ROOT, APP_TYPES), 'utf8') });
  const recorded = { looks: {}, optional: 0, ...JSON.parse(readFileSync(BASELINE, 'utf8')) };
  const total = Object.values(now.looks).reduce((a, b) => a + b, 0);
  const words = `${total} places look whether the shell has a call, ${now.optional} calls are optional`;
  const more = grown(now, recorded);
  if (process.argv.includes('--list')) console.log(places.join('\n'));
  if (process.argv.includes('--write') && (!more.length || process.argv.includes('--allow-raise'))) {
    const about = 'Places in apps/desktop/src that look whether the shell has a call, per folder, and the optional calls of AppShell: may shrink, never grow (scripts/check-shell-can.mjs).';
    writeFileSync(BASELINE, `${JSON.stringify({ about, ...now }, null, 2)}\n`);
    console.log(`check-shell-can: recorded ${words}`);
    process.exit(0);
  }
  if (fail(more.length ? [`check-shell-can: the app looks in more places whether the shell has a call: ${more.join(', ')}${fix('declare the call on every shell and read shell.can (ShellCan in packages/shell-api) where a shell may not be able to; --list prints the places')}`] : [])) process.exit(1);
  const lower = JSON.stringify(now) !== JSON.stringify({ looks: recorded.looks, optional: recorded.optional });
  console.log(`check-shell-can: ${words}${lower ? ' (lower than recorded: node scripts/check-shell-can.mjs --write)' : ''}`);
}
