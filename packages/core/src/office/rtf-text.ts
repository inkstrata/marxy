// The text side of the RTF reader: bytes in a code page or in UTF-8 as text, control characters dropped, sizes in words.
import { decodeLegacy } from '../encoding/decode.ts';

/** The length of the well-formed UTF-8 character starting at `i`, or 0 when none does. */
function utf8At(b: Uint8Array, i: number): number {
  const c = b[i]!;
  const len = c >= 0xc2 && c <= 0xdf ? 2 : c >= 0xe0 && c <= 0xef ? 3 : c >= 0xf0 && c <= 0xf4 ? 4 : 0;
  if (len === 0 || i + len > b.length) return 0;
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(b.subarray(i, i + len));
    return len;
  } catch {
    return 0;
  }
}

/**
 * A run of a store's text: its well-formed UTF-8 characters as they are, the bytes between them in the code page. When a
 * byte above 7F in the run was written by number, the run is the code page's throughout.
 */
export function decodeStoreRun(b: Uint8Array, rawOnly: boolean, label: string | null): string {
  const legacy = (x: Uint8Array): string => (label ? decodeLegacy(x, label) : Array.from(x, (y) => (y < 0x80 ? String.fromCharCode(y) : '�')).join(''));
  if (!rawOnly) return legacy(b);
  let out = '';
  let from = 0;
  let i = 0;
  while (i < b.length) {
    const len = b[i]! >= 0x80 ? utf8At(b, i) : 0;
    if (len === 0) {
      i++;
      continue;
    }
    if (i > from) out += legacy(b.subarray(from, i));
    out += new TextDecoder('utf-8').decode(b.subarray(i, i + len));
    i += len;
    from = i;
  }
  return from < b.length ? out + legacy(b.subarray(from)) : out;
}

/** Control characters a run of text never shows (a tab and a line feed are kept: the writer makes them spaces). */
export const stripControls = (s: string): string => s.replace(/[\0-\x08\x0b-\x1f\x7f]/g, '');
export const sizeWords = (n: number): string => (n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : n >= 1024 ? `${Math.round(n / 1024)} KB` : `${n} bytes`);

/** Whether `b` opens a two-byte character in a double-byte code page. */
export function isLead(cp: number, b: number): boolean {
  if (cp === 932) return (b >= 0x81 && b <= 0x9f) || (b >= 0xe0 && b <= 0xfc);
  if (cp === 936 || cp === 949 || cp === 950) return b >= 0x81 && b <= 0xfe;
  return false;
}

