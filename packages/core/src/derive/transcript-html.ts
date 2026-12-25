// What a reader sees of a `jsonl-transcript` tree: the sanitised HTML of each row, the
// header line that says what the view left out, and the text each copy verb takes. Pure string building, so the app's
// view and the derived goldens are one render (`packages/core/goldens/<fixture>.derived.html.txt`).
//
// - A turn is a `section` with an outdented speaker label (`data-marxy-speaker`), then its leaves. The agent's text is
//   Markdown, parsed over its own value into an inner document (`derive/invariants.ts` `innerDocument`) and rendered by the
//   ordinary safe pipeline under the default allow-list, with its file provenance, ids and speaker marks taken out (its
//   offsets index the derived text, never the file) and its images shown as their words, never loaded.
//   A prompt is plain text with its line breaks kept; tool input and output are plain, in the code face.
// - Each derived element carries `data-marxy-s` and `data-marxy-e` from its node's `src`, a file offset; the view's root
//   carries `data-marxy-derived`.
// - Every character the invisibles rule flags is drawn as its marker (a bidi control never acts, an ESC is ␛); a U+FFFD
//   the decoding put for bytes that are not UTF-8, and a lone surrogate, are drawn marked, apart from a U+FFFD the file holds.
import type { DerivedAttached, DerivedText, DerivedThinking, DerivedTool, DerivedTranscript, DerivedTurn, TranscriptPending, TranscriptUnreadable, UnshownValue } from '../contracts/derived.ts';
import { DEFAULT_POLICY, type Policy } from '../sanitize/policy.ts';
import { escapeAttribute, escapeText } from '../sanitize/escape.ts';
import { invisibleHexLabel, invisibleSegments, markInvisibles } from '../render/invisibles.ts';
import { renderDocumentSafeHtml } from '../render/pipeline.ts';
import { innerDocument } from './invariants.ts';
import { own } from '../util/text.ts';
import { plural } from '../util/count.ts';

export type TranscriptRow = DerivedTurn | TranscriptUnreadable | TranscriptPending;

/** The speaker's label: the strip's words (*Only you*, *Only assistant*), so the view and its tools name one speaker one way. */
export const SPEAKER_LABEL = { you: 'You', agent: 'Assistant' } as const;
/** The speaker as `data-marxy-speaker` names it, so a Markdown transcript's label styling is this view's. */
export const SPEAKER_ATTR = { you: 'you', agent: 'assistant' } as const;

/** Lines of output past which a tool's body shows its first and last few, with the count between as text. */
export const OUTPUT_BOUND = { past: 30, head: 10, tail: 10 } as const;
/** Characters of one output line shown before the rest of it is counted instead. */
export const LINE_CHARS = 4000;

const utf8 = new TextDecoder('utf-8', { ignoreBOM: true });
const range = (node: { readonly src: { readonly start: number; readonly end: number } }): string =>
  `data-marxy-s="${node.src.start}" data-marxy-e="${node.src.end}"`;

const isLoneSurrogate = (value: string, i: number): boolean => {
  const c = value.charCodeAt(i);
  if (c >= 0xd800 && c <= 0xdbff) {
    const n = value.charCodeAt(i + 1);
    return !(n >= 0xdc00 && n <= 0xdfff);
  }
  if (c >= 0xdc00 && c <= 0xdfff) {
    const p = value.charCodeAt(i - 1);
    return !(p >= 0xd800 && p <= 0xdbff);
  }
  return false;
};

const hex4 = (c: number): string => c.toString(16).toUpperCase().padStart(4, '0');

/**
 * `value` as HTML: every flagged character as its marker (`render/invisibles.ts`), and each U+FFFD the decoding made
 * (`replaced`, offsets in `value`) and each lone surrogate as a marked replacement character whose title says which.
 * `start` is the value's place in a longer text, for `replaced`.
 */
