// The focused tab as the kits' checks see it, read from the app. It lives beside the panels, not in `kits/`, because a kit module reaches the app only through its context.
import type { AppHandle } from '../app-types.ts';
import { focusOf, type Focus } from '../kits/applies.ts';
import { allNotes } from '../notes/store.ts';
import { trayPieces } from '../tray/tray.ts';

/** Whether Export has something to work on besides the focused tab. */
function heldBy(handle: AppHandle): boolean {
  const places = handle.frame()?.left.stateOf('places') as { readonly sel?: ReadonlySet<string> } | undefined;
  return (places?.sel?.size ?? 0) > 0 || trayPieces().length > 0 || allNotes().size > 0;
}

/** The focused tab of `handle`, as the checks see it. */
export const focusAt = (handle: AppHandle): Focus => focusOf(handle.panes().focused, heldBy(handle), (handle.panes().left()?.waits().listed ?? 0) > 0);
