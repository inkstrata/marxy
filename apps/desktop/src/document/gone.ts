// When a page says its file is gone from disk, and what it says of a new file with the same bytes. The one owner, for a page of
// text (`live-reload.ts`) and a viewer's (`open-viewer.ts`).
//
// The folder's own watch says "removed" for a file that moved to another folder, and an editor may take the name away and give
// it back. So the page waits a moment, lets every rename heard meanwhile be followed, and looks at the disk: what it says then
// is not taken back a moment later. What must not wait (the text kept for a crash) is told at once by the callers.

/** A file offered in place of the one gone: its path, and what the notice calls it. */
export interface NewPlace {
  readonly path: string;
  readonly name: string;
}

export interface GoneDeps {
  /** The file the page is on; null once it has none. */
  path(): string | null;
  /** Whether the disk has a file at `path`. */
  exists(path: string): Promise<boolean>;
  /** The page's queue: opens, reloads and follows, one at a time. */
  serially<T>(fn: () => Promise<T>): Promise<T>;
  /** Settles once every rename the window's watches heard so far is followed or left (`files/heard.ts`); it waits on the page's queue. */
  followed?(): Promise<void>;
  /** The one new file with the bytes of `path`, gone at `since` (`performance.now`), or null (`files/arrived.ts`). */
  same?(path: string, since: number): Promise<NewPlace | null>;
  /** `cb` is called when `same` may answer otherwise. */
  onArrival?(cb: () => void): () => void;
  /** Says it in every pane that shows the page; again when `place` is another. */
  say(place: NewPlace | null): void;
  /** The file is there after all: it is read as any change is. Called on the queue. */
  back(path: string): Promise<void>;
  /** How long the page waits; `GONE_AFTER_MS` unless a test says otherwise. */
  readonly afterMs?: number;
}

export interface Gone {
  /** The page's file was said, or found, to be gone. */
  lost(): void;
  /** The disk has the file again, the page went to another, or it closed: nothing is waited for or offered any more. */
  over(): void;
  /** When the file went, by `performance.now`; null while it is not gone. */
  since(): number | null;
  /** The new file offered is looked at again, and the notice put right. */
  look(): void;
}

/**
 * How long a file is missing before its page says so. A folder's watch gathers what it hears for 50 ms, the project's joins the
 * two names of a move across two such batches, and `files/heard.ts` looks at the old name for 100 ms more before it follows.
 */
export const GONE_AFTER_MS = 500;

export function createGone(d: GoneDeps): Gone {
  interface Loss {
    readonly path: string;
    readonly since: number;
    /** What the notice offers now; undefined while nothing was said. */
    said: NewPlace | null | undefined;
    timer: ReturnType<typeof setTimeout> | null;
    off: (() => void) | undefined;
    looking: boolean;
    again: boolean;
  }
  let now: Loss | null = null;

  const over = (): void => {
    if (now === null) return;
    if (now.timer !== null) clearTimeout(now.timer);
    now.off?.();
    now = null;
  };

  async function lookOnce(loss: Loss): Promise<void> {
    // Not on the queue: a rename being followed needs it.
    await d.followed?.();
    const place = (await d.same?.(loss.path, loss.since)) ?? null;
    await d.serially(async () => {
      if (now !== loss) return;
      if (d.path() !== loss.path) return over();
      if (await d.exists(loss.path)) {
        over();
        return d.back(loss.path);
      }
      if (now !== loss || (loss.said !== undefined && loss.said?.path === place?.path)) return;
      loss.said = place;
      d.say(place);
    });
  }

  /** One look at a time; asked for during one, another follows it. */
  async function look(loss: Loss): Promise<void> {
    if (loss.looking) {
      loss.again = true;
      return;
    }
    loss.looking = true;
    try {
      do {
        loss.again = false;
        await lookOnce(loss);
      } while (loss.again && now === loss);
    } catch (e) {
      console.warn(`marxy: whether ${loss.path} is gone could not be told: ${String(e)}`);
    } finally {
      loss.looking = false;
    }
  }

  return {
    lost() {
      const path = d.path();
      if (path === null) return over();
      if (now?.path === path) {
        if (now.timer !== null) return;
        // Said before; a pane that shows the page since has not heard it.
        now.said = undefined;
        return void look(now);
      }
      over();
      const loss: Loss = { path, since: performance.now(), said: undefined, timer: null, off: undefined, looking: false, again: false };
      loss.timer = setTimeout(() => {
        loss.timer = null;
        void look(loss);
      }, d.afterMs ?? GONE_AFTER_MS);
      loss.off = d.onArrival?.(() => {
        if (loss.timer === null) void look(loss);
      });
      now = loss;
    },
    over,
    since: () => now?.since ?? null,
    look: () => {
      if (now !== null && now.timer === null) void look(now);
    },
  };
}
