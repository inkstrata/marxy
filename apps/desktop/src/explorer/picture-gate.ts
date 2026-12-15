// What a picture's own header says it will cost to decode, read before any decoding: a few bytes can claim a photo of
// gigabytes. Only a PNG, GIF, JPEG or WebP is judged, each by the reader that matches its first bytes; any other kind
// (a BMP, an icon, an AVIF) has no header read here, so it is refused and its row shows the extension.
import { rasterSizeFromBytes } from '@marxy/core/src/render/images.ts';

const u16 = (b: Uint8Array, i: number): number => (b[i] ?? 0) | ((b[i + 1] ?? 0) << 8);

/**
 * The largest pixel area a GIF can decode to: its logical screen, or its first frame placed at its offset (Chromium grows the picture to
 * cover the frame), taken side by side. Null when no first frame is found in the bytes held.
 */
function gifPixels(b: Uint8Array): number | null {
  const screen = rasterSizeFromBytes(b);
  if (!screen) return null;
  let i = 13;
  if ((b[10] ?? 0) & 0x80) i += 3 * 2 ** (((b[10] ?? 0) & 7) + 1);
  while (i < b.length) {
    const tag = b[i];
    if (tag === 0x2c) {
      if (i + 10 > b.length) return null;
      const w = Math.max(screen.width, u16(b, i + 1) + u16(b, i + 5));
      const h = Math.max(screen.height, u16(b, i + 3) + u16(b, i + 7));
      return w * h;
    }
    if (tag !== 0x21) return null;
    // An extension: a label, then sub-blocks each led by its length, ended by a zero.
    i += 2;
    while (i < b.length && b[i] !== 0) i += (b[i] ?? 0) + 1;
    i += 1;
  }
  return null;
}

/** The pixels a raster's header says it decodes to; null when it cannot be told from the bytes, so it must not be decoded. */
export function rasterPixels(bytes: Uint8Array): number | null {
  const isGif = bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46;
  if (isGif) return gifPixels(bytes);
  const size = rasterSizeFromBytes(bytes);
  return size ? size.width * size.height : null;
}
