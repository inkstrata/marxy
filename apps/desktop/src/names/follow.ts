// Following a link a page's author wrote. A link is a relative address with one meaning, so it is refused first by its
// spelling (link-target.ts), then looked for where it points on the disk (there.ts), and only when nothing is there is it
// asked what else its name leads to (leads-to.ts), inside the same repository. Every caller gets one answer: open this,
// choose among these, or the words that say why neither. `linkHere` is the same question asked of the index alone, for what
// is drawn before anyone follows it (the Links panel, a menu).
import { basename, collapsePath, dirname, isInsideImageRoot, normalizePath } from '@marxy/core';
import { leadsTo, readName, type FilesHere, type From, type Lead } from './leads-to.ts';
import { fromTheTop, localLinkTarget } from './link-target.ts';
import { lookAt, NOT_THERE, type LookShell } from './there.ts';

/** Where the names in a window's pages are looked for (`AppHandle.names`, made in here.ts). */
export interface Names {
  readonly shell: LookShell;
  /** The files here: the index's, and every file open in a pane. */
  here(): FilesHere;
  /** The index's alone: what Marxy lists, whatever is open. */
  listed(): FilesHere;
  /** The top of `doc`'s repository, or its folder: as known now, and once it has been asked. */
  root(doc: string): string;
  rootSoon(doc: string): Promise<string>;
  places(): readonly string[];
}

/**
 * Where a name is read from: the page at `doc`, or nowhere for a page that is no file. `cwd` is the folder the writer of
 * that part of the page was working in, as the page says: its names are read as if the page lay there, when that folder is
 * in one of the reader's places. Anywhere else it is only what a file claims, and counts for nothing.
 */
export function fromOf(names: Names, doc: string | null, cwd: string | null = null): From {
  const worked = doc === null || cwd === null ? null : workedAt(names, doc, cwd);
  if (worked !== null) {
    const { fold } = names.here();
    const top = names.root(worked.doc);
    // A repository that goes on above the place is read no further than the place.
    return { doc: worked.doc, root: isInsideImageRoot(fold(top), fold(worked.place)) ? top : worked.place, places: names.places() };
  }
  const root = doc === null ? '' : names.root(doc);
  return root === '' ? { doc: null, root: null, places: names.places() } : { doc, root, places: names.places() };
}

/** The same once the top of that folder's repository, or of the page's, has been asked. */
export async function fromSoon(names: Names, doc: string, cwd: string | null): Promise<From> {
  await names.rootSoon(workedAt(names, doc, cwd)?.doc ?? doc);
  return fromOf(names, doc, cwd);
}

/** The page as if it lay in `cwd`, and the reader's place that folder is in; null for a folder in none of them. */
function workedAt(names: Names, doc: string, cwd: string | null): { readonly doc: string; readonly place: string } | null {
  const folder = cwd === null ? null : collapsePath(normalizePath(cwd));
  if (folder === null) return null;
  const { fold } = names.here();
  const place = names.places().find((p) => isInsideImageRoot(fold(folder), fold(normalizePath(p))));
  return place === undefined ? null : { doc: `${folder}/${basename(doc)}`, place: normalizePath(place) };
}

export type Answer =
  /** Open `open`: the file, or the column page of the folder at `path`. `elsewhere`: not where the link points, but the one place its name leads to. */
  | { readonly kind: 'open'; readonly open: string; readonly path: string; readonly folder: boolean; readonly fragment?: string; readonly elsewhere: boolean }
  | { readonly kind: 'choose'; readonly name: string; readonly among: readonly Lead[]; readonly root: string; readonly fragment?: string }
  | { readonly kind: 'none'; readonly say: string };

/** The line at the end of a link's address (`src/a.ts:12`), of few enough digits that a long address is read once. */
const LINK_LINE = /:(\d{1,9})(?::\d{1,9})?(?:-(\d{1,9}))?$/;

