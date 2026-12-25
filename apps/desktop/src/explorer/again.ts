// When the folders on the column page are looked at again: on a slow beat while the window is in front, and as it comes
// back to the front. No watch: on Windows an open watch of a folder refuses every rename of a folder above it, by any
// program, so a reader who only looks at a folder would lock its parents. A look holds a folder for a moment instead.

/** The time between two looks while the window is in front. */
export const BEAT_MS = 2000;
/** A look that took long is followed by a rest this many times as long, up to `LONGEST_MS`: a slow disk is not kept busy. */
const REST_TIMES = 10;
const LONGEST_MS = 30_000;

export const restAfter = (tookMs: number): number => Math.min(LONGEST_MS, Math.max(BEAT_MS, tookMs * REST_TIMES));

/**
 * Runs `look` on the beat and when `win` comes to the front (`front` true), one at a time, until `signal` aborts. While
 * another window is in front nothing is looked at.
 */
export function lookAgain(win: Window, look: (front: boolean) => Promise<void>, signal: AbortSignal): void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let looking = false;
  const run = async (front: boolean): Promise<void> => {
    if (looking || signal.aborted) return;
    clearTimeout(timer);
    looking = true;
    const from = performance.now();
    if (win.document.hasFocus()) await look(front).catch((e: unknown) => console.warn(`marxy: a folder was not looked at again: ${String(e)}`));
    looking = false;
    if (!signal.aborted) timer = setTimeout(() => void run(false), restAfter(performance.now() - from));
  };
  win.addEventListener('focus', () => void run(true), { signal });
  signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
  timer = setTimeout(() => void run(false), BEAT_MS);
}
