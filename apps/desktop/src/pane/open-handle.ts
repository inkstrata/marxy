// The app handle's `open`: a path into the focused pane, or beside it, with focus following the document.
import type { AppOpenOptions } from '../app-types.ts';
import type { AppPanes } from './index.ts';

export async function openThroughPanes(panes: AppPanes, path: string, opts?: AppOpenOptions): Promise<void> {
  const { target, focus, ...rest } = opts ?? {};
  if (target !== 'other') {
    // The pane that receives the document is the one focused now. `openIn` may wait for the reader's choice over
    // unsaved edits and focus can move meanwhile, so focus goes back to that pane before the caller's `onLanded`
    // (a Jump to source there acts on the focused pane), as the beside branch does.
    const pane = panes.focused;
    await panes.openIn('focused', path, {
      ...rest,
      onLanded() {
        if (focus !== 'stay' && panes.panes.includes(pane) && panes.focused !== pane) panes.focus(pane);
        rest.onLanded?.();
      },
    });
    return;
  }
  // Beside: the pane that is not focused now. Focus follows the document into it once it is on screen,
  // before the caller's `onLanded` (a selection made there acts on the focused pane).
  const slot = panes.focused.slot === 0 ? 1 : 0;
  await panes.openIn('other', path, {
    ...rest,
    onLanded() {
      const pane = panes.panes[slot];
      if (focus !== 'stay' && pane) panes.focus(pane);
      rest.onLanded?.();
    },
  });
}
