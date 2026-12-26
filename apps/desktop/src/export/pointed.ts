// The files here that a Markdown page points to, for a bundle that takes them along. The page's addresses are core's to
// find (`addressesIn`), and where each leads is asked of the one owner of that question for its sort: a link of `linkHere`,
// as a click is, a picture of what the page shows it by. What a click would refuse, or would ask the reader to choose among,
// is not in the list. Nor is a file outside the page's repository, or one Marxy does not list (a `.gitignore` names it): a bundle is
// sent to someone, and a page someone else wrote must not be able to name what goes into it. Each link that leads to none of
// them is told with why, for the list of what will not work once the bundle is unpacked (bundle-links.ts).
import { addressesIn, addressesInPlain, anchorsIn, fragmentIdCandidates, headingForFragment, headingStartsById, isInsideImageRoot, lineFragment, normalizePath, resolveImageSrc, type Addresses, type Document } from '@marxy/core';
import { parseLarge } from '../document/open-parse.ts';
import type { DocumentStore } from '../document/store.ts';
import { citedLine, followLinkFrom, linkHere, openLead, type Answer, type Names } from '../names/follow.ts';
import { leadsTo, type Lead } from '../names/leads-to.ts';
import { hasScheme } from '../names/link-target.ts';
import { unread } from '../names/looked.ts';
import { LEADS_OUT } from '../names/there.ts';
import { pathsForDocument } from '../render/images.ts';
import { runSliced } from '../scheduler/index.ts';

/** How long the parse of a page of so many characters may take: well over what it does on a busy machine. One made to be slow would take minutes. */
const parseMs = (characters: number): number => 5_000 + characters / 100;

const enc = new TextEncoder();

/** Whether a link's fragment lands in a page: on a line, a heading, or a place the page's own HTML names. */
export type Lands = (fragment: string) => boolean;

export interface PageRead {
  readonly addresses: Addresses;
  /** Null when the page could not be parsed in time. */
  lands(): Promise<Lands | null>;
}

function landsIn(doc: Document): Lands {
  const starts = headingStartsById(doc);
  const anchors = anchorsIn(doc);
  return (fragment) => headingForFragment(starts, fragment) !== undefined || fragmentIdCandidates(fragment).some((id) => anchors.has(id));
}

/**
 * What the page at `path` points to, and where links into it land: from its store's own parse when it is open and has one,
 * else its text parsed in a worker, so that no page holds the window, and which ends once `gone` says that nobody waits for
 * it. Null when that took too long, or the file cannot be read.
 */
export async function readPage(path: string, store: DocumentStore | null, text: () => Promise<string>, { limitMs = parseMs, gone = (): boolean => false } = {}): Promise<PageRead | null> {
  const read = (doc: Document): PageRead => {
    const lands = landsIn(doc);
    return { addresses: addressesIn(doc), lands: async () => lands };
  };
  const held = store?.transformParse();
  if (held) return read(held.doc);
  try {
    const page = await text();
    const parse = async (): Promise<Document> => {
      const end = performance.now() + limitMs(page.length);
      return (await parseLarge(enc.encode(page), path, () => gone() || performance.now() > end)).ast;
    };
    const plain = addressesInPlain(page);
    if (plain !== null) return { addresses: plain, lands: () => parse().then(landsIn, () => null) };
    return read(await parse());
  } catch {
    return null;
  }
}

/** Why a link leads to no file that a bundle could hold: nothing is there, Marxy does not list what is, it leads out of the repository, several files could be meant, or it is a folder. */
export type NoFile = 'missing' | 'unlisted' | 'outside' | 'several' | 'folder';

/** A link or a picture of a page: what is on the web or in no file is not one. */
export interface Led {
  /** The address as the page has it. */
  readonly written: string;
  /** Its path, decoded, without its question, its fragment and the line it cites; '' for a place in the page itself. */
  readonly path: string;
  /** The file here that a click on it opens, as Marxy lists it. */
  readonly file: string | null;
  readonly why?: NoFile;
  /** The place it names in that file, when it is not a line. */
  readonly fragment?: string;
}

/** How many of a page's links that lead to nothing listed here are looked for on the disk, and how many at once. */
const LOOKS = 1000;
const AT_ONCE = 8;

const decoded = (path: string): string => {
  try {
    return decodeURIComponent(path);
  } catch {
    return path;
  }
};

/** `written` as an address taken apart, or null for one that names no file of this computer. */
function partsOf(written: string): Pick<Led, 'written' | 'path' | 'fragment'> | null {
  if (hasScheme(written) || /^\s*(?:\/\/|\\\\)/.test(written)) return null;
  const bare = citedLine(written)?.bare ?? written;
  const hash = bare.indexOf('#');
  const fragment = hash === -1 ? '' : bare.slice(hash + 1);
  // `#`, `#top` and a text fragment are every page's.
  const place = fragment !== '' && fragment.toLowerCase() !== 'top' && !fragment.startsWith(':~:') && lineFragment(fragment) === undefined;
  return { written, path: decoded((hash === -1 ? bare : bare.slice(0, hash)).split('?', 1)[0]!), ...(place ? { fragment } : {}) };
}

