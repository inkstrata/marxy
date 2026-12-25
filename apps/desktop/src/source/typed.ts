// What was typed in Source and is not in the document's store yet, as places in the file's bytes. The editor's own record of
// each change is folded into its record of the changes since its text last was the buffer's: work on the change, never on
// the text, so a key in a 5 MB file costs what it costs in a small one.
import { ChangeSet, type Extension, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { encodeSourceText, sourceTextOf, type Buffer } from '@marxy/core';
import type { Splice, TypedText } from '../drafts/patch.ts';
import { lineSeparatorFor } from './buffer-commit.ts';

/** The changes made to `doc`, which reads as `over`. */
interface Typing {
  readonly over: Buffer;
  readonly doc: Text;
  readonly changes: ChangeSet;
}

export interface TypingRecord {
  readonly extension: Extension;
  /** Runs `take`, by which the editor's text becomes `next`'s, and starts the record again from there. */
  taking(view: EditorView, next: Buffer, take: () => void): void;
  /**
   * What was typed since the text last was the buffer's; with `of`, what was typed over those bytes, also when the editor has
   * just been given the bytes it was folded into. Null when the record is over others.
   */
  typed(of?: Uint8Array): Omit<TypedText, 'text'> | null;
}

/** `changes`, made to the editor's text `doc` of `over`, as splices of `over`'s bytes. */
export function splicesIn({ over, doc, changes }: Typing): Splice[] {
  const separator = lineSeparatorFor(over);
  const { offsets } = sourceTextOf(over);
  // The editor counts a line break as one, whatever the file writes; the buffer's text has the mark the editor's lacks.
  const byteAt = (pos: number): number => offsets.at(pos + (doc.lineAt(pos).number - 1) * (separator.length - 1) + (over.bom ? 1 : 0));
  const out: Splice[] = [];
  changes.iterChanges((from, to, _fromNow, _toNow, inserted) => {
    const text = inserted.sliceString(0, inserted.length, separator);
    // As a fold writes it: in a CRLF file no line ends in a lone LF.
    out.push({ start: byteAt(from), end: byteAt(to), text: encodeSourceText(over.eol === 'crlf' ? text.replace(/\r\n|\n/g, '\r\n') : text) });
  });
  return out;
}

/** The record for an editor whose text is `buffer`'s, `doc` in it; `onTyped` is called with every change. */
export function recordTyping(buffer: Buffer, doc: Text, onTyped?: () => void): TypingRecord {
  let now: Typing = { over: buffer, doc, changes: ChangeSet.empty(doc.length) };
  /** The record before this one: a fold gives the editor its new bytes before anyone else hears of it. */
  let last: Typing | null = null;
  return {
    extension: EditorView.updateListener.of((update) => {
      if (!update.docChanged) return;
      now = { ...now, changes: now.changes.compose(update.changes) };
      onTyped?.();
    }),
    taking(view, next, take) {
      const was = now;
      take();
      if (!was.changes.empty) last = was;
      now = { over: next, doc: view.state.doc, changes: ChangeSet.empty(view.state.doc.length) };
    },
    typed(of = now.over.bytes) {
      const found = now.over.bytes === of ? now : last?.over.bytes === of ? last : null;
      return found && { over: found.over, splices: splicesIn(found) };
    },
  };
}
