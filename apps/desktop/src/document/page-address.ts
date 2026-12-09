// A page of the app's own is opened by an address, `marxy:<name>` (the hue test is `marxy:hue-test`). It is no file: the
// open path asks the shell nothing about it (no read, no detection, no watch, no Recent), and `createViewer` maps the
// name to the page's viewer (viewers/app-pages.ts, which holds the names). Light on purpose: the open path imports it.

const PREFIX = 'marxy:';

/** The hue test's address. */
export const HUE_TEST_PAGE = `${PREFIX}hue-test`;

/** Whether `path` names a page of the app's own. */
export const isAppPage = (path: string | null | undefined): boolean => typeof path === 'string' && path.startsWith(PREFIX);

/** The page's name: `hue-test` for `marxy:hue-test`. */
export const appPageName = (path: string): string => path.slice(PREFIX.length);

/** What each page is called in a tab, the window's title and the crumb; a page is made by viewers/app-pages.ts. */
const LABELS: Readonly<Record<string, string>> = { 'hue-test': 'The hue test' };

/** The page's name as a tab says it, or null where no page has this address. */
export const appPageLabel = (path: string): string | null => (isAppPage(path) ? (LABELS[appPageName(path)] ?? null) : null);
