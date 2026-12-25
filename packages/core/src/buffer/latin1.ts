/**
 * `bytes[from, to)` with each byte as the one character of its number: text whose offsets are the bytes' own, whatever the
 * file's encoding. For finding and comparing, never for showing.
 */
export function latin1Text(bytes: Uint8Array, from = 0, to = bytes.length): string {
  let out = '';
  for (let i = from; i < to; i += 8192) out += String.fromCharCode(...bytes.subarray(i, Math.min(to, i + 8192))); // scale: 8 KB a call
  return out;
}
