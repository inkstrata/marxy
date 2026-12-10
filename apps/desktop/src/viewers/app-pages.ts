// The pages of the app's own, picked by address (`marxy:<name>`, document/page-address.ts): each is a `PaneViewer`, so it
// has a tab, Back, a place beside and the pane's keys as any file has. A page has no bytes: nothing is read or saved,
// and what it shows is gone when its tab closes. The one page so far is the hue test.
// A page is given its column and the kit context (kits/context.ts), and nothing else: it reaches the app only through
// what that context offers, never through the app handle.
import { appPageName } from '../document/page-address.ts';
import { el } from '../frame/dom.ts';
import type { KitContext } from '../kits/context.ts';
import { nextViewerId } from './signal.ts';
import type { PaneViewer } from './types.ts';

/** Draws each page into `column`, an empty element the viewer owns, given `kit`; the names are page-address.ts's. */
export type AppPage = (column: HTMLElement, kit: KitContext) => Promise<void>;

const PAGES: Readonly<Record<string, AppPage>> = {
  // The hue test is the page alone: it asks nothing of the app.
  'hue-test': async (column) => (await import('../frame/hue-test.ts')).mountHueTest(column),
};

export function createAppPageViewer(o: { readonly path: string; readonly kit: KitContext | undefined }): PaneViewer {
  const { path, kit } = o;
  const made = PAGES[appPageName(path)];
  if (!made) throw new Error(`Marxy has no page called ${appPageName(path)}.`);
  if (!kit) throw new Error(`The page ${appPageName(path)} was opened with nothing to act in the app with.`);
  const id = nextViewerId();
  let page: HTMLElement | null = null;

  return {
    path,
    kind: 'app',
    group: 'bytes',
    binary: true,
    owns: () => true,
    show(_mode, host) {
      host.setAttribute('data-marxy-viewer', 'app');
      // A page shown again (a mode switch, a return to the tab) is the one already made: its results stand.
      if (!page) {
        page = el('div', 'marxy-apppage-page');
        page.setAttribute('data-marxy-app-page', appPageName(path));
        const column = el('div', 'marxy-apppage-column marxy-apppage-wide');
        page.append(column);
        void made(column, kit).catch((e: unknown) => column.replaceChildren(el('p', '', `This page could not be drawn · ${e instanceof Error ? e.message : String(e)}`)));
      }
      host.replaceChildren(page);
    },
    hide() {},
    cards: () => ({}),
    passing: () => [],
    headSay: () => null,
    key: () => false,
    panelKey: () => `app:${id}`,
    destroy() {
      page?.remove();
      page = null;
    },
  };
}
