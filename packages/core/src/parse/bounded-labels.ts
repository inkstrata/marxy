// Links and images with a bounded search for the bracket that opens them.
//
// At every `]` micromark walks its events back for a `[` or `![` still open, and GFM's footnotes walk back once
// more. Where nothing is open both reach the start of the paragraph and remember nothing, so n closing brackets
// cost n squared: 20,000 `]` took 10 s. The same walk is long under many nested brackets, and in a label that
// holds many closing ones.
//
// The answer is remembered here instead. One reading of the events, taken up where it stopped, keeps the openers
// still open as a stack, and the last label of any kind, which is what the footnotes look for. micromark's own
// constructs then run on that one opener: the tree they make is the same, only the walk is skipped. The same
// reading tells the autolink literals whether they stand after an open bracket (bounded-gfm.ts).
//
// Two more costs grow the same way, and have the same owner because they are paid at the same `]`:
// - A title in brackets that is never closed, `[a](b (c`, is read to the end of the text at every link. Once one
//   was, the rest are known to fail.
// - An image in the text of an image is wrapped again at every level. That is work the result asks for, so it has
//   a budget, `WRAPS_PER_EVENT`: past it a `]` closes no more, and the brackets and address left stay the text they are.

import { constructOf, type Construct, type Event, type Token } from './bounded-attention.ts';

/**
 * How many times over, on average, the events of one text may be wrapped by images in images. Bare ones reach it about
 * 60 levels deep; the first two levels are not counted.
 */
const WRAPS_PER_EVENT = 32;

interface Opener {
  /** Where its events start. */
  readonly index: number;
  readonly token: Token;
  /** How deep links and images already lie inside each other after it: 0, none; 1, `![a](b)`; 2, that in another. */
  depth: number;
}

interface Labels {
  /** How many events are read, and the last one's token. */
  read: number;
  last: Token | undefined;
  /** The openers with no `]` yet, the nearest last. */
  readonly open: Opener[];
  /** The last label opened, or the link, image or footnote call one became. */
  latest: { readonly index: number; readonly token: Token } | undefined;
  /** How many events images in images have wrapped again so far. */
  wrapped: number;
  /** A title opened by `(` ran to the end of the text. */
  titleRanOut: boolean;
}

/** One text's tokenizer. What is remembered of it is kept on it, as GFM's task items keep theirs, and goes with it. */
export interface TextContext {
  readonly events: Event[];
  marxyLabels?: Labels;
  marxyLabelEffects?: unknown;
}

/** The labels of the text up to now. Only the events added since the last call are read. */
function labelsOf(context: TextContext): Labels {
  const { events } = context;
  let labels = context.marxyLabels;
  if (labels === undefined || stale(labels, events)) {
    labels = { read: 0, last: undefined, open: [], latest: undefined, wrapped: 0, titleRanOut: false };
    context.marxyLabels = labels;
  }
  for (let index = labels.read; index < events.length; index++) {
    const [kind, token] = events[index]!;
    if (token.type === 'labelLink' || token.type === 'labelImage') {
      if (kind !== 'enter') continue;
      labels.latest = { index, token };
      if (!token._balanced) labels.open.push({ index, token, depth: 0 });
    } else if (token.type === 'gfmFootnoteCall') labels.latest = { index, token };
  }
  reached(labels, events);
  while (labels.open.length > 0 && labels.open[labels.open.length - 1]!.token._balanced) dropLast(labels, 0);
  return labels;
}

/** Whether the events read have been written anew since, by a construct that does not say so here. */
function stale({ read, last, open }: Labels, events: Event[]): boolean {
  const opener = open.at(-1);
  return (read > 0 && events[read - 1]?.[1] !== last) || (opener !== undefined && events[opener.index]?.[1] !== opener.token);
}

function reached(labels: Labels, events: Event[]): void {
  labels.read = events.length;
  labels.last = events[events.length - 1]?.[1];
}

/** The nearest opener is done with; what lay after it, at least `depth` deep, now lies after the one before it. */
function dropLast(labels: Labels, depth: number): void {
  const done = labels.open.pop()!;
  const before = labels.open.at(-1);
  if (before) before.depth = Math.max(before.depth, done.depth, depth);
}

/** Whether a `[` or `![` before this point still waits for its `]`. */
export const openLabelBefore = (context: TextContext): boolean => labelsOf(context).open.length > 0;

/** `inner`'s resolver, after which everything since the opener is one link, image or call, read as such. */
function settled(inner: Construct, closes: boolean): Construct['resolveTo'] {
  return (events, context) => {
    const labels = labelsOf(context);
    const opener = closes ? labels.open.at(-1) : undefined;
    if (opener) {
      if (opener.depth > 1) labels.wrapped += events.length - opener.index;
      dropLast(labels, opener.depth + 1);
    }
    const out = inner.resolveTo!(events, context);
    reached(labels, out);
    labels.latest = { index: out.length - 1, token: labels.last! };
    return out;
  };
}

/**
 * `self` as a construct sees it that walks back for `opener`: the one event it finds, and the text since then only
 * when that can be a label `defined` holds. Comparing it costs its length, at every `]` of a nest of them.
 */
