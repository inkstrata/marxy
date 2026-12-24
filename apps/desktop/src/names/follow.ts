// Following a name: what to open for a link a page's author wrote, and for a path written in its text. A link is a relative
// address with one meaning, so it is refused first by its spelling (link-target.ts), then looked for where it points on the
// disk (there.ts), and only when nothing is there is it asked what else the name leads to (leads-to.ts), inside the same
// repository. A written path has no one meaning: it is asked of leads-to.ts alone. Every caller gets one answer: open this,
// choose among these, or the words that say why neither.
import { dirname, isInsideImageRoot, normalizePath } from '@marxy/core';
import { leadsTo, readName, type FilesHere, type From, type Lead, type WrittenName } from './leads-to.ts';
import { localLinkTarget } from './link-target.ts';
import { lookAt, NOT_THERE, type LookShell } from './there.ts';

/** Where the names in a window's pages are looked for (`AppHandle.names`). */
export interface Names {
  readonly shell: LookShell;
  /** The files here: the index's, and every file open in a pane. */
  here(): FilesHere;
  /** The top of `doc`'s repository, or its folder: as known now, and once it has been asked. */
  root(doc: string): string;
  rootSoon(doc: string): Promise<string>;
  places(): readonly string[];
}

/** Where in the file to land: a line it cites, or the fragment of its address. */
export interface Landing {
  readonly line?: number;
  readonly to?: number;
  readonly fragment?: string;
}

export type Answer =
  | { readonly kind: 'open'; readonly open: string; readonly folder: boolean; readonly at: Landing }
  | { readonly kind: 'choose'; readonly name: string; readonly among: readonly Lead[]; readonly root: string | null; readonly at: Landing }
  | { readonly kind: 'none'; readonly say: string };

/** A link's address with the line it cites taken off (`src/a.ts:12`): `:12` is no scheme, drive or stream once it is a line. */
const LINK_LINE = /^([^#]*[./\\][^#:]*):(\d+)(?::\d+)?(?:-(\d+))?$/;

export type LinkRead =
  | { readonly target: string; readonly name: string; readonly at: Landing }
  | { readonly refused: string };

/** Where a link in `doc` points, by its spelling alone, with its path as a name to look for elsewhere. */
export function readLink(doc: string, href: string, root: string): LinkRead {
  const cited = LINK_LINE.exec(href);
  const line = cited ? Number(cited[2]) : 0;
  const bare = line > 0 ? cited![1]! : href;
  const local = localLinkTarget(doc, bare, root);
  if ('refused' in local) return local;
  // Decodes: `localLinkTarget` refuses an address that does not.
  const name = decodeURIComponent(bare.split(/[?#]/, 1)[0]!);
  const at: Landing = line > 0 ? { line, ...(Number(cited![3]) > line ? { to: Number(cited![3]) } : {}) } : local.fragment ? { fragment: local.fragment } : {};
  return { target: local.target, name, at };
}

/** What else a link's name leads to, inside the repository it may not leave. */
export function linkLeads(name: string, doc: string, root: string, here: FilesHere): readonly Lead[] {
  const top = here.fold(normalizePath(root));
  return leadsTo(name, { doc, root, places: [] }, here).filter((l) => isInsideImageRoot(here.fold(l.path), top));
}

const NO_LEAD = (name: string): string => `Nothing here is called ${name.length > 80 ? `${name.slice(0, 79)}…` : name} · nothing was opened.`;

/** What to open for `lead`, looked at once more on the disk: the index may be behind it. */
export async function openLead(names: Names, lead: Lead, root: string | null, at: Landing): Promise<Answer> {
  const there = await lookAt(names.shell, lead.path, root ?? (lead.folder ? lead.path : dirname(lead.path)));
  return 'refused' in there ? { kind: 'none', say: there.refused } : { kind: 'open', open: there.open, folder: there.folder, at: there.folder ? {} : at };
}

/** What following the link `href` in `doc` comes to. */
export async function followLinkFrom(names: Names, doc: string, href: string): Promise<Answer> {
  const root = await names.rootSoon(doc);
  const link = readLink(doc, href, root);
  if ('refused' in link) return { kind: 'none', say: link.refused };
  const there = await lookAt(names.shell, link.target, root);
  if (!('refused' in there)) return { kind: 'open', open: there.open, folder: there.folder, at: there.folder ? {} : link.at };
  if (there.refused !== NOT_THERE) return { kind: 'none', say: there.refused };
  const leads = linkLeads(link.name, doc, root, names.here());
  if (leads.length === 0) return { kind: 'none', say: there.refused };
  return leads.length === 1 ? openLead(names, leads[0]!, root, link.at) : { kind: 'choose', name: link.name, among: leads, root, at: link.at };
}

/** A written name and what it leads to from `doc`; null when the text is no name. */
export function nameLeads(names: Names, doc: string | null, written: string): { readonly name: WrittenName; readonly leads: readonly Lead[] } | null {
  const name = readName(written);
  if (name === null) return null;
  const from: From = { doc, root: doc === null ? null : names.root(doc), places: names.places() };
  return { name, leads: leadsTo(name.path, from, names.here()) };
}

/** What following the path `written` in the text of `doc` comes to. */
export async function followNameFrom(names: Names, doc: string | null, written: string): Promise<Answer> {
  if (doc !== null) await names.rootSoon(doc);
  const found = nameLeads(names, doc, written);
  if (found === null || found.leads.length === 0) return { kind: 'none', say: NO_LEAD(written) };
  const { name, leads } = found;
  const at: Landing = { ...(name.line === undefined ? {} : { line: name.line }), ...(name.to === undefined ? {} : { to: name.to }), ...(name.anchor === undefined ? {} : { fragment: name.anchor }) };
  if (leads.length === 1) return openLead(names, leads[0]!, null, at);
  return { kind: 'choose', name: name.path, among: leads, root: doc === null ? null : names.root(doc), at };
}
