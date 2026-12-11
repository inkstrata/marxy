// A cap on a wait that can hang, and one retry of work that hung. A hosted Windows runner's WebKit now and then
// leaves a page's evaluate unanswered for many minutes (12 to 34 on a page that renders in under 10 s), while the
// other pages go on; uncapped, one such page decides the length of the whole run.

/** A wait that went past its cap. */
export class Hung extends Error {
  constructor(what, ms) {
    super(`${what}: no answer within ${Math.round(ms / 1000)} s`);
    this.name = 'Hung';
  }
}

/** `promise`, or a Hung rejection once `ms` have passed; the timer never keeps the process alive. */
export function capWait(promise, ms, what) {
  let timer;
  const cap = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Hung(what, ms)), ms);
    timer.unref?.();
  });
  return Promise.race([promise, cap]).finally(() => clearTimeout(timer));
}

/**
 * `attempt()`, run again from the start when it throws Hung, up to `tries` times in all. `onHang(error, try)` hears
 * each hang that is retried; the last one is thrown. Any other error is thrown at once.
 */
export async function retryOnHang(attempt, { tries = 2, onHang = () => {} } = {}) {
  for (let i = 1; ; i++) {
    try {
      return await attempt(i);
    } catch (e) {
      if (!(e instanceof Hung) || i >= tries) throw e;
      onHang(e, i);
    }
  }
}

/** `close()`, given at most `ms`: a hung page may never answer its close, and the run goes on without it. */
export async function closeWithin(closable, ms) {
  await capWait(Promise.resolve().then(() => closable.close()), ms, 'close').catch(() => {});
}
