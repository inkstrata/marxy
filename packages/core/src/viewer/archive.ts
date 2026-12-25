// An archive's page: the shell's flat listing made into a tree of folders with their file
// counts and sizes, the lede's facts, and the words each row says. Pure: the listing comes from the shell (Rust, or the
// browser build's `archive-read.ts`), and nothing here reads a byte.
import type { ArchiveEntryLike, ArchiveListingLike } from './archive-read.ts';
import { sizeWords } from './size.ts';

/** The most an entry may open with, as the page says it: "16 MB". */
export const ENTRY_OPEN_CAP = 16 * 1024 * 1024;

/** Past this many rows the folders start folded, so a 50,000-entry archive draws only its top. */
export const FOLD_ABOVE_ROWS = 2_000;

const n2 = (n: number): string => n.toLocaleString('en-GB');

/** What sizes sum to, in words: "at least" when some of what they stand for has no size said, which makes no total. */
export function sumWords(bytes: number, short: boolean): string {
  if (!short) return sizeWords(bytes);
  return bytes > 0 ? `at least ${sizeWords(bytes)}` : 'not said';
}

/** Whether the archive holds entries that are not listed: its listing was cut short, or some were passed over. */
export const listedPartly = (listing: Pick<ArchiveListingLike, 'truncated' | 'skipped'>): boolean => Boolean(listing.truncated) || listing.skipped > 0;

export interface ArchiveNode {
  /** The segment's name, without its slash. */
  readonly name: string;
  /** The sanitised path inside the archive; a folder's ends in `/`. */
  readonly path: string;
  readonly dir: boolean;
  /** The listed entry, for a file, a link, or a folder the archive names itself. */
  entry: ArchiveEntryLike | null;
  readonly kids: Map<string, ArchiveNode>;
  /** Files below (a file counts itself). */
  files: number;
  /** Their declared unpacked sizes. */
  size: number;
  /** Some file here has no size said, or may not be listed, so `size` is only a part (`sumWords`). */
  short: boolean;
}

const node = (name: string, path: string, dir: boolean): ArchiveNode => ({ name, path, dir, entry: null, kids: new Map(), files: 0, size: 0, short: false });

/** A file whose size the archive does not say; a link or a device has none to say. */
const sizeUnsaid = (e: ArchiveEntryLike | null): boolean => e !== null && e.kind === 'file' && e.size === null;

/**
 * The entries as a tree. A folder the archive never names is made from its entries' paths; a file and a folder of one
 * name (a damaged or hostile archive) are kept apart by the folder's slash. The order is folders first, then by name.
 * `partly` says that some entries are not listed (`listedPartly`): any folder could hold one of them, so no folder's sum is whole.
 */
export function archiveTree(entries: readonly ArchiveEntryLike[], partly = false): ArchiveNode {
  const root = node('', '', true);
  for (const e of entries) {
    const dir = e.kind === 'dir';
    const segs = e.path.replace(/\/$/, '').split('/');
    let at = root;
    segs.forEach((seg, i) => {
      const leaf = i === segs.length - 1;
      const isDir = !leaf || dir;
      let key = isDir ? `${seg}/` : seg;
      // A second entry of one path (named twice) is kept as a row of its own, not written over the first.
      if (leaf && !isDir && at.kids.get(key)?.entry) key = `${seg}\u0000${e.index}`;
      let next = at.kids.get(key);
      if (!next) {
        // From the parent's path, not by joining the segments again: a join per node is quadratic in the depth.
        next = node(seg, `${at.path}${seg}${isDir ? '/' : ''}`, isDir);
        at.kids.set(key, next);
      }
      if (leaf) next.entry = e;
      at = next;
    });
  }
  const sum = (n: ArchiveNode): void => {
    if (!n.dir) {
      n.files = 1;
      n.size = n.entry?.size ?? 0;
      n.short = sizeUnsaid(n.entry);
      return;
    }
    n.short = partly;
    for (const k of n.kids.values()) {
      sum(k);
      n.files += k.files;
      n.size += k.size;
      n.short ||= k.short;
    }
  };
  sum(root);
  return root;
}

// One collator for every sort: `localeCompare` with options makes one a call, too slow for 20,000 names.
const NAMES = new Intl.Collator('en', { numeric: true, sensitivity: 'base' });

export const sortedKids = (n: ArchiveNode): ArchiveNode[] => [...n.kids.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || NAMES.compare(a.name, b.name));

