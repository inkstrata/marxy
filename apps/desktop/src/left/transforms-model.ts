// Transforms' model: the groups (Space, Lines, Markdown, JSON, Bytes), each item a
// function from a file's text, or the lines of a selection in it, to the text it would leave, with the lines it changes.
// Core's transforms and operations do the work where they have it; the few it adds that core has no form of
// (trailing spaces, tabs, ticks, sorted keys, line ends, the final newline, invisible characters) are here. Pure.
import { parseMarkdownSteps, unifiedDiff, utf8Length, type Document, type Node, type ParsedText } from '@marxy/core';
import { alignTablePipes } from '@marxy/core/src/operations/align-table-pipes.ts';
import { renumberList } from '@marxy/core/src/operations/list-markers.ts';
import { parseText } from '@marxy/core/src/transforms/prose.ts';
import { runTransform, transformById } from '@marxy/core/src/transforms/registry.ts';
import { joinLines, splitLines } from './search-model.ts';
import type { DocumentStore } from '../document/store.ts';

/** Lines `[a, b)`, 0-based: the selection a transform runs on. */
export interface LineSel {
  readonly a: number;
  readonly b: number;
}

/** What a transform would do: the text it leaves, how many lines it changes, and by how many the count of lines moves. */
export interface Effect {
  readonly text: string;
  readonly c: number;
  readonly d: number;
}

export type TxGroup = 'Space' | 'Lines' | 'Markdown' | 'JSON' | 'Bytes';

export interface TxItem {
  readonly id: string;
  readonly label: string;
  readonly group: TxGroup;
  /** Asks which before it stages (Remove invisible characters…). */
  readonly ask?: boolean;
  /**
   * The effect worked out in pieces: each `next()` does a bounded share of the work and the last returns the effect, so
   * a caller with a time budget can stop between pieces. `parsed`, when given, is the document store's parse of `text`:
   * a row that reads structure uses it and does not parse again.
   */
  steps(text: string, sel: LineSel | null, parsed?: ParsedText | null): Steps;
  /** `steps` run to the end at once. */
  fx(text: string, sel: LineSel | null, parsed?: ParsedText | null): Effect;
}

/** A row's work in pieces: yields between them, returns the effect. */
export type Steps = Generator<void, Effect, void>;

/** Lines or nodes worked between two pauses: small enough that a piece of a large file stays well inside a frame. */
const PIECE = 2048;

/** Runs `steps` to the end. */
export function drain(steps: Steps): Effect {
  for (;;) {
    const r = steps.next();
    if (r.done) return r.value;
  }
}

/** Lines with their endings; a final ending leaves no empty last piece. */
const pieces = (text: string): string[] => {
  const sp = splitLines(text);
  return sp.lines.map((l, i) => l + sp.eols[i]!).filter((p, i, all) => p !== '' || all.length === 1);
};

/** The character offsets of lines `[a, b)`, endings included. */
function region(text: string, sel: LineSel | null): { readonly from: number; readonly to: number } {
  if (!sel) return { from: 0, to: text.length };
  const ps = pieces(text);
  let from = 0;
  for (let i = 0; i < sel.a && i < ps.length; i++) from += ps[i]!.length;
  let to = from;
  for (let i = sel.a; i < sel.b && i < ps.length; i++) to += ps[i]!.length;
  return { from, to };
}

/** How many lines of `a` change or go in `b`, and the move in the count of lines. */
export function measure(a: string, b: string): Effect {
  if (a === b) return { text: b, c: 0, d: 0 };
  const pa = pieces(a);
  const pb = pieces(b);
  if (pa.length === pb.length) {
    let c = 0;
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) c++;
    return { text: b, c, d: 0 };
  }
  const diff = unifiedDiff(a, b, { context: 0 });
  // Lines changed or taken away; a change that only adds lines counts what it adds.
  const c = diff ? diff.removed || diff.added : Math.max(pa.length, pb.length);
  return { text: b, c, d: pb.length - pa.length };
}

