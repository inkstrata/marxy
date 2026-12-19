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
 * The next CRLF, CR or LF in `bytes` at or after `from`, as the half-open byte range it occupies, or undefined when
 * the rest is one unfinished line. The byte twin of `nextLineEnding`: a reader that walks a file's bytes line by line
 * cuts them where this does, so its line N is Source's line N in a file of any mix of endings.
 */
export function nextLineBreakByte(bytes: Uint8Array, from: number): { start: number; end: number } | undefined {
  // Two native searches, the second only as far as the first reached: a line costs its length, and a file of LF lines
  // never searches on for a CR it does not hold.
  const lf = bytes.indexOf(0x0a, from);
  const stop = lf < 0 ? bytes.length : lf;
  const cr = from < stop ? bytes.subarray(from, stop).indexOf(0x0d) : -1;
  if (cr >= 0) return { start: from + cr, end: bytes[from + cr + 1] === 0x0a ? from + cr + 2 : from + cr + 1 };
  return lf < 0 ? undefined : { start: lf, end: lf + 1 };
}
