// What a look at a cited line reads (the Links panel's peek, the lines unfolded below a name): the file up to a few lines
// past that one, never the whole file. The head first, then windows of it until those lines are in, or a bound is reached.
import type { AppShell } from '../app-types.ts';
import { pageText, textOfHead } from '../document/encoding.ts';

const HEAD_BYTES = 256 * 1024;
/** The most of a file that is not UTF-8 a peek decodes (the decode is not cheap); a line past it is too far in. */
const DECODE_BYTES = 4 * 1024 * 1024;
/** readRange's own bound on Tauri (file_scheme.rs answers at most 4 MB). */
const STEP_BYTES = 4 * 1024 * 1024;
/** How far into a file a peek reads before it gives up. */
export const PEEK_MAX_BYTES = 32 * 1024 * 1024;

/**
 * The text of `path` through line `through` (1-based), or all of it when shorter; null when the line lies past
 * PEEK_MAX_BYTES. A line break is LF, CRLF or a lone CR; the larger of the LF and CR counts never runs past the real
 * count, so the read stops only once the lines are surely in.
 */
export async function textThroughLine(shell: Pick<AppShell, 'readHead' | 'readRange'>, path: string, through: number): Promise<string | null> {
  const parts: Uint8Array[] = [];
  let read = 0;
  let lf = 0;
  let cr = 0;
  let chunk = await shell.readHead(path, HEAD_BYTES);
  let asked = HEAD_BYTES;
  let ended = false;
  for (;;) {
    parts.push(chunk);
    read += chunk.length;
    for (const b of chunk) {
      if (b === 10) lf++;
      else if (b === 13) cr++;
    }
    ended = chunk.length < asked;
    if (Math.max(lf, cr) >= through || ended) break;
    if (read >= PEEK_MAX_BYTES) return null;
    asked = Math.min(STEP_BYTES, PEEK_MAX_BYTES - read);
    try {
      chunk = await shell.readRange(path, read, asked);
    } catch (e) {
      // Past the head, the file is read through `marxy-file://`, which serves only a file the reader opened or one in a
      // folder scoped for a document: a file only indexed peeks as far as its head.
      if ((e as { code?: unknown } | null)?.code === 'refused' || (e as { code?: unknown } | null)?.code === 'outside') return null;
      throw e;
    }
  }
  const all = new Uint8Array(read);
  let at = 0;
  for (const p of parts) {
    all.set(p, at);
    at += p.length;
  }
  // The kind of text is found on what was read, to the bound the decode keeps: UTF-8 stays as it is, anything else is decoded.
  const bounded = all.length > DECODE_BYTES ? all.subarray(0, DECODE_BYTES) : all;
  const cut = bounded.length < all.length || !ended;
  const decoded = textOfHead(path, bounded, cut);
  if (decoded === bounded) return pageText(all);
  const text = pageText(decoded);
  if (bounded === all) return text;
  // Past the bound only the start of the file is decoded; a peek that needs a line beyond it is too far in, never another line
  // shown under its number. The last decoded line may be cut, so it does not count.
  return text.split(/\r\n|\n|\r/).length > through ? text : null;
}
