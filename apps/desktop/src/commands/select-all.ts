// Select all on a viewer's page: the pane's own page, never the window's. The browser's own Select all takes the rail's
// text (the Places panel) with it, so Copy after it carried the rail. On the Markdown and Source pages the command is
// not offered and the key is the page's own.
import { appHandle } from './app-handle.ts';
import type { Command } from './registry.ts';

/** The viewer page in the focused pane, or null when the focused pane shows no viewer page now. */
function viewerMount(): HTMLElement | null {
  const pane = appHandle()?.panes().focused;
  const viewer = pane?.content.viewer();
  if (!pane || !viewer || !viewer.owns(pane.view.mode)) return null;
  const mount = pane.host.querySelector<HTMLElement>('.marxy-viewer-mount');
  return mount && !mount.hidden ? mount : null;
}

/** Whether focus is in the rail, a dialog or a menu, whose Select all is theirs. */
function focusInChrome(): boolean {
  const active = document.activeElement;
  return active instanceof Element && active.closest('[role="dialog"], [role="menu"], [role="search"], .marxy-drawer, .marxy-panel') !== null;
}

/** Selects everything `mount` holds; true when it made the selection. */
export function selectViewerPage(mount: Element | null): boolean {
  const selection = mount?.ownerDocument.defaultView?.getSelection();
  if (!mount || !selection) return false;
  const range = mount.ownerDocument.createRange();
  range.selectNodeContents(mount);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

export function selectAllCommands(): readonly Command[] {
  return [
    {
      id: 'selection.select-all',
      title: 'Select all',
      key: 'Mod+A',
      group: 'selection',
      when: () => viewerMount() !== null && !focusInChrome(),
      async run() {
        selectViewerPage(viewerMount());
      },
    },
  ];
}
