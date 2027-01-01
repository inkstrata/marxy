// A heading a row or a menu named, found again at the press: the document may have been typed in since. Headings repeat (a
// changelog's `Changed`), so it is told by what its section says and by the headings it stands under. Another of its name
// must never be taken for it: every doubt is none, said in words, and the next press names what is there by then.
import { byteToUtf16, type Buffer } from '@marxy/core';
import { headingIndexAt, type HeadingMark } from './address.ts';

/** A document's headings, in order, and the text they stand in. */
export interface Headed<T extends HeadingMark> {
  readonly rows: readonly T[];
  readonly buffer: Pick<Buffer, 'text' | 'offsets'>;
}

/** A heading of the named one's level and words: its section as written, that section under the heading, and its path. */
interface Namesake {
  readonly at: number;
  /** Where the section starts and ends in the text, the blank lines after it left out. */
  readonly from: number;
  readonly to: number;
  readonly section: string;
  readonly body: string;
  /** The headings it stands under, by their levels and words; the same number for the same ones in either document. */
  readonly under: number;
  /** The heading that ends its section, by its level and words; empty at the end of the text. */
  readonly then: string;
}

type Two<V> = { readonly was: V; readonly now: V };

/** Where the line at `from` ends: a file's lines may end with LF, CR or both. */
function lineEnd(text: string, from: number): number {
  let at = from;
  // scale: along one line
  for (; at < text.length; at++) {
    const c = text.charCodeAt(at);
    if (c === 10 || c === 13) break;
  }
  return at;
}

/** What a section says under its heading; one that is only a quote's marks says nothing. */
const said = (under: string): string => (/[^\s>]/.test(under) ? under.trim() : '');

/** Heading number `at` of `doc` and its section: to the next heading of its level or higher, `next`, or the end. */
function sectionOf<T extends HeadingMark>({ rows, buffer }: Headed<T>, at: number, next: number, under: number): Namesake {
  const from = byteToUtf16(buffer, rows[at]!.start);
  const section = buffer.text.slice(from, next < rows.length ? byteToUtf16(buffer, rows[next]!.start) : undefined).trimEnd();
  const line = lineEnd(section, 0);
  const then = next < rows.length ? `${rows[next]!.level} ${rows[next]!.text}` : '';
  return { at, under, then, from, to: from + section.length, section, body: said(section.slice(line)) };
}

/** Where the section of heading `at` ends, as a heading's number: past the last one, the end of the text. */
function nextAt(rows: readonly HeadingMark[], at: number): number {
  let next = at + 1;
  while (next < rows.length && rows[next]!.level > rows[at]!.level) next++;
  return next;
}

/** The heading whose section is `text`, when that is the only copy of `text` in `doc`. */
function wholeCopy<T extends HeadingMark>(doc: Headed<T>, text: string): T | undefined {
  const from = doc.buffer.text.indexOf(text);
  if (from < 0 || doc.buffer.text.indexOf(text, from + 1) >= 0) return undefined;
  const at = headingIndexAt(doc.rows, doc.buffer.offsets.at(from));
  return at >= 0 && sectionOf(doc, at, nextAt(doc.rows, at), -1).section === text ? doc.rows[at] : undefined;
}

/**
 * Where the change to the text lies, in each document's headings: sections that end at `top` or before stand in the text
 * the two begin with, and headings from `end` on in the text they end with.
 */
function untouched<T extends HeadingMark>(was: Headed<T>, now: Headed<T>): Two<{ readonly top: number; readonly end: number }> {
  const a = was.buffer.text;
  const b = now.buffer.text;
  const most = Math.min(a.length, b.length);
  const STEP = 4096;
  let head = 0;
  while (head + STEP <= most && a.slice(head, head + STEP) === b.slice(head, head + STEP)) head += STEP;
  while (head < most && a.charCodeAt(head) === b.charCodeAt(head)) head++;
  let tail = 0;
  while (head + tail + STEP <= most && a.slice(a.length - tail - STEP, a.length - tail) === b.slice(b.length - tail - STEP, b.length - tail)) tail += STEP;
  while (head + tail < most && a.charCodeAt(a.length - 1 - tail) === b.charCodeAt(b.length - 1 - tail)) tail++;
  const reach = ({ rows, buffer: { text, offsets } }: Headed<T>): { readonly top: number; readonly end: number } => ({
    top: headingIndexAt(rows, offsets.at(head) - 1),
    end: headingIndexAt(rows, offsets.at(text.length - tail) - 1) + 1,
  });
  return { was: reach(was), now: reach(now) };
}

/** Where a heading of the named one's level and words stands: its number, the heading that ends its section, and its path. */
type Place = Pick<Namesake, 'at' | 'under'> & { next: number };

