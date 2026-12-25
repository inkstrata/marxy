// What each kit applies to, said once. A kit's row in the table carries a check on the focused tab and the words for what it
// does act on; this module owns the checks the rows share, the reason, the one line a kit draws when it cannot act, the notice
// its command gives, and the tip on its rail button. Nothing else words a refusal, so one tab gets the same account from
// the drawer, the palette and the rail.
import { aNoun, noReadingFor, VIEWER_KIND_WORDS } from '@marxy/core';
import type { FramePane } from '../frame/types.ts';
import { isArchiveEntry } from '../document/entries.ts';
import { isAppPage } from '../document/page-address.ts';
import type { KitDef } from './types.ts';

/** The focused tab as a kit's check sees it: facts only, so a check is a plain function of them. */
export interface Focus {
  /** The tab's path; null when no tab is open. */
  readonly path: string | null;
  /** A page of the app's own, not a file. */
  readonly page: boolean;
  /** A file held from inside another (an archive's entry, a message's attachment). */
  readonly inside: boolean;
  /** The tab holds text the app can edit. */
  readonly text: boolean;
  /** The kind of viewer that shows it, when a viewer does. */
  readonly viewer: keyof typeof VIEWER_KIND_WORDS | null;
  /** The viewer gives a Links card of its own. */
  readonly links: boolean;
  /** A page with a cursor of its own (the explorer's) has a file under it, which a kit about one file can describe. */
  readonly about: boolean;
  /** Files are ticked in Places, pieces are in the tray, or notes are written: what Export can work on without this tab. */
  readonly held: boolean;
  /** Changes an earlier start did not save wait for an answer: Versions lists them with any tab or none. */
  readonly left: boolean;
}

/** What a tab with nothing open looks like. */
export const NOTHING: Focus = { path: null, page: false, inside: false, text: false, viewer: null, links: false, about: false, held: false, left: false };

/** Whether the page shown has a cursor of its own with something under it; a page that throws asking has nothing. */
function hasSubject(viewer: ReturnType<FramePane['content']['viewer']> | null): boolean {
  try {
    return (viewer?.subject?.() ?? null) !== null;
  } catch {
    return false;
  }
}

export function focusOf(pane: FramePane | null, held = false, left = false): Focus {
  const path = pane?.path() ?? null;
  if (!pane || path === null) return { ...NOTHING, held, left };
  const viewer = pane.content.viewer();
  const owned = viewer?.owns(pane.view.mode) ? viewer : null;
  return {
    path,
    page: isAppPage(path),
    inside: isArchiveEntry(path),
    text: pane.content.store() !== null && owned?.kind !== 'card',
    viewer: owned?.kind ?? null,
    links: owned?.cards(pane.view.mode).links !== undefined,
    about: hasSubject(owned),
    held,
    left,
  };
}

/** A kit's reach: the check, and what it does act on ("a file with headings"), which finishes the line. */
export interface Applies {
  readonly acts: string;
  /** Why it cannot act on this tab, or null when it can. */
  check(focus: Focus): Refusal | null;
}

/** A reason, and the one thing the reader can do about it where there is one (rule 7: end on the action). */
export type Refusal = string | { readonly why: string; readonly then: string };
const whyOf = (r: Refusal): string => (typeof r === 'string' ? r : r.why);

/** Said once for Links, where the panel finds no links in a file the check let through. */
export const NOT_READ_FOR_LINKS = 'This kind of file is not read for links';
/** Said by Export for a glance: the copy shown is only the start of the file, so the file is to be opened first. */
export const GLANCE_CUT: Refusal = { why: 'This is a glance at the start of a file, read-only', then: 'Open the file (Enter) to export it' };

/** The reason a tab is not a file at all, or null. */
export function notAFile(f: Focus): Refusal | null {
  if (f.path === null) return 'Nothing is open';
  if (f.page) return 'This is a page of Marxy, not a file';
  return null;
}

/** What a file shown as bytes has no reading for, and what to do about it. */
const BYTES: Refusal = { why: noReadingFor('this kind of file'), then: 'Read as reads it another way' };

/** The viewer's own kind, said as the kinds table says it ("This is an image"). */
const kindIs = (f: Focus): string => (f.viewer === null ? 'This file is not text' : `This is ${aNoun(VIEWER_KIND_WORDS[f.viewer])}`);

/** Anything open that is a file. */
export const forFiles = (acts: string): Applies => ({ acts, check: notAFile });
/** Versions: a file, or what an earlier start did not save. */
export const forVersions = (acts: string): Applies => ({ acts, check: (f) => (f.left ? null : notAFile(f)) });
/** A file, or the file under a page's own cursor: Metadata follows the explorer's cursor, not the page's address. */
export const forFileOrSubject = (acts: string): Applies => ({ acts, check: (f) => (f.about ? null : notAFile(f)) });
/** A kit with no condition: it acts wherever it is. */
export const anywhere = (acts: string): Applies => ({ acts, check: () => null });
/** A file the viewers can break into parts: every one but bytes. */
export const forParts = (acts: string): Applies => ({ acts, check: (f) => notAFile(f) ?? (f.viewer === 'card' ? BYTES : null) });
/** A file that can hold links: a viewer with no Links card of its own and no text has none. */
export const forLinks = (acts: string): Applies => ({
  acts,
  check: (f) => notAFile(f) ?? (f.viewer === 'card' ? BYTES : f.viewer === 'image' ? kindIs(f) : !f.text && !f.links ? NOT_READ_FOR_LINKS : null),
});
/** Text the app can change. */
export const forText = (acts: string): Applies => ({
  acts,
  check(f) {
    const no = notAFile(f);
    if (no) return no;
    if (f.inside) return 'This file is inside another, and is only read here';
    if (f.viewer === 'card') return BYTES;
    return f.text ? null : kindIs(f);
  },
});
/** Export: a file, or what is ticked in Places, in the tray or noted. */
export const forExport = (acts: string): Applies => ({ acts, check: (f) => (f.held ? null : notAFile(f)) });

const sentence = (s: string): string => (/[.!?]$/.test(s) ? s : `${s}.`);

/** The one line a kit draws when it cannot act: the reason, then what it does act on. */
export const refusalLine = (kit: Pick<KitDef, 'name' | 'applies'>, refusal: Refusal): string => {
  const acts = `${sentence(whyOf(refusal))} ${kit.name} acts on ${kit.applies.acts}.`;
  return typeof refusal === 'string' ? acts : `${acts} ${refusal.then}.`;
};

/** The reason `kit` cannot act on `focus`, or null when it can. */
export const reasonOf = (kit: Pick<KitDef, 'applies'>, focus: Focus): string | null => {
  const r = kit.applies.check(focus);
  return r === null ? null : whyOf(r);
};

/** The line, or null when the kit can act on this tab. */
export function lineFor(kit: Pick<KitDef, 'name' | 'applies'>, focus: Focus): string | null {
  const r = kit.applies.check(focus);
  return r === null ? null : refusalLine(kit, r);
}
