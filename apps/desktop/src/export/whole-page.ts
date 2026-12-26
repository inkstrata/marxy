// The page of a pane taken whole, by Export or by Print: what it is made of can take a moment to read, so whoever takes
// it waits here, with a way to stop, and is told when another page came in its place meanwhile.
import { basename } from '@marxy/core';
import type { FramePane } from '../frame/types.ts';
import { notify } from '../notices/index.ts';
import type { KeptRows } from '../view/every-row.ts';
import { PAPER_MAX_ROWS } from '../view/paper-rows.ts';
import { pageStill, printPane, type PrintChoices } from './page.ts';
import { viewerPage } from './printable.ts';

/** How long the page may take before the reader is offered a way to stop. */
const STOP_AFTER_MS = 300;

export interface WholePage {
  readonly pane: FramePane;
  /** The file whose page it is. */
  readonly path: string | null;
  readonly done: 'printed' | 'exported';
  /** Shows the reader a way to stop, once that is worth showing; null takes it away. */
  offer(stop: (() => void) | null): void;
  /** Resolves when all of the page can be taken: the rows of a long file are read to its last. */
  still?(): Promise<void>;
}

/**
 * What `make` makes of a page, once all of it can be taken. Null, and the reader told what was not done, when they
 * pressed Stop, or another file had come to the pane by the time this one was ready.
 */
export async function ofPage<T>(o: WholePage, make: (signal: AbortSignal) => T | Promise<T>): Promise<{ readonly made: T } | null> {
  const { pane, path, done } = o;
  const stopping = new AbortController();
  const { signal } = stopping;
  let offered = false;
  const offer = setTimeout(() => {
    offered = true;
    o.offer(() => stopping.abort());
  }, STOP_AFTER_MS);
  const stopped = new Promise<'stopped'>((resolve) => signal.addEventListener('abort', () => resolve('stopped')));
  const making = async (): Promise<{ readonly made: T } | 'stopped' | 'left'> => {
    await (o.still?.() ?? pageStill(pane.view));
    if (signal.aborted) return 'stopped';
    return pane.path() === path ? { made: await make(signal) } : 'left';
  };
  try {
    const got = await Promise.race([making(), stopped]);
    if (typeof got !== 'string') return got;
    if (got === 'stopped') notify({ kind: 'info', text: `Stopped · nothing was ${done}`, fades: true });
    else notify({ kind: 'refused', text: `${basename(path ?? '')} is not ${done} · another page took its place before it was ready` });
    return null;
  } finally {
    clearTimeout(offer);
    if (offered) o.offer(null);
  }
}

/** What Source shows of `pane`, which draws a screen of it: the table over the text, else the text's lines. Null in Read. */
async function sourceRows(pane: FramePane): Promise<KeptRows | null> {
  if (pane.view.mode !== 'source' || viewerPage(pane) !== null) return null;
  const lens = (await import('../kinds/table-lens.ts')).lensOf(pane);
  if (lens) return lens;
  return (await import('../source/editor.ts')).activeSourceEditor(pane.parts.source)?.lines ?? null;
}

/** The page of `path` in `pane` through the system's print, all of it: the one way there, Export's and *Print…*'s. */
export async function printPage(o: Pick<WholePage, 'pane' | 'path' | 'offer'>, choices: PrintChoices, begins?: () => void): Promise<void> {
  const { pane } = o;
  let rows: KeptRows | null = null;
  // The reader may turn to Source, or to the table, while the page is read: what they then have is waited for.
  const still = async (): Promise<void> => {
    let waited: KeptRows | null;
    do {
      waited = await sourceRows(pane);
      await (waited ? waited.still(PAPER_MAX_ROWS) : pageStill(pane.view));
      rows = await sourceRows(pane);
    } while (rows !== waited);
  };
  await ofPage({ ...o, done: 'printed', still }, () => {
    begins?.();
    const drawn = viewerPage(pane);
    printPane({ host: pane.host, article: drawn?.querySelector<HTMLElement>('.marxy-article') ?? drawn ?? pane.view.host.article }, choices, rows);
  });
}
