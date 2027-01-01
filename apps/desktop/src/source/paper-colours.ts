// The colours of all of Source's text, for paper. The editor colours what is near the screen: a code file's runs are read
// to the end anyway (colour.ts), but Markdown's own marks and its fences only where the reader is, so for a print the
// rest is parsed and read here, a slice at a time and for a bounded while. What is not read by then is printed plain.
import { ensureSyntaxTree, highlightingFor, language, syntaxTree } from '@codemirror/language';
import type { EditorState, Range, Text } from '@codemirror/state';
import { Decoration, type DecorationSet, type EditorView } from '@codemirror/view';
import { highlightTree } from '@lezer/highlight';
import { fenceTokens } from '../render/highlight.ts';
import { fenceBodies, keepRuns, keptRuns, marksFromRuns, runMarks, runsRead } from './colour.ts';
import { fenceScopes } from './fence-lang.ts';

/** The longest a print waits for a text's colours. */
const WAIT_MS = 3000;
/** The longest one slice of the parse holds the window. */
const SLICE_MS = 20;

export interface PaperColours {
  /** The text they are of. */
  readonly doc: Text;
  readonly marks: DecorationSet;
  /** The language of each line of a fence, at the line's start: a theme can colour by it. */
  readonly scopes: DecorationSet;
}

const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

/** The colours of the first `lines` lines of `view`, as the text is when they are all read. */
export async function coloursOf(view: EditorView, lines: number): Promise<PaperColours> {
  const until = performance.now() + WAIT_MS;
  const more = (): boolean => view.dom.isConnected && performance.now() < until;
  while (view.state.field(runsRead, false) === false && more()) await pause(30);
  const runs = view.state.field(runMarks, false);
  if (runs) return { doc: view.state.doc, marks: runs, scopes: Decoration.none };
  for (;;) {
    const { state } = view;
    const read = await structured(state, state.doc.line(Math.min(lines, state.doc.lines)).to, more);
    // Typed on meanwhile: those are the colours of a text that is gone.
    if (view.state.doc === state.doc || !more()) return read;
  }
}

/** The marks the syntax tree gives (Markdown's), and each fence's as Read colours it. */
async function structured(state: EditorState, upto: number, more: () => boolean): Promise<PaperColours> {
  const { doc } = state;
  if (state.facet(language) === null) return { doc, marks: Decoration.none, scopes: Decoration.none };
  let tree = ensureSyntaxTree(state, upto, SLICE_MS);
  while (tree === null && more()) {
    await pause(0);
    tree = ensureSyntaxTree(state, upto, SLICE_MS);
  }
  tree ??= syntaxTree(state);
  const all = [{ from: 0, to: upto }];
  const scopes = fenceScopes(state, all, tree);
  const marks: Range<Decoration>[] = [];
  // A fence's word for its language has that language's own colour, over the tree's.
  const words = new Set<number>();
  scopes.between(0, upto, (from, to, word) => {
    if (to === from) return;
    words.add(from);
    marks.push(word.range(from, to));
  });
  const byClass = new Map<string, Decoration>();
  highlightTree(tree, { style: (tags) => highlightingFor(state, tags) }, (from, to, name) => {
    if (words.has(from)) return;
    let mark = byClass.get(name);
    if (!mark) byClass.set(name, (mark = Decoration.mark({ class: name })));
    marks.push(mark.range(from, to));
  }, 0, upto);
  const read = fenceBodies(state, all, tree).map(async ({ lang, from, to }) => {
    const text = doc.sliceString(from, to, '\n');
    let runs = keptRuns(lang, text);
    if (!runs) {
      const tokens = await fenceTokens(text, lang, more);
      if (tokens) runs = keepRuns(lang, text, tokens);
    }
    if (runs) for (const mark of marksFromRuns(runs, from, to)) marks.push(mark);
  });
  let late: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([Promise.all(read), new Promise((r) => (late = setTimeout(r, WAIT_MS)))]);
  clearTimeout(late);
  return { doc, marks: Decoration.set(marks.slice(), true), scopes };
}