/**
 * The files that `addresses`, those of the page at `doc`, lead to, each once: found by the index, then asked of the disk as a
 * click asks it, since what the index names may be gone, or lead out of the repository by a link there. What is there is
 * taken only when the index holds it too, whichever files are open. No folder, and none of `have`. With them, where each of
 * its links and pictures leads. Nothing is read: a file kept online stays there until the bundle is built.
 */
export async function pointedFiles(names: Names, doc: string, addresses: Addresses, have: ReadonlySet<string>, gone: () => boolean = () => false): Promise<{ readonly files: readonly string[]; readonly links: readonly Led[] }> {
  const root = await names.rootSoon(doc);
  const here = names.listed();
  const listed: Names = { ...unread(names, root), here: () => here };
  const top = here.fold(normalizePath(root));
  const inside = (lead: Lead): boolean => isInsideImageRoot(here.fold(lead.path), top);
  /** The file the index has for one that opened: a Mac opens a name in any capitals and either way of writing its accents, and only the disk knows which it has. */
  const listedAt = async (path: string): Promise<Lead | undefined> => {
    const lead = here.at(here.fold(path));
    if (lead) return lead;
    const real = normalizePath(await listed.shell.realPath(path).catch(() => path));
    const loose = (p: string): string => p.normalize('NFC').toLowerCase();
    return loose(real) === loose(path) ? here.at(here.fold(real)) : undefined;
  };
  const { documentDir, imageRoot } = pathsForDocument(doc);
  const links: Led[] = [];
  const asks = new Map<string, { readonly ask: () => Promise<Answer>; readonly of: ReturnType<typeof partsOf>[] }>();
  let looks = 0;
  /** One address: known without the disk (`leads` is one of `have`), or to be asked with the others that lead there. */
  const take = (parts: ReturnType<typeof partsOf>, leads: readonly Lead[], ask: () => Promise<Answer>): void => {
    const lead = leads.length === 1 ? leads[0]! : undefined;
    if (lead && have.has(lead.path)) {
      if (parts) links.push({ ...parts, file: lead.path });
      return;
    }
    if (!lead && !parts) return;
    const key = lead ? lead.path : `?${parts!.path}`;
    const same = asks.get(key);
    if (same) same.of.push(parts);
    else if (lead || looks++ < LOOKS) asks.set(key, { ask, of: [parts] });
    else links.push({ ...parts!, file: null, why: leads.length > 1 ? 'several' : 'unlisted' });
  };
  function* each(): Generator<() => void> {
    for (const href of addresses.links) {
      const parts = partsOf(href);
      if (parts?.path === '') {
        links.push({ ...parts, file: doc });
        continue;
      }
      const found = linkHere(doc, href, root, here);
      if (!('refused' in found) || (parts && found.unlessThere)) yield () => take(parts, 'refused' in found ? [] : found.leads, () => followLinkFrom(listed, doc, href));
      else if (parts) links.push({ ...parts, file: null, why: 'outside' });
    }
    for (const src of addresses.pictures) {
      const picture = resolveImageSrc(src, { documentDir, imageRoot });
      const parts = partsOf(src);
      if (picture.kind === 'local') {
        const at = here.at(here.fold(picture.path));
        yield () => take(parts, at ? [at] : [], () => openLead(listed, at ?? { path: picture.path, folder: false }, root));
      } else if (picture.kind === 'outside' && parts) links.push({ ...parts, file: null, why: 'outside' });
    }
    // A path that is only written is no address: it is the file beside the page or none, never one that is like it. One that
    // climbs out of the repository names a file of another of the reader's places, which a link is refused.
    for (const path of addresses.written) {
      const leads = leadsTo(path, { doc, root: null, places: [] }, here).filter(inside);
      yield () => take(null, leads, () => openLead(listed, leads[0]!, root));
    }
  }
  const steps = each();
  await runSliced((slice) => {
    while (!slice.expired() && !gone()) {
      const next = steps.next();
      if (next.done) return 'done';
      next.value();
    }
    return gone() ? 'done' : 'more';
  });
  const files = new Set<string>();
  const wanted = [...asks.values()];
  for (let i = 0; i < wanted.length && !gone(); i += AT_ONCE) {
    const some = wanted.slice(i, i + AT_ONCE);
    const answers = await Promise.all(some.map(async ({ ask }) => {
      const at = await ask();
      return { at, lead: at.kind === 'open' && !at.folder ? await listedAt(at.path) : undefined };
    }));
    answers.forEach(({ at, lead }, n) => {
      if (lead && !have.has(lead.path)) files.add(lead.path);
      const why: NoFile = at.kind === 'choose' ? 'several' : at.kind === 'open' ? (at.folder ? 'folder' : 'unlisted') : at.say === LEADS_OUT ? 'outside' : 'missing';
      for (const parts of some[n]!.of) if (parts) links.push(lead ? { ...parts, file: lead.path } : { ...parts, file: null, why });
    });
  }
  return { files: [...files], links };
}