export interface ArchiveRow {
  readonly node: ArchiveNode;
  readonly depth: number;
}

/** The rows on the page: every node not under a folded folder, in tree order. */
export function visibleRows(root: ArchiveNode, folded: ReadonlySet<string>): ArchiveRow[] {
  const rows: ArchiveRow[] = [];
  const walk = (n: ArchiveNode, depth: number): void => {
    for (const k of sortedKids(n)) {
      rows.push({ node: k, depth });
      if (k.dir && !folded.has(k.path)) walk(k, depth + 1);
    }
  };
  walk(root, 0);
  return rows;
}

/** The folders that start folded: none in a small archive; below the top level in a large one. */
export function initialFolds(root: ArchiveNode, count: number): Set<string> {
  const out = new Set<string>();
  if (count <= FOLD_ABOVE_ROWS) return out;
  const walk = (n: ArchiveNode, depth: number): void => {
    for (const k of n.kids.values()) {
      if (!k.dir) continue;
      // A lone top folder (tidemark-0.5.0/) stays open: folding it would show one row.
      if (depth > 0 || root.kids.size > 1) out.add(k.path);
      walk(k, depth + 1);
    }
  };
  walk(root, 0);
  return out;
}

export interface ArchiveSums {
  readonly files: number;
  readonly folders: number;
  readonly unpacked: number;
  /** Packed sizes summed (zip), else null. */
  readonly packed: number | null;
  /** Files whose size the archive does not say. */
  readonly unsaid: number;
  /** `unpacked` and `packed` are only a part: a size is not said, or an entry is not listed (`sumWords`). */
  readonly short: boolean;
  readonly encrypted: number;
}

/** A folder of the listing's paths, one segment below its parent, for counting folders without joining paths. */
type Folder = Map<string, Folder>;

export function archiveSums(listing: ArchiveListingLike): ArchiveSums {
  // Each folder is counted once, as a node of a tree of path segments. Joining every prefix of every path instead
  // copies the square of a path's depth in characters, which a hostile listing of deep, long names makes seconds.
  const top: Folder = new Map();
  let folders = 0;
  let files = 0;
  let unpacked = 0;
  let packed = 0;
  let anyPacked = false;
  let unsaid = 0;
  let encrypted = 0;
  for (const e of listing.entries) {
    const segs = e.path.replace(/\/$/, '').split('/');
    let at = top;
    for (let i = 0; i < segs.length - (e.kind === 'dir' ? 0 : 1); i++) {
      let next = at.get(segs[i]!);
      if (!next) {
        next = new Map();
        at.set(segs[i]!, next);
        folders++;
      }
      at = next;
    }
    if (e.kind === 'dir') continue;
    files++;
    if (sizeUnsaid(e)) unsaid++;
    unpacked += e.size ?? 0;
    if (e.packed !== null) {
      packed += e.packed;
      anyPacked = true;
    }
    if (e.encrypted) encrypted++;
  }
  return { files, folders, unpacked, packed: anyPacked ? packed : null, unsaid, short: unsaid > 0 || listedPartly(listing), encrypted };
}

/** "524 : 1 on 39.1 KB" for the Archive card's unpacked row; null when it means nothing (nothing unpacked). */
export function ratioWords(unpacked: number, onDisk: number): string | null {
  const r = ratioOf(unpacked, onDisk);
  return r === null ? null : `${r} on ${sizeWords(onDisk)}`;
}

/** "524 : 1" for what unpacks from what; null when it means nothing. The one ratio the page says, in the card and in a row. */
export function ratioOf(unpacked: number, packed: number): string | null {
  if (unpacked <= 0 || packed <= 0) return null;
  return `${n2(Math.max(1, Math.round(unpacked / packed)))} : 1`;
}

/** Why an entry cannot open here, or null when it can: the row's note and the refusal said on Enter. */
export function entryBar(e: ArchiveEntryLike): string | null {
  if (e.kind === 'dir') return null;
  if (e.kind === 'link') return e.link ? `a link to ${e.link}: not followed` : 'a link: not followed';
  if (e.kind === 'other') return 'not a file: a device, a pipe or the like';
  if (e.encrypted) return 'encrypted: the app does not ask for archive passwords';
  if (e.method) return `compressed with ${e.method}, which the app does not read`;
  if (e.size !== null && e.size > ENTRY_OPEN_CAP) return `over the ${sizeWords(ENTRY_OPEN_CAP)} an entry opens with`;
  return null;
}

