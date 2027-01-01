// CodeMirror 6 Source editor: lazy-loaded, byte-faithful doc, marxy theme.

import type { Buffer } from '@marxy/core';
import type { EditorView } from '@codemirror/view';
import { Compartment, type Extension } from '@codemirror/state';
import { cmDocText, lineSeparatorFor } from './buffer-commit.ts';
import { pageStyleNonce } from './csp-nonce.ts';
import { LARGE_FILE_BYTES } from './language.ts';
import { setLineNumbersChoice } from './line-numbers.ts';
import { columnGuideLook, liveMarxyTheme, NO_GUIDE, NO_MARKS, sourceHang, whitespaceMarks, type SourceLook } from './theme-bridge.ts';
import { resolveColumnGuide, resolveShowWhitespace } from './view-aids.ts';
import { fileTypeOf } from '@marxy/core/src/kind/registry.ts';
import { readAsPath } from '../document/untitled.ts';
import type { TypedPlace } from './typed.ts';
import { save } from '../save.ts';
import { maxLineLengthForFile, tabSizeForFile } from './tab-width.ts';
import { appHandle } from '../commands/app-handle.ts';
import { formatsPath } from './format-ops.ts';
import { lineEndingGuard, stepOverCrlf } from './line-ending-guard.ts';
import { sourceEditChords } from '../commands/source-edit.ts';
import { pushAll } from '@marxy/core/src/util/spread.ts';
import { isMac } from '../platform.ts';
import type { TypedText } from '../drafts/patch.ts';
import type { KeptRows } from '../view/every-row.ts';

export interface SourceEditorOptions {
  readonly parent: HTMLElement;
  readonly buffer: Buffer;
  /** Legacy app passes `false` to mean handbook default; only `true` forces on. */
  readonly lineNumbers?: boolean;
  readonly readingLinePx?: number;
  /**
   * Called synchronously, just before the editor's first DOM is made and its style sheet joins the page. The
   * caller that is about to hide a long page behind the editor hides it here: a new style sheet restyles every
   * element that is not hidden, and a long page of paragraphs costs seconds to restyle.
   */
  readonly beforeMount?: () => void;
  /** Why a change the reader types is refused now (a read-only store's words), or null when the document takes it: asked at each change. */
  readonly refusal?: () => string | null;
  /** Called with every change to the text. */
  readonly onTyped?: () => void;
}

export interface SourceEditor {
  readonly view: EditorView;
  readonly buffer: Buffer;
  destroy(): void;
  replaceBuffer(buffer: Buffer): void;
  /** Byte `byteOffset` of the buffer at the reading line. */
  scrollToByte(byteOffset: number): void;
  /** A position of the editor's text at the reading line. */
  scrollToPos(pos: number): void;
  /** The bytes a position of the editor's text stands at, and the position for a byte (`TypingRecord`). */
  placeAt(pos: number): TypedPlace;
  posAt(byte: number): number;
  docText(): string;
  /** What was typed and not folded into the buffer; with `of`, what was typed over those bytes (`TypingRecord.typed`). */
  typed(of?: Uint8Array): TypedText | null;
  setLineNumbers(on: boolean): void;
  /** The notes about the file, in order; empty for an editor with no frame. */
  notes(): readonly { readonly from: number; readonly words: string }[];
  /** Every line of the text, which the editor draws a screen of. */
  readonly lines: KeptRows;
}

const lineNumbersCompartment = new Compartment();
/** Show whitespace and the column guide: a Source editor has both, the block editor inside Rendered neither. */
const whitespaceCompartment = new Compartment();
const columnGuideCompartment = new Compartment();
const tabSizeCompartment = new Compartment();
const lineSeparatorCompartment = new Compartment();
export const languageCompartment = new Compartment();
const themeCompartment = new Compartment();
/** Holds the editor's history, so `clearHistory` can drop it: CodeMirror has no other way to forget what it can undo. */
const historyCompartment = new Compartment();

/**
 * Forgets everything the editor can undo or redo. The history is a list of changes in the positions of the text they
 * were made in, and mapping them through a change from outside (the document replaced, the line separator swapped, a
 * Rendered undo) does not make them mean the same thing: an undo then inserts or deletes at a place the reader never
 * edited, and the bytes it writes are bytes nobody asked for. The store's history is the one that
 * survives such a change; the editor starts a new one.
 */
