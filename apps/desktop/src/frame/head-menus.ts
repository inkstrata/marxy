// The menus of a pane head's unsaved chip, and of a heading on its spine or in its address, as the head and the address
// give them to the right-click's owner (head.ts, crumbs.ts). The unsaved chip: Save, Read changes, Discard changes, the
// commands their keys run. A heading: go to it, copy its section, fold it. Each row is a verb that exists elsewhere; a row
// that cannot run is left out.
import { sectionRange, type Document, type Heading, type Node } from '@marxy/core';
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { pageText } from '../document/encoding.ts';
import { depthsOf, toggleFold } from '../depths/dress.ts';
import type { ContextMenu } from '../menu/context.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';
import { fileHead } from '../files/menu.ts';
import type { HeadingMark } from './address.ts';
import type { FramePane } from './types.ts';

const commandOf = (handle: AppHandle, id: string): Command | undefined => (handle.commands() as readonly Command[]).find((c) => c.id === id);

/** A registry command's row, in the menu's words, with its chord from the keymap; none where it is not registered. */
function commandRow(handle: AppHandle, id: string, title: string, group: MenuGroup): VerbMenuRow[] {
  const command = commandOf(handle, id);
  const chord = handle.keymap().shown(id);
  return command ? [{ command, title, group, ...(chord === undefined ? {} : { chord }) }] : [];
}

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

/**
 * The menu of a heading, on the spine or in the address: go to it, copy its section as written, fold it on the page (or
 * open it again).
 */
export function headingMenu(handle: AppHandle, pane: FramePane, heading: HeadingMark): ContextMenu | null {
  const path = pane.path();
  const snap = pane.content.store()?.snapshot();
  if (path === null || !snap) return null;
  const rows: VerbMenuRow[] = [
    {
      command: null,
      title: 'Go to it',
      key: 'heading.go',
      group: 'do',
      run: async () => {
        focus(handle, pane);
        await handle.open(path, { at: heading.start });
      },
    },
  ];
  // The section is where this parse puts it, and its bytes are this parse's own.
  const node = headingFrom(snap.ast, heading.start);
  if (node) {
    const { start, end } = sectionRange(snap.ast, node);
    const bytes = snap.buffer.bytes;
    rows.push({
      command: null,
      title: 'Copy section',
      key: 'heading.copy',
      group: 'copy',
      run: () => void writeCopy(buildAppContext(handle), { text: pageText(bytes.subarray(start, end)) }, `Copied “${heading.text}” as written`),
    });
    // Folding works on a heading at the top of the page, as Outline's fold does.
    if (snap.ast.children.includes(node) && pane.view.mode === 'rendered') {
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
