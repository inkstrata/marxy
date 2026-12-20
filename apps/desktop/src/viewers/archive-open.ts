// Opening an archive's entry into memory, in a tab of its own: what refuses it, the bytes (from the preview's pool when it
// was read whole), the held entry and the pane that opens it.
import { ENTRY_OPEN_CAP } from '@marxy/core/src/viewer/archive.ts';
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { ArchiveEntry } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import type { appHandle } from '../commands/app-handle.ts';
import { intend } from '../frame/intent.ts';
import { notify } from '../notices/index.ts';
import { holdEntry, promotePreview } from '../document/entries.ts';
import type { PreviewPooled } from './archive-preview-bytes.ts';
import { sizeWords } from '@marxy/core';

/** Why an entry cannot open, as a sentence for a refusal said on Enter or a press of its Open. */
export function refusalOf(e: ArchiveEntry): string | null {
  const name = basename(e.path.replace(/\/$/, ''));
  if (e.kind === 'link') return `${name} is a link${e.link ? ` to ${e.link}` : ''}: links in an archive are not followed.`;
  if (e.kind === 'other') return `${name} is not a file: a device, a pipe or the like.`;
  if (e.encrypted) return 'This entry is encrypted. The app does not ask for archive passwords.';
  if (e.method) return `${name} is compressed with ${e.method}, which the app does not read.`;
  if (e.size !== null && e.size > ENTRY_OPEN_CAP) {
    return `${name} is ${sizeWords(e.size)} unpacked, over the ${sizeWords(ENTRY_OPEN_CAP)} an entry may open with. Open the archive in your default app to extract it.`;
  }
  return null;
}

export interface OpenDeps {
  readonly shell: AppShell;
  readonly path: string;
  readonly paneHost: HTMLElement;
  /** Inside another archive's preview, opening an entry opens that archive. */
  readonly embed?: { open(): void };
  readonly pane: () => HTMLElement | undefined;
  readonly pooled: (index: number) => PreviewPooled | undefined;
  /** The app's handle, to open the entry's tab in the pane. */
  readonly handle: typeof appHandle;
}

export async function openEntry(d: OpenDeps, e: ArchiveEntry): Promise<void> {
  const { shell, path, paneHost } = d;
  if (d.embed) return d.embed.open();
  const refused = refusalOf(e);
  if (refused) {
    notify({ kind: 'refused', text: refused }, { pane: d.pane() });
    return;
  }
  // Previewed whole already: the pool hands it to the tabs' entries, and nothing is read again.
  const pre = d.pooled(e.index);
  const promoted = pre?.whole ? promotePreview(pre.path) : null;
  let bytes: Uint8Array = promoted?.bytes ?? new Uint8Array(0);
  if (!promoted) try {
    bytes = await shell.readArchiveEntry(path, e.index, e.path);
  } catch (err) {
    const code = (err as { code?: string }).code;
    const message = err instanceof Error ? err.message : String(err);
    notify({ kind: code === 'refused' || code === 'unsupported' ? 'refused' : 'error', text: message }, { pane: d.pane() });
    return;
  }
  const mtimeMs = e.mtime ? Date.parse(e.mtime) : Number.NaN;
  const entry = promoted ?? holdEntry({ archive: path, name: e.path, index: e.index, bytes, mtimeMs: Number.isNaN(mtimeMs) ? null : mtimeMs });
  const handle = d.handle();
  const at = handle?.panes().panes.find((p) => p.host === paneHost);
  if (!handle || !at) return;
  intend(paneHost, entry.path, 'new');
  // The entry's tab says what it is when it lands (document/open.ts): one notice for the one event.
  await handle.panes().openIn(at.slot, entry.path);
}
