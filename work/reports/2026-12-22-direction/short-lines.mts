// How often the line breaker sets a paragraph worse than an engine's own wrapping would, over the Markdown agents wrote in
// this repository and over the bundled reading pieces, as the breaker stands and with one line of it changed: badness that
// goes on growing past TeX's cap of 10,000. Under the cap every line shorter than about two thirds of the measure costs the
// same, so the breaker is as happy with two words on a line as with twenty.
//
// Widths come from the bundled faces' own advances, without kerning, at 20 px and a 66-character measure; a paragraph with
// a piece wider than the measure is left out (the app sets those another way). Run from the root:
//   node --experimental-strip-types work/reports/2026-12-22-direction/short-lines.mts
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFont } from '../../../packages/typeset/scripts/font-metrics.mjs';

type Token = { kind: 'piece'; width: number } | { kind: 'space'; width: number; fontSize: number } | { kind: 'dash' } | { kind: 'hyphen'; width: number };
type Break = (tokens: Token[]) => { after: readonly number[]; overfull: boolean };

const root = resolve(import.meta.dirname, '../../..');
const load = (path: string): Promise<any> => import(pathToFileURL(path).href);
const { hyphenateEnUS } = await load(join(root, 'packages/typeset/node_modules/justif/dist/hyphenate/en-us.js'));
const source = readFileSync(join(root, 'packages/typeset/src/ragged.ts'), 'utf8');
const uncapped = source.replace('return Math.min(INF_BAD, 100 * (shortfall / stretch) ** 3);', 'return 100 * (shortfall / stretch) ** 3;');
if (uncapped === source) throw new Error('the capped line is not there: has it been mended?');
const copy = join(mkdtempSync(join(tmpdir(), 'short-lines-')), 'ragged.ts');
writeFileSync(copy, uncapped);

const SIZE = 20, CODE = 0.86 * SIZE, MEASURE = 66 * 0.463 * SIZE;
const text = readFont(join(root, 'fonts/literata/Literata[opsz,wght].ttf')), mono = readFont(join(root, 'fonts/jetbrains-mono/JetBrainsMono[wght].ttf'));
const SPACE = text.advanceOf(0x20) * SIZE, HYPHEN = text.advanceOf(0x2d) * SIZE;

