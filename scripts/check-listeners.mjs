// Listeners on the window and the document that nothing takes away, counted per folder of apps/desktop/src, may not
// grow. Such a listener, added with no `signal` and no matching `removeEventListener`, outlives whatever added it: a
// view, a pane or a viewer gone from the page stays reachable from the window through it, with its document. One on an
// element goes with the element, so only targets that live as long as the page are counted (an element that outlives
// its owner, a pane's host, is for the browser test `lifetimes.test.mjs` to find). The count is a ratchet: it fails
// when a folder has more than `scripts/allowlists/listeners.json` records, and `--write` records it as it is.
//
// A second rule, counted per file: a `keydown` handler outside `keys/` (a listener with an inline function, one named in
// the file, one imported from another file, or an `onkeydown`) that reads the key (`.key` or a destructured `{ key }`) and
// never uses the answer of `mayAct(` (a call whose result is dropped asks nothing) whether the event may act (a held key runs a one-shot action once; `docs/keys.md`). Most are fields, arrows or Escape, where a
// repeat does no harm; the count may shrink, never grow.
//
// A third rule, counted per file: a key handler (a `keydown` listener, an `onkeydown`, a sheet's key owner) outside
// `keys/` that reads 'Enter' or 'Escape' and never asks `composing(`, or a test of `.isComposing` alone. The Enter that
// confirms an IME candidate and the Escape that cancels one are the input method's (`docs/keys.md`): acting on them keeps
// a step, runs a go-to or throws away a note being written. A WebKit window sends the keydown that ends a composition
// with `isComposing` false and keyCode 229, which `composing(` (keys/event.ts) also answers.
// usage: node scripts/check-listeners.mjs [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, fail, fix, rel, stripComments, walk } from './lib/repo.mjs';

const SRC = 'apps/desktop/src';
const BASELINE = join(ROOT, 'scripts/allowlists/listeners.json');

/** What lives as long as the page: the window, the document, their faces, root, body and viewport, a media query. */
const LONG_LIVED = /(?:\b(?:window|document|globalThis|self)(?:\.(?:fonts|body|documentElement|visualViewport))?|matchMedia\([^;]*?\))\s*\??\.\s*$/;

/** The text of each `name(` call's arguments in `text`, to its balanced close, for calls on a long-lived target. */
function callArgs(text, name) {
  const out = [];
  const re = new RegExp(`\\b${name}\\s*\\(`, 'g');
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (!LONG_LIVED.test(text.slice(Math.max(0, m.index - 120), m.index))) continue;
    let depth = 1;
    let i = m.index + m[0].length;
    const start = i;
    for (; i < text.length && depth > 0; i++) {
      if (text[i] === '(') depth++;
      else if (text[i] === ')') depth--;
    }
    out.push(text.slice(start, i - 1));
  }
  return out;
}

/** Listeners on long-lived targets in one file's source that neither a signal nor a remove accounts for. */
export function unowned(text) {
  const source = stripComments(text);
  const adds = callArgs(source, 'addEventListener');
  const signalled = adds.filter((args) => /\bsignal\b/.test(args)).length;
  const removes = callArgs(source, 'removeEventListener').length;
  return Math.max(0, adds.length - signalled - removes);
}

/** The folder a source path counts under: its first folder below `src`, or `.` for files directly in it. */
export function folderOf(path) {
  const below = path.slice(SRC.length + 1).split('/');
  return below.length > 1 ? below[0] : '.';
}

