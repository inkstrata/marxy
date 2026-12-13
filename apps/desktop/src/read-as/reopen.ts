import { appHandle } from '../commands/app-handle.ts';
import { notify } from '../notices/index.ts';
import { rereadPanes } from './reread.ts';

type Handle = NonNullable<ReturnType<typeof appHandle>>;

/** Reads `path` again in every pane that shows it, the focused one first. */
export async function reopen(handle: Handle, path: string): Promise<void> {
  const { panes, focused } = handle.panes();
  try {
    await rereadPanes(panes, focused, path, () => handle.open(path, { reread: true }));
  } catch (e) {
    notify({ kind: 'error', text: `${path.split('/').pop()} could not be read again: ${e instanceof Error ? e.message : String(e)}` });
  }
}
