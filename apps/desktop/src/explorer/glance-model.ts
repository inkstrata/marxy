// What the glance shows of a file, with no DOM: its bytes read on rest as text (marked when cut) or, when they are not text,
// as the file card's facts. The page (glance-page.ts) draws it.
import { firstBytes, magicOf, textTest } from '@marxy/core/src/viewer/bytes.ts';
import { pageText, textOfHead } from '../document/encoding.ts';
import { readAsWords } from '../frame/model/places.ts';

/** The most a glance reads of a file: the shell's own cap for a read on rest. */
export const GLANCE_MAX = 2 * 1024 * 1024;

/** The words that mark a glance of a file cut at `GLANCE_MAX`. */
export const CUT_WORDS = 'first 2 MB';

export type GlanceBody =
  | { readonly kind: 'text'; readonly text: string; readonly cut: boolean }
  | { readonly kind: 'card'; readonly head: Uint8Array };

/**
 * What `bytes`, read from the start of `path`, are shown as. `size` is the file's size when known: the glance is cut when the
 * file is longer than what was read (when it is not known, a read that came back full is taken as cut). Bytes that are not
 * text (a NUL byte in them, once decoded) are a card, never drawn as text.
 */
export function glanceBody(path: string, bytes: Uint8Array, size: number | null): GlanceBody {
  const cut = size !== null ? size > bytes.length : bytes.length >= GLANCE_MAX;
  const text = pageText(textOfHead(path, bytes, cut)).replace(/\r\n?/g, '\n');
  if (text.includes('\0')) return { kind: 'card', head: bytes.subarray(0, 4096) };
  // A cut inside a multi-byte character leaves a replacement mark at the end: it is not the file's.
  return { kind: 'text', text: cut ? text.replace(/\uFFFD$/, '') : text, cut };
}

/** What the card says a file is: what its head names, else what its name reads as. */
export function cardKind(path: string, head: Uint8Array): string {
  const magic = magicOf(head);
  return magic ? magic.format : readAsWords(path).words;
}

/** The card's line for the first bytes, and the share of the head that is not text. */
export function cardBytes(head: Uint8Array): string {
  const { hex, text } = firstBytes(head, 8);
  const t = textTest(head);
  return `${hex} (“${text}”) · ${Math.round(t.odd * 100)} % of the first ${t.n.toLocaleString('en-GB')} bytes are outside printable text`;
}
