// Map a rendered element to its AST node through the node map.

import type { Node, Source } from '@marxy/core';
import type { NodeMap } from '../render/post.ts';

const rangeKey = (start: number, end: number): string => `${start}-${end}`;

/** What each inline element the renderer writes a range on was made from. */
const INLINE_OF: Readonly<Record<string, readonly Node['type'][]>> = {
  a: ['link'],
  code: ['code', 'mathInline'],
  img: ['image'],
  em: ['emphasis'],
  strong: ['strong'],
  del: ['strikethrough'],
  sup: ['footnoteReference'],
};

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
  const node = (block ? undefined : inlineWithin(outer, INLINE_OF[carrier.localName])) ?? outer;
  return { node, range: node.src };
}

/** `outer`, or the node of its exact range inside it, that is one of `types`. */
function inlineWithin(outer: Node, types: readonly Node['type'][] | undefined): Node | undefined {
  if (types === undefined) return undefined;
  const { start, end } = outer.src;
  let node: Node | undefined = outer;
  while (node !== undefined && !types.includes(node.type)) {
    const inside: readonly Node[] = node.children ?? [];
    node = inside.find((child) => child.src.start === start && child.src.end === end);
  }
  return node;
}
