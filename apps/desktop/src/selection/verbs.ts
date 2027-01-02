// Default verbs by selection kind: the one place verbs are ordered.
// `Mod+C` and `Mod+Shift+C` read these tables, never a string prefix of a command id, and the palette's
// chord hints and the verb menu read the same ones.

import type { Block, Document, ListItem, Node } from '@marxy/core';
import type { AppContext, Command } from '../commands/registry.ts';
import type { Selection } from './selection.ts';
import type { MenuGroup } from './verb-menu.ts';

export type VerbKind = 'text' | 'code' | 'table' | 'section' | 'document' | 'task' | 'block' | 'inline';

export const VERB_KINDS: readonly VerbKind[] = ['text', 'code', 'table', 'section', 'document', 'task', 'block', 'inline'];

const BLOCK_TYPES: ReadonlySet<string> = new Set<Block['type']>([
  'heading',
  'paragraph',
  'blockquote',
  'list',
  'listItem',
  'codeBlock',
  'htmlBlock',
  'thematicBreak',
  'table',
  'tableRow',
  'tableCell',
  'mathBlock',
  'footnoteDefinition',
  'frontmatter',
]);

const TABLE_TYPES: ReadonlySet<string> = new Set(['table', 'tableRow', 'tableCell']);

function sameNode(a: Node, b: Node): boolean {
  return a === b || (a.type === b.type && a.src.start === b.src.start && a.src.end === b.src.end);
}

/** The chain of nodes from the document's child down to `target`'s parent; empty when `target` is not found. */
export function ancestorsOf(doc: Document, target: Node): readonly Node[] {
  const path: Node[] = [];
  const walk = (node: Node): boolean => {
    for (const child of node.children ?? []) {
      if (child.src.start > target.src.start || child.src.end < target.src.end) continue;
      if (sameNode(child, target)) return true;
      path.push(child);
      if (walk(child)) return true;
      path.pop();
    }
    return false;
  };
  return walk(doc) ? path : [];
}

export function isTaskItem(node: Node | undefined): node is ListItem {
  return node?.type === 'listItem' && (node as ListItem).task !== undefined;
}

/** The selection's kind for the verb tables, or null when nothing is selected. */
export function verbKindOf(sel: Selection, doc: Document): VerbKind | null {
  switch (sel.kind) {
    case 'none':
      return null;
    case 'text':
      return 'text';
    case 'document':
      return 'document';
    case 'section':
      return 'section';
    case 'blocks':
      return 'block';
    case 'node': {
      const node = sel.node;
      if (!BLOCK_TYPES.has(node.type)) return 'inline';
      if (node.type === 'heading') return 'section';
      if (node.type === 'codeBlock') return 'code';
      if (TABLE_TYPES.has(node.type)) return 'table';
      if (isTaskItem(node)) return 'task';
      if (node.type === 'paragraph') {
        const parent = ancestorsOf(doc, node).at(-1);
        if (isTaskItem(parent)) return 'task';
      }
      return 'block';
    }
  }
}

/** Command ids in menu order. Ids not (yet) registered are skipped. The one place verbs are ordered. */
export const MENU_ORDER: Readonly<Record<VerbKind, readonly string[]>> = {
  text: ['selection.copy-rich', 'selection.copy-plain', 'selection.copy-markdown'],
  code: ['op.copy-code-clean', 'op.copy-command', 'view.read-part', 'op.copy-source', 'op.copy-rich', 'view.jump-to-source'],
  table: [
    'op.copy-table-tsv',
    'op.copy-table-csv',
    'op.copy-table-json',
    'op.copy-source',
    'op.copy-rich',
    'op.align-table-pipes',
  ],
  section: [
    'op.copy-section',
    'op.copy-rich',
    'op.copy-plain',
    'op.extract-tasks',
    'op.extract-code-blocks',
    'op.extract-links',
    'view.jump-to-source',
  ],
  document: ['op.copy-section', 'op.copy-plain', 'op.extract-tasks', 'op.extract-code-blocks', 'op.extract-links'],
  task: ['op.toggle-task', 'op.copy-rich', 'op.copy-plain', 'op.copy-source', 'view.jump-to-source'],
  block: ['op.copy-rich', 'op.copy-plain', 'op.copy-source', 'op.dedupe-lines', 'view.jump-to-source'],
  inline: ['link.go', 'link.open-external', 'link.copy-address', 'op.copy-source', 'view.jump-to-source'],
};

