// What Metadata is about while the reader is in the explorer (`PaneViewer.subject`): the row under the active column's
// cursor, in the listing's own words (`factsOf`), or the folder the column lists when the cursor is on nothing. Worked out
// from the rows the page already holds, so a step of the cursor reads no file.
import { basename } from '@marxy/core/src/index-model/paths.ts';
import type { ViewerSubject } from '../viewers/types.ts';
import { factsOf, type Row } from './model.ts';

/** `row` as Metadata's subject; `dir` is the folder of the column it is in (null for This computer). */
export function explorerSubject(row: Row | undefined, dir: string | null, places: readonly string[]): ViewerSubject {
  if (row) {
    const { title, facts } = factsOf(row, places);
    return { name: title, note: 'under the explorer’s cursor, as the listing has it', facts };
  }
  if (dir === null) return { name: 'This computer', note: 'the cursor is on nothing yet', facts: [] };
  return { name: basename(dir) || dir, note: 'the cursor is on nothing in this folder', facts: [{ label: 'Where', value: dir }] };
}

/** The glance's own account: what its head says, and what was read of the file. */
export function glanceSubject(file: string, facts: readonly { readonly label: string; readonly value: string }[], note: string): ViewerSubject {
  return { name: basename(file) || file, note, facts };
}
