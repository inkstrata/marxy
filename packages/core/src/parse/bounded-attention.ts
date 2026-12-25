// Emphasis and strikethrough with a bounded resolver.
//
// micromark resolves `*` and `_` (and GFM resolves `~`) once a span is tokenized: from every closing run it walks
// back to an opener, and every match splices the span's events array. A span of n runs costs n squared: one
// paragraph of 40,000 `a* ` took 54 s, 40,000 lines of `line *i* x` 36 s. Past `MAX_DELIMITER_RUNS` runs in one
// span (a paragraph, or the text of a link or of an emphasis), every run in it is read as the characters it is,
// which is what both resolvers make of a run they cannot match.
//
// Below that cap, emphasis inside emphasis is wrapped again at every level: 1,900 levels, 11 KB, took 1.5 s. So a
// span whose nesting would wrap its events more than `WRAPS_PER_EVENT` times each on average is read as characters
// too. What the resolver would do is told from the runs alone (`wrapsTooMuch`), and a closing run it finds nothing for
// is spared the walk back through the whole span. Otherwise the resolvers run untouched.

import { budget } from '../util/budget.ts';

// micromark's shapes, as much of them as the bounded constructs use.
export type Token = { type: string; start?: unknown; end?: unknown; _balanced?: boolean; _gfmAutolinkLiteralWalkedInto?: boolean };
export type Event = [string, Token, unknown];
type Resolver = (events: Event[], context: any) => Event[];
type Run = Token & { _open?: boolean; _close?: boolean };
export type Construct = {
  name?: string;
  add?: 'before' | 'after';
  tokenize?: (this: any, effects: any, ok: any, nok: any) => any;
  resolveTo?: Resolver;
  resolveAll?: Resolver;
};

const SEQUENCE = 'attentionSequence';

/** More delimiter runs than this in one span and none of them is resolved. Prose has a few per paragraph. */
export const MAX_DELIMITER_RUNS = 4000;

/**
 * How many times over, on average, the events of one span may be wrapped by what nests in it. Bare emphasis, or bare
 * images, reach it about 60 levels deep; the first two levels are not counted.
 */
export const WRAPS_PER_EVENT = 32;

/**
 * Whether matching the runs of `sequence` would wrap the span's events more than `WRAPS_PER_EVENT` times over. The
 * matching is the resolvers' own: a closing run takes the nearest opening one of its character, and for emphasis
 * unless their lengths add up to a multiple of three; a struck one needs its own length. A run that only closes, and
 * has nothing to close, is told so: the resolver would walk back to the start of the span for it.
 */
function wrapsTooMuch(events: Event[], sequence: string, context: any): boolean {
  const wraps = budget(events.length * WRAPS_PER_EVENT);
  const strikes = sequence !== SEQUENCE;
  // The runs that may still open something: where, what kind closes them, how many marks are left, how deep what lies
  // after them is. `waiting` counts them by kind.
  const open: { index: number; kind: string; left: number; closes: boolean; depth: number }[] = [];
  const waiting = new Map<string, number>();
  const count = (kind: string, by: number): void => void waiting.set(kind, (waiting.get(kind) ?? 0) + by);
  const drop = (): number => {
    const { kind, depth } = open.pop()!;
    count(kind, -1);
    return depth;
  };
  for (let index = 0; index < events.length; index++) {
    const [at, token] = events[index]!;
    if (at !== 'enter' || token.type !== sequence) continue;
    const run = token as Run;
    const text: string = context.sliceSerialize(run);
    const kind = strikes ? text : text.charAt(0);
    let left = text.length;
    while (run._close && left > 0) {
      let k = waiting.get(kind) ? open.length - 1 : -1;
      for (; k >= 0; k--) {
        const o = open[k]!;
        if (o.kind === kind && (strikes || !((o.closes || run._open) && left % 3 && !((o.left + left) % 3)))) break;
      }
      if (k < 0) {
        if (left === text.length && !run._open) run._close = false;
        break;
      }
      const opener = open[k]!;
      let depth = opener.depth + 1;
      while (open.length > k + 1) depth = Math.max(depth, drop() + 1);
      if (depth > 2 && !wraps.take(index - opener.index)) return true;
      const used = strikes ? left : opener.left > 1 && left > 1 ? 2 : 1;
      left -= used;
      opener.left -= used;
      if (opener.left === 0) drop();
      const around = open.at(-1);
      if (around) around.depth = Math.max(around.depth, depth);
    }
    if (left > 0 && run._open) {
      open.push({ index, kind, left, closes: run._close === true, depth: 0 });
      count(kind, 1);
    }
  }
  return false;
}

/**
 * `resolve`, unless the span holds more than `MAX_DELIMITER_RUNS` runs of `sequence` or nests them too deep: then
 * they become text.
 */
export function capped(sequence: string, resolve: Resolver): Resolver {
  return (events, context) => {
    let runs = 0;
    for (const event of events) if (event[0] === 'enter' && event[1].type === sequence) runs++;
    // No match wraps more than the span, so few runs in it cannot wrap it too often.
    const fine = runs <= MAX_DELIMITER_RUNS && (runs <= WRAPS_PER_EVENT || !wrapsTooMuch(events, sequence, context));
    if (fine) return resolve(events, context);
    for (const event of events) if (event[1].type === sequence) event[1].type = 'data';
    return events;
  };
}

/** One of micromark's own constructs for text, found in the parser's: micromark's core is no dependency of this package. */
export function constructOf(parser: { constructs: { text: Record<number, Construct | Construct[]> } }, code: number, name: string): Construct {
  const list = parser.constructs.text[code];
  const found = (Array.isArray(list) ? list : [list]).find((construct) => construct?.name === name);
  if (found?.tokenize === undefined) throw new Error(`parse: micromark has no ${name} construct`);
  return found;
}

const attentionOf = (parser: Parameters<typeof constructOf>[0]): Construct => constructOf(parser, 42, 'attention');

/**
 * The attention construct with its resolver capped. micromark's own is disabled by name and this one takes
 * its place after the extensions (so `_` still tries an email autolink first), tokenizing with micromark's
 * tokenizer. Spans resolved inside others (link text, emphasis) run the `insideSpan` resolvers, where
 * micromark's attention still sits: the cap goes in before it there, so a run it turns to text never reaches it.
 */
export function boundedAttention(): Record<string, unknown> {
  const construct: Construct = {
    name: 'boundedAttention',
    add: 'after',
    tokenize(effects, ok, nok) {
      return attentionOf(this.parser).tokenize!.call(this, effects, ok, nok);
    },
    resolveAll: capped(SEQUENCE, (events, context) => attentionOf(context.parser).resolveAll!(events, context)),
  };
  return {
    disable: { null: ['attention'] },
    text: { 42: construct, 95: construct },
    insideSpan: { null: [{ resolveAll: capped(SEQUENCE, (events) => events) }] },
  };
}
