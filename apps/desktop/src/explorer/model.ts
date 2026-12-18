// The column page's model, with no DOM: which folders its columns hold for an address, the rows of a column from a
// listing, how wide a column fits its names, what the facts column says, and the crumbs. The page (page.ts) draws it.
import { detectKind, type Kind } from '@marxy/core';
import { folderOrder } from '@marxy/core/src/index-model/folder-order.ts';
import { basename, isWindowsPath } from '@marxy/core/src/index-model/paths.ts';
import type { BrowseEntry, BrowseListing, Computer, ComputerVolume } from '@marxy/shell-api';
import { filesPageOf } from '../document/page-address.ts';
import { modifiedWords } from '../frame/model/metadata.ts';
import { pageText, textOfHead } from '../document/encoding.ts';
import { leftOutWhy, readAsWords } from '../frame/model/places.ts';
import { sizeWords } from '../frame/model/versions.ts';

/** What a row is: it decides the icon, what choosing it does and what the facts say. */
export type RowKind = 'home' | 'volume' | 'folder' | 'file' | 'noaccess';

/** One row of a column: This computer's Home or a volume, or one entry of a listing. */
export interface Row {
  /** Unique in its column and stable across redraws (the path; Home's is `home:<path>`). */
  readonly key: string;
  /** The path it stands for: a folder it opens, or a file. */
  readonly path: string;
  readonly name: string;
  readonly kind: RowKind;
  /** Drawn quiet: a hidden name, or a folder search leaves out. */
  readonly dim: boolean;
  readonly entry?: BrowseEntry;
  readonly volume?: ComputerVolume;
}

/** Where a column's width is held: about 180 to 320 px. */
export const COLUMN_MIN = 180;
export const COLUMN_MAX = 320;
/** The facts column's width. */
export const FACTS_WIDTH = 260;

/**
 * A path as the page holds it: a Windows path (a drive letter) with forward slashes, no trailing slash but a root's. On
 * macOS and Linux a backslash is part of a name and stays. A drive letter is upper case (`c:/Users` is `C:/Users`), as the
 * volumes name their roots.
 */
export function plainPath(path: string): string {
  const slashed = isWindowsPath(path) ? path.replace(/\\/g, '/').replace(/^[a-z]:/, (d) => d.toUpperCase()) : path;
  return slashed.length > 1 && !/^[A-Za-z]:\/$/.test(slashed) ? slashed.replace(/\/+$/, '') || '/' : slashed;
}

/** `dir`'s own path with one trailing slash, to test what is under it. */
const under = (dir: string): string => (dir.endsWith('/') ? dir : `${dir}/`);

/** Whether `path` is a drive path or a rooted one, not a share or a `\\?\` path, and has no `.` or `..` part. */
export function isPlainAbsolute(path: string): boolean {
  if (/^(\/\/|\\\\)/.test(path)) return false;
  if (!/^[A-Za-z]:([\\/]|$)/.test(path) && !path.startsWith('/')) return false;
  return !plainPath(path).split('/').some((part) => part === '.' || part === '..');
}

/** The volume root that holds `folder`: the longest one it is on or under; null when none does. */
export function rootOf(folder: string, volumes: readonly { readonly path: string }[]): string | null {
  const at = plainPath(folder);
  let best: string | null = null;
  for (const v of volumes) {
    const root = plainPath(v.path);
    const holds = at === root || at.startsWith(under(root));
    if (holds && (best === null || root.length > best.length)) best = root;
  }
  return best;
}

/**
 * The folders from the root that holds `folder` down to it, each a path: `['C:/', 'C:/Users', 'C:/Users/ada']`. Null for
 * an address that is not an absolute path under one of the computer's roots (a share, a relative path, `..`): the page
 * lists nothing for it.
 */
export function chainOf(folder: string, volumes: readonly { readonly path: string }[]): string[] | null {
  if (!isPlainAbsolute(folder)) return null;
  const at = plainPath(folder);
  const root = rootOf(at, volumes);
  if (root === null) return null;
  const chain = [root];
  if (at === root) return chain;
  let here = root;
  for (const part of at.slice(under(root).length).split('/')) {
    if (!part) continue;
    here = `${under(here)}${part}`;
    chain.push(here);
  }
  return chain;
}