/** The lines (0-based) of `a` that a change to `b` alters or removes; where it only adds, the lines it adds before. */
export function changedOld(a: string, b: string): number[] {
  if (a === b) return [];
  const pa = pieces(a);
  const pb = pieces(b);
  if (pa.length === pb.length) {
    const out: number[] = [];
    for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) out.push(i);
    return out;
  }
  const diff = unifiedDiff(a, b, { context: 0 });
  if (!diff) return pa.map((_, i) => i);
  const out: number[] = [];
  let at = 0;
  let hunk = false;
  for (const line of diff.text.split('\n')) {
    const h = /^@@ -(\d+)(?:,(\d+))? \+/.exec(line);
    if (h) {
      at = Number(h[1]) - (h[2] === '0' ? 0 : 1);
      if (h[2] === '0') out.push(Math.min(at, pa.length - 1));
      hunk = true;
      continue;
    }
    // `---` is the header only before the first @@; after it, a struck line that began `--`.
    if (hunk && line.startsWith('-')) out.push(at++);
  }
  return [...new Set(out)].filter((l) => l >= 0).sort((x, y) => x - y);
}

/** Runs `run` on the selection's lines (or the whole text) and puts the result back in their place; the count is a piece of its own. */
function* onRegion(text: string, sel: LineSel | null, run: (part: string, surround?: { before: string; after: string }) => string): Steps {
  const { from, to } = region(text, sel);
  let out: string;
  try {
    out = run(text.slice(from, to), sel === null ? undefined : { before: from === 0 ? '' : text.startsWith('\uFEFF') ? text.slice(1, from) : text.slice(0, from), after: text.slice(to) });
  } catch {
    return { text, c: 0, d: 0 };
  }
  yield;
  return measure(text, text.slice(0, from) + out + text.slice(to));
}

/** Each line's own ending kept: `run` sees and gives back the lines alone, a piece of lines at a time. */
function* eachLine(text: string, sel: LineSel | null, run: (line: string, i: number) => string): Steps {
  const sp = splitLines(text);
  const lines = sp.lines.slice();
  const a = sel?.a ?? 0;
  const b = Math.min(sel?.b ?? lines.length, lines.length);
  for (let i = a; i < b; i++) {
    if ((i - a) % PIECE === PIECE - 1) yield;
    lines[i] = run(lines[i]!, i);
  }
  yield;
  return measure(text, joinLines(lines, sp.eols));
}

// Core takes the parse only when it is of exactly the text it reads (`withParse`): the whole file as LF text, or, for a
// selection, the text around it too (`surround`), never the selection's lines alone. Core's transform is one call; the parse it would otherwise make is the costly part, so it is handed
// one (a row that reads no structure parses nothing): the store's for LF text, or, for text with CRLF or CR line ends or a byte-order mark (core reads the LF copy), an LF parse made here in
// slices, a piece per turn of the panel's budget and shared by every row.
const core = (id: string) =>
  function* (text: string, sel: LineSel | null, parsed?: ParsedText | null): Steps {
    const given = (text.includes('\r') || text.startsWith('\uFEFF')) && transformById(id)?.outsideCode ? yield* lfParsed(text) : parsed;
    return yield* onRegion(text, sel, (part, surround) => runTransform(id, part, { ...(given ? { parsed: given } : {}), ...(surround ? { surround } : {}) }));
  };

/** The last LF parse made here for a text with CR line ends or a mark. */
let lfOwn: ParsedText | null = null;

/** The Markdown parse of the LF copy core's transforms read of `text` (CRs and a byte-order mark gone), in slices; null if it cannot be made. */
function* lfParsed(text: string): Generator<void, ParsedText | null, void> {
  const lf = (text.startsWith('\uFEFF') ? text.slice(1) : text).replace(/\r\n|\r/g, '\n');
  if (lfOwn?.text === lf) return lfOwn;
  try {
    const doc = yield* parseMarkdownSteps(encoder.encode(lf), { file: 'transform' });
    lfOwn = { text: lf, doc };
    return lfOwn;
  } catch {
    return null;
  }
}

/** The last parse made here of a text core's cache does not take (one with a CR or a byte-order mark). */
let own: { readonly text: string; readonly doc: Document } | null = null;

/**
 * The Markdown parse of `text`: the store's when it is of this very text (CRLF or CR line ends included: its offsets are
 * the bytes of `text`), else one parse per text shared by every row: core's cache (`parseText`) for LF text, which core's
 * transforms read too, or the one kept here for the rest.
 */
function* parseOf(text: string, parsed: ParsedText | null | undefined): Generator<void, Document, void> {
  if (parsed && parsed.text === text && parsed.doc.src.end === utf8Length(text)) return parsed.doc;
  if (!text.includes('\r') && !text.startsWith('\uFEFF')) return parseText(text);
  if (own?.text !== text) own = { text, doc: yield* parseMarkdownSteps(encoder.encode(text)) };
  return own.doc;
}