/**
 * How each verb of the page's menu stands in it: its group, the menu's words for it (a verb and at most two words more:
 * the menu's head names the thing, so the row does not), and whether it can wait behind "All actions…" when the menu
 * is full. The palette keeps each command's full title. Every id of `MENU_ORDER` and `BAR_VERBS` has a row here
 * (`verb-menu.test.ts` holds it).
 */
export const VERB_ROWS: Readonly<Record<string, { readonly group: MenuGroup; readonly words?: string; readonly wait?: true }>> = {
  'link.go': { group: 'do', words: 'Go' },
  'link.open-external': { group: 'do', words: 'Open in the browser' },
  'op.toggle-task': { group: 'do', words: 'Tick or untick' },
  'cursor.tick': { group: 'do', words: 'Tick or untick' },
  'cursor.edit': { group: 'do', words: 'Edit' },
  'view.read-part': { group: 'do', words: 'Read as…' },
  'selection.copy-rich': { group: 'copy', words: 'Copy' },
  'selection.copy-plain': { group: 'copy', words: 'Copy plain' },
  'selection.copy-markdown': { group: 'copy', words: 'Copy Markdown' },
  'op.copy-rich': { group: 'copy', words: 'Copy rich' },
  'op.copy-plain': { group: 'copy', words: 'Copy plain' },
  'op.copy-source': { group: 'copy', words: 'Copy source' },
  'op.copy-code-clean': { group: 'copy', words: 'Copy code' },
  'op.copy-command': { group: 'copy', words: 'Copy command' },
  'op.copy-section': { group: 'copy', words: 'Copy section' },
  'op.copy-table-tsv': { group: 'copy', words: 'Copy as TSV' },
  'op.copy-table-csv': { group: 'copy', words: 'Copy as CSV' },
  'op.copy-table-json': { group: 'copy', words: 'Copy as JSON' },
  'op.extract-tasks': { group: 'copy', words: 'Copy open tasks', wait: true },
  'op.extract-code-blocks': { group: 'copy', words: 'Copy code blocks', wait: true },
  'op.extract-links': { group: 'copy', words: 'Copy links', wait: true },
  'link.copy-address': { group: 'copy', words: 'Copy address' },
  'cursor.copy': { group: 'copy', words: 'Copy as written' },
  'cursor.copy-cite': { group: 'copy', words: 'Copy with source', wait: true },
  'copy-as.menu': { group: 'copy', words: 'Copy as…' },
  'document.print': { group: 'copy', wait: true },
  'view.jump-to-source': { group: 'find', words: 'Jump to source' },
  'cursor.source': { group: 'find', words: 'Show in Source' },
  'op.align-table-pipes': { group: 'change', words: 'Align the pipes' },
  'op.dedupe-lines': { group: 'change', words: 'Dedupe lines' },
  'depths.fold': { group: 'change', words: 'Fold or unfold' },
  'tray.collect': { group: 'change', words: 'Collect' },
  'note.write': { group: 'change', words: 'Write a note' },
  'depths.xray': { group: 'view', words: 'X-ray', wait: true },
  'depths.focus': { group: 'view', words: 'Only this', wait: true },
  'cursor.menu': { group: 'view', words: 'All actions…' },
};

/**
 * Mod+C candidates; the first registered and applicable wins. Clipboard-only ids: a verb that changes the
 * buffer is never a default (and `verbs.test.ts` runs each over the corpus to hold it).
 *
 * `inline` names `op.copy-source`, and copy-source refuses an inline node (a
 * partial span has no block bytes of its own). So no default applies to an inline selection today and
 * Mod+C stays the webview's own; the row is kept so the table lists every selection kind.
 */
