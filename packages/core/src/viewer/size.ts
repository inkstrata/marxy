// The one size format: "418 bytes", "48 KB", "5.1 MB". Binary units, one decimal that is dropped when it is zero, and the
// unit chosen after rounding, so 1,048,575 bytes reads "1 MB" and never "1024.0 KB". The exact count is the tooltip's:
// `sizeTitle`. Pure: no DOM, no I/O.

const UNITS = ['KB', 'MB', 'GB', 'TB'] as const;

const n2 = (n: number): string => n.toLocaleString('en-GB');

/** "1 byte", "418 bytes", "2.1 KB", "20 MB". */
export function sizeWords(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '\u2014';
  if (bytes < 1024) return `${n2(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`;
  let v = bytes / 1024;
  let u = 0;
  // Round first, then pick the unit: 1023.96 KB rounds to 1024 and is carried up.
  while (Math.round(v * 10) / 10 >= 1024 && u < UNITS.length - 1) {
    v /= 1024;
    u++;
  }
  const r = Math.round(v * 10) / 10;
  return `${Number.isInteger(r) ? String(r) : r.toFixed(1)} ${UNITS[u]}`;
}

/** The exact count, for a tooltip: "49,152 bytes". Not a count (NaN, negative): an em dash. */
export const sizeTitle = (bytes: number): string => !Number.isFinite(bytes) || bytes < 0 ? '\u2014' : `${n2(bytes)} ${bytes === 1 ? 'byte' : 'bytes'}`;
