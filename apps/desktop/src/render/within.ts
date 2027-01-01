// What a pass over part of a page reads: the blocks a change put in, or the article for the whole of it.

/** The elements matching `selector` in `roots` or among them, in order; the roots are apart from one another. */
export function within<E extends Element = HTMLElement>(roots: readonly Element[], selector: string): E[] {
  // scale: each query walks its own root, so together they walk what the pass is over once
  return roots.flatMap((root) => [...(root.matches(selector) ? [root as E] : []), ...root.querySelectorAll<E>(selector)]);
}
