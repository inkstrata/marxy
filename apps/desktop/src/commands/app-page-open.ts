// Opens a page of the app's own by its address: the tab already showing it comes forward as it is (the hue test with its
// trials, the tray as it stands), else it opens in the focused pane. One implementation for every such command.
import type { AppHandle } from '../app-types.ts';

export async function openAppPageOnce(handle: AppHandle, address: string): Promise<void> {
  const shown = handle.panes().panes.find((p) => p.path() === address);
  if (shown) handle.panes().focus(shown);
  else await handle.open(address);
}
