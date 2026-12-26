// The drag selection's verbs: copy as rich text, plain text or exact markdown.
// They act on the drag recorded when it was made (its range and its blocks' bytes), never on the live DOM
// selection, which the palette takes away; so they are app commands rather than `op.*`. Each writes the
// clipboard once and never changes the document.
import { textOf } from '@marxy/core';
import { codeRunSourceText, selectsAll } from '../selection/copy-text.ts';
import { copyOfRange, type RowsCopy } from '../selection/copy-rows.ts';
import { appHandle } from './app-handle.ts';
import { writeCopy } from './copy-write.ts';
import type { AppContext, Command } from './registry.ts';

async function write(ctx: AppContext, data: { readonly text: string; readonly html?: string }, notice: string): Promise<void> {
  await writeCopy(ctx, data, notice);
}

const isDrag = (ctx: AppContext): boolean => ctx.selection.kind === 'text';

type Drag = Extract<AppContext['selection'], { kind: 'text' }>;

/** The text a drag copies: a code file's own bytes between its ends, else the page's text. */
function codeText(ctx: AppContext, drag: Drag, range: Range): string | null {
  const page = ctx.renderedPage?.();
  return page && drag.version === page.version ? codeRunSourceText(range, page.article, page.buffer.bytes) : null;
}

/**
 * The recorded drag's range while it still holds part of the rendered page, else null. Select all is the document's
 * whatever became of the elements it was made on: a page drawn again is selected again.
 */
export function liveRange(page: { readonly article: HTMLElement } | null | undefined, drag: Drag): Range | null {
  const range = drag.range;
  if (!page || !range) return null;
  if (!range.collapsed && page.article.contains(range.commonAncestorContainer)) return range;
  if (!drag.all) return null;
  const whole = document.createRange();
  whole.selectNodeContents(page.article);
  return whole;
}

/**
 * What a copy of `range` holds, read to the end of a long page. Null, and the reader told, when they selected something
 * else meanwhile or the page went: a copy they have moved on from does not take the pasteboard. A file that only grew
 * meanwhile (a log being written) has let the selection go with its old page, and is copied as it was when asked for.
 */
export async function copyOf(ctx: AppContext, range: Range, as: 'text' | 'both'): Promise<RowsCopy | null> {
  const page = ctx.renderedPage?.();
  const all = page != null && selectsAll(range, page.article);
  let grew = false;
  let other = false;
  const off = ctx.document?.subscribe((_, change) => {
    if (change.kind === 'reload' && change.appended !== undefined) grew = true;
    else other = true;
  });
  let copy: RowsCopy | null;
  try {
    copy = await copyOfRange(range, as);
  } finally {
    off?.();
  }
  const now = appHandle()?.selection.state().selection;
  const letGo = now?.kind === 'none' && grew && !other;
  if (copy && (!all || !now || letGo || (now.kind === 'text' && now.all === true))) return copy;
  ctx.closePalette();
  ctx.showNotice('Nothing was copied · the selection changed before all of it was read', { kind: 'refused' });
  return null;
}

export function copyTextCommands(): readonly Command[] {
  return [
    {
      id: 'selection.copy-rich',
      title: 'Copy',
      group: 'selection',
      when: isDrag,
      async run(ctx) {
        if (ctx.selection.kind !== 'text') return;
        const range = liveRange(ctx.renderedPage?.(), ctx.selection);
        if (!range) return write(ctx, { text: ctx.selection.text }, 'Copied as plain text');
        // A code file's selection is its bytes and nothing else on the clipboard.
        const code = codeText(ctx, ctx.selection, range);
        if (code !== null) return write(ctx, { text: code }, 'Copied');
        const copy = await copyOf(ctx, range, 'both');
        if (!copy) return;
        const { text, html } = copy;
        return html === '' ? write(ctx, { text }, 'Copied as plain text') : write(ctx, { text, html }, 'Copied');
      },
    },
    {
      id: 'selection.copy-plain',
      title: 'Copy as plain text (strip markdown)',
      group: 'selection',
      when: isDrag,
      async run(ctx) {
        if (ctx.selection.kind !== 'text') return;
        const range = liveRange(ctx.renderedPage?.(), ctx.selection);
        if (!range) return write(ctx, { text: ctx.selection.text }, 'Copied as plain text');
        const text = codeText(ctx, ctx.selection, range) ?? (await copyOf(ctx, range, 'text'))?.text;
        if (text !== undefined) return write(ctx, { text }, 'Copied as plain text');
      },
    },
    {
      id: 'selection.copy-markdown',
      title: 'Copy as markdown',
      group: 'selection',
      when: isDrag,
      async run(ctx) {
        if (ctx.selection.kind !== 'text') return;
        const page = ctx.renderedPage?.();
        const src = ctx.selection.src;
        // The bytes are those of the page the drag was made on: a page set since has dropped the drag.
        if (!page || !src || ctx.selection.version !== page.version || src.end > page.buffer.bytes.length) {
          ctx.closePalette();
          ctx.showNotice('Nothing to copy as markdown: the selection holds no block', { kind: 'refused' });
          return;
        }
        return write(ctx, { text: textOf(page.buffer, src) }, 'Copied as markdown');
      },
    },
  ];
}
