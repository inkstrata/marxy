// Emphasis and strikethrough with a bounded resolver.
//
// micromark resolves `*` and `_` (and GFM resolves `~`) once a span is tokenized: from every closing run it walks
// back to an opener, and every match splices the span's events array. A span of n runs costs n squared: one
// paragraph of 40,000 `a* ` took 54 s, 40,000 lines of `line *i* x` 36 s. Past `MAX_DELIMITER_RUNS` runs in one
// span (a paragraph, or the text of a link or of an emphasis), every run in it is read as the characters it is,
// which is what both resolvers make of a run they cannot match.
//
// Below that cap, emphasis inside emphasis is wrapped again at every level: 1,900 levels, 11 KB, took 1.5 s, and the
// page draws `MAX_NESTING_DEPTH` of them, the next one as its source. So the matches a span will make are told
// from its runs first (`matchesOf`), and where they nest past those only the marks of the levels that show
// are left to match (`leveled`). A closing run with nothing to close is spared the walk back through the whole span.
// Otherwise the resolvers run untouched.

import { MAX_NESTING_DEPTH } from './from-mdast.ts';

// micromark's shapes, as much of them as the bounded constructs use.
export type Token = { type: string; start?: unknown; end?: unknown; _balanced?: boolean; _gfmAutolinkLiteralWalkedInto?: boolean };
export type Event = [string, Token, unknown];
type Resolver = (events: Event[], context: any) => Event[];
type Point = { line: number; column: number; offset: number; _bufferIndex?: number };
type Run = Token & { start: Point; end: Point; _open?: boolean; _close?: boolean; _marxySpared?: boolean };
export type Construct = {
  name?: string;
  add?: 'before' | 'after';
  tokenize?: (this: any, effects: any, ok: any, nok: any) => any;
  previous?: (this: any, code: any) => boolean;
  resolve?: Resolver;
  resolveTo?: Resolver;
  resolveAll?: Resolver;
};

const SEQUENCE = 'attentionSequence';

/** More delimiter runs than this in one span and none of them is resolved. Prose has a few per paragraph. */
export const MAX_DELIMITER_RUNS = 4000;

/** One run as the matching goes: marks are used up from its start as it closes, and from its end as it opens. */
interface Matched {
  readonly token: Run;
  readonly kind: string;
  readonly length: number;
  closed: number;
  opened: number;
}

/** `marks` of `opener` and of `closer` make one span, from `from` to `to`. */
interface Match {
  readonly opener: Matched;
  readonly closer: Matched;
  readonly marks: number;
  readonly from: number;
  readonly to: number;
}

/**
 * The matches the resolver of `sequence` will make, in its order. The matching is the resolvers' own: a closing run
 * takes the nearest opening one of its character, and for emphasis unless their lengths add up to a multiple of
 * three; a struck one needs its own length. A run that only closes, and has nothing to close, is told so: the
 * resolver would walk back to the start of the span for it. It is told so for this span alone (`capped` takes it back):
 * the inside of a span is resolved again once the span is made, by then between shorter runs, and it may close there.
 */
function matchesOf(events: Event[], sequence: string, context: any): Match[] {
  const strikes = sequence !== SEQUENCE;
  const matches: Match[] = [];
  // The runs that may still open something, and how many there are of each kind.
  const open: Matched[] = [];
  const waiting = new Map<string, number>();
  const count = (kind: string, by: number): void => void waiting.set(kind, (waiting.get(kind) ?? 0) + by);
  const left = (run: Matched): number => run.length - run.closed - run.opened;
  const drop = (): void => count(open.pop()!.kind, -1);
  for (const [at, event] of events) {
    if (at !== 'enter' || event.type !== sequence) continue;
    const token = event as Run;
    const text: string = context.sliceSerialize(token);
    const closer: Matched = { token, kind: strikes ? text : text.charAt(0), length: text.length, closed: 0, opened: 0 };
    while (token._close && left(closer) > 0) {
      const size = left(closer);
      let k = waiting.get(closer.kind) ? open.length - 1 : -1;
      for (; k >= 0; k--) {
        const o = open[k]!;
        if (o.kind === closer.kind && (strikes || !((o.token._close || token._open) && size % 3 && !((left(o) + size) % 3)))) break;
      }
      if (k < 0) {
        if (closer.closed === 0 && !token._open) {
          token._close = false;
          token._marxySpared = true;
        }
        break;
      }
      while (open.length > k + 1) drop();
      const opener = open[k]!;
      const marks = strikes ? size : left(opener) > 1 && size > 1 ? 2 : 1;
      opener.opened += marks;
      closer.closed += marks;
      matches.push({ opener, closer, marks, from: opener.token.end.offset - opener.opened, to: token.start.offset + closer.closed });
      if (left(opener) === 0) drop();
    }
    if (left(closer) > 0 && token._open) {
      open.push(closer);
      count(closer.kind, 1);
    }
  }
  return matches;
}

