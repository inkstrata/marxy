// Every line of Source's text, for paper: the editor draws only the lines near the screen, in a box that scrolls. They are
// drawn as Read draws a big file's lines, with the numbers when the gutter is up, a code file's colours and the marks
// on what cannot be seen; a line folded away is there like any other, and a long one wraps under itself.
import { invisibleSegments } from '@marxy/core';
import type { EditorView } from '@codemirror/view';
import { appendInvisibleSegments } from '../render/invisibles-dom.ts';
import type { EveryRow, KeptRows } from '../view/every-row.ts';
import type { PaperColours } from './paper-colours.ts';
import { strayByteMarker } from './stray-bytes.ts';

/** The most of one line, in UTF-16 units: about 200 sheets of a file that is all one line. */
export const LINE_MAX = 1_000_000;

/** Text with nothing in it to mark. */
const PLAIN = /^[\t\x20-\x7e]*$/;
const STRAY = /([\uDC80-\uDCFF])/u;

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** What a colour is made of: its class, and the language a fence's words are in (one lowercase token, fence-lang.ts). */
interface Spec {
  readonly class?: string;
  readonly attributes?: Readonly<Record<string, string>>;
}
const inLang = (attributes: Spec['attributes']): string => (attributes?.['data-marxy-lang'] ? ` data-marxy-lang="${attributes['data-marxy-lang']}"` : '');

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

/** The lines of `view`, as whoever wants them all asks: still once its colours are read, which are held until they are asked for. */
export function linesOfEditor(view: EditorView, mount: HTMLElement): KeptRows {
  let read: PaperColours | null = null;
  return {
    every() {
      const colours = read?.doc === view.state.doc ? read : null;
      read = null;
      return everyLineOf(view, mount, colours);
    },
    async still(most = view.state.doc.lines) {
      read = await (await import('./paper-colours.ts')).coloursOf(view, most);
    },
  };
}

function everyLineOf(view: EditorView, mount: HTMLElement, colours: PaperColours | null): EveryRow {
  const { state } = view;
  const { doc } = state;
  const numbers = view.dom.querySelector('.cm-lineNumbers') !== null;

  const textOf = (from: number, to: number): string => {
    let out = '';
    let at = from;
    colours?.marks.between(from, to, (s, e, mark) => {
      const start = Math.max(s, at);
      const end = Math.min(e, to);
      if (end <= start) return;
      const { class: colour, attributes } = mark.spec as Spec;
      out += `${marked(doc.sliceString(at, start))}<span class="${colour}"${inLang(attributes)}>${marked(doc.sliceString(start, end))}</span>`;
      at = end;
    });
    return out + marked(doc.sliceString(at, to));
  };

  /** The language of the fence the line at `from` is in: a theme's colours for it, as on the screen. */
  const scopeOf = (from: number): string => {
    let lang = '';
    colours?.scopes.between(from, from, (s, e, scope) => void (s === from && e === from && (lang = inLang((scope.spec as Spec).attributes))));
    return lang;
  };

  return {
    unit: 'line',
    where: 'Source',
    stand: mount,
    count: doc.lines,
    lineOf: (k) => k,
    html(k) {
      const line = doc.line(k + 1);
      const cut = line.length > LINE_MAX;
      // An empty line is a line high.
      const text = line.length === 0 ? '<br>' : textOf(line.from, cut ? line.from + LINE_MAX : line.to) + (cut ? ` <em>… the first ${LINE_MAX.toLocaleString('en-GB')} of this line’s ${line.length.toLocaleString('en-GB')} characters</em>` : '');
      const body = `<span class="marxy-lines-text"${scopeOf(line.from)}>${text}</span>`;
      return numbers ? `<div class="marxy-lines-row"><span class="marxy-lines-no">${k + 1}</span>${body}</div>` : body;
    },
    sheet() {
      const page = document.createElement('article');
      page.className = 'marxy-article';
      const rows = document.createElement('div');
      rows.className = 'marxy-lines-body marxy-source-lines';
      rows.style.setProperty('--marxy-lines-digits', String(String(doc.lines).length));
      const { marxyLang: lang } = view.dom.dataset;
      if (lang !== undefined) rows.dataset.marxyLang = lang;
      rows.style.tabSize = String(state.tabSize);
      page.append(rows);
      return { page, rows };
    },
  };
}
