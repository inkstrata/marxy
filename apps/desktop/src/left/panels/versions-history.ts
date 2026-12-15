// The Versions panel's History section: the commits that touched the open file, after the copies Marxy kept. Read-only:
// the list and one version's bytes come from the shell's two history reads (src-tauri/src/history), and opening a
// version shows it in a scratch tab beside the file; nothing is staged, compared or written.
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { AppHandle } from '../../app-types.ts';
import { writeCopy } from '../../commands/copy-write.ts';
import { textOfFileBytes } from '../../document/encoding.ts';
import { messageOf } from '../../frame/model/versions.ts';
import { notify } from '../../notices/index.ts';
import { buildAppContext } from '../../selection/bind.ts';
import { commitWhen, historyNote, historyReadWords, shortId, type HistoryCommit, type HistoryListing } from '../../versions/history.ts';
import type { Verb } from '../types.ts';
import { row, sec } from '../ui.ts';

export interface HistoryState {
  list: { readonly key: string; readonly listing: HistoryListing } | null;
  reading: Set<string>;
}

export const newHistoryState = (): HistoryState => ({ list: null, reading: new Set() });

const ABOUT = 'read from git, never written';

/** Reads `key`'s log once, off the draw; `redraw` runs when it is in. */
function load(st: HistoryState, handle: AppHandle, path: string, key: string, redraw: () => void): void {
  if (st.reading.has(key)) return;
  st.reading.add(key);
  void (async () => {
    let listing: HistoryListing;
    try {
      listing = await handle.shell.historyLog!(path);
    } catch (e) {
      listing = { kind: 'error', message: messageOf(e) };
    }
    st.reading.delete(key);
    st.list = { key, listing };
    redraw();
  })();
}

async function openVersion(handle: AppHandle, path: string, c: HistoryCommit): Promise<void> {
  const when = commitWhen(c, Date.now());
  try {
    const bytes = await handle.shell.historyRead!(path, c.sha);
    await handle.panes().openScratch(await textOfFileBytes(handle.shell, path, bytes), { label: `${basename(path)}, as of ${shortId(c.sha)}`, beside: true });
  } catch (e) {
    const err = e as { code?: string; message?: string };
    notify({ kind: 'refused', text: historyReadWords(err.code, err.message ?? messageOf(e), when) });
  }
}

function commitRow(handle: AppHandle, path: string, c: HistoryCommit, now: number): HTMLElement {
  const when = commitWhen(c, now);
  const open = (): void => void openVersion(handle, path, c);
  const copyId = (): void => void writeCopy(buildAppContext(handle), { text: c.sha }, 'Copied the commit id');
  return row({
    k: `g:${c.sha}`,
    tw: '',
    nm: when,
    small: `· ${c.author}`,
    lines: [[c.subject || '(no message)']],
    title: `${c.sha}\n${c.subject}`,
    what: when,
    go: 'open it as it was',
    run: open,
    verbs: (): Verb[] => [['o', 'open it as it was', open], ['c', 'copy the commit id', copyId]],
  });
}

/** Appends the section for `path`. `key` changes when the file's history may have (a copy kept, a save). */
export function renderHistory(st: HistoryState, handle: AppHandle, path: string, key: string, body: HTMLElement, redraw: () => void): void {
  if (!handle.shell.historyLog || !handle.shell.historyRead) return;
  body.append(sec('History', ABOUT));
  if (st.list?.key !== key) load(st, handle, path, key, redraw);
  const list = st.list && st.list.key.startsWith(`${path}#`) ? st.list.listing : null;
  if (!list) {
    body.append(row({ tw: '', nm: 'Reading the history…', cls: 'dim' }));
    return;
  }
  const note = historyNote(list);
  if (note !== null) {
    body.append(row({ tw: '', nm: note, cls: 'dim', title: note }));
    return;
  }
  if (list.kind !== 'commits') return;
  const now = Date.now();
  for (const c of list.commits) body.append(commitRow(handle, path, c, now));
  if (list.more) body.append(row({ tw: '', nm: `Older commits are not listed: the latest ${list.commits.length} are shown.`, cls: 'dim' }));
}
