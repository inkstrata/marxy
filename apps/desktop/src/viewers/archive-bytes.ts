// Core's archive reader run in the page, over bytes the page holds: the memory shell's archives, and an archive held in
// memory as an entry of another in either shell. Light: no stand-ins, nothing of the demo.
import { ARCHIVE_LIMITS, ArchiveError, crc32, ENTRY_CAP, InflateStopped, type ArchiveLimits } from '@marxy/core/src/viewer/archive-read.ts';

/**
 * The reader's limits in the page. A whole gzip stream (a tar.gz) is inflated for its listing, so the walk stops at 256 MB,
 * where the Rust shell walks 1 GB; `boundedInflate` reads its gzip cap from here, so the two cannot disagree.
 */
export const PAGE_ARCHIVE_LIMITS: ArchiveLimits = { ...ARCHIVE_LIMITS, stream: 256 * 1024 * 1024 };

/** Members one gzip stream may have here: `bgzip` writes one for each 64 KB, so 256 MB of tar is about 4,000. */
const MEMBERS_MAX = 10_000;
/** Places a piece is ended early because a member seems to begin there. */
const CUTS_MAX = 20_000;
/** A piece this small unpacks to less than one of the page's chunks, so none of it is lost when the stream fails in it. */
const FINEST = 32;

/**
 * Inflates in the page, stopping one byte past what the caller may hold (an entry's 16 MB, a listing's stream), so a bomb
 * never fills memory: the reader sees the extra byte and refuses. A head's `limit` stops it sooner. A gzip stream that
 * is cut or damaged throws `InflateStopped` with what it gave before.
 */
export async function boundedInflate(packed: Uint8Array, format: 'deflate-raw' | 'deflate' | 'gzip', limit?: number): Promise<Uint8Array> {
  const cap = Math.min(limit ?? Number.POSITIVE_INFINITY, (format === 'gzip' ? PAGE_ARCHIVE_LIMITS.stream : ENTRY_CAP) + 1);
  if (format === 'gzip') return gunzip(packed, cap);
  const got = await drain(new Blob([packed.slice()]).stream(), format, cap);
  if (got.failed) throw got.error;
  return joined(got.parts, got.n);
}

/**
 * Every member of a gzip file, one after another, as `gzip -d` and the Rust reader take them. The page's stream takes one
 * member and fails on whatever follows it, saying no more than that it failed: what it gave is checked against the length
 * and checksum a member ends with, so what follows a whole member (another one, zeros, a newline) is told from damage.
 */
async function gunzip(packed: Uint8Array, cap: number): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let n = 0;
  let from = 0;
  let pad = packed.length;
  while (pad > 0 && (packed[pad - 1] === 0 || packed[pad - 1] === 0x0a || packed[pad - 1] === 0x0d)) pad--;
  const plan: Plan = { pad, cuts: CUTS_MAX };
  for (let members = 0; members < MEMBERS_MAX; members++) {
    const got = await member(packed, from, cap - n, plan);
    parts.push(got.out);
    n += got.out.length;
    if (got.end === null) throw new InflateStopped(joined(parts, n));
    // Anything but another member is padding.
    if (n >= cap || packed[got.end] !== 0x1f) return joined(parts, n);
    from = got.end;
  }
  // Neither cut nor damaged, and not read here.
  throw new Error('too many gzip members');
}

/** The member at `from`: what it unpacks to, at most `room`, and where it ends; `end` is null where it is cut or damaged. */
async function member(packed: Uint8Array, from: number, room: number, plan: Plan): Promise<{ out: Uint8Array; end: number | null }> {
  let fine: Fine | null = null;
  for (;;) {
    const fed: number[] = [];
    const got = await drain(inPieces(packed, from, fine, plan, fed), 'gzip', room);
    const out = joined(got.parts, got.n);
    if (!got.failed) return { out, end: packed.length };
    const end = endOfMember(packed, from, fed.at(-1) ?? from, out);
    // A failure takes with it what its own piece had unpacked: that piece, and one already asked for, go again in smaller ones.
    const back: number = fed.at(-3) ?? from;
    const size: number = (fed.at(-1) ?? from) - back;
    if (end !== null || size <= FINEST * 2) return { out, end };
    fine = { from: back, to: back + size, piece: Math.max(FINEST, Math.ceil(size / 256)) };
  }
}

