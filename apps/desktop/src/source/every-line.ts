// Every line of Source's text, for paper: the editor draws only the lines near the screen, in a box that scrolls. They are
// drawn as Read draws a big file's lines, with the numbers when the gutter is up, a code file's colours and the marks
// on what cannot be seen; a line folded away is there like any other, and a long one wraps under itself.
import { invisibleSegments } from '@marxy/core';
import type { EditorView } from '@codemirror/view';
import { appendInvisibleSegments } from '../render/invisibles-dom.ts';
import type { EveryRow, KeptRows } from '../view/every-row.ts';
import { coloursRead, runMarks } from './colour.ts';
import { strayByteMarker } from './stray-bytes.ts';

/** The most of one line, in UTF-16 units: about 200 sheets of a file that is all one line. */
export const LINE_MAX = 1_000_000;

/** Text with nothing in it to mark. */
const PLAIN = /^[\t\x20-\x7e]*$/;
const STRAY = /([\uDC80-\uDCFF])/u;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** A piece of a line as markup: a byte that is not text, and a character no one would see, marked. */
function marked(text: string): string {
  if (PLAIN.test(text)) return esc(text);
  const box = document.createElement('span');
  text.split(STRAY).forEach((piece, i) => {
    const byte = i % 2 === 1 ? strayByteMarker(piece.charCodeAt(0)) : null;
    if (byte) box.append(byte);
    else if (piece !== '') appendInvisibleSegments(box, invisibleSegments(piece, { inCode: true, sourceStart: 1 }));
  });
  return box.innerHTML;
}

/** The lines of `view`, as whoever wants them all asks: still once a code file's colours are read. */
export const linesOfEditor = (view: EditorView, mount: HTMLElement): KeptRows => ({ every: () => everyLineOf(view, mount), still: () => coloursRead(view) });

function everyLineOf(view: EditorView, mount: HTMLElement): EveryRow {
  const { state } = view;
  const { doc } = state;
  const colours = state.field(runMarks, false);
  const numbers = view.dom.querySelector('.cm-lineNumbers') !== null;

  const textOf = (from: number, to: number): string => {
    let out = '';
    let at = from;
    colours?.between(from, to, (s, e, mark) => {
      const start = Math.max(s, at);
      const end = Math.min(e, to);
      if (end <= start) return;
      const { class: colour } = mark.spec as { readonly class: string };
      out += `${marked(doc.sliceString(at, start))}<span class="${colour}">${marked(doc.sliceString(start, end))}</span>`;
      at = end;
    });
    return out + marked(doc.sliceString(at, to));
  };

  return {
    unit: 'line',
    stand: mount,
    count: doc.lines,
    lineOf: (k) => k,
    html(k) {
      const line = doc.line(k + 1);
      const cut = line.length > LINE_MAX;
      // An empty line is a line high.
      const text = line.length === 0 ? '<br>' : textOf(line.from, cut ? line.from + LINE_MAX : line.to) + (cut ? ` <em>… the first ${LINE_MAX.toLocaleString('en-GB')} of this line’s ${line.length.toLocaleString('en-GB')} characters</em>` : '');
      const body = `<span class="marxy-lines-text">${text}</span>`;
      return numbers ? `<div class="marxy-lines-row"><span class="marxy-lines-no">${k + 1}</span>${body}</div>` : body;
    },
    sheet() {
      const page = document.createElement('article');
      page.className = 'marxy-article';
      const rows = document.createElement('div');
      rows.className = 'marxy-lines-body';
      rows.style.setProperty('--marxy-lines-digits', String(String(doc.lines).length));
      rows.style.tabSize = String(state.tabSize);
      page.append(rows);
      return { page, rows };
    },
  };
}
