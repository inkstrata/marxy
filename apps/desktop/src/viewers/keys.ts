import { appHandle } from '../commands/app-handle.ts';
import { isMac } from '../platform.ts';

/**
 * Select all on a viewer's page: the page in the pane's own mount, and nothing of the rail, the Places panel or another
 * pane that the browser's own Select all would take with it. True when it made the selection.
 */
export function selectViewerPage(mount: Element | null): boolean {
  if (!mount || (mount instanceof HTMLElement && mount.hidden)) return false;
  const selection = mount.ownerDocument.defaultView?.getSelection();
  if (!selection) return false;
  const range = mount.ownerDocument.createRange();
  range.selectNodeContents(mount);
  selection.removeAllRanges();
  selection.addRange(range);
  return true;
}

/**
 * The viewer's keys, while its pane has focus and nothing else is typing: the image page's arrows, +, −, 0 and 1, the
 * hex view's arrows and Ctrl+End. A key a field, the palette, a menu or a dialog has is theirs.
 */
export function installViewerKeys(signal: AbortSignal): void {
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || e.isComposing) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target && (target.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]') || target.closest('[role="dialog"], [role="menu"], [role="search"], .marxy-drawer, .marxy-panel'))) return;
      const pane = appHandle()?.panes().focused;
      const viewer = pane?.content.viewer();
      if (!pane || !viewer || !viewer.owns(pane.view.mode)) return;
      if (viewer.key(e, pane.view.mode)) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      // Select all is the pane's page, never the window's: the browser's own takes the rail's text with it.
      const chord = isMac() ? e.metaKey && !e.ctrlKey : e.ctrlKey && !e.metaKey;
      if (chord && !e.altKey && !e.shiftKey && (e.key === 'a' || e.key === 'A') && selectViewerPage(pane.host.querySelector('.marxy-viewer-mount'))) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { signal },
  );
}