const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { ignoreBOM: true });

/** Byte splices on `text`, made from its Markdown parse; only nodes wholly inside the selection's bytes. A piece of nodes at a time. */
function* byNodes(
  text: string,
  sel: LineSel | null,
  parsed: ParsedText | null | undefined,
  pick: (n: Node, doc: Document, bytes: Uint8Array) => { start: number; end: number; replacement: string } | null,
): Steps {
  const bytes = encoder.encode(text);
  let doc: Document;
  try {
    doc = yield* parseOf(text, parsed);
  } catch {
    return { text, c: 0, d: 0 };
  }
  const { from, to } = region(text, sel);
  const lo = sel ? encoder.encode(text.slice(0, from)).length : 0;
  const hi = sel ? lo + encoder.encode(text.slice(from, to)).length : bytes.length;
  const splices: { start: number; end: number; replacement: string }[] = [];
  // Document order, depth first, without recursion: a deep parse cannot overflow the stack.
  const stack: Node[] = [...((doc.children ?? []) as readonly Node[])].reverse();
  for (let seen = 1; stack.length > 0; seen++) {
    if (seen % PIECE === 0) yield;
    const n = stack.pop()!;
    for (let i = (n.children?.length ?? 0) - 1; i >= 0; i--) stack.push(n.children![i] as Node);
    if (n.src.start < lo || n.src.end > hi) continue;
    const s = pick(n, doc, bytes);
    if (s) splices.push(s);
  }
  // Nested matches (a list in a list) are made from the same bytes: the outer one is kept.
  splices.sort((x, y) => x.start - y.start || y.end - x.end);
  const kept: typeof splices = [];
  for (const s of splices) if (!kept.length || s.start >= kept.at(-1)!.end) kept.push(s);
  let out = '';
  let at = 0;
  for (const s of kept) {
    out += decoder.decode(bytes.subarray(at, s.start)) + s.replacement;
    at = s.end;
  }
  out += decoder.decode(bytes.subarray(at));
  yield;
  return measure(text, out);
}

function operation(op: typeof renumberList) {
  return (n: Node, doc: Document, bytes: Uint8Array) => {
    const input = { document: doc, node: n, range: n.src };
    if (!op.canApply(input)) return null;
    const t = decoder.decode(bytes.subarray(n.src.start, n.src.end));
    const r = op.run({ ...input, text: t });
    return r.replacement === t ? null : { start: n.src.start, end: n.src.end, replacement: r.replacement };
  };
}

const ticks = (checked: boolean) => (n: Node) => {
  if (n.type !== 'taskMarker' || (n as { checked?: boolean }).checked === checked) return null;
  return { start: n.src.start, end: n.src.end, replacement: checked ? '[x]' : '[ ]' };
};

/** Each tab to spaces, to the next stop of four columns. */
function untab(line: string, i: number): string {
  if (!line.includes('\t')) return line;
  // The file's byte-order mark is not a column: set it aside on the first line, as removingInvisible does.
  const mark = i === 0 && line.startsWith('\uFEFF') ? '\uFEFF' : '';
  let out = '';
  for (const ch of line.slice(mark.length)) out += ch === '\t' ? ' '.repeat(4 - (out.length % 4)) : ch;
  return mark + out;
}

/** Printed as JSON.stringify(v, null, 2) prints, keys sorted: an object built in order would put integer keys first. */
function printSorted(v: unknown, pad: string): string {
  const inner = `${pad}  `;
  if (Array.isArray(v)) return v.length === 0 ? '[]' : `[\n${v.map((x) => inner + printSorted(x, inner)).join(',\n')}\n${pad}]`;
  if (v && typeof v === 'object') {
    const o = v as Record<string, unknown>;
    const keys = Object.keys(o).sort();
    return keys.length === 0 ? '{}' : `{\n${keys.map((k) => `${inner}${JSON.stringify(k)}: ${printSorted(o[k], inner)}`).join(',\n')}\n${pad}}`;
  }
  return JSON.stringify(v);
}

const keyCount = (v: unknown): number =>
  Array.isArray(v) ? v.reduce((n: number, x) => n + keyCount(x), 0) : v && typeof v === 'object' ? Object.values(v).reduce((n: number, x) => n + 1 + keyCount(x), 0) : 0;

