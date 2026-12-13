// A mixed-ending file's CRLF lines. The editor joins such a file's lines with `\n` (`lineSeparatorFor`), so each CRLF line's
// CR is a character at the end of its line, and the caret could rest between the CR and its LF: End then typing, Backspace
// and Enter would then change a line ending the reader never touched. This guard keeps a CR and its LF one unit: the caret
// never rests between them, a deletion takes both or neither, and Enter on a CRLF line writes a CRLF. It needs no DOM.

import { EditorSelection, EditorState, Transaction, type ChangeSpec, type Extension, type TransactionSpec } from '@codemirror/state';
import type { Text } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';

const CR = String.fromCharCode(13);
const LF = String.fromCharCode(10);

/** True when `pos` sits between a CR and the LF after it. */
function splitAt(doc: Text, pos: number): boolean {
  return pos > 0 && pos < doc.length && doc.sliceString(pos - 1, pos + 1) === '\r\n';
}

/** A caret position that rests outside a CRLF: between them it steps over (forward) or back before the CR. */
function settle(doc: Text, pos: number, forward: boolean): number {
  return splitAt(doc, pos) ? (forward ? pos + 1 : pos - 1) : pos;
}

/** One change after the guard widened it, with where it lands in the editor's own result and in the guarded one. */
interface Piece {
  fromB: number;
  toB: number;
  newFromB: number;
  newLen: number;
}

function guard(tr: Transaction): TransactionSpec | Transaction {
  const doc = tr.startState.doc;
  if (!tr.docChanged) {
    const sel = tr.newSelection;
    if (!sel.ranges.some((r) => splitAt(doc, r.anchor) || splitAt(doc, r.head))) return tr;
    // Moving right from before a CR carries the caret past the LF; every other arrival goes back before the CR.
    const was = tr.startState.selection.main.head;
    const ranges = sel.ranges.map((r) => EditorSelection.range(settle(doc, r.anchor, false), settle(doc, r.head, splitAt(doc, r.head) && r.head - 1 === was), r.goalColumn));
    return { selection: EditorSelection.create(ranges, sel.mainIndex), userEvent: tr.annotation(Transaction.userEvent) as string | undefined, scrollIntoView: tr.scrollIntoView };
  }
  const pieces: Piece[] = [];
  const changes: ChangeSpec[] = [];
  let touched = false;
  let grown = 0;
  tr.changes.iterChanges((fromA, toA, fromB, toB, inserted) => {
    let from = fromA;
    let to = toA;
    let insert = inserted.toString();
    // Enter clears the blanks after the caret, and a line's CR counts as one: the CR stays, and the new break is a CRLF.
    const crLine = insert.startsWith(LF) && toA > fromA && toA === doc.lineAt(toA).to && doc.sliceString(toA - 1, toA) === CR;
    if (crLine) to = toA - 1;
    if (splitAt(doc, from)) {
      // An insertion at a split goes before the CR; a deletion that starts at the LF takes the CR with it.
      from -= 1;
      if (toA === fromA) to = from;
    }
    if (to > fromA && !crLine && splitAt(doc, to)) to += 1;
    if (insert.startsWith('\n') && doc.lineAt(toA).text.endsWith('\r')) insert = `\r${insert}`;
    if (from !== fromA || to !== toA || insert !== inserted.toString()) touched = true;
    changes.push({ from, to, insert });
    pieces.push({ fromB, toB, newFromB: from + grown, newLen: insert.length });
    grown += insert.length - (to - from);
  });
  if (!touched) return tr;
  const sel = tr.newSelection;
  // A position of the editor's own result, as it falls once the changes were widened.
  const where = (q: number): number => {
    let at = q;
    for (const p of pieces) {
      if (q >= p.toB) at = p.newFromB + p.newLen + (q - p.toB);
      else if (q > p.fromB) at = p.newFromB + Math.min(q - p.fromB, p.newLen);
    }
    return at;
  };
  return {
    changes,
    selection: EditorSelection.create(sel.ranges.map((r) => EditorSelection.range(where(r.anchor), where(r.head))), sel.mainIndex),
    userEvent: tr.annotation(Transaction.userEvent) as string | undefined,
    scrollIntoView: tr.scrollIntoView,
    effects: tr.effects,
  };
}

/** The guard as an extension: the transaction filter. */
export function lineEndingGuard(): Extension {
  return EditorState.transactionFilter.of((tr) => {
    // Only a user's edit and move is guarded; a programmatic load or read-back is the text it was given.
    if (tr.annotation(Transaction.userEvent) === undefined) return tr;
    return guard(tr);
  });
}

/** Right arrow (and Shift+Right) from before a CR: past the LF, in one step. Not handled elsewhere. */
export function stepOverCrlf(view: EditorView, extend: boolean): boolean {
  const { state } = view;
  const { main } = state.selection;
  if (!extend && !main.empty) return false;
  const head = main.head;
  if (!splitAt(state.doc, head + 1)) return false;
  const to = head + 2;
  view.dispatch({ selection: extend ? EditorSelection.range(main.anchor, to) : EditorSelection.cursor(to), userEvent: 'select', scrollIntoView: true });
  return true;
}