export function clearHistory(view: EditorView): void {
  const held = historyCompartment.get(view.state);
  if (held === undefined) return;
  view.dispatch({ effects: historyCompartment.reconfigure([]) });
  view.dispatch({ effects: historyCompartment.reconfigure(held) });
}

/**
 * The live editor in each Source mount, newest last. One per mount, not one per page: two panes
 * each have a mount, and one view clearing its own editor must not destroy the other's.
 */
const editors = new Map<HTMLElement, SourceEditor>();

/** Dynamic import boundary: CM6 stays off the startup path. */
export async function loadCodeMirror(): Promise<typeof import('./editor-cm6.ts')> {
  return import('./editor-cm6.ts');
}

/**
 * The editor mounted in `parent`; without one, the focused pane's: the running app's focused pane
 * names its mount, and that mount's editor is the one keys and commands mean, or null when that pane has
 * none (it shows Rendered). With no app in the page (the editor's own harness), the one mounted last.
 */
export function activeSourceEditor(parent?: HTMLElement): SourceEditor | null {
  const mount = parent ?? focusedSourceMount();
  if (mount) return editors.get(mount) ?? null;
  return [...editors.values()].at(-1) ?? null;
}

/** The focused pane's Source mount, from the running app; null with none. */
function focusedSourceMount(): HTMLElement | null {
  return appHandle()?.panes?.().focused.parts.source ?? null;
}

/** Create a Source editor for `buffer` in `opts.parent`; the editor already there takes the buffer instead. */
export async function createSourceEditor(opts: SourceEditorOptions): Promise<SourceEditor> {
  const existing = editors.get(opts.parent);
  if (existing) {
    existing.replaceBuffer(opts.buffer);
    // The mount takes another file: its kind and `.editorconfig` say where the guide is.
    void refreshColumnGuide(existing.view, opts.buffer.path);
    return existing;
  }
  const cm = await loadCodeMirror();
  const built = await cm.createSourceEditor(opts, { lineNumbersCompartment, tabSizeCompartment, lineSeparatorCompartment, languageCompartment });
  const rawDestroy = built.destroy.bind(built);
  // `wrapper` is only read inside its own `destroy`, which runs after this literal is fully built and
  // registered; comparing against `built` (the pre-wrap object) would never match the registered
  // wrapper, so a torn-down editor would look reusable to the next mount.
  const wrapper: SourceEditor = {
    ...built,
    // A spread copies a getter's value once; read through so `buffer` follows replaceBuffer.
    get buffer() {
      return built.buffer;
    },
    destroy() {
      rawDestroy();
      if (editors.get(opts.parent) === wrapper) editors.delete(opts.parent);
    },
  };
  editors.set(opts.parent, wrapper);
  return wrapper;
}

/**
 * Whether Source wraps this file's lines: Markdown and the text family do, with a hang; a code
 * file scrolls sideways, because a wrapped Python or YAML line reads as another statement
 * (06-code.md, "Wrap or scroll?"). A scratch document is Markdown until it is named.
 */
export function sourceWraps(path: string): boolean {
  const kind = fileTypeOf(readAsPath(path))?.kind;
  return kind === 'markdown' || kind === 'text';
}

/** Whether wrapping and grammar should be disabled for this buffer. */
export function isLargeSourceFile(buffer: Buffer): boolean {
  return buffer.bytes.length > LARGE_FILE_BYTES;
}

/** Initial doc string and line separator for CM6 (the separator rule is `lineSeparatorFor`). */
export function editorDocConfig(buffer: Buffer): { doc: string; lineSeparator: '\n' | '\r\n' | '\r' } {
  return {
    doc: cmDocText(buffer),
    lineSeparator: lineSeparatorFor(buffer),
  };
}

async function foldingExtensions(): Promise<Extension[]> {
  // Every fold counts the lines it hides; the placeholder is text in the flow, and a click on it unfolds.
  const { countedFolding } = await import('./depth-fold.ts');
  return countedFolding();
}

/** Line numbers, and the fold gutter beside them only where folding is on: no gutter of folds alone. */
async function gutterExtensions(folding: boolean): Promise<Extension[]> {
  const { lineNumbers } = await import('@codemirror/view');
  if (!folding) return [lineNumbers()];
  const { foldGutter } = await import('@codemirror/language');
  // The fold column is first, so the numbers sit against the text at an exact distance. A chevron shows while the
  // pointer is over the gutter; a folded line's marker stays (nothing hidden silently, commitment 4).
  return [foldGutter({ markerDOM: foldMarker }), lineNumbers()];
}