/** The headings of `named`'s level and words. `paths` numbers the headings above; `titled` leaves out the one title over all. */
function placesOf(rows: readonly HeadingMark[], named: HeadingMark, paths: Map<string, number>, titled: boolean): Place[] {
  const found: Place[] = [];
  const above: { readonly level: number; readonly path: number }[] = [];
  let open: Place | null = null;
  for (let at = 0; at < rows.length; at++) {
    const { level, text } = rows[at]!;
    while (above.length > 0 && above[above.length - 1]!.level >= level) above.pop();
    const under = above[above.length - 1]?.path ?? -1;
    if (open && level <= named.level) {
      open.next = at;
      open = null;
    }
    if (level === named.level && text === named.text) found.push((open = { at, under, next: rows.length }));
    if (titled && level === 1) continue;
    const key = `${under} ${level} ${text}`;
    const path = paths.get(key) ?? paths.size;
    paths.set(key, path);
    above.push({ level, path });
  }
  return found;
}

/** Past this many headings of one name in what changed, none is told: reading them all would hold the press up. */
const NAMESAKES_MAX = 1_500;

/** The namesakes of both documents by `key`. */
function grouped(both: Two<readonly Namesake[]>, key: (n: Namesake) => string | number): Two<Namesake[]>[] {
  const groups = new Map<string | number, Two<Namesake[]>>();
  for (const side of ['was', 'now'] as const) {
    for (const n of both[side]) {
      let group = groups.get(key(n));
      if (!group) groups.set(key(n), (group = { was: [], now: [] }));
      group[side].push(n);
    }
  }
  return [...groups.values()];
}

/** Calls `see` with each line of `text` that says something, trimmed, and where it starts, until it answers false. */
function eachLine(text: string, see: (line: string, at: number) => boolean | void): void {
  for (let from = 0; from < text.length; ) {
    const end = lineEnd(text, from);
    const line = text.slice(from, end).trim();
    if (line !== '' && see(line, from) === false) return;
    from = end + 1;
  }
}

/** Whether `b` is `a` with something typed in at one place. */
function holds(a: string, b: string): boolean {
  if (b.length < a.length) return false;
  let head = 0;
  while (head < a.length && a.charCodeAt(head) === b.charCodeAt(head)) head++;
  return b.endsWith(a.slice(head));
}

/** Whether `body` stands in `text` outside the section `own`. */
const elsewhere = (text: string, body: string, own: Namesake): boolean => text.slice(0, own.from).includes(body) || text.slice(own.to).includes(body);

/** The first lines of a section are enough to know it by: the title's is the whole file. */
const LINES_MAX = 2_000;

/**
 * How much of what only `named` said, 0 to 1, now stands in each of `left` and nowhere else: by whole lines, so typing in
 * several places leaves it told. A line the document had elsewhere tells nothing, and one now in two places is lost.
 */
function kept(named: Namesake, was: string, left: readonly Namesake[], now: string): number[] {
  /** The lines only `named` had, and which of `left` has each now: -1 for none of them, or for two places. */
  const own = new Map<string, number | undefined>();
  let read = 0;
  eachLine(named.body, (line) => {
    // The headings in it are the ones every release has.
    if (!line.startsWith('#')) own.set(line, undefined);
    return ++read < LINES_MAX;
  });
  // Most lines are told from all of these by their length, which costs no hash.
  const lengths = new Set([...own.keys()].map((line) => line.length));
  const strike = (line: string): boolean => {
    if (lengths.has(line.length)) own.delete(line);
    return own.size > 0;
  };
  eachLine(was.slice(0, named.from), strike);
  if (own.size > 0) eachLine(was.slice(named.to), strike);
  const share = left.map(() => 0);
  if (own.size === 0) return share;
  let i = 0;
  eachLine(now, (line, at) => {
    while (i < left.length && left[i]!.to <= at) i++;
    if (!lengths.has(line.length) || !own.has(line)) return;
    const where = i < left.length && left[i]!.from <= at ? i : -1;
    own.set(line, (own.get(line) ?? where) === where ? where : -1);
  });
  let whole = 0;
  for (const [line, where] of own) {
    whole += line.length;
    if (where !== undefined && where >= 0) share[where]! += line.length;
  }
  return share.map((n) => n / whole);
}

/** Of what only a section said, this much is still there when it was typed in where it stood; under other headings, all of it. */
const ENOUGH = 2 / 3;

/**
 * Which of `now`, the namesakes nothing else accounts for, is `named` with its section typed in: the one that has what only
 * `named` said. `texts` are the two documents'.
 */
