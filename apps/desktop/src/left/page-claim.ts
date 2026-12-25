// Whether the page may still be moved for something the reader asked of a panel a moment ago. A panel moves the page after
// its own reading and drawing are done, and by then the reader may have asked for another file: theirs is the newer.
import type { AppHandle } from '../app-types.ts';

/** Taken when the reader asks. The answer, asked later: is the focused pane the same one, with nothing opened or asked for in it since? */
export function pageClaim(handle: Pick<AppHandle, 'panes'>): () => boolean {
  const pane = handle.panes().focused;
  const asks = pane.content.asks();
  return () => handle.panes().focused === pane && pane.content.asks() === asks;
}
