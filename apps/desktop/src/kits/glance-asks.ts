// What the glance does with being asked again while a file is still opening: shows and closes run one after the other, and of
// the shows still waiting only the last runs. The reader who rests on four files while a slow one opens gets the fourth, and
// the two passed over are never read; the reader who comes back to the slow one keeps it.

export interface GlanceAsks {
  /**
   * Runs `work`, which shows `path`, in its turn. True without running it when something was asked since (a later file, a
   * close) or when `path` is on screen by then. Asked again while its show is the last one waiting or under way, it is that
   * show. The answer is `work`'s own otherwise, a failure included.
   */
  show(path: string, work: () => Promise<boolean>): Promise<boolean>;
  /** Runs `work`, which gives the Side back, in its turn; a show that waits before it does not run. */
  close(work: () => Promise<void>): Promise<void>;
}

/** `onScreen`: whether the glance shows `path` now, asked only while no show or close is under way. */
export function glanceAsks(onScreen: (path: string) => boolean): GlanceAsks {
  let queue: Promise<unknown> = Promise.resolve();
  const after = <T>(work: () => Promise<T>): Promise<T> => {
    const run = queue.then(work);
    queue = run.catch(() => undefined);
    return run;
  };
  /** The file last asked for, until its show has ended or a close was asked for. */
  let last: { readonly path: string; done: Promise<boolean> } | null = null;

  return {
    show(path, work) {
      if (last?.path === path) return last.done;
      const ask = { path, done: Promise.resolve(true) };
      last = ask;
      ask.done = after(async () => {
        if (last !== ask) return true;
        try {
          return onScreen(path) || (await work());
        } finally {
          if (last === ask) last = null;
        }
      });
      return ask.done;
    },
    close(work) {
      last = null;
      return after(work);
    },
  };
}
