// A page of the app's own is opened by an address, `marxy:<name>` (the hue test is `marxy:hue-test`), or `marxy:<name>:<what>`
// for a page about one thing (a file's reply is `marxy:reply:<path>`). It is no file: the
// open path asks the shell nothing about it (no read, no detection, no watch, no Recent), and `createViewer` maps the
// name to the page's viewer (viewers/app-pages.ts, which holds the names). Light on purpose: the open path imports it.

const PREFIX = 'marxy:';

/** The hue test's address. */
export const HUE_TEST_PAGE = `${PREFIX}hue-test`;

/** Whether `path` names a page of the app's own. */
export const isAppPage = (path: string | null | undefined): boolean => typeof path === 'string' && path.startsWith(PREFIX);

/** The tray's address. */
export const TRAY_PAGE = `${PREFIX}tray`;

/** Marks the name in a column page's address that the cursor starts on; no folder's last name ends so in practice. */
const PICK = '#pick=';

/**
 * The column page's address: This computer when `folder` is null, else the columns down to that folder; `pick`, the name
 * of an entry in that folder, takes the cursor once it has listed.
 */
export const filesPageOf = (folder: string | null, pick?: string): string =>
  folder ? `${PREFIX}files:${folder}${pick ? `${PICK}${encodeURIComponent(pick)}` : ''}` : `${PREFIX}files`;

/** A column page's subject as its folder and the name the cursor starts on (null when none is named). */
export function filesSubjectOf(subject: string | null): { readonly folder: string | null; readonly pick: string | null } {
  if (subject === null) return { folder: null, pick: null };
  const at = subject.lastIndexOf(PICK);
  if (at <= 0 || subject.includes('/', at) || subject.includes('\\', at)) return { folder: subject, pick: null };
  try {
    return { folder: subject.slice(0, at), pick: decodeURIComponent(subject.slice(at + PICK.length)) };
  } catch {
    return { folder: subject, pick: null };
  }
}

/** The glance of `path`: a read-only look at one file in the Side, drawn by the explorer (`explorer/glance-page.ts`). */
export const glancePageOf = (path: string): string => `${PREFIX}glance:${path}`;

/** The page that stands in the Side while a kit's panel has it and no document was beside: it draws nothing (kits/side.ts). */
export const SIDE_STAND_IN = `${PREFIX}side`;

/** The address of the reply page of `path`'s notes. */
export const replyPageOf = (path: string): string => `${PREFIX}reply:${path}`;

/** The page's name: `hue-test` for `marxy:hue-test`, `reply` for `marxy:reply:/a.md`. */
export const appPageName = (path: string): string => path.slice(PREFIX.length).split(':', 1)[0]!;

/** What the page is about, after its name: the file of a reply; null for a page that is about nothing. */
export const appPageSubject = (path: string): string | null => {
  const rest = path.slice(PREFIX.length);
  const at = rest.indexOf(':');
  return at < 0 ? null : rest.slice(at + 1);
};

/** What each page is called in a tab, the window's title and the crumb; a page is made by viewers/app-pages.ts. */
const LABELS: Readonly<Record<string, string>> = { 'hue-test': 'The hue test', tray: 'Tray', side: 'The Side' };

/** The page's name as a tab says it, or null where no page has this address. */
export function appPageLabel(path: string): string | null {
  if (!isAppPage(path)) return null;
  const name = appPageName(path);
  if (name === 'files') {
    const { folder } = filesSubjectOf(appPageSubject(path));
    if (!folder) return 'This computer';
    const bare = folder.replace(/[\\/]+$/, '');
    return bare.slice(Math.max(bare.lastIndexOf('/'), bare.lastIndexOf('\\')) + 1) || folder;
  }
  if (name === 'glance') {
    const file = appPageSubject(path);
    return file ? file.slice(Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1) || file : null;
  }
  if (name === 'reply') {
    const file = appPageSubject(path);
    return file ? `Reply to ${file.slice(Math.max(file.lastIndexOf('/'), file.lastIndexOf('\\')) + 1)}` : null;
  }
  return LABELS[name] ?? null;
}
