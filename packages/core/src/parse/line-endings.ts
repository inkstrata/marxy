// CommonMark line endings: CRLF, CR and LF all end a line. One helper so a
// later caller cannot assume LF.

/** True if `text` contains any of the three CommonMark line endings. */
export const LINE_ENDING = /\r|\n/;

/** Splits on CRLF, CR or LF; a CRLF is one ending, not two. */
export const LINE_ENDINGS = /\r\n|\r|\n/;

/** The next CRLF, CR or LF at or after `from`, as the half-open range it occupies. */
export function nextLineEnding(raw: string, from: number): { start: number; end: number } | undefined {
  for (let index = from; index < raw.length; index++) {
    const character = raw[index];
    if (character === '\n') return { start: index, end: index + 1 };
    if (character === '\r') return { start: index, end: raw[index + 1] === '\n' ? index + 2 : index + 1 };
  }
  return undefined;
}

/** CommonMark line endings: CRLF, CR alone and LF alone all end a line. */
export function splitLines(text: string): string[] {
  return text.split(LINE_ENDINGS);
}

/** For one array of bytes, where the next LF and the next CR were last found (`bytes.length` when there is none ahead). */
const nextSeen = new WeakMap<Uint8Array, { lf: number; lfFrom: number; cr: number; crFrom: number }>();

/**
 * The next CRLF, CR or LF in `bytes` at or after `from`, as the half-open byte range it occupies, or undefined when
 * the rest is one unfinished line. The byte twin of `nextLineEnding`: a reader that walks a file's bytes line by line
 * cuts them where this does, so its line N is Source's line N in a file of any mix of endings.
 * The next LF and the next CR are each searched for again only once the walk has passed them (or turned back before where they were searched from), so a walk from the start
 * costs one pass over the file whatever its endings (a file with no CR never searches for one twice).
 */
export function nextLineBreakByte(bytes: Uint8Array, from: number): { start: number; end: number } | undefined {
  let seen = nextSeen.get(bytes);
  if (seen === undefined) nextSeen.set(bytes, (seen = { lf: -1, lfFrom: 0, cr: -1, crFrom: 0 }));
  // A cached position serves a `from` between where it was searched from and where it was found; anything else searches.
  if (from < seen.lfFrom || seen.lf < from) {
    seen.lfFrom = from;
    const at = bytes.indexOf(0x0a, from);
    seen.lf = at < 0 ? bytes.length : at;
  }
  if (from < seen.crFrom || seen.cr < from) {
    seen.crFrom = from;
    const at = bytes.indexOf(0x0d, from);
    seen.cr = at < 0 ? bytes.length : at;
  }
  if (seen.cr < seen.lf) return { start: seen.cr, end: bytes[seen.cr + 1] === 0x0a ? seen.cr + 2 : seen.cr + 1 };
  if (seen.lf < bytes.length) return { start: seen.lf, end: seen.lf + 1 };
  return undefined;
}
