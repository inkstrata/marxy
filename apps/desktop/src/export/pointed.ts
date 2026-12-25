// The files here that a Markdown page points to, for a bundle that takes them along. The page's addresses are core's to
// find (`addressesIn`), and where each leads is asked of the one owner of that question for its sort: a link of `linkHere`,
// as a click is, a picture of what the page shows it by. What a click would refuse, or would ask the reader to choose among,
// is not in the list. Nor is a file outside the page's repository, or one Marxy does not list (a `.gitignore` names it): a bundle is
// sent to someone, and a page someone else wrote must not be able to name what goes into it.
import { addressesIn, addressesInPlain, isInsideImageRoot, normalizePath, resolveImageSrc, type Addresses } from '@marxy/core';
import { parseLarge } from '../document/open-parse.ts';
import type { DocumentStore } from '../document/store.ts';
import { followLinkFrom, linkHere, openLead, type Answer, type Names } from '../names/follow.ts';
import { leadsTo, type Lead } from '../names/leads-to.ts';
import { pathsForDocument } from '../render/images.ts';
import { runSliced } from '../scheduler/index.ts';

/** How long the parse of a page of so many characters may take: well over what it does on a busy machine. One made to be slow would take minutes. */
const parseMs = (characters: number): number => 5_000 + characters / 100;

const enc = new TextEncoder();

/**
 * What the page at `path` points to: from its store's own parse when it is open and has one, else its text parsed in a
 * worker, so that no page holds the window, and which ends once `gone` says that nobody waits for it. Null when that took
 * too long, or the file cannot be read.
 */
export async function addressesOf(path: string, store: DocumentStore | null, text: () => Promise<string>, { limitMs = parseMs, gone = (): boolean => false } = {}): Promise<Addresses | null> {
  const held = store?.transformParse();
  if (held) return addressesIn(held.doc);
  try {
    const read = await text();
    const plain = addressesInPlain(read);
    if (plain !== null) return plain;
    const end = performance.now() + limitMs(read.length);
    return addressesIn((await parseLarge(enc.encode(read), path, () => gone() || performance.now() > end)).ast);
  } catch {
    return null;
  }
}

/**
 * The files that `addresses`, those of the page at `doc`, lead to, each once: found by the index, then asked of the disk as a
 * click asks it, since what the index names may be gone, or lead out of the repository by a link there. What is there is
 * taken only when the index holds it too, whichever files are open. No folder, and none of `have`.
 */
export async function pointedFiles(names: Names, doc: string, addresses: Addresses, have: ReadonlySet<string>): Promise<readonly string[]> {
  const root = await names.rootSoon(doc);
  const here = names.listed();
  const listed: Names = { ...names, here: () => here };
  const top = here.fold(normalizePath(root));
  const inside = (lead: Lead): boolean => isInsideImageRoot(here.fold(lead.path), top);
  const { documentDir, imageRoot } = pathsForDocument(doc);
  function* answers(): Generator<{ readonly leads: readonly Lead[]; readonly ask: (lead: Lead) => Promise<Answer> }> {
    for (const href of addresses.links) {
      const found = linkHere(doc, href, root, here);
      if (!('refused' in found)) yield { leads: found.leads, ask: () => followLinkFrom(listed, doc, href) };
    }
    for (const src of addresses.pictures) {
      const picture = resolveImageSrc(src, { documentDir, imageRoot });
      const lead = picture.kind === 'local' ? here.at(here.fold(picture.path)) : undefined;
      yield { leads: lead ? [lead] : [], ask: (to) => openLead(names, to, root) };
    }
    // A path that is only written is no address: it is the file beside the page or none, never one that is like it. One that
    // climbs out of the repository names a file of another of the reader's places, which a link is refused.
    for (const path of addresses.written) yield { leads: leadsTo(path, { doc, root: null, places: [] }, here).filter(inside), ask: (to) => openLead(names, to, root) };
  }
  const asks = new Map<string, () => Promise<Answer>>();
  const each = answers();
  await runSliced((slice) => {
    while (!slice.expired()) {
      const next = each.next();
      if (next.done) return 'done';
      const { leads, ask } = next.value;
      const lead = leads.length === 1 ? leads[0]! : undefined;
      if (lead && !lead.folder && !have.has(lead.path) && !asks.has(lead.path)) asks.set(lead.path, () => ask(lead));
    }
    return 'more';
  });
  const files = new Set<string>();
  for (const ask of asks.values()) {
    const at = await ask();
    const file = at.kind === 'open' && !at.folder ? here.at(here.fold(at.path)) : undefined;
    if (file && !have.has(file.path)) files.add(file.path);
  }
  return [...files];
}
