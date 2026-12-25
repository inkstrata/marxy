// The Line's highlight when what it searches changes while it is open. A row the reader moved to stays the chosen one
// wherever the change puts it, so Enter opens the one they went to; the top row is nobody's choice, and stays the top row.

const keys = (list: HTMLElement): (string | undefined)[] => [...list.querySelectorAll<HTMLElement>('.marxy-palette-row')].map((row) => row.dataset.rowKey);

/** `repaint` draws the changed list; `select` is told where the row at `selected` went, when it moved. */
export function keepChosen(list: HTMLElement, selected: number, repaint: () => void, select: (at: number) => void): void {
  const chosen = selected > 0 ? keys(list)[selected] : undefined;
  repaint();
  const at = chosen === undefined ? -1 : keys(list).indexOf(chosen);
  if (at >= 0 && at !== selected) select(at);
}
