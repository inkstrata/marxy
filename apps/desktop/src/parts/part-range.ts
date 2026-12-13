// A part's own bytes, for what `c` copies and `C` quotes: never a cut of the file. A record or a row ends before its line
// end (the CR of a CRLF file is not its text); a block of a transcript that spans records is those records whole.
// Pure, over the buffer's bytes.

export interface ByteRange {
  readonly start: number;
  readonly end: number;
}

const LF = 0x0a;
const CR = 0x0d;

/** `r` without the line end (LF, CRLF or a lone CR) that closes it. */
export function withoutLineEnd(bytes: Uint8Array, r: ByteRange): ByteRange {
  let end = r.end;
  while (end > r.start && (bytes[end - 1] === LF || bytes[end - 1] === CR)) end--;
  return end === r.end ? r : { start: r.start, end };
}

/**
 * The records `r` touches, whole: from the start of the line it begins on to the end of the line it ends on, line end
 * left out. A range inside one record is the record's own to say (a string of it), so it is left as it is.
 */
export function wholeRecords(bytes: Uint8Array, r: ByteRange): ByteRange {
  const last = withoutLineEnd(bytes, r);
  let crosses = false;
  for (let k = last.start; k < last.end; k++) {
    if (bytes[k] === LF) {
      crosses = true;
      break;
    }
  }
  if (!crosses) return last;
  let start = last.start;
  while (start > 0 && bytes[start - 1] !== LF) start--;
  let end = last.end;
  while (end < bytes.length && bytes[end] !== LF) end++;
  return withoutLineEnd(bytes, { start, end });
}