export function countByFolder(files) {
  const counts = {};
  for (const { path, text } of files) {
    const n = unowned(text);
    if (n > 0) counts[folderOf(path)] = (counts[folderOf(path)] ?? 0) + n;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

/** Folders over their recorded count, as lines; a folder with no record has a count of 0. */
export function grown(counts, baseline) {
  return Object.entries(counts)
    .filter(([folder, n]) => n > (baseline[folder] ?? 0))
    .map(([folder, n]) => `${folder}: ${n} (recorded ${baseline[folder] ?? 0})`);
}

/** The text from `open` (the index of an opening bracket) to its balanced close. */
function balanced(text, open) {
  const pair = { '(': ')', '{': '}' }[text[open]];
  let depth = 0;
  for (let i = open; i < text.length; i++) {
    if (text[i] === text[open]) depth++;
    else if (text[i] === pair && --depth === 0) return text.slice(open + 1, i);
  }
  return text.slice(open + 1);
}

/** Whether what stands before `i` is the `)` that closes an `if`, `while`, `for` or `with` condition. */
function afterCondition(text, i) {
  let j = i - 1;
  while (j >= 0 && /\s/.test(text[j])) j--;
  if (text[j] !== ')') return false;
  for (let depth = 0; j >= 0; j--) {
    if (text[j] === ')') depth++;
    else if (text[j] === '(' && --depth === 0) return /\b(?:if|while|with|for(?:\s+await)?)\s*$/.test(text.slice(Math.max(0, j - 20), j));
  }
  return false;
}

/** Whether the line break at `i`, outside every bracket, ends the statement that began at `from`, with no `;` to say so. */
function breaksStatement(text, from, i) {
  let j = i - 1;
  while (j >= from && /\s/.test(text[j])) j--;
  // Nothing yet, or a line left open by an operator or an arrow: it goes on. A `/` ends a regular expression as often.
  if (j < from || /[=,&|?:+\-*%<>!~^.]/.test(text[j])) return false;
  let k = i + 1;
  while (k < text.length && /\s/.test(text[k])) k++;
  // A next line that opens with an operator, a bracket or one of these words carries it on.
  return !/^(?:!=|[.?:&|+\-*/%<>=,([{`]|(?:else|as|satisfies|instanceof|in)\b)/.test(text.slice(k, k + 12));
}

/** The index just past the string, template literal or regular expression that opens at `i`, or `i` when none does. */
function pastLiteral(text, i) {
  const quote = text[i];
  if (quote === '/') {
    // A slash after a value divides; after an operator, an opening bracket, a keyword or the `)` of a condition it opens
    // an expression.
    if (!/(?:^|[=(,:;!&|?{}[+\-*%<>~^]|\b(?:return|typeof|case|in|of|void|delete))\s*$/.test(text.slice(Math.max(0, i - 40), i)) && !afterCondition(text, i)) return i;
    const literal = /^\/(?:\\.|\[(?:\\.|[^\]\\\n])*\]|[^/\\[\n])+\//.exec(text.slice(i, i + 2000));
    return literal ? i + literal[0].length : i;
  }
  if (quote !== "'" && quote !== '"' && quote !== '`') return i;
  for (let j = i + 1; j < text.length; j++) {
    if (text[j] === '\\') j++;
    else if (text[j] === quote) return j + 1;
    else if (quote === '`' && text.startsWith('${', j)) j = statementEnd(text, j + 2, false);
  }
  return text.length;
}

/**
 * The index where the code from `from` ends: the bracket that closes around it, or (`semicolon`) the first `;` outside
 * every bracket, or the line break there that ends a statement written without one.
 */
function statementEnd(text, from, semicolon = true) {
  let depth = 0;
  for (let i = from; i < text.length; i++) {
    const past = pastLiteral(text, i);
    if (past > i) i = past - 1;
    else if ('([{'.includes(text[i])) depth++;
    else if (')]}'.includes(text[i]) && --depth < 0) return i;
    else if (semicolon && depth === 0 && (text[i] === ';' || (text[i] === '\n' && breaksStatement(text, from, i)))) return i;
  }
  return text.length;
}

/** The handler a `.onkeydown =` assignment gives, from `from` (just past the `=`) to the end of its statement, whatever its shape. */
function assignedHandler(source, from) {
  return source.slice(from, statementEnd(source, from));
}

/** The body of the function a bare name stands for in `text` (an arrow `const name = ... => {` or `function name(...) {`), or ''. */
function bodyOf(text, name) {
  const def = new RegExp(`(?:const|let|function)\\s+${name}\\b`).exec(text);
  if (!def) return '';
  const rest = text.slice(def.index);
  // A declaration's body follows its parameters; an arrow inside it (a nested helper) is not where it starts.
  const params = rest.indexOf('(');
  if (def[0].startsWith('function') && params >= 0) {
    const brace = rest.indexOf('{', params + balanced(rest, params).length + 2);
    return brace < 0 ? '' : rest.slice(0, brace) + '{' + balanced(rest, brace) + '}';
  }
  const arrow = rest.indexOf('=>');
  const from = arrow >= 0 && arrow < 400 ? arrow : rest.indexOf(')');
  const brace = rest.indexOf('{', from);
  return brace < 0 ? '' : rest.slice(0, brace) + '{' + balanced(rest, brace) + '}';
}

/** Whether `name` is brought in by an import: its body is in another file, where this one cannot see what it asks. */
function imported(text, name) {
  return new RegExp(`\\bimport\\s[^;]*\\b${name}\\b[^;]*\\sfrom\\s`).test(text);
}

/** Whether a handler's text reads the key (`.key`, or a destructured `{ key }`) and never asks `mayAct(` for an answer it uses. */
function unguarded(handler) {
  const reads = /\.key\b|\{[^{}]*\bkey\b[^{}]*\}\s*(?::[^)]*)?\)\s*(?:=>|\{)|\bkey\b\s*\}\s*=\s*\w+/.test(handler);
  if (!reads) return false;
  const asks = /\bmayAct\(/.test(handler);
  // A call whose result is dropped (a statement of its own) asks nothing.
  const used = /(?:\(|&&|\|\||[!?:=,]|\breturn\b)\s*mayAct\(/.test(handler) || /\bmayAct\([^;]*\)\s*(?:&&|\|\||\?)/.test(handler);
  return !(asks && used);
}

/**
 * `keydown` listeners in one file that read the key and never use the answer of `mayAct(`: the handler is inline (a
 * function, or an arrow that takes `({ key })`), named in this file, assigned to `onkeydown`, or imported from another
 * file (whose body this one cannot show asks, so it is counted).
 */
export function unguardedKeydowns(text) {
  const source = stripComments(text);
  let n = 0;
  const re = /\baddEventListener\s*\(\s*(['"`])keydown\1\s*,|\.onkeydown\s*=(?!=)/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let handler;
    if (m[0].startsWith('.onkeydown')) {
      handler = assignedHandler(source, m.index + m[0].length);
    } else {
      const args = balanced(source, source.indexOf('(', m.index));
      handler = args.slice(args.indexOf(',') + 1);
    }
    const name = /^\s*([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(handler)?.[1];
    if (name && imported(source, name)) {
      n++;
      continue;
    }
    if (unguarded(name ? bodyOf(source, name) : handler)) n++;
  }
  return n;
}

/** The body of a class's method `name` in `text`, or ''. */
function methodBody(text, name) {
  const def = new RegExp(`^[ \\t]*(?:(?:private|protected|public|static|async)\\s+)*${name}\\s*\\(`, 'm').exec(text);
  if (!def) return '';
  const params = text.indexOf('(', def.index);
  const brace = text.indexOf('{', params + balanced(text, params).length + 2);
  return brace < 0 ? '' : balanced(text, brace);
}

/** The bodies of the handlers in `source` that hear keydowns: a `keydown` listener, an `onkeydown`, a sheet's key owner. */
function keyHandlers(source) {
  const out = [];
  const re = /\baddEventListener\s*\(\s*(['"`])keydown\1\s*,|\.onkeydown\s*=|\bsetKeyOwner\s*\(/g;
  for (let m = re.exec(source); m; m = re.exec(source)) {
    let handler;
    if (m[0].startsWith('.onkeydown')) {
      handler = assignedHandler(source, m.index + m[0].length);
    } else {
      const args = balanced(source, source.indexOf('(', m.index));
      handler = m[1] ? args.slice(args.indexOf(',') + 1) : args;
    }
    const name = /^\s*([A-Za-z_$][\w$]*)\s*(?:,|$)/.exec(handler)?.[1];
    let body = name ? bodyOf(source, name) : handler;
    // `(event) => onKeyDown(l, event)` or `(e) => this.keydown(e)`: the handler is the function or method it calls.
    const forwards = /^\s*\(?\s*[\w$]*\s*(?::\s*[\w$]+\s*)?\)?\s*=>\s*(this\.)?([A-Za-z_$][\w$]*)\s*\(/.exec(handler);
    if (forwards) body += forwards[1] ? methodBody(source, forwards[2]) : bodyOf(source, forwards[2]);
    out.push(body);
  }
  return out;
}

/** Key handlers in one file that read 'Enter' or 'Escape' and never ask `composing(`, and tests of `.isComposing` alone. */
export function uncomposedKeys(text) {
  const source = stripComments(text);
  const blind = keyHandlers(source).filter((body) => /(['"`])(?:Enter|Escape)\1/.test(body) && !/\bcomposing\(/.test(body)).length;
  const alone = source.match(/\.isComposing\b/g)?.length ?? 0;
  return blind + alone;
}

/** Key handlers blind to an IME composition, per file, for files outside `keys/`. */
export function countComposing(files) {
  const counts = {};
  for (const { path, text } of files) {
    if (path.startsWith(`${SRC}/keys/`)) continue;
    const n = uncomposedKeys(text);
    if (n > 0) counts[path.slice(SRC.length + 1)] = n;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

/** Unguarded keydown listeners per file, for files outside `keys/`. */
export function countKeydowns(files) {
  const counts = {};
  for (const { path, text } of files) {
    if (path.startsWith(`${SRC}/keys/`)) continue;
    const n = unguardedKeydowns(text);
    if (n > 0) counts[path.slice(SRC.length + 1)] = n;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

if (import.meta.main) {
  const files = walk(join(ROOT, SRC), (p) => /\.tsx?$/.test(p) && !/\.test\.|\.d\.ts$/.test(p)).map((p) => ({
    path: rel(p),
    text: readFileSync(p, 'utf8'),
  }));
  const counts = countByFolder(files);
  const keydowns = countKeydowns(files);
  const composingCounts = countComposing(files);
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  if (process.argv.includes('--write')) {
    writeFileSync(BASELINE, `${JSON.stringify({ about: 'Listeners on the window or the document added with no signal and no remove, per folder of apps/desktop/src: may shrink, never grow (scripts/check-listeners.mjs).', folders: counts, keydowns, composing: composingCounts }, null, 2)}\n`);
    console.log(`check-listeners: recorded ${total} in ${Object.keys(counts).length} folders`);
    process.exit(0);
  }
  const recordedFile = JSON.parse(readFileSync(BASELINE, 'utf8'));
  const baseline = recordedFile.folders;
  const overKeys = grown(keydowns, recordedFile.keydowns ?? {});
  if (overKeys.length) {
    fail([
      `check-listeners: keydown handlers that read the key and never use the answer of mayAct( (keys/event.ts) grew in ${overKeys.join(', ')}${fix('call mayAct(event, { repeats }) before the handler acts, so a held key runs a one-shot action once')}`,
    ]);
    process.exit(1);
  }
  const overComposing = grown(composingCounts, recordedFile.composing ?? {});
  if (overComposing.length) {
    fail([
      `check-listeners: key handlers that read Enter or Escape and never call composing(, or test .isComposing alone (keys/event.ts), grew in ${overComposing.join(', ')}${fix('return first when composing(event) holds: that key confirms or cancels an IME composition and is not a command')}`,
    ]);
    process.exit(1);
  }
  const over = grown(counts, baseline);
  if (over.length) {
    fail([
      `check-listeners: window and document listeners with no signal and no remove grew in ${over.join(', ')}${fix('give each the signal of whatever owns it (an AbortController aborted where it ends), or remove it there')}`,
    ]);
    process.exit(1);
  }
  const recorded = Object.values(baseline).reduce((a, b) => a + b, 0);
  console.log(`check-listeners: ${total} window and document listeners with no signal and no remove${total < recorded ? ` (recorded ${recorded}: node scripts/check-listeners.mjs --write lowers it)` : ''}`);
}
