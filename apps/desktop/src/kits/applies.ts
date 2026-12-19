// What each kit applies to, said once. A kit's row in the table carries a check on the focused tab and the words for what it
// does act on; this module owns the checks the rows share, the reason, the one line a kit draws when it cannot act, the notice
// its command gives, and the tip on its rail button. Nothing else words a refusal, so one tab gets the same account from
// the drawer, the palette and the rail.
import { aNoun, noReadingFor, VIEWER_KIND_WORDS } from '@marxy/core';
import type { FramePane } from '../frame/types.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { isAppPage } from '../document/page-address.ts';
import { isUntitled } from '../document/untitled.ts';
import type { KitDef } from './types.ts';

/** The focused tab as a kit's check sees it: facts only, so a check is a plain function of them. */
export interface Focus {
  /** The tab's path; null when no tab is open. */
  readonly path: string | null;
  /** A page of the app's own, not a file. */
  readonly page: boolean;
  /** A new document nothing has saved yet. */
  readonly unsaved: boolean;
  /** A file held from inside another (an archive's entry, a message's attachment). */
  readonly inside: boolean;
  /** The tab holds text the app can edit. */
  readonly text: boolean;
  /** The kind of viewer that shows it, when a viewer does. */
  readonly viewer: keyof typeof VIEWER_KIND_WORDS | null;
  /** The viewer gives a Links card of its own. */
  readonly links: boolean;
}

/** What a tab with nothing open looks like. */
export const NOTHING: Focus = { path: null, page: false, unsaved: false, inside: false, text: false, viewer: null, links: false };

export function focusOf(pane: FramePane | null): Focus {
  const path = pane?.path() ?? null;
  if (!pane || path === null) return NOTHING;
  const viewer = pane.content.viewer();
  const owned = viewer?.owns(pane.view.mode) ? viewer : null;
  return {
    path,
    page: isAppPage(path),
    unsaved: isUntitled(path),
    inside: isArchiveEntry(path),
    text: pane.content.store() !== null && owned?.kind !== 'card',
    viewer: owned?.kind ?? null,
    links: owned?.cards(pane.view.mode).links !== undefined,
  };
}

/** A kit's reach: the check, and what it does act on ("a file with headings"), which finishes the line. */
export interface Applies {
  readonly acts: string;
  /** The reason it cannot act on this tab, or null when it can. */
  check(focus: Focus): string | null;
}

/** The reason a tab is not a file at all, or null. */
export function notAFile(f: Focus): string | null {
  if (f.path === null) return 'Nothing is open';
  if (f.page) return 'This is a page of Marxy, not a file';
  return null;
}

const viewerReason = (f: Focus): string | null => {
  if (f.viewer === 'card') return noReadingFor('this file');
  if (f.viewer === 'image') return `This is ${aNoun(VIEWER_KIND_WORDS.image)}`;
  return null;
};

/** Anything open that is a file. */
export const forFiles = (acts: string): Applies => ({ acts, check: notAFile });
/** A kit with no condition: it acts wherever it is. */
export const anywhere = (acts: string): Applies => ({ acts, check: () => null });
/** A file the viewers can break into parts: not bytes, not a picture. */
export const forParts = (acts: string): Applies => ({ acts, check: (f) => notAFile(f) ?? viewerReason(f) });
/** A file that can hold links: a viewer with no Links card of its own and no text has none. */
export const forLinks = (acts: string): Applies => ({
  acts,
  check: (f) => notAFile(f) ?? viewerReason(f) ?? (!f.text && !f.links ? 'This kind of file is not read for links' : null),
});
/** Text the app can change. */
export const forText = (acts: string): Applies => ({
  acts,
  check(f) {
    const no = notAFile(f);
    if (no) return no;
    if (f.inside) return 'This file is inside another, and is only read here';
    if (!f.text) return `${f.viewer === 'card' ? 'Its bytes are shown as they are' : 'This file is not text'}, so nothing in it can change`;
    return null;
  },
});
/** A file with a place on disk, which is where its earlier copies are kept. */
export const forSaved = (acts: string): Applies => ({
  acts,
  check: (f) => notAFile(f) ?? (f.unsaved ? 'This file has not been saved yet' : null) ?? (f.inside ? 'This file is inside another, so no copies are kept of it' : null),
});

const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);

/** The one line a kit draws when it cannot act: the reason, then what it does act on. */
export const refusalLine = (kit: Pick<KitDef, 'name' | 'applies'>, reason: string): string => `${sentence(reason)} ${kit.name} acts on ${kit.applies.acts}.`;

/** The reason `kit` cannot act on `focus`, or null when it can. */
export const reasonOf = (kit: Pick<KitDef, 'applies'>, focus: Focus): string | null => kit.applies.check(focus);

/** The line, or null when the kit can act on this tab. */
export function lineFor(kit: Pick<KitDef, 'name' | 'applies'>, focus: Focus): string | null {
  const why = reasonOf(kit, focus);
  return why === null ? null : refusalLine(kit, why);
}
