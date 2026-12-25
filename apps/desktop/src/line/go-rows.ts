// The Go scope's own rows besides files, headings and commands: a written reference
// (`path:12-18`) that goes there, the open tabs, and, on an empty Line, the scopes a first character picks.
import type { AppHandle } from '../app-types.ts';
import { appHandle } from '../commands/app-handle.ts';
import { documentName, isUntitled } from '../document/untitled.ts';
import { landAtLine } from './go.ts';
import { fuzzy } from './refs.ts';
import { fromOf } from '../names/follow.ts';
import { readName, typedLeads, whereOf } from '../names/leads-to.ts';
import type { LineRow } from './rows.ts';
import { SCOPES } from './scopes.ts';
import { isAppPage } from '../document/page-address.ts';

const basename = (p: string): string => p.slice(Math.max(p.lastIndexOf('/'), p.lastIndexOf('\\')) + 1);

/** Opens `path` here or beside, then puts the cursor on line `from` (to `to`). */
function openAtLine(handle: AppHandle, path: string, from: number, to: number | null, beside: boolean): void {
  void handle.open(path, { target: beside ? 'other' : undefined, onLanded: () => void handle.panes().focused.view.settled().then(() => landAtLine(from, to)) });
}

/** More files of one name than this are narrowed by writing more of the path. */
const MOST_REFERENCES = 12;

/** A written reference (`src/app.ts:12-18`), first in Go: a row that goes there, or one for each file it could be. */
export function referenceRows(q: string, here: string | null): LineRow[] {
  const ref = readName(q);
  const handle = appHandle();
  if (ref?.line === undefined || !handle) return [];
  const { names } = handle;
  const { line, to = null } = ref;
  const from = fromOf(names, here);
  const files = typedLeads(ref.path, from, names.here()).filter((l) => !l.folder);
  const at = to === null ? `line ${line}` : `lines ${line}–${to}`;
  const rows = files.slice(0, MOST_REFERENCES).map(({ path }): LineRow => ({
    key: `ref:${path}:${line}-${to}`,
    group: 'Reference',
    title: files.length === 1 ? q.trim() : basename(path),
    detail: files.length === 1 ? at : `${whereOf({ path, folder: false }, from.root)} · ${at}`,
    run: (how) => openAtLine(handle, path, line, to, how.beside),
    keep: { panel: 'places', arg: { reveal: path } },
  }));
  const rest = files.length - rows.length;
  if (rest > 0) rows.push({ key: 'ref:more', group: 'Reference', title: `and ${rest} more`, why: 'Write more of the path to list fewer files', run: () => true });
  return rows;
}

/** What the Line says of a reference to a file that is not here, when it has nothing else to list; null for any other query. */
export function referenceNotice(q: string): string | null {
  const ref = readName(q);
  if (ref?.line === undefined || !/[\\/]|\.[A-Za-z]\w*$/.test(ref.path)) return null;
  return `Nothing here is called ${ref.path.length > 80 ? `${ref.path.slice(0, 79)}…` : ref.path}`;
}

const nameOf = (path: string): string => (isUntitled(path) ? documentName(path) : basename(path));

/** The open tabs other than the one in front: all of them on an empty Line, those whose name holds the query else. */
export function tabRows(q: string, here: string | null): LineRow[] {
  const handle = appHandle();
  const tabs = (typeof handle?.frame === 'function' ? handle.frame()?.tabs.model.tabs : undefined) ?? [];
  const rows: { row: LineRow; score: number }[] = [];
  for (const t of tabs) {
    if (t.path === here) continue;
    const name = handle?.index.sessionTitle(t.path) ?? nameOf(t.path);
    const m = q === '' ? { idx: [] as number[], score: 0 } : fuzzy(q, name);
    if (!m) continue;
    rows.push({
      score: m.score,
      row: {
        key: `tab:${t.path}`,
        group: 'Open',
        title: name,
        marks: m.idx,
        detail: isAppPage(t.path) || isUntitled(t.path) ? '' : t.path,
        run: (how) => void handle?.open(t.path, how.beside ? { target: 'other' } : undefined),
        keep: { panel: 'places', arg: { reveal: t.path } },
      },
    });
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, q === '' ? 8 : 4).map((r) => r.row);
}

/** On an empty Line: what each first character does, choosing one types it. */
export function orTypeRows(setQuery: (value: string) => void): LineRow[] {
  return SCOPES.filter((s) => s.mark !== '?' && s.mark !== '%' && s.mark !== '&' && s.mark !== '~').concat(SCOPES.filter((s) => s.mark === '?')).map((s) => ({
    key: `or:${s.mark}`,
    group: 'Or type',
    title: `${s.mark}  ${s.does}`,
    run: () => {
      setQuery(s.mark);
      return true;
    },
  }));
}
