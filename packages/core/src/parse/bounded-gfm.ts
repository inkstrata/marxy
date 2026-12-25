// GFM with a bounded autolink literal.
//
// micromark-extension-gfm-autolink-literal asks, on every candidate character, whether an unclosed `[`
// (or `![`) sits earlier in the text (`previousUnbalanced`). When one does, its walk back over the events
// finds it but records nothing, so the next character walks the same distance again: a paragraph of n
// characters after one unclosed `[` costs n squared (80,000 characters took 23 s).
//
// The brackets still open are remembered (bounded-labels.ts). Before an autolink construct starts, one that
// is open means "no autolink here", exactly the nok the extension would have returned after its walk. In
// every other case the construct runs untouched. Output is unchanged; only the repeated walk is skipped.
//
// A web address costs two more squares, both paid again at the next character: whether a run of punctuation is
// the end of it, asked at each mark of the run, and whether its host may hold a `_`, asked again from every `www`
// inside a host that was refused. `Address` remembers both answers, and the constructs ask it first.
//
// The footnotes' second look at a `]` walks back too, and is bounded there. Strikethrough's resolver is capped
// as attention's is (bounded-attention.ts).

import { gfm } from 'micromark-extension-gfm';
import { capped, type Construct } from './bounded-attention.ts';
import { boundedFootnoteCall, openLabelBefore, type TextContext } from './bounded-labels.ts';

type Extension = ReturnType<typeof gfm>;

const AUTOLINK = new Set(['wwwAutolink', 'protocolAutolink', 'emailAutolink']);

/** What one text's web addresses were last told. Offsets are micromark's, of the whole file. */
interface Address {
  /** Marks from here up to `to` are not the end of an address: something that is no mark follows them. */
  from: number;
  to: number;
  /** A host that starts at or before this `_` is refused for it. */
  refused: number;
}

const isLetter = (code: number | null): boolean => code !== null && ((code | 32) >= 97 && (code | 32) <= 122);

/** A text's tokenizer, with the `effects` its web addresses run on. */
interface WebContext extends TextContext {
  readonly now: () => { offset: number };
  marxyWeb?: unknown;
}

/** `effects` for the constructs of a web address: its host, its path and the marks that may end either. */
function remembering(self: WebContext, effects: any): any {
  const address: Address = { from: 0, to: 0, refused: -1 };
  // The last `_` of the host's last part, and of the one before it; -1 is none.
  let last = -1;
  let before = -1;
  const inHost = (code: number | null, at: number): void => {
    if (code === 95) last = at;
    else if (code === 46) [before, last] = [last, -1];
  };
  const watched = {
    ...effects,
    // The host, then the path, which is never refused.
    attempt: (part: Construct, ok: any, nok: any) => (code: number | null) => {
      if (self.now().offset <= address.refused) return nok(code);
      last = before = -1;
      const tokenize = function (this: unknown, _effects: unknown, partOk: any, partNok: any): unknown {
        return part.tokenize!.call(this, watched, partOk, (after: number | null) => {
          address.refused = Math.max(address.refused, last, before);
          return partNok(after);
        });
      };
      return effects.attempt({ ...part, tokenize }, ok, nok)(code);
    },
    check: (part: Construct, ok: any, nok: any) => (code: number | null) => {
      // The other check is for `www.`, once.
      if (isLetter(code)) return effects.check(part, ok, nok)(code);
      const at = self.now().offset;
      if (at >= address.from && at < address.to) {
        inHost(code, at);
        return nok(code);
      }
      const tokenize = function (this: unknown, inside: unknown, partOk: any, partNok: any): unknown {
        return part.tokenize!.call(this, inside, partOk, (after: number | null) => {
          address.from = at;
          address.to = self.now().offset;
          inHost(code, at);
          return partNok(after);
        });
      };
      return effects.check({ ...part, tokenize }, ok, nok)(code);
    },
  };
  return watched;
}

function bounded(construct: Construct): Construct {
  const web = construct.name !== 'emailAutolink';
  return {
    ...construct,
    tokenize(effects, ok, nok) {
      const on = web ? (this.marxyWeb ??= remembering(this, effects)) : effects;
      const inner = construct.tokenize!.call(this, on, ok, nok);
      return (code: unknown) => {
        const { events } = this;
        if (openLabelBefore(this)) return nok(code);
        // Marked as the extension marks it, or a trigger its own checks turn away before walking (`_` before `a`
        // in `_a_a…`) walks back over the whole paragraph each time.
        if (events.length > 0) events[events.length - 1]![1]._gfmAutolinkLiteralWalkedInto = true;
        return inner(code);
      };
    }
  };
}

/** `gfm()` with the autolink literal's repeated walk and strikethrough's resolver bounded. Same syntax. */
export function boundedGfm(): Extension {
  const extension = gfm() as unknown as { text: Record<string, Construct | Construct[]>; insideSpan: { null: Construct[] } };
  // One object for the construct in `text` and in `insideSpan`, so its resolver still runs once per span.
  const strikes = new Map<Construct, Construct>();
  const strike = (c: Construct): Construct => {
    let wrapped = strikes.get(c);
    if (wrapped === undefined) {
      const resolve = c.resolveAll as Parameters<typeof capped>[1];
      wrapped = { ...c, resolveAll: capped('strikethroughSequenceTemporary', resolve) };
      strikes.set(c, wrapped);
    }
    return wrapped;
  };
  const wrap = (c: Construct): Construct =>
    c.name !== undefined && AUTOLINK.has(c.name)
      ? bounded(c)
      : c.name === 'strikethrough'
        ? strike(c)
        : c.name === 'gfmPotentialFootnoteCall'
          ? boundedFootnoteCall(c)
          : c;
  for (const [code, value] of Object.entries(extension.text)) {
    const list = Array.isArray(value) ? value : [value];
    const wrapped = list.map(wrap);
    extension.text[code] = Array.isArray(value) ? wrapped : wrapped[0]!;
  }
  extension.insideSpan.null = extension.insideSpan.null.map(wrap);
  return extension as unknown as Extension;
}
