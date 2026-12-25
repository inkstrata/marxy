// Where a name leads: the one owner of the question for the Line, the Links panel, a followed link and an HTML page. A name
// is a path as someone wrote it (`src/app.ts:12`, `../notes.md`, `docs/`), read from the file it is written in against the
// files here. It is looked for as written, beside the file, in each folder above that up to the repository's top, then by
// its ending inside the repository, then from the top of each place. One answer opens. Several are given to the reader to
// choose from, never picked for them, and none is said. Pure: it asks a table made from the index and never the disk, so a
// name in a page can be asked about before anyone follows it. What a link is refused for is link-target.ts's.
import { basename, dirname, isInsideImageRoot, lineFragment, normalizePath } from '@marxy/core';

/** A path as written, taken apart. */
export interface WrittenName {
  readonly path: string;
  /** The line it cites, 1-based, and the last of a range. */
  readonly line?: number;
  readonly to?: number;
  /** The heading it names (`#rollback`). */
  readonly anchor?: string;
}

/** Something a name leads to: a file here, or a folder that holds some. */
export interface Lead {
  readonly path: string;
  readonly folder: boolean;
}

/** Where a name is read from. */
export interface From {
  /** The file it is written in; null for a name typed with no file open. */
  readonly doc: string | null;
  /** The top of that file's repository, or its folder when it is in none. */
  readonly root: string | null;
  /** The tops of the reader's places. */
  readonly places: readonly string[];
}

/** Longer than any path that opens: text that long is no name, and is not looked at. */
const MAX_NAME = 1024;

/** `:12`, `:12-18`, `:12:5` (a column, which nothing here lands on) and a list of more (`:12, :40-52`), after a path. */
const CITED = /^(.*?[^\s:]):(\d+)(?::\d+)?(?:[-–](\d+)(?::\d+)?)?(?:,\s*:?\d+(?:[-–]\d+)?)*$/;

/** A written path with its line, range or heading taken off; null for no name, or a line before the first. */
export function readName(written: string): WrittenName | null {
  const text = written.trim().replace(/^`|`$/g, '');
  if (text === '' || text.length > MAX_NAME) return null;
  const cited = CITED.exec(text);
  if (cited) return onLine(cited[1]!, Number(cited[2]), Number(cited[3] ?? 0));
  // A `#` is part of a name (`c#/a.cs`) unless a line, or a heading of a file with an extension, comes after it.
  const hash = text.lastIndexOf('#');
  if (hash < 1) return { path: text };
  const path = text.slice(0, hash);
  const fragment = text.slice(hash + 1);
  const line = lineFragment(fragment);
  if (line !== undefined) return onLine(path, line, Number(/-L?(\d+)$/.exec(fragment)?.[1] ?? 0));
  if (/[\\/]/.test(fragment) || !/\.[A-Za-z0-9]{1,12}$/.test(path)) return { path: text };
  return fragment === '' ? { path } : { path, anchor: fragment };
}

const onLine = (path: string, line: number, to: number): WrittenName | null => (line < 1 ? null : { path, line, ...(to > line ? { to } : {}) });

/** The files here, by path and by name. Windows paths match with either slash and in any case, as the filesystem does. */
export interface FilesHere {
  /** How two spellings of one path are made one. */
  readonly fold: (path: string) => string;
  at(folded: string): Lead | undefined;
  /** Every file and folder whose path ends in `/` and the folded name `tail`. */
  ending(tail: string): readonly Lead[];
}

/** Whether `path` is one of Windows': a drive or a share, which a machine's paths all are or none. */
export const onWindows = (path: string): boolean => /^(?:[A-Za-z]:[\\/]|\\\\|\/\/)/.test(path);

export function filesHere(paths: readonly string[], windows: boolean = onWindows(paths[0] ?? '')): FilesHere {
  const fold = (p: string): string => (windows ? p.replace(/\\/g, '/').toLowerCase() : p);
  const byPath = new Map<string, Lead>();
  const byName = new Map<string, string[]>();
  const put = (key: string, lead: Lead): void => {
    byPath.set(key, lead);
    const name = key.slice(key.lastIndexOf('/') + 1);
    const same = byName.get(name);
    if (same) same.push(key);
    else byName.set(name, [key]);
  };
  // scale: once per index; each path is walked up only to the first folder already known
  for (const path of paths) {
    const key = fold(path);
    if (!byPath.has(key)) put(key, { path, folder: false });
    let shown = windows ? path.replace(/\\/g, '/') : path;
    for (let k = key, up = k.lastIndexOf('/'); up > 0; up = k.lastIndexOf('/')) {
      k = k.slice(0, up);
      shown = shown.slice(0, up);
      if (byPath.has(k) || (windows && /^(?:[a-z]:|\/\/?[^/]*)$/.test(k))) break;
      put(k, { path: shown, folder: true });
    }
  }
  return {
    fold,
    at: (key) => byPath.get(key),
    ending(tail) {
      const end = `/${tail}`;
      return (byName.get(tail.slice(tail.lastIndexOf('/') + 1)) ?? []).filter((key) => key.endsWith(end)).map((key) => byPath.get(key)!);
    },
  };
}

