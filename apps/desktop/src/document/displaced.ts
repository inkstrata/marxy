// What becomes of a document whose name another open document has taken: another program moved the one's file onto the
// other's path, or a Save as wrote there. The registry says so (registry.ts) and hands the path's one store to whoever asks;
// this sees to the pages that still show the other. One with nothing unsaved is let go, and its pane shows the document that
// is at the path now. One that was typed in is a version of a file that is nowhere on disk any more: it stays where it is,
// with its text and its history, as a new document that has no file until the reader saves it. Its text is never written over
// the other's, and nothing is written.
import { dirname } from '@marxy/core';
import { clearNotices } from '../notices/index.ts';
import { displacedNotice } from '../notices/disk.ts';
import type { DocumentStore } from './store.ts';
import { documentName } from './untitled.ts';

/** What a document with no file is called, and the folder its Save as opens in. */
export interface ScratchName {
  readonly label: string;
  readonly saveIn: string;
}

/** What this asks of a pane. */
export interface DisplacedPane {
  readonly host: HTMLElement;
  readonly view: { sourceHasUnfoldedEdits(): boolean };
  readonly content: {
    /** Shows the pane's path again through the store that has it now; false, with nothing replaced, when the page was typed in meanwhile. */
    rejoin(): Promise<boolean>;
    /** The pane's document is about to have no file, and is called this. */
    nameScratch(name: ScratchName): void;
    refreshTitle(): Promise<void>;
  };
}

export interface DisplacedDeps {
  /** The panes that show `store`, left to right. */
  showing(store: DocumentStore): readonly DisplacedPane[];
  /** Runs `fn` on the queues of every pane that shows `store`. */
  serially<T>(store: DocumentStore, fn: () => Promise<T>): Promise<T>;
  /** Whether anything still holds `store`. */
  held(store: DocumentStore): boolean;
  /** Source text typed in any pane that shows `store` goes into it. */
  foldStore(store: DocumentStore): Promise<void>;
  /** A path of its own for a document with no file, called `name`. */
  scratchPath(name: ScratchName): string;
  /** Shows `store`, a document with no file called `name`, in the pane in front. */
  show(store: DocumentStore, name: ScratchName): void;
}

export interface Displaced {
  /** Another store has the name `store` was opened under. */
  giveWay(store: DocumentStore): void;
  /** Resolves once every store told to has given way. */
  settled(): Promise<void>;
}

export function createDisplaced(deps: DisplacedDeps): Displaced {
  const under = new Set<Promise<void>>();

  const unsaved = (store: DocumentStore): boolean => store.snapshot().dirty || deps.showing(store).some((p) => p.view.sourceHasUnfoldedEdits());

  async function keep(store: DocumentStore, was: string): Promise<void> {
    const name = documentName(was);
    const scratch: ScratchName = { label: `Your version of ${name}`, saveIn: dirname(was) };
    await deps.foldStore(store);
    const panes = deps.showing(store);
    for (const pane of panes) pane.content.nameScratch(scratch);
    await store.rename(deps.scratchPath(scratch));
    for (const { host, content } of panes) {
      // What was said there was of the file the page no longer stands for.
      clearNotices(host);
      displacedNotice(name, { pane: host });
      await content.refreshTitle();
    }
    // Changed by a replace across files and not on screen: no tab stands for it, so the way to it is here.
    if (panes.length === 0) displacedNotice(name, undefined, () => deps.show(store, scratch));
  }

  async function run(store: DocumentStore, was: string): Promise<void> {
    // Closed, or gone on to another name, before its turn came.
    const waits = (): boolean => deps.held(store) && store.snapshot().path === was;
    for (const pane of unsaved(store) ? [] : deps.showing(store)) {
      if (!waits() || !(await pane.content.rejoin())) break;
    }
    if (waits() && unsaved(store)) await keep(store, was);
  }

  return {
    giveWay(store) {
      const was = store.snapshot().path;
      const job = deps
        .serially(store, () => run(store, was))
        .catch((e: unknown) => console.warn(`marxy: the page that was ${was} could not give way: ${String(e)}`))
        .finally(() => under.delete(job));
      under.add(job);
    },
    async settled() {
      await Promise.all(under);
    },
  };
}
