// Whether a file's head is RTF, whatever its name: many programs write RTF and call it `.doc`. Light on purpose: the open
// path asks it of an entry held in memory. Pure. The shell's own is `is_rtf` in `detect.rs`.

/** Whether `bytes` start as every RTF file does, `{\rtf`, a byte order mark and white space before it aside. */
export const startsAsRtf = (bytes: Uint8Array): boolean => {
  let i = bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf ? 3 : 0;
  while (i < bytes.length && (bytes[i] === 0x20 || bytes[i] === 0x0a || bytes[i] === 0x0d || bytes[i] === 0x09)) i++;
  return bytes[i] === 0x7b && bytes[i + 1] === 0x5c && bytes[i + 2] === 0x72 && bytes[i + 3] === 0x74 && bytes[i + 4] === 0x66;
};