export function plainTextHtml(value: string, replaced: readonly number[] = [], opts: { readonly inCode?: boolean; readonly start?: number } = {}): string {
  const inCode = opts.inCode ?? false;
  const offset = opts.start ?? 0;
  const made = new Set(replaced);
  const parts: string[] = [];
  let run = 0;
  const flush = (to: number): void => {
    if (to > run) parts.push(markInvisibles(value.slice(run, to), { inCode, sourceStart: 1 }));
  };
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    if (code === 0xfffd && made.has(i + offset)) {
      flush(i);
      parts.push('<span class="marxy-derived-replaced" title="bytes that are not UTF-8 in the file">�</span>');
      run = i + 1;
    } else if (code >= 0xd800 && code <= 0xdfff && isLoneSurrogate(value, i)) {
      flush(i);
      parts.push(`<span class="marxy-derived-replaced" title="a lone surrogate, \\u${hex4(code)}, in the file">�</span>`);
      run = i + 1;
    }
  }
  flush(value.length);
  return parts.join('');
}

/**
 * An inner document's safe HTML with the file's marks taken out: its provenance indexes the derived text, so it is
 * dropped (a click resolves to the enclosing leaf); ids would collide between turns; a heading called *You* is not a
 * speaker here; and an image is shown as its words, never loaded (no request leaves the machine, commitment 2).
 * The sanitiser writes `"` and `>` in text as references, so `="` occurs only inside a tag and these patterns reach no text.
 */
function innerMarkdownHtml(path: string, leaf: DerivedText, policy: Policy): string {
  const html = renderDocumentSafeHtml(innerDocument(path, leaf), policy)
    .html.replace(/ data-marxy-[se]="[0-9]+"/g, '')
    .replace(/ (?:id|data-marxy-speaker)="[^"]*"/g, '')
    // An image's words become text before the invisibles pass, so a bidi control in an alt is marked like any other.
    .replace(/<img\b[^>]*>/g, (tag) => {
      const alt = / alt="([^"]*)"/.exec(tag)?.[1] ?? '';
      return `<span class="marxy-derived-image">image${alt === '' ? '' : `: ${alt}`}</span>`;
    })
    // An attribute cannot hold a marker: a title says each flagged character by its code instead of holding it.
    .replace(/ title="([^"]*)"/g, (_m, value: string) => ` title="${escapeAttribute(labelInvisibles(unescapeAttribute(value)))}"`);
  return markInvisiblesInHtml(html);
}

