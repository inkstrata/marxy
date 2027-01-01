// The menus of a pane head's unsaved chip, and of a heading on its spine or in its address, as the head and the address
// give them to the right-click's owner (head.ts, crumbs.ts). The unsaved chip: Save, Read changes, Discard changes, the
// commands their keys run. A heading: go to it, copy its section, fold it. Each row is a verb that exists elsewhere; a row
// that cannot run is left out.
import { sectionRange, type Document, type Heading, type Node } from '@marxy/core';
import type { AppHandle } from '../app-types.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { asTyped } from '../commands/edits.ts';
import { pageText } from '../document/encoding.ts';
import { bufferOfParse, type DocumentStore } from '../document/store.ts';
import { depthsOf, toggleFold } from '../depths/dress.ts';
import type { ContextMenu } from '../menu/context.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { VerbMenuRow } from '../selection/verb-menu.ts';
import { fileHead } from '../files/menu.ts';
import { headingsOf, type HeadingMark } from './address.ts';
import { commandRow } from './command-row.ts';
import { headingAgain, headingGone } from './heading-again.ts';
import type { FramePane } from './types.ts';

/** The pane in front first: a chip's or a heading's verb acts on its own pane's document. */
function focus(handle: AppHandle, pane: FramePane): void {
  const panes = handle.panes();
  if (panes.focused !== pane) panes.focus(pane);
}

/** The unsaved chip's menu: the document's Save, its changes as a patch, and putting them back. */
export function unsavedChipMenu(handle: AppHandle, pane: FramePane): ContextMenu | null {
  const path = pane.path();
  if (path === null) return null;
  focus(handle, pane);
  return {
    label: fileHead(path),
    rows: [
      ...commandRow(handle, 'document.save', 'Save', 'change'),
      ...commandRow(handle, 'changes.read', 'Read changes', 'change'),
      ...commandRow(handle, 'changes.discard', 'Discard changes', 'change'),
    ],
  };
}

/** The heading of `ast` that starts at `start`: down from the document, through the one block that holds it at each level. */
function headingFrom(ast: Document, start: number): Heading | null {
  let node: Node | undefined = ast;
  while (node) {
    if (node.type === 'heading' && node.src.start === start) return node;
    node = node.children?.find((c: Node) => c.src.start <= start && start < c.src.end);
  }
  return null;
}

/** A heading of a parse, in the document as the reader has it at the press; none, said, when it cannot be told for sure. */
async function again(
  handle: AppHandle,
  store: DocumentStore,
  ast: Document,
  heading: HeadingMark,
  undone: string,
): Promise<{ readonly mark: HeadingMark; readonly ast: Document; readonly bytes: Uint8Array } | null> {
  const buffer = bufferOfParse(ast);
  const now = await asTyped(store);
  const find = (): HeadingMark | null | undefined => {
    if (now.ast === ast) return heading;
    const rows = headingsOf(ast);
    return buffer && headingAgain({ rows, buffer }, rows.findIndex((h) => h.start === heading.start), { rows: headingsOf(now.ast), buffer: now.buffer });
  };
  const mark = find();
  if (mark) return { mark, ast: now.ast, bytes: now.buffer.bytes };
  buildAppContext(handle).showNotice(`${headingGone(heading.text)} · ${undone}`, { kind: 'info', fades: true });
  return null;
}

/** To `heading` of the parse `ast`, wherever typing since has put it. */
export async function goToHeading(handle: AppHandle, pane: FramePane, ast: Document, heading: HeadingMark): Promise<void> {
  const path = pane.path();
  const store = pane.content.store();
  if (path === null || !store) return;
  focus(handle, pane);
  const now = await again(handle, store, ast, heading, 'the page stays where it is');
  if (now) await handle.open(path, { at: now.mark.start });
}

/**
 * The menu of a heading of the parse `ast`, on the spine or in the address: go to it, copy its section as written, fold it
 * on the page (or open it again). Source may hold typing the parse has not, now or by the press: going and copying fold it
 * in first and find the heading again.
 */
export function headingMenu(handle: AppHandle, pane: FramePane, ast: Document | null | undefined, heading: HeadingMark): ContextMenu | null {
  const store = pane.content.store();
  if (pane.path() === null || !store || !ast) return null;
  const rows: VerbMenuRow[] = [
    {
      command: null,
      title: 'Go to it',
      key: 'heading.go',
      group: 'do',
      run: () => goToHeading(handle, pane, ast, heading),
    },
  ];
  const node = headingFrom(ast, heading.start);
  if (node) {
    rows.push({
      command: null,
      title: 'Copy section',
      key: 'heading.copy',
      group: 'copy',
      run: async () => {
        const now = await again(handle, store, ast, heading, 'nothing was copied · the file is unchanged');
        const found = now && headingFrom(now.ast, now.mark.start);
        if (!now || !found) return;
        const { start, end } = sectionRange(now.ast, found);
        await writeCopy(buildAppContext(handle), { text: pageText(now.bytes.subarray(start, end)) }, `Copied “${heading.text}” as written`);
      },
    });
    // Folding works on a heading at the top of the page, as Outline's fold does.
    if (ast.children.includes(node) && pane.view.mode === 'rendered') {
      const folded = depthsOf(pane.article).folds.some((f) => f.start === node.src.start);
      rows.push({
        command: null,
        title: folded ? 'Unfold it' : 'Fold it',
        key: 'heading.fold',
        group: 'change',
        run: () => toggleFold({ article: pane.article, store: () => pane.view.store(), mountThrough: (b) => pane.view.mountThrough(b) }, node),
      });
    }
  }
  return { label: heading.text ? `Section · ${heading.text}` : 'Section', rows };
}
