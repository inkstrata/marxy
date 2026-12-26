// Core's archive reader run in the page, over bytes the page holds: the memory shell's archives, and an archive held in
// memory as an entry of another in either shell. Light: no stand-ins, nothing of the demo.
import { ARCHIVE_LIMITS, ArchiveError, ENTRY_CAP, InflateStopped, type ArchiveLimits } from '@marxy/core/src/viewer/archive-read.ts';

/**
 * The reader's limits in the page. A whole gzip stream (a tar.gz) is inflated for its listing, so the walk stops at 256 MB,
 * where the Rust shell walks 1 GB; `boundedInflate` reads its gzip cap from here, so the two cannot disagree.
 */
export const PAGE_ARCHIVE_LIMITS: ArchiveLimits = { ...ARCHIVE_LIMITS, stream: 256 * 1024 * 1024 };

/**
 * Inflates in the page, stopping one byte past what the caller may hold (an entry's 16 MB, a listing's stream), so a bomb
 * never fills memory: the reader sees the extra byte and refuses. A head's `limit` stops it sooner. A gzip stream that
 * fails throws `InflateStopped` with what it gave before: the packed bytes go in small pieces, since a failure takes
 * with it whatever its own piece had unpacked.
 */
export async function boundedInflate(packed: Uint8Array, format: 'deflate-raw' | 'deflate' | 'gzip', limit?: number): Promise<Uint8Array> {
  const cap = Math.min(limit ?? Number.POSITIVE_INFINITY, (format === 'gzip' ? PAGE_ARCHIVE_LIMITS.stream : ENTRY_CAP) + 1);
  const source = format === 'gzip' ? inPieces(packed) : new Blob([packed.slice()]).stream();
  const reader = source.pipeThrough(new DecompressionStream(format)).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  let failed = false;
  while (n < cap) {
    const got = await reader.read().catch((e: unknown) => {
      if (format !== 'gzip') throw e;
      failed = true;
      return null;
    });
    if (got === null || got.done) break;
    parts.push(got.value);
    n += got.value.length;
  }
  if (n >= cap) await reader.cancel().catch(() => {});
  const out = new Uint8Array(Math.min(n, cap));
  let at = 0;
  for (const p of parts) {
    const take = Math.min(p.length, out.length - at);
    out.set(p.subarray(0, take), at);
    at += take;
    if (at >= out.length) break;
  }
  if (failed) throw new InflateStopped(out);
  return out;
}

/** `packed` handed on a piece at a time, as each is asked for: a few hundred pieces at most for a small file, 64 KB each for a large one. */
function inPieces(packed: Uint8Array): ReadableStream<Uint8Array<ArrayBuffer>> {
  const piece = Math.min(64 * 1024, Math.max(512, Math.ceil(packed.length / 256)));
  let at = 0;
  return new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(c) {
        if (at >= packed.length) return c.close();
        // The checksum and length at its end go alone, so a stream wrong only there gives all it unpacked.
        const end = at < packed.length - 8 ? Math.min(at + piece, packed.length - 8) : packed.length;
        c.enqueue(packed.slice(at, end));
        at = end;
      },
    },
    { highWaterMark: 0 },
  );
}

/** The reader's refusals as shell errors, with the code the Tauri shell gives the same case. */
export async function archiveCall<T>(path: string, run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (e) {
    if (e instanceof ArchiveError) throw Object.assign(new Error(e.message), { code: e.code, path });
    throw e;
  }
}
