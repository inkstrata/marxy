// The pane head as an address: the folders from the place the file is in down to it, and the chain of
// headings the reading line is under, with each step's siblings. Pure: no DOM; the head draws what this says.
import { outlineFrom, pathRoot, type Document } from '@marxy/core';

/** A heading by where it starts. `level` 1 is the outermost. */
export interface HeadingMark {
  readonly level: number;
  readonly text: string;
  readonly start: number;
}

const headingCache = new WeakMap<Document, HeadingMark[]>();

/** The document's headings by where they start, read once per parse. */
export function headingsOf(ast: Document | null | undefined): readonly HeadingMark[] {
  if (!ast) return [];
  let marks = headingCache.get(ast);
  if (!marks) {
    marks = outlineFrom(ast)
      .map((e) => ({ level: e.level, text: e.text, start: e.src.start }))
      .sort((a, b) => a.start - b.start);
    headingCache.set(ast, marks);
  }
  return marks;
}

/** Each heading by its words, its level and the headings it stands under; one lone title over everything is left out. */
function pathKeys(rows: readonly Pick<HeadingMark, 'level' | 'text'>[], titled: boolean): string[] {
  const above: { level: number; key: string }[] = [];
  return rows.map(({ level, text }) => {
    while (above.length > 0 && above[above.length - 1]!.level >= level) above.pop();
    const key = JSON.stringify([above[above.length - 1]?.key ?? '', level, text]);
    if (!(titled && level === 1)) above.push({ level, key });
    return key;
  });
}

/** Past this many pairs of headings the two documents are not lined up: only a heading alone under its own is found. */
const PAIRS_MAX = 25_000_000;

/**
 * The heading at `at` of `was`, in `now`: the document may have been typed in since. Headings repeat (a changelog's), so
 * each is told by the headings it stands under, and the two documents are lined up to keep as many as can be kept. The
 * heading is found when every such line-up puts it in the same place. Otherwise none: another of its name must not be
 * taken for it.
 */
export function headingAgain<T extends Pick<HeadingMark, 'level' | 'text'>>(was: readonly T[], at: number, now: readonly T[]): T | undefined {
  if (!was[at]) return undefined;
  const lone = (rows: readonly T[]): boolean => rows.filter((r) => r.level === 1).length <= 1;
  const titled = lone(was) && lone(now);
  const a = pathKeys(was, titled);
  const b = pathKeys(now, titled);
  if (a.length === b.length && a.every((k, i) => k === b[i])) return now[at];
  const key = a[at]!;
  if (a.length * b.length > PAIRS_MAX) {
    const places = b.flatMap((k, i) => (k === key ? [i] : []));
    return places.length === 1 && a.filter((k) => k === key).length === 1 ? now[places[0]!] : undefined;
  }
  // The most headings kept above `at` within the first j of now, and below it from j on.
  let above = new Uint32Array(b.length + 1);
  for (let i = 0; i < at; i++) {
    const next = new Uint32Array(b.length + 1);
    for (let j = 0; j < b.length; j++) next[j + 1] = a[i] === b[j] ? above[j]! + 1 : Math.max(above[j + 1]!, next[j]!);
    above = next;
  }
  let below = new Uint32Array(b.length + 1);
  for (let i = a.length - 1; i > at; i--) {
    const next = new Uint32Array(b.length + 1);
    for (let j = b.length - 1; j >= 0; j--) next[j] = a[i] === b[j] ? below[j + 1]! + 1 : Math.max(below[j]!, next[j + 1]!);
    below = next;
  }
  let without = 0;
  for (let j = 0; j <= b.length; j++) without = Math.max(without, above[j]! + below[j]!);
  let most = without;
  let found: number[] = [];
  for (let j = 0; j < b.length; j++) {
    if (b[j] !== key) continue;
    const kept = above[j]! + 1 + below[j + 1]!;
    if (kept > most) {
      most = kept;
      found = [j];
    } else if (kept === most && kept > without) found.push(j);
  }
  return found.length === 1 ? now[found[0]!] : undefined;
}

/** What is said when `headingAgain` finds none. */
export const headingGone = (text: string): string => `§ ${text} is gone or can’t be told apart`;

/** One folder step of an address: its label and the folder it opens. */
export interface FolderStep {
  readonly label: string;
  readonly dir: string;
}

/** The index of the last heading starting at or before `at` (binary search), or -1. */
export function headingIndexAt(headings: readonly HeadingMark[], at: number): number {
  let lo = 0;
  let hi = headings.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (headings[mid]!.start <= at) {
      ans = mid;
      lo = mid + 1;
    } else hi = mid - 1;
  }
  return ans;
}

/** The headings whose sections hold byte `at`, outermost first: the last one before it, then each shallower one above. */
export function headingChain(headings: readonly HeadingMark[], at: number): number[] {
  const chain: number[] = [];
  let depth = Infinity;
  for (let i = headingIndexAt(headings, at); i >= 0; i--) {
    const level = headings[i]!.level;
    if (level >= depth) continue;
    chain.unshift(i);
    depth = level;
    if (level <= 1) break;
  }
  return chain;
}

/** The headings beside heading `i`: its own level, within the section that holds it. */
export function siblingHeadings(headings: readonly HeadingMark[], i: number): number[] {
  const level = headings[i]?.level;
  if (level === undefined) return [];
  let a = i;
  let b = i;
  while (a > 0 && headings[a - 1]!.level >= level) a--;
  while (b < headings.length - 1 && headings[b + 1]!.level >= level) b++;
  const out: number[] = [];
  for (let j = a; j <= b; j++) if (headings[j]!.level === level) out.push(j);
  return out;
}

const trimEnd = (p: string): string => (p.length > 1 ? p.replace(/[/\\]+$/, '') : p);

/**
 * The folders from the place (`roots`, the Library's) that holds `path` down to its own folder, the deepest place
 * first. A file in no place is addressed from its drive or `/`.
 */
export function folderSteps(path: string, roots: readonly string[]): FolderStep[] {
  const norm = path.replace(/\\/g, '/');
  const cut = norm.lastIndexOf('/');
  if (cut < 0) return [];
  const dir = norm.slice(0, cut) || '/';
  const root = roots
    .map((r) => trimEnd(r.replace(/\\/g, '/')))
    .filter((r) => dir === r || dir.startsWith(r.endsWith('/') ? r : `${r}/`))
    .sort((a, b) => b.length - a.length)[0];
  const steps: FolderStep[] = [];
  // A bare drive (`C:`) names that drive's current folder, not its root.
  const asDir = (d: string): string => (/^[A-Za-z]:$/.test(d) ? `${d}/` : d);
  if (root !== undefined) {
    steps.push({ label: root.slice(root.lastIndexOf('/') + 1) || root, dir: asDir(root) });
    const rest = dir.slice(root.length).split('/').filter(Boolean);
    let at = root;
    for (const part of rest) {
      at = `${at === '/' ? '' : at}/${part}`;
      steps.push({ label: part, dir: at });
    }
    return steps;
  }
  // The top is the drive, the UNC share (`//host/share`) or `/`.
  const top = pathRoot(dir) || '/';
  steps.push({ label: top, dir: asDir(top) });
  let at = top;
  for (const part of dir.slice(top === '/' ? 0 : top.length).split('/').filter(Boolean)) {
    at = `${at === '/' ? '' : at}/${part}`;
    steps.push({ label: part, dir: at });
  }
  return steps;
}
