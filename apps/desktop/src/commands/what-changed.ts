// "What changed": one key that marks what another program changed in the open file where it stands on the page, goes from
// one change to the next, and puts the marks away after the last. What it is compared with is `since/since.ts`; the
// marks are `since/marks.ts`; the page of two sides is `compare.since-reload` (compare.ts), one step further on.
import { elementsAt } from '../since/elements.ts';
import { drawnBefore, marksOn } from '../since/marks.ts';
import type { SincePlace } from '../since/since.ts';
import { rangeAttr } from '../depths/dress.ts';
import { commandKeyText } from '../frame/branch-info.ts';
import { landAt } from '../line/go.ts';
import { linesViewIn } from '../view/reading-lines.ts';
import { appHandle } from './app-handle.ts';
import { showSinceLastSeen } from './compare.ts';
import { asTyped } from './edits.ts';
import type { AppContext, Command } from './registry.ts';

export const NEXT_CHANGE = 'changed.next';

/** What a press says when there is nothing to walk through. Each names the way on, where there is one. */
const WORDS = {
  none: 'Nothing has changed on disk since you opened this file',
  spacing: 'Only line endings or blank lines changed on disk',
  whole: 'Nearly every line of this file is new',
  large: 'This file changed on disk, and is too large to say where',
  memory: 'This file changed on disk while you were away, and its earlier text is no longer held to say where',
  incomparable: 'This file changed on disk in too many places to mark',
} as const;

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "changed", "4 lines added", "1 line taken out": what a place is, as the head and a screen reader say it. */
export function placeWords(place: Pick<SincePlace, 'kind' | 'added' | 'removed'>): string {
  if (place.kind === 'removed') return `${plural(place.removed, 'line')} taken out`;
  return place.kind === 'added' ? `${plural(place.added, 'line')} added` : 'changed';
}


/**
 * Brings `place` into the reader's view with the cursor on its part, scrolling only when it is not wholly in it. False when
 * the page draws nothing for it (a comment, a link's definition).
 */
async function goTo(place: SincePlace): Promise<boolean> {
  const handle = appHandle();
  const pane = handle?.panes().focused;
  const store = pane?.content.store();
  if (!handle || !pane || !store) return true;
  const { bytes } = (await asTyped(store)).buffer;
  // What was taken out at the end of the file has nothing after it: its place is the last part.
  let byte = Math.min(place.start, Math.max(0, bytes.length - 1));
  while (byte > 0 && place.start >= bytes.length && bytes[byte]! <= 0x20) byte--;
  const lines = linesViewIn(pane.article);
  lines?.ensureThrough(byte);
  if (!marksOn(pane)) {
    await landAt(byte);
    return true;
  }
  pane.view.mountThrough(byte);
  const range = { start: byte, end: Math.max(byte + 1, place.end) };
  // The part the first bar stands beside: a word changed in a list's item puts the cursor on the item.
  // A note is drawn after the rest of the page, wherever it is written.
  if (!lines && elementsAt(pane.article, range, bytes).length === 0) pane.view.mountThrough(bytes.length);
  // Taken out before text the page does not show: the mark stands under the last part before it, and so does the cursor.
  const partsOf = (): { readonly parts: readonly HTMLElement[]; readonly under: boolean } => {
    const parts = elementsAt(pane.article, range, bytes);
    const before = parts.length === 0 && !lines && place.kind === 'removed' ? drawnBefore(pane.article, byte) : null;
    return before ? { parts: [before], under: true } : { parts, under: false };
  };
  const part = partsOf().parts[0];
  const own = part ? rangeAttr(part) : null;
  if (!own || !(await landAt(own.start, own.end - own.start))) await landAt(byte);
  const { parts: found, under } = partsOf();
  const last = found[found.length - 1]?.getBoundingClientRect();
  const first = under && last ? new DOMRect(last.left, last.bottom, last.width, 0) : found[0]?.getBoundingClientRect();
  if (!first || !last) {
    lines?.showByte(byte);
    return lines !== null;
  }
  const { scroller } = pane.view;
  const whole = scroller === document.documentElement;
  const head = pane.host.querySelector(':scope > .marxy-head')?.getBoundingClientRect().bottom ?? 0;
  const top = Math.max(head, whole ? 0 : scroller.getBoundingClientRect().top) + EDGE;
  const foot = (whole ? window.innerHeight : scroller.getBoundingClientRect().bottom) - FOOT;
  if (first.top >= top && last.bottom <= foot) return true;
  // A place taller than the view starts at its top; any other sits a third of the way down, with what led to it above.
  const room = foot - top;
  const at = last.bottom - first.top > room * 0.6 ? top : top + room / 3;
  if (first.top >= top && first.top <= at) return true;
  scroller.scrollTop += first.top - at;
  return true;
}
/** Kept clear at the top of the view, and at its foot, where the verb bar floats. */
const EDGE = 12;
const FOOT = 84;

export function whatChangedCommands(): readonly Command[] {
  return [
    {
      id: NEXT_CHANGE,
      title: 'What changed on disk: mark it, then go to the next change',
      key: 'w',
      group: 'document',
      when: (ctx) => ctx.document !== null && ctx.document !== undefined && ctx.document.snapshot().disk !== null,
      async run(ctx) {
        const handle = appHandle();
        const pane = handle?.panes().focused;
        const path = pane?.path() ?? null;
        if (!handle || !pane || path === null) return;
        const { since } = handle.panes();
        // Typed Source moves the places: folded before one is picked, or the caret lands short of it.
        const store = pane.content.store();
        if (store) await asTyped(store);
        // A page that is not Marxy's own setting (an HTML page, a table grid) has no blocks to mark: both sides, at once.
        if (pane.view.mode === 'rendered' && !marksOn(pane)) {
          if (since.of(path)?.base) return showSinceLastSeen(ctx);
        }
        const step = since.step(path, pane.view.position().byteOffset);
        if (step.kind === 'place') {
          if (!(await goTo(step.place))) ctx.showNotice(`This change is in text the page does not show · ${commandKeyText(handle.keymap(), 'compare.since-reload')} shows both sides`, { transient: true });
        } else if (step.kind !== 'end') {
          const both = step.kind === 'whole' ? ` · ${commandKeyText(handle.keymap(), 'compare.since-reload')} shows both sides` : '';
          ctx.showNotice(`${WORDS[step.kind]}${both}`, { transient: true });
        }
      },
    },
    {
      id: 'changed.put-away',
      title: 'Put the marks of what changed away',
      group: 'document',
      when: (ctx) => shownAt(ctx) !== null,
      async run() {
        putMarksAway();
      },
    },
  ];
}

const shownAt = (ctx: AppContext): number | null => {
  const path = ctx.document?.snapshot().path;
  return path === undefined ? null : (appHandle()?.panes().since?.of(path)?.at ?? null);
};

/** Whether the focused pane's file has its marks up. */
export function marksUp(): boolean {
  const panes = appHandle()?.panes?.();
  const path = panes?.focused?.path() ?? null;
  return path !== null && (panes?.since?.of(path)?.at ?? null) !== null;
}

/** Escape with the marks up puts them away (selection.clear's key). True when it did. */
export function putMarksAway(): boolean {
  const panes = appHandle()?.panes?.();
  const path = panes?.focused?.path() ?? null;
  return path !== null && (panes?.since?.putAway(path) ?? false);
}