/** "14 Oct 2026, 16:16" from the shell's time: a zoned time in local time, a clock time (a zip's) as written. */
export function entryDate(mtime: string | null): string {
  if (!mtime) return '';
  const m = /^(\d{4})-(\d\d)-(\d\d)T(\d\d):(\d\d)/.exec(mtime);
  if (!m) return mtime;
  const d = mtime.endsWith('Z') ? new Date(mtime) : new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]));
  if (Number.isNaN(d.getTime())) return mtime;
  const two = (n: number): string => String(n).padStart(2, '0');
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}, ${two(d.getHours())}:${two(d.getMinutes())}`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const FORMS: Readonly<Record<string, string>> = {
  zip: 'A ZIP archive', tar: 'A tar archive', 'tar.gz': 'A tar archive, gzipped', 'tar.bz2': 'A tar archive, packed with bzip2',
  'tar.xz': 'A tar archive, packed with xz', gz: 'A gzip file', bz2: 'A bzip2 file', xz: 'An xz file', '7z': 'A 7z archive',
  'tar.zst': 'A tar archive, packed with Zstandard', zst: 'A Zstandard file', deb: 'A Debian package', ar: 'An ar archive',
  cab: 'A Windows cabinet', iso: 'An ISO 9660 disc image', rar: 'A RAR archive',
};

/** The form as the lede says it: "A ZIP archive", "A tar archive, gzipped". */
export const formWords = (format: string): string => FORMS[format] ?? `An archive (${format})`;

/** The one folder that holds everything, followed down while it is alone ("all inside x/"); null when there is none. An empty folder holds nothing: it is a row of the list. */
export function wrapOf(root: ArchiveNode): ArchiveNode | null {
  let at: ArchiveNode | null = null;
  let n = root;
  while (n.kids.size === 1) {
    const only = n.kids.values().next().value!;
    if (!only.dir || only.kids.size === 0) break;
    at = only;
    n = only;
  }
  return at;
}

/** What a root file says the archive is: Cargo.toml, a Rust crate. */
const SHAPES: readonly (readonly [RegExp, string])[] = [
  [/^cargo\.toml$/i, 'a Rust crate'],
  [/^package\.json$/i, 'an npm package'],
  [/^(pyproject\.toml|setup\.py)$/i, 'a Python project'],
  [/^go\.mod$/i, 'a Go module'],
  [/^AndroidManifest\.xml$/, 'an Android app'],
  [/^mimetype$/, 'a document packed as an archive'],
];

export interface ArchiveLede {
  readonly form: string;
  readonly files: number;
  /** Folders below the one that holds everything. */
  readonly folders: number;
  /** The folder that holds everything, with its slash; null when none does. */
  readonly wrap: string | null;
  readonly inFile: number;
  /** What its root says it is, and the file that says so. */
  readonly shape: { readonly what: string; readonly by: string } | null;
  readonly comment: string | null;
}

/** The facts the lede's first sentence says. */
export function archiveLede(listing: ArchiveListingLike, root: ArchiveNode): ArchiveLede {
  const s = archiveSums(listing);
  const wrap = wrapOf(root);
  const top = wrap ?? root;
  let folders = 0;
  const count = (n: ArchiveNode): void => {
    for (const k of n.kids.values()) {
      if (!k.dir) continue;
      folders++;
      count(k);
    }
  };
  count(top);
  let shape: ArchiveLede['shape'] = null;
  for (const k of top.kids.values()) {
    if (k.dir) continue;
    const hit = SHAPES.find(([re]) => re.test(k.name));
    if (hit) {
      shape = { what: hit[1], by: k.name };
      break;
    }
  }
  return { form: formWords(listing.format), files: s.files, folders, wrap: wrap?.path ?? null, inFile: listing.size, shape, comment: listing.comment };
}

/** The lede's second sentence, in the warning colour: what is encrypted, and how many entries need a careful look. */
export function careSentence(encrypted: number, careful: number): string | null {
  const parts: string[] = [];
  if (encrypted > 0) parts.push(`${encrypted === 1 ? '1 entry is' : `${n2(encrypted)} entries are`} encrypted.`);
  if (careful > 0) parts.push(`${careful === 1 ? '1 entry needs' : `${n2(careful)} entries need`} a careful look.`);
  return parts.length > 0 ? parts.join(' ') : null;
}
