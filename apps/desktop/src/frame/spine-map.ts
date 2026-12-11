// Where a byte of the document sits along the spine: from the page's geometry table (view/mounted-set.ts), or for a
// page with none (a reading, a derived view) from its block list, never by measuring the page per mark. While a long
// page is still being mounted, what lies past the mounted end is placed by its share of the bytes not yet in, over the
// height those bytes will take at the mounted part's rate. Pure.

export interface SpineBlock {
  readonly start: number;
  readonly top: number;
  readonly height: number;
}

/** Where the mounted part of the page puts its bytes, tops from the article's top. */
export interface SpinePlaces {
  /** The y of `byte`, for a byte the page holds. */
  yOf(byte: number): number;
  /** The foot of the mounted part. */
  readonly mountedEnd: number;
}

export interface SpineGeometry {
  /** The mounted part's places, or null when there is nothing to place by. */
  readonly places: SpinePlaces | null;
  /** How far the article's top sits below the top of the scroller's content. */
  readonly offset: number;
  /** The scroller's content height as laid out now. */
  readonly scrollHeight: number;
  /** The document's length in bytes, and how much of it the page holds so far. */
  readonly totalBytes: number;
  readonly mountedBytes: number;
}

/** The places of a block list in document order: a byte at the top of the block holding it. Null for an empty list. */
export function placesOfBlocks(blocks: readonly SpineBlock[]): SpinePlaces | null {
  const last = blocks[blocks.length - 1];
  if (!last) return null;
  return {
    mountedEnd: last.top + last.height,
    yOf(byte) {
      let lo = 0;
      let hi = blocks.length - 1;
      let at = 0;
      while (lo <= hi) {
        const mid = (lo + hi) >> 1;
        if (blocks[mid]!.start <= byte) {
          at = mid;
          lo = mid + 1;
        } else hi = mid - 1;
      }
      return blocks[at]!.top;
    },
  };
}

/** The height the whole page will take: what is laid out, and the bytes still to come at the rate of those that are. */
export function estimatedHeight(g: SpineGeometry): number {
  if (!g.places || g.mountedBytes <= 0 || g.mountedBytes >= g.totalBytes) return Math.max(1, g.scrollHeight);
  const mountedEnd = g.offset + g.places.mountedEnd;
  const rest = ((g.totalBytes - g.mountedBytes) / g.mountedBytes) * mountedEnd;
  return Math.max(1, g.scrollHeight, mountedEnd + rest);
}

/** The y of `byte` in the scroller's content (in `estimatedHeight`'s frame). */
export function yOfByte(g: SpineGeometry, byte: number, height: number = estimatedHeight(g)): number {
  if (!g.places) return g.totalBytes > 0 ? (byte / g.totalBytes) * height : 0;
  if (g.mountedBytes < g.totalBytes && byte >= g.mountedBytes) {
    const mountedEnd = g.offset + g.places.mountedEnd;
    const share = (byte - g.mountedBytes) / Math.max(1, g.totalBytes - g.mountedBytes);
    return mountedEnd + share * Math.max(0, height - mountedEnd);
  }
  return g.offset + g.places.yOf(byte);
}

/** `byte`'s place along the spine, 0 at the top and 1 at the bottom. */
export function spineFraction(g: SpineGeometry, byte: number): number {
  const height = estimatedHeight(g);
  return Math.min(1, Math.max(0, yOfByte(g, byte, height) / height));
}

/** The thumb: the viewport's top and length along the spine, as fractions of it. */
export function thumbOf(g: SpineGeometry, scrollTop: number, clientHeight: number): { readonly top: number; readonly size: number } {
  const height = estimatedHeight(g);
  return { top: Math.min(1, Math.max(0, scrollTop / height)), size: Math.min(1, clientHeight / height) };
}

/** The scroll offset that puts the place at `fraction` of the spine in the middle of the view. */
export function scrollTopAt(g: SpineGeometry, fraction: number, clientHeight: number): number {
  return Math.max(0, fraction * estimatedHeight(g) - clientHeight / 2);
}
