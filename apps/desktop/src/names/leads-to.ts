// Where a name leads: the one owner of the question for the Line, the Links panel, a followed link and an HTML page. A name
// is a path as someone wrote it (`src/app.ts:12`, `../notes.md`, `docs/`), read from the file it is written in against the
// files here. It is looked for as written, beside the file, in each folder above that up to the repository's top, then by
// its ending: in the repository first, else in every place. One answer opens. Several are given to the reader to choose
// from, never picked for them, and none is said. Pure: it asks a table made from the index and never the disk, so a name
// in a page can be asked about before anyone follows it. What the refusals of a link are is selection/link-target.ts's.
import { basename, dirname, isInsideImageRoot, isWindowsPath, lineFragment, normalizePath } from '@marxy/core';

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

/** `:12`, `:12-18`, `:12:5` (a column, which nothing here lands on) and a list of more (`:12, :40-52`), after a path. */
const CITED = /^(.*[^\s:]):(\d+)(?::\d+)?(?:[-–](\d+)(?::\d+)?)?(?:,\s*:?\d+(?:[-–]\d+)?)*$/;
/** `#L12`, or a heading after a name with an extension: any other `#` is part of a name (`c#/a.cs`). */
const ANCHORED = /^(.+?)#(L\d+(?:-L?\d+)?|(?<=\.[A-Za-z0-9]{1,12}#)[^/\\]+)$/;

/** A written path with its line, range or heading taken off; null for no name, or a line before the first. */
export function readName(written: string): WrittenName | null {
  const text = written.trim();
  const cited = CITED.exec(text);
  if (cited) {
    const line = Number(cited[2]);
    const to = cited[3] === undefined ? 0 : Number(cited[3]);
    return line < 1 ? null : { path: cited[1]!, line, ...(to > line ? { to } : {}) };
  }
  const anchored = ANCHORED.exec(text);
  if (!anchored) return text === '' ? null : { path: text };
  const [, path, fragment] = anchored as unknown as [string, string, string];
  const line = lineFragment(fragment);
  if (line === undefined) return { path, anchor: fragment };
  const to = Number(/-L?(\d+)$/.exec(fragment)?.[1] ?? 0);
  return line < 1 ? null : { path, line, ...(to > line ? { to } : {}) };
}

/** The files here, by path and by name. Windows paths match with either slash and in any case, as the filesystem does. */
export interface FilesHere {
  /** How two spellings of one path are made one. */
  readonly fold: (path: string) => string;
  at(folded: string): Lead | undefined;
  /** Every file and folder whose path ends in `/` and the folded name `tail`. */
  ending(tail: string): readonly Lead[];
}

export function filesHere(paths: Iterable<string>): FilesHere {
  const all = [...paths];
  const windows = all.some(isWindowsPath);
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
  for (const path of all) {
    const key = fold(path);
    if (!byPath.has(key)) put(key, { path, folder: false });
    let shown = normalizePath(path);
    for (let k = key, up = k.lastIndexOf('/'); up > 0; up = k.lastIndexOf('/')) {
      k = k.slice(0, up);
      shown = shown.slice(0, up);
      if (byPath.has(k) || /^(?:[a-z]:|\/)$/i.test(k)) break;
      put(k, { path: shown, folder: true });
    }
  }
  return {
    fold,
    at: (key) => byPath.get(key),
    ending(tail) {
      const end = `/${tail}`;
      const out: Lead[] = [];
      for (const key of byName.get(tail.slice(tail.lastIndexOf('/') + 1)) ?? []) if (key.endsWith(end)) out.push(byPath.get(key)!);
      return out;
    },
  };
}

/** `rest` from the folder `at`, `.` and `..` worked out; null when it climbs past the top. */
function joined(at: string, rest: string): string | null {
  const top = /^(?:[a-z]:|\/\/[^/]+\/[^/]+)/i.exec(at)?.[0] ?? '';
  const out = at.slice(top.length).split('/').filter(Boolean);
  for (const part of rest.split('/')) {
    if (part === '' || part === '.') continue;
    if (part !== '..') out.push(part);
    else if (out.pop() === undefined) return null;
  }
  return `${top}/${out.join('/')}`;
}

/**
 * What `name` (a path as `readName` gives it) leads to: nothing, the one place, or every place it could be, the likeliest
 * first. A name that ends in a slash is a folder.
 */
export function leadsTo(name: string, from: From, here: FilesHere): readonly Lead[] {
  const folder = /[\\/]$/.test(name);
  const want = here.fold(name).replace(/^(?:\.\/+)+/, '').replace(/(.)\/+$/, '$1');
  if (want === '' || want === '/' || want.startsWith('~')) return [];
  const is = (lead: Lead | undefined): lead is Lead => lead !== undefined && (!folder || lead.folder);
  const rooted = /^(?:[a-z]:)?\//i.test(want);
  if (rooted) {
    const asWritten = here.at(want);
    if (is(asWritten)) return [asWritten];
    // A drive or a share is where it says, and nowhere else.
    if (!want.startsWith('/') || want.startsWith('//')) return [];
  }
  const doc = from.doc === null ? null : here.fold(normalizePath(from.doc));
  const root = from.root === null ? null : here.fold(normalizePath(from.root));
  const rel = want.replace(/^\/+/, '');
  if (doc !== null) {
    // A rooted name is from the repository's top; one that climbs is from beside the file, and from nowhere else.
    const climbs = /^\.\.(?:\/|$)/.test(rel);
    for (let at = rooted && root !== null ? root : dirname(doc); ; at = dirname(at)) {
      const path = joined(at, rel);
      const lead = path === null ? undefined : here.at(path);
      if (is(lead)) return [lead];
      if (climbs || root === null || at === root || !isInsideImageRoot(at, root) || dirname(at) === at) break;
    }
    if (climbs) return [];
  }
  const ending = here.ending(rel).filter(is);
  const files = ending.filter((l) => !l.folder);
  const all = files.length > 0 ? files : ending;
  const own = root === null ? [] : all.filter((l) => isInsideImageRoot(here.fold(l.path), root));
  const found = own.length > 0 ? own : all;
  if (found.length <= 1) return found;
  // Written from the top of a place, it is that file and not one deeper that happens to end the same.
  const tops = new Set(from.places.map((p) => joined(here.fold(normalizePath(p)), rel)));
  const top = found.filter((l) => tops.has(here.fold(l.path)));
  if (top.length === 1) return top;
  const depth = (l: Lead): number => l.path.split('/').length;
  return found.toSorted((a, b) => Number(top.includes(b)) - Number(top.includes(a)) || depth(a) - depth(b) || a.path.localeCompare(b.path));
}

/** How the places of a name are told apart in a list: each one's name, and its folder from `root` when it is under it. */
export function leadWords(lead: Lead, root: string | null): { readonly name: string; readonly where: string } {
  const dir = dirname(lead.path);
  const from = root === null ? null : normalizePath(root);
  const where = from !== null && dir !== from && isInsideImageRoot(dir, from) ? dir.slice(from.length).replace(/^\//, '') : dir === from ? basename(dir) : dir;
  return { name: `${basename(lead.path)}${lead.folder ? '/' : ''}`, where };
}
