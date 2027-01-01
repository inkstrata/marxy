// What an office file's bytes hold, whatever its name says: a report saved as .docx and renamed .doc, or a .doc a mail
// program called .docx. The head tells a zip of parts from a compound file; the names of a zip's parts, and the type an
// OpenDocument file states, tell which document it is. Which kind of compound file it is, the shell's reader says. Pure.
import type { OfficeFormat } from './model.ts';

/** The formats kept as a zip of parts. The two workbooks are not the office page's to read, and are named all the same. */
export type HeldInZip = Exclude<OfficeFormat, 'rtf' | 'doc' | 'ppt'> | 'xlsx' | 'ods';

/** `zip`: a document of today's formats. `compound`: a Word 97-2003 one, or a new one locked with a password. */
export function containerOf(head: Uint8Array): 'zip' | 'compound' | null {
  if (head[0] === 0x50 && head[1] === 0x4b && head[2] === 0x03 && head[3] === 0x04) return 'zip';
  return [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1].every((b, i) => head[i] === b) ? 'compound' : null;
}

/** The part in which an OpenDocument file states its type, and the most of it read. */
export const TYPE_PART = 'mimetype';
export const TYPE_PART_MAX = 256;

const BY_FOLDER: readonly (readonly [string, HeldInZip])[] = [['word/', 'docx'], ['ppt/', 'pptx'], ['xl/', 'xlsx']];
const BY_TYPE: readonly (readonly [string, HeldInZip])[] = [['text', 'odt'], ['presentation', 'odp'], ['spreadsheet', 'ods']];

/**
 * The document a zip holds, from its parts' names in lower case and the bytes of its `mimetype` part; null when neither says.
 * `named` is the format its name says: a file with that format's own folder is not another's.
 */
export function heldInZip(parts: Iterable<string>, stated: Uint8Array | null, named: OfficeFormat): HeldInZip | null {
  const type = /^application\/vnd\.oasis\.opendocument\.([a-z]+)/.exec(Array.from((stated ?? new Uint8Array()).subarray(0, TYPE_PART_MAX), (b) => String.fromCharCode(b)).join(''))?.[1];
  const byType = BY_TYPE.find(([t]) => t === type)?.[1];
  if (byType) return byType;
  const found = new Set<HeldInZip>();
  let typed = false;
  for (const p of parts) {
    if (p === '[content_types].xml') typed = true;
    for (const [folder, f] of BY_FOLDER) if (p.startsWith(folder)) found.add(f);
  }
  if (!typed) return null;
  for (const f of found) if (f === named) return f;
  return BY_FOLDER.find(([, f]) => found.has(f))?.[1] ?? null;
}