function seenFrom(self: any, { index, token: opener }: { index: number; token: Token }, defined: readonly string[] | undefined, more = 0): any {
  const events: Event[] = self.events;
  const most = longest(defined);
  const sliceSerialize = (token: { start: unknown; end: unknown }): string => {
    // '' is a label nothing defines.
    if (most === 0) return '';
    // A text too long is known by its start: up to the event so many on, then to one twice as far.
    for (let on = 2 * (most + more) + 8; index + on < events.length; on *= 2) {
      const [kind, early] = events[index + on]!;
      if (!fits(self.sliceSerialize({ start: token.start, end: kind === 'enter' ? early.start : early.end }), most + more)) return '';
    }
    const text: string = self.sliceSerialize(token);
    return fits(text, most + more) ? text : '';
  };
  // Only what those walks read. An object made from `self` would slow every text that has a link by a fifth.
  return { events: [['enter', opener, self]], parser: self.parser, now: self.now, sliceSerialize };
}

const longestOf = new WeakMap<readonly string[], { count: number; length: number }>();

/** The length of the longest label defined; the list only grows. */
function longest(defined: readonly string[] | undefined): number {
  if (defined === undefined) return 0;
  let known = longestOf.get(defined);
  if (known === undefined) longestOf.set(defined, (known = { count: 0, length: 0 }));
  for (; known.count < defined.length; known.count++) known.length = Math.max(known.length, defined[known.count]!.length);
  return known.length;
}

/** Whether `text` may be a label of at most `most` characters: folding its case shortens nothing, its blanks may go. */
function fits(text: string, most: number): boolean {
  let solid = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code !== 32 && (code < 9 || code > 13) && ++solid > most) return false;
  }
  return true;
}

const PAREN = 40;

/** Whether the attempt at a resource that just ended was in a title opened by `(`. */
function inBracketedTitle(context: any): boolean {
  const { events } = context as TextContext;
  for (let i = events.length - 1; i >= 0; i--) {
    const [kind, token] = events[i]!;
    if (token.type === 'resource' || (token.type === 'resourceTitle' && kind === 'exit')) return false;
    if (token.type === 'resourceTitle') return context.sliceSerialize({ start: token.start, end: context.now() }).startsWith('(');
  }
  return false;
}

/** micromark's resource, `(b (c))`, that gives up at a title in brackets once one ran out in the text. */
function closable(resource: Construct, labels: Labels): Construct {
  const tokenize = function (this: any, effects: any, ok: any, nok: any): unknown {
    if (!labels.titleRanOut) {
      return resource.tokenize!.call(this, effects, ok, (code: unknown) => {
        if (code === null && inBracketedTitle(this)) labels.titleRanOut = true;
        return nok(code);
      });
    }
    let title = false;
    let ended = false;
    const enter = (type: string, fields?: unknown): unknown => {
      if (type === 'resourceTitle') title = true;
      return effects.enter(type, fields);
    };
    const end = (then: any) => (code: unknown) => {
      ended = true;
      return then(code);
    };
    let state = resource.tokenize!.call(this, { ...effects, enter }, end(ok), end(nok));
    // Every character of the address passes here, up to the title's first.
    const step = (code: unknown): unknown => {
      const next = state(code);
      if (ended || title) return !ended && code === PAREN ? nok : next;
      state = next;
      return step;
    };
    return step;
  };
  return { ...resource, tokenize };
}

/** `effects` for a text's label ends, made once: their resources are the ones above. */
function labelEffects(context: TextContext, effects: any): any {
  return (context.marxyLabelEffects ??= {
    ...effects,
    attempt: (part: Construct, ok: any, nok: any) => (code: unknown) =>
      effects.attempt(code === PAREN ? closable(part, context.marxyLabels!) : part, ok, nok)(code),
  });
}

/** micromark's label end, found through the parser, on the opener remembered. Its own is disabled by name. */
export function boundedLabels(): Record<string, unknown> {
  const inner = (context: any): Construct => constructOf(context.parser, 93, 'labelEnd');
  const construct: Construct = {
    name: 'boundedLabelEnd',
    tokenize(effects, ok, nok) {
      const labels = labelsOf(this);
      const opener = labels.open.at(-1);
      if (opener === undefined) return nok;
      const refuse = (code: unknown) => {
        opener.token._balanced = true;
        return nok(code);
      };
      // Two levels, a badge in a link, cost no more than the text does.
      const { length } = this.events;
      if (opener.depth > 1 && labels.wrapped + length - opener.index > length * WRAPS_PER_EVENT) return refuse;
      return inner(this).tokenize!.call(seenFrom(this, opener, this.parser.defined), labelEffects(this, effects), ok, nok);
    },
    resolveTo: (events, context) => settled(inner(context), true)!(events, context),
    // No `resolveAll`: the label starts carry the same one, and there is no end without a start.
  };
  return { disable: { null: ['labelEnd'] }, text: { 93: construct } };
}

/** GFM's second look at a `]`, for `![^a]`, on the last label remembered. */
export function boundedFootnoteCall(inner: Construct): Construct {
  return {
    ...inner,
    tokenize(effects, ok, nok) {
      const { latest } = labelsOf(this);
      if (latest?.token.type !== 'labelImage' || !latest.token._balanced) return nok;
      return inner.tokenize!.call(seenFrom(this, latest, this.parser.gfmFootnotes, 1), effects, ok, nok);
    },
    resolveTo: settled(inner, false),
  };
}
