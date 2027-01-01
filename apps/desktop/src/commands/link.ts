// A selected link's own verbs, for the page's menu (selection/verbs.ts) and the Line: Go follows it as a click would (and
// a code span that is a file's name),
// Open in the browser hands a web address to the system's browser, Copy address copies what the document writes. A verb
// that cannot run is not offered: Go never for a web address or a scheme Marxy does not open, the browser only where
// the shell can open one.
import { appHandle } from './app-handle.ts';
import { writeCopy } from './copy-write.ts';
import type { AppContext, Command } from './registry.ts';
import { canAsk } from '../names/marks.ts';
import { linkKind, selectedLinkUrl } from '../selection/link-address.ts';

/** The selected link's element on the page, which a click on would follow; null when there is none. */
function anchorOf(ctx: AppContext): Element | null {
  if (ctx.selection.kind !== 'node' || selectedLinkUrl(ctx.selection) === null) return null;
  const el = ctx.selection.el;
  return el.isConnected ? (el.closest('a[href]') ?? el.querySelector('a[href]')) : null;
}

/** The selected code span, when it is a file's name that can be followed or asked about; null for any other selection. */
function nameOf(ctx: AppContext): Element | null {
  if (ctx.selection.kind !== 'node' || ctx.selection.node.type !== 'code') return null;
  return ctx.selection.el.isConnected && canAsk(ctx.selection.el) ? ctx.selection.el : null;
}

/** Follows the selected link as a click on it does; the page's selection owns how (a Markdown page, a file, a heading). */
async function follow(ctx: AppContext): Promise<void> {
  const at = anchorOf(ctx) ?? nameOf(ctx);
  if (at) await appHandle()?.selection.selectAt(at, { link: 'go' });
}

export const canOpenExternal = (): boolean => typeof appHandle()?.selection.runtime()?.shell.openExternal === 'function';

export function linkCommands(): readonly Command[] {
  return [
    {
      id: 'link.go',
      title: 'Go to the link',
      group: 'selection',
      when: (ctx) => {
        const url = selectedLinkUrl(ctx.selection);
        if (url === null) return nameOf(ctx) !== null;
        return (linkKind(url) === 'inside' || linkKind(url) === 'file') && anchorOf(ctx) !== null;
      },
      run: follow,
    },
    {
      id: 'link.open-external',
      title: 'Open the link in the browser',
      group: 'selection',
      when: (ctx) => {
        const url = selectedLinkUrl(ctx.selection);
        return url !== null && linkKind(url) === 'web' && anchorOf(ctx) !== null && canOpenExternal();
      },
      run: follow,
    },
    {
      id: 'link.copy-address',
      title: "Copy the link's address",
      group: 'selection',
      when: (ctx) => selectedLinkUrl(ctx.selection) !== null,
      run: async (ctx) => {
        const url = selectedLinkUrl(ctx.selection);
        if (url !== null) await writeCopy(ctx, { text: url }, 'Copied the address');
      },
    },
  ];
}
