// The pictures drawn in an archive's plan: an image entry up to 4 MB is unpacked into memory, drawn small onto a canvas
// and let go, two at a time.
import { magicOf } from '@marxy/core/src/viewer/bytes.ts';
import type { ArchiveListing } from '@marxy/shell-api';
import type { AppShell } from '../app-types.ts';
import { el } from '../frame/dom.ts';

/** A picture is drawn in the plan from bytes up to this size, two at a time. */
const PICTURE_CAP = 4 * 1024 * 1024;
const PICTURES_AT_ONCE = 2;
/** The longest side a picture is kept at once drawn small. */
const PICTURE_SIDE = 320;

const PICTURE_TYPES: Readonly<Record<string, string>> = { PNG: 'image/png', JPEG: 'image/jpeg', GIF: 'image/gif', WebP: 'image/webp', BMP: 'image/bmp', ICO: 'image/x-icon', AVIF: 'image/avif' };

export interface Pictures {
  get(index: number): HTMLCanvasElement | undefined;
  want(index: number): void;
  destroy(): void;
}

export function createPictures(d: {
  readonly shell: AppShell;
  readonly path: string;
  readonly listing: ArchiveListing;
  readonly alive: () => boolean;
  /** A picture is drawn: the plan puts it in its cell. */
  readonly drawn: (index: number, canvas: HTMLCanvasElement) => void;
}): Pictures {
  const { shell, path, listing } = d;
  const pictures = new Map<number, HTMLCanvasElement>();
  const queue: number[] = [];
  const asked = new Set<number>();
  let running = 0;
  const urls = new Set<string>();

  function want(index: number): void {
    const e = listing.entries[index];
    if (!e || asked.has(index) || pictures.has(index) || e.encrypted || e.size === null || e.size > PICTURE_CAP) return;
    asked.add(index);
    queue.push(index);
    pump();
  }

  function pump(): void {
    while (running < PICTURES_AT_ONCE && queue.length > 0 && d.alive()) {
      // scale: one entry per plan cell, and the plan is capped in cells
      const index = queue.shift()!;
      running++;
      void draw(index).finally(() => {
        running--;
        pump();
      });
    }
  }

  /** Unpacked into memory, drawn small onto a canvas, and the bytes and their URL let go. */
  async function draw(index: number): Promise<void> {
    const e = listing.entries[index]!;
    let bytes: Uint8Array | null = await shell.readArchiveEntry(path, index, e.path).catch(() => null);
    if (!bytes || !d.alive()) return;
    const svg = /\.svg$/i.test(e.path);
    const type = svg ? 'image/svg+xml' : PICTURE_TYPES[magicOf(bytes)?.format ?? ''];
    if (!type) return;
    const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
    bytes = null;
    urls.add(url);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      if (!d.alive()) return;
      const w = img.naturalWidth || PICTURE_SIDE;
      const h = img.naturalHeight || PICTURE_SIDE;
      const k = Math.min(1, PICTURE_SIDE / Math.max(w, h));
      const canvas = el('canvas', 'marxy-arch-pic');
      canvas.width = Math.max(1, Math.round(w * k));
      canvas.height = Math.max(1, Math.round(h * k));
      canvas.getContext('2d')?.drawImage(img, 0, 0, canvas.width, canvas.height);
      pictures.set(index, canvas);
      d.drawn(index, canvas);
    } catch {
      // A picture the webview cannot draw keeps its name in the plan.
    } finally {
      URL.revokeObjectURL(url);
      urls.delete(url);
    }
  }

  return {
    get: (index) => pictures.get(index),
    want,
    destroy() {
      for (const url of urls) URL.revokeObjectURL(url);
      urls.clear();
      pictures.clear();
    },
  };
}
