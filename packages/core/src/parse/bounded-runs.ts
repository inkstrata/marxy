// Inline code and maths with a bounded search for the run of marks that closes them.
//
// A run of backticks, or of dollars, is closed by the next run of its own length. Nothing remembers that there is none,
// so every length met for the first time is looked for to the end of the text: a megabyte of ever longer runs took more
// than 20 s. A search that fails has passed every run there is, so it notes where the last one of each length stands.
// An opening run after it that has no equal further on is the characters it is, without a search of its own.

import { constructOf, type Construct } from './bounded-attention.ts';

const BACKTICK = 96;
const DOLLAR = 36;

/** One text's tokenizer, and where the last run of each length starts in it, for each mark that has been looked for. */
interface RunsContext {
  marxyRuns?: Map<number, Map<number, number>>;
}

/** `inner`, which opens and closes with runs of `mark`, asking first whether a run of that length is still to come. */
function closedByRun(inner: (context: any) => Construct, mark: number): NonNullable<Construct['tokenize']> {
  return function (effects, ok, nok) {
    const text: RunsContext = this;
    const from: number = this.now().offset;
    const known = text.marxyRuns?.get(mark);
    const last = new Map<number, number>();
    let size = 0;
    const failed = (code: unknown) => {
      if (code === null && known === undefined) (text.marxyRuns ??= new Map()).set(mark, last);
      return nok(code);
    };
    let ended = false;
    const end = (then: any) => (code: unknown) => {
      ended = true;
      return then(code);
    };
    let state = inner(this).tokenize!.call(this, effects, end(ok), end(failed));
    const opening = (code: number | null): unknown => {
      if (code === mark) size++;
      else if (known !== undefined) return (known.get(size) ?? -1) > from ? state(code) : nok(code);
      else {
        size = 0;
        return passing(code);
      }
      state = state(code);
      return opening;
    };
    const passing = (code: number | null): unknown => {
      if (code === mark) size++;
      else if (size > 0) {
        last.set(size, this.now().offset - size);
        size = 0;
      }
      const next = state(code);
      if (ended) return next;
      state = next;
      return passing;
    };
    return opening;
  };
}

/** micromark's inline code, found through the parser; its own is disabled by name. */
export function boundedCode(): Record<string, unknown> {
  const inner = (context: any): Construct => constructOf(context.parser, BACKTICK, 'codeText');
  const construct: Construct = {
    name: 'boundedCodeText',
    add: 'after',
    previous(code) {
      return inner(this).previous!.call(this, code);
    },
    tokenize: closedByRun(inner, BACKTICK),
    resolve: (events, context) => inner(context).resolve!(events, context),
  };
  return { disable: { null: ['codeText'] }, text: { [BACKTICK]: construct } };
}

/** `math()` with its inline half's search bounded. Same syntax. */
export function boundedMath<T>(extension: T): T {
  const text = (extension as { text: Record<number, Construct> }).text;
  const inner = text[DOLLAR]!;
  return { ...extension, text: { ...text, [DOLLAR]: { ...inner, tokenize: closedByRun(() => inner, DOLLAR) } } };
}