/** What `..` never climbs above: a drive `C:`, a share `//host/share`, `//?/C:` or `//?/UNC/host/share`; '' for POSIX. */
export function pathRoot(path: string): string {
  return /^\/\/\?\/(?:UNC\/[^/]+\/[^/]+|[A-Za-z]:)|^\/\/[^/?][^/]*(?:\/[^/]+)?|^[A-Za-z]:/i.exec(path)?.[0] ?? '';
}

/** `rest` from `dir`, with `.` and `..` worked out; never above the top (`pathRoot`). */
export function posixJoin(dir: string, rest: string): string {
  const drive = pathRoot(dir);
  const out = dir.slice(drive.length).split('/').filter((p) => p !== '');
  for (const part of rest.split('/')) {
    if (part === '' || part === '.') continue;
    if (part === '..') out.pop();
    else out.push(part);
  }
  return `${drive}/${out.join('/')}`;
}

/**
 * What `name` (a path as `readName` gives it) leads to: nothing, the one place, or every place it could be, the likeliest
 * first. A name that ends in a slash is a folder.
 */
export function leadsTo(name: string, from: From, here: FilesHere): readonly Lead[] {
  if (name.length > MAX_NAME) return [];
  const folded = here.fold(name);
  const folder = folded.endsWith('/');
  const want = folded.replace(/^(?:\.\/+)+/, '').replace(/(.)\/+$/, '$1');
  if (want === '' || want === '/' || want === '.' || want.startsWith('~')) return [];
  const is = (lead: Lead | undefined): lead is Lead => lead !== undefined && (!folder || lead.folder);
  const rooted = want.startsWith('/');
  if (rooted || /^[a-z]:\//i.test(want)) {
    const asWritten = here.at(want);
    if (is(asWritten)) return [asWritten];
    // A drive or a share is where it says, and nowhere else.
    if (!rooted || want.startsWith('//')) return [];
  }
  const rel = want.replace(/^\/+/, '');
  // One that climbs is read from beside the file, and from nowhere else.
  const climbs = /(?:^|\/)\.\.(?:\/|$)/.test(rel);
  const doc = from.doc === null ? null : here.fold(normalizePath(from.doc));
  const root = from.root === null ? null : here.fold(normalizePath(from.root));
  const within = (path: string): boolean => root !== null && isInsideImageRoot(path, root);
  if (doc !== null) {
    for (let at = rooted && root !== null ? root : dirname(doc); ; at = dirname(at)) {
      const lead = here.at(posixJoin(at, rel));
      if (is(lead)) return [lead];
      if (climbs || at === root || !within(at)) break;
    }
  }
  if (climbs) return [];
  // From a page, by its ending in that page's repository alone; typed with none open, among all the files here. A rooted
  // name is written from a top, so only a top answers it.
  const ending = rooted && doc !== null ? [] : here.ending(rel).filter((l) => is(l) && (doc === null || within(here.fold(l.path))));
  const files = ending.filter((l) => !l.folder);
  const found = files.length > 0 ? files : ending;
  if (found.length === 1) return found;
  // Written from the top of a place, it is that file and not one deeper that happens to end the same.
  const tops = new Map<string, Lead>();
  for (const place of doc !== null && found.length > 0 ? [] : from.places) {
    const path = posixJoin(here.fold(normalizePath(place)), rel);
    const lead = here.at(path);
    if (is(lead)) tops.set(path, lead);
  }
  if (tops.size === 1 || found.length === 0) return [...tops.values()];
  const near = (l: Lead): number => (doc === null ? 0 : sharedFolders(here.fold(l.path), doc));
  const depth = (l: Lead): number => l.path.split('/').length;
  // scale: the files here that share this name's ending
  const ranked = found.map((lead) => ({ lead, top: tops.has(here.fold(lead.path)) ? 0 : 1, near: near(lead), depth: depth(lead) }));
  ranked.sort((a, b) => a.top - b.top || b.near - a.near || a.depth - b.depth || (a.lead.path < b.lead.path ? -1 : 1));
  return ranked.map((r) => r.lead);
}

/** How many folders two paths begin with alike. */
function sharedFolders(a: string, b: string): number {
  const x = a.split('/');
  const y = b.split('/');
  let n = 0;
  while (n < x.length - 1 && n < y.length - 1 && x[n] === y[n]) n++;
  return n;
}

/** What a typed name leads to: as the page in front would have it, else, when that has nothing, among all the files here. */
export function typedLeads(name: string, from: From, here: FilesHere): readonly Lead[] {
  const leads = leadsTo(name, from, here);
  return leads.length > 0 || from.doc === null ? leads : leadsTo(name, { doc: null, root: null, places: from.places }, here);
}

/** The folder a lead is in, told from `root` when it is under it: what tells the choices of one name apart. */
export function whereOf(lead: Lead, root: string | null): string {
  const dir = dirname(lead.path);
  const from = root === null || root === '' ? null : normalizePath(root);
  if (from === null || !isInsideImageRoot(dir, from)) return dir;
  return dir === from ? basename(from) : dir.slice(from.length).replace(/^\//, '');
}
