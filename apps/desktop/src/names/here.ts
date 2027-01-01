// The names in one window's pages (`AppHandle.names`): the files here as a table that is made when a name is first asked
// about and kept until the index or the open files change, and the top of each page's repository.
import type { IndexEntry } from '@marxy/core';
import { pathsForDocument, resolveImageRoot } from '../render/images.ts';
import { isAppPage } from '../document/page-address.ts';
import { isUntitled } from '../document/untitled.ts';
import type { Names } from './follow.ts';
import { filesHere, onWindows, type FilesHere } from './leads-to.ts';
import type { LookShell } from './there.ts';

export interface NamesDeps {
  readonly shell: LookShell;
  readonly index: { entries(): readonly IndexEntry[]; roots(): readonly string[]; rootFor(path: string): Promise<string> };
  /** The paths open in the panes. */
  open(): readonly (string | null)[];
}

const withFiles = (a: FilesHere, b: FilesHere): FilesHere => ({
  fold: a.fold,
  at: (key) => a.at(key) ?? b.at(key),
  ending: (tail) => [...a.ending(tail), ...b.ending(tail).filter((l) => a.at(a.fold(l.path)) === undefined)],
});

export function createNames(deps: NamesDeps): Names {
  let made: { readonly entries: readonly IndexEntry[]; readonly windows: boolean; readonly here: FilesHere } | null = null;
  let last: { readonly of: FilesHere; readonly open: string; readonly here: FilesHere } | null = null;
  const root = (doc: string): string => pathsForDocument(doc).imageRoot;
  const opened = (): string[] => deps.open().filter((p): p is string => p !== null && !isAppPage(p) && !isUntitled(p));
  const listed = (open = opened()): FilesHere => {
    const entries = deps.index.entries();
    const windows = onWindows(open[0] ?? entries[0]?.path ?? '');
    if (made === null || made.entries !== entries || made.windows !== windows) made = { entries, windows, here: filesHere(entries.map((e) => e.path), windows) };
    return made.here;
  };
  return {
    shell: deps.shell,
    listed: () => listed(),
    here() {
      const open = opened();
      // An open file the index does not hold is a table of its own beside it: opening one never makes the index's again.
      const index = listed(open);
      const extra = open.filter((p) => index.at(index.fold(p)) === undefined);
      if (extra.length === 0) return index;
      const key = extra.join('\n');
      if (last === null || last.of !== index || last.open !== key) last = { of: index, open: key, here: withFiles(index, filesHere(extra, onWindows(open[0]!))) };
      return last.here;
    },
    root,
    async rootSoon(doc) {
      await resolveImageRoot(doc, (path) => deps.index.rootFor(path));
      return root(doc);
    },
    places: () => deps.index.roots(),
  };
}
