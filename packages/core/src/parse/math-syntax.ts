// Syntax half of micromark-extension-math. The package root also re-exports HTML that imports katex
// (4.3 MB, tens of ms cold); marxy never renders maths through it.
//
// Inline maths is the library's `mathText` with pandoc's rule for a single `$`, so prices and shell variables
// ("$5 and $6", "echo $HOME and $PATH") stay text and what lies between them is parsed as ordinary Markdown:
// the opening `$` is not followed by a space or line ending, the closing `$` is not preceded by one and not
// followed by a digit, and a lone `$` inside that is no closer ends the attempt (so `$5 and $x$` pairs `$x$`).
// `$$...$$` is always maths. A run with no equal after it is not looked for to the end (bounded-runs.ts). The tokenizer below is the library's (MIT, Titus Wormer) with those refusals added.
import { closedByRun } from './bounded-runs.ts';
import { mathFlow } from '../../node_modules/micromark-extension-math/lib/math-flow.js';

type Code = number | null;
type State = (code: Code) => State | undefined;
interface Effects {
  enter(type: string): { type: string };
  exit(type: string): unknown;
  consume(code: Code): void;
}
interface TextEvent { 1: { type: string; end: unknown } }

const DOLLAR = 36;
const SPACE = 32;

const isLineEnding = (code: Code): boolean => code !== null && code < -2;
const isBlank = (code: Code): boolean => code === SPACE || code === -2 || code === -1 || isLineEnding(code);
const isDigit = (code: Code): boolean => code !== null && code >= 48 && code <= 57;

function tokenizeMathText(this: unknown, effects: Effects, ok: State, nok: State): State {
  let sizeOpen = 0;
  let size = 0;
  let token: { type: string };
  // The last thing before the next `$` was a space or a line ending.
  let afterBlank = false;

  const start: State = (code) => {
    effects.enter('mathText');
    effects.enter('mathTextSequence');
    return sequenceOpen(code);
  };

  const sequenceOpen: State = (code) => {
    if (code === DOLLAR) {
      effects.consume(code);
      sizeOpen++;
      return sequenceOpen;
    }
    // A single `$` opens nothing when a space or line ending follows it.
    if (sizeOpen === 1 && isBlank(code)) return nok(code);
    effects.exit('mathTextSequence');
    return between(code);
  };

  const between: State = (code) => {
    if (code === null) return nok(code);
    if (code === DOLLAR) {
      token = effects.enter('mathTextSequence');
      size = 0;
      return sequenceClose(code);
    }
    // Tabs don't work, and virtual spaces don't make sense.
    if (code === SPACE) {
      effects.enter('space');
      effects.consume(code);
      effects.exit('space');
      afterBlank = true;
      return between;
    }
    if (isLineEnding(code)) {
      effects.enter('lineEnding');
      effects.consume(code);
      effects.exit('lineEnding');
      afterBlank = true;
      return between;
    }
    effects.enter('mathTextData');
    afterBlank = false;
    return data(code);
  };

  const data: State = (code) => {
    if (code === null || code === SPACE || code === DOLLAR || isLineEnding(code)) {
      effects.exit('mathTextData');
      return between(code);
    }
    effects.consume(code);
    return data;
  };

  const sequenceClose: State = (code) => {
    if (code === DOLLAR) {
      effects.consume(code);
      size++;
      return sequenceClose;
    }
    if (size === sizeOpen) {
      // A single `$` closes nothing after a space or before a digit; it is a price, so the attempt is over.
      if (sizeOpen === 1 && (afterBlank || isDigit(code))) return nok(code);
      effects.exit('mathTextSequence');
      effects.exit('mathText');
      return ok(code);
    }
    // More or fewer dollars: data.
    token.type = 'mathTextData';
    afterBlank = false;
    return data(code);
  };

  return start;
}

function resolveMathText(events: TextEvent[]): TextEvent[] {
  let tailExitIndex = events.length - 4;
  let headEnterIndex = 3;
  let index: number;
  let enter: number | undefined;
  const padding = (type: string): boolean => type === 'lineEnding' || type === 'space';
  // Starting and ending with an EOL or a space, around data, is padding.
  if (padding(events[headEnterIndex]![1].type) && padding(events[tailExitIndex]![1].type)) {
    index = headEnterIndex;
    while (++index < tailExitIndex) {
      if (events[index]![1].type === 'mathTextData') {
        events[tailExitIndex]![1].type = 'mathTextPadding';
        events[headEnterIndex]![1].type = 'mathTextPadding';
        headEnterIndex += 2;
        tailExitIndex -= 2;
        break;
      }
    }
  }
  // Merge adjacent spaces and data.
  index = headEnterIndex - 1;
  tailExitIndex++;
  while (++index <= tailExitIndex) {
    if (enter === undefined) {
      if (index !== tailExitIndex && events[index]![1].type !== 'lineEnding') enter = index;
    } else if (index === tailExitIndex || events[index]![1].type === 'lineEnding') {
      events[enter]![1].type = 'mathTextData';
      if (index !== enter + 2) {
        events[enter]![1].end = events[index - 1]![1].end;
        events.splice(enter + 2, index - enter - 2);
        tailExitIndex -= index - enter - 2;
        index = enter + 2;
      }
      enter = undefined;
    }
  }
  return events;
}

/** The library's `previous`: no maths straight after a `$`, unless that one was escaped. */
function previous(this: { events: TextEvent[] }, code: Code): boolean {
  return code !== DOLLAR || this.events[this.events.length - 1]![1].type === 'characterEscape';
}

type Extension = ReturnType<typeof import('../../node_modules/micromark-extension-math/lib/syntax.js').math>;

export function math(): Extension {
  const inner = { tokenize: tokenizeMathText as (this: any, effects: any, ok: any, nok: any) => any };
  return {
    flow: { [DOLLAR]: mathFlow },
    text: { [DOLLAR]: { tokenize: closedByRun(() => inner, DOLLAR), resolve: resolveMathText, previous, name: 'mathText' } },
  } as unknown as Extension;
}