/** A fold gutter marker: the chevron, with a class that says whether it opens or closes a fold. */
function foldMarker(open: boolean): HTMLElement {
  const marker = document.createElement('span');
  marker.className = open ? 'marxy-fold-open' : 'marxy-fold-closed';
  marker.textContent = open ? '⌄' : '›';
  marker.title = open ? 'Fold line' : 'Unfold line';
  return marker;
}

/** Base extensions shared by create and tests. */
export async function baseExtensions(
  buffer: Buffer,
  lineNumbers: boolean,
  compartments?: { lineNumbersCompartment: Compartment; tabSizeCompartment: Compartment; lineSeparatorCompartment?: Compartment; languageCompartment?: Compartment },
  island = false,
): Promise<Extension[]> {
  const { history, defaultKeymap, historyKeymap, selectParentSyntax } = await import('@codemirror/commands');
  const { EditorState } = await import('@codemirror/state');
  const { EditorView, drawSelection, highlightActiveLine, keymap } = await import('@codemirror/view');
  const { search, searchKeymap } = await import('@codemirror/search');
  // The find panel is CodeMirror's, with Replace and Replace all Marxy's: Replace all opens a preview and changes nothing
  // until Apply.
  const { createReplacePanel } = await import('./replace-sheet.ts');
  const { withoutRegistryChords } = await import('./structure.ts');
  const { pasteExtension } = await import('./paste.ts');
  const { strayBytes, readBack } = await import('./stray-bytes.ts');

  const { lineSeparator } = editorDocConfig(buffer);
  const tabSize = await tabSizeForFile(buffer.path);
  const lnOn = lineNumbers;
  const lnComp = compartments?.lineNumbersCompartment ?? lineNumbersCompartment;
  const sepComp = compartments?.lineSeparatorCompartment ?? lineSeparatorCompartment;
  const tabComp = compartments?.tabSizeCompartment ?? tabSizeCompartment;

  // The in-place block editor is the one caller that passes `island`: an island inside Rendered's page, which keeps
  // Rendered's code metrics. Every other mount is Source and wears its own.
  const wraps = sourceWraps(buffer.path) && !isLargeSourceFile(buffer);
  const look: SourceLook = island ? 'island' : wraps ? 'prose' : 'code';
  const exts: Extension[] = [
    // CodeMirror styles itself with runtime <style> elements; the release CSP refuses any without its nonce.
    EditorView.cspNonce.of(pageStyleNonce()),
    // The read-back of a save joins the edit before it (stray-bytes.ts `readBack`); every other join is the default's.
    historyCompartment.of(history({ joinToEvent: (tr, adjacent) => adjacent || tr.annotation(readBack) === true })),
    // Several selections: next and all occurrences add ranges, which a single-selection state drops.
    EditorState.allowMultipleSelections.of(true),
    // Paste with HTML on the pasteboard becomes Markdown; any other paste is the editor's own.
    pasteExtension(),
    search({ createPanel: createReplacePanel }),
    drawSelection(),
    highlightActiveLine(),
    // Special characters marked as before, and a byte that is not UTF-8 shown as its value; no lone surrogate
    // the editor holds for one leaves it on a copy, a cut or a drag. The block editor has the same.
    strayBytes(),
    // Save and Save as work from either mode. The document-level chord handler leaves editable
    // targets alone, so the editor answers these two itself and nothing else of Rendered mode leaks in.
    // A CR and its LF are one step for the caret and one unit for an edit, in a file whose lines end in both ways.
    lineEndingGuard(),
    keymap.of([
      { key: 'ArrowRight', run: (view) => stepOverCrlf(view, false) },
      { key: 'Shift-ArrowRight', run: (view) => stepOverCrlf(view, true) },
      {
        key: 'Mod-s',
        preventDefault: true,
        run: () => {
          // With review_changes on, the patch is read before saving, as in Rendered (changes/save-door.ts).
          void import('../changes/save-door.ts').then((m) => m.saveOrReadChanges());
          return true;
        },
      },
      {
        key: 'Mod-Shift-s',
        preventDefault: true,
        run: () => {
          void save({ as: true });
          return true;
        },
      },
      // The chords the command registry binds in Source are its alone, so a press runs one thing.
      ...withoutRegistryChords([...defaultKeymap, ...historyKeymap, ...searchKeymap], sourceEditChords(), isMac()),
      // `Mod+I` is Italic in a Markdown file (the registry's) and CodeMirror's select-parent-syntax in every other file: the
      // file the editor holds now decides, so a mount that takes another file follows it.
      {
        key: 'Mod-i',
        run: (view) => {
          const held = [...editors.values()].find((e) => e.view === view);
          return held !== undefined && formatsPath(held.buffer.path) ? false : selectParentSyntax(view);
        },
      },
    ]),
    // A compartment: a reload that changes the file's line-ending class swaps it.
    sepComp.of(EditorState.lineSeparator.of(lineSeparator)),
    tabComp.of(EditorState.tabSize.of(tabSize)),
    liveMarxyTheme(themeCompartment, look),
    // View only: decorations and a pseudo-element, never a byte. The block editor in Rendered's page has neither.
    whitespaceCompartment.of(!island && resolveShowWhitespace() ? whitespaceMarks() : NO_MARKS),
    columnGuideCompartment.of(island ? [] : columnGuideLook(resolveColumnGuide(buffer.path, await maxLineLengthForFile(buffer.path)))),
    lnComp.of(lnOn ? await gutterExtensions(!isLargeSourceFile(buffer)) : []),
  ];
  if (!isLargeSourceFile(buffer)) {
    // The island wraps as it always has; Source wraps Markdown with a hang and scrolls code.
    if (look === 'island' || wraps) exts.push(EditorView.lineWrapping);
    if (wraps && look === 'prose') exts.push(sourceHang());
    pushAll(exts, (await foldingExtensions()));
  }
  // The language is attached after the mount (`attachLanguage`): the text never waits on a grammar (commitment 5). A large
  // file's holds only colour, and only when the reader asks for it anyway.
  exts.push((compartments?.languageCompartment ?? languageCompartment).of([]));
  return exts;
}

