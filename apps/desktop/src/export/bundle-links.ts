// Where a bundle's files lie once it is unpacked, and which links of its pages will not work there, with why. The files keep
// their places to one another, so a link from one to another works as it does here; what does not is said before the bundle
// is built, and in its manifest. Pure: paths and links in, places and words out.
import { basename, collapsePath } from '@marxy/core';
import { MANIFEST, relativeTo } from './model.ts';
import type { Led, Lands, NoFile } from './pointed.ts';
import { uniquePaths } from './zip.ts';

/** A page of the bundle, by its path on this computer, and its links. */
export interface LinkedPage {
  readonly path: string;
  readonly links: readonly Led[];
}

/** `left`: not in the bundle; `secret`: kept out because it may hold secrets; the others are what the address cannot do there. */
export type Broken = NoFile | 'left' | 'secret' | 'top' | 'name' | 'spelling' | 'windows' | 'place';

export interface BrokenLink {
  /** The page it is in, on this computer. */
  readonly page: string;
  readonly written: string;
  readonly why: Broken;
}

export const BROKEN_WORDS: Readonly<Record<Broken, string>> = {
  missing: 'leads to nothing on this computer either',
  unlisted: 'leads to a file Marxy does not list, so it is not in the bundle',
  outside: 'leads out of the repository',
  several: 'could be several files',
  folder: 'leads to a folder that is not in the bundle',
  left: 'leads to a file that is not in the bundle',
  secret: 'leads to a file left out because it may hold secrets',
  top: 'is written from the top of the repository, which the bundle does not have',
  name: 'is found here by its name, and not where the link says',
  spelling: 'has other capitals or accents than the file, which only some computers take for the same',
  windows: 'leads to a name Windows cannot hold, and changes when it is unpacked',
  place: 'names a heading or a place that the file does not have',
};

/** The folder above the files' common folder: every path in the zip starts with that folder's name ("plans/a.md"). */
function commonRoot(paths: readonly string[]): string | null {
  let common: string[] | null = null;
  for (const path of paths) {
    const dirs: string[] = path.slice(0, path.lastIndexOf('/')).split('/');
    if (common === null) common = dirs;
    else {
      let n = 0;
      while (n < common.length && n < dirs.length && common[n] === dirs[n]) n++;
      common.length = n;
    }
  }
  return common !== null && common.length > 0 ? common.slice(0, -1).join('/') : null;
}

export interface Layout {
  /** Each file's path in the zip. */
  readonly at: ReadonlyMap<string, string>;
  readonly broken: readonly BrokenLink[];
}

export interface LayoutAsk {
  /** The files the reader ticked, whose folder the bundle is laid out from, and those that go with them. */
  readonly ticked: readonly string[];
  readonly pointed: readonly string[];
  readonly pages: readonly LinkedPage[];
  /** Kept out because they may hold secrets. */
  readonly held: ReadonlySet<string>;
  readonly manifest: boolean;
  /** Where links into a page land, for a page that could be read. */
  readonly lands: ReadonlyMap<string, Lands>;
}

/** Accents can be written two ways that look the same: a Mac opens either, and Windows and Linux only the one a name is stored in. */
const composed = (path: string): string => path.normalize('NFC');

/** Names Windows changes or refuses when it unpacks them. */
const windowsKeeps = (name: string): boolean => name === '.' || name === '..' || !/[<>:"\\|?*\x00-\x1f]|[. ]$/.test(name);

/**
 * Where each file lies in the bundle: as the files lie here, spelled as on this disk, unless more links work with every
 * accent written the way keyboards write it.
 */
export function layOut(ask: LayoutAsk): Layout {
  const files = [...ask.ticked, ...ask.pointed];
  const own = commonRoot(ask.ticked);
  // One from further out would lose its folders, and the links to it with them: then the folder above them all is the top.
  const root = own !== null && files.every((path) => path.startsWith(`${own}/`)) ? own : commonRoot(files);
  const entries = files.map((from) => ({ from, path: relativeTo(root, from), bytes: NOTHING }));
  const place = (spell: (path: string) => string): Layout => {
    const spelled = entries.map((e) => ({ ...e, path: spell(e.path) }));
    const unique = ask.manifest ? uniquePaths([{ from: '', path: MANIFEST, bytes: NOTHING }, ...spelled]).slice(1) : uniquePaths(spelled);
    const at = new Map(unique.map((e) => [e.from, e.path]));
    return { at, broken: brokenIn(ask, at) };
  };
  const asStored = place((path) => path);
  if (!asStored.broken.some((b) => b.why === 'spelling')) return asStored;
  const typed = place(composed);
  return typed.broken.length < asStored.broken.length ? typed : asStored;
}

const NOTHING = new Uint8Array(0);

function brokenIn({ pages, held, lands }: LayoutAsk, at: ReadonlyMap<string, string>): BrokenLink[] {
  const folders = new Set<string>();
  for (const path of at.values()) for (let end = path.lastIndexOf('/'); end > 0 && !folders.has(path.slice(0, end)); end = path.lastIndexOf('/', end - 1)) folders.add(path.slice(0, end));
  const out: BrokenLink[] = [];
  for (const page of pages) {
    const from = at.get(page.path);
    if (from === undefined) continue;
    for (const link of page.links) {
      const why = brokenWhy(link, from, at, folders, held, lands);
      if (why !== null) out.push({ page: page.path, written: link.written, why });
    }
  }
  return out;
}

function brokenWhy(link: Led, from: string, at: ReadonlyMap<string, string>, folders: ReadonlySet<string>, held: ReadonlySet<string>, lands: ReadonlyMap<string, Lands>): Broken | null {
  const path = link.path.replace(/\\/g, '/');
  const slash = from.lastIndexOf('/');
  const there = path === '' ? from : path.startsWith('/') ? null : collapsePath(`${slash === -1 ? '' : from.slice(0, slash + 1)}${path}`);
  if (link.file === null) return link.why === 'folder' && there !== null && folders.has(there.replace(/\/$/, '')) ? null : link.why!;
  const file = at.get(link.file);
  if (file === undefined) return held.has(link.file) ? 'secret' : 'left';
  if (path.startsWith('/')) return 'top';
  if (there !== file) return there !== null && composed(there).toLowerCase() === composed(file).toLowerCase() ? 'spelling' : 'name';
  if (!path.split('/').every(windowsKeeps)) return 'windows'; // scale: one address
  return link.fragment !== undefined && lands.get(link.file)?.(link.fragment) === false ? 'place' : null;
}

/** The most links the manifest names. */
const MOST = 500;

/** The manifest's part on the links that will not work; none when every one does. */
export function brokenWords(broken: readonly BrokenLink[], at: ReadonlyMap<string, string>): string[] {
  const line = (b: BrokenLink): string => `- In ${at.get(b.page) ?? basename(b.page)}: \`${b.written.replace(/`/g, '%60')}\` ${BROKEN_WORDS[b.why]}`;
  const rest = broken.length - MOST;
  return broken.length === 0 ? [] : [broken.slice(0, MOST).map(line).join('\n'), ...(rest > 0 ? [`And ${rest.toLocaleString('en-GB')} more.`] : [])];
}