/** The crumbs for the folders drawn: This computer, then each folder, each with the address that opens it. */
export interface Crumb {
  readonly label: string;
  readonly address: string;
}

export function crumbsOf(dirs: readonly string[], volumes: readonly ComputerVolume[]): Crumb[] {
  const crumbs: Crumb[] = [{ label: 'This computer', address: filesPageOf(null) }];
  for (const dir of dirs) {
    const volume = volumes.find((v) => plainPath(v.path) === dir);
    crumbs.push({ label: volume ? dir : basename(dir) || dir, address: filesPageOf(dir) });
  }
  return crumbs;
}

/** Column 0's rows: Home, then each volume in the order the shell gave them. */
export function computerRows(computer: Computer): Row[] {
  const rows: Row[] = [];
  if (computer.home) {
    const path = plainPath(computer.home);
    rows.push({ key: `home:${path}`, path, name: 'Home', kind: 'home', dim: false });
  }
  for (const volume of computer.volumes) {
    const path = plainPath(volume.path);
    rows.push({ key: path, path, name: volume.label || path, kind: 'volume', dim: false, volume });
  }
  return rows;
}

/** A listing's rows in the folder order the columns use; hidden names only when asked for. Nothing is read from a file. */
export function listingRows(listing: BrowseListing, showHidden: boolean): Row[] {
  const shown = showHidden ? listing.entries : listing.entries.filter((e) => !e.hidden);
  return folderOrder(shown).map((entry): Row => ({
    key: entry.path,
    path: entry.path,
    name: entry.name,
    kind: entry.noAccess ? 'noaccess' : entry.isDir ? 'folder' : 'file',
    dim: entry.hidden === true || entry.leftOut !== undefined,
    entry,
  }));
}

/** Whether choosing `row` opens a column of its own. */
export const opensColumn = (row: Row): boolean => row.kind === 'home' || row.kind === 'volume' || row.kind === 'folder';

/** The kind whose icon leads a file's row, from its name alone. */
export function iconKindOf(path: string): Kind {
  return detectKind({ path, head: new Uint8Array() }).kind;
}

/** A column's width for its longest name: `textPx` of text, the icon, the chevron and the row's padding around it. */
export function fitWidth(textPx: number): number {
  return Math.round(Math.max(COLUMN_MIN, Math.min(COLUMN_MAX, textPx + 72)));
}

/** The longest name among `rows` by length: the one whose width fits the column (one pass over the names). */
export function longestName(rows: readonly Row[]): string {
  let best = '';
  for (const r of rows) if (r.name.length > best.length) best = r.name;
  return best;
}

/** The count line a cut listing shows: the first 100,000 of every entry there is; null when it is whole. */
export function cutWords(listing: BrowseListing): string | null {
  return listing.total > listing.entries.length ? `the first ${listing.entries.length.toLocaleString('en-GB')} of ${listing.total.toLocaleString('en-GB')}` : null;
}

const VOLUME_WORDS: Readonly<Record<ComputerVolume['kind'], string>> = { local: 'local', removable: 'removable', network: 'on the network', disc: 'a disc drive' };

/** What a volume says of itself: its kind, and how full it is when the system said. */
export function volumeWords(v: ComputerVolume): string {
  const full = v.total > 0 ? `${sizeWords(v.free)} free of ${sizeWords(v.total)}` : 'no disc';
  return `${VOLUME_WORDS[v.kind]} · ${full}`;
}

/** One line of the facts column. */
export interface Fact {
  readonly label: string;
  readonly value: string;
}

