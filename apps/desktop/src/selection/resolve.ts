// Map a rendered element to its AST node through the node map.

import type { Node, Source } from '@marxy/core';
import type { NodeMap } from '../render/post.ts';

const rangeKey = (start: number, end: number): string => `${start}-${end}`;

/**
 * `closest('[data-marxy-s]')` then map lookup; `null` when the range is absent or forged.
 *
 * A paragraph that is one link has the link's range, and the map keeps the outer of the two. The element says which one
 * was meant: an `a` is the link, the `p` around it the paragraph. `block` asks for the outer one whatever the element:
 * a tight list item's paragraph has no element of its own, so the link's stands for it.
 */
export function resolve(el: Element, map: NodeMap, block = false): { node: Node; range: Source } | null {
  const carrier = el.closest('[data-marxy-s]');
  if (carrier === null) return null;
  const start = carrier.getAttribute('data-marxy-s');
  const end = carrier.getAttribute('data-marxy-e');
  if (start === null || end === null) return null;
  const outer = map.get(rangeKey(Number(start), Number(end)));
  if (outer === undefined) return null;
  const node = !block && carrier.localName === 'a' ? linkOf(outer) : outer;
  return { node, range: node.src };
}

/** The link with exactly `outer`'s range, at it or inside it; `outer` when it has none. */
function linkOf(outer: Node): Node {
  const { start, end } = outer.src;
  let node: Node | undefined = outer;
  while (node !== undefined && node.type !== 'link') {
    const inside: readonly Node[] = node.children ?? [];
    node = inside.find((child) => child.src.start === start && child.src.end === end);
  }
  return node ?? outer;
}