/** The block text of a Markdown file, without code blocks, tables, headings and raw HTML. */
function paragraphs(markdown: string): string[] {
  const out: string[] = []; let held: string[] = [], fenced = false;
  const flush = () => { if (held.length) out.push(held.join(' ')); held = []; };
  for (const raw of markdown.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.replace(/^\s*>\s?/, '');
    if (/^\s{0,3}(```|~~~)/.test(line)) { flush(); fenced = !fenced; continue; }
    if (fenced) continue;
    if (line.trim() === '' || /^\s{0,3}(#{1,6}\s|\||<[a-zA-Z/!]|([-*_]\s*){3,}$)/.test(line)) { flush(); continue; }
    const item = /^\s{0,8}(?:[-*+]|\d{1,9}[.)])\s+(.*)$/.exec(line);
    if (item) flush();
    held.push(item ? item[1]! : line.trim());
  }
  flush();
  return out;
}

/** What the measure step would hand the breaker: words split at their hyphenation points, code spans unbroken. */
function tokens(paragraph: string): Token[] {
  const t = paragraph.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\*\*|__|~~/g, '').replace(/\s+/g, ' ').trim();
  const out: Token[] = []; let width = 0, open = false;
  const close = () => { if (open) out.push({ kind: 'piece', width }); width = 0; open = false; };
  const add = (w: number) => { width += w; open = true; };
  for (let i = 0; i < t.length;) {
    if (t[i] === '`') { const end = t.indexOf('`', i + 1); if (end > i) { add(mono.widthOf(t.slice(i + 1, end)) * CODE); i = end + 1; continue; } }
    if (t[i] === ' ') { close(); out.push({ kind: 'space', width: SPACE, fontSize: SIZE }); i++; continue; }
    let j = i + 1; while (j < t.length && t[j] !== ' ' && t[j] !== '`') j++;
    const word = t.slice(i, j), m = /^([^\p{L}]*)(\p{L}{6,})(.*)$/u.exec(word);
    if (m && !/[\d/]/.test(word)) hyphenateEnUS(m[2]).forEach((part: string, k: number, all: string[]) => { if (k) { close(); out.push({ kind: 'hyphen', width: HYPHEN }); } add(text.widthOf((k ? '' : m[1]) + part + (k === all.length - 1 ? m[3] : '')) * SIZE); });
    else word.split(/(?<=[-–—])/).forEach((part, k) => { if (k) { close(); out.push({ kind: 'dash' }); } add(text.widthOf(part) * SIZE); });
    i = j;
  }
  close();
  return out;
}

const widthOf = (t: Token) => (t.kind === 'piece' || t.kind === 'space' ? t.width : 0);
/** How much of the measure each line but the last leaves empty. */
function empty(tk: Token[], after: readonly number[]): number[] {
  let start = 0;
  return after.map((end) => { let w = 0; for (let i = start; i < end; i++) w += widthOf(tk[i]!); if (tk[end]!.kind === 'hyphen') w += HYPHEN; start = end + 1; return 1 - w / MEASURE; });
}

/** An engine's wrapping: as many words as fit, no hyphens. */
function firstFit(tk: Token[]): number[] {
  const after: number[] = []; let w = 0, last = -1, at = 0;
  tk.forEach((t, i) => {
    if (t.kind === 'space' || t.kind === 'dash') { last = i; at = w; w += widthOf(t); return; }
    if (t.kind === 'piece' && w + t.width > MEASURE && last > (after.at(-1) ?? -1)) { after.push(last); w -= at + widthOf(tk[last]!); }
    w += widthOf(t);
  });
  return after;
}

const listed = (...paths: string[]) => execFileSync('git', ['-C', root, 'ls-files', ...paths], { encoding: 'utf8', maxBuffer: 1 << 28 }).split('\n')
  .filter((f) => f.endsWith('.md') && !f.includes('/sources/') && existsSync(join(root, f)) && readFileSync(join(root, f)).length < 200_000);
const sets = { 'agent-written (docs, work, .claude)': listed('docs/*.md', '.claude', 'work'), 'bundled reading pieces': listed('apps/desktop/src/commonplace') };
const asIs = (await load(join(root, 'packages/typeset/src/ragged.ts'))).breakRagged, mended = (await load(copy)).breakRagged;

for (const [name, files] of Object.entries(sets)) {
  const all = files.flatMap((f) => paragraphs(readFileSync(join(root, f), 'utf8')).map((p) => ({ f, tk: tokens(p) }))).filter(({ tk }) => tk.length > 2);
  for (const [which, run] of [['as it stands', (t) => asIs(t, MEASURE, SIZE)], ['uncapped', (t) => mended(t, MEASURE, SIZE)]] as [string, Break][]) {
    let set = 0, worse = 0, half = 0, changed = 0;
    for (const { tk } of all) {
      const r = run(tk);
      if (r.overfull || r.after.length < 2) continue;
      const lines = empty(tk, r.after);
      set++;
      half += lines.filter((x) => x > 0.5).length;
      if (Math.max(...lines) > Math.max(...empty(tk, firstFit(tk))) + 0.15) worse++;
      if (r.after.join() !== asIs(tk, MEASURE, SIZE).after.join()) changed++;
    }
    console.log(`${name}, ${which}: ${set} paragraphs of three lines or more; ${worse} (${((100 * worse) / set).toFixed(1)}%) with a line 15 points shorter than first fit's shortest; ${half} lines over half empty; ${changed} set differently`);
  }
}
