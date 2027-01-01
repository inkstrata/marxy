// The headings of a document as it is typed in Source, before the store has the typing: the store's own headings, each where
// the typing moved it, and the typed ones among them. Only the blocks typed in are parsed. Pure: no DOM.
import { changedBlocks, type Document, type Frontmatter } from '@marxy/core';
import { asOne, NOTHING, thenAll, type Place, type Splice } from '../drafts/patch.ts';
import { headingsOf, type HeadingMark } from './address.ts';

/** A heading of the typed text. `held` is the same heading as the store has it, a number in its list; null for one it does not have. */
export interface TypedHeading extends HeadingMark {
  readonly held: number | null;
}

/** The most bytes parsed for one place typed in. A place that needs more (a fence opened high in a file, a list of hundreds of rows) is not told. */
const PARSE_MAX = 32 * 1024;
/** Places closer than this are looked at as one, and past this many none is told: a replace over a whole file. */
const NEAR = 1024;
const PLACES_MAX = 16;

type Changed = NonNullable<ReturnType<typeof changedBlocks>>;
type Look = { readonly place: Place; readonly changed: Changed };

const sameText = (a: Uint8Array, b: Uint8Array): boolean => a.length === b.length && a.every((byte, i) => byte === b[i]);

/** What the places typed do to the blocks of `ast`, in order and apart; null when one cannot be told. `before` is the answer to an earlier ask. */
function looksOf(ast: Document, bytes: Uint8Array, splices: readonly Splice[], before: readonly Look[]): Look[] | null {
  const near: Place[] = [];
  for (const place of thenAll(NOTHING, bytes, splices)) {
    const last = near.at(-1);
    if (last && place.from - last.to < NEAR) near[near.length - 1] = asOne([last, place], bytes)!;
    else near.push(place);
    if (near.length > PLACES_MAX) return null;
  }
  const out: Look[] = [];
  for (let place of near) {
    for (;;) {
      const { from, to, text } = place;
      if (text.length > PARSE_MAX) return null;
      const held = before.find((l) => l.place.from === from && l.place.to === to && sameText(l.place.text, text));
      const changed = held?.changed ?? changedBlocks(ast, bytes, { start: from, end: to, text }, { file: ast.path }, PARSE_MAX);
      if (changed === null) return null;
      // Two places whose blocks meet are one place: each was looked at as if the other were not typed.
      const last = out.at(-1);
      if (!last || last.changed.until <= changed.kept) {
        out.push({ place, changed });
        break;
      }
      out.pop();
      place = asOne([last.place, place], bytes)!;
    }
  }
  return out;
}

/** The first of `headings` that starts at or after `at`, from number `i` on. */
const from = (headings: readonly HeadingMark[], i: number, at: number): number => {
  while (i < headings.length && headings[i]!.start < at) i++;
  return i;
};

const matterOf = (blocks: Document['children']): Frontmatter | undefined => (blocks[0]?.type === 'frontmatter' ? blocks[0] : undefined);

const same = (a: HeadingMark, b: HeadingMark): boolean => a.level === b.level && a.text === b.text;

function headingsWith(ast: Document, looks: readonly Look[]): readonly TypedHeading[] | null {
  const held = headingsOf(ast);
  const matter = matterOf(ast.children);
  const out: TypedHeading[] = [];
  let i = 0;
  let moved = 0;
  const upTo = (at: number): void => {
    for (const end = from(held, i, at); i < end; i++) out.push({ ...held[i]!, start: held[i]!.start + moved, held: i });
  };
  const startOf = (block: number): number => (block < ast.children.length ? ast.children[block]!.src.start : Infinity);
  for (const { changed } of looks) {
    upTo(startOf(changed.kept));
    if (changed.kept === 0 && matterOf(changed.blocks)?.value !== matter?.value) return null;
    // The front matter as it was: its title too.
    if (matter) upTo(matter.src.end);
    const until = from(held, i, startOf(changed.until));
    const was = held.slice(i, until);
    const now = headingsOf({ ...ast, children: changed.blocks.filter((b) => b.type !== 'frontmatter') });
    // A title in the front matter stands for a first-level heading only while there is none.
    if (matter && was.some((h) => h.level === 1) !== now.some((h) => h.level === 1)) return null;
    let head = 0;
    while (head < Math.min(was.length, now.length) && same(was[head]!, now[head]!)) head++;
    let tail = 0;
    while (tail < Math.min(was.length, now.length) - head && same(was[was.length - 1 - tail]!, now[now.length - 1 - tail]!)) tail++;
    now.forEach((h, n) => {
      const there = n < head ? i + n : n >= now.length - tail ? until - (now.length - n) : null;
      out.push({ ...h, start: h.start + moved, held: there });
    });
    i = until;
    moved += changed.delta;
  }
  upTo(Infinity);
  return out;
}

const memo = new WeakMap<Document, { readonly text: object; readonly looks: readonly Look[]; readonly headings: readonly TypedHeading[] | null }>();

/**
 * The headings of `bytes`, whose parse is `ast`, with `splices` typed over them; null when they cannot be told for the little
 * parsed here. Worked out once for each `text`, the editor's own document; a place typed in before it and left is not looked at again.
 */
export function typedHeadings(ast: Document, bytes: Uint8Array, splices: readonly Splice[], text: object): readonly TypedHeading[] | null {
  const last = memo.get(ast);
  if (last?.text === text) return last.headings;
  const looks = looksOf(ast, bytes, splices, last?.looks ?? []);
  const headings = looks && headingsWith(ast, looks);
  memo.set(ast, { text, looks: looks ?? last?.looks ?? [], headings });
  return headings;
}
