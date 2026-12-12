// A mixed-ending file's CRLF lines under the editor's own commands, over a real CodeMirror state with no DOM: the bytes go
// in through `cmDocText`, a key's command runs, and the bytes come out through `leaveSourceMode`.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deleteCharBackward, deleteCharForward, insertNewlineAndIndent } from '@codemirror/commands';
import { EditorSelection, EditorState, Transaction, type TransactionSpec } from '@codemirror/state';
import type { EditorView } from '@codemirror/view';
import { createBuffer } from '@marxy/core';
import { cmDocText, leaveSourceMode, lineSeparatorFor } from './buffer-commit.ts';
import { lineEndingGuard, stepOverCrlf } from './line-ending-guard.ts';

/** End and Shift+End as the editor's line-boundary commands land: on the line's end, which is after a CR. */
function lineEnd(view: EditorView, extend: boolean): void {
  const { main } = view.state.selection;
  const to = view.state.doc.lineAt(main.head).to;
  view.dispatch({ selection: EditorSelection.range(extend ? main.anchor : to, to), userEvent: 'select' });
}

const enc = new TextEncoder();
const dec = new TextDecoder();

/** A view stand-in over a state: `dispatch` applies the spec as the editor would, through the guard. */
function open(text: string, at: number) {
  const buffer = createBuffer('a.txt', enc.encode(text));
  const view: { state: EditorState; dispatch: (...specs: unknown[]) => void } = {
    state: EditorState.create({
      doc: cmDocText(buffer),
      selection: EditorSelection.cursor(at),
      extensions: [EditorState.lineSeparator.of(lineSeparatorFor(buffer)), lineEndingGuard()],
    }),
    dispatch: (...specs: unknown[]) => {
      const tr = specs[0] instanceof Transaction ? specs[0] : view.state.update(specs[0] as TransactionSpec);
      view.state = tr.state;
    },
  };
  return {
    view: view as unknown as EditorView,
    bytes: () => {
      const r = leaveSourceMode(buffer, view.state.doc.toString());
      return dec.decode(r.buffer.bytes);
    },
    head: () => view.state.selection.main.head,
  };
}

const MIXED = 'one\r\ntwo\nthree\r\n';

test('End on a CRLF line rests before the CR, so typing keeps the ending', () => {
  const s = open(MIXED, 1);
  lineEnd(s.view, false);
  assert.equal(s.head(), 3);
  s.view.dispatch({ changes: { from: s.head(), insert: 'X' }, userEvent: 'input.type' });
  assert.equal(s.bytes(), 'oneX\r\ntwo\nthree\r\n');
});

test('Shift+End selects the text and not the CR', () => {
  const s = open(MIXED, 1);
  lineEnd(s.view, true);
  assert.equal(s.view.state.selection.main.to, 3);
});

test('Backspace at the start of the next line takes the whole CRLF', () => {
  const s = open(MIXED, 5);
  deleteCharBackward(s.view);
  assert.equal(s.bytes(), 'onetwo\nthree\r\n');
  assert.equal(s.head(), 3);
});

test('Delete at the end of a CRLF line takes the whole CRLF', () => {
  const s = open(MIXED, 3);
  deleteCharForward(s.view);
  assert.equal(s.bytes(), 'onetwo\nthree\r\n');
});

test('Enter before a CRLF writes a CRLF and leaves the old one', () => {
  const s = open(MIXED, 3);
  insertNewlineAndIndent(s.view);
  assert.equal(s.bytes(), 'one\r\n\r\ntwo\nthree\r\n');
  assert.equal(s.head(), 5);
});

test('Enter mid-line on a LF line writes a LF', () => {
  const s = open(MIXED, 6);
  insertNewlineAndIndent(s.view);
  assert.equal(s.bytes(), 'one\r\nt\nwo\nthree\r\n');
});

test('Right arrow from before a CR steps past the LF', () => {
  const s = open(MIXED, 3);
  assert.equal(stepOverCrlf(s.view, false), true);
  assert.equal(s.head(), 5);
});

test('a caret placed between a CR and its LF moves before the CR', () => {
  const s = open(MIXED, 0);
  s.view.dispatch({ selection: EditorSelection.cursor(4), userEvent: 'select.pointer' });
  assert.equal(s.head(), 3);
});

test('an insertion between a CR and its LF goes before the CR and takes nothing', () => {
  const s = open(MIXED, 0);
  s.view.dispatch({ changes: { from: 4, insert: 'X' }, userEvent: 'input.type' });
  assert.equal(s.bytes(), 'oneX\r\ntwo\nthree\r\n');
});

test('a CRLF-only file is unchanged by the guard', () => {
  const s = open('a\r\nb\r\n', 1);
  lineEnd(s.view, false);
  deleteCharForward(s.view);
  assert.equal(s.bytes(), 'ab\r\n');
});
