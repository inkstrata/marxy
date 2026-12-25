// The pages of the app's own, picked by address (`marxy:<name>`, document/page-address.ts): each is a `PaneViewer`, so it
// has a tab, Back, a place beside and the pane's keys as any file has. A page has no bytes: nothing is read or saved,
// and what it shows is gone when its tab closes. The pages are the hue test, the tray, a file's reply, and Look's specimen and Fit.
// A page is given its column and the kit context (kits/context.ts), and nothing else: it reaches the app only through
// what that context offers, never through the app handle. The column page fills its pane (`FILLS`); the others sit in a column placed
// where the reader's Column setting puts a document's (`.marxy-placed`, frame.css).
import { appPageName, appPageSubject } from '../document/page-address.ts';
import { el } from '../frame/dom.ts';
import type { KitContext } from '../kits/context.ts';
import { nextViewerId } from './signal.ts';
import type { PaneViewer, ViewerSubject } from './types.ts';

/**
 * Draws each page into `column`, an empty element the viewer owns, given `kit` and what the page is about (the address
 * after its name); the names are page-address.ts's. A page that listens to something gives back what lets go of it.
 */
export type AppPage = (column: HTMLElement, kit: KitContext, subject: string | null, address: string) => Promise<void | (() => void) | AppPageHandle>;

/** A page that has a cursor of its own gives back more than what lets go: what Metadata is about (`PaneViewer.subject`). */
export interface AppPageHandle {
  destroy(): void;
  subject(): ViewerSubject | null;
  /** Go to folder (Mod+Shift+G): the page's path becomes a field to type into. */
  goTo?(): void;
  /** A key while the pane has the keyboard; true when the page took it. */
  key?(e: KeyboardEvent): boolean;
  /** The tab's address moved to another of the same page (Back, Forward): the page answers in place, keeping what it can. */
  retarget?(subject: string | null): void;
}

const PAGES: Readonly<Record<string, AppPage>> = {
  // The hue test is the page alone: it asks nothing of the app.
  'hue-test': async (column) => (await import('../frame/hue-test.ts')).mountHueTest(column),
  // The tray and a file's reply read the tray and the notes, and hand the reader on only through the kit context.
  tray: async (column, kit) => (await import('../tray/page.ts')).mountTray(column, kit),
  // The column page: This computer and the folders on a path, as columns (explorer/page.ts).
  files: async (column, kit, subject) => (await import('../explorer/page.ts')).mountColumns(column, kit, subject),
  // The glance: one file read beside the explorer, read-only (explorer/glance-page.ts).
  glance: async (column, kit, subject) => (await import('../explorer/glance-page.ts')).mountGlance(column, kit, subject),
  // What stands in the Side while a kit's panel has it and no document was beside: nothing is drawn (kits/context-side.ts).
  side: async () => undefined,
  // Look's own two, which the dials change as they change any page: every kind of text in the look, and an eye test (look/kit).
  specimen: async (column) => (await import('../look/kit/specimen.ts')).mountSpecimen(column),
  fit: async (column, kit, _subject, path) => (await import('../look/kit/fit.ts')).mountFit(column, kit, path),
  reply: async (column, kit, subject) => (subject ? (await import('../tray/page.ts')).mountReply(column, kit, subject) : undefined),
};

/** The pages that fill the pane instead of sitting in a centred column. */
const FILLS: ReadonlySet<string> = new Set(['files', 'glance', 'side', 'specimen', 'fit']);

export function createAppPageViewer(o: { readonly path: string; readonly kit: KitContext | undefined }): PaneViewer {
  let { path } = o;
  const { kit } = o;
  const made = PAGES[appPageName(path)];
  if (!made) throw new Error(`Marxy has no page called ${appPageName(path)}.`);
  if (!kit) throw new Error(`The page ${appPageName(path)} was opened with nothing to act in the app with.`);
  const id = nextViewerId();
  let page: HTMLElement | null = null;
  let letGo: (() => void) | null = null;
  let aboutNow: (() => ViewerSubject | null) | null = null;
  let goNow: (() => void) | null = null;
  let keyNow: ((e: KeyboardEvent) => boolean) | null = null;
  let retargetNow: ((subject: string | null) => void) | null = null;
  let destroyed = false;

  return {
    get path() {
      return path;
    },
    retarget(next) {
      if (!retargetNow || appPageName(next) !== appPageName(path)) return false;
      path = next;
      retargetNow(appPageSubject(next));
      return true;
    },
    kind: 'app',
    group: 'bytes',
    binary: true,
    owns: () => true,
    show(_mode, host) {
      host.setAttribute('data-marxy-viewer', 'app');
      // A page shown again (a mode switch, a return to the tab) is the one already made: its results stand.
      if (!page) {
        const fills = FILLS.has(appPageName(path));
        page = el('div', fills ? 'marxy-apppage-page marxy-apppage-fill' : 'marxy-apppage-page');
        page.setAttribute('data-marxy-app-page', appPageName(path));
        const column = el('div', fills ? 'marxy-apppage-column marxy-apppage-fill' : 'marxy-apppage-column marxy-apppage-wide marxy-placed');
        page.append(column);
        void made(column, kit, appPageSubject(path), path)
          .then((made) => {
            if (!made) return;
            const off = typeof made === 'function' ? made : () => made.destroy();
            // Closed before it was drawn: what it listens to is let go of at once.
            if (destroyed) off();
            else {
              letGo = off;
              if (typeof made !== 'function') {
                aboutNow = () => made.subject();
                if (made.key) keyNow = (e) => made.key!(e);
                if (made.goTo) goNow = () => made.goTo!();
                if (made.retarget) retargetNow = (subject) => made.retarget!(subject);
              }
            }
          })
          .catch((e: unknown) => column.replaceChildren(el('p', '', `This page could not be drawn · ${e instanceof Error ? e.message : String(e)}`)));
      }
      host.replaceChildren(page);
    },
    hide() {},
    subject: () => aboutNow?.() ?? null,
    goTo: () => {
      if (!goNow) return false;
      goNow();
      return true;
    },
    cards: () => ({}),
    passing: () => [],
    headSay: () => null,
    key: (e) => keyNow?.(e) ?? false,
    panelKey: () => `app:${id}`,
    destroy() {
      destroyed = true;
      letGo?.();
      letGo = null;
      aboutNow = null;
      goNow = null;
      keyNow = null;
      retargetNow = null;
      page?.remove();
      page = null;
    },
  };
}
