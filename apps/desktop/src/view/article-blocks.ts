// What the view reads off the article's own children: the blocks that hold given elements, and how far into the file they go.

/** The children of `article` holding `elements`, once each, in no particular order; none that left the page. */
export function topLevelOf(article: HTMLElement, elements: readonly Element[]): HTMLElement[] {
  const found = new Set<HTMLElement>();
  for (const el of elements) {
    let block: Element | null = el;
    while (block !== null && block.parentElement !== article) block = block.parentElement;
    if (block instanceof HTMLElement && block.isConnected) found.add(block);
  }
  return [...found];
}

/** The source bytes the article holds so far: the end of its last block with provenance. */
export function mountedBytes(doc: HTMLElement): number {
  for (let el = doc.lastElementChild; el !== null; el = el.previousElementSibling) {
    const end = el.getAttribute('data-marxy-e');
    if (end !== null) return Number(end);
  }
  return 0;
}