const unescapeAttribute = (value: string): string =>
  value.replace(/&(amp|lt|gt|quot|#39);/g, (_m, name: string) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" })[name] ?? '');

/** `text` with each character the invisibles rule flags written as its code (`[U+202E]`), for a place that holds no markup. */
export function labelInvisibles(text: string): string {
  return invisibleSegments(text, { inCode: false, sourceStart: 1 })
    .map((seg) => (seg.kind === 'text' ? seg.value : seg.kind === 'marker' ? `[U+${invisibleHexLabel(seg.cp)}]` : `[tag ×${seg.count}]`))
    .join('');
}

/**
 * The invisibles pass over sanitised HTML: each text run that holds a character outside printable ASCII goes through
 * `markInvisibles` (in code inside `pre`, `code` or `kbd`), so a bidi control or a zero-width character in an agent's
 * Markdown is its marker in this render, as it is in Read's DOM pass. The text of an HTML block keeps the references the
 * file wrote (`&nbsp;`, `&#x200B;`), so a run is read back reference by reference before it is marked and escaped again.
 */
export function markInvisiblesInHtml(html: string): string {
  const parts = html.split(/(<[^>]*>)/);
  let code = 0;
  for (let k = 0; k < parts.length; k++) {
    const part = parts[k]!;
    if (k % 2 === 1) {
      const tag = /^<(\/?)(pre|code|kbd)\b/i.exec(part);
      if (tag) code += tag[1] === '/' ? -1 : part.endsWith('/>') ? 0 : 1;
      continue;
    }
    if (part === '' || /^[\x20-\x25\x27-\x7e\t\n\r]*$/.test(part)) continue;
    parts[k] = markRun(part, code > 0);
  }
  return parts.join('');
}

/** The named references read back before marking: the escapes, and the ones that write a space or an invisible. */
const TEXT_REFERENCES: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', shy: '\u00ad', zwnj: '\u200c', zwj: '\u200d',
  lrm: '\u200e', rlm: '\u200f', ZeroWidthSpace: '\u200b', NoBreak: '\u2060',
};

/** One text run of sanitised HTML, marked: a reference this does not read back stays as written, for the page to read. */
function markRun(run: string, inCode: boolean): string {
  const pieces = run.split(/(&(?:#[0-9]{1,7}|#[xX][0-9a-fA-F]{1,6}|[A-Za-z][A-Za-z0-9]{1,31});)/);
  let out = '';
  let text = '';
  for (let i = 0; i < pieces.length; i++) {
    const piece = pieces[i]!;
    if (i % 2 === 0) {
      text += piece;
      continue;
    }
    const body = piece.slice(1, -1);
    let read: string | undefined;
    if (body[0] === '#') {
      const cp = body[1] === 'x' || body[1] === 'X' ? Number.parseInt(body.slice(2), 16) : Number.parseInt(body.slice(1), 10);
      if (cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff)) read = String.fromCodePoint(cp);
    } else read = own(TEXT_REFERENCES, body);
    if (read !== undefined) text += read;
    else {
      out += markInvisibles(text, { inCode, sourceStart: 1 }) + piece;
      text = '';
    }
  }
  return out + markInvisibles(text, { inCode, sourceStart: 1 });
}

export interface RowOptions {
  /** The file's path: inner documents are parsed under `<path>#derived@<start>`. */
  readonly path: string;
  /** The 1-based line of a byte, for the places a row names (a value not shown, its line a Jump to source). */
  readonly lineOf?: (byte: number) => number;
  /** The allow-list for an agent's Markdown. The default, whatever the file's trust: a session is never trusted HTML. */
  readonly policy?: Policy;
}

/** A leaf as a block: an agent's Markdown, or plain text whose line breaks are kept. */
export function leafHtml(leaf: DerivedText, opts: RowOptions): string {
  if (leaf.syntax === 'markdown') {
    return `<div class="marxy-derived-markdown" ${range(leaf)}>${innerMarkdownHtml(opts.path, leaf, opts.policy ?? DEFAULT_POLICY)}</div>`;
  }
  return `<p class="marxy-derived-plain" ${range(leaf)}>${plainTextHtml(leaf.value, leaf.replaced)}</p>`;
}

/** The text of a tool's result: its output leaves, in order, joined by a newline. */
export function toolOutput(tool: DerivedTool): string {
  return tool.children.filter((c) => c.role === 'tool-output').map((c) => c.value).join('\n');
}

const lineCountOf = (text: string): number => (text === '' ? 0 : text.replace(/\n$/, '').split('\n').length);

/** The tool's name, or what stands for it: a result whose call is not in the turn. */
export function toolName(tool: DerivedTool): string {
  return tool.children.find((c) => c.role === 'tool-name')?.value ?? 'result';
}

/** The words on a tool's line after its name: the result's length, or why there is none, and what it does not show. */
export function toolSize(tool: DerivedTool): string {
  const lines = lineCountOf(toolOutput(tool));
  const size = !tool.answered ? 'no result' : lines === 0 ? 'no output' : plural(lines, 'line');
  const said = tool.failed ? `failed · ${size}` : size;
  return tool.unshown.length === 0 ? said : `${said} · ${plural(tool.unshown.length, 'value')} not shown`;
}

/** A value not set as text, shown as its bytes as written, under its key and what it is. */
function unshownValueHtml(u: UnshownValue, bytes: Uint8Array): string {
  const raw = utf8.decode(bytes.subarray(u.src.start, u.src.end));
  const label = `${u.key === undefined ? '' : `${u.key} · `}${u.what}, as written`;
  return `<div class="marxy-tool-input" ${range(u)}><span class="marxy-tool-key">${plainTextHtml(label)}</span>${boundedCodeHtml(raw)}</div>`;
}

const firstInput = (tool: DerivedTool): DerivedText | undefined => tool.children.find((c) => c.role === 'tool-input');

/** The first line of `text`, faint after the name of a fold; nothing when it is empty. */
function hintOf(text: string): string {
  const hint = text.split('\n', 1)[0]!;
  const short = hint.length > 72 ? `${hint.slice(0, 71)}…` : hint;
  return short === '' ? '' : `<span class="marxy-tool-hint">${plainTextHtml(short, [], { inCode: true })}</span>`;
}

/** One line of a tool at rest: its name, the first of its input, and the size of its result. */
export function toolLineHtml(tool: DerivedTool): string {
  const name = tool.orphan ? 'Tool result' : `Tool · ${plainTextHtml(toolName(tool), tool.children[0]?.replaced ?? [])}`;
  const input = firstInput(tool);
  return `${nameHtml(name, tool.orphan ? null : toolName(tool))}${input ? hintOf(input.value) : ''}<span class="marxy-tool-size">${toolSize(tool)}</span>`;
}

/** The name on a fold's line; `whole` is its tooltip, for a name the row is too narrow for. */
const nameHtml = (html: string, whole: string | null): string =>
  `<span class="marxy-tool-name"${whole === null ? '' : ` title="${escapeAttribute(labelInvisibles(whole.length > 400 ? `${whole.slice(0, 399)}…` : whole))}"`}>${html}</span>`;

/** The path or name a session gives for an attached file. */
const attachedName = (node: DerivedAttached): DerivedText => node.children[0]!;
const attachedText = (node: DerivedAttached): DerivedText | undefined => node.children.find((c) => c.role === 'attached-text');

/** The prompt an attachment holds, typed while the agent's calls were out; null for a file. */
export const attachedPrompt = (node: DerivedAttached): string | null =>
  node.children[0]!.role === 'attached-prompt' ? node.children.map((c) => c.value).join('\n\n') : null;
const MEANWHILE = 'You, meanwhile';

/** The words on an attached file's line after its name: the text it held, or why there is none. */
function attachedSize(node: DerivedAttached): string {
  const text = attachedText(node);
  if (text !== undefined) return plural(lineCountOf(text.value), 'line');
  return node.unshown.length === 0 ? 'text not kept' : `${node.unshown[0]!.what} not shown`;
}

/** An attached file at rest: its name, the folder it is in, and how much of it the session holds. */
export function attachedLineHtml(node: DerivedAttached): string {
  const prompt = attachedPrompt(node);
  if (prompt !== null) return `${nameHtml(MEANWHILE, null)}${hintOf(prompt)}<span class="marxy-tool-size">${plural(lineCountOf(prompt), 'line')}</span>`;
  const { value, replaced } = attachedName(node);
  const cut = Math.max(value.lastIndexOf('/'), value.lastIndexOf('\\')) + 1;
  const base = cut === value.length ? value : value.slice(cut);
  const from = cut === value.length ? 0 : cut;
  const folder = from === 0 ? '' : `<span class="marxy-tool-hint">${plainTextHtml(value.slice(0, from), replaced, { inCode: true })}</span>`;
  return `${nameHtml(`Attached · ${plainTextHtml(base, replaced, { start: from })}`, value)}${folder}<span class="marxy-tool-size">${plainTextHtml(attachedSize(node))}</span>`;
}

/** An attached file's body: its text in the code face, bounded, or what the session holds of it as written. */
export function attachedBodyHtml(node: DerivedAttached, bytes: Uint8Array): string {
  if (attachedPrompt(node) !== null) return [...node.children.map((c) => `<p class="marxy-derived-plain" ${range(c)}>${plainTextHtml(c.value, c.replaced)}</p>`), ...node.unshown.map((u) => unshownValueHtml(u, bytes))].join('');
  const name = attachedName(node);
  const text = attachedText(node);
  const key = `<span class="marxy-tool-key" ${range(name)}>${plainTextHtml(name.value, name.replaced)}</span>`;
  if (text === undefined) return `<div class="marxy-tool-input">${key}</div>${node.unshown.map((u) => unshownValueHtml(u, bytes)).join('')}`;
  return `<div class="marxy-tool-input" ${range(text)}>${key}${boundedCodeHtml(text.value, text.replaced)}</div>`;
}

/** The words on a thinking block's line. */
export function thinkingLine(thinking: DerivedThinking): string {
  const words = thinking.children.reduce((n, leaf) => n + (leaf.value.match(/\S+/g)?.length ?? 0), 0);
  return `Thinking · ${plural(words, 'word')}`;
}

/** Plain text in the code face, bounded: past `OUTPUT_BOUND.past` lines its head and tail with the count between as text. */
export function boundedCodeHtml(value: string, replaced: readonly number[] = []): string {
  const lines = value.split('\n');
  let at = 0;
  const shown: string[] = [];
  const omitted = (n: number, what: string): string => `<span class="marxy-tool-omitted">… ${plural(n, what)} omitted</span>`;
  const lineHtml = (text: string, start: number): string =>
    text.length > LINE_CHARS
      ? `${plainTextHtml(text.slice(0, LINE_CHARS), replaced, { inCode: true, start })}${omitted(text.length - LINE_CHARS, 'character')}`
      : plainTextHtml(text, replaced, { inCode: true, start });
  const bounded = lines.length > OUTPUT_BOUND.past;
  for (let k = 0; k < lines.length; k++) {
    const text = lines[k]!;
    if (bounded && k === OUTPUT_BOUND.head) shown.push(omitted(lines.length - OUTPUT_BOUND.head - OUTPUT_BOUND.tail, 'line'));
    if (!bounded || k < OUTPUT_BOUND.head || k >= lines.length - OUTPUT_BOUND.tail) shown.push(lineHtml(text, at));
    at += text.length + 1;
  }
  return `<pre class="marxy-tool-output"><code>${shown.join('\n')}</code></pre>`;
}

/**
 * A tool's body, made when it is first opened: each string of its input under its key, then each value it does not set as
 * text, as written, then its output, bounded.
 */
export function toolBodyHtml(tool: DerivedTool, bytes: Uint8Array): string {
  const unshown = tool.unshown.map((u) => unshownValueHtml(u, bytes)).join('');
  const inputs = tool.children
    .filter((c) => c.role === 'tool-input')
    .map((c) => `<div class="marxy-tool-input" ${range(c)}><span class="marxy-tool-key">${plainTextHtml(c.key ?? '')}</span>${boundedCodeHtml(c.value, c.replaced)}</div>`)
    .join('');
  const outputs = tool.children.filter((c) => c.role === 'tool-output');
  const output = outputs.length === 0 ? '' : `<div ${range({ src: { start: outputs[0]!.src.start, end: outputs[outputs.length - 1]!.src.end } })}>${boundedCodeHtml(toolOutput(tool), outputReplaced(outputs))}</div>`;
  return inputs + unshown + output;
}

/** The leaves' `replaced` offsets, moved to their place in `toolOutput`'s joined text. */
function outputReplaced(outputs: readonly DerivedText[]): number[] {
  const out: number[] = [];
  let at = 0;
  for (const leaf of outputs) {
    for (const r of leaf.replaced) out.push(at + r);
    at += leaf.value.length + 1;
  }
  return out;
}

/** A thinking block's body: its text, as an agent's Markdown is set. */
export function thinkingBodyHtml(thinking: DerivedThinking, opts: RowOptions): string {
  return thinking.children.map((leaf) => leafHtml(leaf, opts)).join('');
}

/** An unreadable line's body: its own bytes in the code face (U+FFFD for bytes that are not UTF-8, as Source shows them). */
export function unreadableBodyHtml(row: TranscriptUnreadable | TranscriptPending, bytes: Uint8Array): string {
  const text = utf8.decode(bytes.subarray(row.src.start, row.src.end)).replace(/\r?\n$/, '');
  return boundedCodeHtml(text);
}

/** A folded unit: one line that opens its body on a click (`aria-expanded`), the body made when it is first opened. */
const folded = (cls: string, node: { readonly src: { readonly start: number; readonly end: number } }, line: string, open: string | null): string =>
  `<div class="${cls}" ${range(node)}><button type="button" class="marxy-tool-line" aria-expanded="${open === null ? 'false' : 'true'}">${line}</button><div class="marxy-tool-body"${open === null ? ' hidden' : ''}>${open ?? ''}</div></div>`;

/** A root row at rest (`expanded` true: every fold open, as the golden shows it). */
export function rowHtml(row: TranscriptRow, bytes: Uint8Array, opts: RowOptions & { readonly expanded?: boolean }): string {
  const expanded = opts.expanded === true;
  if (row.type === 'unreadable') return folded('marxy-unreadable', row, `Unreadable line ${row.line.toLocaleString('en-US')}`, expanded ? unreadableBodyHtml(row, bytes) : null);
  if (row.type === 'pending') return `<p class="marxy-pending" ${range(row)}>Still being written · line ${row.line.toLocaleString('en-US')}</p>`;
  const parts: string[] = [
    `<section class="marxy-turn" data-marxy-turn="${row.speaker}" ${range(row)} tabindex="-1">`,
    `<h2 data-marxy-speaker="${SPEAKER_ATTR[row.speaker]}">${SPEAKER_LABEL[row.speaker]}</h2>`,
  ];
  for (const child of row.children) {
    if (child.type === 'derivedText') parts.push(leafHtml(child, opts));
    else if (child.type === 'tool') parts.push(folded('marxy-tool', child, toolLineHtml(child), expanded ? toolBodyHtml(child, bytes) : null));
    else if (child.type === 'attached') parts.push(folded('marxy-attached', child, attachedLineHtml(child), expanded ? attachedBodyHtml(child, bytes) : null));
    else parts.push(folded('marxy-thinking', child, thinkingLine(child), expanded ? thinkingBodyHtml(child, opts) : null));
  }
  if (row.unshown.length > 0) parts.push(unshownNoteHtml(row.unshown, opts.lineOf));
  parts.push('</section>');
  return parts.join('');
}

/** The words a turn ends with when its lines hold values it does not show: how many, what, and where. */
export function unshownNote(unshown: readonly UnshownValue[]): string {
  const kinds = [...new Set(unshown.map((u) => u.what))];
  return `${plural(unshown.length, 'value')} not shown: ${kinds.slice(0, 4).join(', ')}${kinds.length > 4 ? ', …' : ''}`;
}

function unshownNoteHtml(unshown: readonly UnshownValue[], lineOf?: (byte: number) => number): string {
  const jumps = unshown
    .slice(0, GROUP_LINES)
    .map((u) => `<button type="button" class="marxy-transcript-jump" ${range(u)}>${lineOf ? `line ${lineOf(u.src.start).toLocaleString('en-US')}` : 'source'}</button>`);
  return `<p class="marxy-derived-unshown">${plainTextHtml(unshownNote(unshown))} · ${jumps.join(' ')}</p>`;
}

// ---- the header line --------------------------------------------------------------------------------------------------

export interface DroppedGroup {
  readonly record: string;
  readonly known: boolean;
  /** Each line's 1-based number and its range. */
  readonly lines: readonly { readonly line: number; readonly start: number; readonly end: number }[];
}

export interface TranscriptCounts {
  readonly lines: number;
  readonly turns: number;
  /** Lines of a known type left out (bookkeeping, blank lines, messages with no text). */
  readonly notShown: number;
  /** Lines of a type the deriver does not know, left out and counted apart. */
  readonly unknown: number;
  readonly unreadable: number;
  readonly pending: boolean;
  /** The dropped lines by record type, known types first, then in order of first appearance. */
  readonly groups: readonly DroppedGroup[];
}

export function countsOf(tree: DerivedTranscript): TranscriptCounts {
  const groups = new Map<string, { record: string; known: boolean; lines: { line: number; start: number; end: number }[] }>();
  let notShown = 0;
  let unknown = 0;
  for (const d of tree.dropped) {
    if (d.known) notShown++;
    else unknown++;
    const key = `${d.known ? 'k' : 'u'}:${d.record}`;
    let g = groups.get(key);
    if (!g) {
      g = { record: d.record, known: d.known, lines: [] };
      groups.set(key, g);
    }
    g.lines.push({ line: d.line, start: d.src.start, end: d.src.end });
  }
  const ordered = [...groups.values()].sort((a, b) => Number(b.known) - Number(a.known));
  return {
    lines: tree.from.length,
    turns: tree.children.filter((c) => c.type === 'turn').length,
    notShown,
    unknown,
    unreadable: tree.children.filter((c) => c.type === 'unreadable').length,
    pending: tree.children.some((c) => c.type === 'pending'),
    groups: ordered,
  };
}

/** Line numbers a dropped group lists before it says how many more. */
export const GROUP_LINES = 40;

/**
 * The view's opening line, in the dek's style: what it was derived from and what it left out, each count
 * a button that unfolds its lines by record type, each line a Jump to source. `done` false: the file is still being read.
 */
export function headHtml(counts: TranscriptCounts, opts: { readonly done?: boolean; readonly sourceKey?: string } = {}): string {
  const bits: string[] = [`Derived from ${plural(counts.lines, 'line')} of JSONL${opts.done === false ? ' so far' : ''}`];
  if (counts.notShown > 0) bits.push(`<button type="button" class="marxy-transcript-count" data-marxy-dropped="known" aria-expanded="false">${counts.notShown.toLocaleString('en-US')} not shown</button>`);
  if (counts.unknown > 0) bits.push(`<button type="button" class="marxy-transcript-count" data-marxy-dropped="unknown" aria-expanded="false">${counts.unknown.toLocaleString('en-US')} of unknown type</button>`);
  if (counts.unreadable > 0) bits.push(plural(counts.unreadable, 'unreadable line'));
  bits.push(`Source ${escapeText(opts.sourceKey ?? '⌘E')}`);
  const list = (known: boolean): string => {
    const items = counts.groups
      .filter((g) => g.known === known)
      .map((g) => {
        const shown = g.lines.slice(0, GROUP_LINES).map((l) => `<button type="button" class="marxy-transcript-jump" data-marxy-s="${l.start}" data-marxy-e="${l.end}">${l.line.toLocaleString('en-US')}</button>`);
        const more = g.lines.length > GROUP_LINES ? ` <span>and ${(g.lines.length - GROUP_LINES).toLocaleString('en-US')} more</span>` : '';
        return `<li><span class="marxy-transcript-record">${plainTextHtml(g.record.length > 60 ? `${g.record.slice(0, 59)}…` : g.record)}</span> · ${plural(g.lines.length, 'line')}: ${shown.join(' ')}${more}</li>`;
      });
    return items.length === 0 ? '' : `<ul class="marxy-transcript-dropped" data-marxy-dropped="${known ? 'known' : 'unknown'}" hidden>${items.join('')}</ul>`;
  };
  return `<p class="marxy-transcript-head">${bits.join(' · ')}</p>${list(true)}${list(false)}`;
}

/** The whole view as HTML, every fold open: what the derived golden holds. */
export function renderTranscriptHtml(tree: DerivedTranscript, bytes: Uint8Array, opts: RowOptions): string {
  const lineOf = (byte: number): number => {
    let lo = 0;
    let hi = tree.from.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (tree.from[mid]!.start <= byte) lo = mid;
      else hi = mid - 1;
    }
    return lo + 1;
  };
  const rows = tree.children.map((row) => rowHtml(row, bytes, { lineOf, ...opts, expanded: true }));
  return `<div data-marxy-derived="jsonl-transcript">${headHtml(countsOf(tree))}\n${rows.join('\n')}\n</div>`;
}

// ---- what the copy verbs take ---------------------------------------------------------------------------------------------

/** The text of one child of a turn as shown: a leaf's value; a folded unit its line, and its text too when it is open. */
function childText(child: DerivedTurn['children'][number], isOpen: (node: DerivedTool | DerivedThinking | DerivedAttached) => boolean): string {
  if (child.type === 'derivedText') return child.value;
  if (child.type === 'tool') {
    const line = `${child.orphan ? 'Tool result' : `Tool · ${toolName(child)}`} · ${toolSize(child)}`;
    if (!isOpen(child)) return line;
    const inputs = child.children.filter((c) => c.role === 'tool-input').map((c) => `${c.key ?? ''}: ${c.value}`);
    return [line, ...inputs, toolOutput(child)].filter((s) => s !== '').join('\n');
  }
  if (child.type === 'attached') {
    // Your own words are copied whole, folded or not.
    const prompt = attachedPrompt(child);
    if (prompt !== null) return `${MEANWHILE}: ${prompt}`;
    const line = `Attached · ${attachedName(child).value} · ${attachedSize(child)}`;
    return isOpen(child) ? [line, attachedText(child)?.value ?? ''].filter((s) => s !== '').join('\n') : line;
  }
  const line = thinkingLine(child);
  return isOpen(child) ? [line, ...child.children.map((c) => c.value)].join('\n') : line;
}

/** `copy-turn`: a turn's text as shown, without its label. */
export function turnText(turn: DerivedTurn, isOpen: (node: DerivedTool | DerivedThinking | DerivedAttached) => boolean = () => false): string {
  const parts = turn.children.map((c) => childText(c, isOpen));
  if (turn.unshown.length > 0) parts.push(unshownNote(turn.unshown));
  return parts.join('\n\n');
}

/** `copy-user-prompts`: every prompt of yours, in order, a blank line between. */
export function userPrompts(tree: DerivedTranscript): string {
  return tree.children
    .flatMap((t) => (t.type !== 'turn' ? [] : t.speaker === 'you' ? [t.children.filter((c): c is DerivedText => c.type === 'derivedText').map((c) => c.value).join('\n\n')] : t.children.map((c) => (c.type === 'attached' ? attachedPrompt(c) : null)).filter((p) => p !== null)))
    .join('\n\n');
}

/** *Source lines (JSONL)*: the exact bytes of every whole line `node` came from, in order. */
export function sourceLinesOf(tree: DerivedTranscript, bytes: Uint8Array, node: { readonly from: readonly { readonly start: number; readonly end: number }[] }): Uint8Array {
  const lines = tree.from;
  const picked = new Set<number>();
  const lineAt = (at: number): number => {
    let lo = 0;
    let hi = lines.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (lines[mid]!.start <= at) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  };
  for (const r of node.from) for (let k = lineAt(r.start); k <= lineAt(Math.max(r.start, r.end - 1)); k++) picked.add(k);
  const order = [...picked].sort((a, b) => a - b);
  const total = order.reduce((n, k) => n + lines[k]!.end - lines[k]!.start, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const k of order) {
    out.set(bytes.subarray(lines[k]!.start, lines[k]!.end), at);
    at += lines[k]!.end - lines[k]!.start;
  }
  return out;
}

