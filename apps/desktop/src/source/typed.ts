// What was typed in Source and is not in the document's store yet, as places in the file's bytes. The editor's own record of
// each change is folded into its record of the changes since its text last was the buffer's: work on the change, never on
// the text, so a key in a 5 MB file costs what it costs in a small one.
import { ChangeSet, type Extension, type Text } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { byteToUtf16, encodeSourceText, sourceTextOf, type Buffer } from '@marxy/core';
import type { Splice, TypedText } from '../drafts/patch.ts';
import { lineSeparatorFor } from './buffer-commit.ts';
import { utf16ToCmPos } from './cm-position.ts';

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
  /** The bytes of the editor's position `pos` (`placeIn`). */
  placeAt(pos: number): TypedPlace;
  /** The editor's position for a byte of the buffer: past what was typed there. */
  posAt(byte: number): number;
}

/** One place in the editor, in the bytes it was typed over and in the bytes a fold would write. */
export interface TypedPlace {
  /** Where it stands in the buffer; for a place inside typed text, where that text goes in. */
  readonly over: number;
  readonly typed: number;
}

/** The byte of `over` for a position in `doc`, its text. The editor counts a line break as one, whatever the file writes; the buffer's text has the mark the editor's lacks. */
function byteIn({ over, doc }: Pick<Typing, 'over' | 'doc'>): (pos: number) => number {
  const { offsets } = sourceTextOf(over);
  const extra = lineSeparatorFor(over).length - 1;
  return (pos) => offsets.at(pos + (doc.lineAt(pos).number - 1) * extra + (over.bom ? 1 : 0));
}

/** Typed text as a fold writes it: in a CRLF file no line ends in a lone LF. */
function written(over: Buffer, inserted: Text, to = inserted.length): Uint8Array {
  const text = inserted.sliceString(0, to, lineSeparatorFor(over));
  return encodeSourceText(over.eol === 'crlf' ? text.replace(/\r\n|\n/g, '\r\n') : text);
}

const splicesOf = new WeakMap<ChangeSet, Splice[]>();

/** `changes`, made to the editor's text `doc` of `over`, as splices of `over`'s bytes; worked out once per change. */
export function splicesIn({ over, doc, changes }: Typing): Splice[] {
  let out = splicesOf.get(changes);
  if (out) return out;
  const byteAt = byteIn({ over, doc });
  splicesOf.set(changes, (out = []));
  changes.iterChanges((from, to, _fromNow, _toNow, inserted) => {
    out.push({ start: byteAt(from), end: byteAt(to), text: written(over, inserted) });
  });
  return out;
}

/** Where position `pos` of the editor, whose text is `doc` with `changes`, stands in the bytes. */
export function placeIn(typing: Typing, pos: number): TypedPlace {
  const splices = splicesIn(typing);
  const byteAt = byteIn(typing);
  /** How much longer what was typed before `pos` made the bytes; the same position before any of it; the bytes of typed text before `pos`. */
  let longer = 0;
  let was = pos;
  let inside = 0;
  let i = 0;
  typing.changes.iterChanges((from, to, fromNow, toNow, inserted) => {
    const splice = splices[i++]!;
    if (fromNow > pos) return;
    if (pos < toNow) {
      was = from;
      inside = written(typing.over, inserted, pos - fromNow).length;
    } else {
      was = to + pos - toNow;
      longer += splice.text.length - (splice.end - splice.start);
    }
  });
  const over = byteAt(was);
  return { over, typed: over + longer + inside };
}

/** The editor's position for byte `byte` of the buffer it was typed over: past what was typed there. */
export function posIn({ over, doc, changes }: Typing, byte: number): number {
  return changes.mapPos(utf16ToCmPos(over, { doc, lineBreak: lineSeparatorFor(over) }, byteToUtf16(over, byte)), 1);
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
    placeAt: (pos) => placeIn(now, pos),
    posAt: (byte) => posIn(now, byte),
  };
}
