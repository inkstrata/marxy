import type { ReadingPosition } from '@marxy/core/src/contracts/position.ts';

/** What a reread needs of a pane. */
export interface RereadPane {
  path(): string | null;
  content: { open(path: string, opts: { reread: true }): Promise<void> };
  view: { position(): ReadingPosition; restore(p: ReadingPosition): void };
}

/**
 * Reads `path` again in every pane that shows it, the focused one first. positions.json keeps one place per file, the
 * writing pane's, so a reread would put each pane where that one is: every other pane's own place is noted before and put
 * back after its reread (the focused one too: its own place may not have reached positions.json yet).
 */
export async function rereadPanes<P extends RereadPane>(panes: readonly P[], focused: P, path: string, openFocused: () => Promise<void>): Promise<void> {
  const others = panes.filter((p) => p !== focused && p.path() === path);
  const places = others.map((p) => p.view.position());
  if (focused.path() === path) {
    const own = focused.view.position();
    await openFocused();
    focused.view.restore(own);
  }
  for (const [i, pane] of others.entries()) {
    if (pane.path() !== path) continue;
    await pane.content.open(path, { reread: true });
    pane.view.restore(places[i] as ReadingPosition);
  }
}
