// Before, held: the page as Look found it for as long as `b` (or the Before button) is down, and back when it is let go,
// wherever that happens. A press on the button that is no hold (the keyboard's, a screen reader's) leaves it on until the
// next, or Esc.
import type { LookCtx } from './context.ts';

/** `b` went down: Before until it comes up, or the window loses the keyboard with it still down. */
export function holdBefore(ctx: LookCtx, e: KeyboardEvent): void {
  if (e.repeat) return;
  ctx.before(true);
  const held = new AbortController();
  const up = (): void => {
    held.abort();
    ctx.before(false);
  };
  addEventListener('keyup', (k) => k.code === e.code && up(), { capture: true, signal: held.signal });
  addEventListener('blur', up, { signal: held.signal });
}

/** Makes `b` a button the pointer holds; a click that was no press of the pointer's turns it on, and off again. */
export function beforeButton(b: HTMLButtonElement, ctx: LookCtx): void {
  let pressed = false;
  b.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    pressed = true;
    ctx.before(true);
    const held = new AbortController();
    const up = (): void => {
      held.abort();
      ctx.before(false);
      // The click that ends this press comes next: it is the press's own, not another.
      setTimeout(() => (pressed = false), 0);
    };
    addEventListener('pointerup', up, { capture: true, signal: held.signal });
    addEventListener('pointercancel', up, { capture: true, signal: held.signal });
    addEventListener('blur', up, { signal: held.signal });
  });
  b.addEventListener('click', () => {
    if (!pressed) ctx.before(!ctx.isBefore());
  });
}
