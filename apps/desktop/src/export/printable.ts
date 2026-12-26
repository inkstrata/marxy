// Which pages can be printed. A document can, in Read and in Source; a page a viewer draws, where all of it is on the page
// and none of it is in a frame of its own. Where it cannot, *Print…* says why, and what can be printed instead.
import type { FramePane } from '../frame/types.ts';
import { isGlanceStore } from '../document/open-glance.ts';
import { isAppPage } from '../document/page-address.ts';
import type { PaneViewer } from '../viewers/types.ts';
import { PAPER_MAX_ROWS } from '../view/paper-rows.ts';

const BYTES = 'This file’s Source is its bytes, which are not printed';
/** Whatever the card is of: a file with no reading, one that could not be opened, a private key, whose card shows none of it. */
const CARD = 'This page is a card about the file, which is not printed';
const AS_CSV = `as CSV, which prints up to ${PAPER_MAX_ROWS.toLocaleString('en-GB')} rows`;
const FRAMED = 'is in a sealed frame, which cannot be printed · its Source can be';

/** Why a viewer's page is not printed, by its kind; null where it is. */
const WHY_NOT: Readonly<Record<PaneViewer['kind'], string | null>> = {
  office: null,
  book: null,
  mail: null,
  image: null,
  page: `An HTML file’s page ${FRAMED}`,
  pdf: 'Marxy draws only a PDF’s pages near the screen · open it with the system to print it',
  sheet: `A workbook’s page shows only some of its rows · Export writes a sheet ${AS_CSV}`,
  sqlite: `A database’s page shows only some of its rows · Export writes a table ${AS_CSV}`,
  archive: 'An archive’s page shows only the entries near the screen · Export writes the whole list',
  font: 'A font’s page is made for the window and is not printed',
  media: 'A recording has nothing to print',
  card: CARD,
  app: 'This is a page of Marxy, not a file',
};

/** The mount of the page a viewer draws in `pane` now, or null where the page is a document's. */
export function viewerPage(pane: FramePane): HTMLElement | null {
  return pane.view.viewer()?.owns(pane.view.mode) ? pane.host.querySelector<HTMLElement>('.marxy-viewer-mount') : null;
}

/** Why the page of `pane` cannot be printed, in words for the reader; null when it can. */
export function whyNotPrinted(pane: FramePane): string | null {
  const path = pane.path();
  if (path === null) return 'Nothing is open';
  if (isAppPage(path)) return WHY_NOT.app;
  if (isGlanceStore(pane.content.store())) return 'This is a glance at the start of a file · open the file (Enter) to print it';
  const mount = viewerPage(pane);
  const viewer = pane.view.viewer();
  if (!mount || !viewer) return null;
  // Source of a file that is no text is its bytes; one that could not be opened has its card there too.
  if (pane.view.mode === 'source' && mount.querySelector('[data-marxy-failed]') === null) return BYTES;
  if (viewer.floor?.on()) return CARD;
  return WHY_NOT[viewer.kind] ?? (viewer.kind === 'mail' && mount.querySelector('iframe') !== null ? `This message’s page ${FRAMED}` : null);
}
