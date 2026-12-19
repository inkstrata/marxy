// The menus of a pane head's unsaved chip and of its spine, as the head gives them to the right-click's owner (head.ts).
// The unsaved chip: Save, Read changes, Discard changes, the commands their keys run. A heading on the spine: go to it,
// copy its section, fold it. Each row is a verb that exists today; a row that cannot run is left out.
import type { Heading } from '@marxy/core';
import type { AppHandle } from '../app-types.ts';
import type { Command } from '../commands/registry.ts';
import { writeCopy } from '../commands/copy-write.ts';
import { pageText } from '../document/encoding.ts';
import { toggleFold } from '../depths/dress.ts';
import type { ContextMenu } from '../menu/context.ts';
import { buildAppContext } from '../selection/bind.ts';
import type { MenuGroup, VerbMenuRow } from '../selection/verb-menu.ts';
import { fileHead } from '../files/menu.ts';
import type { SpineHeading } from './spine.ts';
import type { FramePane } from './types.ts';

const commandOf = (handle: AppHandle, id: string): Command | undefined => (handle.commands() as readonly Command[]).find((c) => c.id === id);

/** A registry command's row, in the menu's words, with its chord from the keymap; none where it is not registered. */
function commandRow(handle: AppHandle, id: string, title: string, group: MenuGroup): VerbMenuRow[] {
  const command = commandOf(handle, id);
  const chord = handle.keymap().shown(id);
  return command ? [{ command, title, group, ...(chord === undefined ? {} : { chord }) }] : [];
}

/** The pane in front first: a chip's or the spine's verb acts on its own pane's document. */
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

/** Where `heading`'s section ends: at the next heading as high or higher, else the end of the file. */
function sectionEnd(headings: readonly SpineHeading[], heading: SpineHeading, size: number): number {
  const at = headings.indexOf(heading);
  for (let i = at + 1; i < headings.length; i++) if (headings[i]!.level <= heading.level) return headings[i]!.start;
  return size;
}

/** The menu of a heading on the spine: go to it, copy its section as written, fold it on the page. */
export function spineHeadingMenu(handle: AppHandle, pane: FramePane, heading: SpineHeading, headings: readonly SpineHeading[]): ContextMenu | null {
  const path = pane.path();
  const snap = pane.content.store()?.snapshot();
  if (path === null || !snap) return null;
  const rows: VerbMenuRow[] = [
    {
      command: null,
      title: 'Go to it',
      key: 'spine.go',
      group: 'do',
      run: async () => {
        focus(handle, pane);
        await handle.open(path, { at: heading.start });
      },
    },
    {
      command: null,
      title: 'Copy section',
      key: 'spine.copy',
      group: 'copy',
      run: () => {
        const bytes = pane.content.store()?.snapshot().buffer.bytes;
        if (!bytes) return;
        const text = pageText(bytes.subarray(heading.start, sectionEnd(headings, heading, bytes.length)));
        void writeCopy(buildAppContext(handle), { text }, `Copied “${heading.text}” as written`);
      },
    },
  ];
  // Folding works on a heading at the top of the page, as Outline's fold does.
  const node = snap.ast.children.find((b): b is Heading => b.type === 'heading' && b.src.start === heading.start);
  if (node) {
    rows.push({
      command: null,
      title: 'Fold it',
      key: 'spine.fold',
      group: 'change',
      run: () => toggleFold({ article: pane.article, store: () => pane.view.store(), mountThrough: (b) => pane.view.mountThrough(b) }, node),
    });
  }
  return { label: heading.text ? `Section · ${heading.text}` : 'Section', rows };
}