/** True when parsing loses something of `body` (valid JSON): a number JSON would write otherwise (1.0, 1e2, a big integer), or a key given twice. */
function parseLoses(body: string, v: unknown): boolean {
  let keys = 0;
  for (const m of body.matchAll(/"(?:[^"\\]|\\.)*"(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g)) {
    if (m[0].startsWith('"')) {
      if (m[1]) keys++;
    } else if (JSON.stringify(Number(m[0])) !== m[0]) return true;
  }
  return keys !== keyCount(v);
}

/** Keys in order at every depth, two spaces; text that is not JSON, or that the sort would change more than the order of, is left as it was. */
function jsonSorted(text: string): string {
  const bom = text.startsWith('﻿') ? '﻿' : '';
  const body = text.slice(bom.length);
  let v: unknown;
  try {
    v = JSON.parse(body);
  } catch {
    return text;
  }
  if (parseLoses(body, v)) return text;
  const eol = /\r\n/.test(body) ? '\r\n' : '\n';
  const out = printSorted(v, '').replace(/\n/g, eol);
  return bom + out + (/(\r\n|\n|\r)$/.test(body) ? eol : '');
}

/** The file's own ending for a new line: the one most of its lines end with, else LF. */
function eolOf(text: string): string {
  const n = new Map<string, number>();
  for (const e of text.match(/\r\n|\n|\r/g) ?? []) n.set(e, (n.get(e) ?? 0) + 1);
  let best = '\n';
  for (const [e, c] of n) if (c > (n.get(best) ?? 0)) best = e;
  return best;
}

export const INVISIBLE: readonly (readonly [id: string, label: string, re: RegExp, to: string])[] = [
  ['zw', 'Zero-width characters', /[​-‍⁠﻿]/g, ''],
  ['bidi', 'Bidirectional controls', /[‪-‮⁦-⁩‎‏]/g, ''],
  ['soft-hyphen', 'Soft hyphens', /­/g, ''],
  ['nbsp', 'No-break spaces, made plain spaces', /[   ]/g, ' '],
];

/** The invisible characters of each kind in the text (or the selection's lines); a byte-order mark is the file's, not one. */
export function invisibleCounts(text: string, sel: LineSel | null): Record<string, number> {
  const { from, to } = region(text, sel);
  const part = text.slice(from, to).slice(from === 0 && text.startsWith('﻿') ? 1 : 0);
  const out: Record<string, number> = {};
  for (const [id, , re] of INVISIBLE) {
    const n = part.match(re)?.length ?? 0;
    if (n > 0) out[id] = n;
  }
  return out;
}

export function removeInvisible(text: string, sel: LineSel | null, kinds: readonly string[]): Effect {
  return drain(removingInvisible(text, sel, kinds));
}

function removingInvisible(text: string, sel: LineSel | null, kinds: readonly string[]): Steps {
  return eachLine(text, sel, (line, i) => {
    const bom = i === 0 && line.startsWith('﻿');
    let s = bom ? line.slice(1) : line;
    for (const [id, , re, to] of INVISIBLE) if (kinds.includes(id)) s = s.replace(re, to);
    return bom ? `﻿${s}` : s;
  });
}

function* allLf(text: string, sel: LineSel | null): Steps {
  const sp = splitLines(text);
  const eols = sp.eols.slice();
  const a = sel?.a ?? 0;
  const b = Math.min(sel?.b ?? eols.length, eols.length);
  for (let i = a; i < b; i++) if (eols[i] !== '' && eols[i] !== '\n') eols[i] = '\n';
  yield;
  return measure(text, joinLines(sp.lines, eols));
}

function* finalNewline(text: string, sel: LineSel | null): Steps {
  const last = splitLines(text).lines.length - 1;
  if (text === '' || /[\r\n]$/.test(text) || (sel && sel.b <= last)) return { text, c: 0, d: 0 };
  return measure(text, text + eolOf(text));
}

type Row = Omit<TxItem, 'fx'>;

