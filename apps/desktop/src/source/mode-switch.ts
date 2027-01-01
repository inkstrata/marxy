// Position and selection mapping across Rendered ↔ Source.

import { type Buffer, byteToUtf16 } from '@marxy/core';
import { EditorView } from '@codemirror/view';
import { type CmStateLike, utf16ToCmPos } from './cm-position.ts';

/** The CodeMirror position for a reading-position byte offset. */
export function renderedByteToCmPos(buffer: Buffer, state: CmStateLike, byteOffset: number): number {
  return utf16ToCmPos(buffer, state, byteToUtf16(buffer, byteOffset));
}

/**
 * The reader's place in Source: where the line on the reading line starts in the editor's text, `readingLinePx` below the
 * top of the window, and how far down that line the reading line falls. In the frame CodeMirror's own
 * scroller moves (frame.css fixes the mount under the head); elsewhere the window may. The line is found
 * from the document's top in window coordinates, which follows either. `scrollSourceTo` puts the
 * position back there.
 */
export function sourceReadingPosition(view: EditorView, readingLinePx: number): { readonly pos: number; readonly fraction: number } {
  const height = readingLinePx - view.documentTop;
  const line = view.lineBlockAtHeight(height);
  const fraction = line.height > 0 ? Math.min(1, Math.max(0, (height - line.top) / line.height)) : 0;
  return { pos: line.from, fraction };
}

/**
 * Scroll CodeMirror so position `pos` sits at `readingLinePx` from the viewport top. The reading line is a place in the
 * window; the editor's scroller may start below the window's top (the Source frame's bars sit above it), and
 * CodeMirror measures its margin from the scroller's own top, so the scroller's offset comes off the margin.
 */
export function scrollSourceTo(view: EditorView, pos: number, readingLinePx: number): void {
  // Only when the editor's own scroller is what scrolls: one that has nothing to scroll leaves it to an ancestor (a page
  // that does not give the mount a height), and CodeMirror then measures the margin from that ancestor's top.
  const scroller = view.scrollDOM;
  const scrollerTop = scroller.scrollHeight > scroller.clientHeight + 1 ? Math.max(0, scroller.getBoundingClientRect().top) : 0;
  view.dispatch({
    effects: EditorView.scrollIntoView(pos, { y: 'start', yMargin: Math.max(0, readingLinePx - scrollerTop) }),
  });
}
