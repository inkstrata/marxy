// A selected link's own verbs, for the page's menu (selection/verbs.ts) and the Line: Go follows it as a click would,
// Open in the browser hands a web address to the system's browser, Copy address copies what the document writes. A verb
// that cannot run is not offered: Go never for a web address or a scheme Marxy does not open, the browser only where
// the shell can open one.
import { appHandle } from './app-handle.ts';
import { writeCopy } from './copy-write.ts';
import type { AppContext, Command } from './registry.ts';
import { linkKind, selectedLinkUrl } from '../selection/link-address.ts';

/** The selected link's element on the page, which a click on would follow; null when there is none. */
function anchorOf(ctx: AppContext): Element | null {
  if (ctx.selection.kind !== 'node' || selectedLinkUrl(ctx.selection) === null) return null;
  const el = ctx.selection.el;
  return el.isConnected ? (el.closest('a[href]') ?? el.querySelector('a[href]')) : null;
}

/** Follows the selected link as a click on it does; the page's selection owns how (a Markdown page, a file, a heading). */
async function follow(ctx: AppContext): Promise<void> {
  const anchor = anchorOf(ctx);
  if (anchor) await appHandle()?.selection.selectAt(anchor, { link: 'follow' });
}

const canOpenExternal = (): boolean => typeof appHandle()?.selection.runtime()?.shell.openExternal === 'function';

export function linkCommands(): readonly Command[] {
  return [
    {
      id: 'link.go',
      title: 'Go to the link',
      group: 'selection',
      when: (ctx) => {
        const url = selectedLinkUrl(ctx.selection);
        return url !== null && (linkKind(url) === 'inside' || linkKind(url) === 'file') && anchorOf(ctx) !== null;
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
