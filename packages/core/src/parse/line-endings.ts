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

/**
 * A walk over the line breaks of `bytes`, CRLF, CR and LF alike (the byte twin of `nextLineEnding`): `next(from)` gives the
 * next break at or after `from` as the half-open range it occupies, or undefined when the rest is one unfinished line.
 * A reader that cuts a file's bytes line by line cuts them where this does, so its line N is Source's line N whatever the
 * mix of endings. The next LF and the next CR are remembered by the walk itself, so calls that go forward cost one pass
 * over the file between them; a call that goes back is answered, but searches afresh. Held by the reader that walks, for
 * as long as it holds those bytes; the bytes are not to change under it.
 */
export function lineBreakWalk(bytes: Uint8Array): (from: number) => { start: number; end: number } | undefined {
  let lf = -1;
  let lfFrom = 0;
  let cr = -1;
  let crFrom = 0;
  return (from) => {
    if (from < lfFrom || lf < from) {
      lfFrom = from;
      const at = bytes.indexOf(0x0a, from);
      lf = at < 0 ? bytes.length : at;
    }
    if (from < crFrom || cr < from) {
      crFrom = from;
      const at = bytes.indexOf(0x0d, from);
      cr = at < 0 ? bytes.length : at;
    }
    if (cr < lf) return { start: cr, end: bytes[cr + 1] === 0x0a ? cr + 2 : cr + 1 };
    if (lf < bytes.length) return { start: lf, end: lf + 1 };
    return undefined;
  };
}
