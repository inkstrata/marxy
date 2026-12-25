// Which section the reader is in: the one answer the address, the Outline's mark, the Facts and the Clip drawer ask for. The
// page in Rendered is set from the parse it shows. Behind Source that page stays as it was, so the answer there is from the
// store's own parse, with what is typed and not in the store yet laid over it (typed-headings.ts).
import type { Document } from '@marxy/core';
import { headingChain, headingsOf, type HeadingMark } from './address.ts';
import { typedHeadings } from './typed-headings.ts';
import type { FramePane } from './types.ts';

export interface SectionHere {
  /** The parse the headings are read from. */
  readonly ast: Document | null;
  readonly headings: readonly HeadingMark[];
  /**
   * The headings the reading line is under, outermost first, as numbers in `headings`. One just typed is in no parse yet and
   * is left out, until the text is put into the document (a save, an undo, leaving Source).
   */
  readonly chain: readonly number[];
  /**
   * Where the section the reader is in starts, in the bytes of that parse; -1 above the first heading, in a section just
   * typed, and where typing leaves it untold. The place in the document is `position()`'s: a heading typed or taken out
   * since the parse can stand between the two.
   */
  readonly start: number;
}

const NOWHERE: SectionHere = { ast: null, headings: [], chain: [], start: -1 };

/** The section on the reading line of `pane`. Work on what was typed since the last ask, never on the file. */
export function sectionHere(pane: FramePane): SectionHere {
  const { view, content } = pane;
  const store = content.store();
  // A code file's Markdown parse waits for the first ask for Rendered: its headings are none until then.
  if (pane.path() === null || view.viewer() !== null || view.document() === null || !store?.parsed()) return NOWHERE;
  const source = view.sourcePosition();
  const snap = store.snapshot();
  const ast = source ? snap.ast : view.document()!.ast; // unfolded: what is typed is laid over it below
  const headings = headingsOf(ast);
  let at: number;
  try {
    at = source?.byteOffset ?? view.position().byteOffset;
  } catch {
    return { ...NOWHERE, ast, headings };
  }
  const typed = source ? view.typed() : null;
  // Typed over other bytes than the store has now (another pane's change got in first): no parse is of this text.
  const over = typed === null || typed.over.bytes === snap.buffer.bytes;
  if (!source || typed === null || (over && typed.splices.length === 0)) {
    const chain = headingChain(headings, at);
    return { ast, headings, chain, start: headings[chain.at(-1) ?? -1]?.start ?? -1 };
  }
  const now = over ? typedHeadings(ast, snap.buffer.bytes, typed.splices, view.sourceDoc() as object) : null;
  if (now === null) return { ast, headings, chain: [], start: -1 };
  const held = headingChain(now, source.typedOffset).map((i) => now[i]!.held);
  return { ast, headings, chain: held.filter((i) => i !== null), start: headings[held.at(-1) ?? -1]?.start ?? -1 };
}