/** The facts column's words for a row under the cursor: what the listing knows, the places held, nothing read from the file. */
export function factsOf(row: Row, places: readonly string[]): { readonly title: string; readonly facts: readonly Fact[] } {
  const facts: Fact[] = [];
  if (row.kind === 'volume' && row.volume) {
    facts.push({ label: 'Where', value: row.path }, { label: 'Kind', value: volumeWords(row.volume) });
    return { title: row.name, facts };
  }
  if (row.kind === 'home') return { title: row.name, facts: [{ label: 'Where', value: row.path }] };
  const entry = row.entry;
  if (row.kind === 'noaccess' || !entry) {
    return { title: row.name, facts: [{ label: 'Access', value: 'No access: the system would not say what this is' }] };
  }
  facts.push({ label: 'Kind', value: entry.isDir ? 'folder' : readAsWords(entry.path).words });
  if (!entry.isDir) facts.push({ label: 'Size', value: sizeWords(entry.size) });
  if (entry.mtimeMs) facts.push({ label: 'Changed', value: modifiedWords(entry.mtimeMs) });
  if (entry.onlineOnly) facts.push({ label: 'Online', value: 'Kept online: not on this computer, so it is not read here. Opening it fetches it.' });
  const place = places.find((p) => entry.path === plainPath(p) || entry.path.startsWith(under(plainPath(p))));
  facts.push({ label: 'Place', value: place ? basename(plainPath(place)) || place : 'none' });
  if (entry.link) {
    const leads = { file: 'a file', folder: 'a folder', nowhere: 'nowhere', share: 'a network share' }[entry.link.leads];
    facts.push({ label: 'Link', value: `leads to ${entry.link.to}, ${leads}` });
  }
  const why = entry.isDir ? (entry.leftOut ? leftOutWhy(entry.name) : null) : readAsWords(entry.path).skipped;
  if (why) facts.push({ label: 'Search', value: why });
  if (entry.hidden) facts.push({ label: 'Hidden', value: 'a hidden name' });
  return { title: row.name, facts };
}

/** How long the cursor rests on a file before its first lines are read. */
export const REST_MS = 150;
/** The most bytes read for the first lines: a screen of text, not the file. */
export const HEAD_BYTES = 4096;
const HEAD_LINES = 14;
const HEAD_CHARS = 700;

/** Whether resting on `row` reads its head: a file of a kind Marxy reads as text, with something in it, not kept online. */
export function readsHead(row: Row): boolean {
  const e = row.entry;
  if (row.kind !== 'file' || !e || e.isDir || e.onlineOnly || e.size === 0) return false;
  return !readAsWords(e.path).words.startsWith('binary');
}

/** The first lines of the bytes read from a file's start; null when they are not text (a NUL byte) or hold no words. */
export function headOf(path: string, bytes: Uint8Array): string | null {
  // A cut inside a multi-byte character leaves a replacement mark at the end: drop it.
  const text = pageText(textOfHead(path, bytes, true)).replace(/\uFFFD$/, '').replace(/\r\n?/g, '\n');
  // Not text: a NUL left after decoding (a UTF-16 file has none). Leading blank lines do not count toward the cut.
  if (text.includes('\0')) return null;
  const body = text.replace(/^(?:[ \t]*\n)+/, '');
  // Walk to the end of the last line kept; the text is at most HEAD_BYTES long.
  let end = 0;
  for (let n = 0; n < HEAD_LINES && end !== -1; n++) end = body.indexOf('\n', end + 1);
  const lines = (end === -1 ? body : body.slice(0, end)).slice(0, HEAD_CHARS).trimEnd();
  return lines.trim() === '' ? null : lines;
}

/** The facts as the one line in the glance's head: what it reads as, how big, when it changed. Nothing is read from the file. */
export function glanceLine(row: Row): string {
  const e = row.entry;
  if (!e || e.isDir) return row.name;
  const parts = [readAsWords(e.path).words, sizeWords(e.size)];
  if (e.mtimeMs) parts.push(modifiedWords(e.mtimeMs));
  if (e.onlineOnly) parts.push('kept online');
  return parts.join(' · ');
}

/** Whether the glance can be put on `row`: a file, not a folder, a drive or an entry the system would not describe. */
export const glances = (row: Row): boolean => row.kind === 'file' && row.entry !== undefined && !row.entry.isDir;