/** A link's address with the line it cites taken off: `:12` is no scheme, drive or stream once it is a line. */
export function citedLine(href: string): { readonly bare: string; readonly fragment: string } | null {
  const cited = LINK_LINE.exec(href);
  if (!cited || Number(cited[1]) < 1) return null;
  const bare = href.slice(0, cited.index);
  if (/[#?:]/.test(bare) || !/[./\\]/.test(bare)) return null;
  return { bare, fragment: `L${cited[1]}${cited[2] === undefined ? '' : `-L${cited[2]}`}` };
}

/** `unless` is why the address is refused when nothing is at `target`: as it stands it leads out, and it was read from the repository's top. */
export type LinkRead = { readonly target: string; readonly name: string; readonly fragment?: string; readonly unless?: string } | { readonly refused: string };

/** Where a link in `doc` points, by its spelling alone, with its path as a name to look for elsewhere. */
export function readLink(doc: string, href: string, root: string): LinkRead {
  const cited = citedLine(href);
  const bare = cited?.bare ?? href;
  const asWritten = localLinkTarget(doc, bare, root);
  const fromTop = 'refused' in asWritten && asWritten.outside ? fromTheTop(doc, bare, root) : null;
  const local = fromTop !== null && 'target' in fromTop ? fromTop : asWritten;
  if ('refused' in local) return { refused: local.refused };
  const fragment = cited?.fragment ?? local.fragment;
  // Decodes: `localLinkTarget` refuses an address that does not.
  return { target: local.target, name: decodeURIComponent(bare.split(/[?#]/, 1)[0]!), ...(fragment ? { fragment } : {}), ...('refused' in asWritten ? { unless: asWritten.refused } : {}) };
}

/** What else a link's name leads to, inside the repository it may not leave. */
function elsewhere(name: string, doc: string, root: string, here: FilesHere): readonly Lead[] {
  const top = here.fold(normalizePath(root));
  return leadsTo(name, { doc, root, places: [] }, here).filter((l) => isInsideImageRoot(here.fold(l.path), top));
}

/**
 * What a link leads to by the index alone, nothing asked of the disk: refused, or none, one or several. `unlessThere`: it is
 * refused only as long as nothing is on the disk where it points.
 */
export type LinkHere = { readonly leads: readonly Lead[]; readonly fragment?: string } | { readonly refused: string; readonly unlessThere?: true };

export function linkHere(doc: string, href: string, root: string, here: FilesHere): LinkHere {
  const link = readLink(doc, href, root);
  if ('refused' in link) return link;
  const at = here.at(here.fold(link.target));
  const leads = at ? [at] : elsewhere(link.name, doc, root, here);
  if (leads.length === 0 && link.unless !== undefined) return { refused: link.unless, unlessThere: true };
  return { leads, ...(link.fragment ? { fragment: link.fragment } : {}) };
}

/** What following the link `href` in `doc` comes to. */
export async function followLinkFrom(names: Names, doc: string, href: string): Promise<Answer> {
  const root = await names.rootSoon(doc);
  const link = readLink(doc, href, root);
  if ('refused' in link) return { kind: 'none', say: link.refused };
  const there = await lookAt(names.shell, link.target, root);
  if (!('refused' in there)) return { kind: 'open', open: there.open, path: link.target, folder: there.folder, elsewhere: false, ...landing(there.folder, link.fragment) };
  if (there.refused !== NOT_THERE) return { kind: 'none', say: there.refused };
  const leads = elsewhere(link.name, doc, root, names.here());
  if (leads.length === 0) return { kind: 'none', say: link.unless ?? there.refused };
  if (leads.length > 1) return { kind: 'choose', name: link.name, among: leads, root, ...landing(false, link.fragment) };
  return openLead(names, leads[0]!, root, link.fragment);
}

/**
 * What following a name written in `doc` comes to (a path in a code span or in plain words, never a link's address): what
 * the index says it leads to, and when that is nothing, one look for a file it has not heard of or leaves out (`dist/`),
 * beside the page and from the repository's top. Such a look is refused whatever a link there is refused. A name read from
 * the folder `cwd` (`fromOf`) is looked for there, and never out of the page's own repository: a page that says it was
 * written in some folder of the reader's is no reason to open what the index leaves out of it.
 */
export async function followNameFrom(names: Names, doc: string, written: string, cwd: string | null = null): Promise<Answer> {
  const name = readName(written);
  const none: Answer = { kind: 'none', say: `Nothing here is called ${name?.path ?? written} · nothing was opened.` };
  if (name === null) return none;
  const root = await names.rootSoon(doc);
  const fragment = name.line === undefined ? name.anchor : `L${name.line}${name.to === undefined ? '' : `-L${name.to}`}`;
  const from = await fromSoon(names, doc, cwd);
  const top = from.root ?? root;
  const leads = leadsTo(name.path, from, names.here());
  if (leads.length > 1) return { kind: 'choose', name: name.path, among: leads, root: top, ...landing(false, fragment) };
  if (leads.length === 1) return openLead(names, leads[0]!, topOver(names, leads[0]!, top), fragment);
  const address = name.path.split(/[\\/]/).map(encodeURIComponent).join('/');
  for (const at of [localLinkTarget(from.doc ?? doc, address, root), fromTheTop(doc, `/${address}`, root)]) {
    if (at === null || 'refused' in at) continue;
    const there = await lookAt(names.shell, at.target, root);
    if (!('refused' in there)) return { kind: 'open', open: there.open, path: at.target, folder: there.folder, elsewhere: false, ...landing(there.folder, fragment) };
  }
  return none;
}

/** The folder a lead may not lead out of: the page's repository, or, for one found in another of the reader's places, that place. */
export function topOver(names: Names, lead: Lead, root: string): string {
  const { fold } = names.here();
  return [root, ...names.places()].find((top) => isInsideImageRoot(fold(lead.path), fold(normalizePath(top)))) ?? dirname(lead.path);
}

/** What to open for `lead`, looked at on the disk: the index may be behind it, and a symlink may lead out of `root`. */
export async function openLead(names: Names, lead: Lead, root: string, fragment?: string): Promise<Answer> {
  const there = await lookAt(names.shell, lead.path, root);
  return 'refused' in there ? { kind: 'none', say: there.refused } : { kind: 'open', open: there.open, path: lead.path, folder: there.folder, elsewhere: true, ...landing(there.folder, fragment) };
}

const landing = (folder: boolean, fragment: string | undefined): { readonly fragment?: string } => (folder || !fragment ? {} : { fragment });