/** Where the member at `from` that unpacked to `out` ends, as its own last eight bytes (checksum, length) say; null when none before `to` do. */
function endOfMember(packed: Uint8Array, from: number, to: number, out: Uint8Array): number | null {
  const length = out.length >>> 0;
  let sum: number | null = null;
  // Nothing unpacked matches any eight zeros: only an empty member's own place is looked at.
  const last = Math.min(to, packed.length, out.length === 0 ? from + 64 : to);
  for (let end = from + 20; end <= last; end++) {
    if (packed[end - 4] !== (length & 0xff) || u32(packed, end - 4) !== length) continue;
    sum ??= crc32(out) >>> 0;
    if (u32(packed, end - 8) === sum) return end;
  }
  return null;
}

const u32 = (b: Uint8Array, at: number): number => (b[at]! | (b[at + 1]! << 8) | (b[at + 2]! << 16) | (b[at + 3]! << 24)) >>> 0;

/** What a stream of `format` gives, up to `cap`: `failed` where it stopped short of its end. */
async function drain(source: ReadableStream<Uint8Array<ArrayBuffer>>, format: CompressionFormat, cap: number): Promise<{ parts: Uint8Array[]; n: number; failed: boolean; error: unknown }> {
  const reader = source.pipeThrough(new DecompressionStream(format)).getReader();
  const parts: Uint8Array[] = [];
  let n = 0;
  while (n < cap) {
    let got: ReadableStreamReadResult<Uint8Array>;
    try {
      got = await reader.read();
    } catch (error) {
      return { parts, n, failed: true, error };
    }
    if (got.done) return { parts, n, failed: false, error: null };
    // Never kept past the cap: `n` is what the parts hold.
    const part = got.value.length > cap - n ? got.value.slice(0, cap - n) : got.value;
    parts.push(part);
    n += part.length;
  }
  await reader.cancel().catch(() => {});
  return { parts, n, failed: false, error: null };
}

function joined(parts: readonly Uint8Array[], n: number): Uint8Array {
  if (parts.length === 1) return parts[0]!;
  const out = new Uint8Array(n);
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out;
}

/** What holds for the whole file: where the padding at its end begins, and how many more pieces may be ended early. */
interface Plan {
  readonly pad: number;
  cuts: number;
}

/** The stretch handed on in smaller pieces, once a stream failed in it. */
interface Fine {
  readonly from: number;
  readonly to: number;
  readonly piece: number;
}

/**
 * `packed` from `from`, a piece at a time as each is asked for: 64 KB, less for a small file. A piece ends where the
 * padding at the file's end begins, before the last eight bytes, and where another member seems to begin, so a stream that
 * ends there has given all it unpacked. `fed` gets where each piece ended.
 */
function inPieces(packed: Uint8Array, from: number, fine: Fine | null, plan: Plan, fed: number[]): ReadableStream<Uint8Array<ArrayBuffer>> {
  const piece = Math.min(64 * 1024, Math.max(512, Math.ceil((packed.length - from) / 256)));
  // The last eight bytes of a member may themselves end in zeros.
  const edges = [plan.pad, plan.pad + 8, packed.length - 8, ...(fine ? [fine.from, fine.to] : [])];
  let at = from;
  return new ReadableStream<Uint8Array<ArrayBuffer>>(
    {
      pull(c) {
        if (at >= packed.length) return c.close();
        const size = fine && at >= fine.from && at < fine.to ? fine.piece : piece;
        let end = Math.min(at + size, packed.length);
        for (const e of edges) if (e > at && e < end) end = e;
        if (plan.cuts > 0) {
          const next = nextMember(packed, at + 1, end);
          if (next < end) {
            plan.cuts--;
            end = next;
          }
        }
        c.enqueue(packed.slice(at, end));
        at = end;
        fed.push(end);
      },
    },
    { highWaterMark: 0 },
  );
}

/** Where a gzip member seems to begin in `packed` from `at` to `to`; `to` when none does. */
function nextMember(packed: Uint8Array, at: number, to: number): number {
  const here = packed.subarray(0, to);
  for (let i = here.indexOf(0x1f, at); i >= 0; i = here.indexOf(0x1f, i + 1)) if (packed[i + 1] === 0x8b && packed[i + 2] === 8) return i;
  return to;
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