export const COPY_DEFAULT: Readonly<Record<VerbKind, readonly string[]>> = {
  text: ['selection.copy-rich'],
  code: ['op.copy-code-clean'],
  table: ['op.copy-table-tsv', 'op.copy-source'],
  section: ['op.copy-section'],
  document: ['op.copy-section'],
  task: ['op.copy-rich', 'op.copy-source'],
  block: ['op.copy-rich', 'op.copy-source'],
  inline: ['op.copy-source'],
};

/** Mod+Shift+C candidates: exact markdown. */
export const MARKDOWN_COPY: Readonly<Record<VerbKind, readonly string[]>> = {
  text: ['selection.copy-markdown'],
  code: ['op.copy-source'],
  table: ['op.copy-source'],
  section: ['op.copy-section'],
  document: ['op.copy-section'],
  task: ['op.copy-source'],
  block: ['op.copy-source'],
  inline: ['op.copy-source'],
};

/**
 * The first of `ids`, in that order, that is registered in `registered` and applicable in `ctx`.
 * The list is passed in rather than imported, so this module stays below the registry (no import cycle).
 */
export function firstApplicable(ids: readonly string[], ctx: AppContext, registered: readonly Command[]): Command | null {
  for (const id of ids) {
    const cmd = registered.find((c) => c.id === id);
    if (cmd?.when(ctx)) return cmd;
  }
  return null;
}

/** The selection's kind in `ctx`, read against the document the selection was resolved on. */
export function verbKindIn(ctx: AppContext): VerbKind | null {
  if (ctx.selection.kind === 'none') return null;
  if (ctx.selection.kind === 'text') return 'text';
  const from = ctx.asked ?? ctx;
  const doc = from.operationInputs?.()[0]?.document ?? from.operationInput()?.document;
  if (!doc) return null;
  return verbKindOf(ctx.selection, doc);
}

/** The command `Mod+C` runs for the selection in `ctx`, or null (native copy). */
export function copyDefault(ctx: AppContext, registered: readonly Command[]): Command | null {
  const kind = verbKindIn(ctx);
  return kind ? firstApplicable(COPY_DEFAULT[kind], ctx, registered) : null;
}

/** The command `Mod+Shift+C` runs for the selection in `ctx`, or null. */
export function markdownCopy(ctx: AppContext, registered: readonly Command[]): Command | null {
  const kind = verbKindIn(ctx);
  return kind ? firstApplicable(MARKDOWN_COPY[kind], ctx, registered) : null;
}

/**
 * The verbs the verb bar draws over a part, in order, with the word for each; a gap goes before the last. `section`: only on
 * a section. The Enter menu lists the same ones after its operations, so the two name the same verbs.
 */
export const BAR_VERBS: readonly (readonly [id: string, word: string, only?: 'section'])[] = [
  ['cursor.copy', 'copy'],
  ['cursor.copy-cite', 'cite'],
  ['depths.xray', 'x-ray'],
  ['cursor.edit', 'edit'],
  ['depths.fold', 'fold', 'section'],
  ['depths.focus', 'only this', 'section'],
  ['cursor.tick', 'tick'],
  ['cursor.source', 'source'],
  ['tray.collect', 'collect'],
  ['note.write', 'note'],
  ['cursor.menu', 'all'],
];

/**
 * The verbs the selection in `ctx` offers, in menu order: the ids of `MENU_ORDER` for its kind that are
 * registered and applicable. The verb menu, the palette's chord hints and the chords read this and
 * the two defaults above, so the order is written once.
 */
export function menuVerbs(ctx: AppContext, registered: readonly Command[]): Command[] {
  const kind = verbKindIn(ctx);
  if (!kind) return [];
  const out: Command[] = [];
  for (const id of MENU_ORDER[kind]) {
    const cmd = registered.find((c) => c.id === id);
    if (cmd?.when(ctx)) out.push(cmd);
  }
  return out;
}
