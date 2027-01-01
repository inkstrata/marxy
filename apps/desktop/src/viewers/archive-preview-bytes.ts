// The bytes behind an archive's preview: an entry read for it (its beginning when it is text, all of it when it is not and
// fits) and held in the preview pool, so a second look and an Open read nothing again.
import { ENTRY_OPEN_CAP } from '@marxy/core/src/viewer/archive.ts';
import type { EntryReading } from '@marxy/core/src/viewer/archive-reading.ts';
import { magicOf } from '@marxy/core/src/viewer/bytes.ts';
import { FILE_TYPES } from '@marxy/core/src/kind/registry.ts';
import type { ArchiveEntry } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import { heldEntry, holdPreview } from '../document/entries.ts';

/** A text entry's preview reads its beginning, this much; a kind read from bytes is read whole, up to ENTRY_OPEN_CAP. */
const PREVIEW_TEXT = 256 * 1024;
/** What a text entry's reading says it is, when no registry row names it. */
const TEXT_LABELS = new Set(['plain text', 'a log', 'text, set as written', 'empty']);

/** Bytes that begin as text: no format's magic, no NUL. */
const textHead = (b: Uint8Array): boolean => magicOf(b.subarray(0, 8192)) === null && !b.subarray(0, 8192).includes(0);

export interface PreviewPooled {
  readonly path: string;
  readonly whole: boolean;
  /** How many bytes are held: the entry's size, when it is whole. */
  readonly bytes: number;
}

export interface PreviewBytes {
  /** The entry's bytes for its preview: from the pool when held, else read and pooled; a string is why it could not be. */
  bytes(e: ArchiveEntry): Promise<PreviewPooled | string>;
  /** What the pool holds for an entry, if it was read for the preview. */
  pooled(index: number): PreviewPooled | undefined;
}

export function createPreviewBytes(d: { readonly shell: AppShell; readonly path: string; readonly readingOf: (e: ArchiveEntry) => EntryReading }): PreviewBytes {
  const { shell, path } = d;
  /** Entries read for the preview, by index: their path in the preview pool, and whether all of each is held. */
  const pooled = new Map<number, PreviewPooled>();

  /** Whether an entry reads as text, by what its reading says so far: its beginning then is all a preview reads. */
  function textish(e: ArchiveEntry): boolean {
    const r = d.readingOf(e);
    if (r.encrypted) return false;
    if (r.row === null) return TEXT_LABELS.has(r.label);
    return FILE_TYPES.find((t) => t.id === r.row)?.kind !== 'binary';
  }

  async function bytesOf(e: ArchiveEntry): Promise<PreviewPooled | string> {
    const got = pooled.get(e.index);
    if (got && heldEntry(got.path)) return got;
    pooled.delete(e.index);
    // A size not said is no reason to stop at the beginning: the shell itself reads no further than the cap.
    const unsaid = e.size === null;
    const fits = unsaid || e.size <= ENTRY_OPEN_CAP;
    const readWhole = async (): Promise<Uint8Array | null> => {
      try {
        return await shell.readArchiveEntry(path, e.index, e.path);
      } catch (err) {
        // Past the cap after all: its beginning is shown, as for an entry whose size said so.
        if (unsaid && (err as { code?: string }).code === 'refused') return null;
        throw err;
      }
    };
    let bytes: Uint8Array;
    let whole: boolean;
    try {
      const all = !textish(e) && fits ? await readWhole() : null;
      if (all) {
        bytes = all;
        whole = true;
      } else {
        const [h] = await shell.readArchiveHeads(path, [{ index: e.index, name: e.path }], PREVIEW_TEXT);
        if (!h) return 'It was not read.';
        if (h.refused) return h.refused;
        bytes = h.bytes;
        whole = h.whole;
        // Its beginning says it is not text after all: a picture or a PDF is not read by its beginning, so all of it.
        if (!whole && fits && !textHead(h.bytes)) {
          const rest = await readWhole();
          if (rest) {
            bytes = rest;
            whole = true;
          }
        }
      }
    } catch (err) {
      return err instanceof Error ? err.message : String(err);
    }
    const mtimeMs = e.mtime ? Date.parse(e.mtime) : Number.NaN;
    const held = holdPreview({ archive: path, name: e.path, index: e.index, bytes, mtimeMs: Number.isNaN(mtimeMs) ? null : mtimeMs, ...(whole ? {} : { size: e.size ?? bytes.length }) });
    const kept = { path: held.path, whole, bytes: bytes.length };
    pooled.set(e.index, kept);
    return kept;
  }

  return { bytes: bytesOf, pooled: (index) => pooled.get(index) };
}
