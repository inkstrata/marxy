// Idle-time chunks for the paragraphs outside the viewport.
// WebKitGTK has no requestIdleCallback, so the fallback is a task with an 8 ms budget. The task is a timer here, since the
// package takes nothing from an app; the app passes `yieldTask` (its `yieldToMain`, the one owner of giving the event
// loop back) and the fallback runs on that.

/**
 * A chunk of work: `remaining` is the milliseconds left in its chunk; `idle`, where the engine says, is what is left of the
 * engine's own idle period (`requestIdleCallback`), which work that may run past the chunk keeps to.
 */
export type Work = (remaining: () => number, idle?: () => number) => void;

export interface Scheduler {
  /** Runs `work` later. */
  schedule(work: Work): void;
  /**
   * Runs `work` as `schedule` would, but no sooner than `ms` from now. Optional: the typesetter waits
   * only on a scheduler that has it, so a test's scheduler that runs work when it is told keeps doing so.
   */
  after?(ms: number, work: Work): void;
}

const CHUNK_MS = 8;

export interface IdleSchedulerOptions {
  /** Resolves in a task of its own: where there is no `requestIdleCallback`, a chunk starts there. Default: a timer. */
  readonly yieldTask?: () => Promise<void>;
}

export function idleScheduler(opts: IdleSchedulerOptions = {}): Scheduler {
  const idle = (globalThis as { requestIdleCallback?: (cb: (d: { timeRemaining(): number }) => void) => number }).requestIdleCallback;
  return {
    schedule(work) {
      if (idle !== undefined) {
        idle((d) => work(() => Math.min(d.timeRemaining(), CHUNK_MS), () => d.timeRemaining()));
        return;
      }
      const run = (): void => {
        const start = performance.now();
        work(() => CHUNK_MS - (performance.now() - start));
      };
      if (opts.yieldTask !== undefined) void opts.yieldTask().then(run);
      else setTimeout(run, 0);
    },
    after(ms, work) {
      setTimeout(() => this.schedule(work), ms);
    },
  };
}

/** Runs everything at once, for tests and for the measurement harness. */
export function immediateScheduler(): Scheduler {
  return { schedule: (work) => work(() => Number.POSITIVE_INFINITY) };
}
