// The line in the pane's head while the page is shown something other than what it wears: a look being tried, the page as
// Look found it, or the window seen by day or night. It says what that is and the keys that keep it or let it go.
import { btn, el } from '../../frame/dom.ts';
import type { LookPainter } from '../paint.ts';
import type { LookCtx } from './context.ts';

export function mountSeeing(painter: LookPainter, ctx: LookCtx): { destroy(): void } {
  const line = el('div', 'marxy-lk-seeing');
  line.setAttribute('role', 'status');
  let said = '';

  function draw(): void {
    const s = ctx.seeing();
    const key = JSON.stringify(s);
    if (key !== said) {
      said = key;
      const parts: (Node | string)[] = [];
      const end = (): HTMLElement => btn('marxy-lk-seeing-key', 'Esc', () => ctx.endSeeing(), 'Back to what the page wears (Esc)');
      if (s?.kind === 'before') parts.push(el('span', '', 'Before: as Look found it'));
      else if (s?.kind === 'look') {
        const id = ctx.tried();
        const wear = btn('marxy-lk-seeing-key', 'l', () => id !== null && ctx.wear(id), `Wear ${s.name} (l)`);
        parts.push(el('span', '', `Seeing ${s.name} ·`), ' ', wear, ' ', el('span', '', 'wears it ·'), ' ', end());
      } else if (s?.kind === 'scheme') parts.push(el('span', '', `Seen by ${s.scheme} ·`), ' ', end());
      // scale: one line of at most seven parts
      line.replaceChildren(...parts);
      line.hidden = s === null;
    }
    // The focused pane's head, before its tools; a pane made again has a head of its own.
    const tools = painter.page().host.querySelector(':scope > .marxy-head > .marxy-ktools');
    if (tools && line.nextElementSibling !== tools) tools.before(line);
  }
  // A press on the line leaves the keys where they are: the looks' cursor is what is being seen.
  line.addEventListener('mousedown', (e) => e.preventDefault());
  const off = ctx.onPaint(draw);
  draw();
  return {
    destroy() {
      off();
      line.remove();
    },
  };
}
