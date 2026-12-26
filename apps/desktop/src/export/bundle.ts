// What a bundle would hold and what would not work in it, found before it is built: the pages are read, where their links
// lead is asked (pointed.ts), the files that may hold secrets are kept out until the reader lets each in, and what is left
// is laid out (bundle-links.ts). The Export panel lists it above Build, and Build packs what the list says.
import { basename, fileTypeFor, isMarkdownPath } from '@marxy/core';
import type { Names } from '../names/follow.ts';
import { layOut, type Layout, type LinkedPage } from './bundle-links.ts';
import { pointedFiles, type Lands, type PageRead } from './pointed.ts';

export interface Survey {
  /** The files the reader ticked, and those that the pages among them point to. */
  readonly ticked: readonly string[];
  readonly pointed: readonly string[];
  /** Every page that may go in, with its links. */
  readonly pages: readonly LinkedPage[];
  readonly lands: ReadonlyMap<string, Lands>;
  /** The names of the pages whose links could not be read. */
  readonly unread: readonly string[];
}

export interface SurveyAsk {
  readonly ticked: readonly string[];
  /** The files they point to go in as well, so the links of those pages count too. */
  readonly pointed: boolean;
  readonly names: Names;
  read(path: string, gone: () => boolean): Promise<PageRead | null>;
  /** Nobody waits for it any more. */
  gone(): boolean;
}

/** Looks at the ticked pages and, when they go in too, at those they point to. Null once nobody waits for it. */
export async function surveyBundle({ ticked, pointed, names, read, gone }: SurveyAsk): Promise<Survey | null> {
  const have = new Set(ticked);
  const led: string[] = [];
  const pages: LinkedPage[] = [];
  const reads = new Map<string, PageRead>();
  const unread: string[] = [];
  const look = async (path: string, take: boolean): Promise<void> => {
    if (gone() || !isMarkdownPath(path)) return;
    const page = await read(path, gone);
    // A page whose links cannot be looked for is said, and the others still are.
    const found = page && (await pointedFiles(names, path, page.addresses, have, gone).catch(() => null));
    if (page === null || found === null) {
      unread.push(basename(path));
      return;
    }
    reads.set(path, page);
    pages.push({ path, links: found.links });
    if (!take) return;
    for (const file of found.files) {
      have.add(file);
      led.push(file);
    }
  };
  for (const path of ticked) await look(path, true);
  if (pointed) for (const path of led.slice()) await look(path, false);
  const lands = new Map<string, Lands>();
  for (const { links } of pages) {
    for (const { file, fragment } of links) {
      if (gone()) return null;
      if (file === null || fragment === undefined || lands.has(file)) continue;
      const known = await reads.get(file)?.lands();
      if (known) lands.set(file, known);
    }
  }
  return gone() ? null : { ticked, pointed: led, pages, lands, unread };
}

/** The app's one answer to whether a file may hold secrets: the names and shapes it keeps out of search, previews and drafts. */
export const mayHoldSecrets = (path: string): boolean => fileTypeFor(path).secret === true;

export interface Packed {
  readonly ticked: readonly string[];
  readonly pointed: readonly string[];
  /** Files that would go in and may hold secrets, let in or not, and those of them that are kept out. */
  readonly secrets: readonly string[];
  readonly held: readonly string[];
  readonly layout: Layout;
}

/**
 * What goes in. A file that may hold secrets goes in when the reader said so for it: by ticking it in Places, until they
 * untick it here, or, for one that a page points to, by ticking it here (`said`).
 */
export function packed(survey: Survey, o: { readonly pointed: boolean; readonly manifest: boolean }, said: ReadonlyMap<string, boolean>): Packed {
  const own = new Set(survey.ticked);
  const all = o.pointed ? [...survey.ticked, ...survey.pointed] : survey.ticked;
  const secrets = all.filter(mayHoldSecrets);
  const held = new Set(secrets.filter((path) => !(said.get(path) ?? own.has(path))));
  const goes = (path: string): boolean => !held.has(path);
  const ticked = survey.ticked.filter(goes);
  const pointed = o.pointed ? survey.pointed.filter(goes) : [];
  return {
    ticked,
    pointed,
    secrets,
    held: [...held],
    layout: layOut({ ticked, pointed, pages: survey.pages, held, manifest: o.manifest, lands: survey.lands }),
  };
}
