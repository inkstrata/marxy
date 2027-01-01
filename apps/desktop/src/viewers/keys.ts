import { appHandle } from '../commands/app-handle.ts';
import { composing } from '../keys/event.ts';

/**
 * The viewer's keys, while its pane has focus and nothing else is typing: the image page's arrows, +, −, 0 and 1, the
 * hex view's arrows and Ctrl+End. A key a field, the palette, a menu or a dialog has is theirs. So is a panel's, but for
 * the zoom of a page that zooms itself: Mod with +, − or 0 reaches it from a field too, as those keys size the text elsewhere.
 */
export function installViewerKeys(signal: AbortSignal): void {
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.defaultPrevented || composing(e)) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest('[role="dialog"], [role="menu"]')) return;
      const pane = appHandle()?.panes().focused;
      const viewer = pane?.content.viewer();
      if (!pane || !viewer || !viewer.owns(pane.view.mode)) return;
      const zooms = (e.ctrlKey || e.metaKey) && !e.altKey && '=+-0'.includes(e.key) && viewer.zooms?.(pane.view.mode);
      if (!zooms && target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"], [role="search"], .marxy-drawer, .marxy-panel')) return;
      if (viewer.key(e, pane.view.mode)) {
        e.preventDefault();
        e.stopPropagation();
      }
    },
    { signal },
  );
}