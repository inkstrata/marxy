// Line starts of a parsed document, kept beside the AST rather than in it (a reviewed contract).
// A section that ends at a heading nested in a list item or quote must end where that heading's
// *line* starts, before the container's marker, and only the source text knows where that is.

import type { Document } from '../contracts/ast.ts';

type LineStarts = () => ArrayLike<number>;

const tables = new WeakMap<Document, LineStarts>();

/**
 * Remember how to find the line starts of `document`. `compute` runs at most once, on the first
 * lookup, so a document nobody asks about pays nothing.
 */
export function registerLineStarts(document: Document, compute: () => ArrayLike<number>): void {
  let cached: ArrayLike<number> | undefined;
  tables.set(document, () => (cached ??= compute()));
}

/** The byte offset of the start of the line containing `byte`, or `undefined` if unknown. */
export function lineStartAt(document: Document, byte: number): number | undefined {
  const starts = tables.get(document)?.();
  if (starts === undefined || starts.length === 0) return undefined;
  let low = 0;
  let high = starts.length - 1;
  while (low < high) {
    const mid = (low + high + 1) >> 1;
    if (starts[mid]! <= byte) low = mid;
    else high = mid - 1;
  }
  return starts[low];
}

/**
 * Line starts gathered into a `Uint32Array` that doubles as it fills: a word per line, not the 8 or more bytes an array of numbers
 * holds for each. `push` takes ascending byte offsets; `done` gives them trimmed.
 */
export function lineStartsCollector(guess = 1024): { push(start: number): void; done(): Uint32Array } {
  let buffer = new Uint32Array(Math.max(16, guess));
  let count = 0;
  return {
    push(start: number): void {
      if (count === buffer.length) {
        const bigger = new Uint32Array(buffer.length * 2);
        bigger.set(buffer);
        buffer = bigger;
      }
      buffer[count++] = start;
    },
    done: () => buffer.slice(0, count),
  };
}
