// In a folder that is mostly images (three or more, at least half its entries), each image's row starts with a
// small picture in place of its icon. Pictures are drawn only for rows near the view, a few at a time, and each is kept as a
// bitmap the size of its box, never the whole decoded photo: a folder of thousands opens at once and scrolls without
// holding every photo. An image this system cannot draw shows its extension. Nothing is kept once the column goes.
// Inside a place the webview draws a picture from the shell's served URL; anywhere else the picture's own bytes are read
// on rest (a file of at most 2 MB, the shell's rule for a browsed folder), drawn from them and let go, so no folder is
// served to the webview and a file kept online is never touched.
import { viewerOf } from '@marxy/core/src/kind/registry.ts';
import { extensionOf } from '@marxy/core/src/index-model/paths.ts';
import type { BrowseEntry, ImageFacts } from '@marxy/shell-api';
import { el } from '../frame/dom.ts';
import { rasterPixels } from './picture-gate.ts';

/** What the pictures ask of the shell: an image's facts, and a URL the webview draws it from. */
export interface PictureSource {
  imageFacts(path: string): Promise<ImageFacts | null>;
  fileUrl(path: string): string;
  /** The first `max` bytes of a file directly in a browsed folder; rejects when `signal` aborts. */
  rest(path: string, max: number, signal?: AbortSignal): Promise<Uint8Array>;
}

/** Where a column's pictures come from: the shell's served URLs (a folder in a place) or the files' own bytes read on rest. */
export type PictureHow = 'served' | 'rest';

type FileStat = Pick<BrowseEntry, 'path' | 'isDir' | 'size' | 'mtimeMs'> & { readonly onlineOnly?: boolean };

/** The most the shell reads on rest, and so the biggest file drawn from its bytes. */
const REST_MAX = 2 * 1024 * 1024;
/** Finished pictures a column keeps, so a row that scrolls back is not read again: by count, and for drawings by bytes. */
const KEEP_PICTURES = 300;
const KEEP_DRAWING_BYTES = 8 * 1024 * 1024;

/** What a finished picture is: a small bitmap, a drawing (kept as the object URL its bytes are served from), or nothing to draw. */
type Small = { readonly canvas: HTMLCanvasElement } | { readonly url: string; readonly bytes: number } | null;

/** Where `drawSmall` puts what it makes when no row is waiting for it. */
type Holder = Pick<HTMLElement, 'isConnected'> & { replaceChildren(node: Node): void };

/** Extensions the webview draws itself; the rest wait for the shell to say it can decode them. */
const WEBVIEW_DRAWS = new Set(['png', 'jpg', 'jpeg', 'jfif', 'gif', 'webp', 'avif', 'bmp', 'ico', 'cur', 'svg']);
/** The picture box, in CSS pixels (frame.css `.marxy-ex-pic`). */
const BOX_W = 22;
const BOX_H = 22;
/** Pictures decoding at once: more only queues work for rows a fast scroll has already passed. */
const AT_ONCE = 4;
/**
 * The most pixels a picture is decoded from: a PNG of 30,000 by 30,000 is a few KB on disk and gigabytes decoded. Past
 * it, or when the shell cannot say an image's size from its header, the row shows the extension.
 */
const MAX_PIXELS = 64_000_000;

/** Whether `s` is a file of an image kind. */
export const isImage = (s: FileStat): boolean => !s.isDir && viewerOf(s.path) === 'image';

/** Whether a folder's entries are mostly images, so its rows carry pictures. */
export function isImageFolder(entries: readonly FileStat[]): boolean {
  const images = entries.filter(isImage).length;
  return images >= 3 && images * 2 >= entries.length;
}

/**
 * Draws `src` into `box` as a bitmap no bigger than the box at this screen's density. True when the image itself was
 * put in the box instead (an SVG), so its URL must stay good.
 */
async function drawSmall(src: string, box: Holder, vector: boolean, live: () => boolean): Promise<boolean> {
  const img = new Image();
  img.decoding = 'async';
  img.src = src;
  try {
    await img.decode();
  } catch (e) {
    img.src = '';
    throw e;
  }
  if (!live()) {
    img.src = '';
    return false;
  }
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (vector || !w || !h) {
    // A drawing holds no photo's worth of pixels, and a canvas copy of one can come out blank: the webview scales it.
    img.alt = '';
    if (box.isConnected) box.replaceChildren(img);
    return true;
  }
  const dpr = Math.min(2, Math.max(1, window.devicePixelRatio || 1));
  const scale = Math.min((BOX_W * dpr) / w, (BOX_H * dpr) / h, 1);
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h * scale));
  const canvas = el('canvas');
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    img.src = '';
    throw new Error('no canvas');
  }
  try {
    // Off the main thread where the webview can: a 12-megapixel photo is scaled without a frame's pause.
    const bmp = await createImageBitmap(img, { resizeWidth: cw, resizeHeight: ch, resizeQuality: 'medium' });
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
  } catch {
    ctx.drawImage(img, 0, 0, cw, ch);
  }
  img.src = '';
  if (live()) box.replaceChildren(canvas);
  return false;
}

