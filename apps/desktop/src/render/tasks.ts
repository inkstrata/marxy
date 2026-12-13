// Task checkbox post-pass. A click is an operation: it applies through the open document's
// store, whose subscribers re-render the page.
import { textOf } from '@marxy/core';
import { toggleTask } from '@marxy/core/src/operations/toggle-task.ts';
import { nodeFor } from './post.ts';
import type { AppContext } from '../commands/registry.ts';
import { apply } from '../selection/apply.ts';
import { notify } from '../notices/index.ts';

const WIRED = new WeakSet<HTMLElement>();

/** Whether `article` has the task click installed; the test harness reads it (harness/test-hooks.ts). */
export function taskMarkersInstalled(article: HTMLElement): boolean {
  return WIRED.has(article);
}

/**
 * The task click, on `article`, once. `context` is read at click time: the open document is its store's
 * snapshot then. The toggle carries `pageVersion()`, the store version the page clicked on was set from
 * (the selection's), else that snapshot's version. Returns what
 * takes it off again, so the article's next view can install its own; a second install while
 * one is on is a no-op, and so is its undo.
 */
export function installTaskMarkers(
  article: HTMLElement,
  context: () => AppContext,
  pageVersion?: () => number | undefined,
): () => void {
  if (WIRED.has(article)) return () => {};
  WIRED.add(article);
  const onClick = (ev: MouseEvent): void => {
    const box = taskBoxFor(ev, article);
    if (!box) return;
    const carrier = box.closest('[data-marxy-s]');
    if (!carrier) return;
    const base = context();
    const snap = base.document?.snapshot();
    if (!snap) return;
    const resolved = nodeFor(snap.nodeMap, carrier);
    if (!resolved || resolved.type !== 'taskMarker') return;
    ev.preventDefault();
    ev.stopPropagation();
    const marker = resolved;
    const range = marker.src;
    const input = {
      document: snap.ast,
      node: marker,
      range,
      text: textOf(snap.buffer, range),
    };
    if (!toggleTask.canApply(input)) return;
    // The version the page was set from, read now: a page behind the store has a stale task under it.
    const baseVersion = pageVersion?.() ?? snap.version;
    void import('../commands/edits.ts').then(async ({ applyDocumentMutation, foldWholeStore }) => {
      // Source typed in any pane is part of the document before the box is toggled in it. Folding it moves the
      // document on from what this click was resolved against: the page redraws, and the click is asked again.
      await foldWholeStore(base.document);
      if (base.document && base.document.snapshot().version !== snap.version) {
        notify({ kind: 'info', text: 'The text typed in Source was folded in first · click the box again', fades: true });
        return;
      }
      const ctx: AppContext = {
        ...base,
        applyBufferMutation: (edit) => applyDocumentMutation(base.document, { ...edit, baseVersion }),
      };
      void apply(toggleTask, ctx, input);
    });
  };
  article.addEventListener('click', onClick, true);
  return () => {
    article.removeEventListener('click', onClick, true);
    WIRED.delete(article);
  };
}

/**
 * The checkbox a click means. The sanitiser forces `disabled` on task checkboxes and browsers
 * (WebKit) send no click to a disabled control, so the box has `pointer-events: none` and the click
 * lands on whatever is behind it: the list item, or, as the theme hangs the box in the margin, the
 * list or the article. The box is found by where the click fell, inside the box's own rectangle, so
 * a link or text elsewhere in the item never toggles it.
 */
function taskBoxFor(ev: MouseEvent, article: HTMLElement): HTMLInputElement | null {
  const raw = ev.target;
  if (raw instanceof HTMLInputElement) return raw.type === 'checkbox' ? raw : null;
  if (!(raw instanceof Element) || raw.closest('a, button, input, textarea, select, summary')) return null;
  // The click fell on the item, its list or the article: only the boxes under the nearest of those are tried.
  const scope = raw.closest('li, ul, ol') ?? article;
  for (const box of scope.querySelectorAll<HTMLInputElement>('input[type="checkbox"][data-marxy-s]')) {
    const r = box.getBoundingClientRect();
    if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) return box;
  }
  return null;
}