export async function reconfigureTabSize(view: EditorView, path: string, compartment: Compartment = tabSizeCompartment): Promise<void> {
  const { EditorState } = await import('@codemirror/state');
  const size = await tabSizeForFile(path);
  view.dispatch({ effects: compartment.reconfigure(EditorState.tabSize.of(size)) });
}

export function toggleLineNumbersInView(view: EditorView, on: boolean, compartment: Compartment = lineNumbersCompartment): void {
  void (async () => {
    const { foldState } = await import('@codemirror/language');
    // `foldState` is installed by `codeFolding`, which large files do not get.
    const folding = view.state.field(foldState, false) !== undefined;
    view.dispatch({ effects: compartment.reconfigure(on ? await gutterExtensions(folding) : []) });
  })();
  setLineNumbersChoice(on);
}

/** Whether `view` draws whitespace marks now. */
export function hasWhitespaceMarks(view: EditorView): boolean {
  const held = whitespaceCompartment.get(view.state);
  return held !== undefined && held !== NO_MARKS;
}

/** Show whitespace on or off in `view`; the choice itself is `view-aids.ts`'s and the command's. */
export function setShowWhitespaceInView(view: EditorView, on: boolean): void {
  view.dispatch({ effects: whitespaceCompartment.reconfigure(on ? whitespaceMarks() : NO_MARKS) });
}

/** The column guide in `view` at `column`, or none for null. */
export function setColumnGuideInView(view: EditorView, column: number | null): void {
  view.dispatch({ effects: columnGuideCompartment.reconfigure(columnGuideLook(column)) });
}

/** Whether `view` draws a column guide now. */
export function hasColumnGuide(view: EditorView): boolean {
  const held = columnGuideCompartment.get(view.state);
  return held !== undefined && held !== NO_GUIDE;
}

/** Re-reads the guide for `path` from the choice, the file's kind and its `.editorconfig`, and draws it. */
export async function refreshColumnGuide(view: EditorView, path: string): Promise<void> {
  const column = resolveColumnGuide(path, await maxLineLengthForFile(path));
  if (view.dom.isConnected) setColumnGuideInView(view, column);
}

export { cmDocText, lineSeparatorFor };
