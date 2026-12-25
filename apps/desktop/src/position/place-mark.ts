// The mark kept beside a place while no page shows its file (`found-again.ts` in core): what stood there, made from the
// document as the view has it, and the place found by it once the file is read again.
import { findPlace, placeMark } from '@marxy/core';
import { headingChain, headingsOf } from '../frame/address.ts';
import type { RenderedView } from '../view/rendered-view.ts';

type Marking = Pick<RenderedView, 'store'>;

/**
 * The mark of a place in the document `view` shows; undefined with no text document, or nothing to tell the place by. The
 * file's very top has none: a reader there reads whatever comes first, and stays at the top when text is put above.
 */
export function markAt(view: Marking, place: { readonly byteOffset: number; readonly fraction: number }): string | undefined {
  const at = place.byteOffset;
  if (at === 0 && place.fraction === 0) return undefined;
  const store = view.store();
  if (!store) return undefined;
  // unfolded: the place is a byte of the store's document, whatever is typed over it
  const snap = store.snapshot();
  // A document that opened in Source has no parse until it is asked for: its place has no heading till then.
  const headings = store.parsed() ? headingsOf(snap.ast) : [];
  const under = headingChain(headings, at).reverse();
  return placeMark(snap.buffer.bytes, at, under.map((i) => headings[i]!.start));
}

/** Where byte `at`, held with `mark` while its pane was closed, is in the document `view` shows now. */
export function placeAgain(view: Marking, at: number, mark: string | undefined): number {
  const bytes = view.store()?.snapshot().buffer.bytes; // unfolded: as in markAt
  const found = bytes && mark !== undefined ? findPlace(bytes, { byteOffset: at, fraction: 0 }, mark) : null;
  return found?.byteOffset ?? at;
}