const ROWS: readonly Row[] = [
  { id: 'trim-trailing', label: 'Trim trailing spaces', group: 'Space', steps: (t, s) => eachLine(t, s, (l) => l.replace(/[ \t]+$/, '')) },
  { id: 'tabs-to-spaces', label: 'Tabs to spaces', group: 'Space', steps: (t, s) => eachLine(t, s, (l, i) => untab(l, i)) },
  { id: 'unwrap', label: 'Unwrap paragraphs', group: 'Lines', steps: core('unwrap') },
  { id: 'wrap-80', label: 'Wrap at 80 columns', group: 'Lines', steps: core('wrap-80') },
  { id: 'sort-lines', label: 'Sort lines', group: 'Lines', steps: core('sort') },
  { id: 'dedupe-lines', label: 'Remove duplicate lines', group: 'Lines', steps: core('dedupe') },
  { id: 'promote', label: 'Promote every heading', group: 'Markdown', steps: core('promote') },
  { id: 'demote', label: 'Demote every heading', group: 'Markdown', steps: core('demote') },
  { id: 'renumber-list', label: 'Renumber the lists', group: 'Markdown', steps: (t, s, p) => byNodes(t, s, p, operation(renumberList)) },
  { id: 'table-align', label: 'Align the tables', group: 'Markdown', steps: (t, s, p) => byNodes(t, s, p, operation(alignTablePipes)) },
  { id: 'tick-all', label: 'Tick every task', group: 'Markdown', steps: (t, s, p) => byNodes(t, s, p, ticks(true)) },
  { id: 'untick-all', label: 'Untick every task', group: 'Markdown', steps: (t, s, p) => byNodes(t, s, p, ticks(false)) },
  { id: 'json-format', label: 'Format JSON', group: 'JSON', steps: core('json-pretty') },
  { id: 'json-sort-keys', label: 'Sort the keys', group: 'JSON', steps: (t, s) => onRegion(t, s, jsonSorted) },
  { id: 'json-minify', label: 'Minify JSON', group: 'JSON', steps: core('json-min') },
  { id: 'eol-lf', label: 'Line ends, all LF', group: 'Bytes', steps: allLf },
  { id: 'final-newline', label: 'End the file with a newline', group: 'Bytes', steps: finalNewline },
  { id: 'invisible', label: 'Remove invisible characters…', group: 'Bytes', ask: true, steps: (t, s) => removingInvisible(t, s, INVISIBLE.map((k) => k[0])) },
];

const ITEMS: readonly TxItem[] = ROWS.map((r) => ({ ...r, fx: (t, s, p) => drain(r.steps(t, s, p)) }));

export type FileFamily = 'markdown' | 'json' | 'other';

/** The groups a file of `family` is offered, in their order; Markdown and JSON only for their own files. */
export function groupsFor(family: FileFamily): readonly { readonly group: TxGroup; readonly items: readonly TxItem[] }[] {
  const order: TxGroup[] = ['Space', 'Lines', ...(family === 'markdown' ? (['Markdown'] as const) : []), ...(family === 'json' ? (['JSON'] as const) : []), 'Bytes'];
  return order.map((group) => ({ group, items: ITEMS.filter((i) => i.group === group) }));
}

export const txItem = (id: string): TxItem | undefined => ITEMS.find((i) => i.id === id);

/** Core's transform ids (the Line's `!`) that a row here runs under its own id. */
const ROW_OF_CORE: Readonly<Record<string, string>> = { sort: 'sort-lines', dedupe: 'dedupe-lines', 'json-pretty': 'json-format', 'json-min': 'json-minify' };

/** The row for a transform the Line names by core's id, or null where the panel has none. */
export const txRowFor = (coreId: string): TxItem | null => txItem(ROW_OF_CORE[coreId] ?? coreId) ?? null;

/** "4 lines", "2 lines · −1", "nothing to change". */
export function effectWords(e: Pick<Effect, 'c' | 'd'>): string {
  if (e.c === 0) return 'nothing to change';
  return `${e.c} ${e.c === 1 ? 'line' : 'lines'}${e.d ? ` · ${e.d > 0 ? '+' : '−'}${Math.abs(e.d)}` : ''}`;
}

/**
 * The store's parse of a Markdown file with CRLF or CR line ends or a byte-order mark, which `textParse` does not lend
 * (core's transforms read LF text): its offsets are the bytes of the text as it is, so the rows that read nodes take it
 * with that text. Null when the store has not parsed (asking never forces it), or the text is not exactly its bytes (a
 * byte the decode replaced).
 */
export function crParse(family: FileFamily, store: Pick<DocumentStore, 'parsed' | 'snapshot'>, text: string): ParsedText | null {
  const bom = text.startsWith('\uFEFF');
  if (family !== 'markdown' || !store.parsed() || !(bom || text.includes('\r'))) return null;
  const snap = store.snapshot();
  return snap.buffer.text === text ? { text, doc: snap.ast } : null;
}
