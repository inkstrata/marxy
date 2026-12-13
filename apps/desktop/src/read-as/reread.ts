import type { ReadingPosition } from '@marxy/core/src/contracts/position.ts';

/** What a reread needs of a pane. */
export interface RereadPane {
  path(): string | null;
  content: { open(path: string, opts: { reread: true }): Promise<void> };
  view: {
    mode: 'rendered' | 'source';
    position(): ReadingPosition;
    restore(p: ReadingPosition): void;
    showSource(byteOffset: number): Promise<void>;
  };
}

/** Puts `pane` back at `place` in the mode the reread left it in: the editor in Source, the page in Rendered. */
async function putBack(pane: RereadPane, place: ReadingPosition): Promise<void> {
  if (pane.view.mode === 'source') await pane.view.showSource(place.byteOffset);
  else pane.view.restore(place);
}

/**
 * Reads `path` again in every pane that shows it, the focused one first. positions.json keeps one place per file, the
 * writing pane's, so a reread would put each pane where that one is: every pane's own place is noted before and put
 * back after its reread (the focused one too: its own place may not have reached positions.json yet), in Source or
 * Rendered as the reread leaves it. A pane that no longer shows `path` after its open (given up for a newer one) is left alone.
 */
export async function rereadPanes<P extends RereadPane>(panes: readonly P[], focused: P, path: string, openFocused: () => Promise<void>): Promise<void> {
  const others = panes.filter((p) => p !== focused && p.path() === path);
  const places = others.map((p) => p.view.position());
  if (focused.path() === path) {
    const own = focused.view.position();
    await openFocused();
    if (focused.path() === path) await putBack(focused, own);
  }
  for (const [i, pane] of others.entries()) {
    if (pane.path() !== path) continue;
    await pane.content.open(path, { reread: true });
    if (pane.path() === path) await putBack(pane, places[i] as ReadingPosition);
  }
}