interface Pending {
  readonly stat: FileStat;
  readonly box: HTMLElement;
}

/**
 * The pictures of one column. `box` makes the small picture a file's row starts with; pictures load as their rows
 * come within a screen of `scroller`'s view. `dispose` stops them all: nothing more is read or drawn.
 */
export function columnPictures(
  shell: PictureSource,
  scroller: Element | null,
  how: PictureHow = 'served',
): { box(stat: FileStat): HTMLElement; dispose(): void } {
  const waiting = new Map<Element, Pending>();
  const near = new Set<Pending>();
  // The reads of the rest path: one for each file, shared by every row waiting on it, and dropped when the last one leaves.
  interface Fetch {
    readonly stop: AbortController;
    readonly waiters: Set<Element>;
    readonly done: Promise<Small | undefined>;
  }
  const fetching = new Map<string, Fetch>();
  const kept = new Map<string, Small>();
  let keptBytes = 0;
  let running = 0;
  let disposed = false;

  const forget = (key: string): void => {
    const s = kept.get(key);
    kept.delete(key);
    if (s && 'url' in s) {
      URL.revokeObjectURL(s.url);
      keptBytes -= s.bytes;
    }
  };
  const keep = (key: string, s: Small): void => {
    kept.set(key, s);
    if (s && 'url' in s) keptBytes += s.bytes;
    for (const old of kept.keys()) {
      if (kept.size <= KEEP_PICTURES && keptBytes <= KEEP_DRAWING_BYTES) break;
      if (old !== key) forget(old);
    }
  };

  /** A row went (scrolled away or rebuilt): a read nobody else waits on stops. */
  const left = (box: Element): void => {
    for (const [key, f] of fetching) {
      if (f.waiters.delete(box) && f.waiters.size === 0) {
        f.stop.abort();
        fetching.delete(key);
      }
    }
  };

  /**
   * Reads one file's bytes on rest and makes its small picture. The shell's read itself cannot be cancelled: an abort
   * drops its answer, and the read runs to its end (at most 2 MB), so a fast scroll can leave a few finishing behind it.
   */
  const produce = async (stat: FileStat, signal: AbortSignal): Promise<Small | undefined> => {
    const ext = extensionOf(stat.path);
    if (!WEBVIEW_DRAWS.has(ext) || stat.size <= 0 || stat.size > REST_MAX) return null;
    let url = '';
    try {
      const bytes = await shell.rest(stat.path, stat.size, signal);
      if (signal.aborted || disposed) return undefined;
      const vector = ext === 'svg';
      if (bytes.length === 0) return null;
      if (!vector) {
        const px = rasterPixels(bytes);
        if (px === null || px > MAX_PIXELS) return null;
      }
      url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: vector ? 'image/svg+xml' : '' }));
      let made: Node | null = null;
      const holder: Holder = { isConnected: true, replaceChildren: (n) => void (made = n) };
      const drawing = await drawSmall(url, holder, vector, () => !signal.aborted && !disposed);
      if (signal.aborted || disposed) return undefined;
      if (drawing) {
        const mine = url;
        url = '';
        return { url: mine, bytes: bytes.length };
      }
      return made ? { canvas: made as HTMLCanvasElement } : null;
    } catch {
      return signal.aborted || disposed ? undefined : null;
    } finally {
      if (url) URL.revokeObjectURL(url);
    }
  };

  /** Puts a finished picture in a row's box: a copy of the bitmap, or the drawing from its kept URL. */
  const place = (box: HTMLElement, ext: string, s: Small): void => {
    if (!box.isConnected) return;
    if (!s) return box.replaceChildren(el('span', 'marxy-ex-ext', ext.toUpperCase() || '?'));
    if ('url' in s) {
      const img = el('img');
      img.alt = '';
      img.src = s.url;
      return box.replaceChildren(img);
    }
    const copy = el('canvas');
    copy.width = s.canvas.width;
    copy.height = s.canvas.height;
    copy.getContext('2d')?.drawImage(s.canvas, 0, 0);
    box.replaceChildren(copy);
  };

  const loadRest = async (p: Pending): Promise<void> => {
    const { stat, box } = p;
    const key = `${stat.path}|${stat.size}|${stat.mtimeMs}`;
    try {
      if (kept.has(key)) {
        const s = kept.get(key) as Small;
        // Most recently used last: the oldest is the one let go.
        kept.delete(key);
        kept.set(key, s);
        return place(box, extensionOf(stat.path), s);
      }
      let f = fetching.get(key);
      if (!f) {
        const stop = new AbortController();
        const made: Fetch = {
          stop,
          waiters: new Set(),
          done: produce(stat, stop.signal).then((s) => {
            if (fetching.get(key) === made) {
              fetching.delete(key);
              if (s !== undefined && !disposed) keep(key, s);
            }
            return s;
          }),
        };
        fetching.set(key, made);
        f = made;
      }
      f.waiters.add(box);
      const s = await f.done;
      f.waiters.delete(box);
      if (s !== undefined && !disposed) place(box, extensionOf(stat.path), kept.get(key) ?? s);
      else if (!disposed && box.isConnected && seen) {
        // Its read was stopped when the row left the view, but the row is still here: ask again when it is seen next.
        waiting.set(box, p);
        seen.unobserve(box);
        seen.observe(box);
        return;
      }
    } finally {
      if (!waiting.has(box)) seen?.unobserve(box);
    }
  };

  const load = async (p: Pending): Promise<void> => {
    if (how === 'rest') return loadRest(p);
    const { stat, box } = p;
    const ext = extensionOf(stat.path);
    const named = (): void => {
      box.replaceChildren(el('span', 'marxy-ex-ext', ext.toUpperCase() || '?'));
    };
    const live = (): boolean => !disposed && box.isConnected;
    const f = await shell.imageFacts(stat.path).catch(() => null);
    if (!live()) return;
    if (f && (/A$|Indexed/.test(f.channels ?? '') || f.format === 'svg')) box.setAttribute('data-marxy-checks', '');
    if (f?.show === 'none') return named();
    const decoded = f?.show === 'decoded';
    if (!WEBVIEW_DRAWS.has(ext) && !decoded) return named();
    const vector = ext === 'svg' || f?.format === 'svg';
    // A drawing is drawn by the webview at the box's size; anything else is decoded whole, so its size is known first.
    if (!vector && (!f || f.width * f.height > MAX_PIXELS || !(f.width > 0))) return named();
    let url = '';
    let kept = false;
    try {
      url = shell.fileUrl(stat.path);
      try {
        kept = await drawSmall(WEBVIEW_DRAWS.has(ext) ? url : `${url}?decoded`, box, vector, live);
      } catch (e) {
        if (!WEBVIEW_DRAWS.has(ext) || !decoded || !live()) throw e;
        kept = await drawSmall(`${url}?decoded`, box, false, live);
      }
    } catch {
      if (live()) named();
    } finally {
      // A blob URL (the browser build) holds a copy of the file: let it go once the small picture is drawn.
      if (!kept && url.startsWith('blob:')) URL.revokeObjectURL(url);
    }
  };

  const pump = (): void => {
    while (!disposed && running < AT_ONCE && near.size > 0) {
      const p = near.values().next().value as Pending;
      near.delete(p);
      waiting.delete(p.box);
      if (how === 'served') seen?.unobserve(p.box);
      running++;
      void load(p).finally(() => {
        running--;
        pump();
      });
    }
  };

  const seen =
    typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(
          (entries) => {
            for (const e of entries) {
              const gone = !e.target.isConnected;
              // A read still going for a row the scroll has passed stops: nothing is read for what is not near.
              if (!e.isIntersecting || gone) left(e.target);
              const p = waiting.get(e.target);
              if (gone) {
                // A row the window dropped: it is watched no longer, whether or not its picture was ever asked for.
                seen?.unobserve(e.target);
                waiting.delete(e.target);
                if (p) near.delete(p);
                continue;
              }
              if (!p) continue;
              if (e.isIntersecting) near.add(p);
              else near.delete(p);
            }
            pump();
          },
          { root: scroller, rootMargin: '400px 0px' },
        )
      : null;

  return {
    box(stat) {
      const box = el('span', 'marxy-ex-pic');
      const ext = extensionOf(stat.path);
      if (!WEBVIEW_DRAWS.has(ext)) box.append(el('span', 'marxy-ex-ext', ext.toUpperCase() || '?'));
      if (disposed) return box;
      const p = { stat, box };
      if (seen) {
        waiting.set(box, p);
        seen.observe(box);
      } else {
        near.add(p);
        queueMicrotask(pump);
      }
      return box;
    },
    dispose() {
      disposed = true;
      for (const f of fetching.values()) f.stop.abort();
      fetching.clear();
      for (const key of [...kept.keys()]) forget(key);
      seen?.disconnect();
      waiting.clear();
      near.clear();
    },
  };
}