/** The levels that show: those the page draws, and the one it shows as its source, with all that lies in it. */
const LEVELS_SHOWN = MAX_NESTING_DEPTH + 1;

/** The marks of each run that make the outermost `LEVELS_SHOWN` spans; none if no span lies deeper than that. */
function drawnMarks(matches: Match[]): Map<Run, { closes: number; opens: number }> | undefined {
  const drawn = new Map<Run, { closes: number; opens: number }>();
  const add = (run: Run, closes: number, opens: number): void => {
    const marks = drawn.get(run);
    if (marks === undefined) drawn.set(run, { closes, opens });
    else {
      marks.closes += closes;
      marks.opens += opens;
    }
  };
  let deep = false;
  // From the last to close: what holds a match comes before it.
  const around: Match[] = [];
  for (let i = matches.length - 1; i >= 0; i--) {
    const match = matches[i]!;
    while (around.length > 0 && around[around.length - 1]!.from > match.from) around.pop();
    if (around.length >= LEVELS_SHOWN) {
      deep = true;
      continue;
    }
    around.push(match);
    add(match.opener.token, 0, match.marks);
    add(match.closer.token, match.marks, 0);
  }
  return deep ? drawn : undefined;
}

/**
 * `events` with only the `drawn` marks left as runs, and the rest the characters they are. A run closes with the marks
 * after those that closed what lies deeper, and opens with the marks before those that opened it. Written into the
 * same array, which micromark goes on reading.
 */
function leveled(events: Event[], sequence: string, matches: Match[], drawn: Map<Run, { closes: number; opens: number }>): void {
  const inner = new Map<Run, { closes: number; opens: number }>();
  for (const { opener, closer } of matches) for (const run of [opener, closer]) {
    const marks = drawn.get(run.token);
    inner.set(run.token, { closes: run.closed - (marks?.closes ?? 0), opens: run.opened - (marks?.opens ?? 0) });
  }
  const out: Event[] = [];
  for (const event of events) {
    const run = event[1] as Run;
    if (run.type !== sequence) {
      out.push(event);
      continue;
    }
    if (event[0] === 'exit') continue;
    const { closes, opens } = drawn.get(run) ?? { closes: 0, opens: 0 };
    const deeper = inner.get(run) ?? { closes: 0, opens: 0 };
    const length = run.end.offset - run.start.offset;
    let at = 0;
    const part = (to: number, as: { type: string; _open?: boolean; _close?: boolean }): void => {
      if (to === at) return;
      const token = { ...as, start: along(run.start, at), end: along(run.start, to) };
      out.push(['enter', token, event[2]], ['exit', token, event[2]]);
      at = to;
    };
    part(deeper.closes, { type: 'data' });
    part(at + closes, { type: sequence, _open: false, _close: true });
    part(length - deeper.opens - opens, { type: 'data' });
    part(at + opens, { type: sequence, _open: true, _close: false });
    part(length, { type: 'data' });
  }
  events.length = 0;
  for (const event of out) events.push(event);
}

/** `point`, `by` characters on in its line. */
const along = (point: Point, by: number): Point => ({ ...point, column: point.column + by, offset: point.offset + by, _bufferIndex: (point._bufferIndex ?? 0) + by });

/** `resolve`, unless the span holds more than `MAX_DELIMITER_RUNS` runs of `sequence`: then they become text. */
export function capped(sequence: string, resolve: Resolver): Resolver {
  return (events, context) => {
    let runs = 0;
    let marks = 0;
    for (const [at, token] of events) {
      if (at !== 'enter' || token.type !== sequence) continue;
      const run = token as Run;
      if (run._marxySpared) {
        run._close = true;
        run._marxySpared = false;
      }
      runs++;
      marks += run.end.offset - run.start.offset;
    }
    if (runs > MAX_DELIMITER_RUNS) {
      for (const event of events) if (event[1].type === sequence) event[1].type = 'data';
      return events;
    }
    // A level takes two marks at least.
    if (marks <= 2 * LEVELS_SHOWN) return resolve(events, context);
    const matches = matchesOf(events, sequence, context);
    const drawn = drawnMarks(matches);
    if (drawn !== undefined) leveled(events, sequence, matches, drawn);
    return resolve(events, context);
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