function typedIn(named: Namesake, was: readonly Namesake[], now: readonly Namesake[], texts: Two<string>): Namesake | undefined {
  const only = now.length === 1 && was.length === 1 ? now[0]! : undefined;
  if (only?.under === named.under && only.then === named.then && holds(named.body, only.body)) return only;
  // An empty section is told by nothing but its place.
  if (named.body === '') return undefined;
  let found: Namesake | undefined;
  const whole = now.filter((n) => holds(named.body, n.body));
  if (whole.length === 1 && !elsewhere(texts.was, named.body, named) && !elsewhere(texts.now, named.body, whole[0]!)) found = whole[0]!;
  else {
    const shares = kept(named, texts.was, now, texts.now);
    const enough = now.filter((n, i) => shares[i]! >= (n.under === named.under ? ENOUGH : 1));
    if (enough.length === 1) found = enough[0]!;
  }
  // Under other headings, the one after it is the same still.
  if (found && found.under !== named.under && found.then !== named.then) return undefined;
  if (!found) return undefined;
  // Another stands where it stood: a release renamed, and a new one typed under its old name.
  if (found.under !== named.under && now.some((n) => n.under === named.under)) return undefined;
  // The heading between two taken out, so both are in one: it is neither.
  const { body } = found;
  const i = was.indexOf(named);
  return [was[i - 1], was[i + 1]].some((n) => n && n.body !== '' && body.includes(n.body)) ? undefined : found;
}

/**
 * The heading at `at` of `was`, in `now`; undefined when it is gone, or when it might be another of its words.
 * One whose section is as it was, word for word, is found wherever it went. Of several that say the same, or say nothing,
 * the headings above tell which. One whose section was typed in is told by what is left of it.
 * The two texts are gone through a few times at most, whatever changed, and not at all when they are the same.
 */
export function headingAgain<T extends HeadingMark>(was: Headed<T>, at: number, now: Headed<T>): T | undefined {
  const mark = was.rows[at];
  if (!mark) return undefined;
  if (was.buffer.text === now.buffer.text) return now.rows[at];
  const { section, body } = sectionOf(was, at, nextAt(was.rows, at), -1);
  const same = body === '' || !wholeCopy(was, section) ? undefined : wholeCopy(now, section);
  if (same?.level === mark.level && same.text === mark.text) return same;

  const lone = ({ rows }: Headed<T>): boolean => rows.filter((r) => r.level === 1).length <= 1;
  const titled = lone(was) && lone(now);
  const paths = new Map<string, number>();
  const before = placesOf(was.rows, mark, paths, titled);
  const after = placesOf(now.rows, mark, paths, titled);
  // Those no change reached, under the same headings, are as far from the top as they were, or from the end.
  const aside = untouched(was, now);
  const most = Math.min(before.length, after.length);
  const fromEnd = ({ rows, buffer }: Headed<T>, n: Place): number => buffer.offsets.byteLength - rows[n.at]!.start;
  let top = 0;
  for (; top < most; top++) {
    const [a, b] = [before[top]!, after[top]!];
    if (a.next > aside.was.top || b.next > aside.now.top || was.rows[a.at]!.start !== now.rows[b.at]!.start) break;
  }
  let end = 0;
  for (; top + end < most; end++) {
    const [a, b] = [before[before.length - 1 - end]!, after[after.length - 1 - end]!];
    if (a.at < aside.was.end || b.at < aside.now.end || a.under !== b.under || fromEnd(was, a) !== fromEnd(now, b)) break;
  }
  const reached = { was: before.slice(top, before.length - end), now: after.slice(top, after.length - end) };
  const place = before.findIndex((n) => n.at === at);
  if (place < top || place >= before.length - end) {
    if (body === '' && reached.was.length + reached.now.length > 0) return undefined;
    return now.rows[after[place < top ? place : after.length - (before.length - place)]!.at];
  }
  if (reached.was.length > NAMESAKES_MAX || reached.now.length > NAMESAKES_MAX) return undefined;
  const all = {
    was: reached.was.map((n) => sectionOf(was, n.at, n.next, n.under)),
    now: reached.now.map((n) => sectionOf(now, n.at, n.next, n.under)),
  };
  const named = all.was[place - top]!;

  const pairs: Two<Namesake>[] = [];
  const left: Two<Namesake[]> = { was: [], now: [] };
  const oneEach = ({ was: a, now: b }: Two<Namesake[]>): boolean => a.length === 1 && b.length === 1 && a[0]!.body !== '';
  let sure = false;
  for (const alike of grouped(all, (n) => n.section)) {
    for (const some of oneEach(alike) ? [alike] : grouped(alike, (n) => n.under)) {
      if (oneEach(some) && some.was[0] === named) sure = true;
      if (some.was.length === some.now.length) some.was.forEach((n, i) => pairs.push({ was: n, now: some.now[i]! }));
      else for (const side of ['was', 'now'] as const) for (const n of some[side]) left[side].push(n);
    }
  }
  const pair = pairs.find((p) => p.was === named);
  // Several alike are told apart by their order alone, and an empty one by its place: only while no other came or went.
  if (pair) return sure || (left.was.length === 0 && left.now.length === 0) ? now.rows[pair.now.at] : undefined;
  const found = typedIn(named, left.was, left.now, { was: was.buffer.text, now: now.buffer.text });
  if (!found || pairs.some((p) => p.was.at < at !== p.now.at < found.at)) return undefined;
  return now.rows[found.at];
}

/** What is said when `headingAgain` finds none. */
export const headingGone = (text: string): string => `§ ${text} is gone or can’t be told apart`;
